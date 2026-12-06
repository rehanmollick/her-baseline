// POST an action on a flag: { action: "acknowledge" | "called" | "resolve", note? } | { action: "assign", to } | { action: "note", text }
import type { NextRequest } from "next/server";
import { body, handle, need } from "@/lib/server/api";
import { actOnFlag, type FlagAction } from "@/lib/server/care";

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return handle(async () => {
    const s = need(req, "clinician");
    return { flag: actOnFlag(Number(id), await body<FlagAction>(req), s.id) };
  });
}
