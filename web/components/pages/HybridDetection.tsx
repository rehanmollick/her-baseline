"use client";

import { useEffect, useState } from "react";
import { DataTag } from "@/components/ui/DataTag";

interface Row {
  scale: number;
  trials: number;
  watch_on_night_1: number;
  checkin_by_night_2: number;
  checkin_by_night_3: number;
  change_at_peak: { hr: number; resp: number; temp: number; spo2: number; hrv_pct: number };
}
interface Hybrid {
  what: string;
  bands: number;
  share_of_peak_on_each_night: Record<string, number[]>;
  rows: Row[];
  note: string;
}

/** Semi-synthetic test: a known change injected onto real nights. How big must a change be to be caught? */
export function HybridDetection() {
  const [d, setD] = useState<Hybrid | null>(null);
  useEffect(() => {
    let alive = true;
    fetch("/artifacts/hybrid_detection.json", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((x: Hybrid | null) => alive && x && setD(x))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  if (!d || !d.rows.length) return null;
  const n = d.rows[0].trials;
  const bar = (k: number, total: number) => (
    <div className="flex items-center gap-2">
      <div className="h-2.5 w-[110px] overflow-hidden rounded-full bg-hairline" aria-hidden>
        <div className="h-full rounded-full bg-accent" style={{ width: `${total ? (100 * k) / total : 0}%` }} />
      </div>
      <span className="tnum font-bold">
        {k} of {total}
      </span>
    </div>
  );
  return (
    <section className="card mt-5 p-4 sm:p-6" data-testid="hybrid-detection">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="eyebrow">Real nights, injected change</div>
          <h2 className="section-title mt-1">How big does a change have to be before she is asked?</h2>
        </div>
        <DataTag tag="Real band data" />
      </div>
      <p className="mt-1 max-w-[92ch] text-[0.95rem]">
        Simulated patients have simulated noise. Here the noise is real. We took every run of three clean nights on the
        real bands, added the infection pattern&apos;s changes to those nights at different sizes, and ran the unchanged
        engine. <strong className="tnum">{n}</strong> such runs exist across <span className="tnum">{d.bands}</span> bands.
      </p>
      <div className="mt-4 overflow-x-auto">
        <table className="table-hb tnum min-w-[760px]">
          <thead>
            <tr>
              <th>Change at its peak (third night)</th>
              <th>Watch on night 1</th>
              <th>Check-in by night 2</th>
              <th>Check-in by night 3</th>
            </tr>
          </thead>
          <tbody>
            {d.rows.map((r) => (
              <tr key={r.scale} className={r.scale === 1 ? "bg-accent-soft" : ""}>
                <td>
                  <span className="font-bold">
                    +{r.change_at_peak.hr.toFixed(1)} bpm, +{r.change_at_peak.resp.toFixed(1)} breaths/min, HRV {r.change_at_peak.hrv_pct}%
                  </span>
                  <span className="text-muted">
                    {" "}
                    · {Math.round(r.scale * 100)}% of the simulated patient&apos;s change{r.scale === 1 ? " (S-01)" : ""}
                  </span>
                </td>
                <td>{bar(r.watch_on_night_1, r.trials)}</td>
                <td>{bar(r.checkin_by_night_2, r.trials)}</td>
                <td>{bar(r.checkin_by_night_3, r.trials)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 max-w-[100ch] text-[0.86rem] text-muted">
        The change builds over the three nights the way the sepsis-derived shape does (about{" "}
        {Math.round(100 * (d.share_of_peak_on_each_night.hr?.[0] ?? 0))}%, {Math.round(100 * (d.share_of_peak_on_each_night.hr?.[1] ?? 0))}% and 100% of
        the peak for heart rate). Runs where the real nights were already flagged are left out, so nothing pre-existing
        counts as a catch. {n} runs is a small number. {d.note}
      </p>
    </section>
  );
}
