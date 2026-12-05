// Formatting helpers: Central-time dates, days postpartum, level names and colors.

import { DAY_MS, DEFAULT_TZ_OFFSET_MIN, HOUR_MS } from "./config";
import type { Level, Status, Urgency } from "./types";

let tzOffsetMin = DEFAULT_TZ_OFFSET_MIN;

/** Set from index.json (tz_offset_min). Central time is -360. */
export function setTzOffsetMin(v: number): void {
  if (Number.isFinite(v)) tzOffsetMin = v;
}

export function getTzOffsetMin(): number {
  return tzOffsetMin;
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** A Date whose UTC fields read as Central wall-clock time. */
function local(t: number): Date {
  return new Date(t + tzOffsetMin * 60000);
}

/** "Mon Nov 30" */
export function fmtDay(t: number): string {
  const d = local(t);
  return `${DAYS[d.getUTCDay()]} ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

/** "Nov 30" */
export function fmtShortDate(t: number): string {
  const d = local(t);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

/** "6:28 AM" */
export function fmtTime(t: number): string {
  const d = local(t);
  const h = d.getUTCHours();
  const m = d.getUTCMinutes();
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** "Mon Nov 30, 6:28 AM" (Central time) */
export function fmtDateTime(t: number): string {
  return `${fmtDay(t)}, ${fmtTime(t)}`;
}

/** "2026-11-30" in Central time. */
export function localDateKey(t: number): string {
  const d = local(t);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

/** Epoch ms of Central midnight for a "YYYY-MM-DD" date. */
export function dateKeyToMs(key: string): number {
  const [y, m, d] = key.split("-").map(Number);
  return Date.UTC(y, m - 1, d) - tzOffsetMin * 60000;
}

/** "Nov 30" from "2026-11-30". */
export function fmtDateKey(key: string): string {
  const [, m, d] = key.split("-").map(Number);
  return `${MONTHS[m - 1]} ${d}`;
}

/** Epoch ms of the Central midnight at or before t. */
export function startOfLocalDay(t: number): number {
  return dateKeyToMs(localDateKey(t));
}

/** Days postpartum = floor((clock - delivered) / day). Null when there is no delivery date
 * (background real bands are hackathon volunteers, not postpartum patients). */
export function daysPostpartum(delivered: string | null | undefined, t: number): number | null {
  if (!delivered) return null;
  const d = Math.floor((t - dateKeyToMs(delivered)) / DAY_MS);
  return d;
}

export function fmtDaysPostpartum(delivered: string | null | undefined, t: number): string {
  const d = daysPostpartum(delivered, t);
  if (d === null) return "n/a";
  if (d < 0) return "before birth";
  return `Day ${d}`;
}

/** "just now", "35 min ago", "3 h ago", "2 days ago"; relative to the demo clock. */
export function fmtRelative(t: number, now: number): string {
  const diff = now - t;
  if (diff < 0) {
    const a = -diff;
    if (a < HOUR_MS) return `in ${Math.max(1, Math.round(a / 60000))} min`;
    if (a < 2 * DAY_MS) return `in ${Math.round(a / HOUR_MS)} h`;
    return `in ${Math.round(a / DAY_MS)} days`;
  }
  if (diff < 60000) return "just now";
  if (diff < HOUR_MS) return `${Math.round(diff / 60000)} min ago`;
  if (diff < 2 * DAY_MS) return `${Math.round(diff / HOUR_MS)} h ago`;
  return `${Math.round(diff / DAY_MS)} days ago`;
}

export const LEVEL_NAMES: Record<Level, string> = {
  0: "Quiet",
  1: "Watch",
  2: "Check-in",
  3: "Contact care team",
};

export function levelName(level: number): string {
  return LEVEL_NAMES[(Math.max(0, Math.min(3, level)) as Level)] ?? "Quiet";
}

export function urgencyLabel(urgency: Urgency): string | null {
  if (urgency === "now") return "Call now";
  if (urgency === "same_day") return "Same day";
  return null;
}

export const STATUS_LABELS: Record<Status, string> = {
  quiet: "Within her usual range",
  watch: "Care team is watching; she is not alerted",
  checkin: "Check-in sent to her phone; waiting for her answers",
  reassured: "She answered; nothing to route. Still watching",
  routed: "Routed to the care team",
  under_care: "Seen by the care team; routine monitoring",
};

export function statusLabel(status: Status): string {
  return STATUS_LABELS[status] ?? status;
}

/** Level colors. Used ONLY for levels, and always next to a text label. */
export const LEVEL_COLORS: Record<Level, { fg: string; bg: string; solid: string; border: string }> = {
  0: { fg: "#4C5C56", bg: "#E9EEEC", solid: "#5E6F69", border: "#C9D3CF" },
  1: { fg: "#7A4F00", bg: "#FFF1D0", solid: "#B07A0A", border: "#EBCF8C" },
  2: { fg: "#9A3C07", bg: "#FFE3D1", solid: "#C8571A", border: "#F2B994" },
  3: { fg: "#A3122A", bg: "#FFDCE0", solid: "#A3122A", border: "#EFA3AE" },
};

export function levelColors(level: number) {
  return LEVEL_COLORS[(Math.max(0, Math.min(3, level)) as Level)];
}

/** Sentence case for routing lines from the rules ("possible breast infection, ..." -> "Possible ..."). */
export function capitalize(s: string | null | undefined): string {
  if (!s) return "";
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function fmtNum(v: number | null | undefined, digits = 0): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "n/a";
  return v.toFixed(digits);
}

export const SIGNAL_META: Record<string, { label: string; short: string; unit: string; digits: number }> = {
  hr: { label: "Sleeping heart rate", short: "Heart rate", unit: "bpm", digits: 0 },
  hrv: { label: "Heart rate variability", short: "HRV", unit: "ms", digits: 0 },
  resp: { label: "Breathing rate", short: "Breathing", unit: "breaths/min", digits: 1 },
  temp: { label: "Skin temperature", short: "Skin temp", unit: "°C", digits: 1 },
  spo2: { label: "Blood oxygen estimate", short: "Oxygen est.", unit: "%", digits: 0 },
};
