// The engine worker is a long-lived Python process. If it dies, calls in flight fail at once
// (no 30 s hang) and the next call starts a fresh worker.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const { ping, score } = await import("../engine");
const seed = JSON.parse(readFileSync(join(process.cwd(), "..", "engine", "seed", "real_nights.json"), "utf8")) as Record<string, { date: string }[]>;
type G = { __hbEngine?: { proc: { kill: (s?: string) => boolean; pid?: number; exitCode: number | null } } };

describe("engine worker", () => {
  it("restarts after it dies", async () => {
    await ping();
    const g = globalThis as unknown as G;
    const first = g.__hbEngine!.proc;
    first.kill("SIGKILL");
    await new Promise((r) => setTimeout(r, 300));
    await ping();
    expect(g.__hbEngine!.proc.pid).not.toBe(first.pid);
  }, 30_000);

  it("fails a call in flight at once when the worker dies, instead of timing out", async () => {
    const g = globalThis as unknown as G;
    await ping();
    const t = Date.now();
    const p = score(seed["R-01"]); // a real scoring run, long enough to be in flight
    g.__hbEngine!.proc.kill("SIGKILL");
    await expect(p).rejects.toThrow(/exited/);
    expect(Date.now() - t).toBeLessThan(5_000);
  }, 30_000);
});
