// Sensor Bio sync: pull a real band's latest days through the API (engine/herbaseline/live_sync.py),
// which POSTs the nights to /api/ingest. Runs on demand (the console's Sync button) and on a
// schedule (instrumentation.ts). Each run is recorded in sync_runs.

import { spawn } from "node:child_process";
import { publish } from "./bus";
import { db } from "./db";
import { ENGINE_DIR, PYTHON } from "./engine";
import { REAL } from "./registry";
import { ingestToken } from "./token";

// one pull per band at a time, across every bundle that loads this module (the schedule and the route
// handlers can each get their own copy), so the set lives on globalThis like the ingest lock
const gs = globalThis as unknown as { __hbSyncRunning?: Set<string> };
const running = (gs.__hbSyncRunning ??= new Set<string>());

/** The shortest gap between two manual pulls of the same band. */
export const SYNC_COOLDOWN_MS = 60_000;

export interface SyncOutcome {
  ok: boolean;
  patient: string;
  nights?: number;
  new_nights?: string[];
  api_calls?: number;
  seconds?: number;
  error?: string;
  /** latency, protocol and calls per endpoint for this pull */
  api?: Record<string, unknown> | null;
  /** streams the API failed on this time (the cache kept what it had) */
  partial?: string[] | null;
}

export function syncRunning(id: string): boolean {
  return running.has(id);
}

export async function syncBand(id: string, origin: string, trigger: "manual" | "schedule"): Promise<SyncOutcome> {
  if (!REAL.includes(id)) return { ok: false, patient: id, error: "not a real band" };
  if (running.has(id)) return { ok: false, patient: id, error: "already syncing" };
  const d = db();
  // each pull is about 50 Sensor Bio API calls: a manual pull right after the last one is refused
  if (trigger === "manual") {
    const last = d.prepare("SELECT MAX(finished_at) AS t FROM sync_runs WHERE patient_id = ? AND ok = 1").get(id) as { t: number | null };
    const wait = last.t ? Math.ceil((last.t + SYNC_COOLDOWN_MS - Date.now()) / 1000) : 0;
    if (wait > 0) return { ok: false, patient: id, error: `synced moments ago; try again in ${wait} s` };
  }
  running.add(id);
  const runId = Number(d.prepare("INSERT INTO sync_runs (patient_id, started_at, trigger) VALUES (?, ?, ?)").run(id, Date.now(), trigger).lastInsertRowid);
  publish({ patient: id, type: "sync_started" });
  const out = await new Promise<SyncOutcome>((resolve) => {
    const py = spawn(PYTHON, ["-m", "herbaseline.live_sync", id], {
      cwd: ENGINE_DIR,
      env: { ...process.env, HB_INGEST_URL: `${origin}/api/ingest`, HB_INGEST_TOKEN: ingestToken() },
    });
    let so = "";
    let se = "";
    py.stdout.on("data", (x) => (so += x));
    py.stderr.on("data", (x) => (se += x));
    const kill = setTimeout(() => py.kill("SIGKILL"), 240_000);
    py.on("error", () => resolve({ ok: false, patient: id, error: "engine not installed" }));
    py.on("close", () => {
      clearTimeout(kill);
      const line = so.trim().split("\n").pop() ?? "";
      try {
        resolve({ patient: id, ...JSON.parse(line) });
      } catch {
        // never pass raw stderr on: it can hold paths or API details
        resolve({ ok: false, patient: id, error: /401|Authorization/.test(se) ? "API key refused" : "sync failed" });
      }
    });
  });
  d.prepare("UPDATE sync_runs SET finished_at = ?, ok = ?, nights = ?, new_nights = ?, api_calls = ?, error = ?, api = ? WHERE id = ?").run(
    Date.now(), out.ok ? 1 : 0, out.nights ?? null, out.new_nights?.length ?? null, out.api_calls ?? null, out.error ?? (out.partial?.length ? `partial: ${out.partial.join(", ")} unavailable` : null), out.api ? JSON.stringify(out.api) : null, runId,
  );
  running.delete(id);
  publish({ patient: id, type: "sync_finished", text: out.ok ? `${id} synced from Sensor Bio${out.new_nights?.length ? `: ${out.new_nights.length} new night` : ""}` : undefined });
  return out;
}

/** Every real band, two at a time. */
export async function syncAll(origin: string, trigger: "manual" | "schedule"): Promise<SyncOutcome[]> {
  const queue = [...REAL];
  const out: SyncOutcome[] = [];
  const worker = async () => {
    for (let id = queue.shift(); id; id = queue.shift()) out.push(await syncBand(id, origin, trigger));
  };
  await Promise.all([worker(), worker()]);
  return out;
}
