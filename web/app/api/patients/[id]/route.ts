import type { NextRequest } from "next/server";
import { handle, HttpError, need } from "@/lib/server/api";
import { patientDetail } from "@/lib/server/read";

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return handle(() => {
    need(req, "clinician");
    const d = patientDetail(id);
    if (!d) throw new HttpError(404, "no such patient");
    return d;
  });
}
