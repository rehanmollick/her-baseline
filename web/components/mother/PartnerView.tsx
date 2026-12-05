"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { Mark } from "@/components/ui/AppShell";
import { DataTag } from "@/components/ui/DataTag";
import { PhoneFrame } from "@/components/ui/PhoneFrame";
import { type Live, useClock, useLive } from "@/lib/clock";
import { daysPostpartum } from "@/lib/format";
import { usePatient } from "@/lib/hooks";
import { stateAt } from "@/lib/state";
import type { Patient, PatientState } from "@/lib/types";
import { CARE_LINE_DISPLAY, CARE_LINE_LABEL, CARE_LINE_TEL, forHer, lastReadings, whatToSay } from "./copy";
import { useFrameHeight, useIsPhone } from "./MotherView";
import { PhoneIcon } from "./parts";

/** The hand-off screen itself, without a frame: used by the hand-off page and the three-seat page. */
export function PartnerScreen({ p, state, t, live }: { p: Patient; state: PatientState; t: number; live: Live }) {
  const routed = state.status === "routed";
  const seenByNurse = state.acknowledged_t !== null;
  const start = state.episode?.start_t ?? -Infinity;
  const called = live.responses.some((r) => r.type === "care_partner" && r.t >= start && r.t <= t);
  const now = state.urgency === "now";
  const emergencyFirst = now && Boolean(state.emergency_first);
  const acked = seenByNurse && !emergencyFirst;
  const day = p.delivered ? daysPostpartum(p.delivered, t) : null;
  const say = forHer(whatToSay(state, day, null));
  const readings = lastReadings(state, null);

  return (
          <div className="flex h-full flex-col gap-3 overflow-y-auto bg-[var(--bg,#f3f5f3)] px-4 pb-5 pt-2" data-testid="partner" data-called={called ? "1" : "0"}>
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <Mark size={22} />
                <span className="font-title text-[1.05rem] font-semibold leading-none">Her Baseline</span>
              </span>
              <DataTag tag={p.tag} size="sm" />
            </div>
            {!routed ? (
              <div className="rounded-2xl border border-hairline-strong bg-surface p-4" data-testid="partner-idle">
                <p className="font-title text-[1.5rem] leading-tight">No call is needed right now.</p>
                <p className="mt-2 text-[1.02rem] leading-snug text-ink-2">If she asks you to call for her, this page will show who to call and what to say.</p>
              </div>
            ) : (
              <>
                <div className={`rounded-2xl p-4 ${now && !acked ? "bg-[var(--l3-solid)] text-white" : "border-2 border-[var(--l3-solid)] bg-surface"}`} data-testid="partner-hero">
                  <p className="text-[0.82rem] font-bold uppercase tracking-[0.07em] opacity-90">She asked you to make this call</p>
                  <p className="mt-1 font-title text-[1.7rem] leading-tight">
                    {acked ? "Her care team is already on this" : emergencyFirst ? "Call 911 now, then her care team" : now ? "Call her care team now" : "Call her care team today"}
                  </p>
                  <p className="mt-2 text-[1.02rem] leading-snug">
                    {acked
                      ? "They have her answers and readings. Stay with her and keep the phone close."
                      : emergencyFirst
                        ? "What she reported needs emergency help now. Call 911 first, then her care team. This is not a diagnosis."
                        : "Her answers and readings fit a pattern her care team should check. This is not a diagnosis."}
                  </p>
                </div>
                {!acked ? (
                  <>
                    {emergencyFirst ? (
                      <a href="tel:911" className="flex min-h-[58px] items-center justify-center gap-2 rounded-2xl bg-[var(--l3-solid)] text-[1.2rem] font-bold !text-white no-underline" data-testid="partner-911">
                        <PhoneIcon size={22} />
                        Call 911
                      </a>
                    ) : null}
                    <a href={CARE_LINE_TEL} className="flex min-h-[58px] flex-col items-center justify-center rounded-2xl bg-accent text-[1.15rem] font-bold leading-tight !text-white no-underline" data-testid="partner-call">
                      <span className="flex items-center gap-2">
                        <PhoneIcon size={20} />
                        Call {CARE_LINE_LABEL.toLowerCase()}
                      </span>
                      <span className="tnum text-[0.95rem] font-normal">{CARE_LINE_DISPLAY}</span>
                    </a>
                    {called ? (
                      <div className="rounded-2xl bg-accent-soft p-4" role="status" data-testid="partner-thanks">
                        <p className="text-[1.08rem] font-bold text-accent-strong">Thank you. Her phone now shows that you called.</p>
                        <p className="mt-1 text-[0.98rem] leading-snug text-ink-2">Stay with her if you can. Her care team will also see that the call was made.</p>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => live.addPartnerCalled(emergencyFirst)}
                        className="min-h-[54px] cursor-pointer rounded-2xl border-2 border-ink bg-surface text-[1.1rem] font-bold text-ink"
                        data-testid="partner-called"
                      >
                        {emergencyFirst ? "I've called 911" : "I've called them"}
                      </button>
                    )}
                    <div className="rounded-2xl border border-hairline-strong bg-surface p-4" data-testid="partner-say">
                      <p className="text-[0.82rem] font-bold uppercase tracking-[0.07em] text-muted">What to tell them</p>
                      <p className="mt-1.5 text-[1.08rem] leading-snug">&ldquo;{say}&rdquo;</p>
                      {readings ? <p className="mt-2 text-[0.98rem] leading-snug text-ink-2">Her last readings: {readings}.</p> : null}
                      <p className="mt-2 text-[0.98rem] leading-snug text-ink-2">
                        {emergencyFirst
                          ? "Stay with her until help arrives."
                          : now
                            ? "If nobody answers, call 911."
                            : "If nobody answers, try again in 15 minutes. If she feels worse, call 911."}
                      </p>
                    </div>
                  </>
                ) : null}
              </>
            )}
            <p className="mt-auto pt-2 text-center text-[0.8rem] leading-snug text-muted">Shows only what she chose to send. Not a medical device.</p>
          </div>
  );
}

