"use client";

// Story mode: her phone on the left, her care team's view on the right, both live. Next moves the
// clock to the next moment in her data. Her answers and readings are typed by whoever is watching,
// and the rules decide what happens.

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { HerApp } from "@/components/her/HerApp";
import { Phone } from "@/components/her/HerView";
import { PhoneSkeleton } from "@/components/her/PhoneSkeleton";
import { setT, startScene, useClock, useLive } from "@/lib/clock";
import { usePatient } from "@/lib/hooks";
import { liveStateAt } from "@/lib/liveState";
import { CareSide } from "./CareSide";
import { QuietBeat } from "./QuietBeat";
import { PulseShape } from "@/components/care/PulseShape";
import { beatOf, STEPS, STORIES, type StoryDef } from "./stories";

export function Story({ slug }: { slug: StoryDef["slug"] }) {
  const def = STORIES[slug];
  const other = STORIES[slug === "maya" ? "priya" : "maya"];
  const { data: patient } = usePatient(def.patient);
  const clock = useClock();
  const live = useLive(def.patient);
  const [started, setStarted] = useState<string | null>(null);
  const [quietFor, setQuietFor] = useState<string | null>(null);

  // every story starts clean: her answers cleared, the clock at the first beat
  useEffect(() => {
    if (!clock.ready || started === slug) return;
    startScene(def.patient, def.beats[0]);
    // the scene lives on the server; this only records that this page has started it
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setStarted(slug);
  }, [clock.ready, slug, def, started]);

  const t = clock.t;
  const state = useMemo(() => (patient && clock.ready ? liveStateAt(patient, t, live.responses) : null), [patient, clock.ready, t, live.responses]);
  const beat = state ? beatOf(def, state, t) : null;
  const ready = Boolean(patient && state && started === slug);

  const next = () => {
    if (!beat) return;
    if (beat.turn === "next") setT(def.beats[beat.step + 1]);
  };
  const quiet = quietFor === slug && Boolean(beat?.complete);
  const restart = () => {
    setQuietFor(null);
    startScene(def.patient, def.beats[0]);
  };

  return (
    <main className="mx-auto max-w-[1440px] px-4 pb-4 pt-4 sm:px-8" data-testid="story" data-slug={slug} data-step={beat?.step ?? -1} data-turn={beat?.turn ?? ""} data-complete={beat?.complete ? "1" : "0"}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="eyebrow">{def.condition}</div>
          <h1 className="font-title mt-0.5 text-[2.1rem] leading-none">{def.title}</h1>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" className="btn btn-ghost h-11" onClick={restart} data-testid="story-restart">
            Restart
          </button>
          {beat?.complete && !quiet ? (
            <button type="button" className="btn btn-primary h-11 px-6" onClick={() => setQuietFor(slug)} data-testid="story-quiet">
              Quiet by design <span aria-hidden>→</span>
            </button>
          ) : beat?.complete ? (
            <Link href={`/story/${other.slug}`} className="btn btn-primary h-11 px-6 no-underline" data-testid="story-other">
              {other.title} →
            </Link>
          ) : (
            <button type="button" className="btn btn-primary h-11 min-w-[132px] px-6 disabled:cursor-default disabled:opacity-40" onClick={next} disabled={!ready || beat?.turn !== "next"} data-testid="story-next">
              {beat && beat.turn !== "next" ? (beat.turn === "her" ? "Her turn" : "Your turn") : "Next"}
              {beat?.turn === "next" ? <span aria-hidden>→</span> : null}
            </button>
          )}
        </div>
      </div>

      <StoryBar step={beat?.step ?? 0} complete={Boolean(beat?.complete)} quiet={quiet} />
      <div className="mt-2 text-[0.8rem] font-semibold text-[#5b54d6] sm:hidden" data-testid="story-step-name">
        {quiet ? "Quiet by design" : beat?.complete ? "Done" : `${(beat?.step ?? 0) + 1} of 5 · ${STEPS[beat?.step ?? 0].label}`}
      </div>

      <div className="mt-3 flex min-h-[48px] flex-wrap items-baseline gap-x-5 gap-y-1">
        <p key={quiet ? "quiet" : beat?.caption} className="hb-rise font-title text-[1.75rem] leading-tight text-ink" data-testid="story-caption">
          {quiet ? "A real rough night. Fixed limits alarm; we stay quiet." : (beat?.caption ?? " ")}
        </p>
        {beat?.hint && !quiet ? (
          <p key={beat.hint} className="hb-rise flex items-center gap-2 text-[0.95rem] font-medium text-[#5b54d6]" data-testid="story-hint">
            {beat.turn === "her" ? <span aria-hidden className="hb-nudge-left">←</span> : null}
            {beat.hint}
            {beat.turn === "care" ? <span aria-hidden className="hb-nudge-right">→</span> : null}
          </p>
        ) : null}
      </div>

      {quiet ? (
        <div className="mt-3">
          <QuietBeat />
        </div>
      ) : null}
      <div className={`mt-3 grid items-start gap-6 lg:grid-cols-[auto_minmax(0,1fr)] ${quiet ? "hidden" : ""}`}>
        <div className="flex justify-center">
          <Phone className="hb-phone-story">{ready && patient ? <HerApp key={patient.id} patient={patient} /> : <PhoneSkeleton />}</Phone>
        </div>
        {ready && patient && state ? <CareSide patient={patient} state={state} t={t} evidence={slug === "maya" && beat?.step === 1 ? <PulseShape patient={patient} t={t} compact /> : null} /> : <div className="h-[420px] animate-pulse rounded-[28px] bg-white/60" />}
      </div>
    </main>
  );
}

function StoryBar({ step, complete, quiet }: { step: number; complete: boolean; quiet: boolean }) {
  return (
    <ol className="mt-4 grid grid-cols-[repeat(5,minmax(0,1fr))_minmax(0,0.8fr)] gap-2" data-testid="story-bar">
      {STEPS.map((s, i) => {
        const done = complete || i < step;
        const now = !complete && i === step;
        return (
          <li key={s.key} data-step={s.key} data-state={done ? "done" : now ? "now" : "todo"} className="min-w-0">
            <div className="h-1.5 overflow-hidden rounded-full bg-black/[0.07]">
              <div className="h-full rounded-full transition-all duration-700 ease-out" style={{ width: done || now ? "100%" : "0%", background: done ? "#16171a" : "#5b54d6" }} />
            </div>
            <div className={`mt-2 truncate text-[0.86rem] font-semibold transition-colors max-sm:hidden ${now ? "text-[#5b54d6]" : done ? "text-ink" : "text-muted/60"}`}>
              <span className="tnum mr-1.5 opacity-60">{i + 1}</span>
              {s.label}
            </div>
          </li>
        );
      })}
      <li data-step="quiet" data-state={quiet ? "now" : "todo"} className="min-w-0">
        <div className="h-1.5 overflow-hidden rounded-full border border-dashed border-black/15">
          <div className="h-full rounded-full bg-[#3fa37c] transition-all duration-700 ease-out" style={{ width: quiet ? "100%" : "0%" }} />
        </div>
        <div className={`mt-2 truncate text-[0.86rem] font-semibold max-sm:hidden ${quiet ? "text-[#23704f]" : "text-muted/50"}`}>
          <span className="tnum mr-1.5 opacity-60">+</span>
          Quiet by design
        </div>
      </li>
    </ol>
  );
}
