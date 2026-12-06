// GET the VAPID public key; POST a PushSubscription to receive notifications; DELETE { endpoint } to stop.
import type { NextRequest } from "next/server";
import { body, handle, need } from "@/lib/server/api";
import { removeSubscription, saveSubscription, vapidPublicKey } from "@/lib/server/push";

export async function GET(req: NextRequest) {
  return handle(() => {
    need(req, "mother");
    return { publicKey: vapidPublicKey() };
  });
}

export async function POST(req: NextRequest) {
  return handle(async () => {
    saveSubscription(need(req, "mother").id, await body(req));
    return { ok: true };
  });
}

export async function DELETE(req: NextRequest) {
  return handle(async () => {
    const id = need(req, "mother").id;
    removeSubscription((await body<{ endpoint: string }>(req)).endpoint, id);
    return { ok: true };
  });
}
