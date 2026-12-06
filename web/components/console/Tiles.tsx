"use client";

// Four signals for the latest night, each led by what it means against her own usual.

import { devOf, movedKeys, SERIES, type SeriesKey } from "@/components/care/HeroChart";
import { SIGNAL_META } from "@/lib/format";
import type { Night } from "@/lib/types";

export function plainDev(key: string, z: number, up: boolean, threshold = 2): string {
  if (key === "pulse") return z >= threshold * 1.5 ? "Well outside her usual" : z >= threshold ? "Outside her usual" : "Her usual shape";
  const a = Math.abs(z);
  if (a < 1) return "Her usual";
  const dir = up ? "above" : "below";
  return a >= 2 ? `Well ${dir} her usual` : `${dir[0].toUpperCase()}${dir.slice(1)} her usual`;
}

function valueOf(n: Night, key: SeriesKey): number | null {
  if (key === "pulse") return n.pulse_drift ?? null;
  const v = n[key as keyof Night];
  return typeof v === "number" ? v : null;
}

function Spark({ values, band, color }: { values: (number | null)[]; band: [number, number] | null; color: string }) {
  const W = 220;
  const H = 34;
  const nums = values.filter((v): v is number => v !== null);
  if (nums.length < 2) return <div className="h-[34px]" />;
  const all = [...nums, ...(band ?? [])];
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const x = (i: number) => 3 + (i / (values.length - 1)) * (W - 6);
  const y = (v: number) => 4 + (1 - (v - lo) / (hi - lo || 1)) * (H - 8);
  const pts = values.map((v, i) => (v === null ? null : `${x(i).toFixed(1)},${y(v).toFixed(1)}`)).filter(Boolean);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 h-[34px] w-full" preserveAspectRatio="none" aria-hidden>
      {band ? <rect x={0} y={y(band[1])} width={W} height={Math.max(2, y(band[0]) - y(band[1]))} rx={3} fill="#6e9b84" fillOpacity="0.1" /> : null}
      <polyline points={pts.join(" ")} fill="none" stroke={color} strokeWidth="1.8" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function Tiles({ nights, threshold }: { nights: Night[]; threshold?: number }) {
  const night = nights[nights.length - 1];
  if (!night?.result) return null;
  const moved = movedKeys(night.result.level >= 1 ? night : null);
  const available = SERIES.filter((s) => valueOf(night, s.key) !== null);
  const four = [...available].sort((a, b) => Number(moved.includes(b.key)) - Number(moved.includes(a.key))).slice(0, 4);
  const recent = nights.slice(-7);
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-testid="tiles">
      {four.map((s, i) => {
        const v = valueOf(night, s.key)!;
        const z = devOf(night, s.key) ?? 0;
        const sig = night.result.signals.find((x) => x.key === s.key);
        const meta = s.key === "pulse" ? { label: "Pulse shape", unit: "", digits: 1 } : SIGNAL_META[s.key];
        const worse = s.key === "pulse" ? Boolean(night.pulse_screen_positive) : sig?.direction === "worse";
        const up = s.key === "pulse" ? z > 0 : (sig?.delta ?? 0) > 0;
        return (
          // a signal that left her usual lights up, one after another, so the eye follows the build-up
          <div key={`${s.key}-${night.date}`} className={`rounded-[16px] px-4 pb-3 pt-3.5 ${worse ? "hb-rise bg-[#fbf3e4] ring-2 ring-[#c9963f]" : "bg-white ring-1 ring-[#5d2d4c]/[0.06]"}`} style={worse ? { animationDelay: `${i * 300}ms` } : undefined} data-moved={worse ? "1" : "0"}>
            <div className="text-[0.8rem] font-medium text-muted">{s.key === "pulse" ? "Pulse shape" : meta.label.replace("Sleeping heart rate", "Sleeping HR").replace("Heart rate variability", "HRV")}</div>
            <div className="mt-1 text-[1.15rem] font-semibold leading-tight" style={{ color: worse ? "#a53b43" : "#2d1d2c" }} data-testid={`tile-words-${s.key}`}>
              {plainDev(s.key, z, up, threshold)}
            </div>
            <div className="tnum mt-0.5 text-[0.78rem] text-muted">
              {s.key === "pulse" ? `drift ${v.toFixed(1)} · from raw PPG` : `${v.toFixed(meta.digits)} ${meta.unit.replace("breaths/min", "/min")}`}
              {sig && s.key !== "pulse" ? ` · usually ${sig.usual_low.toFixed(meta.digits)}–${sig.usual_high.toFixed(meta.digits)}` : ""}
            </div>
            <Spark values={recent.map((n) => valueOf(n, s.key))} band={sig ? [sig.usual_low, sig.usual_high] : null} color={worse ? "#a53b43" : "#2d1d2c"} />
          </div>
        );
      })}
    </div>
  );
}
