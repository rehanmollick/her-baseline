// Read models: what the console and her app show, assembled from the database.

import { existsSync } from "node:fs";
import { join } from "node:path";
import type { Night, NightResult } from "../types";
import { db } from "./db";
import { careLine } from "./clinic";
import { readSettings } from "./settings";
import { herReason } from "./words";
import { overdueAfterMs } from "./care";
import { CLINICIANS, clinicianName } from "./session";

type Row = Record<string, unknown>;
const j = <T,>(s: unknown): T | null => (typeof s === "string" && s ? (JSON.parse(s) as T) : null);

export interface StatusView {
  key: "quiet" | "nodata" | "watch" | "checkin" | "waiting" | "routed" | "acknowledged" | "called";
  word: string;
  tone: 0 | 1 | 2 | 3 | "care" | "calm";
  urgency: string | null;
  flagId: number | null;
  reason: string | null;
}

export interface FlagView {
  id: number;
  patient: string;
  patientName: string;
  patientKind: "sim" | "real";
  kind: "watch" | "checkin" | "routed";
  level: number;
  urgency: string | null;
  reason: string;
  status: "new" | "acknowledged" | "called" | "resolved";
  assignee: string | null;
  assigneeName: string | null;
  resolution: string | null;
  nightDate: string | null;
  checkinId: number | null;
  /** her check-in has gone unanswered past the limit: the care team should reach out */
  overdue: boolean;
  openedAt: number;
  updatedAt: number;
  /** who touched it last (a clinician id, "engine" or "rules") */
  lastActor: string | null;
  notes: { id: number; author: string; authorName: string | null; text: string; t: number }[];
}

function flagView(f: Row, notes: Row[]): FlagView {
  return {
    id: f.id as number,
    patient: f.patient_id as string,
    lastActor: (f.last_actor as string) ?? null,
    patientName: (f.name as string) ?? (f.patient_id as string),
    patientKind: (f.pkind as "sim" | "real") ?? "sim",
    kind: f.kind as FlagView["kind"],
    level: f.level as number,
    urgency: (f.urgency as string) ?? null,
    reason: f.reason as string,
    status: f.status as FlagView["status"],
    assignee: (f.assignee as string) ?? null,
    assigneeName: clinicianName(f.assignee as string),
    resolution: (f.resolution as string) ?? null,
    nightDate: (f.night_date as string) ?? null,
    checkinId: (f.checkin_id as number) ?? null,
    overdue: (f.ck_status === "open" || f.ck_status === "waiting") && Date.now() - (f.ck_sent as number) >= overdueAfterMs(f.ck_kind as string),
    openedAt: f.opened_at as number,
    updatedAt: f.updated_at as number,
    notes: notes.map((n) => ({ id: n.id as number, author: n.author as string, authorName: clinicianName(n.author as string), text: n.text as string, t: n.t as number })),
  };
}

/** How urgent, for sorting: lower is first. */
export function priority(f: Pick<FlagView, "kind" | "urgency" | "status" | "overdue">): number {
  const open = f.status === "new" ? 0 : f.status === "resolved" ? 40 : 10;
  if (f.kind === "routed") return open + (f.urgency === "emergency" ? 0 : f.urgency === "now" ? 1 : 2);
  if (f.kind === "checkin") return open + (f.overdue ? 3 : 4);
  return open + 6;
}

export function flags(filter: { open?: boolean; patient?: string; assignee?: string } = {}): FlagView[] {
  const where: string[] = [];
  const args: (string | number)[] = [];
  if (filter.open) where.push("f.status != 'resolved'");
  if (filter.patient) {
    where.push("f.patient_id = ?");
    args.push(filter.patient);
  }
  if (filter.assignee) {
    where.push("f.assignee = ?");
    args.push(filter.assignee);
  }
  const rows = db()
    .prepare(`SELECT f.*, p.name, p.kind AS pkind, c.status AS ck_status, c.sent_at AS ck_sent, c.kind AS ck_kind, (SELECT e.actor FROM events e WHERE e.patient_id = f.patient_id AND json_extract(e.data, '$.flag') = f.id ORDER BY e.t DESC, e.id DESC LIMIT 1) AS last_actor FROM flags f JOIN patients p ON p.id = f.patient_id LEFT JOIN checkins c ON c.id = f.checkin_id ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY f.updated_at DESC LIMIT 500`)
    .all(...args) as Row[];
  const notes = db().prepare("SELECT * FROM notes WHERE flag_id = ? ORDER BY t");
  return rows.map((f) => flagView(f, notes.all(f.id as number) as Row[])).sort((a, b) => priority(a) - priority(b) || b.updatedAt - a.updatedAt);
}

