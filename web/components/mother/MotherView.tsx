"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState, useSyncExternalStore } from "react";
import { DataTag } from "@/components/ui/DataTag";
import { LevelChip } from "@/components/ui/LevelChip";
import { PhoneFrame } from "@/components/ui/PhoneFrame";
import { liveResponses, useClock, useLive } from "@/lib/clock";
import { capitalize, fmtDateTime, statusLabel } from "@/lib/format";
import { useIndex, usePatient } from "@/lib/hooks";
import { stateAt } from "@/lib/state";
import type { KeyMoment, PatientIndex, PatientState } from "@/lib/types";
import { MotherApp } from "./MotherApp";
import { DemoSlotContext } from "./parts";

const DEFAULT_PATIENT = "S-01";
const PHONE_QUERY = "(max-width: 480px)";

function subscribeMedia(query: string) {
  return (cb: () => void) => {
    const m = window.matchMedia(query);
    m.addEventListener("change", cb);
    window.addEventListener("resize", cb);
    return () => {
      m.removeEventListener("change", cb);
      window.removeEventListener("resize", cb);
    };
  };
}
const subscribePhone = subscribeMedia(PHONE_QUERY);

export function useIsPhone(): boolean {
  return useSyncExternalStore(
    subscribePhone,
    () => window.matchMedia(PHONE_QUERY).matches,
    () => false,
  );
}

/** Height for the phone frame that fits between the top bar and the demo clock. */
function subscribeFrame(cb: () => void) {
  window.addEventListener("resize", cb);
  // the guided demo's strip takes room above the clock while it is open
  window.addEventListener("herbaseline:tour-size", cb);
  return () => {
    window.removeEventListener("resize", cb);
    window.removeEventListener("herbaseline:tour-size", cb);
  };
}

export function useFrameHeight(): number {
  return useSyncExternalStore(
    subscribeFrame,
    // Top bar (57px) + page padding + frame bezel + caption above; demo clock and footer (about 110px) below,
    // plus the guided demo's strip when it is open.
    () => {
      const tour = document.querySelector<HTMLElement>('[data-testid="tour"]');
      return Math.max(440, Math.min(780, window.innerHeight - 236 - (tour ? tour.offsetHeight : 0)));
    },
    () => 700,
  );
}

function shortStory(p: PatientIndex): string {
  if (p.id === "R-01") return "Team wearer, real band";
  if (p.source === "real") return "Volunteer band";
  return p.story;
}

