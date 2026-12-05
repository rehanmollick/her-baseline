// View model for the patient page: event list, day strip, care state, schedule comparison and
// the handover note. Everything is derived from the artifacts through stateAt.

import { checkinOverdue, checkinOverdueMs } from "@/lib/derive";
import { DAY_MS } from "@/lib/config";
import { capitalize, dateKeyToMs, daysPostpartum, fmtDateKey, fmtDateTime, fmtRelative, fmtTime, levelName, localDateKey } from "@/lib/format";
import { RULES, evaluateBp, shockIndex } from "@/lib/rules";
import { stateAt } from "@/lib/state";
import type { Answers, CareEvent, CheckinKind, CuffResponse, LiveEvent, Night, Patient, PatientIndex, PatientState, Response, TimelineEntry, Urgency } from "@/lib/types";
import { criterionLabel, thermometerNote, fmtDuration, fmtSignal, fmtSigned, fmtTempBoth, plural } from "./fmt";
import { ackIntervalLine, fmtInterval, hardLimits, outreachWhat, pulseUntrusted, quickLine, rawTrust, untrustedReason, UNTRUSTED_DRIFT, persistentSingle, persistentTitle, prospective, routeCause, routedLine, steppedLine, urgencyShort, vignetteExtras, type RouteHistory } from "./extra";

const URG: Record<string, number> = { same_day: 1, now: 2 };
const urgRank = (u: Urgency) => (u ? (URG[u] ?? 0) : 0);

function isCare(r: { type: string }): boolean {
  return r.type.startsWith("care_");
}

// ---------------------------------------------------------------- care state

export interface CareInfo {
  /** The care team has her: routed and acknowledged, or the episode was closed. */
  inCare: boolean;
  latest: (CareEvent & { live?: boolean }) | null;
  ackT: number | null;
}

/** Scripted care events plus acknowledgements clicked live, up to the clock. */
export function careEvents(p: PatientIndex, t: number, live: LiveEvent[]): (CareEvent & { live?: boolean })[] {
  const scripted = (p.care ?? []).filter((c) => c.t <= t);
  const lv = live.filter((c) => isCare(c) && c.t <= t).map((c) => ({ ...(c as unknown as CareEvent), live: true }));
  return [...scripted, ...lv].sort((a, b) => a.t - b.t);
}

export function careInfo(p: PatientIndex, state: PatientState, t: number, live: LiveEvent[]): CareInfo {
  const all = careEvents(p, t, live);
  const inCare = state.status === "under_care" || (state.status === "routed" && state.acknowledged_t !== null);
  // only care events that belong to the current episode
  const from = state.status === "routed" ? (state.acknowledged_t ?? Infinity) : -Infinity;
  // an outreach about an unanswered check-in is not a care note on a routed episode
  const relevant = all.filter((c) => c.t >= from && c.type !== "care_outreach" && c.type !== "care_partner" && c.type !== "care_noanswer");
  return { inCare, latest: relevant.length ? relevant[relevant.length - 1] : null, ackT: state.acknowledged_t };
}

// ---------------------------------------------------------------- unanswered check-in

export interface Unanswered {
  sinceT: number;
  /** how long the check-in may sit before it is the care team's to chase */
  windowMs: number;
  overdue: boolean;
  outreach: { t: number; what: string } | null;
}

/** The open check-in, whether its window has passed, and any outreach the care team recorded. */
export function unanswered(state: PatientState, t: number): Unanswered | null {
  if (state.status !== "checkin") return null;
  const sinceT = state.prompt?.since_t ?? state.episode?.start_t ?? null;
  if (sinceT === null) return null;
  const o = state.outreach ?? null;
  return {
    sinceT,
    windowMs: checkinOverdueMs(state.prompt?.kind ?? state.episode?.kind),
    overdue: checkinOverdue(state, t),
    outreach: o && o.t <= t ? { t: o.t, what: outreachWhat(o.text) } : null,
  };
}

/** "3 days", "14 h", "25 min" */
function fmtFor(ms: number): string {
  if (ms < 3600000) return `${Math.max(1, Math.round(ms / 60000))} min`;
  if (ms < 2 * DAY_MS) return `${Math.round(ms / 3600000)} h`;
  return `${Math.round(ms / DAY_MS)} days`;
}

