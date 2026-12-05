"use client";

import { useEffect, useRef, useState } from "react";
import { LevelChip } from "@/components/ui/LevelChip";
import { fmtRelative, levelColors } from "@/lib/format";
import type { Night, Patient, PatientState, TimelineEntry } from "@/lib/types";
import { evaluateBp, evaluateCheckin, evaluateCombination, evaluateTemperature } from "@/lib/rules";
import { criterionKind } from "./fmt";
import { actionCopy, handoverNote, outreachLine, scheduleComparison, scheduleLine, unanswered, type CareInfo } from "./model";
import { ackIntervalLine, routedLine, steppedLine, type RouteHistory } from "./extra";
import { InCareBadge, LiveBadge } from "./parts";

const PREECLAMPSIA_LINE = "Postpartum preeclampsia can appear days to weeks after birth, often after she has gone home. A raised reading at this stage should not wait for the routine visit.";

export function ActionPanel({
  patient,
  state,
  care,
  night,
  entry,
  t,
  pulseThreshold,
  route = null,
  onAcknowledge,
  onOutreach,
}: {
  patient: Patient;
  state: PatientState;
  care: CareInfo;
  night: Night | null;
  entry: TimelineEntry | null;
  t: number;
  pulseThreshold?: number;
  /** when she was first routed and when the current urgency was reached */
  route?: RouteHistory | null;
  onAcknowledge: () => void;
  /** record that the care team reached out about an unanswered check-in */
  onOutreach?: (text: string) => void;
}) {
  const [handover, setHandover] = useState(false);
  const kind = state.episode?.kind ?? null;
  const hypertensive = kind === "hypertensive" || patient.condition === "hypertensive";
  const c = levelColors(state.level);
  const { headline, body } = actionCopy(patient, state, care, night, t);
  const sched = scheduleComparison(patient, t);
  const published = criterionKind(state.criterion) === "published";
  // Every other rule her answers and readings meet at level 3, so one of ours never hides a published one.
  const alsoMet = (() => {
    const kind = state.episode?.kind;
    if (state.status !== "routed" || !kind || !state.criterion) return [];
    const out = [];
    if (state.answers) out.push(evaluateCheckin(kind, state.answers));
    const temp = evaluateTemperature(state.temperature_c);
    if (temp) out.push(temp);
    if (state.cuff.length) {
      out.push(evaluateBp(state.cuff));
      const combo = evaluateCombination(kind, state.answers, state.cuff);
      if (combo) out.push(combo);
    }
    const seen = new Set<string>([state.criterion]);
    return out.filter((o) => {
      if ((o.level ?? 0) < 3 || !o.criterion || seen.has(o.criterion)) return false;
      seen.add(o.criterion);
      return true;
    }) as { criterion: string }[];
  })();
  const routed = state.status === "routed";
  const acked = routed && state.acknowledged_t !== null;
  const ackLine = ackIntervalLine(route, state.acknowledged_t);
  const un = unanswered(state, t);
  const reached = un ? outreachLine(un, t) : null;
  const showOutreach = Boolean(un && (un.overdue || un.outreach) && onOutreach);
  // "what was said": a note the care team wrote, not the bare acknowledgement click
  const said = care.latest && !(care.latest.type === "care_ack" && care.latest.live) ? care.latest : null;

  // once acknowledged, the in-care state and what was said lead the panel (visible without scrolling)
  const ackBlock = routed ? (
          acked ? (
            <div className="mt-3 rounded-lg border-[1.5px] border-ink bg-surface p-3" data-testid="ack-state">
              <div className="tnum flex flex-wrap items-center gap-2 text-[0.98rem] font-bold">
                <InCareBadge>In care</InCareBadge>
                <span>In care · acknowledged {fmtRelative(state.acknowledged_t as number, t)}</span>
                {care.latest?.live ? <LiveBadge /> : null}
              </div>
              {ackLine ? (
                <p className="tnum mt-1 text-[0.92rem] font-bold" data-testid="ack-interval">
                  {ackLine}.
                </p>
              ) : null}
              {said ? (
                <p className="mt-1.5 text-[0.95rem] leading-snug text-ink" data-testid="care-said">
                  <span className="eyebrow mr-2">What was said</span>
                  {said.text} <span className="tnum text-[0.84rem] text-muted">({fmtRelative(said.t, t)})</span>
                </p>
              ) : care.latest ? (
                <p className="mt-1 text-[0.92rem] text-ink-2">{care.latest.text}</p>
              ) : null}
              <p className="mt-1 text-[0.84rem] text-muted">Her phone now says her care team is on this.</p>
            </div>
          ) : (
            <div className="mt-3 flex flex-wrap items-center gap-3 rounded-lg border border-dashed border-ink-2 p-3">
              <button type="button" className="btn btn-primary" data-testid="ack-button" onClick={onAcknowledge}>
                Acknowledge
              </button>
              <span className="min-w-0 flex-1 text-[0.9rem] text-ink-2">
                <strong>Not yet acknowledged by the care team.</strong> Acknowledging tells her phone that someone is on this.
              </span>
            </div>
          )
        ) : null;

  return (
    <section className="card overflow-hidden" data-testid="action-panel" data-acknowledged={acked ? "1" : "0"}>
      <div className="border-l-[6px] p-4 sm:p-5" style={{ borderColor: care.inCare ? "var(--ink)" : c.solid }}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="eyebrow">Suggested action</div>
          <div className="flex flex-wrap items-center gap-1.5">
            {care.inCare ? <InCareBadge /> : null}
            <LevelChip level={state.level} urgency={state.urgency} size="sm" subdued={care.inCare} />
          </div>
        </div>
        <div className="font-title mt-2 text-[1.5rem] font-medium leading-snug" data-testid="action-headline">
          {headline}
        </div>
        {routed && acked ? ackBlock : null}
        <p className="mt-1.5 text-[0.96rem]">{body}</p>

        {route ? (
          <ol className="tnum mt-2.5 space-y-0.5 text-[0.92rem] text-ink-2" data-testid="route-history">
            <li>
              <strong className="text-ink">{routedLine(route.first)}</strong>
              {route.steppedUp ? "" : ` · ${fmtRelative(route.first.t, t)}`}
            </li>
            {route.steppedUp ? (
              <li>
                <strong className="text-ink">{steppedLine(route.current)}</strong> · {fmtRelative(route.current.t, t)}
              </li>
            ) : null}
          </ol>
        ) : null}

        {state.criterion ? (
          <div className="mt-3 rounded-lg border border-hairline-strong bg-surface-2 p-3">
            <div className="eyebrow">{published ? "Published criterion" : "Our rule (not a published criterion)"}</div>
            <div className="mt-0.5 text-[0.95rem] font-bold">{state.criterion}</div>
            {alsoMet.length ? (
              <ul className="mt-2 space-y-1 border-t border-hairline pt-2 text-[0.88rem] text-ink-2" data-testid="also-met">
                {alsoMet.map((o) => (
                  <li key={o.criterion}>
                    <strong>Also met ({criterionKind(o.criterion) === "published" ? "published criterion" : "our rule"}):</strong> {o.criterion}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}

        {routed && !acked ? ackBlock : null}

        {showOutreach && un ? (
          <div className={`mt-3 rounded-lg p-3 ${un.outreach ? "border-[1.5px] border-ink bg-surface" : "border border-dashed border-ink-2"}`} data-testid="outreach-task" data-reached={un.outreach ? "1" : "0"}>
            {reached ? (
              <p className="tnum text-[0.95rem] font-bold leading-snug" data-testid="outreach-line">
                {reached}
              </p>
            ) : (
              <p className="text-[0.92rem] leading-snug text-ink-2">
                <strong className="text-ink">Task for the care team: reach out to her.</strong> Record what happened; it goes on the timeline and the handover note.
              </p>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {un.outreach ? <span className="text-[0.84rem] text-muted">Another attempt:</span> : null}
              <button type="button" className={`btn ${un.outreach ? "btn-sm" : "btn-primary"}`} data-testid="outreach-reached" onClick={() => onOutreach?.("Reached her")}>
                Reached her
              </button>
              <button type="button" className={`btn ${un.outreach ? "btn-sm" : ""}`} data-testid="outreach-message" onClick={() => onOutreach?.("Left a message")}>
                Left a message
              </button>
            </div>
          </div>
        ) : null}

        {sched ? (
          <div className="mt-3 border-t border-hairline pt-3" data-testid="schedule-comparison">
            <div className="eyebrow">Schedule comparison (not an outcome)</div>
            <p className="tnum mt-0.5 text-[0.92rem] text-ink-2">{scheduleLine(sched)}</p>
          </div>
        ) : null}

        {hypertensive ? <p className="mt-3 border-t border-hairline pt-3 text-[0.9rem] text-ink-2">{PREECLAMPSIA_LINE}</p> : null}

        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-hairline pt-3">
          <p className="min-w-0 flex-1 text-[0.8rem] text-muted">Flags and routes only. This is not a diagnosis; clinical judgement decides what happens next.</p>
          <button type="button" className="btn btn-sm shrink-0" data-testid="handover-button" onClick={() => setHandover(true)}>
            Copy handover note
          </button>
        </div>
      </div>
      {handover ? (
        <HandoverModal text={handoverNote({ patient, state, night, entry, care, t, pulseThreshold, route })} tag={patient.tag} onClose={() => setHandover(false)} />
      ) : null}
    </section>
  );
}

function HandoverModal({ text, tag, onClose }: { text: string; tag: string; onClose: () => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [copied, setCopied] = useState<"" | "ok" | "manual">("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied("ok");
    } catch {
      // clipboard blocked (permissions or an insecure origin): select the text so Ctrl/Cmd+C works
      ref.current?.focus();
      ref.current?.select();
      let ok = false;
      try {
        ok = document.execCommand("copy");
      } catch {
        ok = false;
      }
      setCopied(ok ? "ok" : "manual");
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-[rgba(20,33,30,0.45)] p-3 sm:p-6" role="dialog" aria-modal="true" aria-label="Handover note" onClick={onClose}>
      <div className="card flex max-h-[calc(100vh-7rem)] w-full max-w-[46rem] flex-col p-4 sm:p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="section-title">Handover note</h2>
            <p className="mt-0.5 text-[0.88rem] text-muted">
              SBAR, written from the same explanation the page shows. {/real/i.test(tag) ? "Real band data." : "Simulated patient."} Plain text, ready to paste.
            </p>
          </div>
          <button type="button" className="btn btn-sm shrink-0" onClick={onClose}>
            Close
          </button>
        </div>
        <textarea
          ref={ref}
          readOnly
          value={text}
          data-testid="handover-text"
          className="tnum mt-3 min-h-[18rem] w-full flex-1 resize-none rounded-lg border border-hairline-strong bg-surface-2 p-3 text-[0.84rem] leading-[1.45] text-ink"
          spellCheck={false}
        />
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button type="button" className="btn btn-primary" data-testid="handover-copy" onClick={copy}>
            {copied === "ok" ? "Copied" : "Copy to clipboard"}
          </button>
          <span className="text-[0.86rem] text-muted" aria-live="polite">
            {copied === "ok" ? "The note is on the clipboard." : copied === "manual" ? "The text is selected: press Ctrl or Cmd + C." : "Flag and route only; not a diagnosis."}
          </span>
        </div>
      </div>
    </div>
  );
}
