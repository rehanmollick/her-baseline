"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { pause, resetAllLive, setT, useClock } from "@/lib/clock";
import { latestNight } from "@/lib/derive";
import { fmtShortDate } from "@/lib/format";
import { useIndex, usePatient } from "@/lib/hooks";
import type { Patient, TimelineEntry, WardIndex } from "@/lib/types";

/**
 * Guided demo: the three-minute story as steps. Each step goes to a page, sets the demo clock and
 * says in one or two sentences what to look at. It navigates, moves the clock, scrolls the panel a
 * step names into view and, on one step, presses Acknowledge; everything on screen is the real app.
 *
 * It renders inside the bottom bar (see AppShell.BottomBar) as a full-width strip docked directly
 * above the demo clock, so it takes its own room at the bottom of the page and never sits on top of
 * the content it describes.
 */
interface Moment {
  id: string;
  label: RegExp;
}

/** What a caption may read from the artifacts, so its numbers are the page's own. */
interface Ctx {
  index: WardIndex | null;
  wearer: Patient | null;
  /** The demo time this step sets, when known. */
  t: number | null;
}

interface Step {
  path: string;
  /** Patient whose key moment sets the clock, with a pattern on the moment's label. */
  moment?: Moment;
  /** Or the default demo time. */
  atDefault?: boolean;
  title: string;
  text: string | ((c: Ctx) => string);
  tryIt?: string;
  /** data-testid of the panel this step describes: scrolled into view above the strip. */
  focus?: string;
  /** On entering the step, press the patient page's Acknowledge button if it is there. */
  ack?: boolean;
  /** Said after "Back to <date>" when this step moves the clock backwards. */
  back?: string;
  /** A second place to look, opened from the caption without leaving the step. */
  link?: { label: string; path: string; moment: Moment; returnLabel: string };
}

/** Consecutive nights at Watch or above ending at the latest check-in entry at or before t. */
function nightsOffBaseline(p: { timeline: TimelineEntry[] } | undefined, t: number | null): number | null {
  if (!p || t === null) return null;
  const nights = p.timeline.filter((e) => e.kind === "night" && e.t <= t);
  const last = nights[nights.length - 1];
  if (!last || last.level < 2) return null;
  let n = 0;
  for (let k = nights.length - 1; k >= 0 && nights[k].level >= 1; k--) n++;
  return n >= 2 ? n : null;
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
    text: "Signals alone stop at a check-in. Her answers and thermometer reading routed her: a same-day call, with the reason in real units and the criterion it came from. On the ward she is now first, marked not yet acknowledged.",
    focus: "action-panel",
  },
  {
    path: "/patient/S-01",
    moment: { id: "S-01", label: /Routed to care team/ },
    title: "The nurse acknowledges",
    text: "The demo just pressed Acknowledge for you. The panel records who has it and since when, and the ward row drops from not yet acknowledged to in care.",
    tryIt: "Copy handover note.",
    focus: "action-panel",
    ack: true,
  },
  {
    path: "/mother?patient=S-01",
    moment: { id: "S-01", label: /Routed to care team/ },
    title: "Her phone: your care team is on this",
    text: "The loop closes on her side. The same acknowledgement changes her screen, so she is not left wondering whether anyone saw it.",
  },
  {
    path: "/patient/R-01",
    moment: { id: "R-01", label: /Mild watch/ },
    title: "Real band data: our own wearer",
    back: "on a real band",
    text: ({ wearer, t }) => {
      const night = wearer && t !== null ? latestNight(wearer, t) : null;
      const wa = night?.wavelength_agreement;
      const agree = wa ? `From the raw PPG, three wavelengths agree on ${wa.agree} of ${wa.checked} bursts that night` : "From the raw PPG, each burst is read once per wavelength";
      return `The night after a few drinks. Heart rate up, HRV down: a mild watch that cleared. ${agree}, and the pulse shape drifted past the threshold on this night only. One night, one person: an anecdote.`;
    },
    tryIt: "Scroll to the beat microscope: that night's average beat over the baseline beat.",
    focus: "ppg-panel",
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
    tryIt: "Press Acknowledge here too: this is the one that cannot wait.",
    focus: "action-panel",
  },
  {
    path: "/patient/S-03",
    moment: { id: "S-03", label: /Shock index/ },
    title: "Two more patterns",
    text: "A fast one, within hours: heart rate climbing while pulse amplitude falls, and a cuff reading that gives a shock index over 1, so emergency services first. And a slow one: a creep in heart rate and night breathing that did not stop after a reassuring first check-in.",
    link: { label: "Open S-04, the slow trend", path: "/patient/S-04", moment: { id: "S-04", label: /Trend continues/ }, returnLabel: "Back to S-03, the fast pattern" },
  },
  {
    path: "/patient/R-01",
    moment: { id: "R-01", label: /Hackathon week/ },
    title: "It asked our own teammate",
    text: ({ index, t }) => {
      const n = nightsOffBaseline(index?.patients.find((p) => p.id === "R-01"), t);
      return n
        ? `Real data again. After ${n} nights off baseline in a row during hackathon week, the engine raised a real check-in on our own teammate.`
        : "Real data again. During hackathon week the engine raised a real check-in on our own teammate.";
    },
  },
  {
    path: "/quiet",
    title: "Quiet by design",
    text: "One signal moving alone never asks her anything. Every ignored night is listed with its reason. The dial re-scores the whole engine at other thresholds, and the table below it injects a known change onto real nights.",
    tryIt: "Move the dial to 1 and back.",
    focus: "sensitivity-dial",
  },
  {
    path: "/sensor-bio",
    title: "Built on Sensor Bio",
    text: "REST API for every band and raw three-wavelength PPG for the pulse pipeline. Three colours tell us about motion, pulse size tells us about fit, and together they name the one night our own numbers were off.",
    focus: "wavelength-agreement",
  },
  {
    path: "/tonight?night=2026-12-01",
    title: "That night, replayed",
    text: "The loose-band night as it arrived: every burst of raw PPG checked by three colours and by pulse size, then the verdict the engine reached in the morning. Nothing on this page is simulated.",
    focus: "replay-stage",
  },
];

