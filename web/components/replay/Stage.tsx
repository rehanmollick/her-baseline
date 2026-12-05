"use client";

import type { ReactNode, RefObject } from "react";
import { fmtTime, getTzOffsetMin } from "@/lib/format";
import { burstKind, WAVELENGTHS, type Burst } from "./types";

const INK = "#14211e";
const INK2 = "#2c3b37";
const MUTED = "#55635f";
const HAIR = "#d9dfdc";
const HAIR_STRONG = "#b9c3bf";
const ACCENT = "#0e5a54";

export interface Geom {
  width: number;
  padL: number;
  padR: number;
  plotW: number;
  narrow: boolean;
}

export function geomFor(width: number): Geom {
  const narrow = width < 640;
  const padL = narrow ? 36 : 92;
  const padR = narrow ? 8 : 18;
  return { width, padL, padR, plotW: Math.max(10, width - padL - padR), narrow };
}

/** Central-time hour boundaries between onset and wake. */
function hourTicks(onset: number, wake: number): number[] {
  const off = getTzOffsetMin() * 60000;
  const H = 3600000;
  const out: number[] = [];
  for (let t = Math.ceil((onset + off) / H) * H - off; t <= wake; t += H) out.push(t);
  return out;
}

const hourLabel = (t: number) => fmtTime(t).replace(":00", "");

function Swatch({ children, w = 18 }: { children: ReactNode; w?: number }) {
  return (
    <svg width={w} height={14} viewBox={`0 0 ${w} 14`} aria-hidden className="shrink-0">
      {children}
    </svg>
  );
}

function Key({ swatch, children }: { swatch: ReactNode; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 sm:whitespace-nowrap">
      {swatch}
      <span>{children}</span>
    </span>
  );
}

function LaneHead({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="relative z-10 flex flex-wrap items-baseline gap-x-4 gap-y-1 bg-surface pb-1 pt-4">
      <h3 className="text-[1rem] font-bold leading-tight">{title}</h3>
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[0.8rem] leading-tight text-muted">{children}</div>
    </div>
  );
}

function Grid({ ticks, x, h }: { ticks: number[]; x: (t: number) => number; h: number }) {
  return (
    <g>
      {ticks.map((t) => (
        <line key={t} x1={x(t)} x2={x(t)} y1={0} y2={h} stroke={HAIR} strokeWidth={1} />
      ))}
    </g>
  );
}

/** One wavelength's mark for one burst: filled = found beats and agreed, ring = dropped out,
 * struck ring = disagreed. */
function WlDot({ cx, cy, r, color, state }: { cx: number; cy: number; r: number; color: string; state: "ok" | "dropped" | "differs" }) {
  if (state === "ok") return <circle cx={cx} cy={cy} r={r} fill={color} />;
  return (
    <g>
      <circle cx={cx} cy={cy} r={r - 0.6} fill="#fff" stroke={color} strokeWidth={1.5} />
      {state === "differs" ? (
        <line x1={cx - r - 1.5} y1={cy + r + 1.5} x2={cx + r + 1.5} y2={cy - r - 1.5} stroke={color} strokeWidth={1.6} strokeLinecap="round" />
      ) : null}
    </g>
  );
}

