import { spawn } from "node:child_process";
import { join } from "node:path";
import type { NextRequest } from "next/server";
import { setSync, snapshot } from "@/lib/server/liveStore";

const ROOT = join(process.cwd(), "..");
const ID = /^R-\d{2}$/;

/** Sync from Sensor Bio: pull the latest days for one real band through the API and score them
 * with the engine, now. Runs engine/herbaseline/live_sync.py; the result reaches every open window
 * through the live stream. */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { patient?: string };
  const patient = String(body.patient ?? "");
  if (!ID.test(patient)) return Response.json({ error: "bad patient" }, { status: 400 });
  const cur = snapshot().syncs[patient];
  if (cur?.running) return Response.json({ running: true });
  const started = Date.now();
  setSync(patient, { ...(cur ?? { ok: true }), at: cur?.at ?? 0, running: true, startedAt: started } as never);

  const result = await new Promise<Record<string, unknown>>((resolve) => {
    const py = spawn(join(ROOT, ".venv", "bin", "python"), ["-m", "herbaseline.live_sync", patient], { cwd: join(ROOT, "engine") });
    let out = "";
    let err = "";
    const kill = setTimeout(() => py.kill("SIGKILL"), 120_000);
    py.stdout.on("data", (d) => (out += d));
    py.stderr.on("data", (d) => (err += d));
    py.on("close", () => {
      clearTimeout(kill);
      const line = out.trim().split("\n").pop() ?? "";
      try {
        resolve(JSON.parse(line));
      } catch {
        // never pass raw stderr on: it could carry a path or an identifier
        resolve({ ok: false, error: err.includes("Authorization") || err.includes("401") ? "API key refused" : "sync failed" });
      }
    });
    py.on("error", () => resolve({ ok: false, error: "engine not installed (npm run setup)" }));
  });

  const ok = Boolean(result.ok);
  setSync(patient, {
    at: Date.now(),
    ok,
    running: false,
    nights: typeof result.nights === "number" ? result.nights : undefined,
    newNights: Array.isArray(result.new_nights) ? result.new_nights.length : undefined,
    last: (result.last as never) ?? null,
    error: ok ? undefined : String(result.error ?? "sync failed"),
    apiCalls: typeof result.api_calls === "number" ? result.api_calls : undefined,
    seconds: Math.round((Date.now() - started) / 100) / 10,
  } as never);
  return Response.json(snapshot().syncs[patient]);
}