/** "Care team reached out 10 min ago: left a message. Still waiting for her answers." */
export function outreachLine(u: Unanswered, t: number): string | null {
  return u.outreach ? `Care team reached out ${fmtRelative(u.outreach.t, t)}: ${u.outreach.what}. Still waiting for her answers.` : null;
}

/** Header line under the level chip. */
/** Why a night is quiet: in range, one signal alone, or stepped down for low confidence. */
function quietKind(night?: Night | null): "range" | "single" | "held" {
  const r = night?.result;
  if (!r) return "range";
  if (r.downgraded_from) return "held";
  if (r.grade === "single") return "single";
  return "range";
}

export function statusLine(state: PatientState, care: CareInfo, t: number, night?: Night | null, route?: RouteHistory | null): string {
  switch (state.status) {
    case "routed":
      if (care.ackT !== null) return `In care · acknowledged ${fmtRelative(care.ackT, t)}`;
      if (!route) return "Routed to the care team · not yet acknowledged";
      return route.steppedUp
        ? `Not yet acknowledged · ${urgencyShort(route.current.urgency)} reached ${fmtRelative(route.current.t, t)} (first routed ${fmtTime(route.first.t)})`
        : `Not yet acknowledged · routed ${fmtRelative(route.first.t, t)}`;
    case "under_care":
      return "In care · episode closed by the care team, monitoring continues";
    case "checkin": {
      const u = unanswered(state, t);
      if (u?.outreach) return `Check-in unanswered · care team reached out ${fmtRelative(u.outreach.t, t)}`;
      if (u?.overdue) return `Check-in unanswered for ${fmtFor(t - u.sinceT)} · the care team's to chase`;
      return "Check-in sent to her phone; waiting for her";
    }
    case "reassured":
      return "She answered; nothing to route. Still watching";
    case "watch":
      return "Care team is watching; she is not alerted";
    default: {
      const q = quietKind(night);
      return q === "held" ? "Quiet: signals moved on a low-confidence night, held back" : q === "single" ? "Quiet: one signal moved alone, ignored by design" : "Quiet: within her usual range";
    }
  }
}

