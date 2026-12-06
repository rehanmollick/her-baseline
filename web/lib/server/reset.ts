// The presenter's reset: one click back to a clean demo.
// - Simulated mothers start over: history up to last night, on their baseline, no scenario.
// - Real bands keep every night we hold (the seed file plus anything synced since) but lose all
//   care state (flags, check-ins, messages, notes, events), then are re-scored by the current
//   engine, so they show their true current state.
// Device data stays: awake samples and push subscriptions (the demo phone stays subscribed).
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { publish } from "./bus";
import { db, tx } from "./db";
import type { EngineNight } from "./engine";
import { ingest, type IngestRequest } from "./ingest";
import { REAL, SIM } from "./registry";
import { runSimulator } from "./simulator";

const CARE_STATE = ["notes", "readings", "flags", "checkins", "events", "nights"];

/** Every night we hold for a real band: the seed file, with anything synced since taking precedence. */
function realNights(): Record<string, { seed: EngineNight[]; sensorbio: EngineNight[] }> {
  const file = join(process.cwd(), "..", "engine", "seed", "real_nights.json");
  const seeded = existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as Record<string, EngineNight[]>) : {};
  const rows = db()
    .prepare(`SELECT patient_id, date, input, source FROM nights WHERE patient_id IN (${REAL.map(() => "?").join(",")})`)
    .all(...REAL) as { patient_id: string; date: string; input: string; source: string }[];
  const out: Record<string, { seed: EngineNight[]; sensorbio: EngineNight[] }> = {};
  for (const id of REAL) {
    // every night we hold stays; the seed file's copy replaces only a seeded row (it may be re-scored
    // by a newer engine), never a night synced from Sensor Bio
    const byDate = new Map<string, EngineNight>();
    const source = new Map<string, string>();
    for (const r of rows) {
      if (r.patient_id !== id) continue;
      byDate.set(r.date, JSON.parse(r.input) as EngineNight);
      source.set(r.date, r.source);
    }
    for (const n of seeded[id] ?? []) if ((source.get(n.date) ?? "seed") === "seed") byDate.set(n.date, n);
    const all = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
    // each night keeps its source, so the System page's ingest-by-source stays true
    out[id] = { seed: all.filter((n) => (source.get(n.date) ?? "seed") === "seed"), sensorbio: all.filter((n) => source.get(n.date) === "sensorbio") };
  }
  return out;
}

function devices(): Record<string, IngestRequest["device"]> {
  const f = join(process.cwd(), "..", "engine", "seed", "devices.json");
  return existsSync(f) ? (JSON.parse(readFileSync(f, "utf8")) as Record<string, IngestRequest["device"]>) : {};
}

export async function resetDemo(origin: string) {
  const nights = realNights();
  const dev = devices();
  const ids = [...SIM.map((p) => p.id), ...REAL];
  tx(() => {
    const d = db();
    for (const t of CARE_STATE) d.prepare(`DELETE FROM ${t} WHERE patient_id IN (${ids.map(() => "?").join(",")})`).run(...ids);
    // simulated mothers' awake samples are part of their story, so they start over too
    d.prepare(`DELETE FROM samples WHERE patient_id IN (${SIM.map(() => "?").join(",")})`).run(...SIM.map((p) => p.id));
  });
  let real = 0;
  for (const id of REAL) {
    for (const src of ["seed", "sensorbio"] as const) {
      const list = nights[id]?.[src] ?? [];
      if (!list.length) continue;
      await ingest({ patient: id, source: src, nights: list, backfill: true, device: dev[id] ?? null });
      real += list.length;
    }
  }
  const out = await runSimulator(origin, ["reset"]);
  publish({ patient: null, type: "reset" });
  return { ...out, real_nights: real };
}
