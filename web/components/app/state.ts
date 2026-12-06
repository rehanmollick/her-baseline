// Her app's mode, from her own data: what the home screen leads with.

import type { CheckinView, MotherView } from "@/lib/client/types";

export type Mode = "baseline" | "checkin" | "clear" | "today" | "now" | "emergency" | "seen" | "closed";

export function openCheckin(v: MotherView): CheckinView | null {
  return v.checkins.find((c) => c.status === "open" || c.status === "waiting") ?? null;
}

export function modeOf(v: MotherView, now = Date.now()): Mode {
  // a call the team has not picked up yet outranks one they already have (flags come most urgent first)
  const open = v.flags.filter((f) => f.kind === "routed" && f.status !== "resolved");
  const routed = open.find((f) => f.status === "new") ?? open[0];
  if (routed) {
    if (routed.status === "acknowledged" || routed.status === "called") return "seen";
    return routed.urgency === "emergency" ? "emergency" : routed.urgency === "now" ? "now" : "today";
  }
  if (openCheckin(v)) return "checkin";
  const day = 24 * 3600_000;
  if (v.flags.some((f) => f.kind === "routed" && f.status === "resolved" && now - f.updatedAt < day)) return "closed";
  if (v.checkins.some((c) => c.status === "reassured" && c.answeredAt && now - c.answeredAt < day)) return "clear";
  return "baseline";
}

export const ORB_LABEL: Record<Mode, string> = {
  baseline: "On your baseline",
  clear: "All clear",
  checkin: "Let's check in",
  today: "Call today",
  now: "Call now",
  emergency: "Call 911",
  seen: "Care team on it",
  closed: "Seen by your team",
};

export const ORB_SUB: Record<Mode, string> = {
  baseline: "Last night looked like your usual. Nothing for you to do.",
  clear: "Thanks. Your care team can see your answers.",
  checkin: "Your band noticed a change. One quick check-in, about 2 minutes.",
  today: "Please call your care team today.",
  now: "Please call your care team now.",
  emergency: "Call emergency services now.",
  seen: "They have seen this.",
  closed: "Follow what they told you. Your band keeps watching.",
};

export const ORB_TONE: Record<Mode, "baseline" | "checkin" | "today" | "now" | "care"> = {
  baseline: "baseline",
  clear: "baseline",
  checkin: "checkin",
  today: "today",
  now: "now",
  emergency: "now",
  seen: "care",
  closed: "care",
};

const SYMPTOM: Record<string, string> = {
  breast_pain: "breast pain", breast_red: "a red, warm spot on your breast", fever_chills: "fever or chills", uterine: "belly pain", very_unwell: "feeling very unwell",
  breathless: "shortness of breath", wound: "a wound that looks worse", headache: "a headache", vision: "vision changes", swelling: "new swelling", upper_pain: "pain under your ribs",
  bleeding_heavy: "heavy bleeding", dizzy: "dizziness", racing: "a racing heart", chest_pain_rest: "chest pain", orthopnea: "trouble breathing lying down",
};

/** Why her app is asking her to call, from her own answers and readings: "Your reading was 165/110, with a headache." */
export function callWhy(v: MotherView, flag: { checkinId: number | null }): string | null {
  const c = flag.checkinId ? v.checkins.find((x) => x.id === flag.checkinId) : null;
  const readings = c ? c.readings : v.events.filter((e) => e.type === "reading" && !e.data?.checkin).slice(0, 1).map((e) => ({ systolic: Number(e.data?.systolic), diastolic: Number(e.data?.diastolic) }));
  const top = [...readings].sort((a, b) => b.systolic - a.systolic)[0];
  const yes = Object.keys(c?.answers ?? {}).filter((k) => c!.answers![k] && SYMPTOM[k]).map((k) => SYMPTOM[k]);
  const list = (xs: string[]) => (xs.length > 1 ? xs.slice(0, -1).join(", ") + " and " + xs[xs.length - 1] : xs[0]);
  if (top && yes.length) return `Your reading was ${top.systolic}/${top.diastolic}, with ${list(yes.slice(0, 2))}.`;
  if (top) return `Your reading was ${top.systolic}/${top.diastolic}.`;
  if (yes.length) return `You told us about ${list(yes.slice(0, 2))}.`;
  return null;
}
