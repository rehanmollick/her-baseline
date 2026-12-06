"use client";

// Her app: the phone the mother carries. One thing per screen, big type, big targets.
// Everything it shows comes from stateAt over the shared live state, so the care-team view and
// this phone always agree, and whatever she enters here is stored and routed by the rules.

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { careEvents } from "@/components/clinician/patient/model";
import { useClock, useLive } from "@/lib/clock";
import { daysPostpartum, fmtShortDate, fmtTime } from "@/lib/format";
import { RULES } from "@/lib/rules";
import { dailyEvents, liveStateAt as stateAt, loggedSitting } from "@/lib/liveState";
import type { Answers, CheckinKind, DailyEvent, Night, Patient, PatientState } from "@/lib/types";
import { greeting } from "@/components/mother/copy";
import { personOf } from "@/lib/people";
import { Orb, type OrbTone } from "./Orb";
import { CareTeamCard, CuffIcon, LastNightCard, MessageSheet, MoodCard, moodToday, NightSheet, RowButton, WeekStrip } from "./Daily";

type Screen =
  | { k: "home" }
  | { k: "intro" }
  | { k: "q"; i: number }
  | { k: "rest"; n: number }
  | { k: "cuff"; n: number }
  | { k: "route" }
  | { k: "result" }
  | { k: "calling"; who: "care" | "911" }
  | { k: "log"; n: number }
  | { k: "logged" };

type Mode = "baseline" | "checkin" | "clear" | "today" | "now" | "emergency" | "seen" | "closed";

function modeOf(s: PatientState): Mode {
  if (s.status === "checkin") return "checkin";
  if (s.status === "reassured") return "clear";
  if (s.status === "under_care") return "closed";
  if (s.status === "routed") {
    if (s.acknowledged_t !== null) return "seen";
    if (s.emergency_first) return "emergency";
    return s.urgency === "now" ? "now" : "today";
  }
  return "baseline";
}

const ORB: Record<Mode, OrbTone> = {
  baseline: "baseline",
  clear: "baseline",
  checkin: "checkin",
  today: "today",
  now: "now",
  emergency: "now",
  seen: "care",
  closed: "care",
};

const ORB_LABEL: Record<Mode, string> = {
  baseline: "On your baseline",
  clear: "All clear",
  checkin: "Drifting a little",
  today: "Call today",
  now: "Call now",
  emergency: "Call 911",
  seen: "Care team on it",
  closed: "Seen by your team",
};

const ORB_SUB: Record<Mode, string> = {
  baseline: "Last night looked like you.",
  clear: "Thanks. Your team can see it.",
  checkin: "A quick check-in is waiting.",
  today: "Your readings need a call today.",
  now: "Please call your care team now.",
  emergency: "Call emergency services now.",
  seen: "They have seen this.",
  closed: "Back to quiet monitoring.",
};

export const CHIP: Record<string, string> = {
  breast_pain: "Breast pain",
  breast_red: "Red, warm spot",
  fever_chills: "Fever or chills",
  uterine: "Belly pain",
  very_unwell: "Very unwell",
  breathless: "Short of breath",
  wound: "Wound worse",
  headache: "Headache",
  vision: "Vision changes",
  swelling: "Swelling",
  upper_pain: "Upper belly pain",
};

function lastNight(p: Patient, t: number): Night | null {
  let best: Night | null = null;
  for (const n of p.nights) if (n.t <= t && (!best || n.t > best.t)) best = n;
  return best;
}

function careText(type: string): string {
  if (type === "care_ack") return "Your care team has seen this. They will call you.";
  if (type === "care_outreach") return "Your care team called you.";
  if (type === "care_resolved") return "Your care team closed this. You're back to normal.";
  return "Message from your care team.";
}

interface Notice {
  key: string;
  title: string;
  body: string;
  tone: "checkin" | "care";
}

