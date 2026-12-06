"use client";

// The patient page's hero: every signal drawn as distance from her own usual, on one canvas.
// The soft band is her baseline. Nights the engine flagged glow. As the demo clock moves the
// lines draw forward and new nights arrive.

import { useMemo, useState } from "react";
import { useWidth } from "@/components/charts/util";
import { DAY_MS } from "@/lib/config";
import { fmtShortDate, startOfLocalDay } from "@/lib/format";
import type { Night, Patient } from "@/lib/types";

export const SERIES = [
  { key: "hr", label: "Heart rate", color: "#e5979d" },
  { key: "hrv", label: "HRV", color: "#b7b1ff" },
  { key: "resp", label: "Breathing", color: "#6fd8c4" },
  { key: "temp", label: "Skin temp", color: "#e2b76a" },
  { key: "pulse", label: "Pulse shape", color: "#a9c1e8" },
] as const;
export type SeriesKey = (typeof SERIES)[number]["key"];

/** Distance from her usual, signed so that "worse" is up. Pulse shape uses its drift score. */
export function devOf(n: Night, key: SeriesKey): number | null {
  if (key === "pulse") return n.pulse_drift ?? null;
  const s = n.result?.signals?.find((x) => x.key === key);
  return s ? s.z : null;
}

export function movedKeys(n: Night | null): SeriesKey[] {
  if (!n) return [];
  const m = new Set<SeriesKey>(n.result.moved as SeriesKey[]);
  if (n.pulse_screen_positive) m.add("pulse");
  return [...m];
}

const LO = -2.5;
const HI = 6.5;

function smooth(pts: [number, number][]): string {
  if (!pts.length) return "";
  if (pts.length === 1) return `M${pts[0][0]},${pts[0][1]}`;
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d;
}

