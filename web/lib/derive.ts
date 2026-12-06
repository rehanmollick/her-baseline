// View-model helpers shared by the clinician pages. Everything here is derived from the artifacts.

import { ENGINE_Z_MILD, ENGINE_Z_STRONG } from "./config";
import { capitalize, fmtRelative, lowerFirst } from "./format";
import { RULES } from "./rules";
import { stateAt } from "./state";
import { isCareEvent, isResponse } from "./types";
import type {
  CareEvent,
  Night,
  NightResult,
  Patient,
  PatientIndex,
  PatientState,
  LiveEvent,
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

/** Scripted care events plus the ones entered live in the clinician view, sorted, up to the clock. */
export function careEvents(p: { care?: CareEvent[] | null }, t: number, live?: LiveEvent[] | null): CareEvent[] {
  const liveCare: CareEvent[] = (live ?? []).filter(isCareEvent);
  return [...(p.care ?? []), ...liveCare].filter((c) => c.t <= t).sort((a, b) => a.t - b.t);
}

export function latestCare(p: { care?: CareEvent[] | null }, t: number, live?: LiveEvent[] | null): CareEvent | null {
  const all = careEvents(p, t, live);
  return all.length ? all[all.length - 1] : null;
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

// ---- criteria: published or our own ----

export type CriterionKind = "published" | "own";

const PUBLISHED_SOURCES: [RegExp, string][] = [
  [/ACOG/i, "ACOG"],
  [/AWHONN/i, "AWHONN POST-BIRTH"],
  [/Maternal Early Warning|Mhyre/i, "Maternal Early Warning Criteria"],
  [/shock index/i, "Postpartum shock index"],
];

/** The published source a criterion names in its parentheses, or null when it is the team's own rule. */
export function criterionSource(text: string | null | undefined): string | null {
  if (!text) return null;
  const paren = text.match(/\(([^)]*)\)\s*$/);
  if (!paren) return null;
  for (const [re, name] of PUBLISHED_SOURCES) if (re.test(paren[1])) return name;
  return null;
}

/** "published" when the criterion text names a published source in parentheses (ACOG, Maternal
 * Early Warning Criteria, AWHONN POST-BIRTH, shock index); otherwise it is the team's own rule. */
export function criterionKind(text: string | null | undefined): CriterionKind {
  return criterionSource(text) ? "published" : "own";
}

/** "Published criterion" or "Our rule": the honest label to print before a criterion. */
export function criterionLabel(text: string | null | undefined): string {
  return criterionKind(text) === "published" ? "Published criterion" : "Our rule";
}

/** "Published criterion: Systolic 160 or more ... (ACOG ...)" or "Our rule: ...". */
export function labelCriterion(text: string | null | undefined): string {
  return text ? `${criterionLabel(text)}: ${text}` : "";
}

// ---- the ward ----

/** Which single sentence a ward row shows. One per row, chosen by state. */
export type WardKind =
  | "routed" // Level 3, the care team has not acknowledged yet: the loudest thing on the page
  | "in_care" // acknowledged, or the episode is closed and she is under care
  | "checkin" // her phone is asking; waiting for her
  | "reassured" // she answered; nothing to route
  | "watch" // clinician only
  | "stepped_down" // low-confidence night, stepped down one grade
  | "single" // one signal moved alone: ignored by design
  | "quiet"
  | "nodata";

export interface WardRow {
  patient: PatientIndex;
  state: PatientState;
  entry: TimelineEntry | null;
  kind: WardKind;
  /** The one sentence (title) and the evidence that supports it (detail). Never two verdicts. */
  reason: { title: string; detail: string | null };
  /** Set when the care team has it: "In care", and since when. */
  care: { sinceT: number; how: "acknowledged" | "updated" } | null;
  /** Routed and not acknowledged: when it was routed. */
  routedT: number | null;
  /** Routed, not acknowledged, and she has since reported that nobody picked up the care line: when. */
  noAnswerT?: number | null;
  /** Ranking tier: unacknowledged Level 3 first, then Level 2, then acknowledged Level 3, then the rest. */
  attention: number;
  /** Last band data at or before the clock. */
  syncT: number | null;
  /** When the latest night was scored (wake + 20 min), at or before the clock. */
  scoredT: number | null;
  /** Her phone is asking: since when, and the window after which the care team should reach out. */
  waiting?: { sinceT: number; windowMs: number; overdue: boolean } | null;
  /** The care team reached out about an unanswered check-in (state.outreach), in this episode. */
  outreach?: { t: number; text: string | null } | null;
  /** Unanswered past its window and nobody on the care team has reached out yet: the nurse's task. */
  unanswered?: boolean;
  /** Her one-tap answer, when she gave one ("rough_night"). */
  quick?: string | null;
}

/** What the care team recorded when it reached out, as it reads mid-sentence ("left a message"). */
export function outreachText(o: { text?: string | null } | null | undefined): string {
  const x = (o?.text ?? "").trim().replace(/[.!]+$/, "");
  return x ? lowerFirst(x) : "reached out";
}

/** The mother's one-tap answer in the clinician's words, or null. */
export function quickAnswerText(quick: string | null | undefined): string | null {
  return quick === "rough_night" ? "She says: rough night, I'm fine" : null;
}

/** The latest scored night at or before the clock. */
export function lastScoredT(p: { timeline: TimelineEntry[] }, t: number): number | null {
  let cur: number | null = null;
  for (const e of p.timeline) {
    if (e.t > t) break;
    if (e.kind === "night") cur = e.t;
  }
  return cur;
}

/** When the patient first became routed in the current episode (the moment both sides were notified). */
/** When she last reported that nobody picked up the care line, in this episode and before any acknowledgement. */
export function noAnswerSince(state: PatientState, t: number, live?: LiveEvent[] | null): number | null {
  if (state.status !== "routed" || state.acknowledged_t !== null) return null;
  const start = state.episode?.start_t ?? -Infinity;
  let last: number | null = null;
  for (const r of live ?? []) if (r.type === "care_noanswer" && r.t >= start && r.t <= t) last = r.t;
  return last;
}

export function routedSince(p: PatientIndex, state: PatientState, t: number, live?: LiveEvent[] | null): number | null {
  if (state.status !== "routed" || !state.episode) return null;
  const start = state.episode.start_t;
  const { list } = effectiveResponses(p, t, live ?? []);
  for (const r of list) {
    if (r.t < start) continue;
    if (stateAt(p, r.t, live).status === "routed") return r.t;
  }
  return null;
}

/** "short sleep (2.7 h)" -> "short sleep 2.7 h"; "baseline still forming (6 nights)" -> "baseline still forming, 6 nights". */
function plainReasons(text: string): string {
  return text.replace(/short sleep \(([^)]*)\)/g, "short sleep $1").replace(/\s*\(([^)]*)\)/g, ", $1");
}

