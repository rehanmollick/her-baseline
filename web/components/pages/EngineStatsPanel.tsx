"use client";

import { useMemo } from "react";
import { DataTag } from "@/components/ui/DataTag";
import { LevelChip } from "@/components/ui/LevelChip";
import { countNights } from "@/lib/derive";
import { useAllPatients, useEngineStats, useSensitivity } from "@/lib/hooks";
import type { EngineStats, SensitivitySweep } from "@/lib/types";

function pct(v: number | undefined): string {
  return v === undefined ? "n/a" : `${(v * 100).toFixed(v > 0 && v < 0.01 ? 2 : 1)}%`;
}

/** The one healthy simulated cohort every page quotes. */
export interface HealthyCohort {
  patients: number | null;
  nights: number;
  nightsEach: number | null;
  checkin: number;
  watch: number;
  checkinRate: number;
  watchRate: number;
  /** Only known when engine_stats.json describes the same cohort. */
  singleIgnored: number | null;
  patientsWithAnyCheckin: number | null;
  note: string | null;
  /** False while the two files describe different runs (one is being regenerated). */
  consistent: boolean;
  /** "200 healthy simulated patients, 22 scored nights each" */
  label: string;
}

/** engine_stats.json and sensitivity.json both score healthy simulated patients. They are meant to be
 * the same cohort; if they disagree (one file is older), the shipped row of sensitivity.json wins for
 * every number, so the dial and the panels can never show two different rates. */
export function healthyCohort(stats: EngineStats | null, sweep: SensitivitySweep | null): HealthyCohort | null {
  const h = stats?.healthy_simulated;
  const row = sweep?.rows.find((r) => r.shipped)?.healthy_simulated;
  if (!row && !h) return null;
  const same = Boolean(row && h && row.nights === h.nights_scored && row.checkin === h.checkin_nights && row.watch === h.watch_nights);
  let c: Omit<HealthyCohort, "label" | "nightsEach">;
  if (row) {
    const patients = row.patients ?? row.simulated_healthy_patients ?? sweep?.healthy_simulated_patients ?? (same ? (h?.simulated_healthy_patients ?? null) : null);
    c = {
      patients,
      nights: row.nights,
      checkin: row.checkin,
      watch: row.watch,
      checkinRate: row.nights ? row.checkin / row.nights : 0,
      watchRate: row.nights ? row.watch / row.nights : 0,
      singleIgnored: row.single_signal_nights_ignored ?? (same ? (h?.single_signal_nights_ignored ?? null) : null),
      patientsWithAnyCheckin: row.patients_with_any_false_checkin ?? (same ? (h?.patients_with_any_false_checkin ?? null) : null),
      note: h?.note ?? null,
      consistent: same || !h,
    };
  } else {
    const nights = h?.nights_scored ?? 0;
    c = {
      patients: h?.simulated_healthy_patients ?? null,
      nights,
      checkin: h?.checkin_nights ?? 0,
      watch: h?.watch_nights ?? 0,
      checkinRate: nights ? (h?.checkin_nights ?? 0) / nights : 0,
      watchRate: nights ? (h?.watch_nights ?? 0) / nights : 0,
      singleIgnored: h?.single_signal_nights_ignored ?? null,
      patientsWithAnyCheckin: h?.patients_with_any_false_checkin ?? null,
      note: h?.note ?? null,
      consistent: true,
    };
  }
  const nightsEach = c.patients ? Math.round(c.nights / c.patients) : null;
  const label = c.patients
    ? `${c.patients.toLocaleString("en-US")} healthy simulated patients, ${nightsEach} scored nights each`
    : `${c.nights.toLocaleString("en-US")} scored nights of healthy simulated patients`;
  return { ...c, nightsEach, label };
}

export function useHealthyCohort(): { cohort: HealthyCohort | null; ready: boolean } {
  const stats = useEngineStats();
  const sweep = useSensitivity();
  const ready = !stats.loading && !sweep.loading;
  return { cohort: ready ? healthyCohort(stats.data, sweep.data) : null, ready };
}