export function HerApp({ patient }: { patient: Patient }) {
  const clock = useClock();
  const live = useLive(patient.id);
  const t = clock.t;
  const state = useMemo(() => stateAt(patient, t, live.responses), [patient, t, live.responses]);
  const mode = modeOf(state);
  const kind: CheckinKind | null = state.prompt?.kind ?? state.episode?.kind ?? null;
  const spec = kind ? RULES.checkins[kind] : null;
  const needsCuff = Boolean(spec?.needs_cuff);
  const care = useMemo(() => careEvents(patient, t, live.responses).filter((c) => ["care_ack", "care_outreach", "care_resolved"].includes(c.type)), [patient, t, live.responses]);
  const [screen, setScreen] = useState<Screen>({ k: "home" });
  const [answers, setAnswers] = useState<Answers>({});
  const [why, setWhy] = useState(false);
  const [sheet, setSheet] = useState<null | { k: "night"; night: Night } | { k: "message" }>(null);
  const daily = useMemo(() => dailyEvents(live.responses, t), [live.responses, t]);

  // ---- notifications: a new check-in or a care-team message slides in from the top
  const [notice, setNotice] = useState<Notice | null>(null);
  const seen = useRef<Set<string> | null>(null);
  const promptKey = state.prompt ? `p:${patient.id}:${state.prompt.since_t}` : null;
  const lastCare = care.length ? care[care.length - 1] : null;
  const careKey = lastCare ? `c:${patient.id}:${lastCare.t}:${lastCare.type}` : null;
  useEffect(() => {
    if (!clock.ready) return;
    if (seen.current === null) {
      // first paint: old care messages are already read; a waiting check-in still announces itself
      seen.current = new Set(careKey ? [careKey] : []);
    }
    const s = seen.current;
    // a check-in that closed (the clock moved back) and opens again announces itself again
    if (!promptKey) for (const k of [...s]) if (k.startsWith("p:")) s.delete(k);
    let next: Notice | null = null;
    if (promptKey && !s.has(promptKey)) {
      s.add(promptKey);
      next = { key: promptKey, title: spec?.needs_cuff ? "Time for a blood pressure check" : "A quick check-in", body: "Your band noticed a change. 2 minutes.", tone: "checkin" };
    } else if (careKey && !s.has(careKey) && lastCare) {
      s.add(careKey);
      next = { key: careKey, title: "Your care team", body: careText(lastCare.type), tone: "care" };
    }
    if (next) setNotice(next);
  }, [clock.ready, promptKey, careKey, lastCare, spec]);
  // a check-in notice goes away as soon as that check-in is no longer open
  if (notice && notice.tone === "checkin" && notice.key !== promptKey) setNotice(null);
  useEffect(() => {
    if (!notice) return;
    const k = notice.key;
    const hide = setTimeout(() => setNotice((cur) => (cur?.key === k ? null : cur)), 7000);
    return () => clearTimeout(hide);
  }, [notice]);

  // a new episode starts a fresh set of answers; leaving the flow when nothing is asked any more
  const episodeStart = state.episode?.start_t ?? null;
  const [answersFor, setAnswersFor] = useState<number | null>(episodeStart);
  if (answersFor !== episodeStart) {
    setAnswersFor(episodeStart);
    setAnswers({});
  }

  // after a reading or answers: go wherever the rules now point
  const target: Screen = (() => {
    if (state.status === "checkin") {
      if (!state.answers) return { k: "intro" };
      if (needsCuff) {
        const n = state.cuff.length + 1;
        return n === 1 ? { k: "rest", n } : { k: "rest", n };
      }
      return { k: "intro" };
    }
    if (state.status === "routed" || state.status === "reassured") return { k: "result" };
    return { k: "home" };
  })();
  const shown: Screen = screen.k === "route" ? target : screen;

  const start = () => {
    setNotice(null);
    if (state.status !== "checkin") return setScreen({ k: "home" });
    if (!state.answers) return setScreen({ k: "intro" });
    setScreen(target);
  };

  const answer = (i: number, yes: boolean) => {
    if (!spec || !kind) return;
    const q = spec.questions[i];
    const next = { ...answers, [q.id]: yes };
    setAnswers(next);
    // a red-flag yes ends the questions at once
    const urgent = yes && spec.routing.some((r) => r.urgency === "now" && r.when_any_group.includes(q.group));
    if (i + 1 < spec.questions.length && !urgent) {
      setScreen({ k: "q", i: i + 1 });
      return;
    }
    const full: Answers = {};
    for (const qq of spec.questions) full[qq.id] = Boolean(next[qq.id]);
    live.addCheckin(kind, full);
    setScreen(needsCuff && !urgent ? { k: "rest", n: 1 } : { k: "route" });
  };

  const roughNight = () => {
    if (!kind) return;
    live.addCheckin(kind, {}, null, "rough_night");
    setScreen({ k: "route" });
  };

  const saveCuff = (sys: number, dia: number) => {
    live.addCuff(sys, dia);
    setScreen({ k: "route" });
  };

  // a reading she takes on her own: the blood pressure rule decides, as in a check-in
  const saveLog = (sys: number, dia: number) => {
    live.addBpLog(sys, dia);
    setScreen({ k: "logged" });
  };
  const sitting = loggedSitting(live.responses, t);

  const night = lastNight(patient, t);
  const week = useMemo(() => patient.nights.filter((n) => n.t <= t).slice(-7), [patient.nights, t]);
  const ring = useMemo(
    () =>
      patient.nights
        .filter((n) => n.t <= t)
        .slice(-7)
        .map((n): "in" | "out" | "none" => (n.result.level >= 2 ? "out" : n.result.grade === "unscored" ? "none" : "in")),
    [patient.nights, t],
  );
  const day = daysPostpartum(patient.delivered, t);

  return (
    <div className="relative h-full bg-[#fbfaf7]" data-testid="her-app" data-mode={mode} data-status={state.status} data-level={state.level}>
      <StatusBar t={t} />
      {notice ? <Notification n={notice} onOpen={() => (notice.tone === "checkin" ? start() : (setNotice(null), setScreen({ k: "home" })))} /> : null}

      <div key={shown.k + ("i" in shown ? shown.i : "") + ("n" in shown ? shown.n : "")} className="hb-screen h-full">
        {shown.k === "home" ? (
          <Home
            name={personOf(patient.id)?.name ?? null}
            t={t}
            day={day}
            mode={mode}
            ring={ring}
            night={night}
            care={care}
            onStart={start}
            onCall={(who) => setScreen({ k: "calling", who })}
            onResult={() => setScreen({ k: "result" })}
            state={state}
            mood={moodToday(daily, t)}
            onMood={(v) => live.addMood(v)}
            week={week}
            onNight={(n) => setSheet({ k: "night", night: n })}
            onLog={() => setScreen({ k: "log", n: 1 })}
            onMessage={() => setSheet({ k: "message" })}
            lastMessage={[...daily].reverse().find((e) => e.type === "her_message") ?? null}
          />
        ) : shown.k === "intro" && spec ? (
          <Intro title={spec.title} needsCuff={needsCuff} onStart={() => setScreen({ k: "q", i: 0 })} onBack={() => setScreen({ k: "home" })} onRough={needsCuff ? null : roughNight} />
        ) : shown.k === "q" && spec ? (
          <Question
            i={shown.i}
            total={spec.questions.length}
            text={spec.questions[shown.i].text}
            onAnswer={(yes) => answer(shown.i, yes)}
            onBack={() => setScreen(shown.i === 0 ? { k: "intro" } : { k: "q", i: shown.i - 1 })}
          />
        ) : shown.k === "rest" ? (
          <Rest n={shown.n} onReady={() => setScreen({ k: "cuff", n: shown.n })} onBack={() => setScreen({ k: "home" })} prev={state.cuff} />
        ) : shown.k === "cuff" ? (
          <Cuff n={shown.n} onSave={saveCuff} onBack={() => setScreen({ k: "home" })} />
        ) : shown.k === "log" ? (
          <Cuff n={shown.n} title={shown.n === 1 ? "Log a reading" : "Second reading"} onSave={saveLog} onBack={() => setScreen({ k: "home" })} />
        ) : shown.k === "logged" ? (
          state.status === "routed" && state.self_logged ? (
            <Result state={state} mode={mode} onDone={() => setScreen({ k: "home" })} onCall={(who) => setScreen({ k: "calling", who })} onWhy={() => setWhy(true)} />
          ) : (
            <Logged sitting={sitting} onAgain={() => setScreen({ k: "log", n: (sitting?.readings.length ?? 0) + 1 })} onDone={() => setScreen({ k: "home" })} />
          )
        ) : shown.k === "calling" ? (
          <Calling who={shown.who} onEnd={() => setScreen({ k: "home" })} />
        ) : (
          <Result state={state} mode={mode} onDone={() => setScreen({ k: "home" })} onCall={(who) => setScreen({ k: "calling", who })} onWhy={() => setWhy(true)} />
        )}
      </div>

      {why ? <WhySheet state={state} onClose={() => setWhy(false)} /> : null}
      {sheet?.k === "night" ? <NightSheet night={sheet.night} onClose={() => setSheet(null)} /> : null}
      {sheet?.k === "message" ? <MessageSheet onSend={(m) => live.addMessage(m)} onClose={() => setSheet(null)} /> : null}
    </div>
  );
}

