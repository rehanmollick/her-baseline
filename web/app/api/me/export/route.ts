// GET her whole record as a download: every night with the engine's verdict, her check-ins and
// answers, readings, moods and messages. The same view her app reads, so nothing care-team-only.
import type { NextRequest } from "next/server";
import { handle, HttpError, need } from "@/lib/server/api";
import { motherView } from "@/lib/server/read";

export async function GET(req: NextRequest) {
  return handle(() => {
    const id = need(req, "mother").id;
    const v = motherView(id, { allEvents: true }); // her whole record, not the app's recent window
    if (!v) throw new HttpError(404, "not found");
    const { careLine: _careLine, ...record } = v;
    void _careLine;
    const body = JSON.stringify({ exported_at: new Date().toISOString(), ...record }, null, 2);
    return new Response(body, { headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="her-baseline-${id}.json"`, "Cache-Control": "no-store" } });
  });
}
