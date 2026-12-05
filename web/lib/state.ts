// Patient state at a point on the demo clock.
// Faithful port of engine/herbaseline/state.py (state_at). Tested against state_vectors.json.
//
// Combines the signal-based timeline (levels 0 to 2) with what the mother reported (check-in answers,
// cuff readings) and care-team events.

import { applyResponses } from "./rules";
import { isCareEvent } from "./types";
import type {
  Answers,
  CareEvent,
  CheckinKind,
  CuffResponse,
  Level,
  LiveCareEvent,
  LiveEvent,
  PatientState,
  Response,
  ResponseOutcome,
  Status,
  TimelineEntry,
  Urgency,
} from "./types";

export const ANSWER_TTL_MS = 72 * 3600 * 1000;
export const UNDER_CARE_MS = 5 * 24 * 3600 * 1000;

interface Episode {
  start_t: number;
  kind: CheckinKind | null;
  entry: TimelineEntry;
}

interface Outcome {
  level: number;
  status: ResponseOutcome["status"];
  urgency: Urgency;
  route: string | null;
  criterion: string | null;
  answers: Answers | null;
  cuff: CuffResponse[];
  answered_t: number | null;
  source: "live" | "scripted" | null;
  emergency_first: boolean;
  temperature_c: number | null;
  quick: string | null;
}

export interface StatePatient {
  timeline: TimelineEntry[];
  scripted?: Response[] | null;
  care?: CareEvent[] | null;
}

function byT<T extends { t: number }>(a: T, b: T): number {
  return a.t - b.t;
}

