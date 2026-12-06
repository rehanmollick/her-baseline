"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { MotherApp } from "@/components/mother/MotherApp";
import { PartnerScreen } from "@/components/mother/PartnerView";
import { DemoSlotContext } from "@/components/mother/parts";
import { DataTag } from "@/components/ui/DataTag";
import { LevelChip } from "@/components/ui/LevelChip";
import { PhoneFrame } from "@/components/ui/PhoneFrame";
import { type Live, useClock, useLive } from "@/lib/clock";
import { noAnswerSince, routedSince } from "@/lib/derive";
import { fmtDateTime, fmtRelative, fmtTime } from "@/lib/format";
import { useIndex, usePatient } from "@/lib/hooks";
import { stateAt } from "@/lib/state";
import type { LiveEvent, Patient, PatientState } from "@/lib/types";

/** One line per thing entered live for this patient, newest last: what the care team has in hand. */
function eventLine(r: LiveEvent): { who: string; text: string } {
  if (r.type === "checkin") {
    const yes = Object.values(r.answers ?? {}).filter(Boolean).length;
    return { who: "Her phone", text: r.quick ? "One-tap answer: rough night, she says she is fine" : `Check-in answered, ${yes} yes` };
  }
  if (r.type === "cuff") return { who: "Her phone", text: `Cuff reading ${r.systolic}/${r.diastolic}${r.heart_rate ? `, pulse ${r.heart_rate}` : ""}` };
  if (r.type === "care_partner") return { who: "Hand-off", text: `Someone she sent it to reports having called ${/911/.test(r.text) ? "911" : "the care line"}. Not an acknowledgement.` };
  if (r.type === "care_noanswer") return { who: "Her phone", text: "She called the care line and nobody picked up." };
  if (r.type === "care_ack") return { who: "Care team", text: "Acknowledged" };
  if (r.type === "care_outreach") return { who: "Care team", text: r.text };
  return { who: "Care team", text: ("text" in r && r.text) || "" };
}

