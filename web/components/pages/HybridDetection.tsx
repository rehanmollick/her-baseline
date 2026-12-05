"use client";

import { useEffect, useState } from "react";
import { DataTag } from "@/components/ui/DataTag";

interface Row {
  scale: number;
  trials: number;
  watch_on_night_1: number;
  checkin_by_night_2: number;
  checkin_by_night_3: number;
  interval_95_by_night_3_pct?: [number, number];
  any_three_nights?: { trials: number; checkin_by_night_3: number; interval_95_pct?: [number, number] };
  change_at_peak: { hr: number; resp: number; temp: number; spo2: number; hrv_pct: number };
}
interface Hybrid {
  what: string;
  bands: number;
  share_of_peak_on_each_night: Record<string, number[]>;
  rows: Row[];
  missed_example?: { band: string; scale: number; nights: { night: number; date: string; level: number; grade: string; headline: string; detail: string; reason: string }[] } | null;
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
  const miss = d.missed_example ?? null;
  const n = d.rows[0].trials;
  const anyN = d.rows.find((r) => r.any_three_nights)?.any_three_nights?.trials ?? null;
  const ci = (iv?: [number, number]) => (iv ? <span className="block text-[0.82rem] font-normal text-muted">about {iv[0]}% to {iv[1]}%</span> : null);
  const bar = (k: number, total: number) => (
    <div className="flex items-center gap-2">
      <div className="h-2.5 w-[80px] shrink-0 overflow-hidden rounded-full bg-hairline" aria-hidden>
        <div className="h-full rounded-full bg-accent" style={{ width: `${total ? (100 * k) / total : 0}%` }} />
      </div>
      <span className="tnum whitespace-nowrap font-bold">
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
        <table className="table-hb tnum min-w-[900px]">
          <thead>
            <tr>
              <th>Change at its peak (third night)</th>
              <th>Watch on night 1</th>
              <th>Check-in by night 2</th>
              <th>Check-in by night 3 (95% interval)</th>
              {anyN !== null ? <th>Any three nights: new check-in by night 3</th> : null}
            </tr>
          </thead>
          <tbody>
            {d.rows.map((r) => (
              <tr key={r.scale} className={r.scale === 1 ? "bg-accent-soft" : ""}>
                <td>
                  {r.scale === 0 ? (
                    <>
                      <span className="font-bold">Nothing added</span>
                      <span className="text-muted"> · 0%: the same runs, unchanged</span>
                    </>
                  ) : (
                    <>
                      <span className="font-bold">
                        +{r.change_at_peak.hr.toFixed(1)} bpm, +{r.change_at_peak.resp.toFixed(1)} breaths/min, HRV {r.change_at_peak.hrv_pct}%
                      </span>
                      <span className="text-muted">
                        {" "}
                        · {Math.round(r.scale * 100)}% of the simulated patient&apos;s change{r.scale === 1 ? " (S-01)" : ""}
                      </span>
                    </>
                  )}
                </td>
                <td>{bar(r.watch_on_night_1, r.trials)}</td>
                <td>{bar(r.checkin_by_night_2, r.trials)}</td>
                <td>
                  {bar(r.checkin_by_night_3, r.trials)}
                  {ci(r.interval_95_by_night_3_pct)}
                </td>
                {anyN !== null ? (
                  <td>
                    {r.any_three_nights ? (
                      <>
                        {bar(r.any_three_nights.checkin_by_night_3, r.any_three_nights.trials)}
                        {ci(r.any_three_nights.interval_95_pct)}
                      </>
                    ) : (
                      "n/a"
                    )}
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 max-w-[100ch] text-[0.86rem] text-muted">
        The change builds over the three nights the way the sepsis-derived shape does (about{" "}
        {Math.round(100 * (d.share_of_peak_on_each_night.hr?.[0] ?? 0))}%, {Math.round(100 * (d.share_of_peak_on_each_night.hr?.[1] ?? 0))}% and 100% of
        the peak for heart rate). Runs where the real nights were already flagged are left out, so nothing pre-existing
        counts as a catch. <strong>{n} runs is a small number</strong>: the interval beside each &ldquo;by night 3&rdquo; count is the 95% range that
        count is compatible with. The 0% row is {n} of the same runs with nothing added, so it is 0 by construction.
        {anyN !== null
          ? ` The last column drops the "clean" requirement: the change is injected on any three consecutive nights (${anyN} runs), including nights that were already a watch, and only a new check-in counts, one the unchanged nights did not already have. That background is harder to read as clean and easier to tip over, which is why its counts are higher.`
          : ""}{" "}
        {d.note}
      </p>
      {miss ? (
        <div className="mt-5 rounded-xl border-[1.5px] border-ink bg-surface p-4" data-testid="hybrid-miss">
          <div className="eyebrow">One run the engine missed, shown on purpose</div>
          <p className="mt-1 max-w-[100ch] text-[0.95rem]">
            Half-size change injected onto three real nights of Patient {miss.band}. The engine watched on the second and third
            nights but never asked her: the change stayed mild and did not rise, which is exactly the rule that keeps healthy
            people from being asked. It would have taken a larger change, or one that kept rising, to reach her phone; the
            absolute limits were nowhere near.
          </p>
          <div className="mt-3 overflow-x-auto">
            <table className="table-hb min-w-[720px]">
              <thead>
                <tr>
                  <th>Injected night</th>
                  <th>What the engine saw</th>
                  <th>What it did</th>
                </tr>
              </thead>
              <tbody>
                {miss.nights.map((n) => (
                  <tr key={n.night}>
                    <td className="tnum whitespace-nowrap">Night {n.night}</td>
                    <td>{n.detail}</td>
                    <td>
                      <strong>{n.level === 0 ? "Quiet" : n.level === 1 ? "Watch" : "Check-in"}.</strong> {n.reason}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </section>
  );
}
