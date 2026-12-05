"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { HybridDetection } from "@/components/pages/HybridDetection";
import { SensitivityDial } from "@/components/pages/SensitivityDial";
import { ThresholdComparison } from "@/components/pages/ThresholdComparison";
import { DataTag } from "@/components/ui/DataTag";
import { LevelChip } from "@/components/ui/LevelChip";
import { countNights, whyNotFlagged } from "@/lib/derive";
import { capitalize, fmtDateKey, fmtDuration } from "@/lib/format";
import { useAllPatients } from "@/lib/hooks";
import type { Night, Patient, SignalResult } from "@/lib/types";
import { HealthySimPanel, useHealthyCohort } from "@/components/pages/EngineStatsPanel";
import { useEngineStats } from "@/lib/hooks";
import { LoadError } from "./Ward";

type Filter = "real" | "simulated" | "all";

interface QuietNight {
  patient: Patient;
  night: Night;
  /** "single": one signal moved alone. "stepped": stepped down one grade for low confidence. */
  kind: "single" | "stepped";
  signal: SignalResult | null;
}

/** Where the dot sits against her usual range. z is signed so that right means "worse". */
function RangeDot({ s }: { s: SignalResult }) {
  const W = 170;
  const mid = W / 2;
  const half = 26;
  const z = Math.max(-4.5, Math.min(4.5, s.z));
  const px = mid + (z / 4.5) * (W / 2 - 10);
  return (
    <svg width={W} height={36} role="img" aria-label={`${s.label} against her usual range`} className="block">
      <line x1={4} x2={W - 4} y1={14} y2={14} stroke="#d9dfdc" strokeWidth={2} strokeLinecap="round" />
      <rect x={mid - half} y={7} width={half * 2} height={14} rx={4} fill="#cfe3e0" />
      <circle cx={px} cy={14} r={6} fill="#fff" stroke="#14211e" strokeWidth={2.2} />
      <text x={mid} y={34} fontSize="12" textAnchor="middle" fill="#55635f">
        usual range
      </text>
    </svg>
  );
}

function pctOf(n: number, d: number): string {
  return d > 0 ? `${((n / d) * 100).toFixed(1)}%` : "n/a";
}

/** "short sleep (3.5 h)" in the engine's reasons is asleep time; print it the same way as the row. */
function plainReason(reason: string, asleepHours: number): string {
  return reason.startsWith("short sleep") ? `short sleep (${fmtDuration(asleepHours)} asleep)` : reason;
}

