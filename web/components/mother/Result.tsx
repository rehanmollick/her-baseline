import { fmtTime } from "@/lib/format";
import type { PatientState } from "@/lib/types";
import { CARE_LINE_DISPLAY, CARE_LINE_LABEL, CARE_LINE_TEL, routedReason, sharedItems, whatToSay } from "./copy";
import { BigButton, Card, PhoneIcon } from "./parts";

/**
 * Level 3: the one screen that must be unmistakable. Says who to call and how soon, what to say,
 * and that the care team already knows. Flags and routes; it never names a condition.
 */
export function Result({
  state,
  day,
  canAddReading,
  onAddReading,
}: {
  state: PatientState;
  day: number | null;
  canAddReading: boolean;
  onAddReading: () => void;
}) {
  const now = state.urgency === "now";
  const acked = state.acknowledged_t !== null;
  const say = whatToSay(state, day);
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
    hero = (
      <div className="rounded-[22px] bg-[var(--l3-solid)] px-5 py-6 text-white" data-testid="result-hero">
        <p className="text-[0.86rem] font-bold uppercase tracking-[0.07em] text-white/90">Contact your care team · now</p>
        <h1 className="font-title mt-1.5 text-[2.25rem] font-semibold leading-[1.08]">Call your care team now</h1>
        <p className="mt-3 text-[1.12rem] leading-snug">{routedReason(state)}</p>
      </div>
    );
  } else {
    hero = (
      <div className="rounded-[22px] border-2 border-[var(--l3-solid)] bg-l3-bg px-5 py-5" data-testid="result-hero">
        <p className="text-[0.86rem] font-bold uppercase tracking-[0.07em] text-l3">Contact your care team · today</p>
        <h1 className="font-title mt-1.5 text-[2rem] font-semibold leading-[1.1] text-ink">Call your care team today</h1>
        <p className="mt-2.5 text-[1.08rem] leading-snug text-ink">{routedReason(state)}</p>
      </div>
    );
  }

  return (
    <div
      className="flex flex-1 flex-col gap-3.5 px-4 pb-4 pt-2"
      data-testid="result"
      data-urgency={state.urgency ?? ""}
      data-acked={acked ? "1" : "0"}
    >
      {hero}

      <BigButton href={CARE_LINE_TEL} variant={acked ? "secondary" : "urgent"} testId="call-care-team" className="!min-h-[68px] !text-[1.25rem]">
        <PhoneIcon />
        <span>
          Call {CARE_LINE_LABEL.toLowerCase()}
          <span className="tnum block text-[0.92rem] font-semibold opacity-90">{CARE_LINE_DISPLAY}</span>
        </span>
      </BigButton>

      {now && !acked ? (
        <div className="rounded-2xl border-2 border-[var(--l3-solid)] bg-surface px-4 py-3.5" data-testid="emergency">
          <p className="text-[1.1rem] font-bold leading-snug text-ink">If you cannot reach them, call 911.</p>
          <a
            href="tel:911"
            data-testid="call-911"
            className="mt-2.5 flex min-h-[52px] items-center justify-center gap-2 rounded-xl border-2 border-[var(--l3-solid)] text-[1.1rem] font-bold !text-l3 no-underline"
          >
            <PhoneIcon size={20} /> Call 911
          </a>
        </div>
      ) : (
        <p className="px-1 text-[1.02rem] leading-snug text-ink-2" data-testid="emergency">
          If you feel much worse, or cannot reach them and it feels urgent, <strong>call 911</strong>.
        </p>
      )}

      {canAddReading ? (
        <div>
          <BigButton variant="secondary" onClick={onAddReading} testId="add-second-reading">
            {state.cuff.length ? "Add your second reading" : "Add a blood pressure reading"}
          </BigButton>
          <p className="mt-1.5 px-1 text-[0.98rem] leading-snug text-muted">Call first. Add a reading after, if you can.</p>
        </div>
      ) : null}

      {!acked ? (
        <Card testId="what-to-say">
          <p className="text-[0.86rem] font-bold uppercase tracking-[0.07em] text-muted">What to tell them</p>
          <p className="mt-1.5 text-[1.12rem] leading-snug text-ink">&ldquo;{say}&rdquo;</p>
        </Card>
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
