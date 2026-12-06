"use client";

// What the rules decided, on her phone: one clear instruction, what to say when she calls, and why.

import { useState } from "react";
import { Orb } from "@/components/her/Orb";
import { BigButton, PhoneIcon } from "./screens";

export interface OutcomeView {
  status: string;
  urgency: string | null;
  route: string | null;
  criterion: string | null;
  emergency_first?: boolean;
}

export function Outcome({ o, chips, onDone, onCall }: { o: OutcomeView; chips: string[]; onDone: () => void; onCall: (who: "care" | "911") => void }) {
  const [why, setWhy] = useState(false);
  const mode = o.status === "routed" ? (o.emergency_first ? "emergency" : o.urgency === "now" ? "now" : "today") : "clear";
  const urgent = mode === "now" || mode === "emergency";
  const title = mode === "emergency" ? "Call 911 now" : mode === "now" ? "Call your care team now" : mode === "today" ? "Call your care team today" : chips.some((c) => /\d+\/\d+/.test(c)) ? "Your readings look good" : "Thanks. All clear.";
  const say = mode === "clear" ? null : `Say: "I'm ${chips.length ? chips.join(", ").toLowerCase() : "unwell"}, after a recent birth."`;
  const bg = urgent ? "bg-[#fff1f1]" : mode === "today" ? "bg-[#fdf6e7]" : "bg-[#fbfaf7]";
  return (
    <div className={`flex min-h-[100dvh] flex-col px-6 pb-[calc(env(safe-area-inset-bottom)+24px)] pt-[calc(env(safe-area-inset-top)+40px)] ${bg}`} data-testid="result" data-outcome={mode}>
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        {urgent ? (
          <span className="relative grid h-[120px] w-[120px] place-items-center rounded-full bg-[#e5484d] text-white" style={{ color: "#e5484d" }}>
            <span className="hb-pulse absolute inset-0 rounded-full" />
            <span className="relative text-white">
              <PhoneIcon size={44} />
            </span>
          </span>
        ) : (
          <Orb tone={mode === "today" ? "today" : "baseline"} size={130} />
        )}
        <h2 className="font-title mt-8 text-[38px] leading-[1.05] text-ink" data-testid="result-title">
          {title}
        </h2>
        {chips.length ? (
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {chips.map((r) => (
              <span key={r} className="tnum rounded-full bg-white px-4 py-1.5 text-[18px] font-semibold text-ink ring-1 ring-black/5">
                {r}
              </span>
            ))}
          </div>
        ) : null}
        {say ? (
          <p className="mt-5 max-w-[320px] text-[16px] font-medium text-ink-2" data-testid="what-to-say">
            {say}
          </p>
        ) : (
          <p className="mt-4 text-[16px] text-muted">Your care team can see this.</p>
        )}
        <button type="button" onClick={() => setWhy(true)} className="mt-3 cursor-pointer text-[15px] font-semibold text-[#5b54d6]" data-testid="why">
          Why?
        </button>
      </div>
      <div className="space-y-2">
        {mode === "today" || mode === "now" ? (
          <BigButton tone={urgent ? "rose" : "ink"} onClick={() => onCall("care")} testid="call-care-result">
            <PhoneIcon /> Call care team
          </BigButton>
        ) : null}
        {mode === "emergency" ? (
          <BigButton tone="rose" onClick={() => onCall("911")} testid="call-911">
            <PhoneIcon /> Call 911
          </BigButton>
        ) : null}
        <BigButton tone={mode === "clear" ? "ink" : "soft"} onClick={onDone} testid="result-done">
          {mode === "clear" ? "Done" : "Back"}
        </BigButton>
      </div>
      {why ? (
        <div className="fixed inset-0 z-50 mx-auto flex max-w-[520px] flex-col justify-end bg-black/25" onClick={() => setWhy(false)}>
          <div className="hb-up rounded-t-[30px] bg-white px-6 pb-10 pt-3" onClick={(e) => e.stopPropagation()} data-testid="why-sheet">
            <div className="mx-auto mb-5 h-1.5 w-10 rounded-full bg-black/10" />
            <h3 className="font-title text-[28px] leading-tight">Why this?</h3>
            <p className="mt-3 text-[16px] leading-relaxed text-ink-2">{o.route ? o.route[0].toUpperCase() + o.route.slice(1) + "." : "Your answers were in range."}</p>
            {o.criterion ? <p className="mt-3 text-[13px] leading-relaxed text-muted">{o.criterion}</p> : null}
            <p className="mt-4 text-[13px] text-muted">Her Baseline flags changes. It does not diagnose.</p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
