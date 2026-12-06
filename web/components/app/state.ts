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
  checkin: "Drifting a little",
  today: "Call today",
  now: "Call now",
  emergency: "Call 911",
  seen: "Care team on it",
  closed: "Seen by your team",
};

export const ORB_SUB: Record<Mode, string> = {
  baseline: "Last night looked like you.",
  clear: "Thanks. Your team can see it.",
  checkin: "A quick check-in is waiting.",
  today: "Your answers need a call today.",
  now: "Please call your care team now.",
  emergency: "Call emergency services now.",
  seen: "They have seen this.",
  closed: "Back to quiet monitoring.",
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
