// The loop as the care team sees it: a few short steps, each from real state.
// Status words are four words or fewer.

import { CHIP } from "@/components/her/HerApp";
import { RULES } from "@/lib/rules";
import { liveStateAt as stateAt } from "@/lib/liveState";
import { isCareEvent, isResponse } from "@/lib/types";
import type { CuffResponse, LiveEvent, Night, Patient, PatientIndex, PatientState, Response } from "@/lib/types";

export type Tone = 0 | 1 | 2 | 3 | "care" | "calm";

export interface Status {
  word: string;
  tone: Tone;
  /** solid paint (urgent and not yet acknowledged) */
  loud: boolean;
}

/** The night behind the current state (the timeline entry it came from). */
export function currentNight(p: Patient, s: PatientState): Night | null {
  return s.entry_t === null ? null : (p.nights.find((n) => n.t === s.entry_t) ?? null);
}

/** clear: several systems off, or one signal off for nights. mild: a small one-night change.
 *  short: a night too short to trust, stepped down. Mild and short are shown calmer. */
export type WatchKind = "clear" | "mild" | "short";

export function watchKind(p: Patient, s: PatientState): WatchKind | null {
  if (s.status !== "watch") return null;
  const r = currentNight(p, s)?.result;
  if (!r) return "clear";
  if (r.downgraded_from) return "short";
  if (r.grade === "mild" && !r.persistent_single) return "mild";
  return "clear";
}

export function statusOf(s: PatientState, wk: WatchKind | null = null): Status {
  switch (s.status) {
    case "routed":
      if (s.acknowledged_t !== null) return { word: "Acknowledged", tone: "care", loud: false };
      if (s.emergency_first) return { word: "Emergency", tone: 3, loud: true };
      return s.urgency === "now" ? { word: "Call now", tone: 3, loud: true } : { word: "Call today", tone: 3, loud: false };
    case "checkin":
      return s.answers ? { word: "Waiting for cuff", tone: 2, loud: false } : { word: "Check-in sent", tone: 2, loud: false };
    case "reassured":
      return { word: "Stood down", tone: 0, loud: false };
    case "under_care":
      return { word: "Resolved", tone: "care", loud: false };
    case "watch":
      if (wk === "short") return { word: "Short night", tone: "calm", loud: false };
      if (wk === "mild") return { word: "Mild night", tone: "calm", loud: false };
      return { word: "Watching", tone: 1, loud: false };
    default:
      return { word: "Quiet", tone: 0, loud: false };
  }
}

export const TONE_COLOR: Record<string, { solid: string; soft: string; fg: string }> = {
  "0": { solid: "#3fa37c", soft: "#e7f3ec", fg: "#23704f" },
  "1": { solid: "#e2a336", soft: "#fbf0d9", fg: "#8a5a00" },
  "2": { solid: "#ec7a45", soft: "#fde8dc", fg: "#a3441a" },
  "3": { solid: "#e5484d", soft: "#fce4e5", fg: "#b4232b" },
  care: { solid: "#5b54d6", soft: "#eeedfb", fg: "#3f39b0" },
  calm: { solid: "#d6b36a", soft: "#f5f3ee", fg: "#6f6556" },
};

export function toneColor(t: Tone) {
  return TONE_COLOR[String(t)];
}

/** Four words or fewer for a ward card. */
export function reasonWords(p: PatientIndex, s: PatientState): string {
  if (s.status === "routed") {
    const yes = yesChips(s);
    const cuff = topCuff(s);
    if (s.route?.toLowerCase().startsWith("shock index")) return "Shock index high";
    const parts = [...yes.slice(0, cuff ? 1 : 2), ...(cuff ? [`${cuff.systolic}/${cuff.diastolic}`] : [])];
    return parts.length ? parts.join(", ") : s.temperature_c ? `Temp ${s.temperature_c.toFixed(1)}°C` : "Her answers routed";
  }
  if (s.status === "checkin") {
    const k = s.prompt?.kind;
    return k === "hypertensive" ? "Pulse shape drifting" : k === "infection" ? "Temp and heart rising" : k === "hemorrhage" ? "Heart up, pulse weaker" : k === "heart_failure" ? "Slow heart creep" : "Several signals moved";
  }
  if (s.status === "reassured") return s.cuff.length ? "Readings in range" : "She says she's fine";
  if (s.status === "under_care") return "Seen by care team";
  if (s.status === "watch" && "nights" in p) return watchWords(p as Patient, s);
  return p.source === "real" ? "Real band, steady" : "On her baseline";
}

/** Short names of the questions she said yes to, in the order asked. */
export function yesChips(s: PatientState): string[] {
  if (!s.answers) return [];
  return Object.keys(s.answers).filter((k) => s.answers![k] && CHIP[k]).map((k) => CHIP[k]);
}

