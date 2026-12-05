"use client";

import { useRef, useState } from "react";
import type { Answers, CheckinSpec } from "@/lib/types";
import { BackBar, BigButton, Card, Dots, TextAction } from "./parts";
import type { Temperature } from "./store";

// Plausible thermometer readings. Anything outside is almost always a typing slip.
const TEMP_RANGE = { F: [93, 109.4], C: [34, 43] } as const;

type Unit = "F" | "C";
const fmtTyped = (v: number, unit: Unit) => `${Number(v.toFixed(1))} °${unit}`;

/**
 * One optional screen: the number a nurse will ask for on the phone. A reading counts toward who
 * she should call, so a number that cannot be read is never dropped quietly: she stays here until
 * she corrects it or chooses Skip herself.
 */
function TemperatureStep({ onBack, onDone }: { onBack: () => void; onDone: (temp: Temperature | null) => void }) {
  const [unit, setUnit] = useState<Unit>("F");
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  // Set when the number fits the other unit: one tap accepts it in that unit.
  const [fix, setFix] = useState<{ value: number; unit: Unit } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const clear = () => {
    setError(null);
    setFix(null);
  };

  const save = () => {
    const v = Number(text.replace(",", "."));
    setFix(null);
    if (text.trim() === "" || !Number.isFinite(v)) {
      setError("Enter the number on your thermometer, or tap Skip.");
      return;
    }
    const [lo, hi] = TEMP_RANGE[unit];
    if (v < lo || v > hi) {
      const other: Unit = unit === "F" ? "C" : "F";
      const fits = v >= TEMP_RANGE[other][0] && v <= TEMP_RANGE[other][1];
      if (fits) {
        setError(`${Number(v.toFixed(1))} does not look like a °${unit} reading. Is your thermometer in °${other}?`);
        setFix({ value: Math.round(v * 10) / 10, unit: other });
      } else {
        setError("We could not read that number as a temperature. Please check your thermometer and type it again, or tap Skip.");
      }
      return;
    }
    onDone({ value: Math.round(v * 10) / 10, unit });
  };

  const retype = () => {
    setText("");
    clear();
    inputRef.current?.focus();
  };

  const unitCls = (u: "F" | "C") =>
    `flex min-h-[52px] flex-1 cursor-pointer items-center justify-center rounded-xl border-2 text-[1.15rem] font-bold ${
      unit === u ? "border-accent bg-accent-soft text-accent-strong" : "border-hairline-strong bg-surface text-ink"
    }`;

  return (
    <div className="flex flex-1 flex-col px-5 pb-4" data-testid="temperature-step">
      <BackBar onBack={onBack} />
      <p className="mt-3 text-[0.95rem] font-semibold text-muted">One last thing · optional</p>
      <h1 className="font-title mt-2 text-[1.75rem] font-medium leading-[1.2]">If you have a thermometer, what does it read?</h1>
      <p className="mt-2 text-[1.02rem] leading-snug text-ink-2">
        Your care team will ask for this number if you call. No thermometer nearby? Skip this.
      </p>

      {error ? (
        <Card className="mt-3 !border-2 !border-ink-2 !p-4" testId="temperature-error">
          <p role="alert" className="text-[1.02rem] font-semibold leading-snug text-ink">
            {error}
          </p>
          {fix ? (
            <div className="mt-3 space-y-2">
              <button
                type="button"
                onClick={() => onDone(fix)}
                data-testid="temperature-fix"
                className="tnum flex min-h-[52px] w-full cursor-pointer items-center justify-center rounded-xl border-2 border-accent bg-accent-soft px-3 text-[1.08rem] font-bold text-accent-strong"
              >
                Yes, it is {fmtTyped(fix.value, fix.unit)}
              </button>
              <button
                type="button"
                onClick={retype}
                data-testid="temperature-retype"
                className="flex min-h-[52px] w-full cursor-pointer items-center justify-center rounded-xl border-2 border-hairline-strong bg-surface px-3 text-[1.08rem] font-bold text-ink"
              >
                No, let me type it again
              </button>
            </div>
          ) : null}
        </Card>
      ) : null}

      <div className="mt-4 flex gap-2.5" role="group" aria-label="Thermometer unit">
        <button type="button" className={unitCls("F")} aria-pressed={unit === "F"} onClick={() => (setUnit("F"), clear())} data-testid="temperature-unit-f">
          °F
        </button>
        <button type="button" className={unitCls("C")} aria-pressed={unit === "C"} onClick={() => (setUnit("C"), clear())} data-testid="temperature-unit-c">
          °C
        </button>
      </div>
      <label htmlFor="temperature-input" className="mt-4 block text-[1.05rem] font-bold text-ink">
        Temperature <span className="font-normal text-muted">(°{unit})</span>
      </label>
      <input
        id="temperature-input"
        ref={inputRef}
        data-testid="temperature-input"
        inputMode="decimal"
        autoComplete="off"
        value={text}
        placeholder={unit === "F" ? "98.6" : "37.0"}
        onChange={(e) => {
          setText(e.target.value.replace(/[^0-9.,]/g, "").slice(0, 5));
          clear();
        }}
        className="tnum mt-1.5 h-[64px] w-full rounded-2xl border-2 border-hairline-strong bg-surface text-center text-[2rem] font-bold text-ink placeholder:text-hairline-strong focus:border-accent focus:outline-none"
      />

      <div className="mt-auto pt-6">
        <BigButton onClick={save} testId="temperature-save">
          Save and finish
        </BigButton>
        <div className="mt-1 flex justify-center">
          <TextAction onClick={() => onDone(null)} testId="temperature-skip" className="w-full">
            {error ? "Skip the thermometer" : "Skip"}
          </TextAction>
        </div>
      </div>
    </div>
  );
}

