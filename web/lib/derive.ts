// View-model helpers shared by the clinician pages. Everything here is derived from the artifacts.

import { capitalize, fmtRelative } from "./format";
import { RULES } from "./rules";
import { stateAt } from "./state";
import type {
  CareEvent,
  Night,
  Patient,
  PatientIndex,
  PatientState,
  Response,
  TimelineEntry,
  Urgency,
} from "./types";

export function latestEntry(p: { timeline: TimelineEntry[] }, t: number): TimelineEntry | null {
  let cur: TimelineEntry | null = null;
  for (const e of p.timeline) {
    if (e.t <= t) cur = e;
    else break;
  }
  return cur;
}

export function latestNight(p: { nights: Night[] }, t: number): Night | null {
  let cur: Night | null = null;
  for (const n of p.nights) if (n.t <= t && (!cur || n.t > cur.t)) cur = n;
  return cur;
}

export function latestCare(p: { care: CareEvent[] }, t: number): CareEvent | null {
  let cur: CareEvent | null = null;
  for (const c of p.care ?? []) if (c.t <= t && (!cur || c.t >= cur.t)) cur = c;
  return cur;
}

/** Last band data at or before the clock. Uses the trace when the full patient is loaded. */
export function lastSyncT(p: PatientIndex, t: number, full?: Patient | null): number | null {
  if (full && full.trace?.length) {
    const tr = full.trace;
    let lo = 0;
    let hi = tr.length - 1;
    if (tr[0].t > t) return null;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (tr[mid].t <= t) lo = mid;
      else hi = mid - 1;
    }
    return tr[lo].t;
  }
  const first = p.timeline[0]?.t;
  if (first !== undefined && t < first) return null;
  return Math.min(t, p.last_data_t);
}

const URG: Record<string, number> = { same_day: 1, now: 2 };
export function urgencyRank(u: Urgency): number {
  return u ? (URG[u] ?? 0) : 0;
}

export interface WardRow {
  patient: PatientIndex;
  state: PatientState;
  entry: TimelineEntry | null;
  reason: { title: string; detail: string | null; note: string | null };
  syncT: number | null;
}

/** The reason for the flag, in plain words. This is the star of the ward list. */
export function topReason(
  p: PatientIndex,
  state: PatientState,
  entry: TimelineEntry | null,
  t: number,
): WardRow["reason"] {
  const care = latestCare(p, t);
  if (!entry) return { title: "No nights scored yet", detail: null, note: null };
  const signalDetail = entry.grade !== "none" && entry.grade !== "unscored" ? entry.detail : null;
  switch (state.status) {
    case "routed": {
      const ack = state.acknowledged_t
        ? `Care team acknowledged ${fmtRelative(state.acknowledged_t, t)}${care ? `. ${care.text}` : ""}`
        : "Waiting for the care team to acknowledge";
      return { title: capitalize(state.route), detail: state.criterion ? `Criterion: ${state.criterion}` : signalDetail, note: ack };
    }
    case "checkin": {
      const kind = state.prompt?.kind ?? state.episode?.kind;
      const needsCuff = kind ? RULES.checkins[kind]?.needs_cuff : false;
      const waiting =
        state.route && state.route !== "waiting for her answers"
          ? capitalize(state.route)
          : needsCuff
            ? "Check-in and cuff reading requested on her phone; waiting for her"
            : "Check-in sent to her phone; waiting for her answers";
      return { title: entry.reason, detail: signalDetail, note: waiting };
    }
    case "reassured":
      return { title: capitalize(state.route) || "She answered; nothing to route", detail: signalDetail ?? entry.reason, note: null };
    case "under_care":
      return {
        title: care?.text ?? "Seen by the care team. Back to routine monitoring.",
        detail: entry.level > 0 ? entry.reason : entry.headline,
        note: null,
      };
    case "watch":
      return { title: entry.reason, detail: signalDetail, note: null };
    default:
      return {
        title: entry.resolved ? entry.reason : entry.headline,
        detail: entry.grade === "single" ? `${entry.detail} Ignored by design.` : entry.grade === "unscored" ? entry.detail : null,
        note: null,
      };
  }
}

export function buildWardRows(
  patients: PatientIndex[],
  t: number,
  live: Record<string, Response[]>,
  full?: Map<string, Patient> | null,
): WardRow[] {
  const rows = patients.map((p) => {
    const state = stateAt(p, t, live[p.id]);
    const entry = latestEntry(p, t);
    return { patient: p, state, entry, reason: topReason(p, state, entry, t), syncT: lastSyncT(p, t, full?.get(p.id)) };
  });
  rows.sort(
    (a, b) =>
      b.state.level - a.state.level ||
      urgencyRank(b.state.urgency) - urgencyRank(a.state.urgency) ||
      b.state.score - a.state.score ||
      a.patient.id.localeCompare(b.patient.id),
  );
  return rows;
}

// ---- patient event list ----

export interface PatientEvent {
  t: number;
  kind: "level" | "checkin_sent" | "answers" | "cuff" | "care" | "night";
  title: string;
  detail?: string | null;
  level?: number;
  urgency?: Urgency;
  live?: boolean;
}

/** Responses that count at time t: live ones replace the script once any exist. */
export function effectiveResponses(p: PatientIndex, t: number, live: Response[]): { list: Response[]; live: boolean } {
  const lv = live.filter((r) => r.t <= t);
  if (lv.length) return { list: [...lv].sort((a, b) => a.t - b.t), live: true };
  return { list: (p.scripted ?? []).filter((r) => r.t <= t).sort((a, b) => a.t - b.t), live: false };
}

