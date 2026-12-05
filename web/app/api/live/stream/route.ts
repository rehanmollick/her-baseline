import type { NextRequest } from "next/server";
import { snapshot, subscribe } from "@/lib/server/liveStore";

/** Server-sent events: the whole live snapshot on connect and after every change. */
export async function GET(req: NextRequest) {
  const enc = new TextEncoder();
  let cleanup = () => {};
  const stream = new ReadableStream({
    start(ctrl) {
      const send = (data: unknown) => {
        try {
          ctrl.enqueue(enc.encode(`data: ${JSON.stringify(data)}\n\n`));
        } catch {
          cleanup();
        }
      };
      send(snapshot());
      const off = subscribe(send);
      const beat = setInterval(() => {
        try {
          ctrl.enqueue(enc.encode(`: beat\n\n`));
        } catch {
          cleanup();
        }
      }, 15000);
      cleanup = () => {
        off();
        clearInterval(beat);
      };
      req.signal.addEventListener("abort", () => {
        cleanup();
        try {
          ctrl.close();
        } catch {
          /* closed */
        }
      });
    },
    cancel() {
      cleanup();
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-store, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" },
  });
}