function fmtIntervalMin(ms: number): string {
  const min = Math.max(0, Math.round(ms / 60000));
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}`;
}

// ---------------------------------------------------------------- answers

/** One line for what she answered. Context-only yeses are not symptoms. */
export function answersSummary(kind: CheckinKind, answers: Answers, list = true): string {
  const spec = RULES.checkins[kind];
  if (!spec) return "";
  const yes = spec.questions.filter((q) => answers[q.id]);
  const total = spec.questions.length;
  // a red-flag yes ends the check-in at once, so later questions were never asked
  const asked = spec.questions.filter((q) => answers[q.id] !== undefined).length;
  const of = asked < total ? `${asked} asked (a red-flag answer ended the questions; ${total - asked} not asked)` : `${total} questions`;
  if (yes.length === 0) return `No to all ${total} questions`;
  if (yes.every((q) => q.group === "context")) return "She answered: an everyday reason, no worrying symptoms";
  const symptoms = yes.filter((q) => q.group !== "context");
  return `Yes to ${symptoms.length} of ${of}${list ? `: ${symptoms.map((q) => q.text).join(" · ")}` : ""}`;
}

// ---------------------------------------------------------------- events

export interface PatientEvent {
  t: number;
  kind: "level" | "checkin_sent" | "answers" | "cuff" | "care" | "handoff";
  title: string;
  detail?: string | null;
  level?: number;
  urgency?: Urgency;
  live?: boolean;
  /** neutral "In care" badge instead of a level chip */
  inCare?: boolean;
}

/** Her responses that count at time t: live ones replace the script once any exist. */
function effectiveResponses(p: PatientIndex, t: number, live: LiveEvent[]): { list: Response[]; live: boolean } {
  const lv = live.filter((r): r is Response => !isCare(r) && r.t <= t);
  if (lv.length) return { list: lv, live: true };
  return { list: (p.scripted ?? []).filter((r) => r.t <= t), live: false };
}

/** Newest first. Events that share a timestamp keep causal order: answers, cuff 1, cuff 2, then the
 * level change they caused (so in the newest-first list the level change sits above its readings). */
export function buildEvents(p: PatientIndex, t: number, live: LiveEvent[]): PatientEvent[] {
  const { list: responses, live: isLive } = effectiveResponses(p, t, live);
  type Src =
    | { t: number; order: number; seq: number; src: "entry"; e: TimelineEntry }
    | { t: number; order: number; seq: number; src: "resp"; r: Response }
    | { t: number; order: number; seq: number; src: "care"; c: CareEvent & { live?: boolean } };
  const srcs: Src[] = [
    ...p.timeline.filter((e) => e.t <= t).map((e, i) => ({ t: e.t, order: 0, seq: i, src: "entry" as const, e })),
    ...responses.map((r, i) => ({ t: r.t, order: r.type === "checkin" ? 1 : 2, seq: i, src: "resp" as const, r })),
    ...careEvents(p, t, live).map((c, i) => ({ t: c.t, order: 3, seq: i, src: "care" as const, c })),
  ].sort((a, b) => a.t - b.t || a.order - b.order || a.seq - b.seq);

  const out: PatientEvent[] = [];
  let prev: PatientState | null = null;
  let cuffN = 0;
  let cuffEpisode: number | null = null;
  let routedFirstT: number | null = null;
  let routedStepped = false;
  for (let i = 0; i < srcs.length; ) {
    let j = i;
    while (j < srcs.length && srcs[j].t === srcs[i].t) j++;
    const group = srcs.slice(i, j);
    const st = stateAt(p, group[0].t, live);
    const changed = !prev || prev.level !== st.level || prev.status !== st.status || prev.urgency !== st.urgency;
    const ackNow = st.status === "routed" && st.acknowledged_t !== null && (!prev || prev.acknowledged_t === null);
    let entry: TimelineEntry | null = null;
    const pending: PatientEvent[] = [];
    for (const s of group) {
      if (s.src === "entry") entry = s.e;
      else if (s.src === "resp") {
        const r = s.r;
        if (r.type === "checkin") {
          const temp = r.temperature_c;
          pending.push({
            t: r.t,
            kind: "answers",
            title: "She answered the check-in",
            detail: (quickLine(r.quick) ?? answersSummary(r.kind, r.answers)) + (temp !== null && temp !== undefined ? ` · Thermometer reading ${fmtTempBoth(temp)}` : ""),
            live: isLive,
          });
        } else {
          const ep = st.episode?.start_t ?? null;
          if (ep !== cuffEpisode) {
            cuffEpisode = ep;
            cuffN = 0;
          }
          cuffN++;
          pending.push({
            t: r.t,
            kind: "cuff",
            title: `Cuff reading ${cuffN}: ${r.systolic}/${r.diastolic} mmHg`,
            detail: r.heart_rate ? `Heart rate ${r.heart_rate} bpm` : null,
            live: isLive,
          });
        }
      } else {
        const c = s.c;
        pending.push({
          t: c.t,
          kind: c.type === "care_partner" || c.type === "care_noanswer" ? "handoff" : "care",
          title:
            c.type === "care_ack"
              ? `Care team acknowledged${routedFirstT !== null && prev?.status === "routed" && prev.acknowledged_t === null ? `, ${fmtIntervalMin(c.t - routedFirstT)} after ${routedStepped ? "first routing" : "routing"}` : ""}`
              : c.type === "care_resolved"
                ? "Care team closed the episode"
                : c.type === "care_outreach"
                  ? `Care team reached out about the unanswered check-in: ${outreachWhat(c.text)}`
                  : c.type === "care_noanswer"
                    ? "She called the care line and nobody picked up. Call her"
                    : c.type === "care_partner"
                    ? `Hand-off: someone she sent it to reports having called ${/911/.test(c.text) ? "911" : "the care line"} for her. This is not the care team's acknowledgement`
                    : "Care team note",
          detail: c.type === "care_outreach" ? (st.status === "checkin" ? "Still waiting for her answers." : null) : c.text,
          live: c.live,
          inCare: c.type !== "care_partner" && c.type !== "care_noanswer",
        });
      }
    }
    // answers and cuffs first; a care event is itself the cause of an in-care change
    out.push(...pending);
    if (changed && (prev || st.level > 0)) {
      const tt = group[0].t;
      const liveCaused = isLive && group.some((s) => s.src === "resp");
      if (st.status === "checkin" && prev?.status !== "checkin") {
        const kind = st.prompt?.kind;
        const spec = kind ? RULES.checkins[kind] : null;
        out.push({
          t: tt,
          kind: "checkin_sent",
          title: spec?.needs_cuff ? "Level 2: check-in and cuff reading requested on her phone" : "Level 2: check-in sent to her phone",
          detail: entry ? `${entry.reason}${entry.kind === "intraday" ? ` ${entry.detail}` : ""}` : capitalize(st.route),
          level: 2,
        });
      } else if (st.status === "checkin") {
        out.push({ t: tt, kind: "level", title: `Level 2: ${capitalize(st.route) || "still waiting for her"}`, detail: null, level: 2, live: liveCaused });
      } else if (st.status === "routed") {
        // two explicit events when the urgency changes: first routed, then stepped up (or down)
        const resp = group.filter((s): s is Extract<Src, { src: "resp" }> => s.src === "resp").map((s) => s.r);
        const cause = routeCause(resp, cuffN, st.route);
        const wasRouted = prev?.status === "routed";
        const step = { t: tt, urgency: st.urgency, cause };
        let title: string;
        if (!wasRouted) {
          routedFirstT = tt;
          routedStepped = false;
          title = routedLine(step);
        } else if (urgRank(st.urgency) > urgRank(prev!.urgency)) {
          routedStepped = true;
          title = steppedLine(step);
        } else {
          title = `Now ${urgencyShort(st.urgency)} ${fmtTime(tt)} ${cause}`.trim();
        }
        const crit = st.criterion ? `${criterionLabel(st.criterion)}: ${st.criterion}` : "";
        out.push({
          t: tt,
          kind: "level",
          title: `${title}: ${st.route ?? ""}`.replace(/: $/, ""),
          detail: [crit, wasRouted && routedFirstT !== null ? `First routed ${fmtTime(routedFirstT)}; this is when the current urgency was reached` : ""].filter(Boolean).join(" · ") || null,
          level: 3,
          urgency: st.urgency,
          live: liveCaused,
        });
      } else if (st.status === "under_care") {
        out.push({ t: tt, kind: "level", title: "In care: episode closed, monitoring continues", detail: null, inCare: true });
      } else if (st.status === "reassured") {
        out.push({ t: tt, kind: "level", title: `Level 1: ${capitalize(st.route)}`, detail: null, level: 1, live: liveCaused });
      } else if (st.status === "watch") {
        out.push({ t: tt, kind: "level", title: "Level 1: watch (clinician only; she is not alerted)", detail: entry ? entry.reason : null, level: 1 });
      } else {
        out.push({ t: tt, kind: "level", title: "Level 0: quiet", detail: entry ? entry.reason : null, level: 0 });
      }
    } else if (ackNow && !pending.some((e) => e.kind === "care")) {
      out.push({ t: group[0].t, kind: "care", title: "Care team acknowledged", detail: null, inCare: true });
    }
    prev = st;
    i = j;
  }
  return out.reverse();
}

