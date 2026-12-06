// GET /api/health: is the database readable and the engine worker answering? No sign-in, no patient data.
import type { NextRequest } from "next/server";
import { db } from "@/lib/server/db";
import { ping } from "@/lib/server/engine";

export async function GET(req: NextRequest) {
  void req.nextUrl;
  const t0 = Date.now();
  let dbOk = false;
  let counts: Record<string, number> = {};
  try {
    const one = (sql: string) => (db().prepare(sql).get() as { n: number }).n;
    counts = { patients: one("SELECT COUNT(*) AS n FROM patients"), nights: one("SELECT COUNT(*) AS n FROM nights"), open_flags: one("SELECT COUNT(*) AS n FROM flags WHERE status != 'resolved'") };
    dbOk = true;
  } catch {
    /* reported below */
  }
  const e0 = Date.now();
  const engineOk = await ping().then(() => true, () => false);
  const lastSync = dbOk ? ((db().prepare("SELECT MAX(finished_at) AS t FROM sync_runs WHERE ok = 1").get() as { t: number | null }).t ?? null) : null;
  const ok = dbOk && engineOk;
  return Response.json(
    { ok, db: dbOk, engine: engineOk, engine_ms: Date.now() - e0, ...counts, last_sync: lastSync, ms: Date.now() - t0 },
    { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
