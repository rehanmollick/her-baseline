"use client";

import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import { DataTag } from "@/components/ui/DataTag";
import { Mark } from "@/components/ui/AppShell";
import { liveResponses, type Live } from "@/lib/clock";
import { DISCLAIMER, PRODUCT_NAME } from "@/lib/config";
import { daysPostpartum } from "@/lib/format";
import { checkinWaiting } from "@/lib/derive";
import { RULES, applyResponses } from "@/lib/rules";
import type { Patient, PatientState } from "@/lib/types";
import { CheckinFlow } from "./CheckinFlow";
import { CuffFlow, type CuffStage } from "./CuffFlow";
import { Consent, History } from "./Info";
import { Result } from "./Result";
import {
  CARE_LINE_TEL,
  FIT_COACH,
  NIGHT_LINE,
  NOTHING_SENT,
  NUDGE_TITLE,
  OVERDUE_LINE,
  ROUGH_NIGHT_THANKS,
  bandWasLoose,
  greeting,
  isNightHour,
  latestNight,
  nextStep,
  nightIsStale,
  outreachLine,
  roughNightLabel,
  sleepSentence,
  waitStage,
} from "./copy";
import { BigButton, Card, DemoAction, PhoneIcon, RowLink, TextAction } from "./parts";
import {
  clearCuffPlaces,
  clearTemperatures,
  fmtTemperature,
  readCuffPlace,
  setCuffPlace,
  setTemperature,
  useCuffPlace,
  useTemperature,
  useWallClock,
} from "./store";

/**
 * Night-feed palette (midnight to 5 am on the demo clock): dark, low glare, nothing pure white.
 * Both the raw tokens and the Tailwind color tokens are set, so every utility inside follows.
 */
const NIGHT_TOKENS: Record<string, string> = {
  paper: "#111917",
  surface: "#18221f",
  "surface-2": "#1d2825",
  ink: "#dde5e2",
  "ink-2": "#bcc7c3",
  muted: "#8d9c97",
  hairline: "#2a3733",
  "hairline-strong": "#42514c",
  accent: "#86c9bf",
  "accent-strong": "#a9dcd4",
  "accent-soft": "#1c3330",
};
const NIGHT_STYLE = Object.fromEntries([
  ...Object.entries(NIGHT_TOKENS).flatMap(([k, v]) => [
    [`--${k}`, v],
    [`--color-${k}`, v],
  ]),
  ["--on-accent", "#0d1614"],
  ["--color-white", "#0d1614"],
  ["colorScheme", "dark"],
]) as CSSProperties;

type Screen = { name: "home" } | { name: "checkin" } | { name: "cuff"; stage: CuffStage } | { name: "consent" } | { name: "history" };

