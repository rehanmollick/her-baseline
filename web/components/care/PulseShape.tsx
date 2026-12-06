"use client";

// The pulse-shape evidence, drawn: her usual heartbeat against last night's, from Sensor Bio raw
// PPG. One beat, foot to foot, time scaled to the beat so heart rate drops out; what is left is
// the shape, which stiffer, narrower blood vessels change.
//
// Real band (R-01): both curves are its own nightly average beats from the raw export.
// Simulated mother: her usual is the real wrist beat shape from our wearer's band, and last night
// is that shape moved toward the average high blood pressure beat (PPG-BP dataset) by her
// simulated drift. Labelled as such.

import { useMemo } from "react";
import { useIndex, useSnippets } from "@/lib/hooks";
import type { Patient } from "@/lib/types";

const W = 420;
const H = 170;

function path(pts: number[], close?: number[]): string {
  const x = (i: number) => 12 + (i / (pts.length - 1)) * (W - 24);
  const y = (v: number) => 14 + (1 - v) * (H - 34);
  let d = pts.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  if (close) d += " " + [...close].reverse().map((v, i) => `L${x(close.length - 1 - i).toFixed(1)},${y(v).toFixed(1)}`).join(" ") + " Z";
  return d;
}

function mean(list: number[][]): number[] {
  return list[0].map((_, i) => list.reduce((a, l) => a + l[i], 0) / list.length);
}

export function PulseShape({ patient, t, compact = false }: { patient: Pick<Patient, "nights" | "source">; t: number; compact?: boolean }) {
  const { data } = useSnippets();
  const { data: index } = useIndex();
  const thr = index?.pulse_threshold ?? 2;
  const shapes = useMemo(() => {
    const tpl = data?.templates;
    const band = tpl?.band_nights ?? {};
    const dates = Object.keys(band).sort();
    if (!dates.length || !tpl?.ppg_bp_normal || !tpl.ppg_bp_hypertension) return null;
    const nights = patient.nights.filter((n) => n.t <= t);
    const last = nights[nights.length - 1] ?? null;
    if (patient.source === "real") {
      if (!last || !band[last.date]) return null;
      const others = dates.filter((d) => d !== last.date).map((d) => band[d].points);
      return { usual: mean(others), last: band[last.date].points, drift: last.pulse_drift ?? null, real: true, date: last.date };
    }
    const usual = mean(dates.map((d) => band[d].points));
    const drift = last?.pulse_drift ?? 0;
    const a = Math.max(0, Math.min(1, drift / (2 * thr)));
    const n = tpl.ppg_bp_normal.points;
    const h = tpl.ppg_bp_hypertension.points;
    return { usual, last: usual.map((v, i) => v + a * (h[i] - n[i]) * 2.2), drift, real: false, date: last?.date ?? null };
  }, [data, patient, t, thr]);

  if (!shapes) return null;
  const moved = (shapes.drift ?? 0) >= thr;
  const col = moved ? "#ff7a7a" : "#7cc8ff";
  return (
    <section className={`card-night ${compact ? "px-5 pb-4 pt-4" : "px-6 pb-5 pt-5"}`} data-testid="pulse-shape" data-moved={moved ? "1" : "0"}>
      <div className="flex items-baseline justify-between gap-3">
        <div className="text-[0.95rem] font-medium text-white/90">Her heartbeat shape</div>
        <div className="text-[0.72rem] text-white/45">from Sensor Bio raw PPG, 50 Hz</div>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className={`mt-2 w-full ${compact ? "h-[130px]" : "h-[170px]"}`} preserveAspectRatio="none" aria-label="Her usual heartbeat against last night's">
        <path d={path(shapes.last, shapes.usual)} fill={col} fillOpacity={moved ? 0.28 : 0.12} style={{ transition: "all 700ms" }} />
        <path d={path(shapes.usual)} fill="none" stroke="#8fe0b8" strokeWidth="2.2" strokeDasharray="5 4" vectorEffect="non-scaling-stroke" />
        <path d={path(shapes.last)} fill="none" stroke={col} strokeWidth="2.6" vectorEffect="non-scaling-stroke" style={{ filter: `drop-shadow(0 0 6px ${col})`, transition: "all 700ms" }} />
      </svg>
      <div className="mt-1 flex flex-wrap items-center gap-x-5 gap-y-1 text-[0.8rem]">
        <span className="inline-flex items-center gap-2 text-white/70">
          <span className="h-0 w-5 border-t-2 border-dashed border-[#8fe0b8]" /> Her usual beat
        </span>
        <span className="inline-flex items-center gap-2 text-white/85">
          <span className="h-[3px] w-5 rounded-full" style={{ background: col }} /> Last night
        </span>
        <span className="ml-auto font-semibold" style={{ color: moved ? "#ff9a9a" : "#8fe0b8" }} data-testid="pulse-words">
          {moved ? "Shape changed" : "Same shape"}
        </span>
      </div>
      {!shapes.real ? <div className="mt-1.5 text-[0.7rem] text-white/35">Real wrist beat shape from our wearer; the change toward a high blood pressure beat is simulated.</div> : null}
    </section>
  );
}
