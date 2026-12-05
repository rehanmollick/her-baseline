"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { pause, resetAllLive, setT, useClock } from "@/lib/clock";
import { useIndex } from "@/lib/hooks";
import type { WardIndex } from "@/lib/types";

/**
 * Guided demo: the three-minute story as steps. Each step goes to a page, sets the demo clock and
 * says in one or two sentences what to look at. It only navigates and moves the clock; everything
 * on screen is the real app.
 */
interface Step {
  path: string;
  /** Patient whose key moment sets the clock, with a pattern on the moment's label. */
  moment?: { id: string; label: RegExp };
  /** Or the default demo time. */
  atDefault?: boolean;
  title: string;
  text: string;
  tryIt?: string;
}

const STEPS: Step[] = [
  {
    path: "/ward",
    atDefault: true,
    title: "A quiet ward",
    text: "Postpartum patients ranked by who is waiting on someone. Today nobody is. Every row leads with a reason, measured against that mother's own baseline.",
  },
  {
    path: "/patient/S-01",
    moment: { id: "S-01", label: /Watch: first night/ },
    title: "One night off her baseline",
    text: "Heart rate and breathing moved together against her own usual range. That is a Watch: the clinician sees it, with the numbers.",
  },
  {
    path: "/mother?patient=S-01",
    moment: { id: "S-01", label: /Watch: first night/ },
    title: "Her phone, same moment",
    text: "Calm. One rough night never alerts her. Level 1 looks exactly like Level 0 on her side.",
  },
  {
    path: "/mother?patient=S-01",
    moment: { id: "S-01", label: /Check-in sent/ },
    title: "A second night, and temperature joins",
    text: "Now her phone asks a few plain questions, one per screen.",
    tryIt: "Answer them yourself, or press Next to use her scripted answers.",
  },
  {
    path: "/patient/S-01",
    moment: { id: "S-01", label: /Routed to care team/ },
    title: "Her answers decide the routing",
    text: "Signals alone stop at a check-in. Her answers and thermometer reading routed her: a same-day call, with the reason in real units and the criterion it came from.",
    tryIt: "Press Acknowledge, then open her phone again. Try Copy handover note.",
  },
  {
    path: "/ward",
    moment: { id: "S-01", label: /Routed to care team/ },
    title: "The ward re-ranks",
    text: "She is at the top, marked not yet acknowledged, until someone on the care team picks it up.",
  },
  {
    path: "/patient/R-01",
    moment: { id: "R-01", label: /Mild watch/ },
    title: "Real band data: our own wearer",
    text: "The night after a few drinks. Heart rate up, HRV down: a mild watch that cleared. From the raw PPG, three wavelengths agree on the beats, and the pulse shape drifted past the threshold on this night only. One night, one person: an anecdote.",
    tryIt: "Scroll to the beat microscope: that night's average beat over the baseline beat.",
  },
  {
    path: "/patient/S-02",
    moment: { id: "S-02", label: /Cuff reading requested/ },
    title: "The same drift, on a simulated mother",
    text: "Day 5, heart rate normal, no history of high blood pressure. Her pulse shape drifted on two nights, so the next step is the real measurement.",
  },
  {
    path: "/mother?patient=S-02",
    moment: { id: "S-02", label: /Cuff reading requested/ },
    title: "Two cuff readings",
    text: "A few symptom questions, then a guided cuff flow.",
    tryIt: "Enter 152 over 96, then 164 over 108. Or press Next for her scripted readings.",
  },
  {
    path: "/patient/S-02",
    moment: { id: "S-02", label: /Severe range/ },
    title: "Severe range: call now",
    text: "A published threshold crossed on a cuff reading. Her phone shows unmistakable call-now guidance and the clinician sees the readings and the criterion.",
  },
  {
    path: "/patient/S-03",
    moment: { id: "S-03", label: /Shock index/ },
    title: "A fast pattern, within hours",
    text: "Heart rate climbing against the same time of day while pulse amplitude falls. Her answers and a cuff reading give a shock index over 1: emergency services first.",
  },
  {
    path: "/patient/S-04",
    moment: { id: "S-04", label: /Trend continues/ },
    title: "A slow trend, and a second question",
    text: "Her first check-in was reassuring. The creep in heart rate and night breathing did not stop, so a targeted check-in followed days later.",
  },
  {
    path: "/patient/R-01",
    moment: { id: "R-01", label: /Hackathon week/ },
    title: "It asked our own teammate",
    text: "Real data again. After three rough nights in hackathon week the engine raised a real check-in on our own wearer.",
  },
  {
    path: "/quiet",
    title: "Quiet by design",
    text: "One signal moving alone never asks her anything. Every ignored night is listed with its reason. The dial re-scores the whole engine at other thresholds, and the table below it injects a known change onto real nights.",
    tryIt: "Move the dial to 1 and back.",
  },
  {
    path: "/sensor-bio",
    title: "Built on Sensor Bio",
    text: "REST API over HTTP/2 for every band, raw three-wavelength PPG for the pulse pipeline, three wavelengths as a trust check, and our own numbers checked against Sensor Bio's, including the one night that does not match.",
  },
];

