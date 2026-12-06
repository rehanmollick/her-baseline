"use client";

// The care team's view of one mother, sized to sit next to her phone: who she is, what to do,
// why in one sentence, and her nights against her usual.

import { DataTag } from "@/components/ui/DataTag";
import { useLive } from "@/lib/clock";
import { DAY_MS } from "@/lib/config";
import { nameOf, subLineOf } from "@/lib/people";
import type { Patient, PatientState } from "@/lib/types";
import { HeroChart } from "@/components/care/HeroChart";
import { HerFeed } from "@/components/care/HerFeed";
import { plainHeadline, statusOf, toneColor, watchKind } from "@/components/care/loop";

export function StatusPill({ state, patient, size = "md" }: { state: PatientState; patient: Patient; size?: "md" | "lg" }) {
  const st = statusOf(state, watchKind(patient, state));
  const c = toneColor(st.tone);
  return (
    <span
      data-testid="status-pill"
      className={`inline-flex items-center gap-2.5 rounded-full font-semibold transition-colors duration-500 ${size === "lg" ? "h-11 px-5 text-[1rem]" : "h-9 px-4 text-[0.92rem]"}`}
      style={{ background: st.loud ? c.solid : c.soft, color: st.loud ? "#fff" : c.fg }}
    >
      <span className="relative flex h-2.5 w-2.5" style={{ color: st.loud ? "#fff" : c.solid }}>
        <span className={`absolute inset-0 rounded-full ${st.tone === "calm" ? "ring-2 ring-current ring-inset" : "bg-current"}`} />
        {st.loud ? <span className="hb-pulse absolute inset-0 rounded-full" /> : null}
      </span>
      {st.word}
    </span>
  );
}

/** Acknowledge, call, resolve: the care team's three moves, shown only when they make sense. */
export function CareActions({ patientId, state, size = "md" }: { patientId: string; state: PatientState; size?: "md" | "lg" }) {
  const live = useLive(patientId);
  const routed = state.status === "routed";
  const acked = state.acknowledged_t !== null;
  const h = size === "lg" ? "h-11" : "h-10";
  return (
    <>
      {routed && !acked ? (
        <button type="button" className={`btn btn-primary ${h} hb-rise`} data-testid="ack" onClick={() => live.addCareAck()}>
          Acknowledge
        </button>
      ) : null}
      {(routed && !state.outreach) || state.status === "checkin" ? (
        <button type="button" className={`btn ${h}`} data-testid="call-her" onClick={() => live.addCareOutreach("Called her")}>
          Call her
        </button>
      ) : null}
      {routed && acked ? (
        <button type="button" className={`btn btn-primary ${h} hb-rise`} data-testid="resolve" onClick={() => live.addResolved()}>
          Resolve
        </button>
      ) : null}
    </>
  );
}

export function CareSide({ patient, state, t, evidence }: { patient: Patient; state: PatientState; t: number; evidence?: React.ReactNode }) {
  const live = useLive(patient.id);
  const end = t + 1.5 * DAY_MS;
  const start = end - 10 * DAY_MS;
  return (
    <section className="flex min-w-0 flex-col rounded-[28px] bg-white p-6 shadow-[var(--shadow)] ring-1 ring-black/[0.05]" data-testid="care-side" data-status={state.status} data-urgency={state.urgency ?? ""} data-acked={state.acknowledged_t !== null ? "1" : "0"}>
      <div className="flex items-center justify-between gap-3">
        <span className="eyebrow">Care team view</span>
        <DataTag tag={patient.tag} size="sm" />
      </div>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h2 className="font-title text-[2.4rem] leading-none">{nameOf(patient)}</h2>
          <div className="mt-1.5 text-[0.9rem] text-muted">{subLineOf(patient, t)}</div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill state={state} patient={patient} />
          <CareActions patientId={patient.id} state={state} />
        </div>
      </div>
      <p key={plainHeadline(patient, state, t)} className="hb-rise mt-5 text-[1.25rem] font-medium leading-snug text-ink" data-testid="plain-headline">
        {plainHeadline(patient, state, t)}
      </p>
      <div className="mt-4 empty:hidden">
        <HerFeed live={live.responses} t={t} compact />
      </div>
      <div className={`mt-5 grid gap-4 ${evidence ? "xl:grid-cols-2" : ""}`}>
        {evidence ? <div className="min-w-0">{evidence}</div> : null}
        <div className="card-night min-w-0 px-5 pb-3 pt-4">
          <div className="mb-1 flex items-baseline justify-between">
            <div className="text-[0.9rem] font-medium text-white/85">Her nights vs her usual</div>
            <div className="text-[0.74rem] text-white/40">{patient.source === "simulated" ? "Simulated" : "Real band"} · nightly</div>
          </div>
          <HeroChart patient={patient} t={t} start={start} end={end} height={evidence ? 200 : 250} />
        </div>
      </div>
    </section>
  );
}