export function buildEvents(p: PatientIndex, t: number, live: Response[]): PatientEvent[] {
  const out: PatientEvent[] = [];
  const { list: responses, live: isLive } = effectiveResponses(p, t, live);
  type Src =
    | { t: number; order: number; src: "entry"; e: TimelineEntry }
    | { t: number; order: number; src: "resp"; r: Response }
    | { t: number; order: number; src: "care"; c: CareEvent };
  const srcs: Src[] = [
    ...p.timeline.filter((e) => e.t <= t).map((e) => ({ t: e.t, order: 0, src: "entry" as const, e })),
    ...responses.map((r) => ({ t: r.t, order: 1, src: "resp" as const, r })),
    ...(p.care ?? []).filter((c) => c.t <= t).map((c) => ({ t: c.t, order: 2, src: "care" as const, c })),
  ].sort((a, b) => a.t - b.t || a.order - b.order);

  let prev: PatientState | null = null;
  for (const s of srcs) {
    const st = stateAt(p, s.t, live);
    if (s.src === "resp") {
      const r = s.r;
      if (r.type === "checkin") {
        const spec = RULES.checkins[r.kind];
        const yes = spec ? spec.questions.filter((q) => r.answers[q.id]).length : 0;
        const total = spec ? spec.questions.length : Object.keys(r.answers).length;
        out.push({
          t: r.t,
          kind: "answers",
          title: "She answered the check-in",
          detail: yes === 0 ? `No to all ${total} questions` : `Yes to ${yes} of ${total} questions`,
          live: isLive,
        });
      } else {
        out.push({
          t: r.t,
          kind: "cuff",
          title: `Cuff reading ${r.systolic}/${r.diastolic} mmHg`,
          detail: r.heart_rate ? `Heart rate ${r.heart_rate} bpm` : null,
          live: isLive,
        });
      }
    } else if (s.src === "care") {
      out.push({
        t: s.c.t,
        kind: "care",
        title: s.c.type === "care_ack" ? "Care team acknowledged" : s.c.type === "care_resolved" ? "Care team closed the episode" : "Care team note",
        detail: s.c.text,
      });
    }
    const changed = !prev || prev.level !== st.level || prev.status !== st.status || prev.urgency !== st.urgency;
    if (changed && (prev || st.level > 0)) {
      const e = s.src === "entry" ? s.e : null;
      if (st.status === "checkin" && prev?.status !== "checkin") {
        const kind = st.prompt?.kind;
        const spec = kind ? RULES.checkins[kind] : null;
        out.push({
          t: s.t,
          kind: "checkin_sent",
          title: spec?.needs_cuff ? "Level 2: check-in and cuff reading requested on her phone" : "Level 2: check-in sent to her phone",
          detail: e ? `${e.reason}${e.kind === "intraday" ? ` ${e.detail}` : ""}` : capitalize(st.route),
          level: 2,
        });
      } else if (st.status === "routed") {
        out.push({
          t: s.t,
          kind: "level",
          title: `Level 3: ${capitalize(st.route)}`,
          detail: st.criterion ? `Criterion: ${st.criterion}` : null,
          level: 3,
          urgency: st.urgency,
        });
      } else if (st.status === "under_care") {
        out.push({ t: s.t, kind: "level", title: "Back to routine monitoring after care", detail: null, level: st.level });
      } else if (st.status === "reassured") {
        out.push({ t: s.t, kind: "level", title: `Level 1: ${capitalize(st.route)}`, detail: null, level: 1 });
      } else if (st.status === "watch") {
        out.push({ t: s.t, kind: "level", title: "Level 1: watch (clinician only; she is not alerted)", detail: e ? e.reason : null, level: 1 });
      } else {
        out.push({ t: s.t, kind: "level", title: "Level 0: quiet", detail: e ? e.reason : null, level: 0 });
      }
    }
    prev = st;
  }
  return out.reverse();
}

/** One cell per night for the level strip: the highest level reached that day, up to the clock. */
export interface DayCell {
  date: string;
  t: number;
  level: number;
  urgency: Urgency;
  future: boolean;
}

export function buildDayCells(p: PatientIndex, t: number, live: Response[]): DayCell[] {
  const byDate = new Map<string, TimelineEntry[]>();
  for (const e of p.timeline) {
    const a = byDate.get(e.date) ?? [];
    a.push(e);
    byDate.set(e.date, a);
  }
  const dates = [...byDate.keys()].sort();
  const responses = [...(p.scripted ?? []), ...live];
  return dates.map((date, i) => {
    const es = byDate.get(date)!;
    const start = es[0].t;
    const nextStart = i + 1 < dates.length ? byDate.get(dates[i + 1])![0].t : Number.POSITIVE_INFINITY;
    if (start > t) return { date, t: start, level: 0, urgency: null, future: true };
    const end = Math.min(nextStart - 1, t);
    const probes = [
      ...es.map((e) => e.t),
      ...responses.map((r) => r.t),
      ...(p.care ?? []).map((c) => c.t),
      end,
    ].filter((x) => x >= start && x <= end);
    let level = 0;
    let urgency: Urgency = null;
    for (const x of probes) {
      const st = stateAt(p, x, live);
      if (st.level > level || (st.level === level && urgencyRank(st.urgency) > urgencyRank(urgency))) {
        level = st.level;
        urgency = st.urgency;
      }
    }
    return { date, t: start, level, urgency, future: false };
  });
}