// ---------------------------------------------------------------- chrome

function StatusBar({ t }: { t: number }) {
  return (
    <div className="absolute inset-x-0 top-0 z-30 flex h-[50px] items-center justify-between bg-[#fbfaf7]/85 px-8 pt-1 text-[15px] font-semibold text-ink backdrop-blur-md">
      <span className="tnum">{t ? fmtTime(t).replace(/\s?[AP]M/, "") : ""}</span>
      <span className="flex items-center gap-1.5" aria-hidden>
        <svg width="18" height="12" viewBox="0 0 18 12">
          <rect x="0" y="8" width="3" height="4" rx="1" fill="currentColor" />
          <rect x="5" y="5.5" width="3" height="6.5" rx="1" fill="currentColor" />
          <rect x="10" y="3" width="3" height="9" rx="1" fill="currentColor" />
          <rect x="15" y="0" width="3" height="12" rx="1" fill="currentColor" />
        </svg>
        <svg width="26" height="12" viewBox="0 0 26 12">
          <rect x="0.5" y="0.5" width="22" height="11" rx="3.5" fill="none" stroke="currentColor" opacity="0.4" />
          <rect x="2" y="2" width="16" height="8" rx="2" fill="currentColor" />
          <rect x="23.5" y="4" width="2" height="4" rx="1" fill="currentColor" opacity="0.4" />
        </svg>
      </span>
    </div>
  );
}

