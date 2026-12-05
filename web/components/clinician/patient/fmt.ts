// Small formatting helpers for the patient page, on top of the shared ones in lib.

import { criterionKind, criterionLabel } from "@/lib/derive";
import { fmtDuration, fmtSigned as libSigned } from "@/lib/format";
import type { SignalResult } from "@/lib/types";

export { fmtDuration };
export { criterionKind, criterionLabel };

/** "+3.5", "−1.2", and "0.0" (never "-0.0"). */
export function fmtSigned(n: number, digits = 1): string {
  return libSigned(n, digits, "−");
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

const BASE_DIGITS: Record<string, number> = { hr: 0, hrv: 0, resp: 1, temp: 1, spo2: 0 };

/** Value and usual range printed with the same decimals, chosen so the printed value never sits
 * on or inside a printed range edge when the real value is outside it (and the reverse). */
export function fmtSignal(s: Pick<SignalResult, "key" | "value" | "usual_low" | "usual_high">): {
  value: string;
  low: string;
  high: string;
  range: string;
  digits: number;
} {
  const base = BASE_DIGITS[s.key] ?? 1;
  let d = base;
  // at most one extra decimal: the band has no more precision than that
  const max = base + 1;
  for (; d <= max; d++) {
    const v = Number(s.value.toFixed(d));
    const lo = Number(s.usual_low.toFixed(d));
    const hi = Number(s.usual_high.toFixed(d));
    const okLow = s.value < s.usual_low ? v < lo : v >= lo;
    const okHigh = s.value > s.usual_high ? v > hi : v <= hi;
    if (okLow && okHigh && lo !== hi) break;
  }
  d = Math.min(d, max);
  const low = s.usual_low.toFixed(d);
  const high = s.usual_high.toFixed(d);
  return { value: s.value.toFixed(d), low, high, range: `${low} to ${high}`, digits: d };
}

/** Note for simulated chart captions (the "Simulated · proxy data" tag comes from ChartCaption). */
export function simulatedNote(shapeSource?: string | null, seed?: number | null): string {
  return `Night-to-night variability measured on real band data; the condition trajectory is injected${
    shapeSource ? ` (${shapeSource})` : ""
  }${seed !== null && seed !== undefined ? `; seed ${seed}` : ""}.`;
}

/** "38.4 °C (101.1 °F)" */
export function fmtTempBoth(c: number): string {
  return `${c.toFixed(1)} °C (${((c * 9) / 5 + 32).toFixed(1)} °F)`;
}

/** Same-day threshold for a thermometer reading, from clinical_rules.json (null when the rules have none). */
export function feverThresholdC(rules: unknown): number | null {
  const t = (rules as { temperature?: { same_day_c?: number } }).temperature?.same_day_c;
  return typeof t === "number" ? t : null;
}


/** One line saying what a thermometer reading does to the routing, from the shared rules' tiers. */
export function thermometerNote(tempC: number, rules: unknown): string {
  const tr = (rules as { temperature?: { same_day_c: number; now_c?: number; low_c?: number } } | null)?.temperature;
  if (!tr) return "";
  if (tr.now_c !== undefined && tempC >= tr.now_c) return `at or above ${tr.now_c.toFixed(1)} °C: routes call-now on its own (our rule)`;
  if (tempC >= tr.same_day_c) return `at or above ${tr.same_day_c.toFixed(1)} °C: routes same-day on its own (published criterion)`;
  if (tr.low_c !== undefined && tempC < tr.low_c) return `below ${tr.low_c.toFixed(1)} °C: routes same-day on its own (our rule)`;
  return `between ${(tr.low_c ?? 36).toFixed(1)} and ${tr.same_day_c.toFixed(1)} °C: does not route on its own`;
}
