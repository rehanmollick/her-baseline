"use client";

import { useEffect, useState } from "react";
import { DataTag } from "@/components/ui/DataTag";

interface Group {
  bursts_checked: number;
  all_three_found_beats: number;
  all_three_agree: number;
  agree_share: number | null;
  median_spread_bpm?: number | null;
}
interface Agreement {
  agree_within_bpm: number;
  min_clean_beats: number;
  method: string[];
  summary: { still: Group; moving: Group };
  nights: { date: string; still: Group; moving: Group }[];
  note: string;
}

const pct = (g: Group) => (g.agree_share === null ? "n/a" : `${Math.round(100 * g.agree_share)}%`);

/** Three wavelengths, three independent heart rates: when they agree the pulse is real. */
export function WavelengthAgreement() {
  const [d, setD] = useState<Agreement | null>(null);
  useEffect(() => {
    let alive = true;
    fetch("/artifacts/wavelength_agreement.json", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((x: Agreement | null) => alive && x && setD(x))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  if (!d) return null;
  const { still, moving } = d.summary;
  const W = 520;
  const H = 150;
  const padL = 34;
  const padB = 26;
  const n = d.nights.length;
  const bw = (W - padL - 8) / Math.max(1, n);
  const y = (v: number) => 8 + (1 - v) * (H - padB - 8);
  return (
    <section className="card p-4 sm:p-6" data-testid="wavelength-agreement">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="eyebrow">Only possible with multi-wavelength raw PPG</div>
          <h2 className="section-title mt-1">Do green, red and infrared tell the same heart rate?</h2>
        </div>
        <DataTag tag="Real band data" />
      </div>
      <p className="mt-1 max-w-[92ch] text-[0.95rem]">
        Each overnight burst goes through our beat pipeline three times, once per wavelength, giving three independent
        heart rates. When all three agree to within <span className="tnum">{d.agree_within_bpm}</span> bpm, the pulse is
        real. When they split, or a wavelength finds no clean beats, it is motion or a loose band. A single-wavelength
        wearable cannot run this check.
      </p>
      <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <div className="grid grid-cols-2 gap-3 self-start">
          <div className="rounded-xl border-2 border-ink bg-surface p-3">
            <div className="tnum text-[2.3rem] font-bold leading-none">{pct(still)}</div>
            <div className="mt-1.5 font-bold">agree when the wrist is still</div>
            <div className="tnum text-[0.86rem] text-muted">
              {still.all_three_agree} of {still.bursts_checked} bursts
            </div>
          </div>
          <div className="rounded-xl border border-hairline bg-surface p-3">
            <div className="tnum text-[2.3rem] font-bold leading-none">{pct(moving)}</div>
            <div className="mt-1.5 font-bold">agree when it is moving</div>
            <div className="tnum text-[0.86rem] text-muted">
              {moving.all_three_agree} of {moving.bursts_checked} bursts
            </div>
          </div>
          <p className="col-span-2 text-[0.92rem]">
            The accelerometer decides still or moving; the three wavelengths were never told. They agree on{" "}
            <strong>{pct(still)}</strong> of still bursts and <strong>{pct(moving)}</strong> of moving ones, so agreement is a
            signal-quality check that comes from the light itself.
          </p>
        </div>
        <div>
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Share of still bursts where all three wavelengths agree, per night">
            {[0, 0.5, 1].map((v) => (
              <g key={v}>
                <line x1={padL} x2={W - 8} y1={y(v)} y2={y(v)} stroke="var(--hairline)" strokeDasharray={v === 0 ? "" : "3 4"} />
                <text x={padL - 6} y={y(v) + 4} textAnchor="end" fontSize="12" fill="var(--muted)">
                  {Math.round(v * 100)}%
                </text>
              </g>
            ))}
            {d.nights.map((r, i) => {
              const v = r.still.agree_share ?? 0;
              return (
                <g key={r.date}>
                  <rect x={padL + i * bw + bw * 0.18} width={bw * 0.64} y={y(v)} height={y(0) - y(v)} rx={3} fill="var(--accent)" fillOpacity={0.8} />
                  <text x={padL + i * bw + bw / 2} y={H - 8} textAnchor="middle" fontSize="12" fill="var(--muted)">
                    {Number(r.date.slice(8))}
                  </text>
                </g>
              );
            })}
          </svg>
          <p className="mt-1 text-[0.86rem] text-muted">
            Still bursts where all three wavelengths agree, per night (Nov {Number(d.nights[0]?.date.slice(8))} to{" "}
            {d.nights[n - 1]?.date.slice(5, 7) === "12" ? "Dec" : "Nov"} {Number(d.nights[n - 1]?.date.slice(8))}), up to 40 bursts a
            night. {d.note}
          </p>
        </div>
      </div>
    </section>
  );
}