export function Quiet() {
  const { data: patients, error } = useAllPatients();
  const { data: stats } = useEngineStats();
  const { cohort: sim } = useHealthyCohort();
  const [filter, setFilter] = useState<Filter>("real");

  // The headline is always the real bands: counted from the nightly results in the patient files.
  const real = useMemo(() => (patients ? countNights(patients.filter((p) => p.source === "real")) : null), [patients]);
  // which real nights a live system could have scored (earlier nights only) and which needed hindsight
  const split = useMemo(() => {
    if (!patients) return null;
    const out = { causal: { n: 0, ask: 0, watch: 0 }, loo: { n: 0, ask: 0, watch: 0 } };
    for (const p of patients.filter((x) => x.source === "real")) {
      for (const e of p.timeline) {
        if (e.kind !== "night" || e.grade === "unscored") continue;
        const night = p.nights.find((n) => n.date === e.date);
        const k = night?.result?.baseline_mode === "loo" ? "loo" : "causal";
        out[k].n += 1;
        if (e.level >= 2) out[k].ask += 1;
        else if (e.level === 1) out[k].watch += 1;
      }
    }
    return out;
  }, [patients]);

  const view = useMemo(() => {
    const ps = (patients ?? []).filter((p) => filter === "all" || p.source === filter);
    const rows: QuietNight[] = [];
    for (const p of ps) {
      for (const n of p.nights) {
        const r = n.result;
        if (!r || r.grade === "unscored") continue;
        const stepped = Boolean(r.downgraded_from);
        if (stepped || (r.grade === "single" && r.level === 0)) {
          const key = r.moved?.[0];
          const sig = r.signals.find((s) => s.key === key) ?? [...r.signals].sort((a, b) => b.z - a.z)[0] ?? null;
          rows.push({ patient: p, night: n, kind: stepped ? "stepped" : "single", signal: sig });
        }
      }
    }
    rows.sort((a, b) => b.night.t - a.night.t || a.patient.id.localeCompare(b.patient.id));
    return { rows, counts: countNights(ps) };
  }, [patients, filter]);

  if (error) return <LoadError message={error} />;
  const ready = Boolean(patients);
  const realRate = real && real.nights ? real.checkin / real.nights : null;
  const times = realRate !== null && sim?.checkinRate ? Math.round(realRate / sim.checkinRate) : null;

  return (
    <main className="mx-auto max-w-[1500px] px-3 pb-12 pt-6 sm:px-6 sm:pt-8">
      <div>
        <div className="eyebrow">The false-alarm answer</div>
        <h1 className="page-title mt-1">Quiet by design</h1>
        <p className="mt-2 max-w-[70ch] text-[1.08rem] text-ink-2">
          One signal moving on its own never raises a level. Real numbers first, then the simulation, then every night
          the engine saw something and chose to stay quiet, with the reason and what would have changed its mind.
        </p>
      </div>

      <section className="card mt-5 mb-5 border-l-[6px] border-l-ink p-4 sm:p-6" data-testid="quiet-headline">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="eyebrow">First, the real bands</div>
          <DataTag tag="Real band data" size="sm" />
        </div>
        <p className="mt-2 max-w-[46ch] font-title text-[1.55rem] font-medium leading-snug sm:text-[1.9rem]">
          {real ? (
            <>
              <span className="tnum">{real.checkin}</span> {real.checkin === 1 ? "check-in" : "check-ins"} and{" "}
              <span className="tnum">{real.watch}</span> {real.watch === 1 ? "watch" : "watches"} in{" "}
              <span className="tnum">{real.nights}</span> real nights, on <span className="tnum">{real.people}</span> people living
              through a hackathon fortnight.
            </>
          ) : (
            "Counting real nights…"
          )}
        </p>
        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-5">
          <Tile n={real?.checkin} label="check-in nights" sub={real ? `${pctOf(real.checkin, real.nights)} of nights; her phone asks` : ""} chip={2} />
          <Tile n={real?.watch} label="watch nights" sub={real ? `${pctOf(real.watch, real.nights)} of nights; clinician only, she is not alerted` : ""} chip={1} />
          <Tile n={real?.single} label="single-signal nights" sub="one signal moved alone; ignored by design" strong />
          <Tile
            n={real?.steppedDown}
            label="stepped down one grade"
            sub={real ? `for low confidence: ${real.steppedDownToQuiet} to no action, ${real.steppedDownToWatch} to a watch` : ""}
            strong
          />
          <Tile n={real?.quiet} label="nights nothing moved" sub={real ? `of ${real.nights} nights with a formed baseline` : ""} />
        </div>
        {split ? (
          <p className="tnum mt-3 max-w-[100ch] rounded-lg border border-hairline-strong bg-surface-2 px-3 py-2 text-[0.92rem]" data-testid="quiet-split">
            <strong>How these nights were scored.</strong> {split.causal.n} were scored the way a live system would, against earlier nights only:{" "}
            {split.causal.ask} check-ins and {split.causal.watch} watches. The other {split.loo.n} are each band&apos;s first nights, scored in hindsight
            against the nights around them because there was no earlier baseline yet: {split.loo.ask} check-ins and {split.loo.watch}{" "}
            {split.loo.watch === 1 ? "watch" : "watches"}. On the live-scorable nights alone the phone asked on {pctOf(split.causal.ask, split.causal.n)} and the
            clinician saw a watch on {pctOf(split.causal.watch, split.causal.n)}.
          </p>
        ) : null}
        <p className="mt-3 max-w-[100ch] text-[0.86rem] text-muted">
          Counted from the nightly results of the real bands in the ward. A watch is shown to the clinician only, so the
          wearer is asked something on check-in nights and on no others.
          {stats?.real_bands?.note ? ` ${stats.real_bands.note}` : ""}
          {times && times > 1 && sim ? ` The real check-in rate is about ${times} times the simulated one below: quote the real one.` : ""}
        </p>
      </section>

      <ThresholdComparison />

      <SensitivityDial />

      <HybridDetection />


      <div className="mt-5">
        <HealthySimPanel />
      </div>

      <div className="mt-7 flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
        <div>
          <h2 className="section-title">Every night it stayed quiet or stepped down, and why</h2>
          <p className="tnum mt-1 text-[0.9rem] text-muted">
            {ready
              ? `${view.rows.length} nights for this filter: ${view.counts.single} single-signal nights ignored, ${view.counts.steppedDown} stepped down one grade for low confidence.`
              : "Loading nights…"}
          </p>
        </div>
        <div role="group" aria-label="Filter by data source" className="flex flex-wrap gap-2">
          {(
            [
              ["real", "Real band data"],
              ["simulated", "Simulated"],
              ["all", "All"],
            ] as [Filter, string][]
          ).map(([k, l]) => (
            <button key={k} type="button" className="btn btn-sm" aria-pressed={filter === k} onClick={() => setFilter(k)} data-testid={`quiet-filter-${k}`}>
              {l}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-3 flex flex-col gap-1.5" data-testid="quiet-list">
        {view.rows.map(({ patient: p, night: n, kind, signal: s }) => {
          const r = n.result;
          const others = r.signals.filter((x) => x.key !== s?.key && x.z < 1).length;
          const whyNot = whyNotFlagged(r);
          const reasons = r.confidence.reasons.map((x) => plainReason(x, n.asleep_hours));
          return (
            <Link
              key={p.id + n.date}
              href={`/patient/${p.id}`}
              data-kind={kind}
              className="card grid grid-cols-1 items-center gap-x-5 gap-y-1.5 px-4 py-2.5 no-underline transition-shadow hover:shadow-[0_6px_24px_rgba(20,33,30,0.12)] md:grid-cols-[14.5rem_minmax(0,1fr)_170px_minmax(0,24rem)] md:px-5"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[1.02rem] font-bold">{p.display}</span>
                  <DataTag tag={p.tag} size="sm" />
                </div>
                <div className="tnum mt-0.5 text-[0.84rem] text-muted">
                  Night of {fmtDateKey(n.date)} · {fmtDuration(n.asleep_hours)} asleep
                </div>
              </div>
              <div className="min-w-0">
                <div className="eyebrow">{kind === "stepped" ? "Several signals moved, on a low-confidence night" : "The one signal that moved"}</div>
                <div className="tnum mt-0.5 text-[1.02rem] font-bold leading-snug">{kind === "stepped" ? r.detail : s ? capitalize(s.text) : r.detail}</div>
                {kind === "single" ? (
                  <div className="text-[0.84rem] text-muted">
                    {others} other signal{others === 1 ? "" : "s"} stayed in range
                  </div>
                ) : null}
              </div>
              <div className="hidden md:block">{s ? <RangeDot s={s} /> : null}</div>
              <div className="min-w-0">
                <div className="text-[0.92rem] font-bold leading-snug">
                  {kind === "stepped"
                    ? `Stepped down one grade for low confidence${reasons.length ? `: ${reasons.join("; ")}` : ""}.`
                    : "Ignored by design: one signal alone is not acted on."}
                </div>
                {whyNot ? (
                  <div className="mt-0.5 text-[0.86rem] leading-snug text-muted" data-testid="why-not">
                    {whyNot}
                  </div>
                ) : null}
              </div>
            </Link>
          );
        })}
        {ready && view.rows.length === 0 ? <div className="card p-8 text-muted">No ignored nights for this filter.</div> : null}
        {!ready ? <div className="card p-8 text-muted">Loading nights…</div> : null}
      </div>
    </main>
  );
}

function Tile({ n, label, sub, strong = false, chip }: { n: number | undefined; label: string; sub: string; strong?: boolean; chip?: number }) {
  return (
    <div className={`rounded-xl p-3 ${strong ? "border-2 border-ink" : "border border-hairline bg-surface-2"}`}>
      <div className="tnum font-title text-[2.4rem] font-medium leading-none">{n ?? "–"}</div>
      <div className="mt-1 flex flex-wrap items-center gap-2 text-[0.92rem] font-bold leading-tight">
        {label}
        {chip !== undefined ? <LevelChip level={chip} size="sm" className="!text-[0.72rem]" /> : null}
      </div>
      <div className="tnum text-[0.8rem] leading-tight text-muted">{sub}</div>
    </div>
  );
}