function SteadyMark() {
  return (
    <span aria-hidden className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
      <svg width="30" height="30" viewBox="0 0 24 24">
        <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

export function MotherApp({
  patient,
  state,
  t,
  live,
  setT,
  fullBleed = false,
}: {
  patient: Patient;
  state: PatientState;
  t: number;
  live: Live;
  setT: (t: number) => void;
  /** True on a real phone: the document scrolls, not a frame. */
  fullBleed?: boolean;
}) {
  const episodeStart = state.episode?.start_t ?? null;
  const readingsRequired = RULES.blood_pressure.readings_required;
  // If she left in the middle of the blood pressure flow (closed the app during the wait), she comes
  // back to it: the rest if there is time left on it, otherwise straight to the second reading.
  const [screen, setScreenRaw] = useState<Screen>(() => {
    const saved = readCuffPlace(patient.id, episodeStart);
    if (saved && saved.open && saved.taken >= 1 && saved.taken < readingsRequired && saved.taken === state.cuff.length) {
      return { name: "cuff", stage: saved.waitUntil > Date.now() ? "wait" : "entry" };
    }
    return { name: "home" };
  });
  // At night the home screen is one line and one button; "Show more" opens the usual home.
  const [nightOpen, setNightOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  // Every screen starts at its top, in the frame and on a real phone.
  const setScreen = (next: Screen) => {
    setScreenRaw(next);
    const frame = rootRef.current?.parentElement;
    if (fullBleed) window.scrollTo(0, 0);
    else if (frame) frame.scrollTop = 0;
  };

  const kind = state.episode?.kind ?? state.prompt?.kind ?? null;
  const spec = kind ? RULES.checkins[kind] : null;
  const needsCuff = Boolean(spec?.needs_cuff);
  const day = daysPostpartum(patient.delivered, t);
  const postpartum = day !== null && day >= 0;

  // The clock can move under any screen. A flow that no longer applies falls back to home.
  let view: Screen = screen;
  // She can also reopen the questions after the one-tap "rough night" answer.
  const saidRoughNight = state.status === "reassured" && state.quick === "rough_night";
  if (screen.name === "checkin" && !((state.prompt || saidRoughNight) && spec)) view = { name: "home" };
  if (screen.name === "cuff" && !(state.episode && spec && needsCuff && state.level >= 2)) view = { name: "home" };

  // Her place in the blood pressure flow. It only counts while it matches the readings on file.
  const savedPlace = useCuffPlace(patient.id, episodeStart);
  const place = savedPlace && savedPlace.taken === state.cuff.length ? savedPlace : null;
  const wallNow = useWallClock();
  const restLeftMs = place && state.cuff.length < readingsRequired ? Math.max(0, place.waitUntil - wallNow) : 0;
  const restLeftMin = restLeftMs > 0 ? Math.max(1, Math.round(restLeftMs / 60000)) : 0;
  // Where the blood pressure flow should open, given what is already saved.
  const cuffStage = (): CuffStage => (state.cuff.length === 0 ? "intro" : restLeftMs > 0 ? "wait" : "entry");
  const openCuff = (stage: CuffStage) => {
    if (place && episodeStart !== null) setCuffPlace(patient.id, episodeStart, { ...place, open: true });
    setScreen({ name: "cuff", stage });
  };

  const home = () => {
    // Leaving the blood pressure screens on purpose: keep the readings and the rest timer, but do not reopen them on reload.
    if (place && place.open && episodeStart !== null) setCuffPlace(patient.id, episodeStart, { ...place, open: false });
    setScreen({ name: "home" });
  };

  // Only her own entries count here: a clinician acknowledgement is not her answer.
  const hasLive = episodeStart !== null && liveResponses(live.responses).some((r) => r.t >= episodeStart && r.t <= t);
  const answered = Boolean(state.answers) || state.cuff.length > 0;
  const canRedo = episodeStart !== null && answered;
  // The thermometer reading stays on this device. It only counts while her own answers are in play.
  const storedTemp = useTemperature(patient.id, episodeStart);
  const temperature = storedTemp && hasLive ? fmtTemperature(storedTemp) : null;
  const night = isNightHour(t);
  const redo = () => {
    if (episodeStart === null) return;
    live.reset();
    clearTemperatures(patient.id);
    clearCuffPlaces(patient.id);
    setT(episodeStart + 60 * 1000);
    home();
  };

  let body: ReactNode;
  if (view.name === "checkin" && spec && kind) {
    body = (
      <CheckinFlow
        key={`${kind}:${episodeStart}`}
        spec={spec}
        askTemperature={kind === "infection"}
        onCancel={home}
        onDone={(answers, temp) => {
          const tempC = temp ? (temp.unit === "F" ? ((temp.value - 32) * 5) / 9 : temp.value) : null;
          live.addCheckin(kind, answers, tempC);
          if (episodeStart !== null) setTemperature(patient.id, episodeStart, temp);
          // Answers that need help now go straight to the result. Otherwise the cuff comes next,
          // even when her answers already mean a same-day call: the reading still helps the care team.
          const cuffs = state.cuff.map((c) => ({ systolic: c.systolic, diastolic: c.diastolic }));
          const after = applyResponses(2, kind, answers, cuffs.length ? cuffs : null, null, tempC);
          const callNow = after.status === "routed" && after.urgency === "now";
          setScreen(needsCuff && !callNow ? { name: "cuff", stage: cuffStage() } : { name: "home" });
        }}
      />
    );
  } else if (view.name === "cuff" && kind) {
    body = (
      <CuffFlow
        patient={patient}
        state={state}
        kind={kind}
        initialStage={view.stage}
        onCancel={home}
        onDone={() => setScreen({ name: "home" })}
        onSave={(s, d, p) => live.addCuff(s, d, p)}
        place={place}
        onPlace={(next) => {
          if (episodeStart !== null) setCuffPlace(patient.id, episodeStart, next);
        }}
        // Readings are stamped with the demo clock, so skipping the wait moves the clock on by the wait.
        onSkipWait={() => setT(t + RULES.blood_pressure.minutes_between * 60 * 1000)}
      />
    );
  } else if (view.name === "consent") {
    body = <Consent onBack={home} />;
  } else if (view.name === "history") {
    body = <History patient={patient} t={t} onBack={home} />;
  } else if (state.status === "routed") {
    const canAdd = needsCuff && state.cuff.length < readingsRequired && state.acknowledged_t === null;
    body = (
      <>
        <Result
          state={state}
          day={postpartum ? day : null}
          temperature={temperature}
          canAddReading={canAdd}
          onAddReading={() => openCuff(cuffStage())}
          partnerHref={`/partner?patient=${patient.id}`}
          onNoAnswer={live.addNoAnswer}
          noAnswerReported={live.responses.some((r) => r.type === "care_noanswer" && r.t >= (state.episode?.start_t ?? -Infinity) && r.t <= t)}
          partnerCalled911={live.responses.some((r) => r.type === "care_partner" && /911/.test(r.text) && r.t >= (state.episode?.start_t ?? -Infinity) && r.t <= t)}
          nowT={t}
          partnerCalled={live.responses.some((r) => r.type === "care_partner" && r.t >= (state.episode?.start_t ?? -Infinity) && r.t <= t)}
        />
        <div className="space-y-2.5 px-4 pb-4">
          <RowLink onClick={() => setScreen({ name: "consent" })} testId="open-consent">
            What is shared
          </RowLink>
        </div>
      </>
    );
  } else {
    const step = spec ? nextStep(state, spec.title, spec.why, needsCuff, restLeftMin) : null;
    // At night a first, non-urgent ask can wait. The bleeding check and follow-up readings cannot.
    const firstAsk = Boolean(step && step.action === "questions" && !state.answers && state.cuff.length === 0);
    const canWait = night && firstAsk && kind !== "hemorrhage";
    const lastNight = latestNight(patient, t);
    const sleep = lastNight && !nightIsStale(lastNight, t) ? sleepSentence(lastNight) : null;
    const who = postpartum
      ? `Day ${day}`
      : patient.id === "R-01"
        ? "Team wearer, real band data"
        : patient.source === "real"
          ? "Volunteer wearer, real band data"
          : "Welcome";

    const calmHome = !step && state.status !== "reassured" && state.status !== "under_care";
    // The one-tap answer is only for the unspecific check-in. A targeted pattern needs her real answers.
    const quickOffer = firstAsk && kind === "general";
    // A check-in she has not opened yet softens with time; it never gets louder. The bleeding check keeps its own title.
    const waiting = firstAsk ? checkinWaiting(state, t) : null;
    const stage = waiting ? waitStage(waiting.sinceT, waiting.windowMs, t) : "fresh";
    const outreach = firstAsk && state.outreach && state.outreach.t <= t ? state.outreach : null;
    const gotThrough = /^reached/i.test(outreach?.text ?? "");
    const waitLine = outreach ? outreachLine(outreach, t) : stage === "overdue" ? OVERDUE_LINE : null;
    const softened = (stage !== "fresh" || Boolean(outreach)) && kind !== "hemorrhage";
    // Real bands only: simulated nights carry no raw pulse check, so their calm home never changes.
    const fitCoach = calmHome && sleep && bandWasLoose(lastNight);
    let status: ReactNode;
    if (saidRoughNight) {
      status = (
        <Card testId="status-card" className="!p-5">
          <div className="flex items-center gap-4">
            <SteadyMark />
            <div>
              <h2 className="font-title text-[1.6rem] font-medium leading-tight" data-testid="status-title">
                Got it
              </h2>
              <p className="text-[1.05rem] leading-snug text-ink-2">You do not need to do anything else right now.</p>
            </div>
          </div>
          <p className="mt-3.5 text-[1.05rem] leading-snug text-ink" data-testid="rough-night-thanks">
            {ROUGH_NIGHT_THANKS}
          </p>
          <div className="mt-1 flex">
            <TextAction testId="quick-full-instead" onClick={() => setScreen({ name: "checkin" })} className="!justify-start !px-0 text-left">
              Answer the full questions instead
            </TextAction>
          </div>
        </Card>
      );
    } else if (state.status === "reassured") {
      status = (
        <Card testId="status-card" className="!p-5">
          <div className="flex items-center gap-4">
            <SteadyMark />
            <div>
              <h2 className="font-title text-[1.6rem] font-medium leading-tight" data-testid="status-title">
                Thank you
              </h2>
              <p className="text-[1.05rem] leading-snug text-ink-2">You do not need to do anything else right now.</p>
            </div>
          </div>
          <p className="mt-3.5 text-[1.05rem] leading-snug text-ink" data-testid="reassured-why">
            Your band noticed a change, and you told us you have none of the symptoms we asked about
            {state.cuff.length ? ". Your readings were in the usual range" : ""}.
          </p>
          <p className="mt-2 text-[1.05rem] leading-snug text-ink-2">
            Your care team can see your answers and your band keeps watching. If anything changes or you start to feel unwell, call your care
            team. You do not need to wait for this app.
          </p>
        </Card>
      );
    } else if (state.status === "under_care") {
      status = (
        <Card testId="status-card" className="!p-5">
          <div className="flex items-center gap-4">
            <SteadyMark />
            <div>
              <h2 className="font-title text-[1.6rem] font-medium leading-tight" data-testid="status-title">
                All steady
              </h2>
              <p className="text-[1.05rem] leading-snug text-ink-2">Your care team is looking after this.</p>
            </div>
          </div>
          <p className="mt-3.5 text-[1.05rem] leading-snug text-ink-2">
            Keep following the plan they gave you. Your band keeps watching in the background.
          </p>
        </Card>
      );
    } else if (step) {
      status = null;
    } else {
      // Level 0 and level 1 are the same screen on purpose: a watch is for the care team only.
      status = (
        <Card testId="status-card" className="!p-5">
          <div className="flex items-center gap-4">
            <SteadyMark />
            <div>
              <h2 className="font-title text-[1.6rem] font-medium leading-tight" data-testid="status-title">
                All steady
              </h2>
              <p className="text-[1.05rem] leading-snug text-ink-2">Nothing needs your attention right now.</p>
            </div>
          </div>
        </Card>
      );
    }

    body = (
      <div className="flex flex-1 flex-col gap-3.5 px-4 pb-4 pt-1" data-testid="home" data-status={state.status}>
        <div className="px-1">
          {/* The greeting is the headline. The day count is small: not every mother wants it biggest. */}
          <h1 className="font-title text-[2.1rem] font-medium leading-[1.1]" data-testid="greeting">
            {greeting(t)}
          </h1>
          <p className="mt-1 text-[1rem] text-muted" data-testid="day-line">
            {who}
          </p>
        </div>

        {step ? (
          <div
            className={`rounded-[22px] bg-surface p-5 ${softened ? "border-[1.5px] border-hairline-strong" : "border-2 border-accent"}`}
            data-testid="checkin-card"
            data-step={step.action}
            data-wait={outreach ? "outreach" : stage}
          >
            <p className="text-[0.84rem] font-bold uppercase tracking-[0.07em] text-accent-strong">
              {step.action === "questions"
                ? `${spec?.questions.length ?? 3} short questions · about 1 minute`
                : step.action === "cuff_intro"
                  ? "Blood pressure · about 10 minutes"
                  : "Blood pressure"}
            </p>
            <h2 className="font-title mt-1 text-[1.7rem] font-medium leading-[1.15]" data-testid="checkin-title">
              {softened ? NUDGE_TITLE : step.title}
            </h2>
            {waitLine ? (
              <p className="mt-2 text-[1.08rem] leading-snug text-ink" data-testid="checkin-waiting">
                {waitLine}
              </p>
            ) : null}
            <p className="mt-2 text-[1.08rem] leading-snug text-ink-2" data-testid="checkin-why">
              {step.body}
            </p>
            {canWait ? (
              <p className="mt-2 text-[1.05rem] font-semibold leading-snug text-ink" data-testid="can-wait">
                This can wait until morning. Or do it now: about a minute.
              </p>
            ) : null}
            {step.action === "questions" ? (
              <p className="mt-2 text-[1.02rem] leading-snug text-ink-2">
                {kind === "hemorrhage"
                  ? "It takes less than a minute. Your answers go straight to your care team."
                  : canWait
                    ? "This is a check, not an alarm. Your answers go to your care team."
                    : needsCuff
                      ? "This is a check, not an alarm. The questions take about a minute, and a blood pressure reading comes after. Your answers go to your care team."
                      : "This is a check, not an alarm. It takes about a minute, and your answers go to your care team."}
              </p>
            ) : null}
            {step.action === "questions" ? (
              <p className="mt-1.5 text-[0.92rem] leading-snug text-muted" data-testid="nothing-sent">
                {NOTHING_SENT}
              </p>
            ) : null}
            <BigButton
              className="mt-4"
              testId="checkin-start"
              onClick={() => (step.action === "questions" ? setScreen({ name: "checkin" }) : openCuff(step.action === "cuff_intro" ? "intro" : cuffStage()))}
            >
              {step.button}
            </BigButton>
            {quickOffer ? (
              <BigButton
                className="mt-2.5 !text-[1.05rem]"
                variant="secondary"
                testId="quick-rough-night"
                onClick={() => {
                  live.addCheckin("general", {}, null, "rough_night");
                  setScreen({ name: "home" });
                }}
              >
                {roughNightLabel(postpartum)}
              </BigButton>
            ) : null}
            {outreach && !gotThrough ? (
              <a
                href={CARE_LINE_TEL}
                data-testid="call-back"
                className="mt-1.5 flex min-h-[48px] items-center justify-center gap-2 text-[1rem] font-semibold !text-accent underline decoration-[1.5px] underline-offset-4"
              >
                <PhoneIcon size={18} />
                Call your care team back
              </a>
            ) : null}
          </div>
        ) : null}

        {status}

        {sleep ? (
          <Card testId="last-night">
            <p className="text-[0.84rem] font-bold uppercase tracking-[0.07em] text-muted">Last night</p>
            <p className="mt-1.5 text-[1.1rem] leading-snug text-ink" data-testid="night-sleep">
              {sleep}
            </p>
            <p className="mt-1.5 text-[1.05rem] leading-snug text-ink-2" data-testid="night-line">
              {NIGHT_LINE}
            </p>
            {fitCoach ? (
              <p className="mt-3 border-t border-hairline pt-3 text-[1.02rem] leading-snug text-ink-2" data-testid="fit-coach">
                {FIT_COACH}
              </p>
            ) : null}
          </Card>
        ) : (
          <Card testId="last-night">
            <p className="text-[0.84rem] font-bold uppercase tracking-[0.07em] text-muted">Last night</p>
            <p className="mt-1.5 text-[1.05rem] leading-snug text-ink-2">No sleep from last night yet. Wear your band to bed when you can.</p>
          </Card>
        )}

        {/* Said once, on the calm home only (levels 0 and 1). Repeated on every screen it reads as surveillance. */}
        {calmHome ? (
          <p className="px-1 text-[1.02rem] leading-snug text-ink-2" data-testid="learning-line">
            Your band keeps learning what is normal for you.
          </p>
        ) : null}

        <div className="space-y-2.5">
          <RowLink onClick={() => setScreen({ name: "history" })} testId="open-history">
            How I&apos;ve been
          </RowLink>
          <RowLink onClick={() => setScreen({ name: "consent" })} testId="open-consent">
            What is shared
          </RowLink>
        </div>

        <a
          href={CARE_LINE_TEL}
          data-testid="call-any-time"
          className="flex min-h-[56px] items-center gap-3 rounded-2xl px-1 text-[1rem] leading-snug text-ink-2 no-underline"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-hairline-strong bg-surface text-accent">
            <PhoneIcon size={20} />
          </span>
          <span>
            Not feeling right? <span className="font-bold text-accent underline underline-offset-4">Call your care team</span> any time. You do not
            need to wait for this app.
          </span>
        </a>
      </div>
    );

    // Night-feed mode: one line, one button. Nothing is removed, only folded behind "Show more".
    // A check-in that is not urgent says so; the bleeding check and any follow-up reading stay as they are.
    if (night && !nightOpen && (!step || canWait)) {
      const line = step
        ? "This can wait until morning. Or do it now: about a minute."
        : state.status === "reassured"
          ? "Thank you. You do not need to do anything else right now."
          : state.status === "under_care"
            ? "All steady. Your care team is looking after this."
            : "All steady. Nothing needs your attention right now.";
      body = (
        <div className="flex flex-1 flex-col px-5 pb-4 pt-1" data-testid="home" data-status={state.status} data-night-brief="1">
          <p className="text-[1.02rem] text-ink-2">{greeting(t)}</p>
          <div className="my-auto py-8">
            {step ? (
              <p className="text-[0.84rem] font-bold uppercase tracking-[0.07em] text-accent-strong" data-testid="checkin-card" data-step={step.action}>
                A quick check-in
              </p>
            ) : null}
            <p className="font-title mt-1 text-[1.75rem] font-medium leading-[1.25] text-ink" data-testid="night-brief-line">
              {line}
            </p>
            {step ? (
              <BigButton className="mt-6" testId="checkin-start" onClick={() => setScreen({ name: "checkin" })}>
                Start now
              </BigButton>
            ) : (
              <BigButton className="mt-6" variant="secondary" testId="night-more" onClick={() => setNightOpen(true)}>
                Show more
              </BigButton>
            )}
            {step ? (
              <div className="mt-1 flex justify-center">
                <TextAction testId="night-more" onClick={() => setNightOpen(true)} className="w-full">
                  Why am I being asked?
                </TextAction>
              </div>
            ) : null}
          </div>
          <a href={CARE_LINE_TEL} data-testid="call-any-time" className="flex min-h-[48px] items-center gap-3 text-[1rem] leading-snug text-ink-2 no-underline">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-hairline-strong text-accent">
              <PhoneIcon size={20} />
            </span>
            <span>
              Not feeling right? <span className="font-bold text-accent underline underline-offset-4">Call your care team</span> any time.
            </span>
          </a>
        </div>
      );
    }
  }

  const redoAction = canRedo ? (
    <DemoAction onClick={redo} testId="demo-redo">
      {hasLive ? "Demo: start over" : "Demo: answer it yourself"}
    </DemoAction>
  ) : null;
  // Urgent results are never dimmed or shortened.
  const dim = night && !(view.name === "home" && state.status === "routed");

  return (
    <div
      ref={rootRef}
      className="flex min-h-full flex-col bg-paper text-ink"
      style={dim ? NIGHT_STYLE : undefined}
      data-testid="mother-app"
      data-screen={view.name}
      data-level={state.level}
      data-night={dim ? "1" : "0"}
    >
      {/* Sticky so content never slides under the frame's notch (the frame pads its scroller by 44px). */}
      <header
        className={`sticky z-10 flex items-center justify-between gap-2 bg-paper px-5 pb-2 ${
          fullBleed ? "top-0 pt-2" : "top-[-44px] -mt-[44px] pt-[52px]"
        }`}
      >
        <span className="flex items-center gap-2">
          <Mark size={22} />
          <span className="font-title text-[1.05rem] font-semibold leading-none">{PRODUCT_NAME}</span>
        </span>
        <DataTag tag={patient.tag} size="sm" />
      </header>
      <main className="flex flex-1 flex-col">{body}</main>
      <footer className="px-5 pb-4 pt-2 text-center text-[0.8rem] font-semibold text-muted" data-testid="phone-footer">
        {DISCLAIMER}
      </footer>
      {redoAction}
    </div>
  );
}
