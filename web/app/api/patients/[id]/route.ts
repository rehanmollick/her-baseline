import type { NextRequest } from "next/server";
import { handle, HttpError, need } from "@/lib/server/api";
import { patientDetail } from "@/lib/server/read";
import { readSettings } from "@/lib/server/settings";

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return handle(() => {
    need(req, "clinician");
    const d = patientDetail(id);
    if (!d) throw new HttpError(404, "no such patient");
    // consent, as it stood when she logged each mood (older moods without the mark follow today's setting)
    const sharing = readSettings(id).share_mood;
    return { ...d, events: d.events.filter((e) => e.type !== "mood" || (e.data?.shared ?? sharing) === true) };
  });
}
