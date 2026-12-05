"use client";

import { useMemo, useState } from "react";
import { HOUR_MS } from "@/lib/config";
import { fmtDateKey, fmtDay, fmtShortDate, levelColors, levelName, SIGNAL_META } from "@/lib/format";
import type { Night, Patient } from "@/lib/types";
import { fmtSignal } from "@/components/clinician/patient/fmt";
import { hasProspective, prospective, pulseUntrusted } from "@/components/clinician/patient/extra";
import { CHART, extent, linePath, niceTicks, scale, tickDigits, useWidth } from "./util";

const LANE_H = 30;
const AXIS_H = 28;
const SIGNALS = ["hr", "hrv", "resp", "temp", "spo2"] as const;

type RowDef = {
  key: string;
  label: string;
  unit: string;
  digits: number;
  h: number;
  kind: "line" | "bars";
  value: (n: Night) => number | null;
  band: (n: Night) => { low: number; high: number } | null;
  threshold?: number;
  note?: string;
  domain?: [number, number];
  /** whether this night counts as positive / moved on this row (overrides the default) */
  positive?: (n: Night) => boolean;
};

/** Three (at most four) right-hand axis values: round ticks when they fit without crowding, else evenly spaced ones. */
function axisTicks(lo: number, hi: number, y: (v: number) => number, fits: (v: number) => boolean): number[] {
  const roomy = (t: number[]) => t.every((v, i) => i === 0 || Math.abs(y(v) - y(t[i - 1])) >= 16);
  for (const target of [3, 4, 5, 6, 8]) {
    let t = niceTicks(lo, hi, target).filter(fits);
    if (t.length >= 5) t = t.filter((_, i) => i % 2 === 0);
    if (t.length >= 3 && t.length <= 4 && roomy(t)) return t;
  }
  const span = hi - lo;
  const digits = span >= 8 ? 0 : span >= 0.8 ? 1 : 2;
  return [...new Set([lo + span * 0.18, lo + span * 0.5, lo + span * 0.82].map((v) => Number(v.toFixed(digits))))];
}

function fmtSignedZero(v: number, digits: number): string {
  const s = v.toFixed(digits);
  return Number(s) === 0 ? s.replace("-", "") : s;
}

/** Nightly values against her personal baseline band. One row per signal, shared x axis.
 * Nights after the demo clock are hidden. */