function statusOf(open: FlagView[], checkinStatus: string | null, lastNight: NightResult | null): StatusView {
  const top = [...open].sort((a, b) => priority(a) - priority(b))[0];
  if (!top) return { key: "quiet", word: "Quiet", tone: 0, urgency: null, flagId: null, reason: null };
  const base = { urgency: top.urgency, flagId: top.id, reason: top.reason };
  if (top.kind === "routed") {
    if (top.status === "acknowledged") return { ...base, key: "acknowledged", word: "Acknowledged", tone: "care" };
    if (top.status === "called") return { ...base, key: "called", word: "Called", tone: "care" };
    return { ...base, key: "routed", word: top.urgency === "emergency" ? "Emergency" : top.urgency === "now" ? "Call now" : "Call today", tone: 3 };
  }
  if (top.kind === "checkin") {
    // past due, what the nurse needs to read is that she hasn't answered
    if (top.overdue) return { ...base, key: checkinStatus === "waiting" ? "waiting" : "checkin", word: checkinStatus === "waiting" ? "No cuff reading" : "No answer", tone: 2 };
    return checkinStatus === "waiting" ? { ...base, key: "waiting", word: "Waiting for cuff", tone: 2 } : { ...base, key: "checkin", word: "Check-in sent", tone: 2 };
  }
  const calm = lastNight && (lastNight.downgraded_from || (lastNight.grade === "mild" && !lastNight.persistent_single));
  return { ...base, key: "watch", word: calm ? (lastNight?.downgraded_from ? "Short night" : "Mild night") : "Watching", tone: calm ? "calm" : 1 };
}

export function toNight(r: Row): Night {
  const input = j<Record<string, unknown>>(r.input) ?? {};
  return { ...(input as unknown as Night), t: r.t as number, result: j<NightResult>(r.result) as NightResult };
}

export interface PatientSummary {
  id: string;
  kind: "sim" | "real";
  name: string;
  age: number | null;
  line: string | null;
  delivered: string | null;
  status: StatusView;
  openFlags: number;
  nights: number;
  last: { date: string; t: number; level: number; grade: string; headline: string } | null;
  week: { date: string; level: number; dev: number }[];
  lastSync: { at: number; ok: boolean; newNights: number | null } | null;
  device: { type: string | null; battery_pct: number | null; last_upload_ms: number | null } | null;
  /** can a check-in reach her phone (push or ntfy set up, notifications on) */
  reachable: boolean;
}

function devOf(res: NightResult | null, input: Record<string, unknown>): number {
  let m = -1;
  for (const s of res?.signals ?? []) if (s.z > m) m = s.z;
  const pd = input.pulse_drift as number | undefined;
  if (typeof pd === "number" && pd > m) m = pd;
  return m;
}

