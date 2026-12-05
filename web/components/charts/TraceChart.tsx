"use client";

import { useMemo } from "react";
import { DAY_MS, HOUR_MS } from "@/lib/config";
import { fmtShortDate, fmtTime, startOfLocalDay } from "@/lib/format";
import type { Patient, TracePoint } from "@/lib/types";
import { CHART, extent, linePath, niceTicks, quantile, scale, tickDigits, useWidth } from "./util";

const ROW_H = 78;
const AXIS_H = 26;

/** Physiologically plausible limits; anything outside is a sensor artifact and is dropped. */
const ROWS: { key: keyof TracePoint; label: string; unit: string; digits: number; min: number; max: number }[] = [
  { key: "hr", label: "Heart rate", unit: "bpm", digits: 0, min: 30, max: 220 },
  { key: "temp", label: "Skin temperature", unit: "°C", digits: 1, min: 25, max: 42 },
  { key: "resp", label: "Breathing rate", unit: "breaths/min", digits: 1, min: 5, max: 45 },
  { key: "amp", label: "Pulse amplitude", unit: "relative", digits: 2, min: 0, max: 10 },
];

/** Continuous band trace for the days before the demo clock, with sleep windows shaded.
 * Rows with no data in the window are hidden. On real bands, impossible values are dropped and the
 * axis covers the 1st to 99th percentile (points outside are drawn at the edge). */
