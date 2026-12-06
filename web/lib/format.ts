// Formatting helpers: Central-time dates, days postpartum, level names and colors.

import { DAY_MS, HOUR_MS, TIME_ZONE } from "./config";
import type { Level, Status, Urgency } from "./types";

// The clinic's zone, with its daylight-saving rules: Central is -360 min in winter, -300 in summer.
const PARTS = new Intl.DateTimeFormat("en-US", { timeZone: TIME_ZONE, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" });

/** Minutes from UTC to the clinic's wall clock at instant t (e.g. -300 during Central daylight time). */
export function getTzOffsetMin(t: number = Date.now()): number {
  const p = Object.fromEntries(PARTS.formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  const wall = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute), Number(p.second));
  return Math.round((wall - Math.floor(t / 1000) * 1000) / 60000);
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** A Date whose UTC fields read as Central wall-clock time. */
function local(t: number): Date {
  return new Date(t + getTzOffsetMin(t) * 60000);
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
  const guess = Date.UTC(y, m - 1, d);
  const first = guess - getTzOffsetMin(guess) * 60000;
  return guess - getTzOffsetMin(first) * 60000; // re-check at the result: midnight on a switch day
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
  0: { fg: "#3f6b55", bg: "#e6efe9", solid: "#6e9b84", border: "#C3E3D2" },
  1: { fg: "#7a5418", bg: "#f8ecd6", solid: "#c9963f", border: "#ecd9b0" },
  2: { fg: "#74490f", bg: "#f5e6d2", solid: "#b9813a", border: "#ecd3b3" },
  3: { fg: "#a53b43", bg: "#f6dfe2", solid: "#c0565e", border: "#e8bcc1" },
};

export function levelColors(level: number) {
  return LEVEL_COLORS[(Math.max(0, Math.min(3, level)) as Level)];
}

/** Sentence case for routing lines from the rules ("breast symptoms with ..." -> "Breast symptoms with ..."). */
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

// ---- numbers ----

/** Hours as "8 h 20 min" (rounded to 5 minutes by default). 0.5 -> "30 min", 8 -> "8 h". */
export function fmtDuration(hours: number | null | undefined, stepMin = 5): string {
  if (hours === null || hours === undefined || !Number.isFinite(hours)) return "n/a";
  const step = Math.max(1, stepMin);
  const total = Math.round((Math.abs(hours) * 60) / step) * step;
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** A signed number that never prints "-0.0": "+2.5", "-1.2", "0.0". Uses a true minus sign only
 * when `minus` is given; the default is the plain hyphen so it matches the engine's strings. */
export function fmtSigned(n: number | null | undefined, digits = 1, minus = "-"): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "n/a";
  const r = Number(n.toFixed(digits));
  if (r === 0) return (0).toFixed(digits);
  return `${r > 0 ? "+" : minus}${Math.abs(r).toFixed(digits)}`;
}

/** Fixed decimals without a negative zero: fmtFixed(-0.04, 1) -> "0.0". */
export function fmtFixed(n: number | null | undefined, digits = 0): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "n/a";
  const r = Number(n.toFixed(digits));
  return (r === 0 ? 0 : r).toFixed(digits);
}

/** The fewest decimals (starting from `digits`, up to `maxDigits`) at which the printed value does
 * not land on or inside the printed range when the real value is outside it, and the reverse. So a
 * value and its usual range are always printed with the same decimals and never contradict the
 * flag ("95 %, usually 96.5 to 97.2" cannot happen). */
export function rangeDigits(value: number, low: number, high: number, digits = 0, maxDigits = 3): number {
  const below = value < low;
  const above = value > high;
  for (let d = Math.max(0, digits); d <= maxDigits; d++) {
    const v = Number(value.toFixed(d));
    const lo = Number(low.toFixed(d));
    const hi = Number(high.toFixed(d));
    if (below ? v < lo : above ? v > hi : v >= lo && v <= hi) return d;
  }
  return maxDigits;
}

export interface ValueRange {
  value: string;
  low: string;
  high: string;
  digits: number;
  /** "66 bpm, usually 59 to 62" */
  text: string;
}

/** A value and its usual range with the same number of decimals. Prefer the engine's own
 * `signals[].text`, which is already formatted this way; use this where only numbers exist. */
export function fmtValueRange(
  value: number,
  low: number,
  high: number,
  opts: { digits?: number; unit?: string; maxDigits?: number } = {},
): ValueRange {
  const d = rangeDigits(value, low, high, opts.digits ?? 0, opts.maxDigits ?? 3);
  const v = fmtFixed(value, d);
  const lo = fmtFixed(low, d);
  const hi = fmtFixed(high, d);
  const unit = opts.unit ? ` ${opts.unit}` : "";
  return { value: v, low: lo, high: hi, digits: d, text: `${v}${unit}, usually ${lo} to ${hi}` };
}

/** "1 night", "3 nights". */
export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** "1 night in a row" never reads well: one night is "one night", two or more are "n nights in a row". */
export function fmtStreak(nights: number): string {
  if (nights <= 0) return "no nights";
  if (nights === 1) return "one night";
  return `${nights} nights in a row`;
}

/** Lower-case the first letter, for joining an engine sentence after a colon. */
export function lowerFirst(s: string | null | undefined): string {
  if (!s) return "";
  return s.charAt(0).toLowerCase() + s.slice(1);
}

export type TempUnit = "F" | "C";

/** A temperature stored in °C, in her unit: "38.2 °C" or "100.8 °F". */
export function fmtTemp(c: number, unit: TempUnit): string {
  return unit === "F" ? `${(c * 9 / 5 + 32).toFixed(1)} °F` : `${c.toFixed(1)} °C`;
}

/** A temperature change stored in °C, in her unit, signed: "+0.4°". */
export function fmtTempDelta(dc: number, unit: TempUnit): string {
  const d = unit === "F" ? dc * 9 / 5 : dc;
  return `${d > 0 ? "+" : "−"}${Math.abs(d).toFixed(1)}°`;
}
