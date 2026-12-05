"use client";

import { useEffect, useMemo, useState } from "react";
import { DataTag } from "@/components/ui/DataTag";

interface Pt {
  t: number;
  hr: number;
  amp_pct: number | null;
  n_beats: number;
}
interface Daytime {
  channel: string;
  method: string[];
  days: { date: string; still_awake_bursts: number }[];
  n_points: number;
  amp_pct_quartiles: Record<string, number | null>;
  fast_pattern_flags: unknown[];
  fast_pattern_note: string;
  points: Pt[];
  note: string;
}

const TZ_MS = -6 * 3600 * 1000;

/** Real daytime pulse amplitude from green PPG bursts: the bleeding pattern's signals on real data. */
export function DaytimeAmplitude() {
  const [d, setD] = useState<Daytime | null>(null);
  useEffect(() => {
    let alive = true;
    fetch("/artifacts/daytime_ppg.json", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((x: Daytime | null) => alive && x && setD(x))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  const pts = useMemo(() => (d?.points ?? []).filter((p) => p.amp_pct !== null && p.amp_pct > 0), [d]);
  if (!d || !pts.length) return null;
  const W = 760;
  const H = 230;
  const padL = 46;
  const padR = 14;
  const padT = 14;
  const padB = 34;
  const t0 = pts[0].t;
  const t1 = pts[pts.length - 1].t;
  const amps = pts.map((p) => p.amp_pct as number);
  const lo = Math.log10(Math.min(...amps));
  const hi = Math.log10(Math.max(...amps));
  const x = (t: number) => padL + ((t - t0) / (t1 - t0)) * (W - padL - padR);
  const y = (a: number) => padT + ((hi - Math.log10(a)) / (hi - lo)) * (H - padT - padB);
  const dayStart = (t: number) => Math.floor((t + TZ_MS) / 86400000) * 86400000 - TZ_MS;
  const days: number[] = [];
  for (let t = dayStart(t0); t <= t1; t += 86400000) days.push(t);
  const q = d.amp_pct_quartiles;
  const spread = q.p90 && q.p10 ? q.p90 / q.p10 : null;
  const ticks = [0.1, 0.3, 1, 3, 10].filter((v) => Math.log10(v) >= lo - 0.05 && Math.log10(v) <= hi + 0.05);
  return (
    <section className="card p-4 sm:p-6" data-testid="daytime-amplitude">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 className="section-title">Daytime pulse amplitude from the green PPG bursts</h2>
        <DataTag tag="Real band data" />
      </div>
      <p className="mt-1 max-w-[92ch] text-[0.95rem]">
        The bleeding pattern watches two things through the day: resting heart rate against the same time of day, and
        pulse amplitude. In the ward those are simulated. Here they are measured: <strong className="tnum">{d.n_points}</strong>{" "}
        still, awake bursts of green PPG over <strong className="tnum">{d.days.length}</strong> days from the team wearer.
      </p>
      <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div>
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Pulse amplitude of each still awake burst over twelve days, on a log scale">
            {days.map((t, k) => (
              <g key={t}>
                <line x1={x(Math.max(t, t0))} x2={x(Math.max(t, t0))} y1={padT} y2={H - padB} stroke="var(--hairline)" />
                {k % 2 === 0 ? (
                  <text x={x(Math.max(t, t0)) + 3} y={H - 12} fontSize="11" fill="var(--muted)">
                    {new Date(t + TZ_MS + 43200000).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}
                  </text>
                ) : null}
              </g>
            ))}
            {ticks.map((v) => (
              <g key={v}>
                <line x1={padL} x2={W - padR} y1={y(v)} y2={y(v)} stroke="var(--hairline)" strokeDasharray="3 4" />
                <text x={padL - 6} y={y(v) + 4} textAnchor="end" fontSize="11" fill="var(--muted)">
                  {v}%
                </text>
              </g>
            ))}
            {pts.map((p) => (
              <circle key={p.t} cx={x(p.t)} cy={y(p.amp_pct as number)} r={3.2} fill="var(--accent)" fillOpacity={0.55} />
            ))}
          </svg>
          <p className="mt-1 text-[0.84rem] text-muted">
            One dot per burst. Beat amplitude over the DC light level (AC/DC, percent), log scale. Green channel, 50 Hz.
          </p>
        </div>
        <div>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-hairline bg-surface p-3">
              <div className="tnum text-[1.9rem] font-bold leading-none">{d.fast_pattern_flags.length}</div>
              <div className="mt-1 text-[0.9rem] font-bold">fast-pattern flags</div>
              <div className="tnum text-[0.82rem] text-muted">in {d.days.length} days of a healthy wearer</div>
            </div>
            <div className="rounded-xl border border-hairline bg-surface p-3">
              <div className="tnum text-[1.9rem] font-bold leading-none">{spread ? `${spread.toFixed(0)}x` : "n/a"}</div>
              <div className="mt-1 text-[0.9rem] font-bold">ordinary spread in amplitude</div>
              <div className="tnum text-[0.82rem] text-muted">
                10th to 90th percentile: {q.p10?.toFixed(1)}% to {q.p90?.toFixed(1)}%
              </div>
            </div>
          </div>
          <p className="mt-3 text-[0.92rem]">{d.fast_pattern_note}</p>
          <p className="mt-2 text-[0.9rem] text-muted">
            What this tells us honestly: wrist pulse amplitude swings several-fold through an ordinary day with posture,
            temperature and band fit. A 25% drop alone would fire constantly. The rule stays quiet on real data only
            because it also needs heart rate up 15 bpm against the same time of day. The simulated patient&apos;s
            amplitude is much cleaner than this.
          </p>
          <ol className="mt-3 list-decimal pl-5 text-[0.86rem] text-muted">
            {d.method.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