export function patients(): PatientSummary[] {
  const d = db();
  const ps = d.prepare("SELECT * FROM patients").all() as Row[];
  const open = flags({ open: true });
  return ps.map((p) => {
    const id = p.id as string;
    const nights = d.prepare("SELECT date, t, input, result, level, grade FROM nights WHERE patient_id = ? ORDER BY date DESC LIMIT 7").all(id) as Row[];
    const count = (d.prepare("SELECT COUNT(*) AS n FROM nights WHERE patient_id = ?").get(id) as Row).n as number;
    const lastRes = nights[0] ? j<NightResult>(nights[0].result) : null;
    const ck = d.prepare("SELECT status FROM checkins WHERE patient_id = ? AND status IN ('open','waiting') ORDER BY id DESC LIMIT 1").get(id) as Row | undefined;
    const mine = open.filter((f) => f.patient === id);
    const sync = d.prepare("SELECT finished_at, ok, new_nights FROM sync_runs WHERE patient_id = ? AND finished_at IS NOT NULL ORDER BY id DESC LIMIT 1").get(id) as Row | undefined;
    return {
      id,
      kind: p.kind as "sim" | "real",
      name: p.name as string,
      age: (p.age as number) ?? null,
      line: (p.line as string) ?? null,
      delivered: (p.delivered as string) ?? null,
      // a real band that has gone silent is not "quiet": there is no data to be quiet about
      status: ((st) => (st.key === "quiet" && p.kind === "real" && (!nights[0] || Date.now() - (nights[0].t as number) > SILENT_AFTER_MS) ? { ...st, key: "nodata" as const, word: "No data", tone: 1 as const } : st))(
        statusOf(mine, (ck?.status as string) ?? null, lastRes),
      ),
      openFlags: mine.length,
      nights: count,
      last: nights[0] ? { date: nights[0].date as string, t: nights[0].t as number, level: nights[0].level as number, grade: nights[0].grade as string, headline: lastRes?.headline ?? "" } : null,
      week: [...nights].reverse().map((n) => ({ date: n.date as string, level: n.level as number, dev: devOf(j<NightResult>(n.result), j<Record<string, unknown>>(n.input) ?? {}) })),
      lastSync: sync ? { at: sync.finished_at as number, ok: Boolean(sync.ok), newNights: (sync.new_nights as number) ?? null } : null,
      device: j(p.device),
      reachable: reachable(id),
    };
  });
}

export interface CheckinView {
  id: number;
  kind: string;
  nightDate: string | null;
  sentAt: number;
  answeredAt: number | null;
  answers: Record<string, boolean> | null;
  temperatureC: number | null;
  quick: string | null;
  status: string;
  outcome: { level: number | null; urgency: string | null; route: string | null; criterion: string | null; status: string; emergency_first?: boolean } | null;
  readings: { t: number; systolic: number; diastolic: number }[];
  /** what made the band ask */
  reason: string | null;
  /** open past the time the care team is asked to chase it */
  overdue: boolean;
}

export function checkins(patient: string): CheckinView[] {
  const d = db();
  const rows = d.prepare("SELECT * FROM checkins WHERE patient_id = ? ORDER BY sent_at DESC, id DESC").all(patient) as Row[];
  const rd = d.prepare("SELECT t, systolic, diastolic FROM readings WHERE checkin_id = ? ORDER BY t, id");
  // what made the band ask: recorded when the check-in was sent
  const sent = d.prepare("SELECT json_extract(data, '$.reason') AS reason FROM events WHERE patient_id = ? AND type = 'checkin_sent' AND json_extract(data, '$.checkin') = ? LIMIT 1");
  return rows.map((c) => ({
    id: c.id as number,
    kind: c.kind as string,
    nightDate: (c.night_date as string) ?? null,
    sentAt: c.sent_at as number,
    answeredAt: (c.answered_at as number) ?? null,
    answers: j(c.answers),
    temperatureC: (c.temperature_c as number) ?? null,
    quick: (c.quick as string) ?? null,
    status: c.status as string,
    outcome: j(c.outcome),
    readings: rd.all(c.id as number) as CheckinView["readings"],
    reason: ((sent.get(patient, c.id as number) as { reason: string | null } | undefined)?.reason ?? null) as string | null,
    overdue: (c.status === "open" || c.status === "waiting") && Date.now() - (c.sent_at as number) >= overdueAfterMs(c.kind as string),
  }));
}

export interface EventView {
  id: number;
  t: number;
  type: string;
  actor: string;
  actorName: string | null;
  data: Record<string, unknown> | null;
}

