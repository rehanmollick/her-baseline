"use client";

import { Header, nightLabel, ScreenSkeleton } from "@/components/app/common";
import { useMe } from "@/components/app/MotherShell";
import { herNightWords } from "@/components/her/Daily";
import type { Night } from "@/lib/types";
import { useNow } from "@/lib/client/now";
import { ENGINE_Z_MILD } from "@/lib/config";

// the direction that would matter: lower HRV, higher everything else
const SIGS = [
  { key: "hr", label: "Sleeping heart rate", unit: "bpm", d: 0, concern: "up" },
  { key: "hrv", label: "Heart rate variability", unit: "ms", d: 0, concern: "down" },
  { key: "resp", label: "Breathing", unit: "/min", d: 1, concern: "up" },
  { key: "temp", label: "Skin temperature", unit: "°", d: 1, concern: "up" },
] as const;

const SAGE = "#6e9b84";
const AMBER = "#c9963f";

type Pt = { v: number | null; lo: number | null; hi: number | null; out: "up" | "down" | null };

/** Her nights against her baseline band, night by night (the band is what the engine learned up to that night). */
function BandChart({ pts, d, concern }: { pts: Pt[]; d: number; concern: "up" | "down" }) {
  const W = 320;
  const H = 96;
  const nums = pts.flatMap((p) => [p.v, p.lo, p.hi]).filter((x): x is number => typeof x === "number");
  if (pts.filter((p) => p.v !== null).length < 2 || !nums.length) return null;
  const lo = Math.min(...nums);
  const hi = Math.max(...nums);
  const pad = (hi - lo || 1) * 0.12;
  const x = (i: number) => 8 + (i / Math.max(1, pts.length - 1)) * (W - 16);
  const y = (v: number) => 6 + (1 - (v - (lo - pad)) / (hi - lo + 2 * pad || 1)) * (H - 12);
  const banded = pts.map((p, i) => ({ ...p, i })).filter((p) => p.lo !== null && p.hi !== null);
  const area = banded.length > 1 ? `M${banded.map((p) => `${x(p.i)},${y(p.hi!)}`).join(" L")} L${[...banded].reverse().map((p) => `${x(p.i)},${y(p.lo!)}`).join(" L")} Z` : "";
  const line = pts.map((p, i) => (p.v === null ? null : `${x(i)},${y(p.v)}`)).filter(Boolean).join(" ");
  void d;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 h-24 w-full" aria-hidden>
      {area ? <path d={area} fill={SAGE} fillOpacity="0.18" /> : null}
      <polyline points={line} fill="none" stroke="#5d2d4c" strokeOpacity="0.35" strokeWidth="1.5" strokeLinejoin="round" />
      {pts.map((p, i) =>
        p.v === null ? null : (
          <circle key={i} cx={x(i)} cy={y(p.v)} r={i === pts.length - 1 ? 5.5 : 3.8} fill={p.out === concern ? AMBER : p.out ? "#afa5bd" : SAGE} stroke="#fffafd" strokeWidth="1.5" />
        ),
      )}
    </svg>
  );
}

/** One plain line: inside her usual, or outside it (in the direction that matters) for how many nights. */
function statusLine(pts: Pt[], concern: "up" | "down"): { text: string; off: boolean } {
  let n = 0;
  for (let i = pts.length - 1; i >= 0 && pts[i].out === concern; i--) n++;
  const word = concern === "up" ? "Above" : "Below";
  if (n) return { text: `${word} your usual for ${n} night${n > 1 ? "s" : ""}`, off: true };
  const last = pts[pts.length - 1];
  if (last?.out) return { text: `A little ${last.out === "up" ? "above" : "below"} your usual, nothing to worry about`, off: false };
  return { text: "Inside your usual range", off: false };
}