/** If this timeline entry is a night the engine stepped down one grade for low confidence, the
 * reasons in plain words ("short sleep 2.7 h"); otherwise null. Uses the night result when the full
 * patient is loaded, and the engine's own reason string otherwise. */
export function steppedDown(entry: TimelineEntry | null, night?: Night | null): string | null {
  if (!entry || entry.kind !== "night") return null;
  if (night && night.date === entry.date) {
    if (!night.result?.downgraded_from) return null;
    const rs = night.result.confidence?.reasons ?? [];
    return rs.length ? rs.map(plainReasons).join("; ") : "low confidence";
  }
  const m = entry.reason.match(/^Low-confidence night \((.*)\), so it is stepped down/);
  return m ? plainReasons(m[1]) : null;
}

function hasSignals(e: TimelineEntry): boolean {
  return e.grade === "single" || e.grade === "mild" || e.grade === "strong";
}

/** The engine's "Above an absolute limit" entry: one night past a hard band limit, whatever her baseline. */
export function isHardLimit(e: Pick<TimelineEntry, "headline" | "reason"> | null | undefined): boolean {
  return Boolean(e && /absolute limit/i.test(`${e.headline} ${e.reason}`));
}

/** The engine's "One signal, off for several nights" entry: the same single signal off 3+ nights running. */
export function isPersistentSingle(e: Pick<TimelineEntry, "headline" | "reason"> | null | undefined): boolean {
  return Boolean(e && (/^One signal, off for several nights/i.test(e.headline) || /^One signal \(.*\) has been clearly off/i.test(e.reason)));
}

