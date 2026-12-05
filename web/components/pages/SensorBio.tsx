"use client";

import { type ReactNode, useEffect, useState } from "react";
import Link from "next/link";
import { DaytimeAmplitude } from "@/components/pages/DaytimeAmplitude";
import { WavelengthAgreement } from "@/components/pages/WavelengthAgreement";
import { DataTag } from "@/components/ui/DataTag";
import { LevelChip } from "@/components/ui/LevelChip";
import { DocPage, Section } from "@/components/ui/DocPage";
import { usePulseDriftFact } from "@/components/pages/PulseDriftFact";
import { fmtDateKey, fmtFixed } from "@/lib/format";
import { useAllPatients, useIndex, usePatient, usePulseModel, useUsage } from "@/lib/hooks";
import type { Night, Patient, RawValidation } from "@/lib/types";

const ENDPOINT_USE: Record<string, string> = {
  "/v1/organizations/users/ids": "List the bands in the organization; each member is mapped to a pseudonym at ingestion",
  "/v1/sleep": "Nightly sleep sessions: sleeping heart rate, HRV, breathing rate, blood oxygen. The input to the baseline",
  "/v1/sleep/details/day": "Sleep timing and stages, to pick the main sleep and weigh confidence",
  "/v1/biometrics": "Heart rate, breathing rate and HRV through the day, for the continuous trace and daytime patterns",
  "/v1/steps": "Steps, for the activity side of the slow-trend pattern",
  "/v1/scores": "Sensor Bio's own daily scores, kept for comparison",
  "/v1/device-info": "Band model and firmware, for the coverage check",
};

const SIGNALS = [
  ["Sleeping heart rate", "/v1/sleep", "Baseline signal"],
  ["Heart rate variability (RMSSD)", "/v1/sleep", "Baseline signal"],
  ["Breathing rate", "/v1/sleep", "Baseline signal"],
  ["Blood oxygen", "/v1/sleep", "Baseline signal, shown as an estimate"],
  ["Skin temperature", "Raw export, one value a minute", "Baseline signal (team wearer only)"],
  ["Raw PPG: green, red, infrared at 50 Hz", "Raw export", "Beat detection, personal pulse-shape drift (the blood pressure check prompt), red/IR ratio R, pulse amplitude"],
  ["Three heart rates per burst, one per wavelength", "Raw export", "Trust rule: a burst is trusted when green, red and infrared agree and the pulse is large enough; an untrusted night gives no pulse-shape drift"],
  ["Accelerometer at 50 Hz", "Raw export", "Finds still periods so only clean PPG is used"],
  ["Heart rate and breathing through the day", "/v1/biometrics", "Continuous trace, fast daytime pattern"],
  ["Steps", "/v1/steps", "Activity trend"],
];

/** A lower section, closed until asked for. Opens when its "On this page" link is followed. */
function Fold({ id, title, sub, children }: { id: string; title: string; sub: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const check = () => {
      if (window.location.hash === `#${id}`) setOpen(true);
    };
    check();
    window.addEventListener("hashchange", check);
    return () => window.removeEventListener("hashchange", check);
  }, [id]);
  return (
    <details id={id} open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)} className="group scroll-mt-24" data-testid={`fold-${id}`}>
      <summary className="card flex cursor-pointer list-none items-center justify-between gap-4 px-4 py-3.5 sm:px-6 [&::-webkit-details-marker]:hidden">
        <span>
          <span className="section-title !text-[1.25rem]">{title}</span>
          <span className="mt-0.5 block text-[0.92rem] text-muted">{sub}</span>
        </span>
        <span className="btn btn-sm shrink-0 group-open:hidden">Show</span>
        <span className="btn btn-sm hidden shrink-0 group-open:inline-flex">Hide</span>
      </summary>
      <div className="mt-3 flex flex-col gap-5">{children}</div>
    </details>
  );
}

function fmtBytes(b?: number): string {
  if (!b && b !== 0) return "n/a";
  if (b > 1e6) return `${(b / 1e6).toFixed(1)} MB`;
  if (b > 1e3) return `${(b / 1e3).toFixed(1)} kB`;
  return `${b} B`;
}

