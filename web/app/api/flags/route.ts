// GET the worklist. ?status=open (default) | all, ?mine=1 for flags assigned to me.
import type { NextRequest } from "next/server";
import { handle, need } from "@/lib/server/api";
import { flags, responseStats, silentBands, syncHealth } from "@/lib/server/read";

export async function GET(req: NextRequest) {
  return handle(() => {
    const s = need(req, "clinician");
    const q = req.nextUrl.searchParams;
    return { flags: flags({ open: q.get("status") !== "all", assignee: q.get("mine") ? s.id : undefined }), response: responseStats(), silent: silentBands(), sync: syncHealth() };
  });
}
