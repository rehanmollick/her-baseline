"use client";

import { useEffect, useState } from "react";
import { RULES, applyResponses } from "@/lib/rules";
import type { CheckinKind, CuffResponse, Patient, PatientState } from "@/lib/types";
import { BackBar, BigButton, Card, DemoAction } from "./parts";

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
    const cur = parseInt(value, 10);
    const base = Number.isFinite(cur) ? cur + d : start;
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
          pattern="[0-9]*"
          autoComplete="off"
          value={value}
          placeholder="—"
          onChange={(e) => onChange(e.target.value.replace(/[^0-9]/g, "").slice(0, 3))}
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

function Countdown({ minutes, onReady }: { minutes: number; onReady: () => void }) {
  const [left, setLeft] = useState(minutes * 60);
  useEffect(() => {
    const id = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, []);
  const mm = Math.floor(left / 60);
  const ss = String(left % 60).padStart(2, "0");
  return (
    <>
      <div className="tnum mt-6 text-center text-[3.4rem] font-bold leading-none text-ink" aria-live="off" data-testid="cuff-countdown">
        {mm}:{ss}
      </div>
      <p className="mt-2 text-center text-[1rem] text-muted">{left > 0 ? "until your second reading" : "You can take your second reading now."}</p>
      <div className="mt-auto pt-8">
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
}: {
  patient: Patient;
  state: PatientState;
  kind: CheckinKind;
  initialStage: CuffStage;
  onSave: (systolic: number, diastolic: number, pulse: number | null) => void;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [stage, setStage] = useState<CuffStage>(initialStage);
  const [sys, setSys] = useState("");
  const [dia, setDia] = useState("");
  const [pulse, setPulse] = useState("");
  const [error, setError] = useState<string | null>(null);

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
  };

  const fillScript = () => {
    if (!script) return;
    setSys(String(script.systolic));
    setDia(String(script.diastolic));
    setPulse(script.heart_rate ? String(script.heart_rate) : "");
    setError(null);
  };

  const save = () => {
    const s = parseInt(sys, 10);
    const d = parseInt(dia, 10);
    const p = pulse === "" ? null : parseInt(pulse, 10);
    if (!Number.isFinite(s) || !Number.isFinite(d)) {
      setError("Please enter both numbers from your cuff.");
      return;
    }
    if (s < SYS_RANGE[0] || s > SYS_RANGE[1] || d < DIA_RANGE[0] || d > DIA_RANGE[1] || d >= s) {
      setError("Those numbers look unusual. Please check the cuff screen and enter them again.");
      return;
    }
    if (p !== null && (!Number.isFinite(p) || p < PULSE_RANGE[0] || p > PULSE_RANGE[1])) {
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
    if (outcome.status === "routed" || next.length >= required) onDone();
    else setStage("wait");
  };

  if (stage === "intro") {
    return (
      <div className="flex flex-1 flex-col px-5 pb-4" data-testid="cuff-intro">
        <BackBar onBack={onCancel} />
        <p className="mt-3 text-[0.95rem] font-semibold text-muted">Blood pressure</p>
        <h1 className="font-title mt-2 text-[1.75rem] font-medium leading-[1.2]">Get ready for your reading</h1>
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
          We will ask for {required} readings, a few minutes apart. If the baby needs you, that comes first. Come back when you can.
        </p>
        <div className="mt-auto pt-6">
          <BigButton onClick={() => setStage("entry")} testId="cuff-start">
            I&apos;m ready
          </BigButton>
        </div>
      </div>
    );
  }

  if (stage === "wait") {
    return (
      <div className="flex flex-1 flex-col px-5 pb-4" data-testid="cuff-wait">
        <BackBar onBack={onCancel} label="Home" />
        <p className="mt-3 text-[0.95rem] font-semibold text-muted">Blood pressure</p>
        <h1 className="font-title mt-2 text-[1.75rem] font-medium leading-[1.2]">First reading saved. Now rest for a few minutes.</h1>
        {last ? (
          <p className="tnum mt-3 text-[1.08rem] text-ink-2" data-testid="cuff-last">
            First reading: <strong>{last.systolic}/{last.diastolic}</strong>
          </p>
        ) : null}
        <p className="mt-3 text-[1.08rem] leading-snug text-ink-2">
          Stay seated and keep your arm relaxed. A second reading tells your care team more than one on its own.
        </p>
        <Countdown minutes={waitMinutes} onReady={() => setStage("entry")} />
        <div className="mt-2">
          <DemoAction onClick={() => setStage("entry")} testId="cuff-skip-wait">
            Demo: skip the wait
          </DemoAction>
        </div>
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
      <p className="mt-1.5 text-[1.02rem] text-ink-2">Enter the numbers shown on your cuff.</p>

      {error ? (
        <Card className="mt-3 !border-2 !border-ink-2 !p-4" testId="cuff-error">
          <p role="alert" className="text-[1.02rem] font-semibold leading-snug text-ink">
            {error}
          </p>
        </Card>
      ) : null}

      <div className="mt-4 space-y-4">
        <NumberField label="Top number" hint="(SYS)" value={sys} onChange={edit(setSys)} start={120} range={SYS_RANGE} testId="cuff-sys" />
        <NumberField label="Bottom number" hint="(DIA)" value={dia} onChange={edit(setDia)} start={80} range={DIA_RANGE} testId="cuff-dia" />
        <NumberField label="Pulse" hint="(optional)" value={pulse} onChange={edit(setPulse)} start={75} range={PULSE_RANGE} testId="cuff-pulse" small />
      </div>

      <div className="mt-auto pt-6">
        <BigButton onClick={save} testId="cuff-save">
          Save reading
        </BigButton>
        {script ? (
          <div className="mt-2">
            <DemoAction onClick={fillScript} testId="cuff-fill-script">
              Demo: fill scripted reading
            </DemoAction>
          </div>
        ) : null}
      </div>
    </div>
  );
}
