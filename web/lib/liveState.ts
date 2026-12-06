// stateAt, plus the live cases it leaves alone:
//  - the care team closing an episode that was routed since the last night. stateAt (a tested port
//    of the engine's state_at) applies a resolution only when the next timeline entry arrives; here
//    it applies at once, so a click on Resolve shows on her phone immediately.
//  - a blood pressure reading she logs on her own, outside any check-in. The same blood pressure
//    rule the check-in uses decides it; a severe or confirmed high reading reaches her care team.
// Her everyday events (mood, logged readings, messages) never enter stateAt itself.

import { evaluateBp } from "./rules";
import { stateAt, type StatePatient } from "./state";
import { isCareEvent, isDailyEvent, isResponse } from "./types";
import type { CuffResponse, DailyEvent, LiveEvent, PatientState } from "./types";

/** Logged readings within this long of each other count as one sitting (first and repeat). */
export const LOG_SITTING_MS = 60 * 60 * 1000;
/** A logged reading that routed stays open this long without the care team closing it. */
const LOG_OPEN_MS = 72 * 3600 * 1000;

export function dailyEvents(live: LiveEvent[] | null | undefined, t: number): DailyEvent[] {
  return (live ?? []).filter((e): e is DailyEvent => isDailyEvent(e) && e.t <= t).sort((a, b) => a.t - b.t);
}

/** Her latest sitting of logged readings and what the blood pressure rule says about it. */
export function loggedSitting(live: LiveEvent[] | null | undefined, t: number) {
  const logs = dailyEvents(live, t).filter((e) => e.type === "bp_log" && e.systolic && e.diastolic);
  if (!logs.length) return null;
  const last = logs[logs.length - 1];
  const sitting = logs.filter((e) => last.t - e.t <= LOG_SITTING_MS);
  const readings = sitting.map((e) => ({ systolic: e.systolic!, diastolic: e.diastolic! }));
  return { at: last.t, start: sitting[0].t, readings, outcome: evaluateBp(readings) };
}

function underCare(s: PatientState, level: number): PatientState {
  return { ...s, level: Math.min(level, 1) as PatientState["level"], status: "under_care", urgency: null, route: null, criterion: null, episode: null, prompt: null, acknowledged_t: null, emergency_first: false };
}

export function liveStateAt(p: StatePatient, t: number, live?: LiveEvent[] | null): PatientState {
  const list = live ?? [];
  const core = list.filter((e) => isResponse(e) || isCareEvent(e));
  const s = stateAt(p, t, core);
  const entry = p.timeline.filter((e) => e.t <= t).pop();
  if (s.status === "routed" && s.episode) {
    const answered = core.filter((r) => isResponse(r) && r.t >= s.episode!.start_t && r.t <= t).map((r) => r.t);
    if (answered.length) {
      const at = Math.max(...answered);
      if (core.some((c) => c.type === "care_resolved" && c.t >= at && c.t <= t)) return underCare(s, entry?.level ?? 0);
    }
    return s;
  }
  if (s.status === "under_care") return s;
  // a reading she logged on her own
  const lg = loggedSitting(list, t);
  if (!lg || (lg.outcome.level ?? 0) < 3 || t - lg.at > LOG_OPEN_MS) return s;
  const after = core.filter((c) => isCareEvent(c) && c.t >= lg.at && c.t <= t);
  if (after.some((c) => c.type === "care_resolved")) return underCare(s, entry?.level ?? 0);
  const ack = after.find((c) => c.type === "care_ack");
  const out = after.find((c) => c.type === "care_outreach");
  const cuff: CuffResponse[] = lg.readings.map((r) => ({ t: lg.at, type: "cuff", systolic: r.systolic, diastolic: r.diastolic }));
  return {
    ...s,
    level: 3,
    status: "routed",
    urgency: lg.outcome.urgency,
    route: `her own cuff reading: ${lg.outcome.route}`,
    criterion: lg.outcome.criterion,
    episode: { kind: "hypertensive", start_t: lg.start },
    prompt: null,
    answers: null,
    cuff,
    acknowledged_t: ack ? ack.t : null,
    emergency_first: false,
    outreach: out ? { t: out.t, text: "text" in out ? out.text : null } : null,
    self_logged: true,
  };
}
