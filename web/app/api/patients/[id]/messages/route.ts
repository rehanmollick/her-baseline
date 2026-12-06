// POST { text }: the care team writes to her.
import type { NextRequest } from "next/server";
import { body, handle, HttpError, need } from "@/lib/server/api";
import { careMessage } from "@/lib/server/care";
import { db } from "@/lib/server/db";

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return handle(async () => {
    const s = need(req, "clinician");
    if (!db().prepare("SELECT 1 FROM patients WHERE id = ?").get(id)) throw new HttpError(404, "no such patient");
    careMessage(id, s.id, (await body<{ text: string }>(req)).text);
    return { ok: true };
  });
}
