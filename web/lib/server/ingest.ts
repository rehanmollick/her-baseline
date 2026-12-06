// The one ingestion path. Real bands (Sensor Bio sync), simulated patients (the simulator service)
// and the first-start seed all arrive here as night records:
//
//   1. store the nights (upsert by patient and date)
//   2. re-score the patient's whole history with the engine (it needs her baseline)
//   3. store every night's result
//   4. turn what is new into events, flags and check-ins (care.ts)
//   5. tell every open app and console (bus.ts)
//
// One patient's ingests run one at a time; different patients run in parallel.

import { publish } from "./bus";
import { addEvent, applyFastPattern, applyNight } from "./care";
import { nightReason } from "./words";
import { db, tx } from "./db";
import { fastPattern, score, type EngineNight, type EngineResult } from "./engine";

export interface IngestRequest {
  patient: string;
  source: "sensorbio" | "simulator" | "seed";
  nights: EngineNight[];
  /** history: events are dated at each night, not now, and nobody is notified */
  backfill?: boolean;
  profile?: { delivered?: string | null };
  /** the band's status (battery, last upload) from /v1/device-info */
  device?: { type?: string | null; battery_pct?: number | null; battery_at_ms?: number | null; last_upload_ms?: number | null } | null;
  /** awake daytime samples since her last night, for the fast daytime pattern */
  samples?: { t: number; hr: number; amp?: number | null; temp?: number | null }[];
}

export interface IngestResult {
  ok: true;
  patient: string;
  nights: number;
  added: string[];
  changed: string[];
  events: number;
  last: { date: string; level: number; grade: string; headline: string } | null;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class IngestError extends Error {
  status: number;
  constructor(msg: string, status = 400) {
    super(msg);
    this.status = status;
  }
}

function validate(req: IngestRequest): void {
  if (!req || typeof req.patient !== "string" || !/^[RS]-\d{2}$/.test(req.patient)) throw new IngestError("patient must be a pseudonym like R-01 or S-02");
  if (!Array.isArray(req.nights) || !req.nights.length) throw new IngestError("nights must be a non-empty array");
  if (req.nights.length > 400) throw new IngestError("at most 400 nights per request");
  if (req.samples && (!Array.isArray(req.samples) || req.samples.length > 5000 || req.samples.some((s) => typeof s?.t !== "number" || typeof s?.hr !== "number"))) {
    throw new IngestError("samples must be at most 5000 of { t, hr, amp?, temp? }");
  }
  for (const n of req.nights) {
    if (!n || typeof n.date !== "string" || !DATE.test(n.date)) throw new IngestError("every night needs a date YYYY-MM-DD");
    if (typeof n.end_ms !== "number") throw new IngestError(`night ${n.date}: end_ms (wake time, epoch ms) is required`);
  }
  if (req.profile?.delivered && !DATE.test(req.profile.delivered)) throw new IngestError("profile.delivered must be YYYY-MM-DD");
  const p = db().prepare("SELECT id FROM patients WHERE id = ?").get(req.patient);
  if (!p) throw new IngestError(`unknown patient ${req.patient}`, 404);
}

// one ingest at a time per patient, across every bundle that loads this module (instrumentation and
// route handlers can each get their own copy, so the lock lives on globalThis like the DB and the bus)
const gl = globalThis as unknown as { __hbIngestLocks?: Map<string, Promise<unknown>> };
const locks = (gl.__hbIngestLocks ??= new Map<string, Promise<unknown>>());
function serial<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = locks.get(key) ?? Promise.resolve();
  const run = prev.then(fn, fn);
  locks.set(key, run.catch(() => undefined));
  return run;
}

export async function ingest(req: IngestRequest): Promise<IngestResult> {
  validate(req);
  return serial(req.patient, () => ingestNow(req));
}

