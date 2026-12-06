// The Python engine, kept running as a worker (engine/herbaseline/worker.py) and called over
// stdin/stdout with one JSON line per request. Restarted if it exits.

import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { join } from "node:path";
import { createInterface } from "node:readline";
import type { NightResult } from "../types";

const ROOT = join(process.cwd(), "..");
export const PYTHON = process.env.HB_PYTHON || join(ROOT, ".venv", "bin", "python");
export const ENGINE_DIR = join(ROOT, "engine");

interface Pending {
  resolve: (v: Record<string, unknown>) => void;
  reject: (e: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

interface Worker {
  proc: ChildProcessWithoutNullStreams;
  pending: Map<number, Pending>;
  next: number;
}

const g = globalThis as unknown as { __hbEngine?: Worker };

function start(): Worker {
  const proc = spawn(PYTHON, ["-m", "herbaseline.worker"], { cwd: ENGINE_DIR, stdio: ["pipe", "pipe", "pipe"] });
  const w: Worker = { proc, pending: new Map(), next: 1 };
  createInterface({ input: proc.stdout }).on("line", (line) => {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(line);
    } catch {
      return;
    }
    const p = w.pending.get(Number(msg.id));
    if (!p) return;
    w.pending.delete(Number(msg.id));
    clearTimeout(p.timer);
    if (msg.ok) p.resolve(msg);
    else p.reject(new Error(String(msg.error ?? "engine error")));
  });
  proc.stderr.on("data", () => undefined); // never forward engine stderr (it may hold paths)
  const fail = (why: string) => {
    for (const p of w.pending.values()) {
      clearTimeout(p.timer);
      p.reject(new Error(why));
    }
    w.pending.clear();
    if (g.__hbEngine === w) g.__hbEngine = undefined;
  };
  proc.on("exit", () => fail("engine worker exited"));
  // Python missing or not executable: fail every waiting call now, not after the timeout
  proc.on("error", () => fail(`engine worker could not start (${PYTHON}); set HB_PYTHON or run npm run setup`));
  return w;
}

function worker(): Worker {
  if (!g.__hbEngine || g.__hbEngine.proc.exitCode !== null) g.__hbEngine = start();
  return g.__hbEngine;
}

function call(req: Record<string, unknown>, timeoutMs = 30_000): Promise<Record<string, unknown>> {
  const w = worker();
  const id = w.next++;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      w.pending.delete(id);
      reject(new Error("engine timed out"));
    }, timeoutMs);
    w.pending.set(id, { resolve, reject, timer });
    w.proc.stdin.write(JSON.stringify({ ...req, id }) + "\n");
  });
}

export type EngineNight = Record<string, unknown> & { date: string };
export type EngineResult = NightResult & { pattern: string | null; checkin_kind: string | null; level_reason: string; hard_limit?: string[] | null };

export interface FastFlag {
  t: number;
  hr_rise_bpm: number;
  amp_drop_pct: number;
  temp_rise: number;
  hours: number;
  hr_now: number;
  hr_usual: number;
}

/** The Python engine's clinical rules over a batch of cases (parity tests). */
export async function pythonRules(cases: Record<string, unknown>[]): Promise<Record<string, unknown>[]> {
  const r = await call({ op: "rules", cases });
  return r.results as Record<string, unknown>[];
}

/** A round trip to the worker (health checks). */
export async function ping(): Promise<void> {
  await call({ op: "ping" }, 10_000);
}

/** The fast daytime pattern (hemorrhage) over her awake samples, oldest first. */
export async function fastPattern(samples: { t: number; hr: number; amp: number | null; temp: number | null }[]): Promise<FastFlag[]> {
  const r = await call({ op: "intraday", samples });
  return r.flags as FastFlag[];
}

/** Score every night of one person, oldest first. Same mode for everyone: causal once there is a baseline. */
export async function score(nights: EngineNight[]): Promise<EngineResult[]> {
  const r = await call({ op: "score", nights, mode: "auto" });
  return r.results as EngineResult[];
}
