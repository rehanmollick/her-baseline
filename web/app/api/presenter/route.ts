// POST { op: "advance" | "inject" | "reset" | "status", patient?, scenario? }: the simulator's controls.
// reset: everyone back to a clean demo (lib/server/reset.ts).
// advance and inject touch simulated patients only. Nothing here calls Sensor Bio.
import type { NextRequest } from "next/server";
import { body, handle, HttpError, need, selfOrigin } from "@/lib/server/api";
import { runSimulator } from "@/lib/server/simulator";

const SCEN = ["preeclampsia", "mastitis", "hemorrhage", "heart_failure"];

export async function POST(req: NextRequest) {
  return handle(async () => {
    need(req, "clinician");
    const b = await body<{ op: string; patient?: string; scenario?: string }>(req);
    const pid = b.patient && /^S-\d{2}$/.test(b.patient) ? b.patient : undefined;
    if (b.op === "advance") return runSimulator(selfOrigin(), ["advance", ...(pid ? [pid] : [])]);
    if (b.op === "inject") {
      if (!pid || !SCEN.includes(b.scenario ?? "")) throw new HttpError(400, "patient S-xx and scenario required");
      return runSimulator(selfOrigin(), ["inject", pid, b.scenario!]);
    }
    if (b.op === "status") return runSimulator(selfOrigin(), ["status"]);
    if (b.op === "reset") {
      const { resetDemo } = await import("@/lib/server/reset");
      return resetDemo(selfOrigin());
    }
    throw new HttpError(400, "unknown op");
  });
}