// ---------------------------------------------------------------- day strip

export interface DayCell {
  date: string;
  /** Highest displayed level reached that day (what the header chip showed at its worst). */
  level: number;
  urgency: Urgency;
  /** The care team had her for the whole day (acknowledged before it began, or episode closed). */
  inCare: boolean;
  /** the care team closed the episode by the end of the day */
  closed: boolean;
  future: boolean;
}

/** One cell per calendar day (Central). Each cell is the highest level stateAt displayed that day. */
export function buildDayCells(p: PatientIndex, t: number, live: LiveEvent[], days = 14): DayCell[] {
  if (!p.timeline.length) return [];
  const firstDay = dateKeyToMs(localDateKey(p.timeline[0].t));
  const lastDay = dateKeyToMs(localDateKey(Math.max(p.timeline[p.timeline.length - 1].t, p.last_data_t ?? 0)));
  const todayStart = dateKeyToMs(localDateKey(t));
  const end = Math.min(lastDay, Math.max(todayStart + 2 * DAY_MS, firstDay));
  const start = Math.max(firstDay, end - (days - 1) * DAY_MS);
  const moments = [...p.timeline.map((e) => e.t), ...(p.scripted ?? []).map((r) => r.t), ...(p.care ?? []).map((c) => c.t), ...live.map((r) => r.t)];
  const cells: DayCell[] = [];
  for (let d = start; d <= end + 1; d += DAY_MS) {
    const date = localDateKey(d + DAY_MS / 2);
    const dayStart = dateKeyToMs(date);
    const dayEnd = dayStart + DAY_MS - 1;
    if (dayStart > t) {
      cells.push({ date, level: 0, urgency: null, inCare: false, closed: false, future: true });
      continue;
    }
    const upto = Math.min(dayEnd, t);
    const probes = [dayStart, upto, ...moments.filter((x) => x >= dayStart && x <= upto)];
    let level = 0;
    let urgency: Urgency = null;
    let inCare = true;
    for (const x of probes) {
      const st = stateAt(p, x, live);
      if (st.level > level || (st.level === level && urgRank(st.urgency) > urgRank(urgency))) {
        level = st.level;
        urgency = st.urgency;
      }
      if (!(st.status === "under_care" || (st.status === "routed" && st.acknowledged_t !== null))) inCare = false;
    }
    cells.push({ date, level, urgency, inCare, closed: stateAt(p, upto, live).status === "under_care", future: false });
  }
  return cells;
}

