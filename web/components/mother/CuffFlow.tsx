"use client";

import { useEffect, useState } from "react";
import { RULES, applyResponses } from "@/lib/rules";
import type { CheckinKind, CuffResponse, Patient, PatientState } from "@/lib/types";
import { BackBar, BigButton, Card, DemoAction, TextAction } from "./parts";
import type { CuffPlace } from "./store";

export type CuffStage = "intro" | "entry" | "wait";

const SYS_RANGE: [number, number] = [60, 260];
const DIA_RANGE: [number, number] = [30, 160];
const PULSE_RANGE: [number, number] = [30, 220];

const STEPS = [
  "Sit down with your back supported and both feet flat on the floor.",
  "Rest quietly for 5 minutes first.",
  "Rest your arm on a table so the cuff is level with your heart.",
  "Do not talk while the cuff is working.",
];

function NumberField({
  label,
  hint,
  value,
  onChange,
  start,
  range,
  testId,
  small,
}: {
  label: string;
  hint: string;
  value: string;
  onChange: (v: string) => void;
  start: number;
  range: [number, number];
  testId: string;
  small?: boolean;
}) {
  const bump = (d: number) => {
    const cur = Math.round(Number(value.replace(",", ".")));
    const base = value !== "" && Number.isFinite(cur) ? cur + d : start;
    onChange(String(Math.max(range[0], Math.min(range[1], base))));
  };
  const stepBtn =
    "flex h-[56px] w-[56px] shrink-0 cursor-pointer items-center justify-center rounded-2xl border-2 border-hairline-strong bg-surface text-[1.7rem] font-bold leading-none text-ink active:bg-accent-soft";
  return (
    <div>
      <label htmlFor={testId} className="block text-[1.05rem] font-bold text-ink">
        {label} <span className="font-normal text-muted">{hint}</span>
      </label>
      <div className="mt-1.5 flex items-center gap-2.5">
        <button type="button" className={stepBtn} onClick={() => bump(-1)} aria-label={`${label}: one lower`} data-testid={`${testId}-minus`}>
          −
        </button>
        <input
          id={testId}
          data-testid={testId}
          inputMode="numeric"
          autoComplete="off"
          value={value}
          placeholder="—"
          // A decimal point is kept as typed so saving can round it out loud, not silently.
          onChange={(e) => onChange(e.target.value.replace(/[^0-9.,]/g, "").slice(0, 5))}
          className={`tnum h-[56px] min-w-0 flex-1 rounded-2xl border-2 border-hairline-strong bg-surface text-center font-bold text-ink placeholder:text-hairline-strong focus:border-accent focus:outline-none ${
            small ? "text-[1.5rem]" : "text-[2rem]"
          }`}
        />
        <button type="button" className={stepBtn} onClick={() => bump(1)} aria-label={`${label}: one higher`} data-testid={`${testId}-plus`}>
          +
        </button>
      </div>
    </div>
  );
}

