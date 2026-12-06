"use client";

// The screens of her check-ins and readings: one thing per screen, big type, big targets.

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Orb } from "@/components/her/Orb";

export function Shell({ children, onBack, footer, step }: { children: ReactNode; onBack?: () => void; footer?: ReactNode; step?: { i: number; total: number } }) {
  return (
    <div className="flex h-full flex-col px-6 pb-[calc(env(safe-area-inset-bottom)+24px)] pt-[calc(env(safe-area-inset-top)+10px)]">
      <div className="flex h-10 items-center justify-between">
        {onBack ? (
          <button type="button" onClick={onBack} aria-label="Back" className="-ml-2 grid h-10 w-10 cursor-pointer place-items-center rounded-full text-ink-2 hover:bg-[#5d2d4c]/5">
            <svg width="20" height="20" viewBox="0 0 20 20">
              <path d="M12.5 4 6.5 10l6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        ) : (
          <span />
        )}
        {step ? (
          <span className="flex gap-1.5" role="progressbar" aria-valuemin={1} aria-valuemax={step.total} aria-valuenow={step.i + 1} aria-label={`Question ${step.i + 1} of ${step.total}`}>
            {Array.from({ length: step.total }, (_, k) => (
              <span key={k} className="h-1.5 rounded-full transition-all duration-500" style={{ width: k === step.i ? 22 : 6, background: k <= step.i ? "var(--ink)" : "var(--hairline-strong)" }} />
            ))}
          </span>
        ) : null}
        <span className="w-10" />
      </div>
      {/* scrolls rather than slide under the footer on a short screen */}
      <div className="-mx-1 flex min-h-0 flex-1 flex-col overflow-y-auto px-1">{children}</div>
      {footer ? <div className="pt-4">{footer}</div> : null}
    </div>
  );
}

export function BigButton({ children, onClick, tone = "ink", testid, disabled }: { children: ReactNode; onClick: () => void; tone?: "ink" | "rose" | "honey" | "soft" | "white"; testid?: string; disabled?: boolean }) {
  const bg = {
    ink: "bg-ink text-white",
    rose: "bg-[#a53b43] text-white shadow-[0_14px_30px_-12px_rgba(207,50,56,0.7)]",
    honey: "bg-[#2d1d2c] text-white",
    soft: "bg-[#5d2d4c]/[0.05] text-ink",
    white: "bg-white text-ink",
  }[tone];
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      data-testid={testid}
      className={`flex h-[60px] w-full cursor-pointer items-center justify-center gap-2 rounded-[20px] text-[17px] font-semibold transition-transform active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-35 ${bg}`}
    >
      {children}
    </button>
  );
}


export function Chevron() {
  return (
    <svg width="18" height="18" viewBox="0 0 20 20" className="shrink-0 text-muted">
      <path d="M7.5 4l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function PhoneIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1L6.6 10.8z" />
    </svg>
  );
}


export function Intro({ title, needsCuff, onStart, onBack, onRough, reason = null, busy = false }: { title: string; needsCuff: boolean; onStart: () => void; onBack: () => void; onRough: (() => void) | null; reason?: string | null; busy?: boolean }) {
  return (
    <Shell
      onBack={onBack}
      footer={
        <div className="space-y-2">
          <BigButton onClick={onStart} testid="intro-start">
            Start
          </BigButton>
          {onRough ? (
            <BigButton tone="soft" onClick={() => !busy && onRough()} disabled={busy} testid="rough-night">
              Rough night, I&apos;m fine
            </BigButton>
          ) : null}
        </div>
      }
    >
      <div className="flex flex-1 flex-col justify-center">
        <Orb tone="checkin" size={120} />
        <h2 className="font-title mt-8 text-[36px] leading-[1.08] text-ink">{needsCuff ? "Let's check your blood pressure" : "How are you feeling?"}</h2>
        <p className="mt-3 text-[17px] text-muted">{needsCuff ? "A few questions, then your cuff." : title.replace(/\.$/, "") + "."}</p>
        {reason ? (
          <p className="mt-6 rounded-2xl bg-white px-4 py-3 text-[15px] leading-snug text-ink-2 ring-1 ring-[#5d2d4c]/[0.06]" data-testid="checkin-reason">
            <span className="font-semibold text-ink">Why your band asked: </span>
            {sentence(reason)}
          </p>
        ) : null}
      </div>
    </Shell>
  );
}