const KEY = "herbaseline:tour:v1";

function stepTime(step: Step, index: WardIndex | null): number | null {
  if (!index) return null;
  if (step.atDefault) return index.demo.default;
  if (!step.moment) return null;
  const p = index.patients.find((x) => x.id === step.moment?.id);
  const m = p?.key_moments.find((k) => step.moment?.label.test(k.label));
  return m ? m.t + 60_000 : null;
}

export function GuidedTour() {
  const router = useRouter();
  const pathname = usePathname() ?? "/";
  const search = useSearchParams();
  const clock = useClock();
  const { data: index } = useIndex();
  const [i, setI] = useState<number | null>(null);

  // restore after a reload
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(KEY);
      if (raw !== null) {
        const n = Number(raw);
        // eslint-disable-next-line react-hooks/set-state-in-effect
        if (Number.isInteger(n) && n >= 0 && n < STEPS.length) setI(n);
      }
    } catch {
      /* private mode */
    }
  }, []);

  const go = useCallback(
    (n: number | null) => {
      setI(n);
      try {
        if (n === null) sessionStorage.removeItem(KEY);
        else sessionStorage.setItem(KEY, String(n));
      } catch {
        /* private mode */
      }
      if (n === null) return;
      const step = STEPS[n];
      const here = pathname + (search?.toString() ? `?${search.toString()}` : "");
      if (here !== step.path) router.push(step.path);
    },
    [pathname, router, search],
  );

  const step = i === null ? null : STEPS[i];
  const t = useMemo(() => (step ? stepTime(step, index) : null), [step, index]);

  // move the demo clock when the step changes (and once the clock store is ready)
  useEffect(() => {
    if (t === null || !clock.ready) return;
    pause();
    setT(t);
  }, [t, clock.ready, i]);

  const start = useCallback(() => {
    resetAllLive();
    go(0);
  }, [go]);

  // other pages can start the tour (the ward header has a button for narrower screens)
  useEffect(() => {
    window.addEventListener("herbaseline:tour-start", start);
    return () => window.removeEventListener("herbaseline:tour-start", start);
  }, [start]);

  if (step === null || i === null) {
    return (
      <button
        type="button"
        onClick={start}
        className="fixed right-4 top-[9px] z-50 hidden rounded-full border-[1.5px] border-accent bg-surface px-4 py-[7px] text-[0.92rem] font-bold text-accent hover:bg-accent-soft min-[1340px]:block"
        data-testid="tour-start"
      >
        Guided demo
      </button>
    );
  }

  return (
    <aside
      className="fixed bottom-[112px] left-1/2 z-50 flex w-[min(94vw,880px)] -translate-x-1/2 flex-col gap-3 rounded-2xl border-[1.5px] border-ink bg-surface px-5 py-3.5 shadow-[0_14px_44px_rgba(20,33,30,0.25)] sm:flex-row sm:items-center"
      aria-label="Guided demo"
      data-testid="tour"
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-3">
          <span className="eyebrow shrink-0">
            Guided demo · <span className="tnum">{i + 1}</span> of <span className="tnum">{STEPS.length}</span>
          </span>
          <span className="font-title text-[1.18rem] leading-tight">{step.title}</span>
        </div>
        <p className="mt-1 text-[0.96rem] leading-snug">
          {step.text}
          {step.tryIt ? <span className="text-accent-strong"> Try it: {step.tryIt}</span> : null}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <button type="button" className="btn btn-sm" disabled={i === 0} onClick={() => go(i - 1)} data-testid="tour-back">
          Back
        </button>
        {i < STEPS.length - 1 ? (
          <button type="button" className="btn btn-primary btn-sm" onClick={() => go(i + 1)} data-testid="tour-next">
            Next
          </button>
        ) : (
          <button type="button" className="btn btn-primary btn-sm" onClick={() => go(null)} data-testid="tour-done">
            Done
          </button>
        )}
        <button type="button" className="ml-1 text-[0.86rem] font-bold text-muted underline" onClick={() => go(null)} data-testid="tour-exit">
          Exit
        </button>
      </div>
    </aside>
  );
}