function AppIcon({ size = 38 }: { size?: number }) {
  return (
    <span className="grid shrink-0 place-items-center rounded-[10px]" style={{ width: size, height: size, background: "radial-gradient(circle at 30% 25%, #d9f3e6, #3fa37c)" }} aria-hidden>
      <svg width={size * 0.55} height={size * 0.55} viewBox="0 0 20 20">
        <path d="M2 12c3 0 3.5-6 8-6s4.5 6 8 6" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    </span>
  );
}

function Notification({ n, onOpen }: { n: Notice; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      data-testid="notification"
      className="hb-notif absolute inset-x-2.5 top-[46px] z-40 flex cursor-pointer items-center gap-3 rounded-[22px] bg-white/80 p-3 pr-4 text-left shadow-[0_18px_40px_-12px_rgba(22,23,26,0.35)] ring-1 ring-black/5 backdrop-blur-xl"
    >
      <AppIcon />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate text-[15px] font-semibold text-ink">{n.title}</span>
          <span className="shrink-0 text-[12px] text-muted">now</span>
        </span>
        <span className="block truncate text-[14px] text-ink-2">{n.body}</span>
      </span>
    </button>
  );
}

function Shell({ children, onBack, footer, step }: { children: ReactNode; onBack?: () => void; footer?: ReactNode; step?: { i: number; total: number } }) {
  return (
    <div className="flex h-full flex-col px-6 pb-8 pt-[58px]">
      <div className="flex h-10 items-center justify-between">
        {onBack ? (
          <button type="button" onClick={onBack} aria-label="Back" className="-ml-2 grid h-10 w-10 cursor-pointer place-items-center rounded-full text-ink-2 hover:bg-black/5">
            <svg width="20" height="20" viewBox="0 0 20 20">
              <path d="M12.5 4 6.5 10l6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        ) : (
          <span />
        )}
        {step ? (
          <span className="flex gap-1.5" aria-label={`Question ${step.i + 1} of ${step.total}`}>
            {Array.from({ length: step.total }, (_, k) => (
              <span key={k} className="h-1.5 rounded-full transition-all duration-500" style={{ width: k === step.i ? 22 : 6, background: k <= step.i ? "var(--ink)" : "var(--hairline-strong)" }} />
            ))}
          </span>
        ) : null}
        <span className="w-10" />
      </div>
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
      {footer ? <div className="pt-4">{footer}</div> : null}
    </div>
  );
}

function BigButton({ children, onClick, tone = "ink", testid, disabled }: { children: ReactNode; onClick: () => void; tone?: "ink" | "rose" | "honey" | "soft" | "white"; testid?: string; disabled?: boolean }) {
  const bg = {
    ink: "bg-ink text-white",
    rose: "bg-[#e5484d] text-white shadow-[0_14px_30px_-12px_rgba(229,72,77,0.7)]",
    honey: "bg-[#16171a] text-white",
    soft: "bg-black/[0.05] text-ink",
    white: "bg-white text-ink",
  }[tone];
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      data-testid={testid}
      className={`flex h-[60px] w-full cursor-pointer items-center justify-center gap-2 rounded-[20px] text-[17px] font-semibold transition-transform active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-35 ${bg}`}
    >
      {children}
    </button>
  );
}

// ---------------------------------------------------------------- home

