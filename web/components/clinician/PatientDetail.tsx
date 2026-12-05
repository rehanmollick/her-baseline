"use client";

import Link from "next/link";
import { useMemo } from "react";
import { PpgViewer } from "@/components/charts/PpgViewer";
import { SignalChart } from "@/components/charts/SignalChart";
import { TraceChart } from "@/components/charts/TraceChart";
import { fmtRange } from "@/components/charts/util";
import { DataTag } from "@/components/ui/DataTag";
import { LevelChip } from "@/components/ui/LevelChip";
import { useClock, useLive } from "@/lib/clock";
import { buildDayCells, buildEvents, latestCare, latestEntry, latestNight, type PatientEvent } from "@/lib/derive";
import {
  capitalize,
  fmtDateKey,
  fmtDateTime,
  fmtDaysPostpartum,
  fmtRelative,
  fmtTime,
  levelColors,
  levelName,
  statusLabel,
} from "@/lib/format";
import { useIndex, usePatient } from "@/lib/hooks";
import { RULES, evaluateBp, shockIndex } from "@/lib/rules";
import { stateAt } from "@/lib/state";
import type { CuffResponse, Night, Patient, PatientState, SignalResult, TimelineEntry } from "@/lib/types";
import { LoadError } from "./Ward";

const PREECLAMPSIA_LINE =
  "Postpartum preeclampsia can appear days to weeks after birth, often after she has gone home. A raised reading at this stage should not wait for the six-week visit.";

export function PatientDetail({ id }: { id: string }) {
  const { data: patient, error } = usePatient(id);
  const { data: index } = useIndex();
  const clock = useClock();
  const live = useLive(id);

  const state = useMemo(
    () => (patient && clock.ready ? stateAt(patient, clock.t, live.responses) : null),
    [patient, clock.ready, clock.t, live.responses],
  );

  if (error) return <LoadError message={error} />;
  if (!patient || !state) {
    return (
      <main className="mx-auto max-w-[1500px] px-3 py-8 sm:px-6">
        <div className="card p-8 text-muted">Loading {id}…</div>
      </main>
    );
  }
  const t = clock.t;
  const entry = latestEntry(patient, t);
  const night = latestNight(patient, t);
  const simulated = patient.source === "simulated";

  return (
    <main className="mx-auto max-w-[1500px] px-3 pb-12 pt-5 sm:px-6" data-testid="patient-detail" data-level={state.level} data-status={state.status}>
      <Link href="/" className="link text-[0.9rem]">
        ‹ Back to the ward
      </Link>

      <Header patient={patient} state={state} t={t} />

      {patient.key_moments.length ? (
        <div className="mt-4 flex flex-wrap items-center gap-2" data-testid="key-moments">
          <span className="eyebrow mr-1">Jump to key moment</span>
          {patient.key_moments.map((k, i) => {
            const next = patient.key_moments[i + 1]?.t ?? Infinity;
            const current = t >= k.t && t < next;
            return (
              <button key={k.t} type="button" className="btn btn-sm" aria-pressed={current} onClick={() => clock.setT(k.t)} title={fmtDateTime(k.t)}>
                <span className="tnum text-muted">{i + 1}</span> {k.label}
              </button>
            );
          })}
        </div>
      ) : null}

      <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_25rem]">
        <WhyPanel patient={patient} night={night} entry={entry} t={t} pulseThreshold={index?.pulse_threshold} />
        <div className="flex flex-col gap-5">
          <ActionPanel patient={patient} state={state} night={night} t={t} />
          <div className="card flex items-center justify-between gap-4 p-4">
            <div className="flex items-center gap-3">
              <MiniPhone />
              <div className="leading-tight">
                <div className="font-bold">Her phone view</div>
                <div className="text-[0.86rem] text-muted">
                  {state.prompt ? "A check-in is waiting for her right now." : "What she sees at this moment."}
                </div>
              </div>
            </div>
            <Link href={`/mother?patient=${patient.id}`} className="btn btn-primary shrink-0" data-testid="open-phone">
              Open her phone view
            </Link>
          </div>
        </div>
      </div>

      <TimelinePanel patient={patient} t={t} live={live.responses} />

      <section className="card mt-5 p-4 sm:p-6" data-testid="signals-panel">
        <PanelHead
          title="Nightly signals against her own baseline"
          sub="Each night is compared with the range that is usual for this person, built from her previous nights. Nights after the demo clock are hidden."
          tag={patient.tag}
        />
        <div className="mt-4">
          <SignalChart patient={patient} t={t} pulseThreshold={index?.pulse_threshold} />
        </div>
        <Caption simulated={simulated} patient={patient} extra={patient.signals_available.includes("spo2") ? "Blood oxygen is an estimate from the band, not a clinical SpO2 measurement." : undefined} />
      </section>

      <section className="card mt-5 p-4 sm:p-6" data-testid="trace-panel">
        <PanelHead title="Continuous band trace, last 3 days" sub="What the band recorded through day and night, up to the demo clock." tag={patient.tag} />
        <div className="mt-4">
          <TraceChart patient={patient} t={t} days={3} />
        </div>
        <Caption simulated={simulated} patient={patient} />
      </section>

      <ResponsesPanel patient={patient} state={state} hasLive={live.responses.length > 0} onResetLive={live.reset} />

      {patient.id === "R-01" ? (
        <section className="card mt-5 p-4 sm:p-6" data-testid="ppg-panel">
          <PanelHead
            title="Raw PPG from the band, with detected beats"
            sub="Sensor Bio gives open access to the raw multi-wavelength signal. This is 12 seconds of it from a still period overnight, and the beats our own pipeline found."
            tag={patient.tag}
          />
          <div className="mt-4">
            <PpgViewer patientId={patient.id} />
          </div>
          <p className="mt-3 text-[0.84rem] text-muted">
            Real band data from the team wearer. See <Link className="link" href="/sensor-bio">how we use Sensor Bio</Link> and the{" "}
            <Link className="link" href="/model-card">model card</Link> for what is computed from this signal.
          </p>
        </section>
      ) : null}
    </main>
  );
}