// ---------------------------------------------------------------- schedule comparison ("without the band")

export interface ScheduleComparison {
  what: string;
  date: string;
  /** whole days from the demo clock to the scheduled contact (negative when it has passed) */
  inDays: number;
  flaggedT: number;
  flaggedDay: number | null;
}

/** Only a schedule comparison: when she would next have been seen on the routine pathway, against
 * the day this flagged. Shown once she first reaches level 2. No outcome is implied. */
export function scheduleComparison(p: PatientIndex, t: number): ScheduleComparison | null {
  const nsc = p.vignette?.next_scheduled_contact;
  if (p.source !== "simulated" || !nsc?.date) return null;
  const first = p.timeline.find((e) => e.level >= 2);
  if (!first || first.t > t) return null;
  const inDays = Math.floor((dateKeyToMs(nsc.date) - dateKeyToMs(localDateKey(t))) / DAY_MS);
  return { what: nsc.what, date: nsc.date, inDays, flaggedT: first.t, flaggedDay: daysPostpartum(p.delivered, first.t) };
}

export function scheduleLine(s: ScheduleComparison): string {
  const when = s.inDays > 0 ? `in ${plural(s.inDays, "day")}` : s.inDays === 0 ? "today" : `${plural(-s.inDays, "day")} ago`;
  return `Next scheduled contact without the band: ${s.what}, ${fmtDateKey(s.date)} (${when}). Flagged here on ${
    s.flaggedDay !== null ? `day ${s.flaggedDay}` : fmtDateKey(localDateKey(s.flaggedT))
  }.`;
}

// ---------------------------------------------------------------- cuff verdict

export interface CuffVerdict {
  text: string;
  level: number;
  urgency: Urgency;
  criterion: string | null;
}

/** The worst outcome across the blood pressure thresholds and the shock index (whenever a reading has a pulse). */
export function cuffVerdict(cuffs: CuffResponse[], kind: CheckinKind | null): CuffVerdict | null {
  if (!cuffs.length) return null;
  const bp = evaluateBp(cuffs.map((c) => ({ systolic: c.systolic, diastolic: c.diastolic })));
  let best: CuffVerdict = { text: capitalize(bp.route ?? ""), level: bp.level ?? 0, urgency: bp.urgency, criterion: bp.criterion };
  {
    let hr: number | null = null;
    for (let i = cuffs.length - 1; i >= 0 && hr === null; i--) hr = cuffs[i].heart_rate || null;
    if (hr) {
      const si = shockIndex(hr, cuffs[cuffs.length - 1].systolic);
      if (si.level && (si.level > best.level || (si.level === best.level && urgRank(si.urgency) > urgRank(best.urgency)))) {
        best = {
          text: `Shock index ${si.value.toFixed(2)}: ${si.urgency === "now" ? "call now" : "same-day call recommended"}`,
          level: si.level,
          urgency: si.urgency,
          criterion: si.criterion,
        };
      } else if (kind === "hemorrhage" && !si.level && best.level <= 1) {
        best = { ...best, text: `${best.text.replace(/;.*$/, "")}; shock index ${si.value.toFixed(2)}, below ${RULES.shock_index.flag.value}` };
      }
    }
  }
  return best;
}

