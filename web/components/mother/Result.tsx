import { fmtTime } from "@/lib/format";
import type { PatientState } from "@/lib/types";
import { CARE_LINE_DISPLAY, CARE_LINE_LABEL, CARE_LINE_TEL, routedReason, sharedItems, whatToSay } from "./copy";
import { BigButton, Card, PhoneIcon, TextAction } from "./parts";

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
}: {
  state: PatientState;
  day: number | null;
  /** Thermometer reading she typed after the check-in, already formatted ("38.4 °C"). */
  temperature: string | null;
  canAddReading: boolean;
  onAddReading: () => void;
}) {
  const now = state.urgency === "now";
  const acked = state.acknowledged_t !== null;
  // Heavy bleeding, or chest pain or breathlessness at rest: emergency services first, care team second.
  const emergencyFirst = now && !acked && Boolean(state.emergency_first);
  const say = whatToSay(state, day, temperature);
  const shared = sharedItems(state);

  let hero;
  if (acked) {
    hero = (
      <div className="rounded-[22px] border border-hairline bg-surface px-5 py-5" data-testid="result-hero">
        <p className="text-[0.86rem] font-bold uppercase tracking-[0.07em] text-accent-strong">Your care team is involved</p>
        <h1 className="font-title mt-1.5 text-[1.85rem] font-medium leading-[1.15]">Your care team is on this</h1>
        <p className="mt-2.5 text-[1.08rem] leading-snug text-ink-2">
          They saw your check-in at {fmtTime(state.acknowledged_t as number)} and are in touch with you. Follow the plan they gave you.
        </p>
      </div>
    );
  } else if (now) {
    // Compact on purpose: the hero and both call buttons must fit one screen without scrolling.
    hero = (
      <div className="rounded-[22px] bg-[var(--l3-solid)] px-5 py-4 text-white" data-testid="result-hero">
        <p className="text-[0.84rem] font-bold uppercase tracking-[0.07em] text-white/90">Contact care team · now</p>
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
          <p className="mb-2 px-1 text-[1.05rem] font-semibold leading-snug text-ink">Then call your care team. They have already been notified.</p>
          {careLine("urgent-outline", false)}
        </div>
      </>
    );
  } else if (now && !acked) {
    calls = (
      <>
        {careLine("urgent", true)}
        <div className="rounded-2xl border-2 border-[var(--l3-solid)] bg-surface px-4 py-3" data-testid="emergency">
          <p className="text-[1.08rem] font-bold leading-snug text-ink">If you cannot reach them, call 911.</p>
          <a
            href="tel:911"
            data-testid="call-911"
            className="mt-2 flex min-h-[52px] items-center justify-center gap-2 rounded-xl border-2 border-[var(--l3-solid)] text-[1.1rem] font-bold !text-l3 no-underline"
          >
            <PhoneIcon size={20} /> Call 911
          </a>
        </div>
      </>
    );
  } else {
    calls = (
      <>
        {careLine(acked ? "secondary" : "urgent", true)}
        <p className="px-1 text-[1.02rem] leading-snug text-ink-2" data-testid="emergency">
          If you feel much worse, or cannot reach them and it feels urgent, <strong>call 911</strong>.
        </p>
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

      {calls}

      {!acked ? (
        <Card testId="what-to-say">
          <p className="text-[0.86rem] font-bold uppercase tracking-[0.07em] text-muted">What to tell them</p>
          <p className="mt-1.5 text-[1.12rem] leading-snug text-ink">&ldquo;{say}&rdquo;</p>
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
          {acked ? "What your care team can see" : "Your care team has already been notified."}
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