function Scatter({ rv }: { rv: RawValidation }) {
  const pairs = (rv.pairs ?? []).filter((p) => typeof p.raw_hr === "number" && typeof p.api_hr === "number") as { date: string; raw_hr: number; api_hr: number }[];
  const worst = rv.heart_rate?.worst_night ?? null;
  if (pairs.length < 2) return null;
  const all = pairs.flatMap((p) => [p.raw_hr, p.api_hr]);
  const lo = Math.floor(Math.min(...all) - 1);
  const hi = Math.ceil(Math.max(...all) + 1);
  const S = 420;
  const pad = 52;
  const sc = (v: number) => pad + ((v - lo) / (hi - lo)) * (S - pad - 12);
  const ticks = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i).filter((v) => (hi - lo > 8 ? v % 2 === 0 : true));
  return (
    <svg viewBox={`0 0 ${S} ${S}`} className="block w-full max-w-[560px]" role="img" aria-label="Our heart rate from raw PPG against Sensor Bio's nightly heart rate">
      <line x1={sc(lo)} y1={S - sc(lo)} x2={sc(hi)} y2={S - sc(hi)} stroke="#b9c3bf" strokeDasharray="4 4" />
      {ticks.map((v) => (
        <g key={v}>
          <line x1={sc(v)} x2={sc(v)} y1={S - pad + 2} y2={S - pad + 6} stroke="#b9c3bf" />
          <text x={sc(v)} y={S - pad + 21} fontSize="12" textAnchor="middle" fill="#55635f">
            {v}
          </text>
          <text x={pad - 8} y={S - sc(v) + 3.5} fontSize="12" textAnchor="end" fill="#55635f">
            {v}
          </text>
        </g>
      ))}
      <line x1={pad} x2={S - 12} y1={S - pad + 2} y2={S - pad + 2} stroke="#b9c3bf" />
      <line x1={pad - 2} x2={pad - 2} y1={12} y2={S - pad + 2} stroke="#b9c3bf" />
      {pairs.map((p) => {
        const isWorst = worst?.date === p.date;
        const cx = sc(p.api_hr);
        const cy = S - sc(p.raw_hr);
        return (
          <g key={p.date}>
            {isWorst ? <circle cx={cx} cy={cy} r={11.5} fill="none" stroke="#14211e" strokeWidth={1.6} strokeDasharray="3 3" /> : null}
            <circle cx={cx} cy={cy} r={6.5} fill={isWorst ? "#fff" : "#0e5a54"} fillOpacity={isWorst ? 1 : 0.85} stroke={isWorst ? "#14211e" : "#fff"} strokeWidth={isWorst ? 2.2 : 1.5}>
              <title>{`${p.date}: raw ${p.raw_hr}, API ${p.api_hr}`}</title>
            </circle>
            {isWorst && worst ? (
              <g data-testid="scatter-worst-night">
                <line x1={cx - 13} y1={cy} x2={cx - 22} y2={cy} stroke="#14211e" strokeWidth={1.2} />
                <text x={cx - 26} y={cy - 3} fontSize="13" fontWeight={700} fill="#14211e" textAnchor="end">
                  {fmtDateKey(worst.date)}: {worst.diff_bpm > 0 ? "+" : ""}
                  {fmtFixed(worst.diff_bpm, 1)} bpm
                </text>
                {typeof worst.pulse_amplitude_pct === "number" ? (
                  <text x={cx - 26} y={cy + 13} fontSize="12" fill="#55635f" textAnchor="end">
                    weak pulse ({worst.pulse_amplitude_pct}%)
                  </text>
                ) : null}
              </g>
            ) : null}
          </g>
        );
      })}
      <text x={(pad + S - 12) / 2} y={S - 8} fontSize="13" textAnchor="middle" fill="#14211e" fontWeight={700}>
        Sensor Bio /v1/sleep heart rate (bpm)
      </text>
      <text transform={`translate(14 ${(S - pad) / 2 + 6}) rotate(-90)`} fontSize="13" textAnchor="middle" fill="#14211e" fontWeight={700}>
        Ours, from raw PPG (bpm)
      </text>
      <text x={sc(hi) - 4} y={S - sc(hi) + 16} fontSize="12" textAnchor="end" fill="#55635f">
        equal
      </text>
    </svg>
  );
}

