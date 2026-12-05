"use client";

import Link from "next/link";
import { DaytimeAmplitude } from "@/components/pages/DaytimeAmplitude";
import { DataTag } from "@/components/ui/DataTag";
import { LevelChip } from "@/components/ui/LevelChip";
import { DocPage, Section } from "@/components/ui/DocPage";
import { usePulseDriftFact } from "@/components/pages/PulseDriftFact";
import { fmtDateKey, fmtFixed } from "@/lib/format";
import { useIndex, usePulseModel, useUsage } from "@/lib/hooks";
import type { RawValidation } from "@/lib/types";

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
  ["Raw PPG: green, red, infrared at 50 Hz", "Raw export", "Beat detection, personal pulse-shape drift (the blood pressure check prompt), relative oxygen index, pulse amplitude"],
  ["Accelerometer at 50 Hz", "Raw export", "Finds still periods so only clean PPG is used"],
  ["Heart rate and breathing through the day", "/v1/biometrics", "Continuous trace, fast daytime pattern"],
  ["Steps", "/v1/steps", "Activity trend"],
];

function fmtBytes(b?: number): string {
  if (!b && b !== 0) return "n/a";
  if (b > 1e6) return `${(b / 1e6).toFixed(1)} MB`;
  if (b > 1e3) return `${(b / 1e3).toFixed(1)} kB`;
  return `${b} B`;
}