export function Question({ i, total, text, onAnswer, onBack, busy = false }: { i: number; total: number; text: string; onAnswer: (yes: boolean) => void; onBack: () => void; busy?: boolean }) {
  return (
    <Shell onBack={onBack} step={{ i, total }}>
      <div className="flex flex-1 flex-col">
        <h2 className="font-title mt-10 text-[33px] leading-[1.12] text-ink" data-testid="question-text">
          {text}
        </h2>
        <div className="mt-auto grid grid-cols-2 gap-3">
          <button type="button" disabled={busy} onClick={() => onAnswer(false)} data-testid="answer-no" className="h-[132px] cursor-pointer disabled:cursor-wait disabled:opacity-50 rounded-[26px] bg-white text-[22px] font-semibold text-ink ring-1 ring-[#5d2d4c]/10 transition-transform active:scale-[0.97]">
            No
          </button>
          <button type="button" disabled={busy} onClick={() => onAnswer(true)} data-testid="answer-yes" className="h-[132px] cursor-pointer disabled:cursor-wait disabled:opacity-50 rounded-[26px] bg-ink text-[22px] font-semibold text-white transition-transform active:scale-[0.97]">
            Yes
          </button>
        </div>
      </div>
    </Shell>
  );
}


export function Rest({ n, onReady, onBack, prev }: { n: number; onReady: () => void; onBack: () => void; prev: { systolic: number; diastolic: number }[] }) {
  const total = n === 1 ? 300 : n === 2 ? 300 : 900;
  const [left, setLeft] = useState(total);
  useEffect(() => {
    const id = setInterval(() => setLeft((l) => Math.max(0, l - 1)), 1000);
    return () => clearInterval(id);
  }, []);
  const frac = left / total;
  const R = 92;
  const C = 2 * Math.PI * R;
  return (
    <Shell
      onBack={onBack}
      footer={
        <BigButton onClick={onReady} testid="cuff-start">
          {left > 0 ? "I've rested" : "Take a reading"}
        </BigButton>
      }
    >
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <div className="relative grid h-[220px] w-[220px] place-items-center">
          <svg width="220" height="220" className="absolute inset-0 -rotate-90">
            <circle cx="110" cy="110" r={R} fill="none" stroke="rgba(45,29,44,0.07)" strokeWidth="10" />
            <circle cx="110" cy="110" r={R} fill="none" stroke="#8c2c64" strokeWidth="10" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - frac)} style={{ transition: "stroke-dashoffset 1s linear" }} />
          </svg>
          <div className="tnum text-[46px] font-semibold tracking-tight text-ink">
            {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
          </div>
        </div>
        <h2 className="font-title mt-8 text-[34px] leading-tight text-ink">{n === 1 ? "Sit and rest" : n === 2 ? "One more reading" : "Rest, then repeat"}</h2>
        <p className="mt-2 text-[17px] text-muted">{n === 1 ? "Feet flat, arm at heart level." : n === 2 ? "Your first reading is saved." : "Your readings are saved."}</p>
        {prev.length ? (
          <div className="mt-5 flex gap-2">
            {prev.map((c, k) => (
              <span key={k} className="tnum rounded-full bg-[#5d2d4c]/[0.05] px-3 py-1 text-[15px] font-semibold text-ink-2">
                {c.systolic}/{c.diastolic}
              </span>
            ))}
          </div>
        ) : null}
      </div>
    </Shell>
  );
}

