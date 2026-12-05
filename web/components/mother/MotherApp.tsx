"use client";

import { useRef, useState, type ReactNode } from "react";
import { DataTag } from "@/components/ui/DataTag";
import { Mark } from "@/components/ui/AppShell";
import type { Live } from "@/lib/clock";
import { DISCLAIMER, PRODUCT_NAME } from "@/lib/config";
import { daysPostpartum } from "@/lib/format";
import { RULES, applyResponses } from "@/lib/rules";
import type { Patient, PatientState } from "@/lib/types";
import { CheckinFlow } from "./CheckinFlow";
import { CuffFlow, type CuffStage } from "./CuffFlow";
import { Consent, History } from "./Info";
import { Result } from "./Result";
import { CARE_LINE_TEL, greeting, latestNight, nextStep, nightIsStale, nightWords } from "./copy";
import { BigButton, Card, DemoAction, PhoneIcon, RowLink } from "./parts";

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
  demoExtra,
}: {
  patient: Patient;
  state: PatientState;
  t: number;
  live: Live;
  setT: (t: number) => void;
  /** True on a real phone: the document scrolls, not a frame. */
  fullBleed?: boolean;
  /** Presenter controls shown under the footer when there is no desktop side panel. */
  demoExtra?: ReactNode;
}) {
  const [screen, setScreenRaw] = useState<Screen>({ name: "home" });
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
  if (screen.name === "checkin" && !(state.prompt && spec)) view = { name: "home" };
  if (screen.name === "cuff" && !(state.episode && spec && needsCuff && state.level >= 2)) view = { name: "home" };

  const home = () => setScreen({ name: "home" });

  const episodeStart = state.episode?.start_t ?? null;
  const hasLive = episodeStart !== null && live.responses.some((r) => r.t >= episodeStart && r.t <= t);
  const answered = Boolean(state.answers) || state.cuff.length > 0;
  const canRedo = episodeStart !== null && answered;
  const redo = () => {
    if (episodeStart === null) return;
    live.reset();
    setT(episodeStart + 60 * 1000);
    home();
  };

  let body: ReactNode;
  if (view.name === "checkin" && spec && kind) {
    body = (
      <CheckinFlow
        key={`${kind}:${episodeStart}`}
        spec={spec}
        onCancel={home}
        onDone={(answers) => {
          live.addCheckin(kind, answers);
          // If the answers alone already route her, show that first. The cuff can wait.
          const cuffs = state.cuff.map((c) => ({ systolic: c.systolic, diastolic: c.diastolic }));
          const routed = applyResponses(2, kind, answers, cuffs.length ? cuffs : null, null).status === "routed";
          setScreen(needsCuff && !routed ? { name: "cuff", stage: "intro" } : { name: "home" });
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
        onDone={home}
        onSave={(s, d, p) => live.addCuff(s, d, p)}
      />
    );
  } else if (view.name === "consent") {
    body = <Consent onBack={home} />;
  } else if (view.name === "history") {
    body = <History patient={patient} t={t} onBack={home} />;
  } else if (state.status === "routed") {
    const canAdd = needsCuff && state.cuff.length < RULES.blood_pressure.readings_required && state.acknowledged_t === null;
    body = (
      <>
        <Result
          state={state}
          day={postpartum ? day : null}
          canAddReading={canAdd}
          onAddReading={() => setScreen({ name: "cuff", stage: state.cuff.length ? "entry" : "intro" })}
        />
        <div className="space-y-2.5 px-4 pb-4">
          <RowLink onClick={() => setScreen({ name: "consent" })} testId="open-consent">
            What is shared
          </RowLink>
          {canRedo ? (
            <DemoAction onClick={redo} testId="demo-redo">
              {hasLive ? "Demo: start over" : "Demo: answer it yourself"}
            </DemoAction>
          ) : null}
        </div>
      </>
    );
  } else {
    const step = spec ? nextStep(state, spec.title, spec.why, needsCuff) : null;
    const night = latestNight(patient, t);
    const words = night && !nightIsStale(night, t) ? nightWords(night, state, postpartum) : null;
    const who = postpartum
      ? `Day ${day}`
      : patient.id === "R-01"
        ? "Team wearer, real band data"
        : patient.source === "real"
          ? "Volunteer wearer, real band data"
          : "Welcome";

    let status: ReactNode;
    if (state.status === "reassured") {
      status = (
        <Card testId="status-card" className="!p-5">
          <div className="flex items-center gap-4">
            <SteadyMark />
            <div>
              <h2 className="font-title text-[1.6rem] font-medium leading-tight" data-testid="status-title">
                Thank you
              </h2>
              <p className="text-[1.05rem] leading-snug text-ink-2">Nothing more to do right now.</p>
            </div>
          </div>
          <p className="mt-3.5 text-[1.05rem] leading-snug text-ink-2">
            Your care team can see your answers. Your band keeps watching, and we will only check in again if the change continues.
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
          <p className="text-[1.02rem] text-ink-2">{greeting(t)}</p>
          <h1 className={`font-title font-medium leading-[1.1] ${postpartum ? "text-[2.5rem]" : "text-[1.7rem]"}`} data-testid="day-line">
            {who}
          </h1>
        </div>

        {step ? (
          <div className="rounded-[22px] border-2 border-accent bg-surface p-5" data-testid="checkin-card" data-step={step.action}>
            <p className="text-[0.84rem] font-bold uppercase tracking-[0.07em] text-accent-strong">
              {step.action === "questions" ? `${spec?.questions.length ?? 3} short questions` : "Blood pressure"}
            </p>
            <h2 className="font-title mt-1 text-[1.7rem] font-medium leading-[1.15]">{step.title}</h2>
            <p className="mt-2 text-[1.08rem] leading-snug text-ink-2" data-testid="checkin-why">
              {step.body}
            </p>
            {step.action === "questions" ? (
              <p className="mt-2 text-[1.02rem] leading-snug text-ink-2">
                {kind === "hemorrhage"
                  ? "It takes less than a minute. Your answers go straight to your care team."
                  : "This is a check, not an alarm. It takes about a minute, and your answers go to your care team."}
              </p>
            ) : null}
            <BigButton
              className="mt-4"
              testId="checkin-start"
              onClick={() =>
                setScreen(
                  step.action === "questions"
                    ? { name: "checkin" }
                    : { name: "cuff", stage: step.action === "cuff_intro" ? "intro" : "entry" },
                )
              }
            >
              {step.button}
            </BigButton>
          </div>
        ) : null}

        {status}

        {words ? (
          <Card testId="last-night">
            <p className="text-[0.84rem] font-bold uppercase tracking-[0.07em] text-muted">Last night</p>
            <p className="mt-1.5 text-[1.1rem] leading-snug text-ink">{words.sleep}</p>
            <p className="mt-1.5 text-[1.05rem] leading-snug text-ink-2">{words.body}</p>
          </Card>
        ) : (
          <Card testId="last-night">
            <p className="text-[0.84rem] font-bold uppercase tracking-[0.07em] text-muted">Last night</p>
            <p className="mt-1.5 text-[1.05rem] leading-snug text-ink-2">No sleep from last night yet. Wear your band to bed when you can.</p>
          </Card>
        )}

        <p className="px-1 text-[1.02rem] leading-snug text-ink-2">Your band keeps learning what is normal for you.</p>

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

        {canRedo ? (
          <DemoAction onClick={redo} testId="demo-redo">
            {hasLive ? "Demo: start over" : "Demo: answer it yourself"}
          </DemoAction>
        ) : null}
      </div>
    );
  }

  return (
    <div ref={rootRef} className="flex min-h-full flex-col bg-paper text-ink" data-testid="mother-app" data-screen={view.name} data-level={state.level}>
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
      {demoExtra}
    </div>
  );
}