/** Her timeline, newest first. limit -1 means all of it (her export). */
export function events(patient: string, limit = 400): EventView[] {
  return (db().prepare("SELECT * FROM events WHERE patient_id = ? ORDER BY t DESC, id DESC LIMIT ?").all(patient, limit) as Row[]).map((e) => ({
    id: e.id as number,
    t: e.t as number,
    type: e.type as string,
    actor: e.actor as string,
    actorName: clinicianName(e.actor as string),
    data: j(e.data),
  }));
}

export function patientDetail(id: string, opts: { allEvents?: boolean } = {}) {
  const d = db();
  const summary = patients().find((p) => p.id === id);
  if (!summary) return null;
  const nights = (d.prepare("SELECT * FROM nights WHERE patient_id = ? ORDER BY date").all(id) as Row[]).map(toNight);
  return { patient: summary, nights, flags: flags({ patient: id }), checkins: checkins(id), events: events(id, opts.allEvents ? -1 : 400) };
}

const HER_EVENTS = new Set(["mood", "message", "care_message", "reading", "settings", "checkin_sent", "checkin_answered", "checkin_expired", "routed"]);
const CARE_ACTIONS = new Set(["acknowledged", "called", "resolved"]);

/** Her own view: no watches (a watch is for the care team only), no clinician notes or free text. */
export function motherView(id: string, opts: { allEvents?: boolean } = {}) {
  const full = patientDetail(id, opts);
  if (!full) return null;
  // never the care team's free text: a resolution can hold what was typed in the note box
  const visible = full.flags.filter((f) => f.kind !== "watch").map((f) => ({ id: f.id, kind: f.kind, status: f.status, urgency: f.urgency, updatedAt: f.updatedAt, checkinId: f.checkinId, resolution: null }));
  const watches = new Set(full.flags.filter((f) => f.kind === "watch").map((f) => f.id));
  // what she sees is an allowlist: her own entries, her check-ins and outcomes, the team's replies,
  // and a clinician's acknowledge/call/resolve on a flag she can see, without any note
  const forHer = (e: EventView): EventView | null => {
    if (HER_EVENTS.has(e.type)) return e;
    const wasWatch = e.data?.kind ? e.data.kind === "watch" : watches.has(Number(e.data?.flag)); // older events: today's kind
    if (CARE_ACTIONS.has(e.type) && e.actor !== "engine" && !wasWatch) return { ...e, data: { flag: e.data?.flag ?? null } };
    return null;
  };
  return {
    careLine: careLine(),
    units: readSettings(id).units,
    reachable: reachable(id),
    patient: { ...full.patient, status: undefined, openFlags: undefined },
    nights: full.nights,
    flags: visible,
    // the care team's words, said to her: "off her usual" becomes "off your usual"
    checkins: full.checkins.map((c) => ({ ...c, reason: herReason(c.reason) })),
    events: full.events.map(forHer).filter((e): e is EventView => e !== null),
  };
}

/** How fast the care team picks up a flag that needs a call, over the last 7 days:
 * from the flag opening to its first acknowledge, call or resolve by a clinician. */
export function responseStats(now = Date.now()): { routed: number; acknowledged: number; median_minutes: number | null } {
  const rows = db()
    .prepare(
      // the clock starts when it became a call (a watch or check-in can turn into one), not when it first opened
      `SELECT * FROM (SELECT COALESCE((SELECT MIN(r.t) FROM events r WHERE r.type = 'routed' AND json_extract(r.data, '$.flag') = f.id), f.opened_at) AS opened,
              (SELECT MIN(e.t) FROM events e WHERE e.type IN ('acknowledged','called','resolved') AND e.actor IN (SELECT value FROM json_each(?))
                 AND json_extract(e.data, '$.flag') = f.id
                 AND e.t >= COALESCE((SELECT MIN(r.t) FROM events r WHERE r.type = 'routed' AND json_extract(r.data, '$.flag') = f.id), f.opened_at)) AS first
       FROM flags f WHERE f.kind = 'routed') WHERE opened >= ?`,
    )
    .all(JSON.stringify(CLINICIANS.map((c) => c.id)), now - 7 * 86400_000) as { opened: number; first: number | null }[];
  const waits = rows.filter((r) => r.first !== null).map((r) => (r.first! - r.opened) / 60_000).sort((a, b) => a - b);
  const mid = waits.length >> 1;
  const median = !waits.length ? null : waits.length % 2 ? waits[mid] : (waits[mid - 1] + waits[mid]) / 2;
  return { routed: rows.length, acknowledged: waits.length, median_minutes: median === null ? null : Math.round(median * 10) / 10 };
}