export function Cuff({ n, onSave, onBack, title }: { n: number; onSave: (sys: number, dia: number, pulse: number | null) => unknown; onBack: () => void; title?: string }) {
  const [saving, setSaving] = useState(false);
  const [sys, setSys] = useState("");
  const [dia, setDia] = useState("");
  const [pulse, setPulse] = useState("");
  const [field, setField] = useState<"sys" | "dia" | "pulse">("sys");
  const sysRef = useRef<HTMLInputElement>(null);
  const diaRef = useRef<HTMLInputElement>(null);
  const s = Number(sys);
  const d = Number(dia);
  const pr = Number(pulse);
  const pulseOk = pulse === "" || (pr >= 30 && pr <= 220);
  const valid = s >= 60 && s <= 260 && d >= 30 && d <= 170 && s > d && pulseOk;
  const press = (k: string) => {
    const cur = field === "sys" ? sys : field === "dia" ? dia : pulse;
    const set = field === "sys" ? setSys : field === "dia" ? setDia : setPulse;
    if (k === "del") return set(cur.slice(0, -1));
    if (cur.length >= 3) return;
    const v = cur + k;
    set(v);
    if (field === "sys" && v.length === 3) {
      setField("dia");
      diaRef.current?.focus();
    }
  };
  const numField = (which: "sys" | "dia", value: string, setV: (v: string) => void, ref: React.RefObject<HTMLInputElement | null>, label: string) => (
    <label className={`flex flex-1 flex-col items-center rounded-[24px] px-2 py-4 transition-colors [@media(max-height:700px)]:py-2 [@media(max-height:600px)]:py-1 ${field === which ? "bg-white ring-2 ring-ink" : "bg-[#5d2d4c]/[0.04]"}`}>
      <span className="text-[12px] font-semibold uppercase tracking-[0.1em] text-muted">{label}</span>
      <input
        ref={ref}
        value={value}
        inputMode="numeric"
        autoComplete="off"
        placeholder="–––"
        data-testid={which === "sys" ? "cuff-sys" : "cuff-dia"}
        onFocus={() => setField(which)}
        onChange={(e) => setV(e.target.value.replace(/\D/g, "").slice(0, 3))}
        className="tnum w-full bg-transparent text-center text-[56px] font-semibold leading-none tracking-tight [@media(max-height:700px)]:text-[44px] [@media(max-height:600px)]:text-[38px] text-ink outline-none placeholder:text-[#5d2d4c]/15"
      />
      <span className="text-[13px] text-muted">mmHg</span>
    </label>
  );
  return (
    <Shell
      onBack={onBack}
      footer={
        <BigButton
          onClick={() => {
            if (!valid || saving) return; // one tap, one reading
            setSaving(true);
            void Promise.resolve(onSave(s, d, pulse ? pr : null)).finally(() => setSaving(false));
          }}
          disabled={!valid || saving}
          testid="cuff-save"
        >
          Save reading
        </BigButton>
      }
    >
      <div className="mt-4 [@media(max-height:600px)]:mt-0">
        <div className="text-[13px] font-semibold uppercase tracking-[0.1em] text-muted">{title ?? `Reading ${n}`}</div>
        <h2 className="font-title mt-1 text-[32px] leading-tight text-ink [@media(max-height:600px)]:text-[26px]">What does your cuff say?</h2>
      </div>
      <div className="mt-6 flex items-stretch gap-2 [@media(max-height:700px)]:mt-3">
        {numField("sys", sys, setSys, sysRef, "Top")}
        <span className="font-title self-center text-[44px] text-[#5d2d4c]/20">/</span>
        {numField("dia", dia, setDia, diaRef, "Bottom")}
      </div>
      <label className={`mt-2 flex items-center justify-between rounded-[18px] px-4 py-2.5 transition-colors ${field === "pulse" ? "bg-white ring-2 ring-ink" : "bg-[#5d2d4c]/[0.04]"}`}>
        <span className="text-[13px] font-semibold uppercase tracking-[0.1em] text-muted">Pulse, if shown</span>
        <input
          value={pulse}
          inputMode="numeric"
          autoComplete="off"
          placeholder="bpm"
          data-testid="cuff-pulse"
          onFocus={() => setField("pulse")}
          onChange={(e) => setPulse(e.target.value.replace(/\D/g, "").slice(0, 3))}
          className="tnum w-24 bg-transparent text-right text-[24px] font-semibold text-ink outline-none placeholder:text-[#5d2d4c]/20"
        />
      </label>
      <div className="mt-auto grid grid-cols-3 gap-1.5 pt-5 [@media(max-height:700px)]:gap-1 [@media(max-height:700px)]:pt-3" aria-hidden>
        {["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "del"].map((k) =>
          k === "" ? (
            <span key="blank" />
          ) : (
            <button key={k} type="button" tabIndex={-1} onClick={() => press(k)} className="h-[52px] cursor-pointer rounded-[16px] text-[24px] font-medium text-ink [@media(max-height:700px)]:h-[42px] [@media(max-height:700px)]:text-[22px] [@media(max-height:600px)]:h-[34px] transition-colors hover:bg-[#5d2d4c]/[0.04] active:bg-[#5d2d4c]/[0.08]">
              {k === "del" ? "⌫" : k}
            </button>
          ),
        )}
      </div>
    </Shell>
  );
}