function VerdictTile({ cx, cy, w, kind }: { cx: number; cy: number; w: number; kind: ReturnType<typeof burstKind> }) {
  const h = 14;
  const big = w >= 11;
  if (kind === "moving") return null;
  if (kind === "disagree") {
    const s = Math.min(4.5, w / 2);
    return (
      <g stroke={MUTED} strokeWidth={1.8} strokeLinecap="round">
        <line x1={cx - s} y1={cy - s} x2={cx + s} y2={cy + s} />
        <line x1={cx - s} y1={cy + s} x2={cx + s} y2={cy - s} />
      </g>
    );
  }
  if (kind === "trusted") {
    return (
      <g>
        <rect x={cx - w / 2} y={cy - h / 2} width={w} height={h} rx={3} fill={ACCENT} />
        {big ? (
          <path d={`M${cx - 3.4} ${cy + 0.2} l2.4 2.5 l4.4 -5.2`} fill="none" stroke="#fff" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" />
        ) : null}
      </g>
    );
  }
  return (
    <g>
      <rect x={cx - w / 2 + 0.75} y={cy - h / 2 + 0.75} width={w - 1.5} height={h - 1.5} rx={2.5} fill="#fff" stroke={ACCENT} strokeWidth={1.5} />
      {big ? <path d={`M${cx - 3} ${cy - 1.6} L${cx} ${cy + 2.4} L${cx + 3} ${cy - 1.6}`} fill="none" stroke={ACCENT} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" /> : null}
    </g>
  );
}

/** The three lanes. Bursts 0..seen-1 are drawn; React re-renders only when a burst arrives. The
 * playhead and the reveal of the Sensor Bio line are moved outside React (see Player). */
export function Stage({
  bursts,
  seen,
  onset,
  wake,
  geom,
  floorPct,
  medianPct,
  floorShare,
  clipRef,
}: {
  bursts: Burst[];
  seen: number;
  onset: number;
  wake: number;
  geom: Geom;
  floorPct: number;
  medianPct: number;
  floorShare: number;
  clipRef: RefObject<SVGRectElement | null>;
}) {
  const { width, padL, plotW, narrow } = geom;
  const span = Math.max(1, wake - onset);
  const x = (t: number) => padL + ((t - onset) / span) * plotW;
  const ticks = hourTicks(onset, wake);
  const labelEvery = plotW / Math.max(1, ticks.length) < 46 ? 2 : 1;
  const pitch = plotW / Math.max(1, bursts.length);
  const r = Math.max(2.2, Math.min(5.5, pitch * 0.26));
  const tileW = Math.max(5, Math.min(14, r * 2 + 3));
  const shown = bursts.slice(0, seen);
  const fs = narrow ? 11 : 12.5;

  // ---- lane A: three wavelengths ----
  const rowY = [15, 37, 59];
  const verdictY = 88;
  const hA = 104;

  // ---- lane B: heart rate ----
  const hB = narrow ? 124 : 140;
  const apiVals = bursts.map((b) => b.api_hr).filter((v): v is number => v !== null).sort((a, b) => a - b);
  const ownVals = bursts.filter((b) => b.trusted && b.hr !== null).map((b) => b.hr as number);
  const q = (f: number) => (apiVals.length ? apiVals[Math.min(apiVals.length - 1, Math.floor(f * apiVals.length))] : 50);
  // The axis follows the sleeping range (5th to 92nd percentile of the API rate and our trusted
  // bursts); the few waking spikes run off the top instead of flattening the night.
  const hrLo = Math.floor((Math.min(q(0.05), ...ownVals, 45) - 3) / 5) * 5;
  const hrHi = Math.ceil((Math.max(q(0.92), ...ownVals, 60) + 4) / 5) * 5;
  const topB = 14;
  const botB = hB - 8;
  const yHr = (v: number) => botB - ((v - hrLo) / (hrHi - hrLo)) * (botB - topB);
  const hrStep = hrHi - hrLo > 50 ? 20 : hrHi - hrLo > 25 ? 10 : 5;
  const hrTicks: number[] = [];
  for (let v = Math.ceil(hrLo / hrStep) * hrStep; v <= hrHi; v += hrStep) hrTicks.push(v);
  let apiPath = "";
  let pen = false;
  for (const b of bursts) {
    if (b.api_hr === null) {
      pen = false;
      continue;
    }
    apiPath += `${pen ? "L" : "M"}${x(b.t).toFixed(1)} ${yHr(b.api_hr).toFixed(1)}`;
    pen = true;
  }

  // ---- lane C: pulse size, log scale ----
  const hC = narrow ? 124 : 140;
  const pulses = bursts.map((b) => b.pulse_pct).filter((v): v is number => v !== null && v > 0);
  const pLo = Math.max(0.01, Math.min(0.04, ...pulses) * 0.8);
  const pHi = Math.max(2, ...pulses) * 1.25;
  const topC = 8;
  const botC = hC - 8;
  const yP = (v: number) => botC - ((Math.log10(Math.max(pLo, v)) - Math.log10(pLo)) / (Math.log10(pHi) - Math.log10(pLo))) * (botC - topC);
  const yFloor = yP(floorPct);
  const yMedian = yP(medianPct);
  const pTicks = [0.05, 1, 5].filter((v) => v > pLo && v < pHi && Math.abs(yP(v) - yFloor) > 13 && Math.abs(yP(v) - yMedian) > 13);
  const floorPctTxt = floorPct.toFixed(2);
  const medianPctTxt = medianPct.toFixed(2);

  return (
    <div>
      {/* hour axis */}
      <svg width={width} height={22} className="block" aria-hidden>
        {!narrow ? (
          <text x={0} y={15} fontSize={fs} fill={MUTED} fontWeight={700}>
            Central time
          </text>
        ) : null}
        {ticks.map((t, i) =>
          i % labelEvery === 0 && x(t) < width - 16 ? (
            <text key={t} x={x(t)} y={15} fontSize={fs + 0.5} fill={INK2} fontWeight={700} textAnchor="middle" className="tnum">
              {hourLabel(t)}
            </text>
          ) : null,
        )}
      </svg>

      {/* ---------------- lane A ---------------- */}
      <LaneHead title="Each burst, checked by three wavelengths">
        <Key swatch={<Swatch w={14}><circle cx={7} cy={7} r={5} fill={INK2} /></Swatch>}>found beats and agreed</Key>
        <Key swatch={<Swatch w={14}><circle cx={7} cy={7} r={4.4} fill="#fff" stroke={INK2} strokeWidth={1.5} /></Swatch>}>dropped out</Key>
        <Key
          swatch={
            <Swatch w={16}>
              <circle cx={8} cy={7} r={4.4} fill="#fff" stroke={INK2} strokeWidth={1.5} />
              <line x1={2} y1={13} x2={14} y2={1} stroke={INK2} strokeWidth={1.6} strokeLinecap="round" />
            </Swatch>
          }
        >
          disagreed by more than 2 bpm
        </Key>
        <Key
          swatch={
            <Swatch w={16}>
              <defs>
                <pattern id="rp-hatch-key" width={5} height={5} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <line x1={0} y1={0} x2={0} y2={5} stroke={HAIR_STRONG} strokeWidth={2} />
                </pattern>
              </defs>
              <rect x={1} y={0} width={14} height={14} rx={2} fill="url(#rp-hatch-key)" stroke={HAIR_STRONG} strokeWidth={1} />
            </Swatch>
          }
        >
          wrist moving, not counted
        </Key>
      </LaneHead>
      <svg width={width} height={hA} className="block" role="img" aria-label="Timeline of bursts: green, red and infrared marks and the verdict for each burst">
        <defs>
          <pattern id="rp-hatch" width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1={0} y1={0} x2={0} y2={6} stroke={HAIR_STRONG} strokeWidth={2.2} />
          </pattern>
        </defs>
        <rect x={padL} y={0} width={plotW} height={hA} fill="#f8faf9" rx={6} />
        <Grid ticks={ticks} x={x} h={hA} />
        <line x1={padL} x2={padL + plotW} y1={74} y2={74} stroke={HAIR} strokeWidth={1} />
        {WAVELENGTHS.map((w, i) => (
          <g key={w.key}>
            <circle cx={narrow ? 6 : 7} cy={rowY[i]} r={narrow ? 4 : 5} fill={w.color} />
            <text x={narrow ? 14 : 18} y={rowY[i] + 4.5} fontSize={fs + 0.5} fontWeight={700} fill={INK}>
              {narrow ? w.short : w.label}
            </text>
          </g>
        ))}
        <text x={narrow ? 0 : 0} y={verdictY + 4.5} fontSize={fs + 0.5} fontWeight={700} fill={INK}>
          {narrow ? "OK?" : "Trusted?"}
        </text>
        {shown.map((b) => {
          const cx = x(b.t);
          const kind = burstKind(b);
          const odd = b.odd ?? [];
          return (
            <g key={b.t} className="rp-pop">
              {!b.still ? <rect x={cx - r - 3} y={3} width={2 * r + 6} height={hA - 6} rx={3} fill="url(#rp-hatch)" stroke={HAIR_STRONG} strokeWidth={0.75} /> : null}
              {WAVELENGTHS.map((w, i) => (
                <WlDot
                  key={w.key}
                  cx={cx}
                  cy={rowY[i]}
                  r={r}
                  color={w.color}
                  state={b.status === "agree" || !odd.includes(w.key) ? "ok" : b.status === "no_beats" ? "dropped" : "differs"}
                />
              ))}
              <VerdictTile cx={cx} cy={verdictY} w={tileW} kind={kind} />
            </g>
          );
        })}
      </svg>
      <div className="relative z-10 flex flex-wrap items-center gap-x-3.5 gap-y-1 bg-surface pt-1.5 text-[0.8rem] leading-tight text-muted" style={{ paddingLeft: narrow ? 0 : padL }}>
        <Key
          swatch={
            <Swatch w={14}>
              <rect x={0} y={0} width={14} height={14} rx={3} fill={ACCENT} />
              <path d="M3.6 7.2 l2.4 2.5 l4.4 -5.2" fill="none" stroke="#fff" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" />
            </Swatch>
          }
        >
          <strong className="text-ink">trusted</strong>: all three agree and the pulse is big enough
        </Key>
        <Key
          swatch={
            <Swatch w={14}>
              <rect x={0.75} y={0.75} width={12.5} height={12.5} rx={2.5} fill="#fff" stroke={ACCENT} strokeWidth={1.5} />
              <path d="M4 5.4 L7 9.4 L10 5.4" fill="none" stroke={ACCENT} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
            </Swatch>
          }
        >
          <strong className="text-ink">untrusted</strong>: they agree, but the pulse is under the floor
        </Key>
        <Key
          swatch={
            <Swatch w={14}>
              <g stroke={MUTED} strokeWidth={1.8} strokeLinecap="round">
                <line x1={2.5} y1={2.5} x2={11.5} y2={11.5} />
                <line x1={2.5} y1={11.5} x2={11.5} y2={2.5} />
              </g>
            </Swatch>
          }
        >
          <strong className="text-ink">untrusted</strong>: the wavelengths do not agree
        </Key>
      </div>

      {/* ---------------- lane B ---------------- */}
      <LaneHead title="Heart rate: our own beat detection against Sensor Bio">
        <Key swatch={<Swatch w={14}><circle cx={7} cy={7} r={5} fill={ACCENT} /></Swatch>}>ours, from infrared, trusted burst</Key>
        <Key swatch={<Swatch w={14}><circle cx={7} cy={7} r={4.2} fill="#fff" stroke={MUTED} strokeWidth={1.5} /></Swatch>}>ours, burst not trusted</Key>
        <Key swatch={<Swatch w={22}><line x1={1} y1={7} x2={21} y2={7} stroke={INK2} strokeWidth={2.2} strokeLinecap="round" /></Swatch>}>
          Sensor Bio <span className="tnum">/v1/biometrics</span>
        </Key>
      </LaneHead>
      <svg width={width} height={hB} className="block" role="img" aria-label="Heart rate per burst from our own beat detection against the Sensor Bio API heart rate">
        <defs>
          <clipPath id="rp-reveal">
            <rect ref={clipRef} x={0} y={0} width={0} height={hB} />
          </clipPath>
          <clipPath id="rp-plot-b">
            <rect x={padL} y={2} width={plotW} height={hB - 2} />
          </clipPath>
        </defs>
        <Grid ticks={ticks} x={x} h={hB} />
        {hrTicks.map((v) => (
          <g key={v}>
            <line x1={padL} x2={padL + plotW} y1={yHr(v)} y2={yHr(v)} stroke={HAIR} strokeWidth={1} />
            <text x={padL - 8} y={yHr(v) + 4} fontSize={fs} fill={MUTED} textAnchor="end" className="tnum">
              {v}
              {!narrow && v === hrTicks[hrTicks.length - 1] ? " bpm" : ""}
            </text>
          </g>
        ))}
        <g clipPath="url(#rp-plot-b)">
          <path d={apiPath} fill="none" stroke={INK2} strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round" clipPath="url(#rp-reveal)" />
        </g>
        {shown.map((b) => {
          if (b.hr === null) return null;
          const cx = x(b.t);
          const off = b.hr > hrHi + 1;
          const cy = off ? 1 : yHr(Math.max(hrLo, b.hr));
          if (off) {
            return (
              <path key={b.t} className="rp-pop" d={`M${cx - 4.5} ${cy + 7} L${cx} ${cy} L${cx + 4.5} ${cy + 7} Z`} fill="#fff" stroke={MUTED} strokeWidth={1.4} strokeLinejoin="round">
                <title>{`${b.hr.toFixed(0)} bpm, off the scale, not trusted`}</title>
              </path>
            );
          }
          return b.trusted ? (
            <circle key={b.t} className="rp-pop" cx={cx} cy={cy} r={Math.max(3, r - 0.5)} fill={ACCENT} stroke="#fff" strokeWidth={1.2} />
          ) : (
            <circle key={b.t} className="rp-pop" cx={cx} cy={cy} r={Math.max(2.4, r - 1.2)} fill="#fff" stroke={MUTED} strokeWidth={1.5} />
          );
        })}
      </svg>

      {/* ---------------- lane C ---------------- */}
      <LaneHead title="Pulse size: is the band reading a real pulse?">
        <Key swatch={<Swatch w={22}><line x1={1} y1={7} x2={21} y2={7} stroke={INK} strokeWidth={2} /></Swatch>}>
          floor: {Math.round(floorShare * 100)}% of her own median, <span className="tnum">{floorPctTxt}%</span>
        </Key>
        <Key swatch={<Swatch w={22}><line x1={1} y1={7} x2={21} y2={7} stroke={MUTED} strokeWidth={1.6} strokeDasharray="4 3" /></Swatch>}>
          her own median, <span className="tnum">{medianPctTxt}%</span>
        </Key>
        <Key swatch={<Swatch w={14}><circle cx={7} cy={7} r={4.2} fill="#fff" stroke={MUTED} strokeWidth={1.5} /></Swatch>}>under the floor</Key>
        <span>infrared, % of raw counts, log scale</span>
      </LaneHead>
      <svg width={width} height={hC} className="block" role="img" aria-label="Infrared pulse size per burst against the wearer's own floor">
        <Grid ticks={ticks} x={x} h={hC} />
        <rect x={padL} y={yFloor} width={plotW} height={Math.max(0, hC - yFloor)} fill="#f3f5f3" />
        {pTicks.map((v) => (
          <g key={v}>
            <line x1={padL} x2={padL + plotW} y1={yP(v)} y2={yP(v)} stroke={HAIR} strokeWidth={1} />
            <text x={padL - 8} y={yP(v) + 4} fontSize={fs} fill={MUTED} textAnchor="end" className="tnum">
              {v}
              {narrow ? "" : "%"}
            </text>
          </g>
        ))}
        <line x1={padL} x2={padL + plotW} y1={yMedian} y2={yMedian} stroke={MUTED} strokeWidth={1.5} strokeDasharray="5 4" />
        <text x={padL - 8} y={yMedian + 4} fontSize={fs} fill={INK2} textAnchor="end" className="tnum">
          {narrow ? medianPctTxt : `median ${medianPctTxt}%`}
        </text>
        <line x1={padL} x2={padL + plotW} y1={yFloor} y2={yFloor} stroke={INK} strokeWidth={2} />
        <text x={padL - 8} y={yFloor + 4} fontSize={fs} fill={INK} fontWeight={700} textAnchor="end" className="tnum">
          {narrow ? floorPctTxt : `floor ${floorPctTxt}%`}
        </text>
        {shown.map((b) => {
          if (b.pulse_pct === null) return null;
          const cx = x(b.t);
          const cy = yP(Math.min(pHi, b.pulse_pct));
          const above = b.pulse_pct >= floorPct;
          const sw = Math.max(1.6, Math.min(3, r * 0.55));
          return (
            <g key={b.t} className="rp-pop">
              <line x1={cx} x2={cx} y1={yFloor} y2={cy} stroke={above ? INK2 : MUTED} strokeWidth={sw} strokeDasharray={above ? undefined : "2 2.5"} />
              {above ? (
                <circle cx={cx} cy={cy} r={Math.max(2.4, r - 1.2)} fill={INK2} />
              ) : (
                <circle cx={cx} cy={cy} r={Math.max(2.4, r - 1.2)} fill="#fff" stroke={MUTED} strokeWidth={1.5} />
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