/** The moved signal of that night in real units ("sleeping heart rate 56 bpm, usually 52 to 55"), when the full patient is loaded. */
function movedSignalText(entry: TimelineEntry, night?: Night | null): string | null {
  if (!night || night.date !== entry.date) return null;
  const r = night.result;
  const key = r?.moved?.[0];
  const s = r?.signals?.find((x) => x.key === key);
  return s?.text ?? null;
}

/** Evidence for an entry in real units: its detail, unless that is only a count ("1 signals off baseline."). */
function entryEvidence(entry: TimelineEntry, night?: Night | null): string {
  if (/^\d+ signals? off baseline\.?$/i.test(entry.detail ?? "")) return movedSignalText(entry, night) ?? entry.reason;
  return entry.detail || entry.reason;
}

/** The one sentence for a ward row, in plain words, chosen by state. This is the star of the list. */
export function wardReason(
  p: PatientIndex,
  state: PatientState,
  entry: TimelineEntry | null,
  t: number,
  opts: { live?: LiveEvent[] | null; night?: Night | null } = {},
): Pick<WardRow, "kind" | "reason" | "care" | "routedT" | "noAnswerT"> {
  const none = { care: null, routedT: null };
  if (!entry) return { kind: "nodata", reason: { title: "No nights scored yet.", detail: null }, ...none };
  const care = latestCare(p, t, opts.live);
  const down = steppedDown(entry, opts.night);
  const when = entry.kind === "night" ? "Last night" : "Latest";

  switch (state.status) {
    case "routed": {
      if (state.acknowledged_t !== null) {
        return {
          kind: "in_care",
          reason: {
            title: care?.text ?? "Acknowledged by the care team.",
            detail: `Routed for: ${state.route ?? "her answers"}.`,
          },
          care: { sinceT: state.acknowledged_t, how: "acknowledged" },
          routedT: null,
        };
      }
      return {
        kind: "routed",
        reason: { title: `${capitalize(state.route)}.`, detail: state.criterion ? labelCriterion(state.criterion) : null },
        care: null,
        routedT: routedSince(p, state, t, opts.live),
        noAnswerT: noAnswerSince(state, t, opts.live),
      };
    }
    case "under_care": {
      const still = entry.level >= 1 && hasSignals(entry);
      return {
        kind: "in_care",
        reason: {
          title: care?.text ?? "Seen by the care team. Monitoring continues.",
          detail: still ? `${when} still away from her baseline: ${lowerFirst(entry.detail)}` : null,
        },
        care: care ? { sinceT: care.t, how: "updated" } : null,
        routedT: null,
      };
    }
    case "checkin": {
      const kind = state.prompt?.kind ?? state.episode?.kind;
      const needsCuff = kind ? Boolean(RULES.checkins[kind]?.needs_cuff) : false;
      const since = state.prompt?.since_t ?? state.episode?.start_t ?? entry.t;
      const ago = fmtRelative(since, t);
      const sent = ago === "just now" ? "just now" : ago;
      const route = state.route ?? "";
      let title: string;
      const overdue = t - since >= checkinOverdueMs(kind);
      const unansweredRoute = !route || route.startsWith("waiting for");
      if (state.outreach && unansweredRoute) {
        // the care team has chased it: say so, and that her answers are still missing
        title = `Care team reached out ${fmtRelative(state.outreach.t, t)}: ${outreachText(state.outreach)}. Still waiting for her answers.`;
      } else if (overdue && unansweredRoute) {
        // nothing in the app calls her: an unanswered check-in becomes the care team's job
        title = `No answer to her check-in for ${fmtRelative(since, t).replace(/ ago$/, "")}. Her care team should reach out.`;
      } else if (!route || route.startsWith("waiting for")) {
        title = needsCuff
          ? `Check-in and cuff reading requested ${sent}; waiting for her.`
          : `Check-in sent to her phone ${sent}; waiting for her answers.`;
      } else {
        title = `${capitalize(route)}. Check-in opened ${sent}.`;
      }
      // why it was sent: the latest flagged entry of this episode, in real units
      let why: TimelineEntry | null = null;
      for (const e of p.timeline) {
        if (e.t > t) break;
        if (e.t >= since && e.level >= 2) why = e;
      }
      const src = why ?? entry;
      const detail = isHardLimit(src)
        ? `Sent because: above an absolute limit on one night: ${lowerFirst(entryEvidence(src, opts.night))}`
        : `Sent because: ${lowerFirst(src.detail)}`;
      return { kind: "checkin", reason: { title, detail }, ...none };
    }
    case "reassured":
      return {
        kind: "reassured",
        reason: {
          title: `She answered: ${state.route ?? "nothing to route"}.`,
          detail: hasSignals(entry) ? `${when}: ${lowerFirst(entry.detail)}` : null,
        },
        ...none,
      };
    case "watch":
      if (down) {
        return {
          kind: "stepped_down",
          reason: { title: `Low-confidence night (${down}): stepped down one grade to a watch.`, detail: entry.detail },
          ...none,
        };
      }
      if (isHardLimit(entry)) {
        return {
          kind: "watch",
          reason: { title: `Above an absolute limit on one night: ${lowerFirst(entryEvidence(entry, opts.night))}`, detail: entry.reason || null },
          ...none,
        };
      }
      if (isPersistentSingle(entry)) {
        const nights = entry.reason.match(/for (\d+) nights/)?.[1];
        const signal = entry.reason.match(/^One signal \(([^)]*)\)/)?.[1];
        const moved = movedSignalText(entry, opts.night);
        return {
          kind: "watch",
          reason: {
            title: `One signal off for ${nights ?? "several"} nights: ${moved ?? signal ?? lowerFirst(entry.detail)}${/[.!?]$/.test(moved ?? signal ?? entry.detail) ? "" : "."}`,
            detail: "One signal alone is ignored on a single night; the same one off for three nights or more is a watch. She is not alerted.",
          },
          ...none,
        };
      }
      {
        // the nurse's question on a list of watches: which ones are not new
        const streak = (entry as TimelineEntry & { streak?: number }).streak ?? 0;
        const prefix = streak >= 2 ? `Night ${streak} of this watch. ` : "";
        return { kind: "watch", reason: { title: prefix + entry.reason, detail: entry.detail || null }, ...none };
      }
    default: {
      if (down) {
        return {
          kind: "stepped_down",
          reason: { title: `Low-confidence night (${down}): stepped down one grade, no action.`, detail: entry.detail },
          ...none,
        };
      }
      if (entry.grade === "single") {
        return { kind: "single", reason: { title: "One signal only, no action:", detail: lowerFirst(entry.detail) }, ...none };
      }
      if (entry.grade === "unscored") {
        return { kind: "quiet", reason: { title: `${entry.headline}.`, detail: entry.detail }, ...none };
      }
      return { kind: "quiet", reason: { title: entry.resolved ? "Back within her usual range." : "Within her usual range.", detail: null }, ...none };
    }
  }
}

