"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { pause, resetAllLive, setT, useAllLive, useClock, useLive } from "@/lib/clock";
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
  /** Taps and typing the demo can perform on her phone, so a Next-only viewer still sees her answer. */
  auto?: AutoAction[];
  /** One page worth opening from this step; the tour stays on the step. */
  cta?: { label: string; href: string };
  /** Shown in place of the caption once the demo has played this step's actions. */
  after?: string;
  /** Keep the clock where it is when this patient already has answers or readings entered live
   * (the viewer or the demo just entered them), so "routed 45 min ago" never appears out of nowhere. */
  keepClockIfLive?: string;
  autoLabel?: string;
  /** Acknowledge this patient for the viewer when the step opens (the closing ward should have nobody waiting). */
  ackPatient?: string;
  /** Said after "Back to <date>" when this step moves the clock backwards. */
  back?: string;
  /** A second place to look, opened from the caption without leaving the step. */
  link?: { label: string; path: string; moment: Moment; returnLabel: string };
}

/** Consecutive nights at Watch or above ending at the latest check-in entry at or before t. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function nightsOffBaseline(p: { timeline: TimelineEntry[] } | undefined, t: number | null): number | null {
  if (!p || t === null) return null;
  const nights = p.timeline.filter((e) => e.kind === "night" && e.t <= t);
  const last = nights[nights.length - 1];
  if (!last || last.level < 2) return null;
  let n = 0;
  for (let k = nights.length - 1; k >= 0 && nights[k].level >= 1; k--) n++;
  return n >= 2 ? n : null;
}

type AutoAction = { click: string; hold?: number; show?: string } | { fill: string; value: string };

const yes: AutoAction = { click: "answer-yes" };
const no: AutoAction = { click: "answer-no" };

const STEPS: Step[] = [
  {
    path: "/ward",
    atDefault: true,
    title: "A quiet ward",
    text: "Postpartum patients ranked by who is waiting on someone. Today nobody is. Every row leads with a reason, measured against that mother's own baseline.",
  },
  {
    path: "/together?patient=S-01",
    moment: { id: "S-01", label: /Watch: first night/ },
    title: "One night off her baseline",
    text: "Heart rate and breathing moved together against her own usual range. Her care team sees a Watch. Her phone stays exactly as calm as any other day.",
  },
  {
    path: "/mother?patient=S-01",
    moment: { id: "S-01", label: /Check-in sent/ },
    title: "A second night, and temperature joins",
    text: "A second night. Now her phone asks a few plain questions, one per screen. The band alone can go no further than this.",
    auto: [{ click: "checkin-start" }, yes, yes, yes, no, no, no, no, { fill: "temperature-input", value: "101.1" }, { click: "temperature-save" }],
    autoLabel: "Play her answers",
    tryIt: "Answer them yourself, or let the demo tap her answers.",
    after: "She answered yes to breast pain and fever, and typed 101.1 °F. Her phone now says to call her care team today.",
  },
  {
    path: "/patient/S-01",
    moment: { id: "S-01", label: /Routed to care team/ },
    title: "Her answers decide the routing",
    text: "Her answers and thermometer reading routed her: a same-day call, with the reason in real units and the rule it came from. She is first on the ward, not yet acknowledged.",
    focus: "why-panel",
    keepClockIfLive: "S-01",
  },
  {
    path: "/together?patient=S-01",
    moment: { id: "S-01", label: /Routed to care team/ },
    title: "Or someone she trusts makes the call",
    text: "All three views on one clock: her phone, the page her hand-off opens, and her care team's row. At 3 AM the person most able to make a phone call is often not her.",
    auto: [{ click: "partner-called" }],
    autoLabel: "Tap \"I've called them\"",
    after: "Her phone and her care team both see that the call was made. It is not an acknowledgement.",
    keepClockIfLive: "S-01",
  },
  {
    path: "/together?patient=S-01",
    moment: { id: "S-01", label: /Routed to care team/ },
    title: "The nurse acknowledges, and her phone changes",
    text: "The hand-off is reported to the care team but never counts as their acknowledgement. When the nurse acknowledges, her phone says a nurse saw it and will call.",
    auto: [{ click: "seat-acknowledge" }],
    autoLabel: "Press Acknowledge",
    after: "Her phone now says a nurse saw it and will call, and what to do if the phone does not ring.",
    keepClockIfLive: "S-01",
  },
  {
    path: "/quiet",
    title: "How often does it ask her?",
    text: "A fixed oxygen limit would have alarmed on 23 of 106 real nights; her own baseline asked 3 times. The awake heart rate and breathing limits never fire on our four simulated mothers, whose change sizes are our own parameters.",
    focus: "threshold-comparison",
    auto: [{ click: "sens-chip-1", hold: 3200, show: "sensitivity-dial" }, { click: "sens-chip-1_5", show: "sensitivity-dial" }],
    autoLabel: "Turn the dial to 1 and back",
    after: "At the most sensitive setting the same real nights raise about twice as many check-ins. The app ships at 1.5.",
  },
  {
    path: "/mother?patient=S-02",
    moment: { id: "S-02", label: /Cuff reading requested/ },
    title: "A second mother: her pulse shape drifts",
    text: "Day 5, heart rate normal, no history of high blood pressure. The shape of her pulse, read from raw PPG, drifted from her own baseline on two nights. We never estimate blood pressure from it: her phone asks for two cuff readings.",
    tryIt: "Enter 152 over 96, then 164 over 108 yourself, or let the demo type them.",
    auto: [
      { click: "checkin-start" },
      no,
      no,
      no,
      no,
      { click: "cuff-start" },
      { fill: "cuff-sys", value: "152" },
      { fill: "cuff-dia", value: "96" },
      { click: "cuff-save" },
      { click: "cuff-skip-wait" },
      { fill: "cuff-sys", value: "164" },
      { fill: "cuff-dia", value: "108" },
      { click: "cuff-save" },
    ],
    autoLabel: "Play her readings",
    after: "164 over 108 is severe range. Her phone says to call her care team now.",
  },
  {
    path: "/patient/S-02",
    moment: { id: "S-02", label: /Severe range/ },
    title: "Severe range: call now",
    text: "A published threshold crossed on a cuff reading. The clinician sees the criterion and what her phone told her; both readings are in the panel below.",
    auto: [{ click: "ack-button" }],
    autoLabel: "Press Acknowledge",
    focus: "action-panel",
    after: "Acknowledged. Her phone changes, and the ward row drops to in care.",
    keepClockIfLive: "S-02",
  },
  {
    path: "/patient/R-01",
    moment: { id: "R-01", label: /Mild watch/ },
    title: "Real band data: our own wearer",
    back: "on a real band",
    text: ({ wearer, t }) => {
      const night = wearer && t !== null ? latestNight(wearer, t) : null;
      const wa = night?.wavelength_agreement;
      const agree = wa ? `three wavelengths agree on ${wa.agree} of ${wa.checked} bursts` : "each burst is read once per wavelength";
      return `Raw 50 Hz PPG in three colours from our own wearer, with the beats our own code found: ${agree} that night, and the pulse shape crossed our threshold on this night only. One night, one person: an anecdote.`;
    },
    focus: "ppg-panel",
    auto: [{ click: "ppg-channel-green", hold: 1400 }, { click: "ppg-channel-green" }],
    autoLabel: "Toggle green off and on",
  },
  {
    path: "/sensor-bio",
    title: "Built on Sensor Bio",
    text: "REST API for every band, raw three-wavelength PPG through our own beat pipeline. Below: colour tells us about motion, pulse size about fit, and a rule we set afterwards names the one night our numbers were off.",
    cta: { label: "Replay a real night", href: "/tonight?night=2026-11-26" },
  },
  {
    path: "/ward",
    moment: { id: "S-02", label: /Severe range/ },
    title: "That is the loop",
    ackPatient: "S-02",
    text: "In simulation, routed about 10 to 16 days before the next routine visit would have been. On 106 real nights, the phone asked 3 times. Nobody is waiting now: the three in care are the two you saw and Patient S-04, routed on a slow heart-strain trend.",
    tryIt: "Not shown in this tour: Patient S-03, delayed bleeding, later that afternoon.",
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

/** Type into one of her phone's inputs the way a person would, so React sees the change. */
function typeInto(el: HTMLElement, value: string) {
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  set?.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

const AUTO_PACE_MS = 620;

export function GuidedTour() {
  const router = useRouter();
  const pathname = usePathname() ?? "/";
  const overApp = pathname.startsWith("/mother") || pathname.startsWith("/partner");
  const narrow = useSyncExternalStore(subscribeNarrow, () => window.matchMedia("(max-width: 639px)").matches, () => false);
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
  const allLive = useAllLive();
  const keepId = i !== null ? STEPS[i].keepClockIfLive : undefined;
  const keep = Boolean(keepId && (allLive[keepId] ?? []).some((r) => r.type === "checkin" || r.type === "cuff"));
  useEffect(() => {
    if (t === null || !clock.ready) return;
    pause();
    if (!keep) setT(t);
    // `keep` is read once per step: entering something during the step must not move the clock
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  // The closing step: the nurse has acknowledged the call-now patient too, so nobody is left waiting.
  const closing = useLive(i !== null ? (STEPS[i].ackPatient ?? null) : null);
  useEffect(() => {
    if (i === null || !onStepPage || !STEPS[i].ackPatient || !clock.ready) return;
    if (!closing.responses.some((r) => r.type === "care_ack")) closing.addCareAck();
  }, [i, onStepPage, clock.ready, closing]);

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

  // tell the phone frame when the strip appears, changes height or goes away
  useEffect(() => {
    const id = window.setTimeout(() => window.dispatchEvent(new Event("herbaseline:tour-size")), 60);
    return () => {
      window.clearTimeout(id);
      window.setTimeout(() => window.dispatchEvent(new Event("herbaseline:tour-size")), 60);
    };
  }, [i, pathname]);

  // "Play her answers": the demo taps through her phone at a readable pace. Stops if the step changes.
  const [auto, setAuto] = useState<{ step: number; phase: "running" | "done" } | null>(null);
  useEffect(() => {
    if (!auto || auto.phase !== "running" || i !== auto.step) return;
    const actions = STEPS[auto.step].auto ?? [];
    let k = 0;
    let waited = 0;
    let stop = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const tick = () => {
      if (stop) return;
      if (k >= actions.length) {
        setAuto({ step: auto.step, phase: "done" });
        return;
      }
      const a = actions[k];
      const el = visibleByTestId("click" in a ? a.click : a.fill);
      if (!el) {
        // a screen she already passed (or a red-flag answer ended the questions): skip after a short wait
        waited += 150;
        if (waited > 2400) {
          k++;
          waited = 0;
        }
        timer = setTimeout(tick, 150);
        return;
      }
      waited = 0;
      k++;
      if ("fill" in a) {
        typeInto(el, a.value);
        timer = setTimeout(tick, AUTO_PACE_MS * 0.7);
        return;
      }
      // bring the button into view and mark it for a moment, so the viewer sees what is pressed
      // `show` names the section the press changes: bring that to the top so the change is in view
      const section = a.show ? visibleByTestId(a.show) : null;
      if (section) {
        section.style.scrollMarginTop = "4.5rem";
        section.scrollIntoView({ block: "start" });
      } else el.scrollIntoView({ block: "nearest" });
      const outline = el.style.outline;
      const offset = el.style.outlineOffset;
      el.style.outline = "3px solid #0e5a52";
      el.style.outlineOffset = "3px";
      timer = setTimeout(() => {
        el.style.outline = outline;
        el.style.outlineOffset = offset;
        if (stop) return;
        el.click();
        timer = setTimeout(tick, AUTO_PACE_MS + (a.hold ?? 0));
      }, 330);
    };
    timer = setTimeout(tick, 250);
    return () => {
      stop = true;
      if (timer) clearTimeout(timer);
    };
  }, [auto, i]);
  const canPlay = Boolean(step?.auto && onStepPage && (!auto || auto.step !== i));
  const playing = Boolean(auto && auto.step === i && auto.phase === "running");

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

  const played = Boolean(auto && auto.step === i && auto.phase === "done");
  const text = played && step.after ? step.after : typeof step.text === "function" ? step.text({ index, wearer, t }) : step.text;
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

  const strip = (
    <aside className={`border-t-2 border-ink bg-surface shadow-[0_-8px_26px_rgba(20,33,30,0.14)] ${overApp ? "max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:z-[70]" : ""}`} aria-label="Guided demo" data-testid="tour" data-step={i + 1}>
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
          {step.tryIt && !played ? <span className="text-accent-strong"> Try it: {step.tryIt}</span> : null}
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
          <button type="button" className="btn btn-sm max-sm:!min-h-[44px] max-sm:!px-4" disabled={i === 0} onClick={() => go(i - 1)} data-testid="tour-back">
            Back
          </button>
          {step.cta && onStepPage ? (
            <button type="button" className="btn btn-sm max-sm:!min-h-[44px] max-sm:!px-4" onClick={() => router.push(step.cta!.href)} data-testid="tour-cta">
              {step.cta.label}
            </button>
          ) : null}
          {canPlay || playing ? (
            <>
              <button
                type="button"
                className="btn btn-primary btn-sm max-sm:!min-h-[44px] max-sm:!px-4"
                disabled={playing}
                onClick={() => setAuto({ step: i, phase: "running" })}
                data-testid="tour-play"
              >
                {playing ? "Playing…" : (step.autoLabel ?? "Play it")}
              </button>
              <button type="button" className="btn btn-sm max-sm:!min-h-[44px] max-sm:!px-4" onClick={() => {
                  // skipping the Acknowledge step still acknowledges, so the next step's words stay true
                  if (step.auto?.some((a) => "click" in a && a.click === "ack-button")) visibleByTestId("ack-button")?.click();
                  go(i + 1);
                }}
                data-testid="tour-skip"
              >
                Skip
              </button>
            </>
          ) : i < STEPS.length - 1 ? (
            <button type="button" className="btn btn-primary btn-sm max-sm:!min-h-[44px] max-sm:!px-5" onClick={() => go(i + 1)} data-testid="tour-next">
              Next
            </button>
          ) : (
            <>
              <button
                type="button"
                className="btn btn-sm max-sm:!min-h-[44px] max-sm:!px-4"
                onClick={() => {
                  go(null);
                  router.push("/together?patient=S-01");
                }}
                data-testid="tour-finish-together"
              >
                See all three views
              </button>
              <button type="button" className="btn btn-primary btn-sm max-sm:!min-h-[44px] max-sm:!px-4" onClick={() => go(null)} data-testid="tour-done">
                Done
              </button>
            </>
          )}
          <button type="button" className="ml-1 inline-flex items-center text-[0.86rem] font-bold text-muted underline max-sm:min-h-[44px] max-sm:px-2" onClick={() => go(null)} data-testid="tour-exit">
            Exit
          </button>
        </div>
      </div>
    </aside>
  );
  // On a phone her app fills the screen above the bottom bar, so the strip is lifted out of that
  // stacking context; otherwise Back and Next would sit underneath it.
  return overApp && narrow ? createPortal(strip, document.body) : strip;
}

function subscribeNarrow(cb: () => void) {
  const mq = window.matchMedia("(max-width: 639px)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}