function Home({
  name,
  t,
  day,
  mode,
  ring,
  night,
  care,
  state,
  onStart,
  onCall,
  onResult,
  mood,
  onMood,
  week,
  onNight,
  onLog,
  onMessage,
  lastMessage,
}: {
  mood: number | null;
  onMood: (v: number) => void;
  week: Night[];
  onNight: (n: Night) => void;
  onLog: () => void;
  onMessage: () => void;
  lastMessage: DailyEvent | null;
  name: string | null;
  t: number;
  day: number | null;
  mode: Mode;
  ring: ("in" | "out" | "none")[];
  night: Night | null;
  care: { t: number; type: string }[];
  state: PatientState;
  onStart: () => void;
  onCall: (who: "care" | "911") => void;
  onResult: () => void;
}) {
  const hour = new Date(t).getUTCHours() + 0;
  void hour;
  const latestCare = care.length ? care[care.length - 1] : null;
  return (
    <div className="no-scrollbar flex h-full flex-col overflow-y-auto px-6 pb-8 pt-[64px]">
      <div className="flex items-center justify-between">
        <div className="text-[13px] font-medium uppercase tracking-[0.08em] text-muted">{t ? fmtShortDate(t) : ""}{day !== null && day >= 0 ? ` · Day ${day}` : ""}</div>
        <AppIcon size={30} />
      </div>
      <h1 className="font-title mt-1 text-[38px] leading-[1.05] text-ink" data-testid="greeting">{t ? greeting(t).replace(". It's late", "") : "Hello"}
        {name ? `, ${name}` : ""}
      </h1>

      <div className="mt-4 flex flex-col items-center">
        <Orb tone={ORB[mode]} size={150} nights={ring} />
        <div className="font-title mt-3 text-center text-[30px] leading-tight text-ink" data-testid="orb-label">
          {ORB_LABEL[mode]}
        </div>
        <div className="mt-1 text-center text-[15px] text-muted">{ORB_SUB[mode]}</div>
      </div>

      <div className="mt-5 space-y-3">
        {mode === "checkin" ? (
          <button type="button" onClick={onStart} data-testid="checkin-start" className="hb-rise flex w-full cursor-pointer items-center gap-4 rounded-[24px] bg-white p-4 text-left shadow-[0_10px_30px_-14px_rgba(22,23,26,0.25)] ring-1 ring-black/5 active:scale-[0.99]">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[#fde8dc] text-[#e2683a]">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M12 7v5l3 2" />
                <circle cx="12" cy="12" r="9" />
              </svg>
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[17px] font-semibold text-ink">{state.answers ? "Next: blood pressure" : "Quick check-in"}</span>
              <span className="block text-[14px] text-muted">{state.answers ? `Reading ${state.cuff.length + 1} of 2` : "About 2 minutes"}</span>
            </span>
            <Chevron />
          </button>
        ) : null}

        {mode === "today" || mode === "now" || mode === "emergency" ? (
          <div className="hb-rise rounded-[24px] bg-white p-4 shadow-[0_10px_30px_-14px_rgba(22,23,26,0.25)] ring-1 ring-black/5">
            <BigButton tone={mode === "today" ? "ink" : "rose"} onClick={() => onCall(mode === "emergency" ? "911" : "care")} testid="call-care">
              <PhoneIcon /> {mode === "emergency" ? "Call 911" : "Call care team"}
            </BigButton>
            <button type="button" onClick={onResult} className="mt-2 w-full cursor-pointer py-2 text-[15px] font-medium text-muted">
              See details
            </button>
          </div>
        ) : null}

        {latestCare ? (
          <div className="hb-rise flex items-start gap-3 rounded-[24px] bg-[#eeedfb] p-4" data-testid="care-message">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#5b54d6] text-white">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 8.5 6.5 12 13 4.5" />
              </svg>
            </span>
            <span className="min-w-0">
              <span className="block text-[15px] font-semibold text-[#2e2a86]">{careText(latestCare.type)}</span>
              <span className="tnum block text-[13px] text-[#5b54d6]/80">{fmtTime(latestCare.t)}</span>
            </span>
          </div>
        ) : null}

        {night ? <LastNightCard night={night} onOpen={() => onNight(night)} /> : null}
        <MoodCard today={mood} onPick={onMood} />
        {mode !== "checkin" ? <RowButton icon={<CuffIcon />} title="Log a blood pressure reading" sub="Anytime. Your care team sees it." onClick={onLog} testid="log-bp" /> : null}
        {week.length ? <WeekStrip nights={week} onOpen={onNight} /> : null}
        <CareTeamCard onMessage={onMessage} onCall={() => onCall("care")} lastMessage={lastMessage} />
      </div>
    </div>
  );
}

function Chevron() {
  return (
    <svg width="18" height="18" viewBox="0 0 20 20" className="shrink-0 text-muted">
      <path d="M7.5 4l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function PhoneIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1L6.6 10.8z" />
    </svg>
  );
}

// ---------------------------------------------------------------- check-in

function Intro({ title, needsCuff, onStart, onBack, onRough }: { title: string; needsCuff: boolean; onStart: () => void; onBack: () => void; onRough: (() => void) | null }) {
  return (
    <Shell
      onBack={onBack}
      footer={
        <div className="space-y-2">
          <BigButton onClick={onStart} testid="intro-start">
            Start
          </BigButton>
          {onRough ? (
            <BigButton tone="soft" onClick={onRough} testid="rough-night">
              Rough night, I&apos;m fine
            </BigButton>
          ) : null}
        </div>
      }
    >
      <div className="flex flex-1 flex-col justify-center">
        <Orb tone="checkin" size={120} />
        <h2 className="font-title mt-8 text-[36px] leading-[1.08] text-ink">{needsCuff ? "Let's check your blood pressure" : "How are you feeling?"}</h2>
        <p className="mt-3 text-[17px] text-muted">{needsCuff ? "A few questions, then your cuff." : title.replace(/\.$/, "") + "."}</p>
      </div>
    </Shell>
  );
}

function Question({ i, total, text, onAnswer, onBack }: { i: number; total: number; text: string; onAnswer: (yes: boolean) => void; onBack: () => void }) {
  return (
    <Shell onBack={onBack} step={{ i, total }}>
      <div className="flex flex-1 flex-col">
        <h2 className="font-title mt-10 text-[33px] leading-[1.12] text-ink" data-testid="question-text">
          {text}
        </h2>
        <div className="mt-auto grid grid-cols-2 gap-3">
          <button type="button" onClick={() => onAnswer(false)} data-testid="answer-no" className="h-[132px] cursor-pointer rounded-[26px] bg-white text-[22px] font-semibold text-ink ring-1 ring-black/10 transition-transform active:scale-[0.97]">
            No
          </button>
          <button type="button" onClick={() => onAnswer(true)} data-testid="answer-yes" className="h-[132px] cursor-pointer rounded-[26px] bg-ink text-[22px] font-semibold text-white transition-transform active:scale-[0.97]">
            Yes
          </button>
        </div>
      </div>
    </Shell>
  );
}

// ---------------------------------------------------------------- cuff

function Rest({ n, onReady, onBack, prev }: { n: number; onReady: () => void; onBack: () => void; prev: { systolic: number; diastolic: number }[] }) {
  const total = n === 1 ? 300 : n === 2 ? 300 : 900;
  const [left, setLeft] = useState(total);
  useEffect(() => {
    const id = setInterval(() => setLeft((l) => Math.max(0, l - 1)), 1000);
    return () => clearInterval(id);
  }, []);
  const frac = left / total;
  const R = 92;
  const C = 2 * Math.PI * R;
  return (
    <Shell
      onBack={onBack}
      footer={
        <BigButton onClick={onReady} testid="cuff-start">
          {left > 0 ? "I've rested" : "Take reading"}
        </BigButton>
      }
    >
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <div className="relative grid h-[220px] w-[220px] place-items-center">
          <svg width="220" height="220" className="absolute inset-0 -rotate-90">
            <circle cx="110" cy="110" r={R} fill="none" stroke="rgba(22,23,26,0.07)" strokeWidth="10" />
            <circle cx="110" cy="110" r={R} fill="none" stroke="#5b54d6" strokeWidth="10" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - frac)} style={{ transition: "stroke-dashoffset 1s linear" }} />
          </svg>
          <div className="tnum text-[46px] font-semibold tracking-tight text-ink">
            {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
          </div>
        </div>
        <h2 className="font-title mt-8 text-[34px] leading-tight text-ink">{n === 1 ? "Sit and rest" : n === 2 ? "One more reading" : "Rest, then repeat"}</h2>
        <p className="mt-2 text-[17px] text-muted">{n === 1 ? "Feet flat, arm at heart level." : "Your first reading is saved."}</p>
        {prev.length ? (
          <div className="mt-5 flex gap-2">
            {prev.map((c, k) => (
              <span key={k} className="tnum rounded-full bg-black/[0.05] px-3 py-1 text-[15px] font-semibold text-ink-2">
                {c.systolic}/{c.diastolic}
              </span>
            ))}
          </div>
        ) : null}
      </div>
    </Shell>
  );
}