/** Ranking tier. Unacknowledged "contact care team" is first; a row the care team already has
 * drops below anything still waiting on someone. */
/** After this long without an answer, a check-in is the care team's to chase. */
export const CHECKIN_OVERDUE_MS = 12 * 3600 * 1000;
/** Shorter window when the check-in asks for a cuff reading: it cannot wait half a day. */
export const CHECKIN_OVERDUE_URGENT_MS = 4 * 3600 * 1000;
/** The bleeding check: an unanswered one is the care team's within the half hour. */
export const CHECKIN_OVERDUE_BLEEDING_MS = 30 * 60 * 1000;

/** How long a check-in of this kind may sit unanswered before the care team should reach out:
 * 30 minutes for the bleeding check, 4 hours when it needs a cuff, 12 hours otherwise. */
export function checkinOverdueMs(kind: string | null | undefined): number {
  if (!kind) return CHECKIN_OVERDUE_MS;
  const spec = (RULES.checkins as Record<string, { needs_cuff?: boolean } | undefined>)[kind];
  if (kind === "hemorrhage") return CHECKIN_OVERDUE_BLEEDING_MS;
  return spec?.needs_cuff ? CHECKIN_OVERDUE_URGENT_MS : CHECKIN_OVERDUE_MS;
}

/** For a patient whose phone is asking: since when, the window for this kind of check-in, and whether it has passed. */
export function checkinWaiting(state: PatientState, t: number): { sinceT: number; windowMs: number; overdue: boolean } | null {
  if (state.status !== "checkin") return null;
  const since = state.prompt?.since_t ?? state.episode?.start_t ?? null;
  if (since === null) return null;
  const windowMs = checkinOverdueMs(state.prompt?.kind ?? state.episode?.kind);
  return { sinceT: since, windowMs, overdue: t - since >= windowMs };
}

