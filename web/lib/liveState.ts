// stateAt, plus one live case it leaves for the next scored night: the care team closing an
// episode that was routed since the last night. stateAt (a tested port of the engine's
// state_at) applies a resolution only when the next timeline entry arrives; here it applies at
// once, so a click on Resolve shows on her phone immediately. Nothing else changes.

import { stateAt, type StatePatient } from "./state";
import { isCareEvent } from "./types";
import type { LiveEvent, PatientState } from "./types";

export function liveStateAt(p: StatePatient, t: number, live?: LiveEvent[] | null): PatientState {
  const s = stateAt(p, t, live);
  if (s.status !== "routed" || !s.episode) return s;
  const list = live ?? [];
  const answered = list.filter((r) => !isCareEvent(r) && r.t >= s.episode!.start_t && r.t <= t).map((r) => r.t);
  if (!answered.length) return s;
  const at = Math.max(...answered);
  const res = list.find((c) => c.type === "care_resolved" && c.t >= at && c.t <= t);
  if (!res) return s;
  const entry = p.timeline.filter((e) => e.t <= t).pop();
  return {
    ...s,
    level: Math.min(entry?.level ?? 0, 1) as PatientState["level"],
    status: "under_care",
    urgency: null,
    route: null,
    criterion: null,
    episode: null,
    prompt: null,
    acknowledged_t: null,
    emergency_first: false,
  };
}
