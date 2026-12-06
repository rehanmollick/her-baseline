"use client";

import { Header, nightLabel, ScreenSkeleton } from "@/components/app/common";
import { useMe } from "@/components/app/MotherShell";
import { herNightWords, MoodFace } from "@/components/her/Daily";
import { localDateKey } from "@/lib/format";
import type { Night } from "@/lib/types";
import { useNow } from "@/lib/client/now";

const SIGS = [
  { key: "hr", label: "Sleeping heart rate", unit: "bpm", d: 0, color: "#a53b43" },
  { key: "resp", label: "Breathing", unit: "/min", d: 1, color: "#1f9e86" },
  { key: "temp", label: "Skin temperature", unit: "°", d: 1, color: "#d68a00" },
  { key: "hrv", label: "Heart rate variability", unit: "ms", d: 0, color: "#a0457a" },
] as const;

function Mini({ nights, k, color }: { nights: Night[]; k: string; color: string }) {
  const W = 300;
  const H = 64;
  const vals = nights.map((n) => (n as unknown as Record<string, number | null>)[k]);
  const last = nights[nights.length - 1]?.result?.signals.find((s) => s.key === k);
  const nums = vals.filter((v): v is number => typeof v === "number");
  if (nums.length < 2) return null;
  const lo = Math.min(...nums, last?.usual_low ?? Infinity);
  const hi = Math.max(...nums, last?.usual_high ?? -Infinity);
  const x = (i: number) => 4 + (i / (vals.length - 1)) * (W - 8);
  const y = (v: number) => 6 + (1 - (v - lo) / (hi - lo || 1)) * (H - 12);
  const pts = vals.map((v, i) => (typeof v === "number" ? `${x(i)},${y(v)}` : null)).filter(Boolean).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 h-16 w-full" preserveAspectRatio="none" aria-hidden>
      {last ? <rect x={0} y={y(last.usual_high)} width={W} height={Math.max(2, y(last.usual_low) - y(last.usual_high))} rx={4} fill="#6e9b84" fillOpacity="0.12" /> : null}
      <polyline points={pts} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export default function Trends() {
  const { me } = useMe();
  const now = useNow();
  if (!me) return <ScreenSkeleton />;
  const nights = me.nights.slice(-14);
  const last = nights[nights.length - 1];
  const moods = new Map<string, number>();
  for (const e of [...me.events].reverse()) if (e.type === "mood") moods.set(localDateKey(e.t), Number(e.data?.value));
  // calendar days back from today (stepping dates, not 24 h blocks, so a daylight-saving day is never skipped)
  const today = localDateKey(now);
  const days = Array.from({ length: 7 }, (_, i) => new Date(Date.parse(today + "T12:00:00Z") - (6 - i) * 86400_000).toISOString().slice(0, 10));
  return (
    <main data-testid="trends">
      <Header eyebrow={me.patient.kind === "real" && last && now && now - last.t > 36 * 3600_000 ? `Through the ${nightLabel(last.date).replace("Night", "night")}` : "Last 14 nights"} title="Trends" />
      {last ? (
        // the same calm sentence Today uses for this night, so "lower than your usual" never stands alone
        <p className="mt-1 px-6 text-[15px] text-ink-2" data-testid="trends-summary">
          {herNightWords(last)}
        </p>
      ) : null}
      <div className="mt-5 space-y-3 px-5">
        {SIGS.map((s) => {
          const sig = last?.result?.signals.find((x) => x.key === s.key);
          const raw = last ? (last as unknown as Record<string, number | null>)[s.key] : null;
          if (typeof raw !== "number") return null;
          // temperature is stored in °C; show it in her unit (the chart's shape does not change)
          const f = s.key === "temp" && me.units === "F" ? (c: number) => (c * 9) / 5 + 32 : (c: number) => c;
          const unit = s.key === "temp" ? `°${me.units}` : s.unit;
          const v = f(raw);
          const words = !sig ? "Still learning your normal" : sig.direction === "usual" ? "In your usual range" : sig.delta > 0 ? "Higher than your usual" : "Lower than your usual";
          return (
            <section key={s.key} className="rounded-[24px] bg-white p-4 ring-1 ring-[#5d2d4c]/[0.05]" data-testid={`trend-${s.key}`}>
              <div className="flex items-baseline justify-between">
                <span className="text-[14px] font-semibold text-ink">{s.label}</span>
                <span className="tnum text-[13px] text-muted">{sig ? `usually ${f(sig.usual_low).toFixed(s.d)}–${f(sig.usual_high).toFixed(s.d)}` : ""}</span>
              </div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="tnum text-[26px] font-semibold">{v.toFixed(s.d)}</span>
                <span className="text-[13px] text-muted">{unit}</span>
                <span className="ml-auto text-[14px] font-medium text-ink-2">{words}</span>
              </div>
              <Mini nights={nights} k={s.key} color={s.color} />
            </section>
          );
        })}
        <section className="rounded-[24px] bg-white p-4 ring-1 ring-[#5d2d4c]/[0.05]" data-testid="trend-sleep">
          <div className="flex items-baseline justify-between">
            <div className="text-[14px] font-semibold">Sleep</div>
            {nights.length ? (
              <div className="tnum text-[14px] text-ink-2" data-testid="sleep-last">
                {fmtHours(nights[nights.length - 1].asleep_hours)} asleep
              </div>
            ) : null}
          </div>
          <div className="mt-3 flex h-24 items-end gap-1.5">
            {nights.map((n) => (
              <div key={n.date} className="flex h-full flex-1 flex-col justify-end" title={`${nightLabel(n.date)}: ${n.asleep_hours.toFixed(1)} h`}>
                <div data-testid="sleep-bar" className="w-full rounded-t-md bg-[#a0457a]/70" style={{ height: `${Math.min(100, (n.asleep_hours / 10) * 100)}%` }} />
              </div>
            ))}
          </div>
          <div className="mt-1 flex justify-between text-[11px] text-muted">
            <span>{nights[0] ? nightLabel(nights[0].date).replace("Night of ", "") : ""}</span>
            <span>{nights.length ? nightLabel(nights[nights.length - 1].date).replace("Night of ", "") : ""}</span>
          </div>
        </section>
        <section className="rounded-[24px] bg-white p-4 ring-1 ring-[#5d2d4c]/[0.05]">
          <div className="flex items-baseline justify-between gap-2">
            <div className="text-[14px] font-semibold">How you felt</div>
            {!days.some((d) => moods.get(d)) ? <div className="text-[13px] text-muted" data-testid="mood-empty">Tap a face on Today to fill this in</div> : null}
          </div>
          <div className="mt-3 flex justify-between">
            {days.map((d) => (
              <div key={d} className="flex flex-col items-center gap-1">
                {moods.get(d) ? <MoodFace v={moods.get(d)!} size={30} /> : <span className="h-[30px] w-[30px] rounded-full border border-dashed border-[#5d2d4c]/15" />}
                <span className="text-[11px] text-muted">{new Date(d + "T12:00:00Z").toUTCString().slice(0, 3)}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}

function fmtHours(h: number): string {
  const m = Math.round(h * 60);
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
}
