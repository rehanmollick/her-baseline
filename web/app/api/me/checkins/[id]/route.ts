// POST her answers to a check-in: { answers: {question_id: bool}, temperature_c?, quick? }
import type { NextRequest } from "next/server";
import { body, handle, HttpError, need } from "@/lib/server/api";
import { answerCheckin } from "@/lib/server/care";
import { db } from "@/lib/server/db";
import type { Answers } from "@/lib/types";

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return handle(async () => {
    const s = need(req, "mother");
    const c = db().prepare("SELECT patient_id FROM checkins WHERE id = ?").get(Number(id)) as { patient_id: string } | undefined;
    if (!c || c.patient_id !== s.id) throw new HttpError(404, "no such check-in");
    return answerCheckin(Number(id), await body<{ answers?: Answers; temperature_c?: number | null; quick?: string | null }>(req));
  });
}
