import type { NextRequest } from "next/server";
import { addEvent, resetLive, setClock, snapshot } from "@/lib/server/liveStore";
import type { LiveEvent } from "@/lib/types";

const EVENT_TYPES = new Set(["checkin", "cuff", "care_ack", "care_resolved", "care_outreach", "care_partner", "care_noanswer"]);
const ID = /^[A-Z]-\d{2}$/;

export async function GET(req: NextRequest) {
  void req.nextUrl;
  return Response.json(snapshot(), { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "bad json" }, { status: 400 });
  }
  const op = body.op;
  if (op === "clock") {
    const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
    setClock({ t: num(body.t), playing: typeof body.playing === "boolean" ? body.playing : undefined, speed: num(body.speed) });
  } else if (op === "add") {
    const patient = String(body.patient ?? "");
    const ev = body.event as LiveEvent | undefined;
    if (!ID.test(patient) || !ev || typeof ev.t !== "number" || !EVENT_TYPES.has(String(ev.type))) {
      return Response.json({ error: "bad event" }, { status: 400 });
    }
    addEvent(patient, ev);
  } else if (op === "reset") {
    const patient = body.patient ? String(body.patient) : null;
    if (patient && !ID.test(patient)) return Response.json({ error: "bad patient" }, { status: 400 });
    resetLive(patient);
  } else {
    return Response.json({ error: "unknown op" }, { status: 400 });
  }
  return Response.json(snapshot());
}