const PHRASE: Record<string, string> = {
  breast_pain: "breast pain",
  breast_red: "a red, warm spot",
  fever_chills: "fever or chills",
  uterine: "belly pain",
  very_unwell: "feeling very unwell",
  breathless: "shortness of breath",
  wound: "a worse wound",
  headache: "a headache",
  vision: "vision changes",
  swelling: "new swelling",
  upper_pain: "upper belly pain",
};

function yesPhrases(s: PatientState): string[] {
  if (!s.answers) return [];
  return Object.keys(s.answers).filter((k) => s.answers![k] && PHRASE[k]).map((k) => PHRASE[k]);
}

/** Her highest cuff reading this episode (the one the rules act on first). */
export function topCuff(s: PatientState): CuffResponse | null {
  if (!s.cuff.length) return null;
  return [...s.cuff].sort((a, b) => b.systolic - a.systolic || b.diastolic - a.diastolic)[0];
}

/** Nights in a row, ending at the latest night, that the band flagged (level 1 or more). */
function runOfFlagged(p: Patient, t: number): Night[] {
  const ns = p.nights.filter((n) => n.t <= t);
  const out: Night[] = [];
  for (let i = ns.length - 1; i >= 0; i--) {
    if (ns[i].result.level >= 1 || ns[i].pulse_screen_positive) out.unshift(ns[i]);
    else break;
  }
  return out;
}

const n_ = (k: number) => (k === 1 ? "last night" : `${k} nights`);

/** One plain sentence: what the band saw, then what she said or measured. */
export function plainHeadline(p: Patient, s: PatientState, t: number): string {
  const run = runOfFlagged(p, t);
  let band = "";
  if (run.length) {
    const last = run[run.length - 1];
    const pulseNights = run.filter((n) => n.pulse_screen_positive).length;
    if (pulseNights) band = `Pulse shape drifted ${n_(pulseNights)}.`;
    else {
      const sys = [...new Set((last.result.moved ?? []).map((k) => SIG_WORD[k] ?? k))].slice(0, 2);
      const what = sys.length ? sys.map((w, i) => (i ? w.toLowerCase() : w)).join(" and ") : "Her signals";
      band = `${what} ${sys.length > 1 ? "were" : "was"} off her usual ${n_(run.length)}.`;
    }
  }
  const yes = yesPhrases(s);
  const cuff = topCuff(s);
  const list = (xs: string[]) => (xs.length > 1 ? xs.slice(0, -1).join(", ") + " and " + xs[xs.length - 1] : xs[0]);
  let her = "";
  if (cuff) her = `Cuff read ${cuff.systolic}/${cuff.diastolic}${yes.length ? ` with ${list(yes)}` : ""}.`;
  else if (s.quick === "rough_night") her = "She says just a rough night.";
  else if (s.answers) her = yes.length ? `She has ${list(yes)}.` : "She feels fine.";
  else if (s.status === "checkin") her = "Waiting for her answers.";
  if (s.temperature_c) her += ` Temp ${s.temperature_c.toFixed(1)}°C.`;
  const out = [band, her].filter(Boolean).join(" ").trim();
  if (out) return out;
  return s.status === "under_care" ? "Seen by her care team. Back to quiet monitoring." : "On her baseline. Nothing to do.";
}

const SIG_WORD: Record<string, string> = { hr: "Heart rate", hrv: "HRV", resp: "Breathing", temp: "Temperature", spo2: "Oxygen" };
const SYS_WORD: Record<string, string> = { hr: "Heart", hrv: "Heart", resp: "Breathing", temp: "Temp", spo2: "Oxygen" };

/** Why she is being watched, in four words or fewer, from the night itself. */
export function watchWords(p: Patient, s: PatientState): string {
  const n = currentNight(p, s);
  const r = n?.result;
  if (!r) return "Signals drifting";
  if (r.downgraded_from) return `Only ${(n.asleep_hours ?? n.hours ?? 0).toFixed(1)} h asleep`;
  if (r.persistent_single?.length) return `${SIG_WORD[r.persistent_single[0]] ?? "One signal"}, 3+ nights`;
  if (r.pattern === "pulse_watch") return "Pulse shape, one night";
  const sys = [...new Set((r.moved ?? []).map((k) => SYS_WORD[k] ?? k))];
  if (sys.length === 1 && sys[0] === "Heart") return "Heart rate and HRV";
  const two = sys.slice(0, 2).map((w, i) => (i ? w.toLowerCase() : w));
  return two.join(" and ") + (r.grade === "mild" ? ", slightly" : "");
}

export interface Step {
  key: string;
  t: number | null;
  label: string;
  sub?: string;
  tone: Tone;
  done: boolean;
}

function careList(live: LiveEvent[], t: number, from: number) {
  return live.filter((e) => isCareEvent(e) && e.t <= t && e.t >= from).sort((a, b) => a.t - b.t);
}