export function TraceChart({ patient, t, days = 3 }: { patient: Patient; t: number; days?: number }) {
  const [ref, width] = useWidth<HTMLDivElement>(1000);
  const narrow = width < 640;
  const gutterL = narrow ? 0 : 176;
  const gutterR = 40;
  const plotW = Math.max(120, width - gutterL - gutterR);
  const t0 = t - days * DAY_MS;
  const stepMs = (patient.trace_step_min || 15) * 60000;
  const real = patient.source === "real";

  const pts = useMemo(() => patient.trace.filter((p) => p.t >= t0 && p.t <= t), [patient.trace, t0, t]);

  const rows = useMemo(
    () =>
      ROWS.map((row) => {
        let dropped = 0;
        const series = pts
          .map((p) => {
            const v = p[row.key] as number | null | undefined;
            if (v === null || v === undefined || !Number.isFinite(v)) return null;
            if (v < row.min || v > row.max) {
              dropped++;
              return null;
            }
            return { t: p.t, v };
          })
          .filter((d): d is { t: number; v: number } => d !== null);
        let clamped = 0;
        let lo: number;
        let hi: number;
        if (real && series.length >= 20) {
          const vs = series.map((d) => d.v);
          const q1 = quantile(vs, 0.01);
          const q99 = quantile(vs, 0.99);
          clamped = vs.filter((v) => v < q1 || v > q99).length;
          [lo, hi] = extent([q1, q99], 0.1);
        } else {
          [lo, hi] = extent(series.map((d) => d.v), 0.12);
        }
        return { ...row, series, lo, hi, dropped, clamped };
      }).filter((r) => r.series.length > 0),
    [pts, real],
  );

  const x = scale(t0, t, gutterL, gutterL + plotW);
  const plotH = rows.length * ROW_H;
  const height = plotH + AXIS_H;
  const sleeps = patient.nights.filter((n) => n.end_ms > t0 && n.start_ms < t);

  const ticks: number[] = [];
  for (let d = startOfLocalDay(t0); d <= t; d += DAY_MS / 2) if (d >= t0) ticks.push(d);

  if (!rows.length) {
    return (
      <div ref={ref} className="rounded-lg border border-dashed border-hairline-strong p-6 text-muted">
        No band data in the {days} days before the demo clock.
      </div>
    );
  }
  const totalDropped = rows.reduce((a, r) => a + r.dropped, 0);
  const totalClamped = rows.reduce((a, r) => a + r.clamped, 0);

  return (
    <div ref={ref} className="w-full">
      <svg width={width} height={height} role="img" aria-label={`Band trace for the ${days} days before the demo clock`} className="block">
        {sleeps.map((n) => {
          const xa = Math.max(gutterL, x(n.start_ms));
          const xb = Math.min(gutterL + plotW, x(Math.min(n.end_ms, t)));
          return xb > xa ? (
            <g key={n.date}>
              <rect x={xa} y={0} width={xb - xa} height={plotH} fill={CHART.sleep} />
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
          const y = scale(row.lo, row.hi, top + ROW_H - 9, top + 15);
          const yc = (v: number) => Math.max(top + 4, Math.min(top + ROW_H - 3, y(v)));
          const s = row.series;
          const path = linePath(
            s.flatMap((d, i) => {
              const pt: [number, number] = [x(d.t), yc(d.v)];
              return i > 0 && d.t - s[i - 1].t > stepMs * 2.5 ? [null, pt] : [pt];
            }),
          );
          const last = s[s.length - 1];
          const tks = niceTicks(row.lo, row.hi, 2).filter((v) => y(v) > top + 8 && y(v) < top + ROW_H - 4);
          const td = tickDigits(tks);
          return (
            <g key={row.key}>
              <line x1={gutterL} x2={gutterL + plotW} y1={top + 0.5} y2={top + 0.5} stroke={CHART.hairline} />
              {tks.map((v) => (
                <g key={v}>
                  <line x1={gutterL} x2={gutterL + plotW} y1={y(v)} y2={y(v)} stroke={CHART.grid} />
                  <text x={gutterL + plotW + 6} y={y(v) + 3.8} fontSize="11" fill={CHART.muted} style={{ fontVariantNumeric: "tabular-nums" }}>
                    {v.toFixed(td)}
                  </text>
                </g>
              ))}
              {!narrow ? (
                <>
                  <text x={0} y={top + 20} fontSize="13" fontWeight={700} fill={CHART.ink}>
                    {row.label}
                  </text>
                  <text x={0} y={top + 44} fontSize="20" fontWeight={700} fill={CHART.ink} style={{ fontVariantNumeric: "tabular-nums" }}>
                    {last.v.toFixed(row.digits)}
                    <tspan fontSize="11.5" fontWeight={400} fill={CHART.muted} dx="5">
                      {row.unit}
                    </tspan>
                  </text>
                  <text x={0} y={top + 61} fontSize="11.5" fill={CHART.muted}>
                    latest, {t - last.t > 20 * HOUR_MS ? `${fmtShortDate(last.t)} ` : ""}
                    {fmtTime(last.t)}
                  </text>
                </>
              ) : (
                <text x={4} y={top + 12} fontSize="11.5" fontWeight={700} fill={CHART.ink}>
                  {row.label}
                  <tspan fontWeight={400} fill={CHART.muted}>{` (${row.unit})`}</tspan>
                </text>
              )}
              <path d={path} fill="none" stroke={CHART.ink} strokeWidth={1.5} strokeLinejoin="round" />
              {s.map((d, i) => {
                const gapBefore = i === 0 || d.t - s[i - 1].t > stepMs * 2.5;
                const gapAfter = i === s.length - 1 || s[i + 1].t - d.t > stepMs * 2.5;
                return gapBefore && gapAfter ? <circle key={i} cx={x(d.t)} cy={yc(d.v)} r={1.7} fill={CHART.ink} /> : null;
              })}
            </g>
          );
        })}
        <line x1={gutterL} x2={gutterL + plotW} y1={plotH + 0.5} y2={plotH + 0.5} stroke={CHART.hairline} />
        {ticks.map((d) => {
          const midnight = Math.abs(((d - startOfLocalDay(d)) / HOUR_MS) % 24) < 0.01;
          return (
            <g key={d}>
              <line x1={x(d)} x2={x(d)} y1={0} y2={plotH + (midnight ? 5 : 3)} stroke={midnight ? CHART.hairline : CHART.grid} strokeDasharray={midnight ? "" : "2 4"} />
              {x(d) < gutterL + plotW - 30 ? (
                <text x={x(d) + 4} y={height - 7} fontSize="11" fill={CHART.muted} style={{ fontVariantNumeric: "tabular-nums" }}>
                  {midnight ? fmtShortDate(d) : "noon"}
                </text>
              ) : null}
            </g>
          );
        })}
        <line x1={gutterL + plotW} x2={gutterL + plotW} y1={0} y2={plotH} stroke={CHART.accent} strokeWidth={2} />
      </svg>
      <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-[0.8rem] text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-3 w-6 rounded-sm border border-hairline" style={{ background: CHART.sleep }} /> sleep window
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-3 w-[2px]" style={{ background: CHART.accent }} /> demo clock (right edge)
        </span>
        <span>One point every {patient.trace_step_min} minutes; gaps are times the band recorded nothing</span>
        {real ? (
          <span className="tnum">
            Axis covers the 1st to 99th percentile of each signal
            {totalClamped ? `; ${totalClamped} points beyond it are drawn at the edge` : ""}
            {totalDropped ? `; ${totalDropped} physiologically impossible points dropped` : ""}.
          </span>
        ) : null}
      </div>
    </div>
  );
}
