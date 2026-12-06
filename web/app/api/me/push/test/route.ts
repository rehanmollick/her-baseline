// POST: send her a test notification through whatever channel she has (Web Push, else ntfy).
import type { NextRequest } from "next/server";
import { handle, need } from "@/lib/server/api";
import { notifyMother, pushLog } from "@/lib/server/push";

export async function POST(req: NextRequest) {
  return handle(async () => {
    const id = need(req, "mother").id;
    notifyMother(id, "Her Baseline", "Notifications are on. Your care team can reach you here.", "/app");
    await new Promise((r) => setTimeout(r, 1500));
    return { last: pushLog().filter((l) => l.patient === id).pop() ?? null };
  });
}