/** Counts down to a wall-clock time, so it keeps running while she is away from this screen. */
function Countdown({ until, onReady }: { until: number; onReady: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const left = Math.max(0, Math.ceil((until - now) / 1000));
  const mm = Math.floor(left / 60);
  const ss = String(left % 60).padStart(2, "0");
  return (
    <>
      <div className="tnum mt-5 text-center text-[3.4rem] font-bold leading-none text-ink" aria-live="off" data-testid="cuff-countdown">
        {mm}:{ss}
      </div>
      <p className="mt-2 text-center text-[1rem] text-muted">{left > 0 ? "until your second reading" : "You can take your second reading now."}</p>
      <div className="mt-auto pt-6">
        <BigButton onClick={onReady} disabled={left > 0} testId="cuff-ready">
          Take second reading
        </BigButton>
      </div>
    </>
  );
}

export function CuffFlow({
  patient,
  state,
  kind,
  initialStage,
  onSave,
  onDone,
  onCancel,
  onSkipWait,
  place,
  onPlace,
}: {
  patient: Patient;
  state: PatientState;
  kind: CheckinKind;
  initialStage: CuffStage;
  onSave: (systolic: number, diastolic: number, pulse: number | null) => void;
  onDone: () => void;
  onCancel: () => void;
  /** Presenter shortcut: the demo clock jumps ahead by the wait, so the two readings are stamped apart. */
  onSkipWait: () => void;
  /** Her saved place in the flow for this episode, if any (kept on this device). */
  place: CuffPlace | null;
  /** Save or clear her place, so leaving during the wait does not mean starting over. */
  onPlace: (place: CuffPlace | null) => void;
}) {
  const [stage, setStage] = useState<CuffStage>(initialStage);
  const [sys, setSys] = useState("");
  const [dia, setDia] = useState("");
  const [pulse, setPulse] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [canSwap, setCanSwap] = useState(false);
  // Her answers already sent her to the care team today. The reading still helps them.
  const alreadyRouted = state.status === "routed";

  const required = RULES.blood_pressure.readings_required;
  const waitMinutes = RULES.blood_pressure.minutes_between;
  const taken = state.cuff.length;
  const readingNo = taken + 1;
  const last = taken ? state.cuff[taken - 1] : null;
  const scripted = (patient.scripted ?? []).filter((r): r is CuffResponse => r.type === "cuff");
  const script = scripted.length ? scripted[Math.min(taken, scripted.length - 1)] : null;

  const edit = (set: (v: string) => void) => (v: string) => {
    set(v);
    setError(null);
    setCanSwap(false);
  };

  const fillScript = () => {
    if (!script) return;
    setSys(String(script.systolic));
    setDia(String(script.diastolic));
    setPulse(script.heart_rate ? String(script.heart_rate) : "");
    setError(null);
  };

  const swap = () => {
    setSys(dia);
    setDia(sys);
    setError(null);
    setCanSwap(false);
  };

  const save = () => {
    const num = (v: string) => (v.trim() === "" ? NaN : Number(v.replace(",", ".")));
    const rawS = num(sys);
    const rawD = num(dia);
    const rawP = pulse.trim() === "" ? null : num(pulse);
    setCanSwap(false);
    if (!Number.isFinite(rawS) || !Number.isFinite(rawD)) {
      setError("Please enter both numbers from your cuff.");
      return;
    }
    if (rawP === null && kind === "hemorrhage") {
      // for a bleeding check the pulse matters as much as the pressure
      setError("Please also enter the pulse number your cuff shows. It is the small number, often marked with a heart.");
      return;
    }
    if (rawP === null && Number.isFinite(rawS) && rawS < 90) {
      // a low top number is only half the picture: the pulse says how the body is coping
      setError("That top number is on the low side. Please also enter the pulse number your cuff shows, often marked with a heart.");
      return;
    }
    if (rawP !== null && !Number.isFinite(rawP)) {
      setError("The pulse number looks unusual. Check it, or leave it empty.");
      return;
    }
    // Cuffs show whole numbers. Round a decimal where she can see it, and let her confirm.
    const s = Math.round(rawS);
    const d = Math.round(rawD);
    const p = rawP === null ? null : Math.round(rawP);
    if (s !== rawS || d !== rawD || (p !== null && p !== rawP)) {
      setSys(String(s));
      setDia(String(d));
      setPulse(p === null ? "" : String(p));
      setError("Cuffs show whole numbers, so we rounded what you typed. Check that it matches your cuff, then save.");
      return;
    }
    if (d > s) {
      setError("The top number is usually the bigger one. Are they swapped?");
      setCanSwap(true);
      return;
    }
    if (s < SYS_RANGE[0] || s > SYS_RANGE[1] || d < DIA_RANGE[0] || d > DIA_RANGE[1] || d === s) {
      setError("Those numbers look unusual. Please check the cuff screen and enter them again.");
      return;
    }
    if (p !== null && (p < PULSE_RANGE[0] || p > PULSE_RANGE[1])) {
      setError("The pulse number looks unusual. Check it, or leave it empty.");
      return;
    }
    setError(null);
    // Same rules the care team's view uses: decide where to go next before the store updates.
    const next = [...state.cuff.map((c) => ({ systolic: c.systolic, diastolic: c.diastolic })), { systolic: s, diastolic: d }];
    const hr = p ?? [...state.cuff].reverse().find((c) => c.heart_rate)?.heart_rate ?? null;
    const outcome = applyResponses(2, kind, state.answers, next, hr);
    onSave(s, d, p);
    setSys("");
    setDia("");
    setPulse("");
    // Show the result as soon as this reading changes who she should call or how soon. If she was
    // already sent to her care team today by her answers, keep going to the second reading.
    const newlyRouted = outcome.status === "routed" && (!alreadyRouted || outcome.urgency === "now");
    if (newlyRouted || next.length >= required) {
      onPlace(null);
      onDone();
    } else {
      onPlace({ taken: next.length, waitUntil: Date.now() + waitMinutes * 60 * 1000, open: true });
      setStage("wait");
    }
  };

  if (stage === "intro") {
    return (
      <div className="flex flex-1 flex-col px-5 pb-4" data-testid="cuff-intro">
        <BackBar onBack={onCancel} />
        <p className="mt-3 text-[0.95rem] font-semibold text-muted">Blood pressure</p>
        <h1 className="font-title mt-2 text-[1.75rem] font-medium leading-[1.2]">
          {alreadyRouted ? "Let's also get your blood pressure" : "Get ready for your reading"}
        </h1>
        {alreadyRouted ? (
          <p className="mt-3 rounded-2xl border-2 border-hairline-strong bg-surface px-4 py-3 text-[1.05rem] font-semibold leading-snug text-ink" data-testid="cuff-routed-line">
            Your care team should hear from you today. Let&apos;s also get your blood pressure.
          </p>
        ) : null}
        <ol className="mt-5 space-y-3">
          {STEPS.map((s, i) => (
            <li key={i} className="flex items-start gap-3 text-[1.08rem] leading-snug text-ink">
              <span className="tnum mt-[1px] flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[0.95rem] font-bold text-accent-strong">
                {i + 1}
              </span>
              <span>{s}</span>
            </li>
          ))}
        </ol>
        <p className="mt-5 rounded-2xl bg-accent-soft px-4 py-3 text-[1rem] leading-snug text-ink-2">
          This takes about 10 minutes in total: {required} readings, {waitMinutes} minutes apart. If the baby needs you, that comes first. Each reading
          is saved, so you can leave and come back without starting over.
        </p>
        <div className="mt-auto pt-6">
          <BigButton onClick={() => setStage("entry")} testId="cuff-start">
            I&apos;m ready
          </BigButton>
          {alreadyRouted ? (
            <div className="mt-1 flex justify-center">
              <TextAction onClick={onCancel} testId="cuff-see-who" className="w-full">
                See who to call first
              </TextAction>
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  if (stage === "wait") {
    return (
      <div className="flex flex-1 flex-col px-5 pb-4" data-testid="cuff-wait">
        <BackBar onBack={onCancel} label="Home" />
        <p className="mt-3 text-[0.95rem] font-semibold text-muted">Blood pressure</p>
        <h1 className="font-title mt-2 text-[1.75rem] font-medium leading-[1.2]">Now rest for a few minutes</h1>
        {last ? (
          <div className="mt-4 rounded-2xl border border-hairline bg-surface px-4 py-3.5" data-testid="cuff-last">
            <p className="tnum text-[1.08rem] text-ink-2">
              First reading: <strong className="text-ink">{last.systolic}/{last.diastolic}</strong>
            </p>
            <p className="mt-1 text-[1.05rem] leading-snug text-ink">Saved. We will look at both readings together.</p>
          </div>
        ) : null}
        <p className="mt-3 text-[1.08rem] leading-snug text-ink-2">
          {alreadyRouted
            ? "Stay seated and keep your arm relaxed. You do not need to wait to call your care team. Tap Home to see the number."
            : "Stay seated and keep your arm relaxed. If the baby needs you, that comes first."}
        </p>
        <p className="mt-2 text-[1.02rem] leading-snug text-ink-2" data-testid="cuff-leave-note">
          You can leave this screen. When you come back, you pick up at your second reading.
        </p>
        <Countdown until={place && place.taken === taken ? place.waitUntil : 0} onReady={() => setStage("entry")} />
        <DemoAction
          onClick={() => {
            onPlace({ taken, waitUntil: 0, open: true });
            onSkipWait();
            setStage("entry");
          }}
          testId="cuff-skip-wait"
        >
          Demo: skip the wait
        </DemoAction>
      </div>
    );
  }

  const title = readingNo === 1 ? "First reading" : readingNo === 2 ? "Second reading" : "One more reading";
  return (
    <div className="flex flex-1 flex-col px-5 pb-4" data-testid="cuff-entry" data-reading={readingNo}>
      <BackBar onBack={onCancel} />
      <p className="mt-3 text-[0.95rem] font-semibold text-muted">
        Blood pressure{readingNo <= required ? ` · reading ${readingNo} of ${required}` : ""}
      </p>
      <h1 className="font-title mt-2 text-[1.75rem] font-medium leading-[1.2]">{title}</h1>
      <p className="mt-1.5 text-[1.02rem] text-ink-2">
        {readingNo === 2 && last ? (
          <span data-testid="cuff-resume-note">
            Your first reading ({last.systolic}/{last.diastolic}) is saved.{" "}
          </span>
        ) : null}
        Enter the numbers shown on your cuff.
      </p>

      {error ? (
        <Card className="mt-3 !border-2 !border-ink-2 !p-4" testId="cuff-error">
          <p role="alert" className="text-[1.02rem] font-semibold leading-snug text-ink">
            {error}
          </p>
          {canSwap ? (
            <button
              type="button"
              onClick={swap}
              data-testid="cuff-swap"
              className="mt-3 flex min-h-[52px] w-full cursor-pointer items-center justify-center rounded-xl border-2 border-accent bg-accent-soft text-[1.08rem] font-bold text-accent-strong"
            >
              Swap them
            </button>
          ) : null}
        </Card>
      ) : null}

      <div className="mt-4 space-y-4">
        <NumberField label="Top number" hint="(SYS)" value={sys} onChange={edit(setSys)} start={120} range={SYS_RANGE} testId="cuff-sys" />
        <NumberField label="Bottom number" hint="(DIA)" value={dia} onChange={edit(setDia)} start={80} range={DIA_RANGE} testId="cuff-dia" />
        <NumberField label="Pulse" hint={kind === "hemorrhage" ? "(needed for this check)" : Number(sys) > 0 && Number(sys) < 90 ? "(needed with a low top number)" : "(optional)"} value={pulse} onChange={edit(setPulse)} start={75} range={PULSE_RANGE} testId="cuff-pulse" small />
      </div>

      <div className="mt-auto pt-6">
        <BigButton onClick={save} testId="cuff-save">
          Save reading
        </BigButton>
        {script ? (
          <DemoAction onClick={fillScript} testId="cuff-fill-script">
            Demo: fill scripted reading
          </DemoAction>
        ) : null}
      </div>
    </div>
  );
}