/** Measured false-alarm numbers on healthy simulated patients: the same cohort the dial shows. */
export function HealthySimPanel() {
  const { cohort: h, ready } = useHealthyCohort();
  if (ready && !h) return null;
  return (
    <section className="card p-4 sm:p-6" data-testid="healthy-sim">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="eyebrow">Second, a simulation: healthy patients only</div>
          <h2 className="section-title mt-1">How often does it bother a simulated patient who is well?</h2>
          {h ? (
            <p className="tnum mt-1 text-[0.95rem] text-ink-2" data-testid="healthy-cohort">
              One cohort for every simulated number on this page, the dial included: <strong>{h.label}</strong>.
            </p>
          ) : null}
        </div>
        <DataTag tag="Simulated" size="sm" />
      </div>
      {h ? (
        <>
          <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
            <Num big={pct(h.checkinRate)} label="of healthy nights ended in a check-in" sub={`${h.checkin} of ${h.nights} nights`} chip={2} />
            <Num big={pct(h.watchRate)} label="of healthy nights were a watch" sub={`${h.watch} of ${h.nights} nights; clinician only, she is not alerted`} chip={1} />
            {h.singleIgnored !== null ? <Num big={String(h.singleIgnored)} label="single-signal nights ignored" sub={`of ${h.nights} nights scored`} /> : null}
            {h.patientsWithAnyCheckin !== null && h.patients ? (
              <Num big={`${h.patientsWithAnyCheckin} of ${h.patients}`} label="healthy patients got any check-in" sub="over the whole simulated period" />
            ) : null}
          </div>
          <p className="mt-3 max-w-[90ch] text-[0.88rem] text-muted">
            {h.note ? `${h.note} ` : ""}One healthy sleeper&apos;s night-to-night noise is the noise model here, so quote the real-band numbers above, not these.
          </p>
        </>
      ) : (
        <p className="mt-3 text-muted">Loading…</p>
      )}
    </section>
  );
}

/** Real bands against healthy simulations, side by side: the simulated false-alarm rate is lower
 * than real life, and this says so with both numbers. Real counts come from the nightly results in
 * the patient files; simulated ones from engine_stats.json. */
export function FalseAlarmComparison() {
  const { data: patients } = useAllPatients();
  const real = useMemo(() => (patients ? countNights(patients.filter((p) => p.source === "real")) : null), [patients]);
  const { cohort: h } = useHealthyCohort();
  const realRate = real && real.nights ? real.checkin / real.nights : undefined;
  const realWatch = real && real.nights ? real.watch / real.nights : undefined;
  const times = realRate !== undefined && h?.checkinRate ? Math.round(realRate / h.checkinRate) : null;
  return (
    <section className="card p-4 sm:p-6" data-testid="false-alarm-comparison">
      <h2 className="section-title">Simulated false-alarm rates are lower than real life</h2>
      <p className="mt-1 max-w-[80ch] text-[0.92rem] text-muted">
        Share of nights that ended in a check-in or a watch, on the real bands and on healthy simulated patients.
        Quote the real one.
      </p>
      <div className="mt-3 overflow-x-auto">
        <table className="table-hb tnum min-w-[560px]">
          <thead>
            <tr>
              <th>Where</th>
              <th>Nights scored</th>
              <th>Ended in a check-in</th>
              <th>Were a watch (clinician only)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <DataTag tag="Real band data" size="sm" />
                <div className="mt-1 text-[0.86rem] text-muted">{real ? `${real.people} people in a hackathon fortnight` : "Loading…"}</div>
              </td>
              <td className="text-[1.05rem] font-bold">{real?.nights ?? "–"}</td>
              <td>
                <span className="text-[1.05rem] font-bold">{pct(realRate)}</span>
                <span className="text-muted"> · {real ? `${real.checkin} nights` : ""}</span>
              </td>
              <td>
                <span className="text-[1.05rem] font-bold">{pct(realWatch)}</span>
                <span className="text-muted"> · {real ? `${real.watch} nights` : ""}</span>
              </td>
            </tr>
            <tr>
              <td>
                <DataTag tag="Simulated" size="sm" />
                <div className="mt-1 text-[0.86rem] text-muted">{h ? (h.patients ? `${h.patients} healthy simulated patients` : "healthy simulated patients") : "Loading…"}</div>
              </td>
              <td className="text-[1.05rem] font-bold">{h?.nights.toLocaleString("en-US") ?? "–"}</td>
              <td>
                <span className="text-[1.05rem] font-bold">{pct(h?.checkinRate)}</span>
                <span className="text-muted"> · {h ? `${h.checkin} nights` : ""}</span>
              </td>
              <td>
                <span className="text-[1.05rem] font-bold">{pct(h?.watchRate)}</span>
                <span className="text-muted"> · {h ? `${h.watch} nights` : ""}</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="mt-3 max-w-[90ch] text-[0.88rem] text-muted">
        {times && times > 1 ? `On the real bands the check-in rate is about ${times} times the simulated one. ` : ""}
        {h?.note ?? ""} The simulated patients inherit one person&apos;s night-to-night noise. The real wearers are not postpartum patients, so neither number is a postpartum false-alarm rate.
      </p>
    </section>
  );
}

