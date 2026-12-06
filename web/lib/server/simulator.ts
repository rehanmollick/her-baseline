// Runs the simulator service (engine/herbaseline/simulator.py). It POSTs nights to this server's
// ingest endpoint with the ingest token, exactly as a Sensor Bio sync does.

import { spawn } from "node:child_process";
import { ENGINE_DIR, PYTHON } from "./engine";
import { ingestToken } from "./token";

export function runSimulator(origin: string, args: string[]): Promise<Record<string, unknown>> {
  return new Promise((resolve) => {
    const py = spawn(PYTHON, ["-m", "herbaseline.simulator", ...args], {
      cwd: ENGINE_DIR,
      env: { ...process.env, HB_INGEST_URL: `${origin}/api/ingest`, HB_INGEST_TOKEN: ingestToken() },
    });
    let out = "";
    py.stdout.on("data", (d) => (out += d));
    py.stderr.on("data", () => undefined);
    const kill = setTimeout(() => py.kill("SIGKILL"), 180_000);
    py.on("close", () => {
      clearTimeout(kill);
      const line = out.trim().split("\n").pop() ?? "";
      try {
        resolve(JSON.parse(line));
      } catch {
        resolve({ ok: false, error: "simulator failed" });
      }
    });
  });
}
