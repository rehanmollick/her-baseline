"use client";

import Link from "next/link";
import { useMemo } from "react";
import { SignalChart } from "@/components/charts/SignalChart";
import { TraceChart } from "@/components/charts/TraceChart";
import { PPG_CAPTION, PpgCompact, PpgViewer, usePpg } from "@/components/ppg/Ppg";
import { ChartCaption, DataTag } from "@/components/ui/DataTag";
import { LevelChip } from "@/components/ui/LevelChip";
import { useClock, useLive } from "@/lib/clock";
import { latestEntry, latestNight } from "@/lib/derive";
import { fmtDateTime, fmtDaysPostpartum } from "@/lib/format";
import { useIndex, usePatient } from "@/lib/hooks";
import { stateAt } from "@/lib/state";
import type { Patient, PatientState } from "@/lib/types";
import { ActionPanel } from "./patient/ActionPanel";
import { simulatedNote } from "./patient/fmt";
import { careInfo, statusLine, type CareInfo } from "./patient/model";
import { ResponsesPanel, TimelinePanel } from "./patient/Panels";
import { DisclosureCard, InCareBadge, PanelHead } from "./patient/parts";
import { routeHistory, vignetteExtras } from "./patient/extra";
import { WhyPanel } from "./patient/WhyPanel";
import { LoadError } from "./Ward";

const ACK_TEXT = "Acknowledged in the clinician view";

