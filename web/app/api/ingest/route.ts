// POST /api/ingest: the one way nights enter the system (Sensor Bio sync and the simulator).
// Bearer token required. Body: { patient, source, nights: [...], backfill?, profile? }.

import type { NextRequest } from "next/server";
import { body, handle, HttpError } from "@/lib/server/api";
import { ingest, type IngestRequest } from "@/lib/server/ingest";
import { ensurePatients } from "@/lib/server/registry";
import { tokenOk } from "@/lib/server/token";

export async function POST(req: NextRequest) {
  return handle(async () => {
    if (!tokenOk(req.headers.get("authorization"))) throw new HttpError(401, "ingest token required");
    const b = await body<IngestRequest>(req);
    ensurePatients();
    if (!["sensorbio", "simulator", "seed"].includes(b.source)) throw new HttpError(400, "source must be sensorbio or simulator");
    return ingest(b);
  }, { seed: false });
}
