// Words for the mother's app. Plain, short, kind. Flag and route, never diagnose:
// nothing in this file names a condition as a conclusion.

import { getTzOffsetMin } from "@/lib/format";
import type { Answers, CuffResponse, Night, Patient, PatientState } from "@/lib/types";

export const CARE_LINE_LABEL = "Care team line";
/** Placeholder number (reserved fictional range). */
export const CARE_LINE_TEL = "tel:+15555550100";
export const CARE_LINE_DISPLAY = "(555) 555-0100";

export function localHour(t: number): number {
  return new Date(t + getTzOffsetMin() * 60000).getUTCHours();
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

export interface NightWords {
  sleep: string;
  body: string;
}

/**
 * Last night in plain words. Level 0 and level 1 nights read equally calm: a watch is for the
 * care team only. Only when she has already been asked to check in do we say readings differed.
 */
export function nightWords(night: Night, state: PatientState, postpartum: boolean): NightWords {
  const asleep = night.asleep_hours ?? night.hours;
  const frag = night.fragmentation ?? 0;
  let how = "";
  if (frag >= 0.2) how = ", with a lot of waking up";
  else if (frag >= 0.07) how = ", with a few wake-ups";
  else how = ", mostly in one stretch";
  let sleep = `You slept ${hoursInWords(asleep)}${how}.`;
  if (asleep < 5 && postpartum) sleep += " Short nights are normal with a newborn.";

  const asked = state.status === "checkin" || state.status === "routed" || state.status === "reassured";
  let body: string;
  if (night.result.level >= 2 && asked) {
    body = "Some of your readings were a little different from your usual.";
  } else if (night.result.level === 0 && night.result.grade === "none") {
    body = "Your heart rate, breathing and temperature looked like your usual.";
  } else if (night.result.level === 0) {
    body = "Your heart rate, breathing and temperature stayed close to your usual.";
  } else {
    body = "Your band kept track of your heart rate, breathing and temperature all night.";
  }
  return { sleep, body };
}

// What she said yes to, as words she can read out on the phone. Symptoms only, no conclusions.
const SYMPTOM_WORDS: Record<string, string> = {
  breast_pain: "a painful or tender breast",
  breast_red: "a red, hard or warm spot on my breast",
  fever_chills: "fever or chills",
  aches: "flu-like aches",
  uterine: "lower belly pain or unusual bleeding or discharge",
  wound: "a wound that looks or feels worse",
  headache: "a headache that will not go away",
  vision: "changes in my vision",
  swelling: "new swelling in my face or hands",
  upper_pain: "pain under my ribs or nausea",
  bleeding_heavy: "heavy bleeding or large clots",
  dizzy: "dizziness when I stand",
  racing: "a racing heart",
  orthopnea: "shortness of breath lying flat",
  swelling_legs: "new swelling in my legs or feet",
  weight_gain: "sudden weight gain",
  cough: "a cough at night or waking up gasping",
  unwell: "a feeling that something is not right",
  pain: "new pain",
};

function joinList(items: string[]): string {
  if (items.length <= 1) return items.join("");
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
export function whatToSay(state: PatientState, day: number | null): string {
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
  if (pulse && state.episode?.kind === "hemorrhage") parts.push(`My pulse was ${pulse}.`);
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
    return "Your blood pressure reading is lower than expected. This needs to be checked right away.";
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
    return "Heavy bleeding together with a fast heart rate needs to be checked right away.";
  }
  return now
    ? "Your answers and your band's readings fit a pattern your care team should check right away."
    : "Your answers and your band's readings fit a pattern your care team should check today.";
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
export function nextStep(state: PatientState, title: string, why: string, needsCuff: boolean): NextStep | null {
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
      body: "Thank you for your answers. A reading from your cuff is the last step.",
      action: "cuff_intro",
      button: "Take a reading",
    };
  }
  if (state.cuff.length === 1) {
    return {
      title: "One more reading",
      body: route.startsWith("first reading is high")
        ? "Your first reading was a little high. A second reading a few minutes later helps your care team."
        : "A second reading a few minutes after the first helps your care team.",
      action: "cuff_entry",
      button: "Add second reading",
    };
  }
  return {
    title: "Please repeat your reading",
    body: "One of your two readings was high. Rest for 15 minutes, then take one more.",
    action: "cuff_entry",
    button: "Add a reading",
  };
}

/** Wake-up wording for a past night in the history list: calm, no numbers beyond hours. */
export function historyWord(night: Night): { calm: boolean; label: string } {
  if (night.result.level >= 2) return { calm: false, label: "A little different from your usual" };
  return { calm: true, label: "Like your usual" };
}