function ClinicianSeat({ p, state, t, live }: { p: Patient; state: PatientState; t: number; live: Live }) {
  const routed = state.status === "routed";
  const acked = state.acknowledged_t !== null;
  const since = routed ? routedSince(p, state, t, live.responses) : null;
  const start = state.episode?.start_t ?? Infinity;
  const events = live.responses.filter((r) => r.t <= t && r.t >= start).slice(-6);
  const waiting = routed && !acked;
  const noAnswer = noAnswerSince(state, t, live.responses);
  return (
    <section
      className={`card flex flex-col gap-3 p-4 ${waiting ? "!border-[var(--l3-solid)] bg-l3-bg" : ""}`}
      data-testid="seat-clinician"
      data-acknowledged={acked ? "1" : "0"}
      data-status={state.status}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[1.15rem] font-bold">{p.display}</span>
        <DataTag tag={p.tag} size="sm" />
      </div>
      <LevelChip level={state.level} urgency={state.urgency} size="md" showNumber subdued={acked} className="max-w-full flex-wrap self-start !whitespace-normal max-sm:!gap-1.5 max-sm:!px-2.5 max-sm:!text-[0.8rem]" />
      {waiting ? (
        <p className="text-[1.02rem] font-bold text-l3" data-testid="seat-waiting">
          Not yet acknowledged{since !== null ? ` · routed ${fmtRelative(since, t)}` : ""}
        </p>
      ) : acked ? (
        <p className="text-[1.02rem] font-bold text-accent-strong">In care · acknowledged {fmtTime(state.acknowledged_t as number)}</p>
      ) : (
        <p className="text-[1.02rem] text-ink-2">
          {state.status === "checkin" ? "Check-in sent to her phone; waiting for her answers." : state.level === 1 ? "Watching quietly; she is not alerted." : "Nothing is waiting on anyone."}
        </p>
      )}
      {waiting && noAnswer !== null ? (
        <p className="text-[0.98rem] font-bold text-l3" data-testid="seat-no-answer">
          She called at {fmtTime(noAnswer)} and nobody picked up
        </p>
      ) : null}
      {state.route ? <p className="text-[0.98rem] leading-snug first-letter:uppercase">{state.route}</p> : null}
      {waiting ? (
        <button type="button" className="btn btn-primary !min-h-[48px] !text-[1.05rem]" onClick={() => live.addCareAck()} data-testid="seat-acknowledge">
          Acknowledge
        </button>
      ) : null}
      {events.length ? (
        <div className="border-t border-hairline pt-2.5">
          <div className="eyebrow">Entered live, this episode</div>
          <ul className="mt-1.5 space-y-1.5 text-[0.92rem]" data-testid="seat-events">
            {events.map((r, i) => {
              const e = eventLine(r);
              return (
                <li key={`${r.t}:${i}`} className="flex gap-2">
                  <span className="tnum w-[4.6rem] shrink-0 text-muted">{fmtTime(r.t)}</span>
                  <span>
                    <strong>{e.who}:</strong> {e.text}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
      <Link href={`/patient/${p.id}`} className="link text-[0.92rem] font-semibold">
        Open the full clinician page
      </Link>
    </section>
  );
}

function subscribeResize(cb: () => void) {
  window.addEventListener("resize", cb);
  window.addEventListener("herbaseline:tour-size", cb);
  return () => {
    window.removeEventListener("resize", cb);
    window.removeEventListener("herbaseline:tour-size", cb);
  };
}

function frameFit(): number {
  const tour = document.querySelector<HTMLElement>('[data-testid="tour"]');
  return Math.max(300, Math.min(700, window.innerHeight - (tour ? 386 + tour.offsetHeight : 436)));
}

/**
 * Three seats, one moment: her phone, the hand-off page and her row on the ward, side by side on
 * one demo clock. Every tap in one seat shows in the others. Nothing here is new logic; each seat
 * is the same component the app uses on its own page.
 */
export function Together() {
  const router = useRouter();
  const id = useSearchParams().get("patient") ?? "S-01";
  const index = useIndex();
  const loaded = usePatient(id);
  const clock = useClock();
  const live = useLive(id);
  // sized so both frames end above the clock bar: title, jump row and seat labels sit above them
  const frameHeight = useSyncExternalStore(subscribeResize, frameFit, () => 460);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const p = loaded.data;
  const state = useMemo(() => (p && clock.ready ? stateAt(p, clock.t, live.responses) : null), [p, clock.ready, clock.t, live.responses]);

  // Opened at a quiet moment, all three seats are blank: start where she has just been routed.
  const opened = useRef<string | null>(null);
  useEffect(() => {
    if (!p || !state || opened.current === p.id) return;
    opened.current = p.id;
    if (state.status === "routed" || state.status === "checkin") return;
    // only when the clock is untouched (the default start); a guided step or a scrub has its own time
    const start = index.data?.demo?.default;
    if (start === undefined || Math.abs(clock.t - start) > 60_000) return;
    const k = p.key_moments.find((m) => /routed|call now|severe/i.test(m.label));
    if (k) clock.setT(k.t);
  }, [p, state, clock, index.data]);

  if (loaded.error) return <div className="p-8 text-muted">This patient could not be loaded.</div>;
  if (!p || !state || !index.data) return <div className="flex min-h-[60dvh] items-center justify-center text-muted">Loading…</div>;
  const sims = index.data.patients.filter((x) => x.source === "simulated");

  return (
    <main className="mx-auto max-w-[1500px] px-3 pb-10 pt-5 sm:px-6" data-testid="together">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div>
          <div className="eyebrow">One loop, three people</div>
          <h1 className="page-title mt-1 !text-[clamp(1.6rem,1.2rem+1.2vw,2.1rem)]">All three views, one moment</h1>
          <p className="tour-hide mt-1 max-w-[70ch] text-[0.95rem] leading-snug text-muted">
            Her phone, the page she sends to someone she trusts, and her row on the ward, on one clock. Tap in any seat and watch the others.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2" data-testid="together-patients">
          {sims.map((x) => (
            <button
              key={x.id}
              type="button"
              aria-pressed={x.id === id}
              className={`btn btn-sm ${x.id === id ? "!border-accent !bg-accent-soft" : ""}`}
              onClick={() => router.replace(`/together?patient=${x.id}`)}
            >
              {x.display}
            </button>
          ))}
          <button type="button" className="btn btn-sm" onClick={() => live.reset()} data-testid="together-reset">
            Start over
          </button>
        </div>
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-2" data-testid="together-moments">
        <span className="eyebrow mr-1">Jump to</span>
        {p.key_moments.map((k, n) => {
          // the stage the clock is in now: at or after this moment and before the next one
          const next = p.key_moments[n + 1];
          const byClock = clock.t >= k.t && (!next || clock.t < next.t);
          // answers entered live can route her before the scripted moment: mark the stage she is actually in
          const routedIdx = p.key_moments.findIndex((m) => /routed|call now|severe/i.test(m.label));
          const liveRouted = state.status === "routed" && routedIdx >= 0 && clock.t < p.key_moments[routedIdx].t;
          const current = liveRouted ? n === routedIdx : byClock;
          return (
            <button
              key={`${k.t}:${k.label}`}
              type="button"
              aria-pressed={current}
              className={`btn btn-sm ${current ? "!border-accent !bg-accent-soft" : ""}`}
              onClick={() => clock.setT(k.t)}
              title={fmtDateTime(k.t)}
            >
              {k.label}
            </button>
          );
        })}
      </div>

      <div className="mt-4 grid grid-cols-1 items-start justify-items-center gap-6 lg:grid-cols-[auto_auto_minmax(0,24rem)] lg:justify-center lg:gap-8">
        <div className="flex flex-col items-center gap-2 max-sm:[zoom:0.86]" data-testid="seat-mother">
          <div className="eyebrow !text-accent">1 · Her phone</div>
          <PhoneFrame height={frameHeight} label={`${p.display} · her phone`}>
            <DemoSlotContext.Provider value={slot}>
              <MotherApp key={p.id} patient={p} state={state} t={clock.t} live={live} setT={clock.setT} />
            </DemoSlotContext.Provider>
          </PhoneFrame>
          <div ref={setSlot} className="w-full max-w-[390px] space-y-2 empty:hidden" data-testid="demo-slot" />
        </div>
        <div className="flex flex-col items-center gap-2 max-sm:[zoom:0.86]" data-testid="seat-partner">
          <div className="eyebrow !text-accent">2 · Someone she trusts</div>
          <PhoneFrame height={frameHeight} label="The page her hand-off opens">
            <PartnerScreen p={p} state={state} t={clock.t} live={live} />
          </PhoneFrame>
        </div>
        <div className="w-full" data-testid="seat-care">
          <div className="eyebrow mb-2 !text-accent">3 · Her care team</div>
          <ClinicianSeat p={p} state={state} t={clock.t} live={live} />
          <p className="mt-3 text-[0.88rem] leading-snug text-muted">
            The hand-off tap is reported to the care team and never counts as their acknowledgement. Only what she reports can route her; the band alone stops at a
            check-in.
          </p>
        </div>
      </div>
    </main>
  );
}
