"use client";

import { useEffect, useState } from "react";

/** Measure an element's width (for pixel-accurate SVG charts). Returns a callback ref. */
export function useWidth<T extends HTMLElement>(initial = 900): [(el: T | null) => void, number] {
  const [el, setEl] = useState<T | null>(null);
  const [w, setW] = useState(initial);
  useEffect(() => {
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const cw = entries[0]?.contentRect.width;
      if (cw) setW((prev) => (Math.abs(cw - prev) > 0.5 ? cw : prev));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return [setEl, w];
}

export function scale(d0: number, d1: number, r0: number, r1: number) {
  const k = d1 === d0 ? 0 : (r1 - r0) / (d1 - d0);
  return (v: number) => r0 + (v - d0) * k;
}

export function extent(values: (number | null | undefined)[], padFrac = 0.12, minSpan = 0): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of values) {
    if (v === null || v === undefined || !Number.isFinite(v)) continue;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  if (lo === Infinity) return [0, 1];
  let span = hi - lo;
  if (span < minSpan) {
    const mid = (hi + lo) / 2;
    lo = mid - minSpan / 2;
    hi = mid + minSpan / 2;
    span = minSpan;
  }
  const pad = (span || 1) * padFrac;
  return [lo - pad, hi + pad];
}

/** SVG path through points, breaking at nulls. */
export function linePath(pts: ([number, number] | null)[]): string {
  let d = "";
  let pen = false;
  for (const p of pts) {
    if (!p) {
      pen = false;
      continue;
    }
    d += `${pen ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`;
    pen = true;
  }
  return d;
}

export const CHART = {
  ink: "#14211e",
  muted: "#55635f",
  grid: "#e3e8e5",
  hairline: "#b9c3bf",
  band: "#a9d3cd",
  bandEdge: "#4f9a91",
  accent: "#0e5a54",
  sleep: "#f5e4ef",
};

/** "34.2 to 34.2" reads as a mistake: add a digit when the two ends round to the same value. */
export function fmtRange(low: number, high: number, digits: number): string {
  const d = low.toFixed(digits) === high.toFixed(digits) && low !== high ? digits + 1 : digits;
  return `${low.toFixed(d)} to ${high.toFixed(d)}`;
}

/** Two to four round tick values inside [lo, hi]. */
export function niceTicks(lo: number, hi: number, target = 3): number[] {
  const span = hi - lo;
  if (!(span > 0)) return [lo];
  const raw = span / target;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= target + 0.5) ?? 10 * mag;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(Number(v.toFixed(6)));
  return out;
}

export function tickDigits(ticks: number[]): number {
  return ticks.some((v) => Math.abs(v * 10 - Math.round(v * 10)) > 1e-6) ? 2 : ticks.some((v) => Math.abs(v - Math.round(v)) > 1e-6) ? 1 : 0;
}

/** q-th quantile (0..1) of a list of numbers. */
export function quantile(values: number[], q: number): number {
  if (!values.length) return NaN;
  const s = [...values].sort((a, b) => a - b);
  const i = (s.length - 1) * q;
  const a = Math.floor(i);
  const b = Math.ceil(i);
  return s[a] + (s[b] - s[a]) * (i - a);
}