export function checkinOverdue(state: PatientState, t: number): boolean {
  const since = state.prompt?.since_t ?? null;
  return state.status === "checkin" && since !== null && t - since >= checkinOverdueMs(state.prompt?.kind ?? state.episode?.kind);
}

export function attentionRank(state: PatientState, t?: number): number {
  if (state.status === "routed") return state.acknowledged_t === null ? 5 : 3;
  if (state.level >= 2) {
    // a check-in the care team has already chased drops below the ones nobody has touched
    if (state.status === "checkin" && state.outreach) return 3.5;
    return t !== undefined && checkinOverdue(state, t) ? 4.5 : 4;
  }
  if (state.status === "under_care") return 1;
  if (state.level >= 1) return 2;
  return 0;
}

export function buildWardRows(
  patients: PatientIndex[],
  t: number,
  live: Record<string, LiveEvent[]>,
  full?: Map<string, Patient> | null,
): WardRow[] {
  const rows: WardRow[] = patients.map((p) => {
    const lv = live[p.id];
    const state = stateAt(p, t, lv);
    const entry = latestEntry(p, t);
    const fp = full?.get(p.id) ?? null;
    const night = entry && fp ? (fp.nights.find((n) => n.date === entry.date) ?? null) : null;
    return {
      patient: p,
      state,
      entry,
      ...wardReason(p, state, entry, t, { live: lv, night }),
      attention: attentionRank(state, t),
      syncT: lastSyncT(p, t, fp),
      scoredT: lastScoredT(p, t),
      waiting: checkinWaiting(state, t),
      outreach: state.outreach ? { t: state.outreach.t, text: state.outreach.text ?? null } : null,
      unanswered: checkinOverdue(state, t) && !state.outreach && (!state.route || state.route.startsWith("waiting for")),
      quick: state.quick ?? null,
    };
  });
  rows.sort(
    (a, b) =>
      b.attention - a.attention ||
      urgencyRank(b.state.urgency) - urgencyRank(a.state.urgency) ||
      b.state.level - a.state.level ||
      b.state.score - a.state.score ||
      a.patient.id.localeCompare(b.patient.id),
  );
  return rows;
}

/** The ward in two labeled groups, each ranked: postpartum patients, and background real bands. */
export function splitWard(rows: WardRow[]): { postpartum: WardRow[]; background: WardRow[] } {
  return {
    postpartum: rows.filter((r) => r.patient.delivered !== null),
    background: rows.filter((r) => r.patient.delivered === null),
  };
}

// ---- night counts (the false-alarm answer) ----

export interface NightCounts {
  people: number;
  /** Nights with a formed baseline. */
  nights: number;
  /** Nothing moved. */
  quiet: number;
  /** One signal moved alone and was ignored (not stepped down). */
  single: number;
  /** Stepped down one grade for low confidence, in total and split by where the night ended. */
  steppedDown: number;
  steppedDownToQuiet: number;
  steppedDownToWatch: number;
  /** Level 1 nights: clinician only. */
  watch: number;
  /** Level 2 nights: her phone asks. */
  checkin: number;
}