// ---------------------------------------------------------------- suggested action

export interface ActionCopy {
  headline: string;
  body: string;
}

export function actionCopy(p: PatientIndex, state: PatientState, care: CareInfo, night?: Night | null, t?: number): ActionCopy {
  const kind = state.episode?.kind ?? null;
  switch (state.status) {
    case "routed":
      return {
        headline: capitalize(state.route),
        body: care.ackT !== null
          ? `The care team has acknowledged this and is acting on it (${state.urgency === "now" ? "urgency: call now" : "urgency: same day"}). No further action is suggested here; her app now says her care team is on this.`
          : state.emergency_first
          ? "Emergency first. Her app is telling her to call emergency services now, then her care team. Call her to confirm help is on the way."
          : state.urgency === "now"
            ? "Call her now. Her answers and readings crossed an urgent threshold. Her app is showing call-now guidance and the emergency number."
            : "Call her today. Her patterns have changed and her answers fit a pattern her care team should check. Her app is asking her to call the same day.",
      };
    case "checkin":
      if (t !== undefined) {
        const u = unanswered(state, t);
        const line = u ? outreachLine(u, t) : null;
        if (u && line) {
          return {
            headline: "Reached out. Waiting for her answers",
            body: `Her check-in has been on her phone for ${fmtFor(t - u.sinceT)}. If she answers, the routing follows her answers as usual.`,
          };
        }
        if (u?.overdue) {
          return {
            headline: "No answer yet: reach out to her",
            body: `Her check-in has been waiting for ${fmtFor(t - u.sinceT)}; this kind is the care team's to chase after ${fmtInterval(u.windowMs)}. Nothing in the app calls her: a phone call or message to ask the same questions, then record it here.`,
          };
        }
      }
      return {
        headline: RULES.checkins[kind ?? "general"]?.needs_cuff ? "Waiting for her check-in and cuff readings" : "Waiting for her check-in answers",
        body: `${capitalize(state.route) || "Her phone is asking a few targeted questions"}. No call is needed yet; this moves to the care team only if her answers or readings cross a criterion.`,
      };
    case "reassured":
      return { headline: "No call needed", body: `${capitalize(state.route)}.` };
    case "under_care":
      return {
        headline: "In care. No new action",
        body: `${care.latest?.text ?? "The care team closed this episode."} The band keeps scoring her nights; a new check-in is held back while she recovers.`,
      };
    case "watch":
      return {
        headline: "No action. Watching quietly",
        body: "Her patterns have changed, but not enough to ask her anything. She is not alerted. A second night, or a rising pattern, would send a check-in to her phone.",
      };
    default: {
      const q = quietKind(night);
      return {
        headline: "No action",
        body:
          q === "held"
            ? "Signals moved, but on a short or low-confidence night, so the engine stepped the night down. Nothing is sent to her; the next full night decides."
            : q === "single"
              ? "One signal moved on its own. A single signal is ignored by design; nothing is sent to her."
              : "Her signals are within her own usual range.",
      };
    }
  }
}

// ---------------------------------------------------------------- handover note (SBAR)

function urgencyWords(u: Urgency): string {
  return u === "now" ? "call now" : u === "same_day" ? "same-day call" : "no call needed";
}