export function SignalChart({
  patient,
  t,
  pulseThreshold,
  rowHeight = 74,
}: {
  patient: Patient;
  t: number;
  pulseThreshold?: number;
  rowHeight?: number;
}) {
  const [ref, width] = useWidth<HTMLDivElement>(1000);
  const [hover, setHover] = useState<number | null>(null);
  const [driftMode, setDriftMode] = useState<"hindsight" | "prospective">("hindsight");
  const nights = patient.nights;
  const narrow = width < 640;
  const gutterL = narrow ? 0 : 176;
  const gutterR = 48;
  const canToggle = patient.source === "real" && hasProspective(nights);
  const mode = canToggle ? driftMode : "hindsight";
  const plotW = Math.max(120, width - gutterL - gutterR);

  const { rows, missing } = useMemo(() => {
    const base: RowDef[] = [];
    const missing: string[] = [];
    for (const k of SIGNALS) {
      const meta = SIGNAL_META[k];
      const available = patient.signals_available.includes(k) && nights.some((n) => n[k] !== null && n[k] !== undefined);
      if (!available) {
        missing.push(meta.label.toLowerCase());
        continue;
      }
      base.push({
        key: k,
        label: meta.label,
        unit: meta.unit,
        digits: meta.digits,
        h: rowHeight,
        kind: "line",
        value: (n: Night) => (n[k] ?? null) as number | null,
        band: (n: Night) => {
          const sig = n.result?.signals?.find((s) => s.key === k);
          if (sig) return { low: sig.usual_low, high: sig.usual_high };
          const b = n.result?.baseline?.[k];
          return b ? { low: b.low, high: b.high } : null;
        },
      });
    }
    if (nights.some((n) => n.pulse_drift !== null && n.pulse_drift !== undefined)) {
      base.push({
        key: "pulse",
        label: "Pulse-shape drift",
        unit: "vs her own pulse shape",
        digits: 1,
        h: rowHeight,
        kind: "line",
        value: (n: Night) => (mode === "prospective" ? (prospective(n)?.drift ?? null) : (n.pulse_drift ?? null)),
        positive: (n: Night) => (mode === "prospective" ? Boolean(prospective(n)?.positive) : Boolean(n.pulse_screen_positive)),
        band: () => null,
        threshold: pulseThreshold,
        note: patient.source === "simulated" ? "simulated drift" : mode === "prospective" ? "prospective: earlier nights only" : "hindsight (leave-one-out)",
      });
    }
    if (patient.source === "real" && nights.some((n) => n.sensorbio_scores?.recovery !== undefined && n.sensorbio_scores?.recovery !== null)) {
      base.push({
        key: "recovery",
        label: "Sensor Bio recovery score",
        unit: "of 100",
        digits: 0,
        h: Math.max(78, rowHeight + 6),
        kind: "bars",
        value: (n: Night) => n.sensorbio_scores?.recovery ?? null,
        band: () => null,
        note: "/v1/scores",
        domain: [0, 118],
      });
    }
    return { rows: base, missing };
  }, [nights, patient.signals_available, patient.source, pulseThreshold, rowHeight, mode]);

  if (!nights.length) return <div className="p-6 text-muted">No nights recorded yet.</div>;

  const tops: number[] = [];
  let acc = LANE_H;
  for (const r of rows) {
    tops.push(acc);
    acc += r.h;
  }
  const plotBottom = acc;
  const t0 = nights[0].t - 14 * HOUR_MS;
  const t1 = nights[nights.length - 1].t + 14 * HOUR_MS;
  const x = scale(t0, t1, gutterL, gutterL + plotW);
  const visible = nights.filter((n) => n.t <= t);
  const clockX = Math.max(gutterL, Math.min(gutterL + plotW, x(t)));
  const height = plotBottom + AXIS_H;
  const anyUntrusted = visible.some((n) => pulseUntrusted(n));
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
  const labels = runs.map((r) => {
    const text = levelName(r.level) + (r.n > 1 ? ` · ${r.n} nights` : "");
    const w = text.length * 6.9 + 18;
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

  const labelEvery = Math.max(1, Math.ceil(nights.length / Math.max(2, Math.floor(plotW / 70))));
  const barW = Math.max(4, Math.min(22, (plotW / Math.max(1, nights.length)) * 0.62));

  // where the personal baseline band begins (the engine needs a few nights first)
  const firstBandIdx = nights.findIndex((n) => rows.some((r) => r.kind === "line" && r.band(n)));
  const bandStartNote = firstBandIdx > 0 && nights[firstBandIdx].t <= t ? firstBandIdx : -1;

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
            .filter((r) => r.value(focus) !== null)
            .map((r) => `${r.label.toLowerCase()} ${fmtSignedZero(r.value(focus) as number, r.digits)}`)
            .join(", ")}
        </div>
      ) : null}
      {canToggle ? (
        <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[0.82rem] text-muted" data-testid="drift-mode">
          <span className="font-bold text-ink-2">Pulse-shape drift baseline</span>
          <div role="group" aria-label="Baseline used for the pulse-shape drift row" className="flex overflow-hidden rounded-full border-[1.5px] border-hairline-strong">
            {(["hindsight", "prospective"] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={mode === m}
                data-testid={`drift-mode-${m}`}
                onClick={() => setDriftMode(m)}
                className={`px-3 py-1.5 text-[0.78rem] font-bold leading-none ${mode === m ? "bg-accent text-white" : "bg-surface text-ink-2 hover:bg-accent-soft"}`}
              >
                {m === "hindsight" ? "Hindsight (leave-one-out)" : "Prospective (earlier nights only)"}
              </button>
            ))}
          </div>
          <span className="min-w-0">
            {mode === "hindsight"
              ? "Default: each night against all her other nights, including later ones. A live system cannot do that."
              : "What a live system has: each night against earlier nights only. Needs 5 earlier nights, so the first nights are not plotted."}
          </span>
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
        {!narrow ? (
          <text x={0} y={19} fontSize="12.5" fontWeight={700} fill={CHART.muted} letterSpacing="0.07em">
            FLAGGED BY SIGNALS
          </text>
        ) : null}
        {runs.map((r, i) => {
          const c = levelColors(r.level);
          const xa = x(r.from.t) - 9;
          const xb = x(r.to.t) + 9;
          const lab = labels[i];
          return (
            <g key={i}>
              <rect x={xa} y={LANE_H - 5} width={Math.max(xb - xa, 18)} height={plotBottom - LANE_H + 5} fill={c.bg} opacity={0.6} rx={4} />
              <rect x={lab.x} y={4} width={lab.w} height={19} rx={9.5} fill={c.bg} stroke={c.border} />
              <text x={lab.x + lab.w / 2} y={17.8} fontSize="12" fontWeight={700} fill={c.fg} textAnchor="middle">
                {lab.text}
              </text>
            </g>
          );
        })}

        {rows.map((row, ri) => {
          const top = tops[ri];
          const padT = 11;
          const padB = 9;
          const vals = nights.map((n) => row.value(n));
          const bands = nights.map((n) => row.band(n));
          const [lo, hi] = row.domain ?? extent([...vals, ...bands.map((b) => b?.low), ...bands.map((b) => b?.high), row.threshold], 0.12);
          const y = scale(lo, hi, top + row.h - padB, top + padT);
          const visIdx = nights.map((n, i) => (n.t <= t ? i : -1)).filter((i) => i >= 0);
          const bandPts = visIdx.filter((i) => bands[i]);
          const hiPts = bandPts.map((i) => `${x(nights[i].t).toFixed(1)},${y(bands[i]!.high).toFixed(1)}`);
          const loPts = bandPts.map((i) => `${x(nights[i].t).toFixed(1)},${y(bands[i]!.low).toFixed(1)}`);
          const bandPath = bandPts.length > 1 ? `M${hiPts.join("L")}L${[...loPts].reverse().join("L")}Z` : "";
          const line = linePath(visIdx.map((i) => (vals[i] === null ? null : [x(nights[i].t), y(vals[i] as number)])));
          const fv = focus ? row.value(focus) : null;
          const fb = focus ? row.band(focus) : null;
          const ff = fv !== null && fv !== undefined && fb ? fmtSignal({ key: row.key, value: fv, usual_low: fb.low, usual_high: fb.high }) : null;
          const ticks = row.kind === "bars" ? [0, 50, 100] : axisTicks(lo, hi, y, (v) => y(v) > top + 8 && y(v) < top + row.h - 4);
          const td = Math.max(tickDigits(ticks), 0);
          return (
            <g key={row.key}>
              <line x1={gutterL} x2={gutterL + plotW} y1={top + 0.5} y2={top + 0.5} stroke={CHART.hairline} />
              {ticks.map((v) => (
                <g key={v}>
                  <line x1={gutterL} x2={gutterL + plotW} y1={y(v)} y2={y(v)} stroke={CHART.grid} />
                  <text x={gutterL + plotW + 6} y={y(v) + 4.3} fontSize="12.5" fill={CHART.muted} style={{ fontVariantNumeric: "tabular-nums" }}>
                    {v.toFixed(td)}
                  </text>
                </g>
              ))}
              {!narrow ? (
                row.kind === "bars" ? (
                  <>
                    <text x={0} y={top + 18} fontSize="13" fontWeight={700} fill={CHART.ink}>
                      {row.label}
                    </text>
                    <text x={0} y={top + 39} fontSize="19" fontWeight={700} fill={CHART.ink} style={{ fontVariantNumeric: "tabular-nums" }}>
                      {fv !== null && fv !== undefined ? fv.toFixed(0) : "–"}
                      <tspan fontSize="13" fontWeight={400} fill={CHART.muted} dx="5">
                        of 100
                      </tspan>
                    </text>
                    <text x={0} y={top + 56} fontSize="13" fill={CHART.muted}>
                      theirs, {row.note}; not an input
                    </text>
                  </>
                ) : (
                  <>
                    <text x={0} y={top + 18} fontSize="13" fontWeight={700} fill={CHART.ink}>
                      {row.label}
                    </text>
                    <text x={0} y={top + 39} fontSize="19" fontWeight={700} fill={CHART.ink} style={{ fontVariantNumeric: "tabular-nums" }}>
                      {ff ? ff.value : fv !== null && fv !== undefined ? (row.key === "pulse" && fv > 0 ? "+" : "") + fmtSignedZero(fv, row.digits) : "–"}
                      <tspan fontSize="13" fontWeight={400} fill={CHART.muted} dx="5">
                        {row.key === "pulse" ? "" : row.unit}
                      </tspan>
                    </text>
                    <text x={0} y={top + 56} fontSize="13" fill={CHART.muted} style={{ fontVariantNumeric: "tabular-nums" }}>
                      {ff
                        ? `usually ${ff.range}`
                        : row.threshold !== undefined
                          ? row.key === "pulse" && focus && pulseUntrusted(focus)
                            ? "not computed: untrusted"
                            : fv === null && mode === "prospective"
                              ? "needs 5 earlier nights"
                              : row.note
                          : "baseline still forming"}
                    </text>
                  </>
                )
              ) : (
                <text x={4} y={top + 12} fontSize="12" fontWeight={700} fill={CHART.ink}>
                  {row.label}
                  <tspan fontWeight={400} fill={CHART.muted}>{` (${row.unit}${row.note ? `; ${row.note}` : ""})`}</tspan>
                </text>
              )}
              {bandPath ? (
                <>
                  <path d={bandPath} fill={CHART.band} opacity={0.9} />
                  <path d={`M${hiPts.join("L")}`} fill="none" stroke={CHART.bandEdge} strokeWidth={1.2} />
                  <path d={`M${loPts.join("L")}`} fill="none" stroke={CHART.bandEdge} strokeWidth={1.2} />
                </>
              ) : null}
              {ri === 0 && bandStartNote >= 0 ? (
                <text x={x(nights[bandStartNote].t) - 5} y={top + 13} fontSize="13" fill={CHART.accent} textAnchor="end">
                  baseline needs 5 nights ›
                </text>
              ) : null}
              {row.threshold !== undefined ? (
                <>
                  <line x1={gutterL} x2={gutterL + plotW} y1={y(row.threshold)} y2={y(row.threshold)} stroke={CHART.ink} strokeWidth={1.2} strokeDasharray="5 4" />
                  <text x={gutterL + 4} y={y(row.threshold) - 4} fontSize="13" fontWeight={700} fill={CHART.ink} stroke="#fff" strokeWidth={3} paintOrder="stroke">
                    screen threshold +{row.threshold}
                  </text>
                </>
              ) : null}
              {row.kind === "bars" ? (
                visIdx.map((i) => {
                  const v = vals[i];
                  if (v === null) return null;
                  const sel = focus !== null && nights[i].date === focus.date;
                  return (
                    <g key={i}>
                      <rect x={x(nights[i].t) - barW / 2} y={y(v)} width={barW} height={Math.max(0, y(0) - y(v))} fill={sel ? CHART.muted : "#aab5b1"} rx={2}>
                        <title>{`${fmtDateKey(nights[i].date)}: Sensor Bio recovery score ${v.toFixed(0)} of 100`}</title>
                      </rect>
                      {sel ? (
                        <text x={x(nights[i].t)} y={y(v) - 4} fontSize="13" fontWeight={700} textAnchor="middle" fill={CHART.ink} stroke="#fff" strokeWidth={3} paintOrder="stroke" style={{ fontVariantNumeric: "tabular-nums" }}>
                          {v.toFixed(0)}
                        </text>
                      ) : null}
                    </g>
                  );
                })
              ) : (
                <>
                  <path d={line} fill="none" stroke={CHART.ink} strokeWidth={2} strokeLinejoin="round" />
                  {row.key === "pulse"
                    ? visIdx
                        .filter((i) => pulseUntrusted(nights[i]))
                        .map((i) => {
                          // a gap in the line, with a small marker: no drift is computed on an untrusted night
                          const cx = x(nights[i].t);
                          // on the row's floor, below the plotted range, so it cannot be read as a value
                          const cy = top + row.h - 5;
                          return (
                            <g key={`u${i}`} data-testid="drift-untrusted-marker">
                              <title>{`${fmtDateKey(nights[i].date)}: raw signal untrusted, no pulse-shape drift computed`}</title>
                              <line x1={cx} x2={cx} y1={top + padT} y2={cy - 6} stroke={CHART.muted} strokeWidth={1} strokeDasharray="2 3" />
                              <path d={`M${cx - 4},${cy - 4}L${cx + 4},${cy + 4}M${cx + 4},${cy - 4}L${cx - 4},${cy + 4}`} stroke={CHART.ink} strokeWidth={1.8} strokeLinecap="round" />
                            </g>
                          );
                        })
                    : null}
                  {visIdx.map((i) => {
                    const v = vals[i];
                    if (v === null) return null;
                    const n = nights[i];
                    const lv = n.result.level;
                    const moved = row.positive ? row.positive(n) : n.result.signals?.find((s) => s.key === row.key)?.direction === "worse";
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
                </>
              )}
            </g>
          );
        })}
        <line x1={gutterL} x2={gutterL + plotW} y1={plotBottom + 0.5} y2={plotBottom + 0.5} stroke={CHART.hairline} />

        {nights.map((n, i) =>
          i % labelEvery === 0 ? (
            <g key={n.date}>
              <line x1={x(n.t)} x2={x(n.t)} y1={plotBottom} y2={plotBottom + 4} stroke={CHART.hairline} />
              <text x={x(n.t)} y={height - 6} fontSize="12.5" textAnchor="middle" fill={CHART.muted} style={{ fontVariantNumeric: "tabular-nums" }}>
                {fmtDateKey(n.date)}
              </text>
            </g>
          ) : null,
        )}

        {hovered && hovered.t <= t ? <line x1={x(hovered.t)} x2={x(hovered.t)} y1={LANE_H} y2={plotBottom} stroke={CHART.accent} strokeWidth={1} /> : null}

        {t < t1 ? (
          <g>
            <rect x={clockX} y={LANE_H} width={Math.max(0, gutterL + plotW - clockX)} height={plotBottom - LANE_H} fill="#f3f5f3" opacity={0.88} />
            <line x1={clockX} x2={clockX} y1={LANE_H - 4} y2={plotBottom} stroke={CHART.accent} strokeWidth={2} />
            <text
              x={clockX + (clockX > gutterL + plotW - 150 ? -6 : 6)}
              y={plotBottom - 8}
              fontSize="13"
              fontWeight={700}
              fill={CHART.accent}
              stroke="#fff"
              strokeWidth={3}
              paintOrder="stroke"
              textAnchor={clockX > gutterL + plotW - 150 ? "end" : "start"}
            >
              Demo clock · {fmtShortDate(t)}
            </text>
          </g>
        ) : null}
      </svg>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.8rem] text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-3 w-6 rounded-sm border" style={{ background: CHART.band, borderColor: CHART.bandEdge }} /> her usual range: about the middle two-thirds of her own nights (median ± one robust spread)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <svg width="14" height="14" aria-hidden>
            <circle cx="7" cy="7" r="4" fill="#fff" stroke={CHART.ink} strokeWidth="1.8" />
          </svg>
          moved, night not flagged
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
        {anyUntrusted ? (
          <span className="inline-flex items-center gap-1.5">
            <svg width="14" height="14" aria-hidden>
              <path d="M3,3L11,11M11,3L3,11" stroke={CHART.ink} strokeWidth="1.8" strokeLinecap="round" />
            </svg>
            raw signal untrusted (weak pulse): no pulse-shape drift for that night
          </span>
        ) : null}
        {focus && !narrow ? <span className="tnum ml-auto">Values shown: night of {fmtDay(focus.t)}</span> : null}
      </div>
      {missing.length ? <div className="mt-1 text-[0.8rem] text-muted">Not available for this band: {missing.join(", ")}.</div> : null}
    </div>
  );
}