export function stateAt(patient: StatePatient, t: number, live?: LiveEvent[] | null): PatientState {
  const entries = patient.timeline.filter((e) => e.t <= t);
  const responsesAll = [...(patient.scripted ?? [])].sort(byT);
  const liveAll = [...(live ?? [])].sort(byT);
  // care-team events: scripted ones, plus an acknowledgement clicked live in the clinician view
  const liveCare: CareEvent[] = liveAll.filter((c): c is LiveCareEvent => isCareEvent(c) && c.t <= t);
  const liveSorted = liveAll.filter((r): r is Response => !isCareEvent(r));
  const care = [...(patient.care ?? []).filter((c) => c.t <= t), ...liveCare].sort(byT);

  const cur = entries.length ? entries[entries.length - 1] : null;
  let episode: Episode | null = null;
  let outcome: Outcome | null = null;
  let routed: (Outcome & { t: number | null }) | null = null;
  let resolvedT: number | null = null;

  const outcomeFor = (ep: Episode, upto: number): Outcome => {
    const lv = liveSorted.filter((r) => ep.start_t <= r.t && r.t <= upto);
    const src = lv.length ? lv : responsesAll.filter((r) => ep.start_t <= r.t && r.t <= upto);
    const answersR = src.filter((r) => r.type === "checkin");
    const cuffs = src.filter((r): r is CuffResponse => r.type === "cuff");
    const lastAnswers = answersR.length ? answersR[answersR.length - 1] : null;
    const answers = lastAnswers && lastAnswers.type === "checkin" ? lastAnswers.answers : null;
    const temperatureC = lastAnswers && lastAnswers.type === "checkin" ? (lastAnswers.temperature_c ?? null) : null;
    const quick = lastAnswers && lastAnswers.type === "checkin" ? (lastAnswers.quick ?? null) : null;
    let hr: number | null = null;
    for (let i = cuffs.length - 1; i >= 0; i--) {
      const h = cuffs[i].heart_rate;
      if (h) {
        hr = h;
        break;
      }
    }
    const o = applyResponses(
      2,
      ep.kind,
      answers,
      cuffs.length ? cuffs.map((c) => ({ systolic: c.systolic, diastolic: c.diastolic })) : null,
      hr,
      temperatureC,
    );
    return {
      level: o.level,
      status: o.status,
      urgency: o.urgency,
      route:
        quick === "rough_night" && o.level < 3
          ? "one-tap answer: rough night, she says she is fine; no symptom questions were answered"
          : o.route,
      criterion: o.criterion,
      answers,
      cuff: cuffs,
      answered_t: src.length ? Math.max(...src.map((r) => r.t)) : null,
      source: lv.length ? "live" : src.length ? "scripted" : null,
      emergency_first: Boolean(o.emergency_first),
      temperature_c: temperatureC,
      quick,
    };
  };

  for (const e of entries) {
    if (routed) {
      const rt = routed.t as number;
      const res = care.find((c) => c.type === "care_resolved" && c.t >= rt && c.t <= e.t);
      if (res) {
        resolvedT = res.t;
        routed = null;
        episode = null;
      } else {
        continue;
      }
    }
    if (episode === null && e.level >= 2 && !(resolvedT && e.t - resolvedT < UNDER_CARE_MS)) {
      episode = { start_t: e.t, kind: e.checkin_kind, entry: e };
    } else if (episode !== null && e.level === 0) {
      episode = null;
    } else if (
      episode !== null &&
      e.level >= 2 &&
      episode.kind === "general" &&
      e.checkin_kind !== null &&
      e.checkin_kind !== undefined &&
      e.checkin_kind !== "general"
    ) {
      // the pattern became specific: a new, targeted check-in replaces the general one
      episode = { start_t: e.t, kind: e.checkin_kind, entry: e };
    }
    if (episode !== null) {
      const o = outcomeFor(episode, e.t);
      if (o.level >= 3) routed = { ...o, t: o.answered_t };
    }
  }

  if (routed) {
    const rt = routed.t as number;
    const res = care.find((c) => c.type === "care_resolved" && c.t >= rt);
    if (res) {
      resolvedT = res.t;
      routed = null;
      episode = null;
    }
  }

  let level: number = cur ? cur.level : 0;
  let status: Status = level === 0 ? "quiet" : "watch";
  let urgency: Urgency = null;
  let route: string | null = null;
  let criterion: string | null = null;
  let prompt: PatientState["prompt"] = null;

  if (episode !== null) {
    outcome = outcomeFor(episode, t);
    if (outcome.level < 3 && outcome.answered_t && t - outcome.answered_t > ANSWER_TTL_MS && level >= 2) {
      outcome = {
        level: 2,
        status: "waiting",
        urgency: null,
        route: "pattern continues: a new check-in is due",
        criterion: null,
        answers: null,
        cuff: [],
        answered_t: null,
        source: null,
        emergency_first: false,
        temperature_c: null,
        quick: null,
      };
    }
    level = outcome.level;
    urgency = outcome.urgency ?? null;
    route = outcome.route ?? null;
    criterion = outcome.criterion ?? null;
    status =
      outcome.status === "waiting"
        ? "checkin"
        : outcome.status === "routed"
          ? "routed"
          : outcome.status === "reassured"
            ? "reassured"
            : "watch";
    if (status === "checkin" && episode.kind) {
      prompt = { kind: episode.kind, since_t: episode.start_t };
    }
  } else if (resolvedT && t - resolvedT < UNDER_CARE_MS) {
    level = Math.min(level, 1);
    status = "under_care";
  }

  let ackT: number | null = null;
  if (status === "routed" && outcome) {
    const at = outcome.answered_t as number;
    const ack = care.find((c) => c.type === "care_ack" && c.t >= at);
    ackT = ack ? ack.t : null;
  }

  // the care team reaching out about an unanswered check-in
  let outreach: { t: number; text?: string | null } | null = null;
  if (episode) {
    const start = episode.start_t;
    for (let i = care.length - 1; i >= 0; i--) {
      if (care[i].type === "care_outreach" && care[i].t >= start) {
        outreach = { t: care[i].t, text: care[i].text };
        break;
      }
    }
  }

  return {
    outreach,
    level: level as Level,
    status,
    urgency,
    route,
    criterion,
    entry_t: cur ? cur.t : null,
    score: cur ? cur.score : 0,
    episode: episode && episode.kind ? { kind: episode.kind, start_t: episode.start_t } : null,
    prompt,
    answers: outcome ? outcome.answers : null,
    cuff: outcome ? outcome.cuff : [],
    acknowledged_t: ackT,
    emergency_first: status === "routed" && outcome ? outcome.emergency_first : false,
    temperature_c: outcome ? outcome.temperature_c : null,
    quick: outcome ? outcome.quick : null,
  };
}