export function handoverNote(args: {
  patient: Patient;
  state: PatientState;
  night: Night | null;
  entry: TimelineEntry | null;
  care: CareInfo;
  t: number;
  pulseThreshold?: number;
  route?: RouteHistory | null;
}): string {
  const { patient: p, state, night, entry, care, t } = args;
  const route = args.route ?? null;
  const r = night?.result ?? null;
  const kind = state.episode?.kind ?? null;
  const spec = kind ? RULES.checkins[kind] : null;
  const action = actionCopy(p, state, care, night, t);
  const un = unanswered(state, t);
  const L: string[] = [];
  L.push(`HANDOVER NOTE (SBAR) · ${p.display} · ${fmtDateTime(t)} Central (demo clock)`);
  L.push(p.source === "simulated" ? "Simulated patient. Not a real person." : "Real band data. Hackathon wearer, not a postpartum patient.");
  L.push("");

  L.push("SITUATION");
  L.push(`- Level ${state.level}: ${levelName(state.level)}${state.level === 3 ? ` (${urgencyWords(state.urgency)})` : ""}.`);
  if (state.route) L.push(`- Route: ${capitalize(state.route)}.`);
  if (route) {
    L.push(`- ${routedLine(route.first)}.`);
    if (route.steppedUp) L.push(`- ${steppedLine(route.current)}.`);
  }
  if (state.status === "routed") {
    const iv = ackIntervalLine(route, care.ackT);
    L.push(`- ${care.ackT !== null ? `Acknowledged by the care team at ${fmtDateTime(care.ackT)}.${iv ? ` ${iv}.` : ""}` : "Not yet acknowledged by the care team."}`);
  }
  if (un?.outreach) L.push(`- Care team reached out at ${fmtDateTime(un.outreach.t)} (${fmtRelative(un.outreach.t, t)}): ${un.outreach.what}. Still waiting for her answers.`);
  else if (un?.overdue) L.push(`- Check-in unanswered for ${fmtFor(t - un.sinceT)} (on her phone since ${fmtDateTime(un.sinceT)}); the care team's to chase after ${fmtInterval(un.windowMs)}. No outreach recorded yet.`);
  else if (state.outreach && state.outreach.t <= t) L.push(`- Care team reached out at ${fmtDateTime(state.outreach.t)} about the check-in: ${outreachWhat(state.outreach.text)}.`);
  if (care.inCare && care.latest) L.push(`- Latest care note (${fmtDateTime(care.latest.t)}): ${care.latest.text}`);
  L.push("");

  L.push("BACKGROUND");
  const dpp = daysPostpartum(p.delivered, t);
  if (dpp !== null && dpp >= 0) L.push(`- Day ${dpp} postpartum.`);
  if (p.vignette) {
    L.push(`- Age ${p.vignette.age}. ${p.vignette.delivery}. ${p.vignette.feeding}.`);
    L.push(`- ${p.vignette.summary}`);
    if (p.vignette.risk_factors.length) L.push(`- Risk factors: ${p.vignette.risk_factors.join("; ")}.`);
    for (const x of vignetteExtras(p.vignette)) L.push(`- ${x.label}: ${x.value}${/[.!?]$/.test(x.value) ? "" : "."}`);
  } else {
    L.push(`- ${p.story}`);
  }
  L.push(`- Data: ${p.source === "simulated" ? "Simulated patient" : "Real band data"}. ${p.tag_detail.replace(/^(Simulated patient|Real band data)[.,]?\s*/i, "").replace(/\.$/, "")}.`.replace(/\. \.$/, "."));
  L.push("");

  L.push("ASSESSMENT");
  if (entry && entry.kind === "intraday" && (!night || entry.t >= night.t)) {
    L.push(`- Daytime pattern at ${fmtDateTime(entry.t)}: ${entry.detail}`);
  }
  if (night && r) {
    const moved = r.signals.filter((s) => s.direction === "worse");
    L.push(`- Night of ${fmtDateKey(night.date)} against her own baseline (${fmtDuration(night.asleep_hours)} asleep, confidence ${r.confidence.label}):`);
    const limits = hardLimits(r);
    for (const h of limits) L.push(`    ABOVE AN ABSOLUTE LIMIT (ours, one night is enough): ${h.text}.`);
    const ps = persistentSingle(r);
    if (ps) L.push(`    ${persistentTitle(ps)}${ps.signal ? ` (${ps.signal.label})` : ""}: a quiet watch, she is not alerted.`);
    if (moved.length) {
      for (const s of moved) {
        const f = fmtSignal(s);
        L.push(`    ${capitalize(s.label)} ${f.value} ${s.unit}, usually ${f.range} (${s.word} than usual)`);
      }
    } else {
      L.push("    No signal moved in the direction of concern.");
    }
    if (r.pattern_text) L.push(`- Pattern: ${r.pattern_text}`);
    if (r.pattern_evidence.length) L.push(`- Pattern evidence: ${r.pattern_evidence.join("; ")}.`);
    if (night.pulse_drift !== null && night.pulse_drift !== undefined && (night.pulse_screen_positive || r.pattern === "hypertensive" || r.pattern === "pulse_watch")) {
      const pro = prospective(night);
      L.push(
        `- Pulse-shape screen: ${night.pulse_screen_positive ? "positive" : "not positive"}, drift ${fmtSigned(night.pulse_drift, 1)} against her own pulse shape (positive at +${(args.pulseThreshold ?? 2).toFixed(1)} or more)${
          p.source === "simulated" ? "; simulated drift" : "; from raw band PPG, hindsight baseline (leave-one-out)"
        }.${pro ? ` Prospective (earlier nights only${pro.n !== null ? `, ${pro.n} nights` : ""}): ${fmtSigned(pro.drift, 1)}, ${pro.positive ? "positive" : "not positive"}.` : ""} A screen suggests a cuff check; it is not a measurement.`,
      );
    }
    if (pulseUntrusted(night)) {
      const tr = rawTrust(night);
      L.push(`- Pulse-shape drift: ${UNTRUSTED_DRIFT}${tr ? ` (${untrustedReason(tr)})` : ""}. The night is kept out of her pulse-shape baseline.`);
    }
    if (r.streak > 0) L.push(`- ${plural(r.streak, "night")} away from baseline${r.streak > 1 ? " in a row" : ""}.`);
  }
  if (spec && state.answers) {
    const ql = quickLine(state.quick);
    if (ql) L.push(`- Her answers (${spec.title}): ${ql}.`);
    else {
      L.push(`- Her answers (${spec.title}):`);
      for (const q of spec.questions) {
        const a = state.answers[q.id];
        L.push(`    ${a ? "YES" : a === false ? "no " : "-  "}  ${q.text}`);
      }
    }
    if (state.temperature_c !== null && state.temperature_c !== undefined) {
      L.push(`- Thermometer reading: ${fmtTempBoth(state.temperature_c)} (${thermometerNote(state.temperature_c, RULES)}).`);
    }
  } else if (spec && state.prompt) {
    L.push(`- Check-in on her phone since ${fmtDateTime(state.prompt.since_t)}; no answers yet.`);
  }
  if (state.cuff.length) {
    L.push("- Cuff readings:");
    state.cuff.forEach((c, i) => {
      const siAll = c.heart_rate ? shockIndex(c.heart_rate, c.systolic) : null;
      const si = kind === "hemorrhage" || (siAll && siAll.level) ? siAll : null;
      L.push(
        `    ${i + 1}. ${fmtTime(c.t)}  ${c.systolic}/${c.diastolic} mmHg${c.heart_rate ? `, heart rate ${c.heart_rate} bpm` : ""}${
          si ? `, shock index ${si.value.toFixed(2)}` : ""
        }`,
      );
    });
    const v = cuffVerdict(state.cuff, kind);
    if (v) L.push(`    Reading of the rule: ${v.text}.`);
  }
  if (state.criterion) L.push(`- ${criterionLabel(state.criterion)}: ${state.criterion}.`);
  else if (r?.rule) {
    const driven = r.level >= 1 && (r.grade === "none" || r.grade === "single") && !r.downgraded_from;
    L.push(driven ? `- What raised the level (our rule): ${r.headline}. Nightly baseline score (not what flagged her): ${r.rule}, score ${r.score} of 100.` : `- Our rule (signals only): ${r.rule}.`);
  }
  L.push("");

  L.push("RECOMMENDATION");
  L.push(`- ${action.headline}. ${action.body}`);
  if (kind === "hypertensive" || p.condition === "hypertensive") L.push("- Postpartum preeclampsia can appear days to weeks after birth.");
  L.push("- Flag and route only; not a diagnosis. Clinical judgement decides what happens next.");
  L.push("- Not a medical device. Demonstration only.");
  return L.join("\n");
}