function Cuff({ n, onSave, onBack, title }: { n: number; onSave: (sys: number, dia: number) => void; onBack: () => void; title?: string }) {
  const [sys, setSys] = useState("");
  const [dia, setDia] = useState("");
  const [field, setField] = useState<"sys" | "dia">("sys");
  const sysRef = useRef<HTMLInputElement>(null);
  const diaRef = useRef<HTMLInputElement>(null);
  const s = Number(sys);
  const d = Number(dia);
  const valid = s >= 60 && s <= 260 && d >= 30 && d <= 170 && s > d;
  const press = (k: string) => {
    const cur = field === "sys" ? sys : dia;
    const set = field === "sys" ? setSys : setDia;
    if (k === "del") return set(cur.slice(0, -1));
    if (cur.length >= 3) return;
    const v = cur + k;
    set(v);
    if (field === "sys" && v.length === 3) {
      setField("dia");
      diaRef.current?.focus();
    }
  };
  const numField = (which: "sys" | "dia", value: string, setV: (v: string) => void, ref: React.RefObject<HTMLInputElement | null>, label: string) => (
    <label className={`flex flex-1 flex-col items-center rounded-[24px] px-2 py-4 transition-colors ${field === which ? "bg-white ring-2 ring-ink" : "bg-black/[0.04]"}`}>
      <span className="text-[12px] font-semibold uppercase tracking-[0.1em] text-muted">{label}</span>
      <input
        ref={ref}
        value={value}
        inputMode="numeric"
        autoComplete="off"
        placeholder={which === "sys" ? "120" : "80"}
        data-testid={which === "sys" ? "cuff-sys" : "cuff-dia"}
        onFocus={() => setField(which)}
        onChange={(e) => setV(e.target.value.replace(/\D/g, "").slice(0, 3))}
        className="tnum w-full bg-transparent text-center text-[56px] font-semibold leading-none tracking-tight text-ink outline-none placeholder:text-black/15"
      />
      <span className="text-[13px] text-muted">mmHg</span>
    </label>
  );
  return (
    <Shell
      onBack={onBack}
      footer={
        <BigButton onClick={() => valid && onSave(s, d)} disabled={!valid} testid="cuff-save">
          Save reading
        </BigButton>
      }
    >
      <div className="mt-4">
        <div className="text-[13px] font-semibold uppercase tracking-[0.1em] text-muted">{title ?? `Reading ${n}`}</div>
        <h2 className="font-title mt-1 text-[32px] leading-tight text-ink">What does your cuff say?</h2>
      </div>
      <div className="mt-6 flex items-stretch gap-2">
        {numField("sys", sys, setSys, sysRef, "Top")}
        <span className="font-title self-center text-[44px] text-black/20">/</span>
        {numField("dia", dia, setDia, diaRef, "Bottom")}
      </div>
      <div className="mt-auto grid grid-cols-3 gap-1.5 pt-5" aria-hidden>
        {["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "del"].map((k) =>
          k === "" ? (
            <span key="blank" />
          ) : (
            <button key={k} type="button" tabIndex={-1} onClick={() => press(k)} className="h-[52px] cursor-pointer rounded-[16px] text-[24px] font-medium text-ink transition-colors hover:bg-black/[0.04] active:bg-black/[0.08]">
              {k === "del" ? "⌫" : k}
            </button>
          ),
        )}
      </div>
    </Shell>
  );
}

