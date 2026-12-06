// Words for the mother's app. Plain, short, kind. Flag and route, never diagnose:
// nothing in this file names a condition as a conclusion.

import { fmtShortDate, fmtTime, getTzOffsetMin, startOfLocalDay } from "@/lib/format";
import type { Answers, CuffResponse, Night, Patient, PatientState } from "@/lib/types";

export const CARE_LINE_LABEL = "Care team line";
/** Placeholder number (reserved fictional range). */
export const CARE_LINE_TEL = "tel:+15555550100";
export const CARE_LINE_DISPLAY = "(555) 555-0100";

export function localHour(t: number): number {
  return new Date(t + getTzOffsetMin(t) * 60000).getUTCHours();
}

export function greeting(t: number): string {
  const h = localHour(t);
  if (h < 5) return "Hello. It's late";
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

/** "about 6 and a half hours" */
export function hoursInWords(h: number): string {
  const half = Math.round(h * 2) / 2;
  const whole = Math.floor(half);
  if (half < 1) return "less than an hour";
  if (half === whole) return `about ${whole} ${whole === 1 ? "hour" : "hours"}`;
  return `about ${whole} and a half hours`;
}

export function latestNight(patient: Patient, t: number): Night | null {
  let best: Night | null = null;
  for (const n of patient.nights ?? []) {
    if (n.t <= t && (!best || n.t > best.t)) best = n;
  }
  return best;
}

/** Was the latest night long ago (band not worn, no sync)? */
export function nightIsStale(night: Night, t: number): boolean {
  return t - night.t > 36 * 3600 * 1000;
}

/** Midnight to 5 am on the demo clock: the hour of the night feed. The app goes dim and brief. */
export function isNightHour(t: number): boolean {
  return localHour(t) < 5;
}

/**
 * Her sleep the way she lived it: total, how many stretches, and the longest one. Simulated mothers
 * carry stretch counts; real bands may only have total sleep and a fragmentation share, so the
 * wording falls back to that. Describes, never judges.
 */
export function sleepWords(night: Night): { total: string; longest: string | null } {
  const asleep = night.asleep_hours ?? night.hours;
  const amount = hoursInWords(asleep);
  const stretches = night.sleep_stretches ?? null;
  const longest = night.longest_stretch_hours ?? null;
  if (stretches && stretches > 1) {
    return {
      total: `${amount} of sleep in ${stretches} stretches`,
      longest: longest ? `${hoursInWords(longest)}` : null,
    };
  }
  if (stretches === 1) return { total: `${amount} of sleep in one stretch`, longest: null };
  const frag = night.fragmentation ?? 0;
  if (frag >= 0.2) return { total: `${amount} of sleep, with many wake-ups`, longest: null };
  if (frag >= 0.07) return { total: `${amount} of sleep, with a few wake-ups`, longest: null };
  return { total: `${amount} of sleep, mostly in one stretch`, longest: null };
}

function sentence(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** "About 5 and a half hours of sleep in 4 stretches. Your longest stretch was about 2 hours." */
export function sleepSentence(night: Night): string {
  const w = sleepWords(night);
  return `${sentence(w.total)}.${w.longest ? ` Your longest stretch was ${w.longest}.` : ""}`;
}

/**
 * The one line under her sleep. It is the same on every night, whatever the engine made of it:
 * a watch is for the care team only, so nothing here may hint at one.
 */
export const NIGHT_LINE = "Your band kept track of your heart rate, breathing and temperature while you slept.";

// What she said yes to, as words she can read out on the phone. Symptoms only, no conclusions.
export const SYMPTOM_WORDS: Record<string, string> = {
  breast_pain: "a painful or tender breast",
  breast_red: "a red, hard or warm spot on my breast",
  fever_chills: "fever, chills or flu-like aches",
  uterine: "lower belly pain that is getting worse or a bad smell from my bleeding or discharge",
  very_unwell: "a feeling of being very unwell",
  breathless: "shortness of breath or confusion",
  wound: "a wound that looks or feels worse",
  headache: "a headache that will not go away",
  vision: "changes in my vision",
  swelling: "new swelling in my face or hands",
  upper_pain: "pain high in my belly or under my ribs",
  bleeding_heavy: "heavy bleeding or large clots",
  dizzy: "dizziness when I stand",
  racing: "a racing heart",
  chest_pain_rest: "chest pain or shortness of breath while resting",
  orthopnea: "shortness of breath lying flat",
  swelling_legs: "new swelling in my legs or feet",
  weight_gain: "sudden weight gain",
  cough: "a cough at night or waking up gasping",
  unwell: "a feeling that something is not right",
  pain: "new pain",
};

function joinList(items: string[]): string {
  if (items.length <= 1) return items.join("");
  // an item with its own comma ("..., or ...") would blur into its neighbours: separate with semicolons
  if (items.some((i) => i.includes(","))) return `${items.slice(0, -1).join("; ")}; and ${items[items.length - 1]}`;
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

export function symptomList(answers: Answers | null): string[] {
  if (!answers) return [];
  return Object.keys(answers)
    .filter((k) => answers[k] && SYMPTOM_WORDS[k])
    .map((k) => SYMPTOM_WORDS[k]);
}

export function readingsInWords(cuff: CuffResponse[]): string {
  return joinList(cuff.map((c) => `${c.systolic}/${c.diastolic}`));
}

/** One or two sentences she can read out when the care team picks up. Built only from her data. */
export function whatToSay(state: PatientState, day: number | null, temperature: string | null = null): string {
  const parts: string[] = [];
  if (day !== null && day >= 0) parts.push(`I am ${day} days after giving birth.`);
  const symptoms = symptomList(state.answers);
  if (symptoms.length) {
    parts.push(`My band flagged a change and I have ${joinList(symptoms)}.`);
  } else {
    parts.push(state.cuff.length ? "My band flagged a change." : "My band and my check-in suggest I should be checked.");
  }
  if (state.cuff.length === 1) parts.push(`My blood pressure reading was ${readingsInWords(state.cuff)}.`);
  if (state.cuff.length > 1) parts.push(`My blood pressure readings were ${readingsInWords(state.cuff)}.`);
  const pulse = [...state.cuff].reverse().find((c) => c.heart_rate)?.heart_rate;
  const pulseMatters = state.episode?.kind === "hemorrhage" || (state.route ?? "").toLowerCase().startsWith("shock index");
  if (pulse && pulseMatters) parts.push(`My pulse was ${pulse}.`);
  if (temperature) parts.push(`My temperature was ${temperature}.`);
  return parts.join(" ");
}

/** Why she is being routed, in her words. Keyed on the routing line from the shared rules. */
export function routedReason(state: PatientState): string {
  const route = (state.route ?? "").toLowerCase();
  const now = state.urgency === "now";
  if (route.startsWith("severe-range blood pressure")) {
    return "Your blood pressure reading is in a range that needs to be checked right away.";
  }
  if (route.startsWith("low blood pressure")) {
    return "Both of your blood pressure readings were lower than expected. This needs to be checked right away.";
  }
  if (route.startsWith("blood pressure above range")) {
    return "Both of your blood pressure readings were above the usual range. Your care team should check this today.";
  }
  if (route.startsWith("shock index")) {
    return now
      ? "Your pulse is fast compared with your blood pressure. This needs to be checked right away."
      : "Your pulse is fast compared with your blood pressure. Your care team should check this today.";
  }
  if (route.startsWith("heavy bleeding")) {
    return "Heavy bleeding together with a fast heart rate needs emergency help right away.";
  }
  if (route.startsWith("chest pain")) {
    return "Chest pain or trouble breathing while you are resting needs emergency help right away.";
  }
  if (route.startsWith("shortness of breath or confusion")) {
    return "Trouble breathing or feeling confused needs emergency help right away.";
  }
  if (route.startsWith("headache, vision changes or upper belly pain with blood pressure")) {
    return "What you told us, together with your blood pressure readings, needs to be checked right away.";
  }
  if (route.startsWith("dizziness or a racing heart")) {
    return "Feeling dizzy or a racing heart, together with your band's readings, needs to be checked right away.";
  }
  if (route.startsWith("feels very unwell with signs")) {
    return "Feeling this unwell, together with your band's readings, needs to be checked right away.";
  }
  if (route.startsWith("temperature of 39")) {
    return "Your temperature reading is high enough that your care team should hear from you now.";
  }
  if (route.startsWith("temperature of 38")) {
    return "Your temperature reading is high enough that your care team should hear from you today.";
  }
  if (route.startsWith("low temperature")) {
    return "Your temperature reading is lower than expected. This needs to be checked right away.";
  }
  if (route.startsWith("headache, vision") || route.startsWith("new swelling")) {
    return "What you told us should be checked by your care team today, whatever your cuff shows.";
  }
  return now
    ? "Your answers and your band's readings fit a pattern your care team should check right away."
    : "Your answers and your band's readings fit a pattern your care team should check today.";
}

/** Her last readings as one plain line, for the message she can send to someone. Empty when there are none. */
export function lastReadings(state: PatientState, temperature: string | null): string {
  const items: string[] = [];
  if (state.cuff.length) items.push(`blood pressure ${readingsInWords(state.cuff)}`);
  const pulse = [...state.cuff].reverse().find((c) => c.heart_rate)?.heart_rate;
  if (pulse) items.push(`pulse ${pulse}`);
  if (temperature) items.push(`temperature ${temperature}`);
  return items.join(", ");
}

/**
 * The message behind "Send this to someone": who to call, how soon, what to say and her last
 * readings. Written in her voice so a partner can make the call for her. Symptoms and numbers only.
 */
export function handoffText(state: PatientState, day: number | null, temperature: string | null, emergencyFirst: boolean): string {
  const lines: string[] = [];
  if (emergencyFirst) lines.push("I need help now. Please call 911 for me, then my care team.");
  else if (state.urgency === "now") lines.push("I need to call my care team now. Please help me make the call.");
  else lines.push("My care team should hear from me today. Please help me make the call.");
  lines.push(`${CARE_LINE_LABEL}: ${CARE_LINE_DISPLAY}`);
  lines.push(`What to tell them: "${whatToSay(state, day, temperature)}"`);
  const readings = lastReadings(state, temperature);
  if (readings) lines.push(`My last readings: ${readings}.`);
  lines.push(emergencyFirst || state.urgency === "now" ? "If nobody answers, call 911." : "If nobody answers, try again in 15 minutes. If I feel worse, call 911.");
  return lines.join("\n");
}

/** What was sent to the care team for this episode. */
export function sharedItems(state: PatientState): string[] {
  const out: string[] = [];
  if (state.answers) out.push("Your check-in answers");
  if (state.cuff.length) {
    out.push(`Your blood pressure ${state.cuff.length === 1 ? "reading" : "readings"} (${readingsInWords(state.cuff)})`);
  }
  out.push("The band readings behind this change");
  return out;
}

export interface NextStep {
  title: string;
  body: string;
  action: "questions" | "cuff_intro" | "cuff_entry";
  button: string;
}

/** The one thing the app is asking her to do at level 2. */
export function nextStep(
  state: PatientState,
  title: string,
  why: string,
  needsCuff: boolean,
  /** Minutes of rest still left before the second reading (0 when she can take it now). */
  restLeftMin = 0,
): NextStep | null {
  if (state.status !== "checkin" || !state.prompt) return null;
  if (!state.answers) {
    return { title: "A quick check-in", body: why, action: "questions", button: "Start" };
  }
  if (!needsCuff) {
    return { title, body: why, action: "questions", button: "Start" };
  }
  const route = (state.route ?? "").toLowerCase();
  if (state.cuff.length === 0) {
    return {
      title: "Next: a blood pressure reading",
      body: "Thank you for your answers. A reading from your cuff is the last step. It takes about 10 minutes in total, most of it sitting still.",
      action: "cuff_intro",
      button: "Take a reading",
    };
  }
  if (state.cuff.length === 1) {
    return {
      title: "One more reading",
      body:
        (route.startsWith("first reading is high")
          ? "Your first reading was a little high. A second reading a few minutes later helps your care team."
          : "A second reading a few minutes after the first helps your care team.") +
        ` Your first reading (${readingsInWords(state.cuff)}) is saved, so you do not need to start over.` +
        (restLeftMin > 0 ? ` About ${restLeftMin} ${restLeftMin === 1 ? "minute" : "minutes"} of rest left.` : ""),
      action: "cuff_entry",
      button: restLeftMin > 0 ? "Pick up where I left off" : "Add second reading",
    };
  }
  return {
    title: "Please repeat your reading",
    body: route.startsWith("one of two readings was low")
      ? `One of your two readings was lower than the other. Rest for 15 minutes, then take one more. If you feel faint, dizzy or unwell while you wait, call your care team now.`
      : `One of your two readings was high. Rest for 15 minutes, then take one more. If you get a headache or changes in your vision while you wait, call your care team now.`,
    action: "cuff_entry",
    button: "Add a reading",
  };
}

// ---- the one-tap answer, the waiting check-in and the fit coach ----

/** The one-tap answer on the general check-in. A wearer with no delivery date has no baby in the sentence. */
export function roughNightLabel(postpartum: boolean): string {
  return postpartum ? "Rough night, the baby was up. I'm fine." : "Rough night. I'm fine.";
}
export const ROUGH_NIGHT_THANKS =
  "Thanks. Your care team can see you said it was a rough night. If that changes, the full check-in is still here.";
export const NOTHING_SENT = "Nothing is sent until you finish.";

/** How long her check-in has been waiting, against the care team's own window for that kind. */
export type WaitStage = "fresh" | "nudge" | "overdue";
export function waitStage(sinceT: number, windowMs: number, t: number): WaitStage {
  const waited = t - sinceT;
  if (waited >= windowMs) return "overdue";
  if (waited >= windowMs / 2) return "nudge";
  return "fresh";
}
export const NUDGE_TITLE = "Still here when you have a minute.";
export const OVERDUE_LINE = "Your care team may call or message you to check in. You can still answer here.";

/** "today at 2:10 PM", "yesterday at 9:00 AM", "on Dec 3 at 4:15 PM" */
export function whenInWords(then: number, now: number): string {
  const days = Math.round((startOfLocalDay(now) - startOfLocalDay(then)) / (24 * 3600 * 1000));
  const time = fmtTime(then);
  if (days <= 0) return `today at ${time}`;
  if (days === 1) return `yesterday at ${time}`;
  return `on ${fmtShortDate(then)} at ${time}`;
}

/** The care team has reached out about this check-in. If they got through, it does not say "tried". */
export function outreachLine(outreach: { t: number; text?: string | null }, now: number): string {
  const when = whenInWords(outreach.t, now);
  if (/^reached/i.test(outreach.text ?? "")) return `Your care team spoke with you ${when}. You can still answer here.`;
  return `Your care team tried to reach you ${when}. Please call them back or answer here.`;
}

/** Real bands only: the night's pulse signal was weak against her own usual, which points at a loose band. */
export const FIT_COACH = "Your band was a little loose last night, so some readings were skipped. Sliding it one notch tighter helps.";
export function bandWasLoose(night: Night | null): boolean {
  // raw_trust is only on the real wearer's nights (R-01); read it without assuming the shared type lists it.
  const trust = (night as { raw_trust?: { weak_pulse?: boolean } | null } | null)?.raw_trust;
  return trust?.weak_pulse === true;
}

/** Her words, turned into words someone else can say for her. Symptoms and numbers only. */
export function forHer(say: string): string {
  const third = say
    .replace(/\bI am\b/g, "she is")
    .replace(/\bI have\b/g, "she has")
    .replace(/\bI should\b/g, "she should")
    .replace(/\bI stand\b/g, "she stands")
    .replace(/\b[Mm]y\b/g, "her")
    .replace(/\bI\b/g, "she")
    .replace(/\bme\b/g, "her");
  return third.replace(/(^|[.!?]\s+)([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase());
}