export function PatientDetail({ id }: { id: string }) {
  const { data: patient, error } = usePatient(id);
  const { data: index } = useIndex();
  const clock = useClock();
  const live = useLive(id);
  const ppg = usePpg(id);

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
  const care = careInfo(patient, state, t, live.responses);
  const route = routeHistory(patient, state, t, live.responses);
  const hasPpg = ppg.snippets.length > 0;
  const intradayNow = Boolean(entry && entry.kind === "intraday" && (!night || entry.t >= night.t));
  const hasLiveResponses = live.responses.some((r) => !r.type.startsWith("care_"));
  const simNote = simulatedNote(patient.simulation?.shape_source, patient.simulation?.seed);

  // real raw PPG leads the side column while nothing needs doing; the action leads once it does
  const ppgFirst = state.level <= 1;
  const ppgStrip = hasPpg ? (
    <section className="card p-4" data-testid="ppg-strip">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-bold leading-tight">Raw PPG from the band, three wavelengths</div>
                <DataTag tag={patient.tag} size="sm" />
              </div>
              <div className="mt-2">
                <PpgCompact patientId={patient.id} night={night} nights={patient.nights} latestDate={night?.date ?? null} threshold={index?.pulse_threshold} />
              </div>
              <a href="#raw-ppg" className="link mt-1.5 inline-block text-[0.86rem]">
                Open the beat microscope ↓
              </a>
            </section>
  ) : null;

  return (
    <main className="mx-auto max-w-[1500px] px-3 pb-12 pt-4 sm:px-6" data-testid="patient-detail" data-level={state.level} data-status={state.status}>
      <Link href="/" className="link text-[0.9rem]">
        ‹ Back to the ward
      </Link>

      <Header patient={patient} state={state} care={care} t={t} line={statusLine(state, care, t, night, route)} />

      {patient.key_moments.length ? (
        <div className="mt-2.5 flex flex-wrap items-center gap-2" data-testid="key-moments">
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

      <div className="mt-3 grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_27rem] xl:grid-rows-[auto_1fr]">
        <WhyPanel patient={patient} state={state} care={care} night={night} entry={entry} t={t} pulseThreshold={index?.pulse_threshold} />

        <div className="flex flex-col gap-4 xl:row-span-2">
          {ppgFirst ? ppgStrip : null}
          <ActionPanel
            patient={patient}
            state={state}
            care={care}
            night={night}
            entry={entry}
            t={t}
            pulseThreshold={index?.pulse_threshold}
            route={route}
            onAcknowledge={() => live.addCareAck(ACK_TEXT)}
            onOutreach={(text) => live.addCareOutreach(text)}
          />
          {ppgFirst ? null : ppgStrip}
          <div className="card flex flex-wrap items-center justify-between gap-3 p-3.5">
            <div className="flex items-center gap-3">
              <MiniPhone />
              <div className="leading-tight">
                <div className="font-bold">Her phone view</div>
                <div className="text-[0.84rem] text-muted">{state.prompt ? "A check-in is waiting for her right now." : care.ackT !== null ? "It says her care team is on this." : "What she sees at this moment."}</div>
              </div>
            </div>
            <Link href={`/mother?patient=${patient.id}`} className="btn btn-primary shrink-0" data-testid="open-phone">
              Open her phone view
            </Link>
          </div>
          <ResponsesPanel patient={patient} state={state} hasLive={hasLiveResponses} onResetLive={live.reset} />
        </div>

        <section className="card p-4 sm:p-5" data-testid="signals-panel">
          <PanelHead title="Nightly signals against her own baseline" sub="Each night against the range that is usual for this person. Nights after the demo clock are hidden." tag={patient.tag} />
          <div className="mt-3">
            <SignalChart patient={patient} t={t} pulseThreshold={index?.pulse_threshold} rowHeight={72} />
          </div>
          <ChartCaption tag={patient.tag} className="mt-2.5 border-t border-hairline pt-2.5">
            {simulated ? simNote : `${patient.tag_detail}.`}
            {patient.signals_available.includes("temp") ? " Skin temperature is wrist skin, not core temperature: do not read it against thermometer thresholds." : ""}
            {patient.signals_available.includes("spo2") ? " Blood oxygen is an estimate from the band, not a clinical SpO2 measurement." : ""}
            {!simulated && patient.nights.some((n) => n.sensorbio_scores?.recovery !== undefined) ? " Grey bars: Sensor Bio recovery score, /v1/scores, shown for comparison; it is not an input to the engine." : ""}
          </ChartCaption>
        </section>
      </div>

      {hasPpg ? (
        <section className="card mt-5 scroll-mt-4 p-4 sm:p-5" data-testid="ppg-panel" id="raw-ppg">
          <PanelHead
            title="Raw PPG and the beat microscope"
            sub="Sensor Bio gives open access to the raw multi-wavelength signal. Left: 12 seconds from a still period overnight, green, red and infrared together, with the beats our pipeline found. Right: that night's average beat drawn over her baseline beat."
            tag={patient.tag}
          />
          <div className="mt-3">
            <PpgViewer patientId={patient.id} nights={patient.nights} latestDate={night?.date ?? null} threshold={index?.pulse_threshold} />
          </div>
          <ChartCaption tag={patient.tag} className="mt-3 border-t border-hairline pt-2.5">
            {PPG_CAPTION.replace(/^Real band data\.\s*/, "")} See{" "}
            <Link className="link" href="/sensor-bio">
              how we use Sensor Bio
            </Link>{" "}
            and the{" "}
            <Link className="link" href="/model-card">
              model card
            </Link>
            . A drift is a change against her own pulse shape; it suggests a cuff check and is not a blood pressure measurement.
          </ChartCaption>
        </section>
      ) : null}

      <TimelinePanel patient={patient} t={t} live={live.responses} defaultOpen={false} />

      <DisclosureCard
        testid="trace-panel"
        title="Continuous band trace, last 3 days"
        sub="What the band recorded through day and night, up to the demo clock."
        tag={patient.tag}
        defaultOpen={intradayNow || patient.condition === "hemorrhage"}
      >
        <TraceChart patient={patient} t={t} days={3} />
        <ChartCaption tag={patient.tag} className="mt-2.5 border-t border-hairline pt-2.5">
          {simulated ? simNote : `${patient.tag_detail}.`}
        </ChartCaption>
      </DisclosureCard>
    </main>
  );
}

function Header({ patient, state, care, t, line }: { patient: Patient; state: PatientState; care: CareInfo; t: number; line: string }) {
  const v = patient.vignette;
  const extras = vignetteExtras(v);
  return (
    <header className="card mt-2 px-4 py-3 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-2 lg:flex-nowrap">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-0.5">
          <h1 className="page-title !text-[clamp(1.7rem,1.3rem+1.2vw,2.15rem)] !leading-tight">{patient.display}</h1>
          <DataTag tag={patient.tag} className="self-center" />
          <p className="basis-full text-[0.86rem] leading-snug text-muted">{patient.tag_detail}</p>
        </div>
        <div className="flex min-w-0 max-w-full flex-col items-start gap-1 sm:shrink-0 sm:items-end">
          <div className="flex flex-wrap items-center gap-2">
            {care.inCare ? <InCareBadge className="!px-3 !py-1 !text-[0.95rem]" /> : null}
            <LevelChip level={state.level} urgency={state.urgency} size="lg" showNumber subdued={care.inCare} className="max-sm:!gap-1.5 max-sm:!px-2.5 max-sm:!text-[0.8rem]" />
          </div>
          <div className="tnum text-[0.92rem] text-ink-2" data-testid="status-label">
            {line}
          </div>
        </div>
      </div>
      {v ? (
        <div className="mt-2.5 grid grid-cols-1 gap-x-8 gap-y-2.5 border-t border-hairline pt-2.5 lg:grid-cols-[auto_minmax(0,0.7fr)_minmax(0,1.3fr)_minmax(0,1.15fr)]">
          <dl className="grid grid-cols-[auto_auto] content-start gap-x-6 gap-y-2 max-lg:justify-start">
            <Fact label="Days postpartum" value={fmtDaysPostpartum(patient.delivered, t)} big />
            <Fact label="Age" value={String(v.age)} big />
          </dl>
          <div>
            <div className="eyebrow">Delivery · feeding</div>
            <p className="mt-0.5 text-[0.92rem] leading-snug">
              {v.delivery}. {v.feeding}.
            </p>
          </div>
          <div>
            <div className="eyebrow">Vignette (written for the simulation)</div>
            <p className="mt-0.5 text-[0.92rem] leading-snug">
              {v.summary} <span className="text-muted">{patient.story}.</span>
            </p>
          </div>
          <div>
            <div className="eyebrow">Risk factors</div>
            <ul className="mt-0.5 list-disc pl-5 text-[0.92rem] leading-snug">
              {v.risk_factors.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </div>
          {extras.length ? (
            <dl className="grid grid-cols-1 gap-x-8 gap-y-1.5 border-t border-hairline pt-2 sm:grid-cols-2 lg:col-span-4 lg:grid-cols-4" data-testid="vignette-extras">
              {extras.map((x) => (
                <div key={x.label}>
                  <dt className="eyebrow">{x.label}</dt>
                  <dd className="mt-0.5 text-[0.92rem] leading-snug">{x.value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
        </div>
      ) : (
        <div className="mt-2.5 border-t border-hairline pt-2.5">
          <div className="eyebrow">About this band</div>
          <p className="mt-0.5 max-w-[120ch] text-[0.92rem] leading-snug">
            {patient.story} <span className="text-muted">Days postpartum: not applicable.</span>
          </p>
        </div>
      )}
    </header>
  );
}

function Fact({ label, value, big = false }: { label: string; value: string; big?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="eyebrow">{label}</dt>
      <dd className={`tnum mt-0.5 ${big ? "text-[1.45rem] font-bold leading-tight" : "text-[0.95rem]"}`}>{value}</dd>
    </div>
  );
}

function MiniPhone() {
  return (
    <svg width="26" height="42" viewBox="0 0 30 48" aria-hidden>
      <rect x="1.5" y="1.5" width="27" height="45" rx="6.5" fill="#fff" stroke="var(--ink)" strokeWidth="2.2" />
      <rect x="10" y="5" width="10" height="2.6" rx="1.3" fill="var(--ink)" />
      <rect x="6" y="14" width="18" height="3" rx="1.5" fill="var(--hairline-strong)" />
      <rect x="6" y="21" width="13" height="3" rx="1.5" fill="var(--hairline-strong)" />
      <rect x="6" y="33" width="18" height="6" rx="3" fill="var(--accent)" />
    </svg>
  );
}
