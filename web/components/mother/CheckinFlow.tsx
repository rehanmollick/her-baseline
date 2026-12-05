"use client";

import { useState } from "react";
import type { Answers, CheckinSpec } from "@/lib/types";
import { BackBar, Dots } from "./parts";

/** One question per screen. Tapping Yes or No moves on; Back lets her change an answer. */
export function CheckinFlow({
  spec,
  onDone,
  onCancel,
}: {
  spec: CheckinSpec;
  onDone: (answers: Answers) => void;
  onCancel: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Answers>({});
  const [whyOpen, setWhyOpen] = useState(false);
  const total = spec.questions.length;
  const q = spec.questions[Math.min(index, total - 1)];
  const picked = answers[q.id];

  const answer = (value: boolean) => {
    const next = { ...answers, [q.id]: value };
    setAnswers(next);
    if (index + 1 >= total) {
      // Anything skipped counts as "no", so the answer set is always complete.
      const complete: Answers = {};
      for (const item of spec.questions) complete[item.id] = Boolean(next[item.id]);
      onDone(complete);
    } else {
      setIndex(index + 1);
      setWhyOpen(false);
    }
  };

  const optionCls = (value: boolean) =>
    `flex min-h-[72px] w-full cursor-pointer items-center justify-center rounded-2xl border-2 text-[1.35rem] font-bold transition-colors ${
      picked === value ? "border-accent bg-accent-soft text-accent-strong" : "border-hairline-strong bg-surface text-ink"
    }`;

  return (
    <div className="flex flex-1 flex-col px-5 pb-4" data-testid="checkin-flow" data-question={q.id}>
      <BackBar
        onBack={() => (index === 0 ? onCancel() : setIndex(index - 1))}
        right={<Dots total={total} index={index} />}
      />
      <p className="mt-3 text-[0.95rem] font-semibold text-muted">
        Question {index + 1} of {total}
      </p>
      <h1 className="font-title mt-2 text-[1.75rem] font-medium leading-[1.2]" data-testid="question-text">
        {q.text}
      </h1>

      <div className="mt-auto pt-8">
        <div className="grid grid-cols-2 gap-3">
          <button type="button" className={optionCls(true)} onClick={() => answer(true)} data-testid="answer-yes" aria-pressed={picked === true}>
            Yes
          </button>
          <button type="button" className={optionCls(false)} onClick={() => answer(false)} data-testid="answer-no" aria-pressed={picked === false}>
            No
          </button>
        </div>
        <div className="mt-3">
          <button
            type="button"
            onClick={() => setWhyOpen(!whyOpen)}
            aria-expanded={whyOpen}
            data-testid="why-toggle"
            className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-1.5 text-[0.98rem] font-semibold text-accent"
          >
            Why am I being asked this?
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden className={`transition-transform ${whyOpen ? "rotate-180" : ""}`}>
              <path d="M5 9l7 7 7-7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          {whyOpen ? (
            <div className="rounded-2xl bg-accent-soft px-4 py-3 text-[1rem] leading-snug text-ink-2" data-testid="why-text">
              <p>{spec.why}</p>
              <p className="mt-2">
                Your answers help your care team decide if they should check on you. They are not a test, and there are no wrong answers.
              </p>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