// ---------------------------------------------------------------- outcome

function Result({ state, mode, onDone, onCall, onWhy }: { state: PatientState; mode: Mode; onDone: () => void; onCall: (who: "care" | "911") => void; onWhy: () => void }) {
  const readings = [
    ...Object.keys(state.answers ?? {})
      .filter((k) => state.answers![k] && CHIP[k])
      .map((k) => CHIP[k]),
    ...state.cuff.map((c) => `${c.systolic}/${c.diastolic}`),
  ];
  const urgent = mode === "now" || mode === "emergency";
  const title =
    mode === "clear"
      ? state.cuff.length
        ? "Your readings look good"
        : state.quick === "rough_night"
          ? "Rest up. We'll keep watching."
          : "Thanks. All clear."
      : mode === "today"
        ? "Call your care team today"
        : mode === "now"
          ? "Call your care team now"
          : mode === "emergency"
            ? "Call 911 now"
            : mode === "seen"
              ? "Your care team is on it"
              : mode === "closed"
                ? "You're back to normal"
                : "Thanks";
  const bg = urgent ? "bg-[#fff1f1]" : mode === "today" ? "bg-[#fdf6e7]" : "bg-[#fbfaf7]";
  return (
    <div className={`flex h-full flex-col px-6 pb-8 pt-[70px] ${bg}`} data-testid="result" data-outcome={mode}>
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        {urgent ? (
          <span className="relative grid h-[120px] w-[120px] place-items-center rounded-full bg-[#e5484d] text-white" style={{ color: "#e5484d" }}>
            <span className="hb-pulse absolute inset-0 rounded-full" />
            <span className="relative text-white">
              <PhoneIcon size={44} />
            </span>
          </span>
        ) : (
          <Orb tone={ORB[mode]} size={130} />
        )}
        <h2 className="font-title mt-8 text-[38px] leading-[1.05] text-ink" data-testid="result-title">
          {title}
        </h2>
        {readings.length ? (
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {readings.map((r, k) => (
              <span key={k} className="tnum rounded-full bg-white px-4 py-1.5 text-[18px] font-semibold text-ink ring-1 ring-black/5">
                {r}
              </span>
            ))}
          </div>
        ) : null}
        <p className="mt-4 text-[16px] text-muted">{mode === "clear" ? "Your care team can see this." : mode === "seen" ? "They have seen your answers." : "Your care team can see this too."}</p>
        <button type="button" onClick={onWhy} className="mt-2 cursor-pointer text-[15px] font-semibold text-[#5b54d6]" data-testid="why">
          Why?
        </button>
      </div>
      <div className="space-y-2">
        {mode === "today" || mode === "now" ? (
          <BigButton tone={urgent ? "rose" : "ink"} onClick={() => onCall("care")} testid="call-care-result">
            <PhoneIcon /> Call care team
          </BigButton>
        ) : null}
        {mode === "emergency" ? (
          <BigButton tone="rose" onClick={() => onCall("911")} testid="call-911">
            <PhoneIcon /> Call 911
          </BigButton>
        ) : null}
        <BigButton tone={mode === "today" || urgent ? "soft" : "ink"} onClick={onDone} testid="result-done">
          {mode === "today" || urgent ? "Back" : "Done"}
        </BigButton>
      </div>
    </div>
  );
}

