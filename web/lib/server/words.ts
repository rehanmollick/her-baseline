// Plain words for flags, from the engine's own result. Short: these head worklist rows.

import type { EngineResult } from "./engine";

const SIG: Record<string, string> = { hr: "heart rate", hrv: "HRV", resp: "breathing", temp: "temperature", spo2: "oxygen" };

function list(xs: string[]): string {
  return xs.length > 1 ? xs.slice(0, -1).join(", ") + " and " + xs[xs.length - 1] : xs[0];
}

function cap(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

export function nightReason(r: EngineResult): string {
  const pat = r.pattern;
  if (r.hard_limit?.length) return "Above an absolute limit";
  if (pat === "hypertensive") return "Pulse shape drifted on 2 nights";
  if (pat === "pulse_watch") return "Pulse shape drifted last night";
  if (pat === "hemorrhage") return "Heart rate rising fast, pulse weaker";
  if (pat === "heart_failure") return "Slow upward trend over a week";
  if (r.persistent_single?.length) return `${cap(SIG[r.persistent_single[0]] ?? "One signal")} off her usual 3 nights`;
  const moved = [...new Set((r.moved ?? []).map((k) => SIG[k] ?? k))].slice(0, 3);
  if (!moved.length) return r.headline;
  const short = r.downgraded_from ? " on a short night" : "";
  return `${cap(list(moved))} off her usual${short}`;
}

/** What a check-in asks about, for her phone and the console. */
export const CHECKIN_TITLE: Record<string, string> = {
  hypertensive: "Blood pressure check",
  infection: "How are you feeling?",
  hemorrhage: "Bleeding check",
  heart_failure: "Breathing and swelling",
  general: "How are you feeling?",
};

/** The care team's reason, said to her. Pattern reasons get plain words; "off her usual" becomes "off your usual". */
const FOR_HER: Record<string, string> = {
  "Above an absolute limit": "One of your readings went past a safe limit",
  "Pulse shape drifted on 2 nights": "The shape of your pulse changed on 2 nights, so your care team would like a blood pressure reading to check",
  "Pulse shape drifted last night": "The shape of your pulse changed last night",
  "Slow upward trend over a week": "Your heart rate and breathing crept up over the past week",
};
export function herReason(reason: string | null): string | null {
  if (!reason) return null;
  if (FOR_HER[reason]) return FOR_HER[reason];
  return reason.replace(/\bher\b/g, "your").replace(/\bHRV\b/, "heart rate variability");
}