async function ingestNow(req: IngestRequest): Promise<IngestResult> {
  const d = db();
  const pid = req.patient;
  const now = Date.now();
  const before = new Map(
    (d.prepare("SELECT date, level FROM nights WHERE patient_id = ?").all(pid) as { date: string; level: number | null }[]).map((r) => [r.date, r.level]),
  );
  const incoming = [...req.nights].sort((a, b) => a.date.localeCompare(b.date));

  // 1. store inputs
  tx(() => {
    const up = d.prepare(
      `INSERT INTO nights (patient_id, date, t, input, source, ingested_at) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(patient_id, date) DO UPDATE SET t = excluded.t, input = excluded.input, source = excluded.source, ingested_at = excluded.ingested_at`,
    );
    for (const n of incoming) up.run(pid, n.date, Number(n.end_ms), JSON.stringify(n), req.source, now);
    if (req.profile?.delivered) d.prepare("UPDATE patients SET delivered = ? WHERE id = ?").run(req.profile.delivered, pid);
    if (req.device) {
      const v = req.device;
      const dev = { type: v.type ?? null, battery_pct: typeof v.battery_pct === "number" ? v.battery_pct : null, battery_at_ms: v.battery_at_ms ?? null, last_upload_ms: v.last_upload_ms ?? null };
      d.prepare("UPDATE patients SET device = ? WHERE id = ?").run(JSON.stringify(dev), pid);
    }
  });

  // 2. score her whole history
  const all = (d.prepare("SELECT date, input FROM nights WHERE patient_id = ? ORDER BY date").all(pid) as { date: string; input: string }[]).map((r) => JSON.parse(r.input) as EngineNight);
  const results = await score(all);

  // 3 and 4. store results, then act on what is new
  const added = incoming.map((n) => n.date).filter((dt) => !before.has(dt));
  const changed: string[] = [];
  const addedSet = new Set(added); // a night seen for the first time is not a re-grade
  let events = 0;
  tx(() => {
    const set = d.prepare("UPDATE nights SET result = ?, level = ?, grade = ?, score = ? WHERE patient_id = ? AND date = ?");
    all.forEach((n, i) => {
      const r = results[i];
      set.run(JSON.stringify(r), r.level, r.grade, r.score, pid, n.date);
      const old = before.get(n.date);
      if (old !== undefined && old !== null && old !== r.level) {
        changed.push(n.date);
        // an older night's grade can move when her baseline gains nights: say so, never silently
        if (!addedSet.has(n.date)) addEvent(pid, now, "night_regraded", "engine", { date: n.date, from: old, to: r.level, grade: r.grade });
      }
    });
    // act only on nights that arrived now: history that merely re-scored never re-sends a check-in.
    // And only on her current night: sync re-posts recent days, and an older night that re-scored or
    // arrived late must not expire today's check-in or ask about the past. It is logged, not acted on.
    const fresh = new Set(incoming.map((n) => n.date));
    // "already seen" means scored: a night stored by an attempt that failed before scoring was never acted on
    const newest = [...fresh].sort().pop() ?? "";
    const latestBefore = [...before].filter(([, level]) => level !== null).map(([date]) => date).sort().pop() ?? "";
    all.forEach((n, i) => {
      if (!fresh.has(n.date)) return;
      if (before.has(n.date) && before.get(n.date) === results[i].level) return;
      const r = results[i] as EngineResult;
      if (n.date < latestBefore) {
        if (before.get(n.date) == null) {
          addEvent(pid, now, "night", "engine", { date: n.date, level: r.level, grade: r.grade, score: r.score, headline: r.headline, reason: r.level ? nightReason(r) : null, late: true });
          events++;
        }
        return;
      }
      // in a catch-up batch (the band was offline, then several nights at once) only the newest night is
      // live; the earlier ones are history: their own time, no push, so she is never sent a check-in that
      // a later night in the same batch has already closed
      const live = !req.backfill && n.date === newest;
      events += applyNight(pid, n, r, live ? now : Number(n.end_ms), !live);
    });
  });

  // the fast daytime pattern, over her last 8 days of awake samples
  if (req.samples?.length) {
    tx(() => {
      const up = d.prepare("INSERT OR REPLACE INTO samples (patient_id, t, hr, amp, temp) VALUES (?, ?, ?, ?, ?)");
      for (const s of req.samples!) up.run(pid, s.t, s.hr, s.amp ?? null, s.temp ?? null);
    });
    const from = Math.min(...req.samples.map((s) => s.t));
    const window = d.prepare("SELECT t, hr, amp, temp FROM samples WHERE patient_id = ? AND t >= ? ORDER BY t").all(pid, from - 8 * 86400_000) as { t: number; hr: number; amp: number | null; temp: number | null }[];
    const fast = (await fastPattern(window)).filter((f) => f.t >= from);
    if (fast.length) tx(() => fast.forEach((f) => (events += applyFastPattern(pid, f, req.backfill ? f.t : now, Boolean(req.backfill)))));
  }

  const lastI = all.length - 1;
  const last = lastI >= 0 ? { date: all[lastI].date, level: results[lastI].level, grade: results[lastI].grade, headline: results[lastI].headline } : null;
  publish({ patient: pid, type: "ingest", text: req.backfill ? undefined : added.length ? `${added.length} new night${added.length > 1 ? "s" : ""} for ${pid}` : undefined });
  return { ok: true, patient: pid, nights: all.length, added, changed, events, last };
}
