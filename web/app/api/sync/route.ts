// POST { patient: "R-05" } or { all: true }: pull from the Sensor Bio API now (care console only).
import type { NextRequest } from "next/server";
import { body, handle, need, selfOrigin } from "@/lib/server/api";
import { syncAll, syncBand } from "@/lib/server/sync";

export async function POST(req: NextRequest) {
  return handle(async () => {
    need(req, "clinician");
    const b = await body<{ patient?: string; all?: boolean }>(req);
    if (b.all) return { results: await syncAll(selfOrigin(), "manual") };
    return syncBand(String(b.patient ?? ""), selfOrigin(), "manual");
  });
}