/**
 * The page behind "Send this to someone": one screen for the person she trusted with the call.
 * Who to call, how soon, what to say, and one button that tells her phone the call was made.
 * It shows what she chose to send and nothing else. It never names a condition.
 */
export function PartnerView() {
  const id = useSearchParams().get("patient") ?? "S-01";
  const patient = usePatient(id);
  const clock = useClock();
  const live = useLive(id);
  const p = patient.data;
  const frameHeight = useFrameHeight();
  const isPhone = useIsPhone();
  const state = useMemo(() => (p && clock.ready ? stateAt(p, clock.t, live.responses) : null), [p, clock.ready, clock.t, live.responses]);

  if (patient.error) return <div className="p-8 text-muted">This hand-off could not be opened.</div>;
  if (!p || !state) return <div className="flex min-h-[60dvh] items-center justify-center text-muted">Loading…</div>;

  const screen = <PartnerScreen p={p} state={state} t={clock.t} live={live} />;

  if (isPhone)
    return (
      <div className="min-h-[80dvh] [&>div]:!pt-4">
        {screen}
        <Link href={`/mother?patient=${p.id}`} className="link block px-4 pb-28 text-[0.95rem] font-semibold" data-testid="partner-back">
          ‹ Back to her phone
        </Link>
      </div>
    );

  return (
    <div className="mx-auto grid max-w-[1100px] grid-cols-1 items-start gap-6 px-4 py-5 lg:grid-cols-[minmax(0,300px)_auto_minmax(0,300px)] lg:justify-center lg:gap-10">
      <div className="order-2 lg:order-1">
        <h1 className="section-title">Hand-off page</h1>
        <p className="mt-1 text-[0.92rem] leading-snug text-muted">
          What the person she trusts sees when she taps &ldquo;Send this to someone&rdquo;. Same demo clock as her phone and the clinician view.
        </p>
        <Link href={`/mother?patient=${p.id}`} className="link mt-3 inline-block text-[0.95rem] font-semibold" data-testid="partner-back">
          ‹ Back to her phone
        </Link>
      </div>
      <div className="order-1 flex justify-center lg:order-2">
        <PhoneFrame height={frameHeight} label={`Sent by ${p.display} to someone she trusts`}>
          {screen}
        </PhoneFrame>
      </div>
      <div className="order-3 hidden lg:block">
        <div className="card p-4">
          <div className="eyebrow">Why this page exists</div>
          <p className="mt-1.5 text-[0.92rem] leading-snug text-ink-2">
            At 3 AM with a newborn, the person most able to make a phone call is often not her. The hand-off carries the number, the words and her readings, and one tap tells her phone and her care team that the call was made.
          </p>
          <Link href={`/patient/${p.id}`} className="link mt-2 inline-block text-[0.92rem] font-semibold">
            Open {p.display} in the clinician view
          </Link>
        </div>
      </div>
    </div>
  );
}