export function HeroChart({ patient, t, start: start0, end, height = 340 }: { patient: Pick<Patient, "nights" | "source">; t: number; start: number; end: number; height?: number }) {
  const [ref, width] = useWidth<HTMLDivElement>(1000);
  // narrow screens: fewer nights, so each one still reads
  const start = width < 600 ? Math.max(start0, end - 8 * DAY_MS) : start0;
  const narrow = width < 600;
  const [hover, setHover] = useState<number | null>(null);
  const padL = 18;
  const padR = 18;
  const padT = 26;
  const padB = 34;
  const W = Math.max(320, width);
  const x = (v: number) => padL + ((v - start) / (end - start)) * (W - padL - padR);
  const y = (v: number) => padT + ((HI - Math.max(LO, Math.min(HI, v))) / (HI - LO)) * (height - padT - padB);

  const shown = useMemo(() => patient.nights.filter((n) => n.t <= t && n.t >= start - DAY_MS), [patient.nights, t, start]);
  const latest = shown.length ? shown[shown.length - 1] : null;
  const moved = new Set(movedKeys(latest && (latest.result.level >= 1 || latest.result.grade === "single") ? latest : null));
  const available = SERIES.filter((s) => patient.nights.some((n) => devOf(n, s.key) !== null));
  const flagged = shown.filter((n) => n.result.level >= 1);
  const nowX = x(Math.min(end, Math.max(start, t)));
  const days = useMemo(() => {
    const out: number[] = [];
    const first = startOfLocalDay(start) + DAY_MS;
    for (let d = first; d <= end; d += DAY_MS) out.push(d);
    return out;
  }, [start, end]);
  const hoverN = hover !== null ? shown[hover] : null;

  return (
    <div ref={ref} className="relative w-full select-none" data-testid="hero-chart">
      <svg width={W} height={height} className="block overflow-visible">
        <defs>
          <linearGradient id="hb-band" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.09" />
            <stop offset="50%" stopColor="#ffffff" stopOpacity="0.05" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0.09" />
          </linearGradient>
          <radialGradient id="hb-glow" cx="50%" cy="40%" r="60%">
            <stop offset="0%" stopColor="#e0a56a" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#e0a56a" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="hb-glow-soft" cx="50%" cy="40%" r="60%">
            <stop offset="0%" stopColor="#e2b76a" stopOpacity="0.3" />
            <stop offset="100%" stopColor="#e2b76a" stopOpacity="0" />
          </radialGradient>
          <filter id="hb-line-glow" x="-20%" y="-50%" width="140%" height="200%">
            <feGaussianBlur stdDeviation="3.2" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <clipPath id="hb-now">
            <rect x={0} y={0} height={height} width={Math.max(0, nowX + 2)} style={{ transition: "width 650ms var(--ease)" }} />
          </clipPath>
        </defs>

        {/* her usual: a clear green band, labelled where the lines have not reached yet */}
        <rect x={padL} y={y(1)} width={W - padL - padR} height={y(-1) - y(1)} rx={10} fill="#6e9b84" fillOpacity="0.16" data-testid="usual-band" />
        <line x1={padL} x2={W - padR} y1={y(1)} y2={y(1)} stroke="#9cc4ae" strokeOpacity="0.35" strokeDasharray="3 4" />
        <line x1={padL} x2={W - padR} y1={y(-1)} y2={y(-1)} stroke="#9cc4ae" strokeOpacity="0.35" strokeDasharray="3 4" />
        <text x={narrow ? padL + 8 : W - padR - 10} y={narrow ? y(-1) + 14 : (y(1) + y(-1)) / 2 + 4} textAnchor={narrow ? "start" : "end"} fill="#a8cdb9" fillOpacity="0.95" fontSize="12" fontWeight="600" letterSpacing="0.04em" stroke="#141519" strokeWidth="5" strokeOpacity="0.9" paintOrder="stroke">
          Her usual range
        </text>
        <text x={padL + 2} y={padT - 10} fill="#fff" fillOpacity="0.5" fontSize="11.5" fontWeight="500">
          ↑ further from her usual
        </text>

        {/* flagged nights glow */}
        {flagged.map((n) => {
          const strong = n.result.level >= 2;
          const cx = x(n.t - 6 * 3600 * 1000);
          const w = Math.max(36, ((W - padL - padR) / ((end - start) / DAY_MS)) * 1.3);
          return (
            <rect
              key={n.date}
              x={cx - w / 2}
              y={padT - 10}
              width={w}
              height={height - padT - padB + 10}
              fill={strong ? "url(#hb-glow)" : "url(#hb-glow-soft)"}
              style={{ animation: "hb-fade 700ms var(--ease) both" }}
              data-flagged={n.date}
            />
          );
        })}

        {/* day ticks */}
        {days.map((d, i) => (
          <g key={d}>
            <line x1={x(d)} x2={x(d)} y1={height - padB + 4} y2={height - padB + 8} stroke="#fff" strokeOpacity="0.2" />
            {i % Math.max(1, Math.ceil((days.length * 58) / Math.max(1, W - padL - padR))) === 0 ? (
              <text x={x(d)} y={height - 10} textAnchor="middle" fill="#fff" fillOpacity={d <= t ? 0.45 : 0.18} fontSize="11">
                {fmtShortDate(d)}
              </text>
            ) : null}
          </g>
        ))}

        {/* future: not yet */}
        <rect x={nowX} y={padT - 10} width={Math.max(0, W - padR - nowX)} height={height - padT - padB + 10} fill="#2e1b3c" fillOpacity="0.16" style={{ transition: "x 650ms var(--ease), width 650ms var(--ease)" }} />

        <g clipPath="url(#hb-now)">
          {available.map((s) => {
            const pts: [number, number][] = [];
            for (const n of shown) {
              const v = devOf(n, s.key);
              if (v !== null) pts.push([x(n.t - 6 * 3600 * 1000), y(v)]);
            }
            const lead = moved.has(s.key);
            const dim = moved.size > 0 && !lead;
            return (
              <g key={s.key} style={{ transition: "opacity 600ms var(--ease)" }} opacity={dim ? 0.28 : 1}>
                <path d={smooth(pts)} fill="none" stroke={s.color} strokeWidth={lead ? 3 : 1.8} strokeLinecap="round" filter={lead ? "url(#hb-line-glow)" : undefined} />
                {pts.length ? <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r={lead ? 5 : 3.2} fill={s.color} stroke="#2e1b3c" strokeWidth="2" /> : null}
              </g>
            );
          })}
        </g>

        {/* now */}
        <g style={{ transform: `translateX(${nowX}px)`, transition: "transform 650ms var(--ease)" }}>
          <line x1={0} x2={0} y1={padT - 14} y2={height - padB} stroke="#fff" strokeOpacity="0.5" strokeWidth="1" />
          <circle cx={0} cy={padT - 14} r={3} fill="#fff" />
        </g>

        {/* hover targets */}
        {shown.map((n, i) => {
          const cx = x(n.t - 6 * 3600 * 1000);
          const w = (W - padL - padR) / ((end - start) / DAY_MS);
          return <rect key={n.date} x={cx - w / 2} y={0} width={w} height={height - padB} fill="transparent" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} />;
        })}
        {hoverN ? <line x1={x(hoverN.t - 6 * 3600 * 1000)} x2={x(hoverN.t - 6 * 3600 * 1000)} y1={padT} y2={height - padB} stroke="#fff" strokeOpacity="0.35" strokeDasharray="3 3" pointerEvents="none" /> : null}
      </svg>

      {latest ? <Callout n={latest} x={x(latest.t - 6 * 3600 * 1000)} y={Math.min(...SERIES.map((sr) => devOf(latest, sr.key)).filter((v): v is number => v !== null).map(y))} W={W} /> : null}

      {hoverN ? (
        <div
          className="pointer-events-none absolute top-2 z-10 rounded-xl bg-white/95 px-3 py-2 text-[12px] text-ink shadow-xl"
          style={{ left: Math.min(W - 170, Math.max(0, x(hoverN.t - 6 * 3600 * 1000) + 10)) }}
        >
          <div className="font-semibold">{fmtShortDate(hoverN.t - 6 * 3600 * 1000)} night</div>
          {available.map((s) => {
            const v = devOf(hoverN, s.key);
            return v === null ? null : (
              <div key={s.key} className="tnum flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: s.color }} />
                <span className="text-muted">{s.label}</span>
                <span className="ml-auto font-medium">{v > 0 ? "+" : ""}{v.toFixed(1)}</span>
              </div>
            );
          })}
        </div>
      ) : null}

      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 px-1">
        {available.map((s) => (
          <span key={s.key} className="flex items-center gap-1.5 text-[12px] transition-opacity duration-500" style={{ opacity: moved.size && !moved.has(s.key) ? 0.4 : 0.85 }}>
            <span className="h-[3px] w-3.5 rounded-full" style={{ background: s.color }} />
            <span className="text-white/80">{s.label}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

/** What the engine made of the latest night, pinned above it. */
function Callout({ n, x, y, W }: { n: Night; x: number; y: number; W: number }) {
  const r = n.result;
  const keys = movedKeys(n);
  const label = (k: string) => SERIES.find((x) => x.key === k)?.label ?? k;
  const what = keys.length === 1 ? `${label(keys[0])} moved` : keys.length ? `${keys.length} signals moved` : "Signals moved";
  let text: string;
  let tone: string;
  if (r.downgraded_from) {
    text = "Short night · held back";
    tone = "#cfc6d6";
  } else if (r.level >= 2) {
    text = `${what} · check-in`;
    tone = "#e0a56a";
  } else if (r.level === 1) {
    text = `${what} · watch`;
    tone = "#e2b76a";
  } else if (r.grade === "single") {
    text = "1 signal alone · stayed quiet";
    tone = "#a8cdb9";
  } else if (r.grade === "unscored") {
    text = "Learning her usual";
    tone = "#cfc6d6";
  } else {
    text = "On her usual · quiet";
    tone = "#a8cdb9";
  }
  const left = Math.min(W - 210, Math.max(0, x - 100));
  return (
    <div key={n.date} className="pointer-events-none absolute z-[5] hb-rise" style={{ left, top: Math.max(0, y - 52) }} data-testid="night-callout" data-grade={r.grade} data-level={r.level}>
      <span className="inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-[#5d2d4c]/55 px-3 py-1.5 text-[12px] font-medium text-white ring-1 ring-white/10 backdrop-blur">
        <span className="h-1.5 w-1.5 rounded-full" style={{ background: tone }} />
        {text}
      </span>
    </div>
  );
}
