import type { NextRequest } from "next/server";
import { body, handle, need } from "@/lib/server/api";
import { addMessage } from "@/lib/server/care";

export async function POST(req: NextRequest) {
  return handle(async () => {
    addMessage(need(req, "mother").id, (await body<{ text: string }>(req)).text);
    return { ok: true };
  });
}