/** Count scored nights by outcome, with the same definitions as engine/herbaseline/stats.py. */
export function countNights(patients: { nights: Night[] }[]): NightCounts {
  const c: NightCounts = { people: patients.length, nights: 0, quiet: 0, single: 0, steppedDown: 0, steppedDownToQuiet: 0, steppedDownToWatch: 0, watch: 0, checkin: 0 };
  for (const p of patients) {
    for (const n of p.nights) {
      const r = n.result;
      if (!r || r.grade === "unscored") continue;
      c.nights++;
      if (r.level === 1) c.watch++;
      if (r.level === 2) c.checkin++;
      if (r.downgraded_from) {
        c.steppedDown++;
        if (r.level === 0) c.steppedDownToQuiet++;
        else if (r.level === 1) c.steppedDownToWatch++;
      }
      if (r.level === 0 && r.grade === "single" && !r.downgraded_from) c.single++;
      if (r.level === 0 && r.grade === "none") c.quiet++;
    }
  }
  return c;
}

// ---- "ask the engine why not" ----

/** For a night the engine stayed quiet on (or stepped down), what would have had to be different
 * for it to count. Derived from the night's own signals and the engine's grading rule:
 * two signals clearly off is a clear night; three moved, or two with one clearly off, is a mild
 * one (a watch); anything less is ignored. Returns null when nothing truthful can be said. */
export function whyNotFlagged(r: NightResult | null | undefined): string | null {
  if (!r || r.grade === "unscored" || !Array.isArray(r.signals)) return null;
  const moved = r.signals.filter((s) => s.z >= ENGINE_Z_MILD);
  const clear = moved.filter((s) => s.z >= ENGINE_Z_STRONG).length;
  const n = moved.length;

  if (r.downgraded_from) {
    // the short-sleep penalty halves confidence; without it, would the night still be low confidence?
    const short = r.confidence.reasons.some((x) => x.startsWith("short sleep"));
    const onlyShort = short && r.confidence.value / 0.5 >= 0.55;
    const cond = onlyShort ? "With enough sleep to trust the night" : "On a night the engine could trust";
    return r.downgraded_from === "strong"
      ? `${cond}, this would have counted as a clear multi-signal night; two of those in a row prompt a check-in.`
      : `${cond}, this would have been a watch (clinician only; she is not asked anything).`;
  }
  if (r.grade !== "single" && r.grade !== "none") return null;
  if (n === 0) return "Two signals clearly off, or three outside her usual range on the same night, would have made it a watch.";
  if (n === 1 && clear === 1) return "One more signal outside her usual range on the same night would have made it a watch.";
  if (n === 1) return "One more signal clearly off, or two more outside her usual range, would have made it a watch.";
  if (n === 2 && clear === 0) return "A third signal outside her usual range, or either of these two moving further, would have made it a watch.";
  return null;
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
export function effectiveResponses(p: PatientIndex, t: number, live: LiveEvent[]): { list: Response[]; live: boolean } {
  const lv = live.filter((r): r is Response => isResponse(r) && r.t <= t);
  if (lv.length) return { list: [...lv].sort((a, b) => a.t - b.t), live: true };
  return { list: (p.scripted ?? []).filter((r) => r.t <= t).sort((a, b) => a.t - b.t), live: false };
}

export function buildEvents(p: PatientIndex, t: number, live: LiveEvent[]): PatientEvent[] {
  const out: PatientEvent[] = [];
  const { list: responses, live: isLive } = effectiveResponses(p, t, live);
  type Src =
    | { t: number; order: number; src: "entry"; e: TimelineEntry }
    | { t: number; order: number; src: "resp"; r: Response }
    | { t: number; order: number; src: "care"; c: CareEvent };
  const srcs: Src[] = [
    ...p.timeline.filter((e) => e.t <= t).map((e) => ({ t: e.t, order: 0, src: "entry" as const, e })),
    ...responses.map((r) => ({ t: r.t, order: 1, src: "resp" as const, r })),
    ...careEvents(p, t, live).map((c) => ({ t: c.t, order: 2, src: "care" as const, c })),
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
        title: s.c.type === "care_ack" ? "Care team acknowledged" : s.c.type === "care_resolved" ? "Care team closed the episode" : s.c.type === "care_partner" ? "Hand-off: someone reports having called for her" : s.c.type === "care_noanswer" ? "She called the care line and nobody picked up" : "Care team note",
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

export function buildDayCells(p: PatientIndex, t: number, live: LiveEvent[]): DayCell[] {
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