/** One question per screen. Tapping Yes or No moves on; Back lets her change an answer. */
export function CheckinFlow({
  spec,
  onDone,
  onCancel,
  askTemperature = false,
}: {
  spec: CheckinSpec;
  onDone: (answers: Answers, temperature: Temperature | null) => void;
  onCancel: () => void;
  /** After the questions, offer one optional screen for a thermometer reading. A reading counts toward routing. */
  askTemperature?: boolean;
}) {
  const [index, setIndex] = useState(0);
  const [done, setDone] = useState<Answers | null>(null);
  const [answers, setAnswers] = useState<Answers>({});
  const [whyOpen, setWhyOpen] = useState(false);
  const total = spec.questions.length;
  const q = spec.questions[Math.min(index, total - 1)];
  const picked = answers[q.id];

  const answer = (value: boolean) => {
    const next = { ...answers, [q.id]: value };
    setAnswers(next);
    // A yes that already means "call now" ends the questions at once: nothing should stand between her and the result.
    const nowGroups = new Set((spec.routing ?? []).filter((r) => r.urgency === "now").flatMap((r) => r.when_any_group));
    if (value && nowGroups.has(q.group)) {
      // Only what she was actually asked is recorded: the care team must not read an unasked question as "No".
      onDone({ ...next }, null);
      return;
    }
    if (index + 1 >= total) {
      // Anything skipped counts as "no", so the answer set is always complete.
      const complete: Answers = {};
      for (const item of spec.questions) complete[item.id] = Boolean(next[item.id]);
      // If her answers already mean "call now", do not hold the result behind an optional question.
      const yesGroups = new Set(spec.questions.filter((item) => complete[item.id]).map((item) => item.group));
      const urgent = (spec.routing ?? []).some((r) => r.urgency === "now" && r.when_any_group.some((g) => yesGroups.has(g)));
      if (askTemperature && !urgent) setDone(complete);
      else onDone(complete, null);
    } else {
      setIndex(index + 1);
      setWhyOpen(false);
    }
  };

  const optionCls = (value: boolean) =>
    `flex min-h-[72px] w-full cursor-pointer items-center justify-center rounded-2xl border-2 text-[1.35rem] font-bold transition-colors ${
      picked === value ? "border-accent bg-accent-soft text-accent-strong" : "border-hairline-strong bg-surface text-ink"
    }`;

  if (done) {
    return <TemperatureStep onBack={() => setDone(null)} onDone={(temp) => onDone(done, temp)} />;
  }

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