export default function Trends() {
  const { me } = useMe();
  const now = useNow();
  if (!me) return <ScreenSkeleton />;
  const nights = me.nights.slice(-14);
  const last = nights[nights.length - 1];
  return (
    <main data-testid="trends">
      <Header eyebrow={me.patient.kind === "real" && last && now && now - last.t > 36 * 3600_000 ? `Through the ${nightLabel(last.date).replace("Night", "night")}` : "Last 14 nights"} title="Trends" />
      <div className="mx-5 mt-2 rounded-[20px] bg-[#e6efe9]/70 px-4 py-3" data-testid="trends-summary">
        <div className="text-[15px] font-semibold text-[#3f6b55]">Your baseline, learned from your own nights</div>
        <p className="mt-0.5 text-[14px] leading-snug text-ink-2">
          The green band is your usual range for each signal. Each dot is one night. {last ? herNightWords(last) : ""}
        </p>
      </div>
      <div className="mt-5 space-y-3 px-5">
        {SIGS.map((s) => {
          const sig = last?.result?.signals.find((x) => x.key === s.key);
          const raw = last ? (last as unknown as Record<string, number | null>)[s.key] : null;
          if (typeof raw !== "number") return null;
          // temperature is stored in °C; show it in her unit (the chart's shape does not change)
          const f = s.key === "temp" && me.units === "F" ? (c: number) => (c * 9) / 5 + 32 : (c: number) => c;
          const unit = s.key === "temp" ? `°${me.units}` : s.unit;
          // the band is drawn at the engine's own threshold (ENGINE_Z_MILD spreads either side), and each dot's
          // in or out comes from that night's scored z, so the picture never disagrees with the engine
          const wide = (lo: number, hi: number): [number, number] => {
            const m = (lo + hi) / 2;
            const h = ((hi - lo) / 2) * ENGINE_Z_MILD;
            return [f(m - h), f(m + h)];
          };
          const pts: Pt[] = nights.map((n) => {
            const v = (n as unknown as Record<string, number | null>)[s.key];
            const b = n.result?.baseline?.[s.key];
            const sg = n.result?.signals.find((x) => x.key === s.key);
            const [blo, bhi] = b ? wide(b.low, b.high) : [null, null];
            // place the dot where the engine scored it. The engine signs z so that worse is positive:
            // for HRV that is lower, for the others higher.
            const sgn = s.concern === "up" ? 1 : -1;
            const scored = sg && b ? (b.low + b.high) / 2 + sgn * sg.z * ((b.high - b.low) / 2) : typeof v === "number" ? v : null;
            const away = sg && Math.abs(sg.z) >= ENGINE_Z_MILD ? (sg.z > 0 ? s.concern : s.concern === "up" ? "down" : "up") : null;
            return { v: scored === null ? null : f(scored), lo: blo, hi: bhi, out: away };
          });
          const usual = sig ? wide(sig.usual_low, sig.usual_high) : null;
          const st = sig ? statusLine(pts, s.concern) : { text: "Still learning your normal", off: false };
          return (
            <section key={s.key} className="rounded-[24px] bg-white p-4 ring-1 ring-[#5d2d4c]/[0.05]" data-testid={`trend-${s.key}`}>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[15px] font-semibold text-ink">{s.label}</span>
                <span className="tnum text-[13px] text-muted">
                  {f(raw).toFixed(s.d)} {unit}
                  {usual ? ` · usually ${usual[0].toFixed(s.d)}–${usual[1].toFixed(s.d)}` : ""}
                </span>
              </div>
              <div className="mt-1 flex items-center gap-2 text-[15px] font-semibold" style={{ color: st.off ? "#7a5418" : "#3f6b55" }} data-testid={`trend-status-${s.key}`}>
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: st.off ? AMBER : SAGE }} />
                {st.text}
              </div>
              <BandChart pts={pts} d={s.d} concern={s.concern} />
            </section>
          );
        })}
        {nights.some((n) => typeof n.pulse_drift === "number") ? (
          (() => {
            const pts: Pt[] = nights.map((n) => ({ v: typeof n.pulse_drift === "number" ? n.pulse_drift : null, lo: 0, hi: 2, out: n.pulse_screen_positive ? "up" : null }));
            let k = 0;
            for (let i = pts.length - 1; i >= 0 && pts[i].out === "up"; i--) k++;
            return (
              <section className="rounded-[24px] bg-white p-4 ring-1 ring-[#5d2d4c]/[0.05]" data-testid="trend-pulse">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-[15px] font-semibold text-ink">Pulse shape</span>
                  <span className="text-[13px] text-muted">each heartbeat&apos;s shape, compared with your usual</span>
                </div>
                <div className="mt-1 flex items-center gap-2 text-[15px] font-semibold" style={{ color: k ? "#7a5418" : "#3f6b55" }} data-testid="trend-status-pulse">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: k ? AMBER : SAGE }} />
                  {k ? `Different from your usual shape for ${k} night${k > 1 ? "s" : ""}` : "Your usual shape"}
                </div>
                <BandChart pts={pts} d={1} concern="up" />
              </section>
            );
          })()
        ) : null}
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
      </div>
    </main>
  );
}

function fmtHours(h: number): string {
  const m = Math.round(h * 60);
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
}
