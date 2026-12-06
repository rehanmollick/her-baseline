import type { NextRequest } from "next/server";
import { body, handle, need } from "@/lib/server/api";
import { addMood } from "@/lib/server/care";

export async function POST(req: NextRequest) {
  return handle(async () => {
    addMood(need(req, "mother").id, (await body<{ value: number }>(req)).value);
    return { ok: true };
  });
}