function Header({ patient, state, t }: { patient: Patient; state: PatientState; t: number }) {
  const v = patient.vignette;
  return (
    <header className="card mt-3 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="page-title">{patient.display}</h1>
            <DataTag tag={patient.tag} />
          </div>
          <p className="mt-1.5 text-[0.9rem] text-muted">{patient.tag_detail}</p>
        </div>
        <div className="flex flex-col items-start gap-1.5 sm:items-end">
          <LevelChip level={state.level} urgency={state.urgency} size="lg" showNumber className="max-sm:!gap-1.5 max-sm:!px-2.5 max-sm:!text-[0.8rem]" />
          <div className="text-[0.92rem] text-ink-2" data-testid="status-label">
            {statusLabel(state.status)}
          </div>
        </div>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 border-t border-hairline pt-4 md:grid-cols-[auto_auto_auto_1fr]">
        <Fact label="Days postpartum" value={fmtDaysPostpartum(patient.delivered, t)} big />
        {v ? (
          <>
            <Fact label="Age" value={String(v.age)} big />
            <Fact label="Feeding" value={v.feeding} />
            <Fact label="Delivery" value={v.delivery} />
          </>
        ) : (
          <div className="col-span-2 md:col-span-3">
            <dt className="eyebrow">About this band</dt>
            <dd className="mt-0.5 max-w-[70ch] text-[0.95rem]">{patient.story}</dd>
          </div>
        )}
      </dl>
      {v ? (
        <div className="mt-4 grid grid-cols-1 gap-x-8 gap-y-3 border-t border-hairline pt-4 md:grid-cols-2">
          <div>
            <div className="eyebrow">Vignette (written for the simulation)</div>
            <p className="mt-1 text-[0.95rem]">{v.summary}</p>
            <p className="mt-1 text-[0.95rem] text-muted">{patient.story}.</p>
          </div>
          <div>
            <div className="eyebrow">Risk factors</div>
            <ul className="mt-1 list-disc pl-5 text-[0.95rem]">
              {v.risk_factors.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}
    </header>
  );
}

function Fact({ label, value, big = false }: { label: string; value: string; big?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="eyebrow">{label}</dt>
      <dd className={`tnum mt-0.5 ${big ? "text-[1.5rem] font-bold leading-tight" : "text-[0.98rem]"}`}>{value}</dd>
    </div>
  );
}

function PanelHead({ title, sub, tag, eyebrow }: { title: string; sub?: string; tag?: string; eyebrow?: string }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
      <div className="min-w-0">
        {eyebrow ? <div className="eyebrow mb-1">{eyebrow}</div> : null}
        <h2 className="section-title">{title}</h2>
        {sub ? <p className="mt-1 max-w-[80ch] text-[0.9rem] text-muted">{sub}</p> : null}
      </div>
      {tag ? <DataTag tag={tag} size="sm" /> : null}
    </div>
  );
}

function Caption({ simulated, patient, extra }: { simulated: boolean; patient: Patient; extra?: string }) {
  return (
    <p className="mt-3 border-t border-hairline pt-3 text-[0.84rem] text-muted">
      <strong className="text-ink-2">{simulated ? "Simulated data." : "Real band data."}</strong>{" "}
      {simulated
        ? `Night-to-night variability comes from real band data; the condition trajectory is injected${patient.simulation?.shape_source ? ` (${patient.simulation.shape_source})` : ""}.`
        : patient.tag_detail + "."}{" "}
      {simulated && patient.simulation?.seed_note ? `Seed ${patient.simulation.seed}: ${patient.simulation.seed_note} ` : ""}
      {extra ?? ""}
    </p>
  );
}

// ---------------------------------------------------------------- Why this flagged

function arrowFor(s: SignalResult): { glyph: string; text: string } {
  if (s.direction === "usual") return { glyph: "→", text: "in her usual range" };
  const up = s.delta > 0;
  return { glyph: up ? "↑" : "↓", text: `${s.word} than usual` };
}

function digitsFor(key: string): number {
  return key === "resp" || key === "temp" ? 1 : 0;
}

function WhyPanel({
  patient,
  night,
  entry,
  t,
  pulseThreshold,
}: {
  patient: Patient;
  night: Night | null;
  entry: TimelineEntry | null;
  t: number;
  pulseThreshold?: number;
}) {
  const intraday = entry && entry.kind === "intraday" && (!night || entry.t >= night.t) ? entry : null;
  const r = night?.result ?? null;
  const flagged = Boolean((r && r.level >= 1) || intraday);
  const title = flagged ? "Why this flagged" : "Why this is quiet";

  return (
    <section className="card p-4 sm:p-6" data-testid="why-panel">
      <PanelHead
        eyebrow={night ? `Latest night: ${fmtDateKey(night.date)}, scored ${fmtRelative(night.t, t)}` : "No night scored yet"}
        title={title}
        tag={patient.tag}
      />

      {intraday ? (
        <div className="mt-4 rounded-xl border border-hairline-strong bg-surface-2 p-4" data-testid="intraday">
          <div className="flex flex-wrap items-center gap-3">
            <LevelChip level={intraday.level} size="sm" />
            <span className="text-[0.84rem] text-muted">Daytime pattern, flagged at {fmtDateTime(intraday.t)}</span>
          </div>
          <div className="font-title mt-2 text-[1.5rem] font-medium leading-snug">{intraday.headline}</div>
          <p className="tnum mt-1 text-[1.05rem]">{intraday.detail}</p>
          <p className="mt-1 text-ink-2">{intraday.reason}</p>
          {intraday.intraday ? (
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {intraday.intraday.hr_now !== undefined ? (
                <Stat label="Resting heart rate" value={`${intraday.intraday.hr_now}`} unit="bpm" sub={intraday.intraday.hr_usual !== undefined ? `usually about ${intraday.intraday.hr_usual} at this time` : undefined} arrow="↑" />
              ) : null}
              {intraday.intraday.hr_rise_bpm !== undefined ? (
                <Stat label="Rise" value={`+${intraday.intraday.hr_rise_bpm}`} unit="bpm" sub={intraday.intraday.hours !== undefined ? `over ${intraday.intraday.hours} hours` : undefined} arrow="↑" />
              ) : null}
              {intraday.intraday.amp_drop_pct !== undefined ? <Stat label="Pulse amplitude" value={`−${intraday.intraday.amp_drop_pct}`} unit="%" sub="weaker pulse" arrow="↓" /> : null}
              {intraday.intraday.temp_rise !== undefined ? <Stat label="Skin temperature" value={`${intraday.intraday.temp_rise > 0 ? "+" : ""}${intraday.intraday.temp_rise}`} unit="°C" sub="not raised" arrow="→" /> : null}
            </div>
          ) : null}
          <p className="mt-3 text-[0.9rem] text-muted">
            This pattern can be associated with blood loss. The engine flags the pattern; it does not predict or
            diagnose. Her care team should check.
          </p>
        </div>
      ) : null}

      {night && r ? (
        <div className="mt-4">
          {intraday ? <div className="eyebrow mb-2">Last night, for context</div> : null}
          <div className="flex flex-wrap items-center gap-3">
            <LevelChip level={r.level} size="sm" />
            <span className="text-[0.84rem] text-muted">from signals alone (signals never go above Check-in)</span>
          </div>
          <div className="font-title mt-2 text-[1.7rem] font-medium leading-snug" data-testid="why-headline">
            {r.level >= 1 && r.grade === "none" ? r.level_reason : r.headline}
          </div>
          {!(r.level >= 1 && r.grade === "none") ? <p className="mt-1 text-[1.02rem] text-ink-2">{r.level_reason}</p> : null}

          <div className="mt-4 grid grid-cols-2 gap-2.5 md:grid-cols-3 2xl:grid-cols-5">
            {r.signals.map((s) => {
              const moved = r.moved?.includes(s.key);
              const a = arrowFor(s);
              const d = digitsFor(s.key);
              return (
                <div key={s.key} className={`rounded-xl p-3 ${moved ? "border-2 border-ink bg-surface" : "border border-hairline bg-surface-2"}`} data-moved={moved ? "1" : "0"}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-[0.84rem] font-bold leading-tight text-ink-2">{capitalize(s.label)}</div>
                    {moved ? <span className="shrink-0 rounded bg-ink px-1.5 py-[1px] text-[0.64rem] font-bold uppercase tracking-wider text-white">Moved</span> : null}
                  </div>
                  <div className="tnum mt-1.5 flex items-baseline gap-1.5">
                    <span className="text-[2rem] font-bold leading-none">{s.value.toFixed(d)}</span>
                    <span className="text-[0.82rem] text-muted">{s.unit}</span>
                    <span className={`ml-auto text-[1.4rem] leading-none ${moved ? "text-ink" : "text-hairline-strong"}`} aria-hidden>
                      {a.glyph}
                    </span>
                  </div>
                  <div className="tnum mt-1.5 text-[0.86rem] leading-tight text-ink-2">
                    usually {fmtRange(s.usual_low, s.usual_high, d)}
                  </div>
                  <div className="text-[0.82rem] leading-tight text-muted">{a.text}</div>
                </div>
              );
            })}
          </div>
          {r.signals.length === 0 ? <p className="mt-3 text-muted">{r.detail}</p> : null}

          <dl className="mt-4 grid grid-cols-1 gap-x-8 gap-y-3 border-t border-hairline pt-4 md:grid-cols-2">
            <div>
              <dt className="eyebrow">Rule that fired</dt>
              <dd className="mt-0.5 text-[1rem] font-bold">{capitalize(r.rule) || "No rule fired"}</dd>
              {r.level >= 1 && r.grade === "none" ? (
                <dd className="mt-0.5 text-[0.9rem] text-muted">The nightly signals are in range. The level comes from the pattern below, not from a baseline deviation.</dd>
              ) : null}
              {r.downgraded_from ? (
                <dd className="mt-0.5 text-[0.9rem] text-muted">Would have scored “{r.downgraded_from}”; held back because confidence was low.</dd>
              ) : null}
              <dd className="tnum mt-0.5 text-[0.88rem] text-muted">
                Score {r.score} of 100 · {r.streak > 0 ? `${r.streak} night${r.streak > 1 ? "s" : ""} in a row away from baseline` : "no streak"} · baseline from{" "}
                {Math.max(0, ...Object.values(r.baseline ?? {}).map((b) => b.n))} nights
              </dd>
            </div>
            <div>
              <dt className="eyebrow">Confidence</dt>
              <dd className="mt-0.5 text-[1rem] font-bold">
                {capitalize(r.confidence.label)}
                <span className="tnum font-normal text-muted"> ({r.confidence.value.toFixed(2)})</span>
              </dd>
              <dd className="tnum mt-0.5 text-[0.88rem] text-muted">
                {r.confidence.reasons.length ? capitalize(r.confidence.reasons.join("; ")) : `Full night: ${night.hours} h in bed, ${night.asleep_hours} h asleep`}
                {night.late_workout ? ". Hard workout late the evening before" : ""}
              </dd>
            </div>
            {r.pattern_text ? (
              <div className="md:col-span-2">
                <dt className="eyebrow">Pattern</dt>
                <dd className="mt-0.5 max-w-[80ch] text-[1.02rem]">{r.pattern_text}</dd>
                {r.pattern_evidence.length ? (
                  <dd className="mt-1.5 flex flex-wrap gap-1.5">
                    {r.pattern_evidence.map((e) => (
                      <span key={e} className="rounded-md border border-hairline-strong bg-surface-2 px-2 py-0.5 text-[0.82rem] text-ink-2">
                        {e}
                      </span>
                    ))}
                  </dd>
                ) : null}
              </div>
            ) : null}
            {night.sensorbio_scores?.recovery !== undefined ? (
              <div className="md:col-span-2">
                <dt className="eyebrow">Sensor Bio recovery score that morning</dt>
                <dd className="tnum mt-0.5 text-[0.95rem]">
                  <strong>{night.sensorbio_scores.recovery}</strong> of 100, from /v1/scores.{" "}
                  <span className="text-muted">
                    Recovery says how ready the wearer is; the panel above says which signals moved against the personal baseline, and why.
                  </span>
                </dd>
              </div>
            ) : null}
            <div className="md:col-span-2">
              <dt className="eyebrow">Pulse-shape screen</dt>
              <dd className="tnum mt-0.5 text-[0.95rem]">
                <PulseLine night={night} threshold={pulseThreshold} simulated={patient.source === "simulated"} />
              </dd>
            </div>
          </dl>
        </div>
      ) : (
        <p className="mt-4 text-muted">The band has not completed a night before this point on the demo clock.</p>
      )}
    </section>
  );
}

const PULSE_FEATURE_NAMES: Record<string, string> = {
  rise_time_s: "rise time",
  rise_frac: "rise time as a share of the beat",
  area_ratio: "area before the peak",
  refl_index: "reflected wave height",
  dia_delay_s: "delay to the reflected wave",
  apg_b_a: "second-derivative b/a",
  apg_d_a: "second-derivative d/a",
};

function PulseLine({ night, threshold, simulated }: { night: Night; threshold?: number; simulated?: boolean }) {
  const thr = threshold ?? 2;
  if (night.pulse_drift !== null && night.pulse_drift !== undefined) {
    const d = night.pulse_drift;
    const top = night.pulse_drift_detail?.features?.[0];
    return (
      <>
        <strong>{night.pulse_screen_positive ? "Positive" : "Not positive"}</strong>: pulse-shape drift{" "}
        <span className="tnum">{d > 0 ? "+" : ""}{d.toFixed(1)}</span> against her own pulse-shape baseline (positive at{" "}
        <span className="tnum">+{thr.toFixed(1)}</span> or more).{" "}
        {top ? `Largest change: ${PULSE_FEATURE_NAMES[top.feature] ?? top.feature}. ` : ""}
        <span className="text-muted">
          {simulated ? "Simulated drift. " : `From ${night.raw_ppg?.n_clean_beats ?? "the"} clean beats of raw ${(night.raw_ppg?.channel ?? "").toUpperCase()} PPG. `}
          A positive night suggests a blood pressure check; it is not a measurement. One night alone is only watched.
          {night.pulse_ood ? " The fingertip-trained classifier abstained on this wrist pulse, so the screen uses change against her own baseline instead." : ""}
        </span>
      </>
    );
  }
  if (night.pulse_ood || night.raw_ppg?.abstained) {
    return (
      <>
        <strong>Abstained</strong> (wrist pulse is outside the training data, and there are too few nights for a personal pulse-shape baseline).
      </>
    );
  }
  return <span className="text-muted">Not run for this night (no raw PPG export for this band and night).</span>;
}

function Stat({ label, value, unit, sub, arrow }: { label: string; value: string; unit: string; sub?: string; arrow?: string }) {
  return (
    <div className="rounded-xl border-2 border-ink bg-surface p-3">
      <div className="text-[0.84rem] font-bold leading-tight text-ink-2">{label}</div>
      <div className="tnum mt-1.5 flex items-baseline gap-1.5">
        <span className="text-[2rem] font-bold leading-none">{value}</span>
        <span className="text-[0.82rem] text-muted">{unit}</span>
        {arrow ? (
          <span className="ml-auto text-[1.4rem] leading-none" aria-hidden>
            {arrow}
          </span>
        ) : null}
      </div>
      {sub ? <div className="tnum mt-1.5 text-[0.84rem] leading-tight text-muted">{sub}</div> : null}
    </div>
  );
}

// ---------------------------------------------------------------- Suggested action

function ActionPanel({ patient, state, night, t }: { patient: Patient; state: PatientState; night: Night | null; t: number }) {
  const kind = state.episode?.kind ?? null;
  const hypertensive = kind === "hypertensive" || patient.condition === "hypertensive";
  const care = latestCare(patient, t);
  const c = levelColors(state.level);
  let headline: string;
  let body: string;
  switch (state.status) {
    case "routed":
      headline = capitalize(state.route);
      body =
        state.urgency === "now"
          ? "Call her now. Her answers and readings crossed an urgent threshold. Her app is showing call-now guidance and the emergency number."
          : "Call her today. Her patterns have changed and her answers fit a pattern her care team should check. Her app is asking her to call the same day.";
      break;
    case "checkin":
      headline = RULES.checkins[kind ?? "general"]?.needs_cuff ? "Waiting for her check-in and cuff readings" : "Waiting for her check-in answers";
      body = `${capitalize(state.route) || "Her phone is asking a few targeted questions"}. No call is needed yet; this moves to the care team only if her answers or readings cross a criterion.`;
      break;
    case "reassured":
      headline = "No call needed";
      body = `${capitalize(state.route)}.`;
      break;
    case "under_care":
      headline = "Routine monitoring";
      body = care?.text ?? "The care team closed this episode.";
      break;
    case "watch":
      headline = "No action. Watching quietly";
      body = "Her patterns have changed for one night. She is not alerted. A second night, or a rising pattern, would send a check-in to her phone.";
      break;
    default:
      headline = "No action";
      body = "Her signals are within her own usual range.";
  }
  return (
    <section className="card overflow-hidden" data-testid="action-panel">
      <div className="border-l-[6px] p-4 sm:p-5" style={{ borderColor: c.solid }}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="eyebrow">Suggested action</div>
          <LevelChip level={state.level} urgency={state.urgency} size="sm" />
        </div>
        <div className="font-title mt-2 text-[1.5rem] font-medium leading-snug" data-testid="action-headline">
          {headline}
        </div>
        <p className="mt-1.5 text-[0.98rem]">{body}</p>
        {state.status === "routed" && night?.result.pattern_text ? <p className="mt-2 text-[0.95rem] text-ink-2">{night.result.pattern_text}</p> : null}
        {state.criterion ? (
          <div className="mt-3 rounded-lg border border-hairline-strong bg-surface-2 p-3">
            <div className="eyebrow">Clinical criterion this came from</div>
            <div className="mt-0.5 text-[0.95rem] font-bold">{state.criterion}</div>
          </div>
        ) : null}
        {state.status === "routed" ? (
          <p className="tnum mt-3 text-[0.9rem] text-ink-2">
            {state.acknowledged_t ? (
              <>
                <strong>Acknowledged {fmtRelative(state.acknowledged_t, t)}.</strong> {care?.text}
              </>
            ) : (
              <strong>Not yet acknowledged by the care team.</strong>
            )}
          </p>
        ) : null}
        {hypertensive ? <p className="mt-3 border-t border-hairline pt-3 text-[0.9rem] text-ink-2">{PREECLAMPSIA_LINE}</p> : null}
        <p className="mt-3 text-[0.8rem] text-muted">Flags and routes only. This is not a diagnosis; clinical judgement decides what happens next.</p>
      </div>
    </section>
  );
}

function MiniPhone() {
  return (
    <svg width="30" height="48" viewBox="0 0 30 48" aria-hidden>
      <rect x="1.5" y="1.5" width="27" height="45" rx="6.5" fill="#fff" stroke="var(--ink)" strokeWidth="2.2" />
      <rect x="10" y="5" width="10" height="2.6" rx="1.3" fill="var(--ink)" />
      <rect x="6" y="14" width="18" height="3" rx="1.5" fill="var(--hairline-strong)" />
      <rect x="6" y="21" width="13" height="3" rx="1.5" fill="var(--hairline-strong)" />
      <rect x="6" y="33" width="18" height="6" rx="3" fill="var(--accent)" />
    </svg>
  );
}

// ---------------------------------------------------------------- Timeline

const EVENT_LABEL: Record<PatientEvent["kind"], string> = {
  level: "Level change",
  checkin_sent: "Check-in sent",
  answers: "Her answers",
  cuff: "Cuff reading",
  care: "Care team",
  night: "Night",
};

function TimelinePanel({ patient, t, live }: { patient: Patient; t: number; live: import("@/lib/types").Response[] }) {
  const cells = useMemo(() => buildDayCells(patient, t, live), [patient, t, live]);
  const events = useMemo(() => buildEvents(patient, t, live), [patient, t, live]);
  const shownCells = cells.slice(-16);
  return (
    <section className="card mt-5 p-4 sm:p-6" data-testid="timeline-panel">
      <PanelHead title="Timeline" sub="Highest level reached each day, up to the demo clock, and what happened." tag={patient.tag} />
      <div className="no-scrollbar mt-4 overflow-x-auto">
        <div className="grid min-w-[760px] gap-1" style={{ gridTemplateColumns: `repeat(${shownCells.length}, minmax(0, 1fr))` }}>
          {shownCells.map((c) => {
            const col = levelColors(c.level);
            const urgent = c.level === 3 && c.urgency === "now";
            return (
              <div key={c.date} className="min-w-0 text-center" data-cell-level={c.future ? "" : c.level}>
                <div className="tnum mb-1 text-[0.72rem] text-muted">{fmtDateKey(c.date)}</div>
                {c.future ? (
                  <div className="flex h-[46px] items-center justify-center rounded-md border border-dashed border-hairline text-[0.7rem] text-hairline-strong">–</div>
                ) : (
                  <div
                    className="flex h-[46px] flex-col items-center justify-center rounded-md border px-0.5 text-[0.68rem] font-bold leading-[1.1]"
                    style={{ background: urgent ? col.solid : col.bg, color: urgent ? "#fff" : col.fg, borderColor: urgent ? col.solid : col.border }}
                  >
                    <span>{c.level === 3 ? "Care team" : levelName(c.level)}</span>
                    {c.level === 3 ? <span className="font-normal">{c.urgency === "now" ? "call now" : "same day"}</span> : null}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <ol className="mt-5 max-h-[26rem] overflow-y-auto pr-1" data-testid="event-list">
        {events.length === 0 ? <li className="text-muted">Nothing has happened yet at this point on the demo clock.</li> : null}
        {events.slice(0, 40).map((e, i) => {
          const col = e.level !== undefined ? levelColors(e.level) : null;
          return (
            <li key={`${e.t}-${i}`} className="grid grid-cols-[7.2rem_1fr] gap-x-4 border-t border-hairline py-2.5 first:border-t-0 sm:grid-cols-[10.5rem_1fr]">
              <div className="tnum text-[0.84rem] leading-snug text-muted">
                <div className="text-ink-2">{fmtDateTime(e.t)}</div>
                <div>{fmtRelative(e.t, t)}</div>
              </div>
              <div className="min-w-0">
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  {col ? (
                    <LevelChip level={e.level as number} urgency={e.urgency ?? null} size="sm" className="!text-[0.72rem]" />
                  ) : (
                    <span className="inline-block rounded-md border border-hairline-strong bg-surface-2 px-2 py-0.5 text-[0.72rem] font-bold text-ink-2">{EVENT_LABEL[e.kind]}</span>
                  )}
                  {e.live ? <span className="rounded bg-accent-soft px-1.5 py-[1px] text-[0.68rem] font-bold uppercase tracking-wider text-accent-strong">entered live in the demo</span> : null}
                </div>
                <div className="font-bold leading-snug">{e.title}</div>
                {e.detail ? <div className="tnum text-[0.92rem] leading-snug text-ink-2">{e.detail}</div> : null}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

// ---------------------------------------------------------------- Check-in answers and cuff readings

function ResponsesPanel({
  patient,
  state,
  hasLive,
  onResetLive,
}: {
  patient: Patient;
  state: PatientState;
  hasLive: boolean;
  onResetLive: () => void;
}) {
  const kind = state.episode?.kind ?? null;
  const spec = kind ? RULES.checkins[kind] : null;
  const cuffs = state.cuff;
  const bp = RULES.blood_pressure;
  return (
    <section className="card mt-5 p-4 sm:p-6" data-testid="responses-panel">
      <PanelHead
        title="Check-in answers and cuff readings"
        sub="Level 3 only ever comes from what she reports: her answers, her cuff readings, or a hard threshold. Signals alone stop at a check-in."
        tag={patient.tag}
      />
      {!spec ? (
        <p className="mt-4 text-muted">
          {state.status === "under_care"
            ? "The episode was closed by the care team. Earlier answers and readings are in the timeline above."
            : "No check-in is open. Check-ins are sent to her phone only when a pattern is sustained (level 2)."}
        </p>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div>
            <div className="eyebrow">Check-in: {spec.title}</div>
            <p className="mt-1 text-[0.9rem] text-muted">Why she was asked: “{spec.why}”</p>
            {state.answers ? (
              <ul className="mt-3 divide-y divide-hairline border-y border-hairline">
                {spec.questions.map((q) => {
                  const a = state.answers?.[q.id];
                  return (
                    <li key={q.id} className="flex items-start justify-between gap-4 py-2">
                      <span className="text-[0.95rem]">{q.text}</span>
                      <span className={`shrink-0 rounded-md px-2.5 py-0.5 text-[0.86rem] font-bold ${a ? "bg-ink text-white" : a === false ? "border border-hairline-strong text-muted" : "border border-dashed border-hairline-strong text-muted"}`}>
                        {a ? "Yes" : a === false ? "No" : "No answer"}
                      </span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="mt-3 rounded-lg border border-dashed border-hairline-strong p-4 text-muted">
                {state.prompt ? `Waiting for her answers. The check-in has been on her phone since ${fmtDateTime(state.prompt.since_t)}.` : "No answers yet."}
              </div>
            )}
            {hasLive ? (
              <button type="button" className="btn btn-sm mt-3" onClick={onResetLive}>
                Clear answers entered live and return to the script
              </button>
            ) : null}
          </div>
          <div>
            <div className="eyebrow">Cuff readings{spec.needs_cuff ? ` (${bp.readings_required} required, ${bp.minutes_between} minutes apart)` : ""}</div>
            {cuffs.length ? (
              <>
                <div className="overflow-x-auto"><table className="table-hb tnum mt-2 min-w-[420px]">
                  <thead>
                    <tr>
                      <th>Time</th>
                      <th>Blood pressure</th>
                      <th>Heart rate</th>
                      <th>Shock index</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cuffs.map((c, i) => {
                      const si = c.heart_rate ? shockIndex(c.heart_rate, c.systolic) : null;
                      return (
                        <tr key={c.t + "-" + i}>
                          <td>{fmtTime(c.t)}</td>
                          <td>
                            <span className="text-[1.25rem] font-bold">
                              {c.systolic}/{c.diastolic}
                            </span>{" "}
                            <span className="text-muted">mmHg</span>
                          </td>
                          <td>{c.heart_rate ? `${c.heart_rate} bpm` : "not entered"}</td>
                          <td>
                            {si ? (
                              <>
                                <span className="text-[1.25rem] font-bold">{si.value.toFixed(2)}</span>
                                <div className="text-[0.8rem] text-muted">
                                  {si.urgency === "now" ? `at or above ${RULES.shock_index.urgent.value.toFixed(1)}` : si.urgency === "same_day" ? `at or above ${RULES.shock_index.flag.value}` : `below ${RULES.shock_index.flag.value}`}
                                </div>
                              </>
                            ) : (
                              <span className="text-muted">n/a</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table></div>
                <BpScale cuffs={cuffs} />
                <p className="mt-2 text-[0.9rem] text-ink-2">
                  <strong>Reading of the rule:</strong> {capitalize(evaluateBp(cuffs.map((c) => ({ systolic: c.systolic, diastolic: c.diastolic }))).route ?? "")}.
                </p>
                <p className="mt-1 text-[0.82rem] text-muted">Shock index = heart rate ÷ systolic pressure. {RULES.shock_index.flag.criterion}; {RULES.shock_index.urgent.value.toFixed(1)} or more is urgent.</p>
              </>
            ) : (
              <div className="mt-2 rounded-lg border border-dashed border-hairline-strong p-4 text-muted">
                {spec.needs_cuff ? "No cuff reading yet. Her phone is asking for two readings, a few minutes apart." : "A cuff reading is not part of this check-in."}
                {spec.needs_cuff ? <BpScale cuffs={[]} /> : null}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

/** Systolic and diastolic number lines with the routing thresholds drawn. */
function BpScale({ cuffs }: { cuffs: CuffResponse[] }) {
  const bp = RULES.blood_pressure;
  const rows = [
    { label: "Systolic", lo: 70, hi: 190, marks: [{ v: bp.low.systolic, text: `under ${bp.low.systolic}: call now` }, { v: bp.same_day.systolic, text: `${bp.same_day.systolic}: same day` }, { v: bp.urgent.systolic, text: `${bp.urgent.systolic}: call now` }], values: cuffs.map((c) => c.systolic) },
    { label: "Diastolic", lo: 40, hi: 130, marks: [{ v: bp.same_day.diastolic, text: `${bp.same_day.diastolic}: same day` }, { v: bp.urgent.diastolic, text: `${bp.urgent.diastolic}: call now` }], values: cuffs.map((c) => c.diastolic) },
  ];
  const W = 520;
  const padL = 78;
  const padR = 14;
  return (
    <svg viewBox={`0 0 ${W} 132`} className="mt-3 block w-full max-w-[560px]" role="img" aria-label="Cuff readings against the blood pressure thresholds">
      {rows.map((r, ri) => {
        const y = 40 + ri * 62;
        const sx = (v: number) => padL + ((Math.max(r.lo, Math.min(r.hi, v)) - r.lo) / (r.hi - r.lo)) * (W - padL - padR);
        return (
          <g key={r.label}>
            <text x={0} y={y + 4} fontSize="13" fontWeight={700} fill="#14211e">
              {r.label}
            </text>
            <line x1={padL} x2={W - padR} y1={y} y2={y} stroke="#b9c3bf" strokeWidth={5} strokeLinecap="round" />
            {r.marks.map((m) => (
              <g key={m.v}>
                <line x1={sx(m.v)} x2={sx(m.v)} y1={y - 13} y2={y + 9} stroke="#14211e" strokeWidth={1.6} strokeDasharray="3 3" />
                <text x={sx(m.v)} y={y - 18} fontSize="10.5" textAnchor="middle" fill="#55635f">
                  {m.text}
                </text>
              </g>
            ))}
            {r.values.map((v, i) => (
              <g key={i}>
                <circle cx={sx(v)} cy={y} r={10} fill="#14211e" stroke="#fff" strokeWidth={2} />
                <text x={sx(v)} y={y + 3.8} fontSize="11" fontWeight={700} textAnchor="middle" fill="#fff">
                  {i + 1}
                </text>
                <text x={sx(v)} y={y + 25} fontSize="11.5" fontWeight={700} textAnchor="middle" fill="#14211e">
                  {v}
                </text>
              </g>
            ))}
          </g>
        );
      })}
    </svg>
  );
}