/** No night is not a quiet night: patients whose latest night arrived over 36 h ago (the band off,
 * not worn, or not syncing), longest silent first. */
export function silentBands(now = Date.now()): { id: string; name: string; kind: string; lastNight: number | null }[] {
  const rows = db()
    // real bands only: a simulated patient's nights come from the presenter, so its "silence" means nothing
    .prepare("SELECT p.id, p.name, p.kind, (SELECT MAX(t) FROM nights n WHERE n.patient_id = p.id) AS last FROM patients p WHERE p.kind = 'real'")
    .all() as { id: string; name: string; kind: string; last: number | null }[];
  return rows
    .filter((r) => r.last === null || now - r.last > SILENT_AFTER_MS)
    .sort((a, b) => (a.last ?? 0) - (b.last ?? 0))
    .map((r) => ({ id: r.id, name: r.kind === "real" ? r.id : r.name, kind: r.kind, lastNight: r.last }));
}

export const SILENT_AFTER_MS = 36 * 3600_000;

/** Is the Sensor Bio integration itself failing? The last three finished pulls all failed, across bands.
 * Then real bands' new nights are not arriving, and the care team must not read that as quiet. */
export function syncHealth(): { failing: boolean; since: number | null; error: string | null } {
  // no Sensor Bio key here (dev, CI, a demo): there is no integration to be failing
  if (!process.env.SENSORBIO_API_KEY && !existsSync(join(process.cwd(), "..", ".env"))) return { failing: false, since: null, error: null };
  const runs = db().prepare("SELECT finished_at, ok, error FROM sync_runs WHERE finished_at IS NOT NULL ORDER BY finished_at DESC LIMIT 3").all() as { finished_at: number; ok: number; error: string | null }[];
  if (runs.length < 3 || runs.some((r) => r.ok)) return { failing: false, since: null, error: null };
  const lastOk = db().prepare("SELECT MAX(finished_at) AS t FROM sync_runs WHERE ok = 1").get() as { t: number | null };
  const firstFail = db().prepare("SELECT MIN(finished_at) AS t FROM sync_runs WHERE ok = 0 AND finished_at > ?").get(lastOk.t ?? 0) as { t: number | null };
  return { failing: true, since: firstFail.t, error: runs[0].error };
}

/** Can a check-in reach her phone at all: a push subscription or her ntfy topic, with notifications on. */
export function reachable(id: string): boolean {
  const s = readSettings(id);
  if (s.notifications === false) return false;
  return Boolean(s.ntfy_topic) || Boolean(db().prepare("SELECT 1 FROM push_subs WHERE patient_id = ? LIMIT 1").get(id));
}

/** Messages from her the care team has not answered yet: her latest message, newer than their last reply. */
export function unreadMessages(): { patient: string; name: string; text: string; t: number }[] {
  return (
    db()
      .prepare(
        `SELECT p.id AS patient, CASE WHEN p.kind = 'real' THEN p.id ELSE p.name END AS name, json_extract(m.data, '$.text') AS text, m.t AS t
         FROM patients p
         JOIN events m ON m.id = (SELECT id FROM events WHERE patient_id = p.id AND type = 'message' ORDER BY t DESC, id DESC LIMIT 1)
         WHERE m.t > COALESCE((SELECT MAX(t) FROM events WHERE patient_id = p.id AND type = 'care_message'), 0)
         ORDER BY m.t`,
      )
      .all() as { patient: string; name: string; text: string; t: number }[]
  );
}
