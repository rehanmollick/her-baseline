"use client";

import { useMemo, useState } from "react";
import { HOUR_MS } from "@/lib/config";
import { fmtDateKey, fmtDay, fmtShortDate, levelColors, levelName, SIGNAL_META } from "@/lib/format";
import type { Night, Patient } from "@/lib/types";
import { CHART, extent, fmtRange, linePath, scale, useWidth } from "./util";

const ROW_H = 92;
const LANE_H = 30;
const AXIS_H = 26;
const SIGNALS = ["hr", "hrv", "resp", "temp", "spo2"] as const;

type RowDef = {
  key: string;
  label: string;
  unit: string;
  digits: number;
  value: (n: Night) => number | null;
  band: (n: Night) => { low: number; high: number; median: number } | null;
  threshold?: number;
  note?: string;
  available: boolean;
};

/** Nightly values against her personal baseline band. One row per signal, shared x axis.
 * Nights after the demo clock are hidden. */
export function SignalChart({ patient, t, pulseThreshold }: { patient: Patient; t: number; pulseThreshold?: number }) {
  const [ref, width] = useWidth<HTMLDivElement>(1000);
  const [hover, setHover] = useState<number | null>(null);
  const nights = patient.nights;
  const narrow = width < 640;
  const gutterL = narrow ? 0 : 190;
  const gutterR = 44;
  const plotW = Math.max(120, width - gutterL - gutterR);

  const rows: RowDef[] = useMemo(() => {
    const base: RowDef[] = SIGNALS.map((k) => {
      const meta = SIGNAL_META[k];
      return {
        key: k,
        label: meta.label,
        unit: meta.unit,
        digits: meta.digits,
        value: (n: Night) => (n[k] ?? null) as number | null,
        band: (n: Night) => n.result?.baseline?.[k] ?? null,
        available: patient.signals_available.includes(k) && nights.some((n) => n[k] !== null && n[k] !== undefined),
      };
    });
    if (nights.some((n) => n.pulse_drift !== null && n.pulse_drift !== undefined)) {
      base.push({
        key: "pulse",
        label: "Pulse-shape drift",
        unit: "vs her own pulse shape",
        digits: 1,
        value: (n: Night) => n.pulse_drift ?? null,
        band: () => null,
        threshold: pulseThreshold,
        note: patient.source === "simulated" ? "simulated drift" : "from raw band PPG",
        available: true,
      });
    }
    return base;
  }, [nights, patient.signals_available, patient.source, pulseThreshold]);

  if (!nights.length) return <div className="p-6 text-muted">No nights recorded yet.</div>;

  const t0 = nights[0].t - 14 * HOUR_MS;
  const t1 = nights[nights.length - 1].t + 14 * HOUR_MS;
  const x = scale(t0, t1, gutterL, gutterL + plotW);
  const visible = nights.filter((n) => n.t <= t);
  const clockX = Math.max(gutterL, Math.min(gutterL + plotW, x(t)));
  const height = LANE_H + rows.length * ROW_H + AXIS_H;
  const hovered = hover !== null ? nights[hover] : null;
  const focus = hovered && hovered.t <= t ? hovered : visible[visible.length - 1] ?? null;

  // Runs of consecutive flagged nights, for one label per run.
  const runs: { from: Night; to: Night; level: number; n: number }[] = [];
  for (const n of visible) {
    const lv = n.result.level;
    const last = runs[runs.length - 1];
    if (lv >= 1) {
      if (last && last.level === lv && nights.indexOf(n) === nights.indexOf(last.to) + 1) {
        last.to = n;
        last.n++;
      } else runs.push({ from: n, to: n, level: lv, n: 1 });
    }
  }

  // One label per run, nudged apart so neighbours never overlap.
  const labels = runs.map((r) => {
    const text = levelName(r.level) + (r.n > 1 ? ` · ${r.n} nights` : "");
    const w = text.length * 6.3 + 16;
    return { text, w, x: (x(r.from.t) + x(r.to.t)) / 2 - w / 2 };
  });
  for (let i = 0; i < labels.length; i++) {
    const min = i === 0 ? gutterL : labels[i - 1].x + labels[i - 1].w + 4;
    labels[i].x = Math.max(labels[i].x, min);
  }
  for (let i = labels.length - 1; i >= 0; i--) {
    const max = (i === labels.length - 1 ? gutterL + plotW : labels[i + 1].x - 4) - labels[i].w;
    labels[i].x = Math.min(labels[i].x, max);
  }

  const labelEvery = Math.max(1, Math.ceil(nights.length / Math.max(2, Math.floor(plotW / 62))));

  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    let best = 0;
    let bd = Infinity;
    nights.forEach((n, i) => {
      const d = Math.abs(x(n.t) - px);
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    setHover(best);
  };

  return (
    <div ref={ref} className="w-full">
      {narrow && focus ? (
        <div className="tnum mb-1 text-[0.8rem] text-muted">
          Night of {fmtDateKey(focus.date)}:{" "}
          {rows
            .filter((r) => r.available && r.value(focus) !== null)
            .map((r) => `${r.label.toLowerCase()} ${(r.value(focus) as number).toFixed(r.digits)}`)
            .join(", ")}
        </div>
      ) : null}
      <svg
        width={width}
        height={height}
        role="img"
        aria-label={`Nightly signals against the personal baseline band for ${patient.display}`}
        onMouseMove={onMove}
        onMouseLeave={() => setHover(null)}
        className="block select-none"
      >
        {/* flagged-night lane */}
        {!narrow ? (
          <text x={0} y={19} fontSize="11.5" fontWeight={700} fill={CHART.muted} letterSpacing="0.07em">
            FLAGGED NIGHTS
          </text>
        ) : null}
        {runs.map((r, i) => {
          const c = levelColors(r.level);
          const xa = x(r.from.t) - 9;
          const xb = x(r.to.t) + 9;
          const lab = labels[i];
          return (
            <g key={i}>
              <rect x={xa} y={LANE_H - 5} width={Math.max(xb - xa, 18)} height={rows.length * ROW_H + 5} fill={c.bg} opacity={0.55} rx={4} />
              <rect x={lab.x} y={4} width={lab.w} height={19} rx={9.5} fill={c.bg} stroke={c.border} />
              <text x={lab.x + lab.w / 2} y={17.5} fontSize="11" fontWeight={700} fill={c.fg} textAnchor="middle">
                {lab.text}
              </text>
            </g>
          );
        })}

        {rows.map((row, ri) => {
          const top = LANE_H + ri * ROW_H;
          const padT = 12;
          const padB = 12;
          const vals = nights.map((n) => row.value(n));
          const bands = nights.map((n) => row.band(n));
          const [lo, hi] = extent(
            [...vals, ...bands.map((b) => b?.low), ...bands.map((b) => b?.high), row.threshold],
            0.14,
          );
          const y = scale(lo, hi, top + ROW_H - padB, top + padT);
          const visIdx = nights.map((n, i) => (n.t <= t ? i : -1)).filter((i) => i >= 0);
          const bandPts = visIdx.filter((i) => bands[i]);
          const bandPath =
            bandPts.length > 1
              ? `M${bandPts.map((i) => `${x(nights[i].t).toFixed(1)},${y(bands[i]!.high).toFixed(1)}`).join("L")}L${[...bandPts]
                  .reverse()
                  .map((i) => `${x(nights[i].t).toFixed(1)},${y(bands[i]!.low).toFixed(1)}`)
                  .join("L")}Z`
              : "";
          const line = linePath(visIdx.map((i) => (vals[i] === null ? null : [x(nights[i].t), y(vals[i] as number)])));
          const fv = focus ? row.value(focus) : null;
          const fb = focus ? row.band(focus) : null;
          return (
            <g key={row.key}>
              <line x1={gutterL} x2={gutterL + plotW} y1={top + 0.5} y2={top + 0.5} stroke={CHART.grid} />
              {!narrow ? (
                <>
                  <text x={0} y={top + 24} fontSize="14" fontWeight={700} fill={CHART.ink}>
                    {row.label}
                  </text>
                  {row.available ? (
                    <>
                      <text x={0} y={top + 52} fontSize="24" fontWeight={700} fill={CHART.ink} style={{ fontVariantNumeric: "tabular-nums" }}>
                        {fv !== null && fv !== undefined ? fv.toFixed(row.digits) : "–"}
                        <tspan fontSize="12" fontWeight={400} fill={CHART.muted} dx="5">
                          {row.unit}
                        </tspan>
                      </text>
                      <text x={0} y={top + 71} fontSize="12" fill={CHART.muted} style={{ fontVariantNumeric: "tabular-nums" }}>
                        {fb
                          ? `usually ${fmtRange(fb.low, fb.high, row.digits)}`
                          : row.threshold !== undefined
                            ? `asks for a cuff at ${row.threshold} on 2 nights`
                            : "baseline still forming"}
                      </text>
                      {row.note ? (
                        <text x={0} y={top + 85} fontSize="11" fill={CHART.muted} fontStyle="italic">
                          {row.note}
                        </text>
                      ) : null}
                    </>
                  ) : (
                    <text x={0} y={top + 46} fontSize="12.5" fill={CHART.muted}>
                      not available for this band
                    </text>
                  )}
                </>
              ) : (
                <text x={4} y={top + 13} fontSize="11.5" fontWeight={700} fill={CHART.ink}>
                  {row.label}
                  <tspan fontWeight={400} fill={CHART.muted}>
                    {row.available ? ` (${row.unit})` : ": not available for this band"}
                  </tspan>
                </text>
              )}
              {row.available ? (
                <>
                  {bandPath ? <path d={bandPath} fill={CHART.band} opacity={0.75} /> : null}
                  {row.threshold !== undefined ? (
                    <>
                      <line x1={gutterL} x2={gutterL + plotW} y1={y(row.threshold)} y2={y(row.threshold)} stroke={CHART.muted} strokeDasharray="5 4" />
                      <text x={gutterL + 4} y={y(row.threshold) - 4} fontSize="10.5" fill={CHART.muted}>
                        screen threshold {row.threshold}
                      </text>
                    </>
                  ) : null}
                  <path d={line} fill="none" stroke={CHART.ink} strokeWidth={1.8} strokeLinejoin="round" />
                  {visIdx.map((i) => {
                    const v = vals[i];
                    if (v === null) return null;
                    const n = nights[i];
                    const lv = n.result.level;
                    const moved = row.key === "pulse" ? Boolean(n.pulse_screen_positive) : n.result.moved?.includes(row.key);
                    const c = levelColors(lv);
                    const flagged = lv >= 1 && moved;
                    return (
                      <circle
                        key={i}
                        cx={x(n.t)}
                        cy={y(v)}
                        r={flagged ? 5.2 : moved ? 4 : 2.8}
                        fill={flagged ? c.solid : moved ? "#fff" : CHART.ink}
                        stroke={flagged ? "#fff" : CHART.ink}
                        strokeWidth={flagged ? 1.6 : moved ? 1.8 : 0}
                      />
                    );
                  })}
                  <text x={gutterL + plotW + 6} y={top + padT + 4} fontSize="10.5" fill={CHART.muted} style={{ fontVariantNumeric: "tabular-nums" }}>
                    {hi.toFixed(row.digits)}
                  </text>
                  <text x={gutterL + plotW + 6} y={top + ROW_H - padB + 4} fontSize="10.5" fill={CHART.muted} style={{ fontVariantNumeric: "tabular-nums" }}>
                    {lo.toFixed(row.digits)}
                  </text>
                </>
              ) : null}
            </g>
          );
        })}
        <line x1={gutterL} x2={gutterL + plotW} y1={LANE_H + rows.length * ROW_H + 0.5} y2={LANE_H + rows.length * ROW_H + 0.5} stroke={CHART.hairline} />

        {/* x axis */}
        {nights.map((n, i) =>
          i % labelEvery === 0 ? (
            <g key={n.date}>
              <line x1={x(n.t)} x2={x(n.t)} y1={LANE_H + rows.length * ROW_H} y2={LANE_H + rows.length * ROW_H + 4} stroke={CHART.hairline} />
              <text x={x(n.t)} y={height - 7} fontSize="11" textAnchor="middle" fill={CHART.muted} style={{ fontVariantNumeric: "tabular-nums" }}>
                {fmtDateKey(n.date)}
              </text>
            </g>
          ) : null,
        )}

        {/* hover */}
        {hovered && hovered.t <= t ? (
          <line x1={x(hovered.t)} x2={x(hovered.t)} y1={LANE_H} y2={LANE_H + rows.length * ROW_H} stroke={CHART.accent} strokeWidth={1} />
        ) : null}

        {/* demo clock */}
        {t < t1 ? (
          <g>
            <rect x={clockX} y={LANE_H} width={Math.max(0, gutterL + plotW - clockX)} height={rows.length * ROW_H} fill="#f3f5f3" opacity={0.85} />
            <line x1={clockX} x2={clockX} y1={LANE_H - 4} y2={LANE_H + rows.length * ROW_H} stroke={CHART.accent} strokeWidth={2} />
            <text
              x={clockX + (clockX > gutterL + plotW - 150 ? -6 : 6)}
              y={LANE_H + rows.length * ROW_H - 8}
              fontSize="11"
              fontWeight={700}
              fill={CHART.accent}
              textAnchor={clockX > gutterL + plotW - 150 ? "end" : "start"}
            >
              Demo clock · {fmtShortDate(t)}
            </text>
          </g>
        ) : null}
      </svg>
      <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-[0.8rem] text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-3 w-6 rounded-sm" style={{ background: CHART.band }} /> her usual range (personal baseline)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <svg width="14" height="14" aria-hidden>
            <circle cx="7" cy="7" r="4" fill="#fff" stroke={CHART.ink} strokeWidth="1.8" />
          </svg>
          signal moved, night not flagged
        </span>
        <span className="inline-flex items-center gap-1.5">
          <svg width="14" height="14" aria-hidden>
            <circle cx="7" cy="7" r="5" fill="var(--l1-solid)" />
          </svg>
          moved on a Watch night
        </span>
        <span className="inline-flex items-center gap-1.5">
          <svg width="14" height="14" aria-hidden>
            <circle cx="7" cy="7" r="5" fill="var(--l2-solid)" />
          </svg>
          moved on a Check-in night
        </span>
        {focus && !narrow ? <span className="tnum ml-auto">Values shown: night of {fmtDay(focus.t)}</span> : null}
      </div>
    </div>
  );
}