function Switcher({ patients, current }: { patients: PatientIndex[]; current: string }) {
  const lead = patients.filter((p) => p.source === "simulated" || p.id === "R-01");
  const rest = patients.filter((p) => !lead.includes(p));
  return (
    <nav aria-label="Choose whose phone to show" data-testid="patient-switcher">
      <div className="eyebrow">Whose phone</div>
      <ul className="mt-2 space-y-1.5">
        {lead.map((p) => {
          const active = p.id === current;
          return (
            <li key={p.id}>
              <Link
                href={`/mother?patient=${p.id}`}
                replace
                scroll={false}
                aria-current={active ? "page" : undefined}
                data-testid={`switch-${p.id}`}
                className={`block rounded-xl border-[1.5px] px-3 py-1.5 no-underline transition-colors ${
                  active ? "border-accent bg-accent-soft" : "border-hairline bg-surface hover:border-accent"
                }`}
              >
                <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                  <span className="tnum whitespace-nowrap text-[0.98rem] font-bold">{p.display}</span>
                  <DataTag tag={p.tag} size="sm" />
                </span>
                <span className="mt-0.5 block truncate text-[0.84rem] leading-snug text-muted" title={shortStory(p)}>
                  {shortStory(p)}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {rest.length ? (
        <div className="mt-3">
          <div className="text-[0.8rem] text-muted">Background ward (real bands)</div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {rest.map((p) => (
              <Link
                key={p.id}
                href={`/mother?patient=${p.id}`}
                replace
                scroll={false}
                aria-current={p.id === current ? "page" : undefined}
                className={`btn btn-sm tnum no-underline ${p.id === current ? "btn-selected" : ""}`}
              >
                {p.id}
              </Link>
            ))}
          </div>
        </div>
      ) : null}
    </nav>
  );
}

function CareTeamPanel({
  patient,
  state,
  t,
  moments,
  setT,
  liveCount,
  onClearLive,
  setSlot,
}: {
  patient: PatientIndex;
  state: PatientState;
  t: number;
  moments: KeyMoment[];
  setT: (t: number) => void;
  liveCount: number;
  onClearLive: () => void;
  setSlot: (el: HTMLElement | null) => void;
}) {
  return (
    <aside className="space-y-4" data-testid="care-panel">
      <section className="card p-4">
        <div className="eyebrow">What the care team sees right now</div>
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <LevelChip level={state.level} urgency={state.urgency} size="md" showNumber className="max-w-full flex-wrap !whitespace-normal" />
        </div>
        <p className="mt-2.5 text-[0.98rem] font-semibold leading-snug" data-testid="care-status">
          {statusLabel(state.status)}
        </p>
        {state.route ? (
          <p className="mt-1 text-[0.95rem] leading-snug text-ink-2" data-testid="care-route">
            {capitalize(state.route)}.
          </p>
        ) : null}
        {state.status === "watch" ? (
          <p className="mt-2 rounded-lg bg-surface-2 px-3 py-2 text-[0.88rem] leading-snug text-ink-2">
            A watch is for the care team only. Her phone says the same thing as on a quiet day: only the date and her sleep summary change.
          </p>
        ) : null}
        <Link href={`/patient/${patient.id}`} className="link mt-3 inline-block text-[0.95rem] font-semibold" data-testid="care-link">
          Open {patient.display} in the clinician view
        </Link>
      </section>

      <section className="card border-dashed p-4 has-[[data-testid=demo-slot]:empty]:hidden" data-testid="presenter-controls">
        <div className="eyebrow">Presenter controls · not part of her app</div>
        <div ref={setSlot} className="peer mt-2.5 space-y-2 empty:hidden" data-testid="demo-slot" />
        <p className="mt-1.5 hidden text-[0.88rem] leading-snug text-muted peer-empty:block">No shortcut for this screen.</p>
      </section>

      {moments.length ? (
        <section className="card p-4">
          <div className="eyebrow">Jump to a key moment</div>
          <ul className="mt-2.5 space-y-1.5">
            {moments.map((k) => {
              const active = Math.abs(k.t - t) < 60 * 1000;
              return (
                <li key={`${k.t}:${k.label}`}>
                  <button
                    type="button"
                    onClick={() => setT(k.t)}
                    aria-pressed={active}
                    data-testid="key-moment"
                    className="btn w-full !justify-between !rounded-xl !px-3 !py-2 text-left"
                  >
                    <span className="text-[0.9rem] leading-snug">{k.label}</span>
                    <span className="tnum shrink-0 text-[0.76rem] font-normal text-muted">{fmtDateTime(k.t)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {liveCount ? (
        <section className="card p-4">
          <div className="eyebrow">Entered during this demo</div>
          <p className="mt-1.5 text-[0.9rem] leading-snug text-ink-2">
            {liveCount} {liveCount === 1 ? "response" : "responses"} typed into the phone. They replace the scripted answers for this patient.
          </p>
          <button type="button" className="btn btn-sm mt-2.5" onClick={onClearLive} data-testid="clear-live">
            Clear and use the script
          </button>
        </section>
      ) : null}
    </aside>
  );
}

export function MotherView() {
  const params = useSearchParams();
  const index = useIndex();
  const requested = params.get("patient") || DEFAULT_PATIENT;
  const known = index.data?.patients ?? [];
  const id = known.length && !known.some((p) => p.id === requested) ? DEFAULT_PATIENT : requested;
  const loaded = usePatient(id);
  const clock = useClock();
  const live = useLive(id);
  const isPhone = useIsPhone();
  const frameHeight = useFrameHeight();
  // Presenter shortcuts from inside the app are drawn here, outside her screen.
  const [slot, setSlot] = useState<HTMLElement | null>(null);

  const patient = loaded.data;
  const state = useMemo(
    () => (patient && clock.ready ? stateAt(patient, clock.t, live.responses) : null),
    [patient, clock.ready, clock.t, live.responses],
  );

  if (index.error || loaded.error) {
    return (
      <div className="mx-auto max-w-xl p-8">
        <div className="card p-6">
          <h1 className="section-title">The app could not load its data</h1>
          <p className="mt-2 text-ink-2">{index.error || loaded.error}</p>
          <p className="mt-2 text-muted">Run the pipeline to write the artifacts, then reload.</p>
        </div>
      </div>
    );
  }
  if (!patient || !state || !index.data) {
    return (
      <div className="flex min-h-[60dvh] items-center justify-center text-muted" data-testid="mother-loading">
        Loading…
      </div>
    );
  }

  if (isPhone) {
    // A real phone: the app is the whole screen. Presenter controls sit under the footer.
    const demo = (
      <details open className="!flex-none border-t border-hairline bg-surface px-5 py-2 text-[0.9rem]" data-testid="phone-demo">
        <summary className="flex min-h-[48px] cursor-pointer items-center font-semibold text-muted">
          Demo controls · {patient.display} · {fmtDateTime(clock.t)}
        </summary>
        <div className="space-y-3 pb-4">
          <div ref={setSlot} className="space-y-2 empty:hidden" data-testid="demo-slot" />
          <div className="flex flex-wrap gap-2">
            {index.data.patients.map((p) => (
              <Link
                key={p.id}
                href={`/mother?patient=${p.id}`}
                replace
                className={`btn tnum !min-h-[48px] no-underline ${p.id === id ? "btn-selected" : ""}`}
              >
                {p.id}
              </Link>
            ))}
          </div>
          {patient.key_moments.map((k) => (
            <button key={`${k.t}:${k.label}`} type="button" className="btn !min-h-[48px] w-full !justify-between !rounded-xl text-left" onClick={() => clock.setT(k.t)}>
              <span>{k.label}</span>
              <span className="tnum shrink-0 text-[0.76rem] font-normal text-muted">{fmtDateTime(k.t)}</span>
            </button>
          ))}
          <Link href="/" className="link inline-flex min-h-[48px] items-center font-semibold">
            Clinician ward
          </Link>
        </div>
      </details>
    );
    return (
      <div className="absolute inset-x-0 top-0 z-50 flex min-h-dvh flex-col bg-paper [&>*]:flex-1" data-testid="mother-fullbleed">
        <DemoSlotContext.Provider value={slot}>
          <MotherApp key={patient.id} patient={patient} state={state} t={clock.t} live={live} setT={clock.setT} fullBleed />
        </DemoSlotContext.Provider>
        {demo}
      </div>
    );
  }

  return (
    <div className="mx-auto grid max-w-[1240px] grid-cols-1 items-start gap-6 px-4 py-5 md:grid-cols-2 lg:grid-cols-[270px_auto_minmax(0,330px)] lg:justify-center lg:gap-10">
      <div className="order-2 lg:order-1">
        <h1 className="section-title">Mother&apos;s app</h1>
        <p className="mb-4 mt-1 text-[0.92rem] leading-snug text-muted">
          Her phone, on the same demo clock as the clinician view.
        </p>
        <Switcher patients={index.data.patients} current={id} />
      </div>
      <div className="order-1 flex justify-center md:col-span-2 lg:order-2 lg:col-span-1">
        <PhoneFrame height={frameHeight} label={`${patient.display} · her phone`}>
          <DemoSlotContext.Provider value={slot}>
            <MotherApp key={patient.id} patient={patient} state={state} t={clock.t} live={live} setT={clock.setT} />
          </DemoSlotContext.Provider>
        </PhoneFrame>
      </div>
      <div className="order-3">
        <CareTeamPanel
          patient={patient}
          state={state}
          t={clock.t}
          moments={patient.key_moments}
          setT={clock.setT}
          liveCount={liveResponses(live.responses).length}
          onClearLive={live.reset}
          setSlot={setSlot}
        />
      </div>
    </div>
  );
}