/** Her care line. Dials it for real (tel:); a clinic without a number configured says so instead of pretending. */
export function Calling({ who, onEnd, number, urgent = false }: { who: "care" | "911"; onEnd: () => void; number?: string | null; urgent?: boolean }) {
  const dial = who === "911" ? "911" : (number ?? null);
  const tel = dial ? `tel:${dial.replace(/[^\d+]/g, "")}` : null;
  useEffect(() => {
    if (tel) window.location.href = tel;
  }, [tel]);
  return (
    // above everything, the tab bar included: nothing may cover the way back
    <div className="fixed inset-0 z-[70] mx-auto flex max-w-[520px] flex-col items-center bg-[#2d1d2c] px-6 pb-[calc(env(safe-area-inset-bottom)+40px)] pt-[110px] text-center text-white" data-testid="calling" data-dial={dial ?? ""}>
      <div className="grid h-24 w-24 place-items-center rounded-full bg-white/10">
        <PhoneIcon />
      </div>
      {tel ? (
        <>
          <div className="font-title mt-6 text-[34px]">{who === "911" ? "911" : "Your care line"}</div>
          <a href={tel} className="tnum mt-2 text-[17px] text-white/80 underline-offset-4 hover:underline" data-testid="calling-number">
            Calling {dial}
          </a>
          <p className="mt-2 max-w-[300px] text-[14px] text-white/60">If it didn&apos;t start, tap the number.</p>
        </>
      ) : (
        <>
          <div className="font-title mt-6 text-[30px] leading-tight">No care line in the app yet</div>
          <p className="mt-3 max-w-[310px] text-[16px] text-white/75" data-testid="no-care-line">
            {urgent
              ? "Your clinic hasn't added its number here. With a result like this, don't wait: call 911 or go to the nearest emergency department."
              : "Your clinic hasn't added its number here. Use the number on your discharge papers. If you feel very unwell, call 911."}
          </p>
          <a href="tel:911" className={`mt-6 flex h-14 w-full max-w-[320px] items-center justify-center rounded-[18px] text-[17px] font-semibold no-underline ${urgent ? "bg-[#a53b43] text-white" : "bg-white/10 text-white"}`} data-testid="call-911-fallback">
            Call 911
          </a>
        </>
      )}
      <button type="button" onClick={onEnd} aria-label="Back" className="mt-auto grid h-[74px] w-[74px] cursor-pointer place-items-center rounded-full bg-white/15">
        <svg width="24" height="24" viewBox="0 0 20 20" aria-hidden>
          <path d="M12.5 4 6.5 10l6 6" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </div>
  );
}

/** "Heart rate and breathing off your usual" -> "Heart rate and breathing off your usual." */
export function sentence(s: string): string {
  const t = s.trim();
  return (t[0]?.toUpperCase() ?? "") + t.slice(1) + (/[.!?]$/.test(t) ? "" : ".");
}