const KEY = "herbaseline:tour:v1";

function momentTime(m: Moment | undefined, index: WardIndex | null): number | null {
  if (!index || !m) return null;
  const p = index.patients.find((x) => x.id === m.id);
  const k = p?.key_moments.find((x) => m.label.test(x.label));
  return k ? k.t + 60_000 : null;
}

function stepTime(step: Step, index: WardIndex | null): number | null {
  if (!index) return null;
  if (step.atDefault) return index.demo.default;
  return momentTime(step.moment, index);
}

/** The first element with this testid that is actually laid out (pages keep hidden responsive copies). */
function visibleByTestId(id: string): HTMLElement | null {
  const els = document.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`);
  for (const el of els) if (el.getClientRects().length > 0) return el;
  return null;
}

/** Look for something on the page for a few seconds (pages load their data after navigation). */
function waitFor(find: () => boolean, tries = 24, everyMs = 180): () => void {
  let left = tries;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const tick = () => {
    if (find() || --left <= 0) return;
    timer = setTimeout(tick, everyMs);
  };
  timer = setTimeout(tick, everyMs);
  return () => {
    if (timer) clearTimeout(timer);
  };
}

export function GuidedTour() {
  const router = useRouter();
  const pathname = usePathname() ?? "/";
  const search = useSearchParams();
  const clock = useClock();
  const { data: index } = useIndex();
  const [i, setI] = useState<number | null>(null);
  // the team wearer's nights, for the caption that quotes that night's wavelength agreement
  const { data: wearer } = usePatient(i === null ? null : "R-01");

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

  const here = pathname + (search?.toString() ? `?${search.toString()}` : "");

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
      if (here !== step.path) router.push(step.path);
    },
    [here, router],
  );

  const step = i === null ? null : STEPS[i];
  const t = useMemo(() => (step ? stepTime(step, index) : null), [step, index]);
  const prevT = useMemo(() => {
    if (i === null) return null;
    for (let k = i - 1; k >= 0; k--) {
      const pt = stepTime(STEPS[k], index);
      if (pt !== null) return pt;
    }
    return null;
  }, [i, index]);

  // move the demo clock when the step changes (and once the clock store is ready)
  useEffect(() => {
    if (t === null || !clock.ready) return;
    pause();
    setT(t);
  }, [t, clock.ready, i]);

  // Bring the panel this step describes into view, just under the top bar; otherwise start at the top.
  const stepPath = step ? step.path.split("?")[0] : null;
  const onStepPage = stepPath !== null && pathname === stepPath;
  useEffect(() => {
    if (i === null || !onStepPage) return;
    const focus = STEPS[i].focus;
    if (!focus) {
      window.scrollTo({ top: 0 });
      return;
    }
    let again: ReturnType<typeof setTimeout> | null = null;
    const show = (el: HTMLElement) => {
      el.style.scrollMarginTop = "4.5rem";
      el.scrollIntoView({ block: "start" });
    };
    const stop = waitFor(() => {
      const el = visibleByTestId(focus);
      if (!el) return false;
      show(el);
      // once more after the page has settled (charts and late data move things)
      again = setTimeout(() => {
        const el2 = visibleByTestId(focus);
        if (el2) show(el2);
      }, 700);
      return true;
    });
    return () => {
      stop();
      if (again) clearTimeout(again);
    };
  }, [i, onStepPage]);

  // The Acknowledge step: press the patient page's own button, once, if it is there.
  useEffect(() => {
    if (i === null || !onStepPage || !STEPS[i].ack || !clock.ready) return;
    return waitFor(() => {
      const btn = visibleByTestId("ack-button");
      if (!btn) return false;
      btn.click();
      return true;
    });
  }, [i, onStepPage, clock.ready]);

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

  const text = typeof step.text === "function" ? step.text({ index, wearer, t }) : step.text;
  // a half-line when the clock moves backwards, so nobody has to ask why the date went back
  const wentBack = t !== null && prevT !== null && t < prevT - 6 * 3_600_000;
  const link = step.link;
  const onLink = Boolean(link && pathname === link.path.split("?")[0]);
  const openLink = () => {
    if (!link) return;
    const lt = momentTime(link.moment, index);
    if (lt !== null && clock.ready) {
      pause();
      setT(lt);
    }
    router.push(link.path);
  };
  const closeLink = () => {
    if (t !== null && clock.ready) {
      pause();
      setT(t);
    }
    router.push(step.path);
  };
  const linkT = link ? momentTime(link.moment, index) : null;

  return (
    <aside className="border-t-2 border-ink bg-surface shadow-[0_-8px_26px_rgba(20,33,30,0.14)]" aria-label="Guided demo" data-testid="tour" data-step={i + 1}>
      <div className="mx-auto flex max-w-[1500px] flex-col gap-x-5 gap-y-2 px-3 py-2 sm:px-6 lg:flex-row lg:items-center">
        <div className="shrink-0 lg:w-[15.5rem]">
          <div className="eyebrow">
            Guided demo · <span className="tnum">{i + 1}</span> of <span className="tnum">{STEPS.length}</span>
          </div>
          <div className="font-title text-[1.14rem] leading-tight">{step.title}</div>
        </div>
        <p className="min-w-0 flex-1 text-[0.94rem] leading-snug" data-testid="tour-text">
          {wentBack && t !== null ? (
            <strong data-testid="tour-back-note">
              Back to {fmtShortDate(t)}
              {step.back ? `, ${step.back}` : ""}.{" "}
            </strong>
          ) : null}
          {text}
          {step.tryIt ? <span className="text-accent-strong"> Try it: {step.tryIt}</span> : null}
          {link ? (
            <>
              {" "}
              <button type="button" className="link cursor-pointer font-bold" onClick={onLink ? closeLink : openLink} data-testid="tour-link">
                {onLink ? link.returnLabel : `${link.label}${linkT !== null && t !== null && linkT < t - 6 * 3_600_000 ? ` (back on ${fmtShortDate(linkT)})` : ""}`}
              </button>
            </>
          ) : null}
        </p>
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
      </div>
    </aside>
  );
}