function Scatter({ rv }: { rv: RawValidation }) {
  const pairs = (rv.pairs ?? []).filter((p) => typeof p.raw_hr === "number" && typeof p.api_hr === "number") as { date: string; raw_hr: number; api_hr: number }[];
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
      {pairs.map((p) => (
        <circle key={p.date} cx={sc(p.api_hr)} cy={S - sc(p.raw_hr)} r={6.5} fill="#0e5a54" fillOpacity={0.85} stroke="#fff" strokeWidth={1.5}>
          <title>{`${p.date}: raw ${p.raw_hr}, API ${p.api_hr}`}</title>
        </circle>
      ))}
      <text x={(pad + S - 12) / 2} y={S - 8} fontSize="13" textAnchor="middle" fill="#14211e" fontWeight={700}>
        Sensor Bio /v1/sleep heart rate (bpm)
      </text>
      <text transform={`translate(14 ${(S - pad) / 2 + 6}) rotate(-90)`} fontSize="13" textAnchor="middle" fill="#14211e" fontWeight={700}>
        Ours, from raw PPG (bpm)
      </text>
      <text x={sc(hi) - 4} y={S - sc(hi) + 16} fontSize="10" textAnchor="end" fill="#55635f">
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
  const ba = model?.band_application;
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

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat big={usage ? totalCalls.toLocaleString("en-US") : "–"} label="API calls so far, across every sync" sub={`cumulative; ${endpoints.length} endpoints, over ${usage?.http_version ?? "HTTP/2"}`} />
        <Stat big={cov?.members !== undefined ? String(cov.members) : "–"} label="bands in the organization" sub={cov?.members_with_5_plus_nights !== undefined ? `${cov.members_with_5_plus_nights} with 5 or more nights` : ""} />
        <Stat big={index ? String(index.patients.filter((p) => p.source === "real").length) : "–"} label="real bands in the ward" sub="best covered, shown under pseudonyms" />
        <Stat big={usage?.last_sync ? new Date(usage.last_sync).toLocaleString("en-US", { timeZone: "America/Chicago", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "–"} label="last sync, Central time" sub="cached locally; the demo runs offline" />
      </div>

      <section className="card p-4 sm:p-6" data-testid="endpoints">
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
          <h2 className="section-title">Raw PPG pipeline</h2>
          <p className="mt-1 text-[0.92rem] text-muted">What happens to the 50 Hz signal from the band, step by step.</p>
          <ol className="mt-3 space-y-2">
            {[...steps.slice(0, 2), ...pre, ...classifierSteps, ...driftSteps].map((s, i) => (
              <li key={i} className="flex gap-3 text-[0.93rem]">
                <span className="tnum mt-[1px] flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[0.78rem] font-bold text-accent-strong">{i + 1}</span>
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
        <section className="card p-4 sm:p-6" data-testid="raw-validation">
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
                Points on the dashed line would be equal.
                {(rv.pairs ?? []).every((p) => typeof p.raw_hr !== "number" || typeof p.api_hr !== "number" || p.raw_hr > p.api_hr)
                  ? " Ours sits above it on every night."
                  : ""}
              </p>
            </div>
            <div>
              <div className="grid grid-cols-3 gap-2">
                <MiniStat big={rv.heart_rate?.mean_diff_bpm !== undefined ? `${rv.heart_rate.mean_diff_bpm > 0 ? "+" : ""}${rv.heart_rate.mean_diff_bpm} bpm` : "–"} label="mean difference, ours minus Sensor Bio" sub={`heart rate, ${rv.heart_rate?.n ?? "n/a"} nights`} />
                <MiniStat big={rv.heart_rate?.spearman !== undefined ? String(rv.heart_rate.spearman) : "–"} label="rank correlation, heart rate" sub="Spearman" />
                <MiniStat big={rv.oxygen?.spearman !== undefined ? String(rv.oxygen.spearman) : "–"} label="rank correlation, oxygen index" sub={`Spearman, ${rv.oxygen?.n ?? "n/a"} nights`} />
              </div>
              {rv.heart_rate?.mean_diff_bpm !== undefined && rv.heart_rate.mean_diff_bpm === rv.heart_rate.mean_abs_diff_bpm ? (
                <p className="mt-3 text-[0.92rem]">
                  The mean difference equals the mean absolute difference ({rv.heart_rate.mean_abs_diff_bpm} bpm), so this is a
                  consistent offset, not scatter: ours uses still bursts only and reads slightly higher on every night.
                </p>
              ) : null}
              <p className="mt-3 text-[0.88rem] text-muted">{rv.heart_rate?.note}</p>
              <p className="mt-1 text-[0.88rem] text-muted">{rv.oxygen?.note}</p>
              <div className="mt-3 max-h-[15rem] overflow-auto">
                <table className="table-hb tnum">
                  <thead>
                    <tr>
                      <th>Night</th>
                      <th>Heart rate, ours</th>
                      <th>Heart rate, API</th>
                      <th>Oxygen index, ours</th>
                      <th>Blood oxygen, API</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(rv.pairs ?? []).map((p) => (
                      <tr key={p.date}>
                        <td>{fmtDateKey(p.date)}</td>
                        <td>{fmtFixed(p.raw_hr, 1)}</td>
                        <td>{fmtFixed(p.api_hr, 1)}</td>
                        <td>{fmtFixed(p.raw_oxygen_index, 1)}</td>
                        <td>{fmtFixed(p.api_spo2, 1)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {index?.recovery_agreement ? (
        <section className="card p-4 sm:p-6" data-testid="recovery-agreement">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <h2 className="section-title">Do our flags agree with Sensor Bio&apos;s recovery score?</h2>
            <DataTag tag="Real band data" />
          </div>
          <p className="mt-1 text-[0.92rem] text-muted">
            {index.recovery_agreement.n_nights} real nights across the bands in the ward. Recovery score from /v1/scores.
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
              <div className="mt-1 text-[0.88rem] font-bold">our score vs recovery</div>
              <div className="text-[0.82rem] text-muted">Spearman; negative means we flag the nights recovery scores low</div>
            </div>
          </div>
          <p className="mt-3 max-w-[90ch] text-[0.92rem] text-muted">{index.recovery_agreement.note}</p>
        </section>
      ) : null}

      <DaytimeAmplitude />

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
    </DocPage>
  );
}

function Stat({ big, label, sub }: { big: string; label: string; sub?: string }) {
  return (
    <div className="card p-4">
      <div className="tnum font-title text-[2rem] font-medium leading-none">{big}</div>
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
      {sub ? <div className="tnum text-[0.74rem] leading-tight text-muted">{sub}</div> : null}
    </div>
  );
}