function Logged({ sitting, onAgain, onDone }: { sitting: ReturnType<typeof loggedSitting>; onAgain: () => void; onDone: () => void }) {
  const lvl = sitting?.outcome.level ?? 1;
  const again = lvl === 2;
  return (
    <div className="flex h-full flex-col px-6 pb-8 pt-[70px]" data-testid="logged" data-level={lvl}>
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <Orb tone={again ? "checkin" : "baseline"} size={120} />
        <h2 className="font-title mt-8 text-[36px] leading-[1.05] text-ink" data-testid="logged-title">
          {again ? "Take one more reading" : "Saved. In range."}
        </h2>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {sitting?.readings.map((r, k) => (
            <span key={k} className="tnum rounded-full bg-white px-4 py-1.5 text-[18px] font-semibold text-ink ring-1 ring-black/5">
              {r.systolic}/{r.diastolic}
            </span>
          ))}
        </div>
        <p className="mt-4 text-[16px] text-muted">{again ? "Rest 5 minutes, then repeat." : "Your care team can see it."}</p>
      </div>
      <div className="space-y-2">
        {again ? (
          <BigButton onClick={onAgain} testid="log-again">
            Take second reading
          </BigButton>
        ) : null}
        <BigButton tone={again ? "soft" : "ink"} onClick={onDone} testid="logged-done">
          Done
        </BigButton>
      </div>
    </div>
  );
}

function Calling({ who, onEnd }: { who: "care" | "911"; onEnd: () => void }) {
  const [s, setS] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setS((x) => x + 1), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="flex h-full flex-col items-center bg-[#16171a] px-6 pb-12 pt-[110px] text-white" data-testid="calling">
      <div className="grid h-24 w-24 place-items-center rounded-full bg-white/10">
        <PhoneIcon />
      </div>
      <div className="font-title mt-6 text-[34px]">{who === "911" ? "911" : "Care team"}</div>
      <div className="tnum mt-1 text-[16px] text-white/60">{s < 2 ? "calling…" : `0:${String(s - 2).padStart(2, "0")}`}</div>
      <div className="mt-2 text-[13px] text-white/40">Demo: no real call is placed</div>
      <button type="button" onClick={onEnd} aria-label="End call" className="mt-auto grid h-[74px] w-[74px] cursor-pointer place-items-center rounded-full bg-[#e5484d]">
        <svg width="30" height="30" viewBox="0 0 24 24" fill="#fff" className="rotate-[135deg]">
          <path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1L6.6 10.8z" />
        </svg>
      </button>
    </div>
  );
}

function WhySheet({ state, onClose }: { state: PatientState; onClose: () => void }) {
  return (
    <div className="absolute inset-0 z-50 flex flex-col justify-end bg-black/25" style={{ animation: "hb-fade 200ms both" }} onClick={onClose}>
      <div className="hb-up rounded-t-[30px] bg-white px-6 pb-10 pt-3" onClick={(e) => e.stopPropagation()} data-testid="why-sheet">
        <div className="mx-auto mb-5 h-1.5 w-10 rounded-full bg-black/10" />
        <h3 className="font-title text-[28px] leading-tight">Why this?</h3>
        <p className="mt-3 text-[16px] leading-relaxed text-ink-2">{state.route ? state.route.charAt(0).toUpperCase() + state.route.slice(1) + "." : "Your band noticed a change from your own usual."}</p>
        {state.criterion ? <p className="mt-3 text-[13px] leading-relaxed text-muted">{state.criterion}</p> : null}
        <p className="mt-4 text-[13px] text-muted">Her Baseline flags changes. It does not diagnose.</p>
      </div>
    </div>
  );
}