export function SensorBio() {
  const { data: usage, error } = useUsage();
  const { data: index } = useIndex();
  const { data: model } = usePulseModel();
  const endpoints = Object.entries(usage?.endpoints ?? {}).sort((a, b) => b[1].calls - a[1].calls);
  const maxCalls = Math.max(1, ...endpoints.map(([, v]) => v.calls));
  const totalCalls = endpoints.reduce((a, [, v]) => a + v.calls, 0);
  const cov = usage?.coverage;
  const rv = index?.raw_validation;
  const wardIds = new Set((index?.patients ?? []).map((p) => p.id));
  const steps: string[] = [
    ...(Array.isArray(model?.band_application?.method) ? (model.band_application.method as string[]) : []),
  ];
  const pre: string[] = Array.isArray(model?.preprocessing) ? (model.preprocessing as string[]).slice(1, 7) : [];
  const drift = usePulseDriftFact();
  const { data: wearer } = usePatient("R-01");
  const rawNights = (wearer?.nights ?? []).filter((n) => typeof n.raw_ppg?.n_clean_beats === "number");
  const cleanBeats = rawNights.reduce((a, n) => a + (n.raw_ppg?.n_clean_beats ?? 0), 0);
  const hr = rv?.heart_rate;
  const worst = hr?.worst_night ?? null;
  const hrPairs = (rv?.pairs ?? []).filter((p) => typeof p.raw_hr === "number" && typeof p.api_hr === "number");
  const allHigher = hrPairs.length > 0 && hrPairs.every((p) => (p.raw_hr as number) > (p.api_hr as number));
  const ba = model?.band_application;
  const within: number[] = index?.recovery_agreement?.within_person_spearman ?? [];
  // The classifier steps from the model card, minus its "positive night" rule: the app does not use
  // the classifier's probability on the wrist. The last steps say what it uses instead.
  const classifierSteps = steps.slice(3).filter((x) => !/^A positive night/i.test(x));
  const driftSteps: string[] = model
    ? [
        typeof ba?.n_ood_nights === "number"
          ? `Result of that classifier on the wrist: it abstained on ${ba.n_ood_nights} of ${ba.n_nights} real nights (outside its fingertip training data), so its probability is not used`
          : "On the wrist the fingertip-trained classifier abstains, so its probability is not used",
        "Personal pulse-shape drift instead: each night's features against her own pulse-shape baseline, combined along the direction the classifier learned",
        `A positive night = drift at or above ${drift.threshold ?? "the threshold"}${
          drift.ready && drift.n
            ? `. On the real wearer: ${drift.positives.length} of ${drift.n} nights${drift.positives.length ? ` (${drift.positives.map((x) => fmtDateKey(x.date)).join(", ")})` : ""}`
            : ""
        }. One positive night is a watch; two prompt a cuff reading`,
      ]
    : [];

  return (
    <DocPage
      wide
      eyebrow="How it uses Sensor Bio"
      title="Built on the Sensor Bio API and the raw signal"
      lead="Nightly metrics come from the REST API. The raw multi-wavelength PPG is processed by our own pipeline, and checked against Sensor Bio's numbers."
    >
      {error ? <div className="card p-6 text-muted">The usage file has not been written yet. Run the sync to create it.</div> : null}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5" data-testid="sensor-bio-stats">
        <div className="card border-l-[6px] border-l-accent p-4 sm:col-span-2 lg:col-span-2" data-testid="raw-ppg-hero">
          <div className="eyebrow !text-accent">Raw 50 Hz PPG, 3 wavelengths</div>
          <div className="mt-1.5 flex flex-wrap items-baseline gap-x-3">
            <span className="tnum font-title text-[2.7rem] font-medium leading-none">{rawNights.length ? cleanBeats.toLocaleString("en-US") : "–"}</span>
            <span className="text-[1.05rem] font-bold leading-tight">
              clean beats over <span className="tnum">{rawNights.length || "–"}</span> nights
            </span>
          </div>
          <div className="mt-1 text-[0.84rem] leading-snug text-muted">
            Green, red and infrared from the band&apos;s raw export, processed by our own beat pipeline on the team wearer&apos;s sleep.
          </div>
        </div>
        <Stat big={cov?.members !== undefined ? String(cov.members) : "–"} label="bands in the organization" sub={cov?.members_with_5_plus_nights !== undefined ? `${cov.members_with_5_plus_nights} with 5 or more nights` : ""} />
        <Stat big={index ? String(index.patients.filter((p) => p.source === "real").length) : "–"} label="real bands in the ward" sub="best covered, shown under pseudonyms" />
        <Stat
          small
          big={usage ? totalCalls.toLocaleString("en-US") : "–"}
          label={`REST API calls, ${endpoints.length} endpoints`}
          sub={`cumulative, over ${usage?.http_version ?? "HTTP/2"}; last sync ${
            usage?.last_sync ? new Date(usage.last_sync).toLocaleString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "n/a"
          } Central. Cached locally; the demo runs offline`}
        />
      </div>

      <nav className="flex flex-wrap items-center gap-2 text-[0.9rem]" aria-label="On this page" data-testid="sb-contents">
        <span className="eyebrow mr-1">On this page</span>
        {[
          ["#wavelengths", "Three wavelengths, one trust rule"],
          ["#endpoints", "Endpoints called"],
          ["#pipeline", "Raw PPG pipeline"],
          ["#validation", "Our heart rate against Sensor Bio"],
          ["#recovery", "Recovery score check"],
          ["#daytime", "Daytime pulse size"],
          ["#coverage", "Coverage per band"],
        ].map(([href, label]) => (
          <a key={href} href={href} className="rounded-full border border-hairline-strong bg-surface px-3 py-1 font-bold !text-ink no-underline hover:border-accent">
            {label}
          </a>
        ))}
      </nav>

      <div id="wavelengths" className="scroll-mt-24">
        <WavelengthAgreement />
      </div>

      <section id="endpoints" className="card scroll-mt-24 p-4 sm:p-6" data-testid="endpoints">
        <h2 className="section-title">Endpoints called</h2>
        <p className="mt-1 text-[0.92rem] text-muted">Server side only, with the organization key. The key never reaches the browser; this app reads cached JSON.</p>
        <div className="mt-3 overflow-x-auto">
          <table className="table-hb tnum min-w-[720px]">
            <thead>
              <tr>
                <th>Endpoint</th>
                <th>Calls</th>
                <th className="w-[22%]"> </th>
                <th>Data</th>
                <th>What we use it for</th>
              </tr>
            </thead>
            <tbody>
              {endpoints.map(([ep, v]) => (
                <tr key={ep}>
                  <td className="whitespace-nowrap font-mono text-[0.86rem] font-bold">{ep}</td>
                  <td className="text-[1.05rem] font-bold">{v.calls.toLocaleString("en-US")}</td>
                  <td>
                    <div className="mt-2 h-2 rounded-full bg-accent" style={{ width: `${Math.max(1.5, (v.calls / maxCalls) * 100)}%` }} />
                  </td>
                  <td className="whitespace-nowrap text-muted">{fmtBytes(v.bytes)}</td>
                  <td className="text-[0.9rem]">{ENDPOINT_USE[ep] ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="card p-4 sm:p-6">
          <h2 className="section-title">Signals used</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="table-hb">
              <thead>
                <tr>
                  <th>Signal</th>
                  <th>From</th>
                  <th>Used for</th>
                </tr>
              </thead>
              <tbody>
                {SIGNALS.map(([a, b, c]) => (
                  <tr key={a}>
                    <td className="font-bold">{a}</td>
                    <td className="text-[0.88rem] text-muted">{b}</td>
                    <td className="text-[0.9rem]">{c}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card p-4 sm:p-6">
          <h2 id="pipeline" className="section-title scroll-mt-24">Raw PPG pipeline</h2>
          <p className="mt-1 text-[0.92rem] text-muted">What happens to the 50 Hz signal from the band, step by step.</p>
          <ol className="mt-3 space-y-2">
            {[
              ...steps.slice(0, 2),
              ...pre,
              "Trust rule: each burst is processed once per wavelength; it is trusted when green, red and infrared heart rates agree within 2 bpm and the infrared pulse is at least 40% of her own median size. A night with too few trusted bursts gets no pulse-shape drift value and stays out of the drift baselines",
              ...classifierSteps,
              ...driftSteps,
            ].map((s, i) => (
              <li key={i} className="flex gap-3 text-[0.93rem]">
                <span className="tnum mt-[1px] flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[0.8rem] font-bold text-accent-strong">{i + 1}</span>
                <span>{s}</span>
              </li>
            ))}
            {!model ? <li className="text-muted">Loading the pipeline description…</li> : null}
          </ol>
          <p className="mt-3 text-[0.88rem] text-muted">
            See the beats on the <Link className="link" href="/patient/R-01">team wearer&apos;s page</Link> and the result on the{" "}
            <Link className="link" href="/model-card">model card</Link>.
          </p>
        </section>
      </div>

      {rv ? (
        <section id="validation" className="card scroll-mt-24 p-4 sm:p-6" data-testid="raw-validation">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="section-title">We processed the raw PPG ourselves and checked it against Sensor Bio&apos;s own numbers</h2>
              <p className="mt-1 max-w-[80ch] text-[0.92rem] text-muted">
                {rv.n_nights} nights from the team wearer. Each point is one night.
              </p>
            </div>
            <DataTag tag="Real band data" size="sm" />
          </div>
          <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,560px)_minmax(0,1fr)]">
            <div>
              <Scatter rv={rv} />
              <p className="mt-1 text-[0.86rem] text-muted">
                Points on the dashed line would be equal.{allHigher ? " Ours sits above it on every night." : ""}
                {worst ? ` The ringed point is ${fmtDateKey(worst.date)}, the night our pipeline had the weakest pulse to work with.` : ""}
              </p>
            </div>
            <div>
              <div className="grid grid-cols-3 gap-2">
                <MiniStat
                  big={hr?.mean_diff_bpm !== undefined ? `${hr.mean_diff_bpm > 0 ? "+" : ""}${hr.mean_diff_bpm} bpm` : "–"}
                  label="mean difference, ours minus Sensor Bio"
                  sub={`heart rate, ${hr?.n ?? "n/a"} nights${
                    hr?.mean_abs_diff_without_worst_bpm !== undefined && worst ? `; ${hr.mean_abs_diff_without_worst_bpm} without ${fmtDateKey(worst.date)}` : ""
                  }`}
                />
                <MiniStat big={hr?.spearman !== undefined ? String(hr.spearman) : "–"} label="rank correlation, heart rate" sub={`Spearman. ${hr?.n ?? "n/a"} nights, one person: direction only`} />
                <MiniStat
                  big={rv.oxygen?.spearman !== undefined ? String(rv.oxygen.spearman) : "–"}
                  label="rank agreement, lower R with higher Sensor Bio SpO2"
                  sub={`Spearman. ${rv.oxygen?.n ?? "n/a"} nights, one person: direction only`}
                />
              </div>
              <p className="tnum mt-3 text-[0.95rem]" data-testid="hr-honest">
                {allHigher ? "Ours reads higher on every night. " : ""}
                {worst && hr?.range_without_worst_bpm ? (
                  <>
                    {hrPairs.length - 1} of {hrPairs.length} nights differ by {hr.range_without_worst_bpm[0]} to {hr.range_without_worst_bpm[1]} bpm.{" "}
                    <strong>
                      One night ({fmtDateKey(worst.date)}) differs by {worst.diff_bpm} bpm.
                    </strong>{" "}
                    {typeof worst.pulse_amplitude_pct === "number" && typeof worst.median_pulse_amplitude_pct === "number"
                      ? `On that night the infrared pulse amplitude was ${worst.pulse_amplitude_pct}% of raw counts against a median of ${worst.median_pulse_amplitude_pct}%, so the band was probably loose and our beat detection had little signal. `
                      : ""}
                  </>
                ) : null}
                Why ours reads higher on the other nights is not established.
              </p>
              <p className="mt-2 text-[0.88rem] text-muted">{hr?.note}</p>
              <p className="mt-1 text-[0.88rem] text-muted">{rv.oxygen?.note} No confidence interval is computed for either correlation.</p>
            </div>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="table-hb tnum min-w-[760px] [&_th]:!whitespace-normal" data-testid="raw-validation-table">
              <thead>
                <tr>
                  <th>Night</th>
                  <th>Heart rate, ours</th>
                  <th>Heart rate, API</th>
                  <th>Difference</th>
                  <th>IR pulse amplitude</th>
                  <th className="min-w-[14rem]">Red/IR ratio R, ours (uncalibrated; lower R goes with higher oxygen)</th>
                  <th>Blood oxygen, API</th>
                </tr>
              </thead>
              <tbody>
                {(rv.pairs ?? []).map((p) => {
                  const isWorst = worst?.date === p.date;
                  const diff = typeof p.raw_hr === "number" && typeof p.api_hr === "number" ? p.raw_hr - p.api_hr : null;
                  return (
                    <tr key={p.date} className={isWorst ? "bg-surface-2 font-bold" : ""} data-worst={isWorst ? "true" : undefined}>
                      <td className="whitespace-nowrap">
                        {fmtDateKey(p.date)}
                        {isWorst ? <span className="ml-2 rounded-md border-[1.5px] border-ink px-1.5 py-[1px] text-[0.74rem]">weak signal: band probably loose</span> : null}
                      </td>
                      <td>{fmtFixed(p.raw_hr, 1)}</td>
                      <td>{fmtFixed(p.api_hr, 1)}</td>
                      <td>{diff === null ? "n/a" : `${diff > 0 ? "+" : ""}${diff.toFixed(1)}`}</td>
                      <td>{typeof p.pulse_amplitude_pct === "number" ? `${p.pulse_amplitude_pct}%` : "n/a"}</td>
                      <td>{fmtFixed(p.raw_r_ratio, 3)}</td>
                      <td>{fmtFixed(p.api_spo2, 1)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      <Fold id="recovery" title="Recovery score check" sub="Our deviation score against Sensor Bio's own recovery score: a sanity check, not a validation.">
      {index?.recovery_agreement ? (
        <section className="card p-4 sm:p-6" data-testid="recovery-agreement">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="eyebrow">A sanity check, not a validation</div>
              <h2 className="section-title mt-1">Does the engine contradict Sensor Bio&apos;s recovery score?</h2>
            </div>
            <DataTag tag="Real band data" />
          </div>
          <p className="mt-2 max-w-[90ch] text-[0.98rem]">{index.recovery_agreement.note}</p>
          <p className="tnum mt-1 text-[0.92rem] text-muted" data-testid="recovery-within">
            {index.recovery_agreement.n_nights} real nights across the bands in the ward. Recovery score from /v1/scores.{" "}
            {within.length ? (
              <strong className="text-ink-2">
                Within each person: median {signed(index.recovery_agreement.within_person_median ?? medianOf(within))}, range{" "}
                {signed(Math.min(...within))} to {signed(Math.max(...within))}, {within.length} people.
              </strong>
            ) : null}{" "}
            {within.length
              ? "Pooling mixes differences between people with change within a person, so the within-person figure is the one to read; the pooled one is shown beside it."
              : ""}
          </p>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-4">
            {(["0", "1", "2"] as const).map((lv) => {
              const row = index.recovery_agreement?.median_recovery_by_level?.[lv];
              if (!row) return null;
              return (
                <div key={lv} className="rounded-xl border border-hairline bg-surface p-3">
                  <LevelChip level={Number(lv) as 0 | 1 | 2} size="sm" />
                  <div className="tnum mt-2 text-[2rem] font-bold leading-none">{row.median_recovery}</div>
                  <div className="mt-1 text-[0.88rem] font-bold">median Sensor Bio recovery</div>
                  <div className="tnum text-[0.82rem] text-muted">{row.nights} nights at this level</div>
                </div>
              );
            })}
            <div className="rounded-xl border border-hairline bg-surface p-3">
              <div className="eyebrow">Rank correlation</div>
              <div className="tnum mt-2 text-[2rem] font-bold leading-none">{index.recovery_agreement.spearman}</div>
              <div className="mt-1 text-[0.88rem] font-bold">our score vs recovery, pooled</div>
              <div className="tnum text-[0.82rem] text-muted">
                Spearman; negative means the engine tends to flag the nights recovery scores low
                {within.length ? `. Within each person the median is ${signed(index.recovery_agreement.within_person_median ?? medianOf(within))}` : ""}
              </div>
            </div>
          </div>
          <RecoveryPair />
        </section>
      ) : null}
      </Fold>

      <Fold id="daytime" title="Daytime pulse size" sub="Green pulse amplitude through the day from raw PPG: what the bleeding pattern would watch.">
        <DaytimeAmplitude />
      </Fold>

      <Fold id="coverage" title="Coverage per band" sub="Nights and signals synced for each real band in the ward.">
      <Section
        title="Coverage per band"
        sub={
          cov?.date_range
            ? `Sleep history found for each member between ${fmtDateKey(cov.date_range[0])} and ${fmtDateKey(cov.date_range[1])}. Pseudonyms only: names and emails are dropped at ingestion.`
            : "Pseudonyms only."
        }
      >
        <div className="overflow-x-auto">
          <table className="table-hb tnum min-w-[640px]">
            <thead>
              <tr>
                <th>Band</th>
                <th>Sleep sessions</th>
                <th>Main nights</th>
                <th>Nights with heart rate, HRV and breathing</th>
                <th>First night</th>
                <th>Last night</th>
                <th>Median hours</th>
                <th>In the ward</th>
              </tr>
            </thead>
            <tbody>
              {(cov?.rows ?? []).map((r, i) => {
                const pseudo = typeof r.patient === "string" && /^[A-Z]-\d+$/.test(r.patient) ? r.patient : null;
                return (
                  <tr key={i}>
                    <td className="font-bold">{pseudo ? `Patient ${pseudo}` : "Pseudonym withheld"}</td>
                    <td>{r.sleep_sessions ?? "n/a"}</td>
                    <td>{r.main_nights ?? "n/a"}</td>
                    <td>{r.nights_with_hr_hrv_resp ?? "n/a"}</td>
                    <td>{r.first_night ? fmtDateKey(r.first_night) : "n/a"}</td>
                    <td>{r.last_night ? fmtDateKey(r.last_night) : "n/a"}</td>
                    <td>{r.median_hours ?? "n/a"}</td>
                    <td>{pseudo && wardIds.has(pseudo) ? <Link className="link" href={`/patient/${pseudo}`}>Yes</Link> : <span className="text-muted">No</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Section>
      </Fold>
    </DocPage>
  );
}

/** Two real nights where Sensor Bio's recovery score and the engine say different things, picked at
 * render time from the patient files: recovery in the bottom quartile while the engine stayed quiet,
 * and recovery above the median while the engine raised a watch. Shown only if both exist. */
function RecoveryPair() {
  const { data: patients } = useAllPatients();
  const rows: { p: Patient; n: Night; rec: number }[] = [];
  for (const p of patients ?? []) {
    if (p.source !== "real") continue;
    for (const n of p.nights) {
      const rec = n.sensorbio_scores?.recovery;
      if (typeof rec !== "number" || !n.result || n.result.grade === "unscored") continue;
      rows.push({ p, n, rec });
    }
  }
  if (rows.length < 8) return null;
  const sorted = rows.map((r) => r.rec).sort((a, b) => a - b);
  const q = (f: number) => sorted[Math.min(sorted.length - 1, Math.floor(f * (sorted.length - 1)))];
  const q1 = q(0.25);
  const median = q(0.5);
  const realUnits = (r: { n: Night }) => !/^\d+ signals? off baseline/i.test(r.n.result.detail ?? "");
  // low recovery, engine quiet: the lowest recovery score among fully quiet nights
  const lowQuiet = rows
    .filter((r) => r.rec <= q1 && r.n.result.level === 0)
    .sort((a, b) => Number(b.n.result.grade === "none") - Number(a.n.result.grade === "none") || a.rec - b.rec || b.n.t - a.n.t)[0];
  // recovery fine, engine watched: the highest recovery score among watch nights with a reason in real units
  const fineWatch = rows
    .filter((r) => r.rec > median && r.n.result.level === 1)
    .sort((a, b) => Number(realUnits(b)) - Number(realUnits(a)) || b.rec - a.rec || b.n.t - a.n.t)[0];
  if (!lowQuiet || !fineWatch) return null;
  const cell = (r: { p: Patient; n: Night; rec: number }, lead: string, tail: string) => (
    <div className="rounded-xl border border-hairline bg-surface-2 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="eyebrow">{lead}</div>
        <DataTag tag="Real band data" size="sm" />
      </div>
      <div className="tnum mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
        <Link className="link text-[1.02rem] font-bold" href={`/patient/${r.p.id}`}>
          {r.p.display}
        </Link>
        <span className="text-[0.92rem] text-muted">night of {fmtDateKey(r.n.date)}</span>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
        <div>
          <div className="tnum text-[1.7rem] font-bold leading-none">{r.rec}</div>
          <div className="text-[0.8rem] text-muted">Sensor Bio recovery</div>
        </div>
        <div>
          <LevelChip level={r.n.result.level} size="sm" />
          <div className="mt-1 text-[0.8rem] text-muted">the engine</div>
        </div>
      </div>
      <p className="tnum mt-2 text-[0.95rem] leading-snug">
        <strong>Engine&apos;s reason:</strong> {realUnits(r) ? r.n.result.detail : r.n.result.level_reason}
      </p>
      <p className="mt-1 text-[0.86rem] leading-snug text-muted">{tail}</p>
    </div>
  );
  return (
    <div className="mt-5" data-testid="recovery-pair">
      <h3 className="font-title text-[1.2rem] font-medium leading-tight">Where the two differ, and why</h3>
      <p className="tnum mt-1 max-w-[90ch] text-[0.9rem] text-muted">
        Chosen by a fixed rule, not by hand, from all {rows.length} scored real nights with a recovery score. First card: among nights
        with recovery in the bottom quarter (at or under {q1}) where the engine took no action, the one with the lowest recovery score,
        preferring nights where no signal moved at all. Second card: among nights with recovery above the median ({median}) where the
        engine raised a watch, the one with the highest recovery score, preferring nights whose reason is written in real units. Ties go to the later night. A layer on top of the recovery
        score, not a rival to it.
      </p>
      <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
        {cell(lowQuiet, "Recovery low, engine quiet", "Recovery asks how ready she is for the day. The engine asks whether several signals left her own range together; on this night they did not.")}
        {cell(fineWatch, "Recovery fine, engine watching", "A watch is shown to the clinician only; she is not alerted. It needs a second night before her phone asks anything.")}
      </div>
    </div>
  );
}

const signed = (v: number) => `${v > 0 ? "+" : v < 0 ? "\u2212" : ""}${Math.abs(v).toFixed(2)}`;
function medianOf(xs: number[]): number {
  const a = [...xs].sort((x, y) => x - y);
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

function Stat({ big, label, sub, small = false }: { big: string; label: string; sub?: string; small?: boolean }) {
  return (
    <div className="card p-4">
      <div className={`tnum font-title font-medium leading-none ${small ? "text-[1.45rem]" : "text-[2rem]"}`}>{big}</div>
      <div className="mt-1.5 text-[0.92rem] font-bold leading-tight">{label}</div>
      {sub ? <div className="tnum text-[0.8rem] leading-tight text-muted">{sub}</div> : null}
    </div>
  );
}

function MiniStat({ big, label, sub }: { big: string; label: string; sub?: string }) {
  return (
    <div className="rounded-xl border border-hairline bg-surface-2 p-2.5">
      <div className="tnum text-[1.25rem] font-bold leading-none">{big}</div>
      <div className="mt-1 text-[0.8rem] font-bold leading-tight">{label}</div>
      {sub ? <div className="tnum text-[0.76rem] leading-tight text-muted">{sub}</div> : null}
    </div>
  );
}
