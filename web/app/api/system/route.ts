// GET /api/system: the pipeline's own state for the console's System page (clinician only).
import { listenerCount } from "@/lib/server/bus";
import type { NextRequest } from "next/server";
import { handle, need } from "@/lib/server/api";
import { db } from "@/lib/server/db";
import { ping } from "@/lib/server/engine";
import { pushLog } from "@/lib/server/push";

export async function GET(req: NextRequest) {
  return handle(async () => {
    need(req, "clinician");
    const d = db();
    const one = (sql: string) => (d.prepare(sql).get() as { n: number }).n;
    const e0 = Date.now();
    const engine = await ping().then(() => true, () => false);
    return {
      engine: { ok: engine, ms: Date.now() - e0 },
      schedule_hours: Number(process.env.HB_SYNC_HOURS ?? 6),
      next_sync_at: (globalThis as unknown as { __hbNextSync?: number }).__hbNextSync ?? null,
      counts: {
        patients: one("SELECT COUNT(*) AS n FROM patients"),
        real: one("SELECT COUNT(*) AS n FROM patients WHERE kind = 'real'"),
        nights: one("SELECT COUNT(*) AS n FROM nights"),
        samples: one("SELECT COUNT(*) AS n FROM samples"),
        events: one("SELECT COUNT(*) AS n FROM events"),
        open_flags: one("SELECT COUNT(*) AS n FROM flags WHERE status != 'resolved'"),
        checkins: one("SELECT COUNT(*) AS n FROM checkins"),
        push_subscriptions: one("SELECT COUNT(*) AS n FROM push_subs"),
        live_connections: listenerCount(),
      },
      ingests: d.prepare("SELECT source, COUNT(*) AS nights, MAX(ingested_at) AS last FROM nights GROUP BY source ORDER BY last DESC").all(),
      syncs: d.prepare("SELECT patient_id, trigger, started_at, finished_at, ok, nights, new_nights, api_calls, error, api FROM sync_runs ORDER BY id DESC LIMIT 30").all(),
      notifications: pushLog().slice(-15).reverse(),
    };
  });
}