function Num({ big, label, sub, chip }: { big: string; label: string; sub: string; chip?: number }) {
  return (
    <div className="rounded-xl border border-hairline bg-surface-2 p-3">
      <div className="tnum font-title text-[2.2rem] font-medium leading-none">{big}</div>
      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[0.92rem] font-bold leading-tight">
        {label}
        {chip !== undefined ? <LevelChip level={chip} size="sm" className="!text-[0.72rem]" /> : null}
      </div>
      <div className="tnum text-[0.8rem] leading-tight text-muted">{sub}</div>
    </div>
  );
}

const CONDITION_LABEL: Record<string, string> = {
  infection: "Infection pattern",
  hypertensive: "Hypertensive pattern",
  hemorrhage: "Blood loss pattern",
  heart_failure: "Heart strain trend",
};

/** Detection against our own simulations, across random seeds (engine_stats.json). */
export function ConditionRunsPanel() {
  const { data, error } = useEngineStats();
  const rows = data?.simulated_conditions;
  if (error || (data && !rows?.length)) return null;
  return (
    <section className="card p-4 sm:p-6" data-testid="condition-runs">
      <h2 className="section-title">Measured against our own simulations</h2>
      <p className="mt-1 max-w-[80ch] text-[0.92rem] text-muted">
        {rows?.[0]?.note ?? "Same injected trajectory, different random seeds."}
      </p>
      {rows ? (
        <div className="mt-3 overflow-x-auto">
          <table className="table-hb tnum min-w-[640px]">
            <thead>
              <tr>
                <th>Simulated patient</th>
                <th>Pattern injected</th>
                <th>Runs</th>
                <th>Reached a check-in</th>
                <th>First check-in named the pattern</th>
                <th>Median hours, onset to check-in</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.patient}>
                  <td className="font-bold">Patient {r.patient}</td>
                  <td>{CONDITION_LABEL[r.condition] ?? r.condition}</td>
                  <td>{r.runs}</td>
                  <td>
                    {r.reached_checkin} of {r.runs}
                  </td>
                  <td>
                    {r.first_checkin_named_the_pattern} of {r.runs}
                  </td>
                  <td>{r.median_hours_from_onset_to_checkin}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="mt-3 text-muted">Loading…</p>
      )}
      <p className="mt-3 max-w-[90ch] text-[0.88rem] text-muted">
        Where the first check-in rarely names the pattern, the engine first asks general questions and only later
        asks the targeted ones, once the trend is long enough to recognise. That delay is real and is shown here as
        measured.
      </p>
    </section>
  );
}
