// Server-sent events: every change (ingest, answers, readings, care actions) as it happens.
// Clients refetch what they show; the care console also turns some into toasts.
import type { NextRequest } from "next/server";
import { currentRev, subscribe } from "@/lib/server/bus";
import { readSession } from "@/lib/server/session";

export async function GET(req: NextRequest) {
  const s = readSession(req, req.nextUrl.searchParams.get("as") === "clinician" ? "clinician" : "mother");
  if (!s) return new Response("sign in", { status: 401 });
  const enc = new TextEncoder();
  let stop = () => {};
  const stream = new ReadableStream({
    start(ctrl) {
      const send = (obj: unknown) => ctrl.enqueue(enc.encode(`data: ${JSON.stringify(obj)}\n\n`));
      send({ rev: currentRev(), type: "hello" });
      const off = subscribe((c) => {
        // a mother hears only about herself
        if (s.role === "mother" && c.patient !== s.id && c.patient !== null) return;
        // and the care team never hears what is hers alone
        if (s.role === "clinician" && c.audience === "mother") return;
        try {
          send(s.role === "mother" ? { ...c, text: undefined } : c);
        } catch {
          off();
        }
      });
      // a connection that died without an abort (a proxy dropping it) fails here: unsubscribe, never throw from a timer
      const beat = setInterval(() => {
        try {
          ctrl.enqueue(enc.encode(": hb\n\n"));
        } catch {
          stop();
        }
      }, 15000);
      stop = () => {
        off();
        clearInterval(beat);
      };
      req.signal.addEventListener("abort", () => {
        stop();
        try {
          ctrl.close();
        } catch {
          /* closed */
        }
      });
    },
    cancel() {
      stop();
    },
  });
  return new Response(stream, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive" } });
}
