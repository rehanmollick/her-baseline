"use client";

import Link from "next/link";
import { useState } from "react";
import { fmtDateTime, fmtTime } from "@/lib/format";
import type { PatientState } from "@/lib/types";
import { CARE_LINE_DISPLAY, CARE_LINE_LABEL, CARE_LINE_TEL, handoffText, routedReason, sharedItems, whatToSay } from "./copy";
import { BigButton, Card, PhoneIcon, TextAction } from "./parts";

function ShareIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden className="shrink-0">
      <path d="M12 15V4m0 0L8 8m4-4l4 4M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Level 3: the one screen that must be unmistakable. Says who to call and how soon, what to say,
 * and that the care team already knows. Flags and routes; it never names a condition.
 */
export function Result({
  state,
  day,
  temperature,
  canAddReading,
  onAddReading,
  partnerHref,
  partnerCalled = false,
  onNoAnswer,
  noAnswerReported = false,
  partnerCalled911 = false,
  nowT,
}: {
  /** She already reported that nobody picked up (kept across reloads and seats). */
  noAnswerReported?: boolean;
  /** The hand-off reported a 911 call, not the care line. */
  partnerCalled911?: boolean;
  /** Demo clock, to age the "a nurse will call you" message. */
  nowT?: number;
  /** Tell the care team that she called and nobody picked up. */
  onNoAnswer?: () => void;
  /** Demo link to the page her hand-off opens for the person she sent it to. */
  partnerHref?: string;
  /** Someone she sent the hand-off to has tapped "I've called them". */
  partnerCalled?: boolean;
  state: PatientState;
  day: number | null;
  /** Thermometer reading she typed after the check-in, already formatted ("38.4 °C"). */
  temperature: string | null;
  canAddReading: boolean;
  onAddReading: () => void;
}) {
  const now = state.urgency === "now";
  // Heavy bleeding, or chest pain or breathlessness at rest: emergency services first, care team second.
  // A nurse pressing Acknowledge never takes "Call 911 now" off her screen.
  const emergencyFirst = now && Boolean(state.emergency_first);
  const seenByNurse = state.acknowledged_t !== null;
  const acked = seenByNurse && !emergencyFirst;
  const say = whatToSay(state, day, temperature);
  // "Nobody answered" opens the next step. "Send this to someone" hands the call to a partner.
  const [tapped, setNoAnswer] = useState(false);
  // with a live store the report is the single source of truth, so "Start over" clears it too
  const noAnswer = onNoAnswer ? noAnswerReported : tapped;
  const [sent, setSent] = useState<"shared" | "copied" | "manual" | null>(null);
  const handoff = handoffText(state, day, temperature, emergencyFirst);

  // Demo-safe: the phone's own share sheet when it has one, otherwise the clipboard. No network call of ours.
  const send = async () => {
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ text: handoff });
        setSent("shared");
        return;
      } catch (e) {
        // She closed the share sheet: nothing to confirm, nothing to fall back to.
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(handoff);
      setSent("copied");
    } catch {
      // No clipboard either: show the words so she can copy them by hand.
      setSent("manual");
    }
  };
  const shared = sharedItems(state);
  // hours later the promise of a call back is no longer news
  const staleAck = acked && nowT !== undefined && nowT - (state.acknowledged_t as number) > 2 * 3_600_000;

  let hero;
  if (acked) {
    hero = (
      <div className="rounded-[22px] border border-hairline bg-surface px-5 py-5" data-testid="result-hero">
        <p className="text-[0.86rem] font-bold uppercase tracking-[0.07em] text-accent-strong">Your care team is involved</p>
        <h1 className="font-title mt-1.5 text-[1.85rem] font-medium leading-[1.15]">Your care team is on this</h1>
        <p className="mt-2.5 text-[1.08rem] leading-snug text-ink-2">
          {staleAck
            ? `A nurse saw your check-in (${fmtDateTime(state.acknowledged_t as number)}) and your care team is looking after this. If you feel worse, call them.`
            : now
              ? noAnswer
                ? `A nurse saw this at ${fmtTime(state.acknowledged_t as number)} and will call you. You said nobody picked up: if your phone has not rung in 10 minutes, call 911.`
                : `A nurse saw your check-in at ${fmtTime(state.acknowledged_t as number)} and will call you. If your phone has not rung in 10 minutes, call them. If you feel worse or cannot reach them, call 911.`
              : `A nurse saw your check-in at ${fmtTime(state.acknowledged_t as number)} and will call you. If you have not heard from them in 30 minutes, or you feel worse, call them.`}
        </p>
      </div>
    );
  } else if (now) {
    // Compact on purpose: the hero and both call buttons must fit one screen without scrolling.
    hero = (
      <div className="rounded-[22px] bg-[var(--l3-solid)] px-5 py-4 text-white" data-testid="result-hero">
        <p className="text-[0.84rem] font-bold uppercase tracking-[0.07em] text-white/90" data-testid="result-eyebrow">
          {emergencyFirst ? "Emergency" : "Contact care team · now"}
        </p>
        <h1 className="font-title mt-1 text-[2.05rem] font-semibold leading-[1.08]">{emergencyFirst ? "Call 911 now" : "Call your care team now"}</h1>
        <p className="mt-2 text-[1.06rem] leading-snug">{routedReason(state)}</p>
      </div>
    );
  } else {
    hero = (
      <div className="rounded-[22px] border-2 border-[var(--l3-solid)] bg-l3-bg px-5 py-4" data-testid="result-hero">
        <p className="text-[0.84rem] font-bold uppercase tracking-[0.07em] text-l3">Contact care team · today</p>
        <h1 className="font-title mt-1 text-[1.95rem] font-semibold leading-[1.1] text-ink">Call your care team today</h1>
        <p className="mt-2 text-[1.06rem] leading-snug text-ink">{routedReason(state)}</p>
      </div>
    );
  }

  const careLine = (variant: "urgent" | "urgent-outline" | "secondary", big: boolean) => (
    <BigButton href={CARE_LINE_TEL} variant={variant} testId="call-care-team" className={big ? "!min-h-[68px] !text-[1.25rem]" : "!min-h-[60px]"}>
      <PhoneIcon />
      <span>
        Call {CARE_LINE_LABEL.toLowerCase()}
        <span className="tnum block text-[0.92rem] font-semibold opacity-90">{CARE_LINE_DISPLAY}</span>
      </span>
    </BigButton>
  );

  let calls;
  if (emergencyFirst) {
    calls = (
      <>
        <BigButton href="tel:911" variant="urgent" testId="call-911" className="!min-h-[88px] !text-[1.6rem]">
          <PhoneIcon size={28} />
          <span>Call 911</span>
        </BigButton>
        <div data-testid="emergency">
          <p className="mb-2 px-1 text-[1.05rem] font-semibold leading-snug text-ink" data-testid="emergency-care-line">
            {seenByNurse
              ? `Your care team saw this at ${fmtTime(state.acknowledged_t as number)}. Still call 911 first.`
              : "Then call your care team. They have already been notified."}
          </p>
          {careLine("urgent-outline", false)}
        </div>
      </>
    );
  } else if (now && !acked) {
    calls = (
      <>
        {careLine("urgent", true)}
        {/* One row, so the hero and both call buttons still fit one screen. Tapping "Nobody answered" makes 911 the main button. */}
        <div data-testid="emergency" data-no-answer={noAnswer ? "1" : "0"} className={noAnswer ? "" : "grid grid-cols-2 gap-2.5"}>
          {noAnswer ? (
            <p className="mb-2 px-1 text-[1.08rem] font-bold leading-snug text-ink" data-testid="no-answer-next" role="status">
              Nobody answered: call 911 now. Tell them the same words.
            </p>
          ) : (
            <button
              type="button"
              onClick={() => {
                setNoAnswer(true);
                onNoAnswer?.();
              }}
              data-testid="nobody-answered"
              className="flex min-h-[56px] w-full cursor-pointer items-center justify-center whitespace-nowrap rounded-2xl border-2 border-hairline-strong bg-surface px-1 text-center text-[1rem] font-bold leading-tight text-ink"
            >
              No one picked up
            </button>
          )}
          <a
            href="tel:911"
            data-testid="call-911"
            aria-label={noAnswer ? "Call 911" : "If you cannot reach them, call 911"}
            className={`flex items-center justify-center gap-2 rounded-2xl border-2 border-[var(--l3-solid)] px-2 text-center font-bold leading-tight no-underline ${
              noAnswer ? "min-h-[68px] bg-[var(--l3-solid)] text-[1.3rem] !text-white" : "min-h-[56px] bg-surface text-[1.1rem] !text-l3"
            }`}
          >
            <PhoneIcon size={noAnswer ? 24 : 20} />
            <span>Call 911</span>
          </a>
        </div>
      </>
    );
  } else {
    calls = (
      <>
        {careLine(acked ? "secondary" : "urgent", true)}
        {acked && now && !staleAck ? (
          <BigButton href="tel:911" variant="urgent-outline" testId="call-911-after-ack" className="!min-h-[56px]">
            <PhoneIcon />
            <span>Call 911</span>
          </BigButton>
        ) : null}
        {acked ? null : noAnswer ? (
          <div className="rounded-2xl border-2 border-hairline-strong bg-surface px-4 py-3" data-testid="no-answer-next" role="status">
            <p className="text-[1.08rem] font-bold leading-snug text-ink">Try again in 15 minutes.</p>
            <p className="mt-1 text-[1.02rem] leading-snug text-ink-2">
              If you feel worse, <a href="tel:911" className="inline-flex min-h-[48px] items-center font-bold !text-l3 underline underline-offset-4" data-testid="no-answer-911">call 911</a>.
            </p>
            {onNoAnswer ? <p className="text-[0.98rem] leading-snug text-ink-2" data-testid="no-answer-told">Your care team can see that nobody picked up.</p> : null}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
                setNoAnswer(true);
                onNoAnswer?.();
              }}
            data-testid="nobody-answered"
            className="flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-xl border-2 border-hairline-strong bg-surface px-3 text-[1.05rem] font-bold text-ink"
          >
            No one picked up
          </button>
        )}
        {noAnswer ? (
          <span data-testid="emergency" className="sr-only">If you feel worse, call 911.</span>
        ) : (
          <p className="px-1 text-[1.02rem] leading-snug text-ink-2" data-testid="emergency">
            If you feel much worse, or cannot reach them and it feels urgent, <strong>call 911</strong>.
          </p>
        )}
      </>
    );
  }

  return (
    <div
      className="flex flex-1 flex-col gap-3 px-4 pb-4 pt-1"
      data-testid="result"
      data-urgency={state.urgency ?? ""}
      data-acked={acked ? "1" : "0"}
      data-emergency-first={emergencyFirst ? "1" : "0"}
    >
      {hero}

      {partnerCalled && !acked ? (
        <div className="rounded-xl bg-accent-soft px-4 py-3" data-testid="partner-called-note" role="status">
          <p className="text-[1.05rem] font-bold leading-snug text-accent-strong">
            {partnerCalled911 ? "Someone you sent this to has called 911." : "Someone you sent this to has made the call."}
          </p>
          <p className="mt-0.5 text-[0.98rem] leading-snug text-ink-2">
            {emergencyFirst
              ? partnerCalled911
                ? "Stay where you are and keep your phone with you."
                : "They called your care team. 911 still comes first: call now if nobody has."
              : noAnswer
                ? "If they could not get through either, follow the step below."
                : "Keep your phone close. Your care team may ring you back. If you feel worse, call 911."}
          </p>
        </div>
      ) : null}

      {now && !acked && !emergencyFirst ? (
        <p className="px-1 text-[1.02rem] leading-snug text-ink" data-testid="calm-line">
          Please call now, even if you feel all right. Most {day !== null ? "women" : "people"} who call are fine after being checked.
        </p>
      ) : null}

      {calls}

      {!acked ? (
        <Card testId="what-to-say">
          <p className="text-[0.86rem] font-bold uppercase tracking-[0.07em] text-muted">What to tell them</p>
          <p className="mt-1.5 text-[1.12rem] leading-snug text-ink">&ldquo;{say}&rdquo;</p>
          <p className="mt-3 text-[1rem] leading-snug text-ink-2">Want someone else to make the call, or to be with you?</p>
          <BigButton variant="secondary" onClick={send} testId="send-to-someone" className="mt-2 !min-h-[52px] !text-[1.05rem]">
            <ShareIcon />
            Send this to someone
          </BigButton>
          {partnerCalled ? null : partnerHref ? (
            <Link href={partnerHref} className="mt-1 flex min-h-[48px] items-center justify-center text-[0.98rem] font-semibold text-accent-strong underline" data-testid="open-partner">
              See the page they open
            </Link>
          ) : null}
          {sent ? (
            <div className="mt-2 rounded-xl bg-accent-soft px-3 py-2.5" data-testid="send-confirm" data-sent={sent} role="status">
              <p className="text-[1.02rem] font-bold leading-snug text-accent-strong">
                {sent === "shared" ? "Sent to your share sheet." : sent === "copied" ? "Copied." : "Copy these words:"}
              </p>
              <p className="mt-0.5 text-[0.98rem] leading-snug text-ink-2">
                {sent === "shared"
                  ? "It has who to call, what to say and your readings."
                  : sent === "copied"
                    ? "Paste it into a message to someone you trust. It has who to call, what to say and your readings."
                    : null}
              </p>
              {sent === "manual" ? (
                <p className="mt-1 select-all whitespace-pre-line text-[0.98rem] leading-snug text-ink" data-testid="send-text">
                  {handoff}
                </p>
              ) : null}
            </div>
          ) : null}
        </Card>
      ) : null}

      {canAddReading ? (
        // Deliberately quiet: calling comes first, and nothing here should compete with the call buttons.
        <div className="px-1" data-testid="add-reading-block">
          <p className="text-[1rem] leading-snug text-ink-2">Call first. {now ? "Add a reading after, if you can." : "A blood pressure reading also helps your care team."}</p>
          <TextAction onClick={onAddReading} testId="add-second-reading" className="!justify-start !px-0 !text-[1.02rem]">
            {state.cuff.length ? "Add your second reading" : "Add a blood pressure reading"}
          </TextAction>
        </div>
      ) : null}

      <Card testId="shared">
        <p className="text-[1.08rem] font-bold leading-snug text-ink">
          {acked ? "What your care team can see" : emergencyFirst ? "What your care team can see" : partnerCalled ? "Your care team has been sent this, and someone has called for you." : "Your care team has been sent this. Please still call."}
        </p>
        {!acked ? <p className="mt-1 text-[1rem] text-ink-2">They can see:</p> : null}
        <ul className="mt-2 space-y-1.5">
          {shared.map((s) => (
            <li key={s} className="flex items-start gap-2.5 text-[1.02rem] leading-snug text-ink-2">
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden className="mt-[3px] shrink-0 text-accent">
                <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span>{s}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