/** The loop for the current (or last) episode, as steps. Pending steps come back with done=false. */
export function loopSteps(p: Patient, s: PatientState, t: number, live: LiveEvent[]): Step[] {
  if (s.status === "under_care") {
    const res = [...live].reverse().find((e) => e.type === "care_resolved" && e.t <= t);
    if (res) {
      // the episode as it stood just before the care team closed it
      const before = stateAt(p, t, live.filter((e) => e !== res));
      if (before.status === "routed") return loopSteps(p, before, t, live);
    }
  }
  const out: Step[] = [];
  // the watch night that led into it
  const entries = p.timeline.filter((e) => e.t <= t);
  const epStart = s.episode?.start_t ?? null;
  let lastWatch: number | null = null;
  for (const e of entries) {
    if (epStart !== null && e.t >= epStart) break;
    if (e.level === 1) lastWatch = lastWatch ?? e.t;
    if (e.level === 0) lastWatch = null;
  }
  if (lastWatch !== null || s.status === "watch") {
    out.push({ key: "watch", t: lastWatch, label: "Watch", sub: "She isn't alerted", tone: 1, done: true });
  }
  if (epStart === null) {
    if (s.status === "under_care") out.push({ key: "resolved", t: null, label: "Resolved", tone: "care", done: true });
    return out;
  }
  const kind = s.episode?.kind ?? null;
  const spec = kind ? RULES.checkins[kind] : null;
  out.push({ key: "sent", t: epStart, label: s.self_logged ? "She logged a reading" : spec?.needs_cuff ? "Cuff requested" : "Check-in sent", tone: 2, done: true });
  const mine = live.filter((r): r is Response => isResponse(r) && r.t >= epStart && r.t <= t).sort((a, b) => a.t - b.t);
  const ans = [...mine].reverse().find((r) => r.type === "checkin");
  if (ans && ans.type === "checkin") {
    const yesQ = spec ? spec.questions.filter((q) => ans.answers[q.id]) : [];
    const yes = yesQ.length;
    const names = yesQ.map((q) => CHIP[q.id] ?? q.id);
    out.push({
      key: "answers",
      t: ans.t,
      label: ans.quick === "rough_night" ? "Rough night, fine" : yes === 1 ? names[0] : yes ? `${yes} symptoms` : "No symptoms",
      tone: yes ? 3 : 0,
      done: true,
    });
  } else {
    out.push({ key: "answers", t: null, label: "Her answers", tone: 2, done: false });
  }
  if (spec?.needs_cuff) {
    const cuffs = mine.filter((r): r is CuffResponse => r.type === "cuff");
    const settled = s.status === "routed" || s.status === "reassured" || s.status === "under_care";
    const shown = settled ? cuffs.length : Math.max(2, cuffs.length);
    for (let i = 0; i < shown; i++) {
      const c = cuffs[i];
      out.push(
        c
          ? { key: `cuff${i}`, t: c.t, label: `${c.systolic}/${c.diastolic}`, sub: `Reading ${i + 1}`, tone: c.systolic >= 160 || c.diastolic >= 110 ? 3 : c.systolic >= 140 || c.diastolic >= 90 ? 2 : 0, done: true }
          : { key: `cuff${i}`, t: null, label: `Reading ${i + 1}`, tone: 2, done: false },
      );
    }
  }
  // the outcome
  if (s.status === "routed" || s.status === "under_care") {
    const firstRouted = (() => {
      for (const r of mine) {
        const st = stateAt(p, r.t, live);
        if (st.status === "routed") return r.t;
      }
      return null;
    })();
    out.push({ key: "routed", t: firstRouted, label: s.emergency_first ? "Call 911" : s.urgency === "now" ? "Call now" : "Call today", sub: "Routed", tone: 3, done: true });
  } else if (s.status === "reassured") {
    out.push({ key: "stood", t: s.answers || s.cuff.length ? Math.max(...mine.map((r) => r.t)) : null, label: "Stood down", sub: "No call needed", tone: 0, done: true });
    return out;
  } else {
    out.push({ key: "routed", t: null, label: "Outcome", tone: 2, done: false });
  }
  const care = careList(live, t, epStart);
  const ack = care.find((c) => c.type === "care_ack");
  const called = care.find((c) => c.type === "care_outreach");
  const res = care.find((c) => c.type === "care_resolved");
  if (called) out.push({ key: "called", t: called.t, label: "Called her", tone: "care", done: true });
  out.push(ack ? { key: "ack", t: ack.t, label: "Acknowledged", tone: "care", done: true } : { key: "ack", t: null, label: "Acknowledge", tone: "care", done: false });
  out.push(res ? { key: "res", t: res.t, label: "Resolved", tone: "care", done: true } : { key: "res", t: null, label: "Resolve", tone: "care", done: false });
  return out;
}
