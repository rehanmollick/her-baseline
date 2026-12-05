"use client";

import { useMemo } from "react";
import { DAY_MS, HOUR_MS } from "@/lib/config";
import { fmtShortDate, fmtTime, startOfLocalDay } from "@/lib/format";
import type { Patient, TracePoint } from "@/lib/types";
import { CHART, extent, linePath, scale, useWidth } from "./util";

const ROW_H = 84;
const AXIS_H = 26;

const ROWS: { key: keyof TracePoint; label: string; unit: string; digits: number }[] = [
  { key: "hr", label: "Heart rate", unit: "bpm", digits: 0 },
  { key: "temp", label: "Skin temperature", unit: "°C", digits: 1 },
  { key: "resp", label: "Breathing rate", unit: "breaths/min", digits: 1 },
  { key: "amp", label: "Pulse amplitude", unit: "relative", digits: 2 },
];

/** Continuous band trace for the days before the demo clock, with sleep windows shaded. */
export function TraceChart({ patient, t, days = 3 }: { patient: Patient; t: number; days?: number }) {
  const [ref, width] = useWidth<HTMLDivElement>(1000);
  const narrow = width < 640;
  const gutterL = narrow ? 0 : 190;
  const gutterR = 44;
  const plotW = Math.max(120, width - gutterL - gutterR);
  const t0 = t - days * DAY_MS;
  const stepMs = (patient.trace_step_min || 15) * 60000;

  const pts = useMemo(() => patient.trace.filter((p) => p.t >= t0 && p.t <= t), [patient.trace, t0, t]);
  const rows = ROWS.filter((r) => patient.trace.some((p) => p[r.key] !== null && p[r.key] !== undefined));
  const x = scale(t0, t, gutterL, gutterL + plotW);
  const height = rows.length * ROW_H + AXIS_H;
  const sleeps = patient.nights.filter((n) => n.end_ms > t0 && n.start_ms < t);

  const ticks: number[] = [];
  for (let d = startOfLocalDay(t0); d <= t; d += DAY_MS / 2) if (d >= t0) ticks.push(d);

  if (!pts.length) {
    return (
      <div ref={ref} className="rounded-lg border border-dashed border-hairline-strong p-6 text-muted">
        No band data in the {days} days before the demo clock.
      </div>
    );
  }
  const last = pts[pts.length - 1];

  return (
    <div ref={ref} className="w-full">
      <svg width={width} height={height} role="img" aria-label={`Band trace for the ${days} days before the demo clock`} className="block">
        {sleeps.map((n) => {
          const xa = Math.max(gutterL, x(n.start_ms));
          const xb = Math.min(gutterL + plotW, x(Math.min(n.end_ms, t)));
          return xb > xa ? (
            <g key={n.date}>
              <rect x={xa} y={0} width={xb - xa} height={rows.length * ROW_H} fill={CHART.sleep} />
              {xb - xa > 44 ? (
                <text x={(xa + xb) / 2} y={12} fontSize="10.5" textAnchor="middle" fill={CHART.muted}>
                  asleep
                </text>
              ) : null}
            </g>
          ) : null;
        })}
        {rows.map((row, ri) => {
          const top = ri * ROW_H;
          const vals = pts.map((p) => (p[row.key] ?? null) as number | null);
          const [lo, hi] = extent(vals, 0.12);
          const y = scale(lo, hi, top + ROW_H - 10, top + 16);
          const path = linePath(
            pts.map((p, i) => {
              const v = vals[i];
              if (v === null) return null;
              if (i > 0 && p.t - pts[i - 1].t > stepMs * 2.5) return null;
              return [x(p.t), y(v)];
            }),
          );
          // isolated points after a gap still need a mark
          const lv = last[row.key] as number | null | undefined;
          return (
            <g key={row.key}>
              <line x1={gutterL} x2={gutterL + plotW} y1={top + 0.5} y2={top + 0.5} stroke={CHART.grid} />
              {!narrow ? (
                <>
                  <text x={0} y={top + 24} fontSize="14" fontWeight={700} fill={CHART.ink}>
                    {row.label}
                  </text>
                  <text x={0} y={top + 51} fontSize="22" fontWeight={700} fill={CHART.ink} style={{ fontVariantNumeric: "tabular-nums" }}>
                    {lv !== null && lv !== undefined ? lv.toFixed(row.digits) : "–"}
                    <tspan fontSize="12" fontWeight={400} fill={CHART.muted} dx="5">
                      {row.unit}
                    </tspan>
                  </text>
                  <text x={0} y={top + 68} fontSize="11.5" fill={CHART.muted}>
                    latest, {fmtTime(last.t)}
                  </text>
                </>
              ) : (
                <text x={4} y={top + 13} fontSize="11.5" fontWeight={700} fill={CHART.ink}>
                  {row.label}
                  <tspan fontWeight={400} fill={CHART.muted}>{` (${row.unit})`}</tspan>
                </text>
              )}
              <path d={path} fill="none" stroke={CHART.ink} strokeWidth={1.4} strokeLinejoin="round" />
              {pts.map((p, i) => {
                const v = vals[i];
                if (v === null) return null;
                const gapBefore = i === 0 || p.t - pts[i - 1].t > stepMs * 2.5;
                const gapAfter = i === pts.length - 1 || pts[i + 1].t - p.t > stepMs * 2.5;
                return gapBefore && gapAfter ? <circle key={i} cx={x(p.t)} cy={y(v)} r={1.6} fill={CHART.ink} /> : null;
              })}
              <text x={gutterL + plotW + 6} y={top + 20} fontSize="10.5" fill={CHART.muted} style={{ fontVariantNumeric: "tabular-nums" }}>
                {hi.toFixed(row.digits)}
              </text>
              <text x={gutterL + plotW + 6} y={top + ROW_H - 6} fontSize="10.5" fill={CHART.muted} style={{ fontVariantNumeric: "tabular-nums" }}>
                {lo.toFixed(row.digits)}
              </text>
            </g>
          );
        })}
        <line x1={gutterL} x2={gutterL + plotW} y1={rows.length * ROW_H + 0.5} y2={rows.length * ROW_H + 0.5} stroke={CHART.hairline} />
        {ticks.map((d) => {
          const midnight = Math.abs(((d - startOfLocalDay(d)) / HOUR_MS) % 24) < 0.01;
          return (
            <g key={d}>
              <line x1={x(d)} x2={x(d)} y1={0} y2={rows.length * ROW_H + (midnight ? 5 : 3)} stroke={midnight ? CHART.hairline : CHART.grid} strokeDasharray={midnight ? "" : "2 4"} />
              {x(d) < gutterL + plotW - 30 ? (
                <text x={x(d) + 4} y={height - 7} fontSize="11" fill={CHART.muted} style={{ fontVariantNumeric: "tabular-nums" }}>
                  {midnight ? fmtShortDate(d) : "noon"}
                </text>
              ) : null}
            </g>
          );
        })}
        <line x1={gutterL + plotW} x2={gutterL + plotW} y1={0} y2={rows.length * ROW_H} stroke={CHART.accent} strokeWidth={2} />
      </svg>
      <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-[0.8rem] text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-3 w-6 rounded-sm border border-hairline" style={{ background: CHART.sleep }} /> sleep window
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-3 w-[2px]" style={{ background: CHART.accent }} /> demo clock (right edge)
        </span>
        <span>One point every {patient.trace_step_min} minutes</span>
      </div>
    </div>
  );
}
