"use client";

// What the rules decided, on her phone: one clear instruction, what to say when she calls, and why.

import { useDialog } from "@/components/app/common";
import { fmtTemp, type TempUnit } from "@/lib/format";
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

export function Outcome({
  o,
  chips,
  say: sayLine,
  onDone,
  onCall,
  reason = null,
  more,
  team = null,
}: {
  o: OutcomeView;
  chips: string[];
  say?: string | null;
  onDone: () => void;
  onCall: (who: "care" | "911") => void;
  reason?: string | null;
  more?: { label: string; onClick: () => void };
  team?: string | null;
}) {
  const [why, setWhy] = useState(false);
  const whyDialog = useDialog(() => setWhy(false), why);
  const mode =
    o.status === "routed"
      ? o.emergency_first
        ? "emergency"
        : o.urgency === "now"
          ? "now"
          : "today"
      : "clear";
  const urgent = mode === "now" || mode === "emergency";
  const title =
    mode === "emergency"
      ? "Call 911 now"
      : mode === "now"
        ? "Call your care team now"
        : mode === "today"
          ? "Call your care team today"
          : chips.some((c) => /\d+\/\d+/.test(c))
            ? "Your readings look good"
            : "Thanks. All clear.";
  const say =
    mode === "clear"
      ? null
      : (sayLine ??
        'Say: "I had a baby recently and my band noticed a change."');
  const bg = urgent
    ? "bg-[#f9e6e9]"
    : mode === "today"
      ? "bg-[#f9efdd]"
      : "bg-[#fdf2f8]";
  return (
    <div
      className={`flex min-h-[100dvh] flex-col px-6 pb-[calc(env(safe-area-inset-bottom)+24px)] pt-[calc(env(safe-area-inset-top)+40px)] [@media(max-height:700px)]:pt-[calc(env(safe-area-inset-top)+16px)] ${bg}`}
      data-testid="result"
      data-outcome={mode}
    >
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        {urgent ? (
          <span
            className="relative grid h-[120px] w-[120px] place-items-center rounded-full bg-[#a53b43] text-white [@media(max-height:700px)]:h-[84px] [@media(max-height:700px)]:w-[84px]"
            style={{ color: "#a53b43" }}
          >
            <span className="hb-pulse absolute inset-0 rounded-full" />
            <span className="relative text-white">
              <PhoneIcon size={44} />
            </span>
          </span>
        ) : (
          <Orb tone={mode === "today" ? "today" : "baseline"} size={130} />
        )}
        <h2
          className="font-title mt-8 text-[38px] leading-[1.05] text-ink [@media(max-height:700px)]:mt-5 [@media(max-height:700px)]:text-[30px]"
          data-testid="result-title"
        >
          {title}
        </h2>
        {team ? (
          <p
            className="mt-3 rounded-full bg-[#f6e1ee] px-4 py-1.5 text-[15px] font-semibold text-[#6e1f4d]"
            data-testid="outcome-team"
          >
            {team}
          </p>
        ) : null}
        {chips.length ? (
          <div className="mt-5 flex flex-wrap justify-center gap-2 [@media(max-height:700px)]:mt-3">
            {chips.map((r) => (
              <span
                key={r}
                className="tnum rounded-full bg-white px-4 py-1.5 text-[18px] font-semibold text-ink ring-1 ring-[#5d2d4c]/5"
              >
                {r}
              </span>
            ))}
          </div>
        ) : null}
        {say ? (
          <>
            <p
              className="mt-5 max-w-[320px] text-[16px] font-medium text-ink-2 [@media(max-height:700px)]:mt-3 [@media(max-height:700px)]:text-[15px]"
              data-testid="what-to-say"
            >
              {say}
            </p>
            <p
              className="mt-2 text-[14px] text-muted"
              data-testid="team-has-it"
            >
              Your care team can see your answers now.
            </p>
          </>
        ) : (
          <p className="mt-4 text-[16px] text-muted">
            Your care team can see this.
          </p>
        )}
        <button
          type="button"
          onClick={() => setWhy(true)}
          className="mt-3 cursor-pointer text-[15px] font-semibold text-[#8c2c64]"
          data-testid="why"
        >
          Why?
        </button>
      </div>
      <div className="mt-4 space-y-2">
        {mode === "today" || mode === "now" ? (
          <BigButton
            tone={urgent ? "rose" : "ink"}
            onClick={() => onCall("care")}
            testid="call-care-result"
          >
            <PhoneIcon /> Call your care team
          </BigButton>
        ) : null}
        {mode === "emergency" ? (
          <BigButton
            tone="rose"
            onClick={() => onCall("911")}
            testid="call-911"
          >
            <PhoneIcon /> Call 911
          </BigButton>
        ) : null}
        {more ? (
          <BigButton tone="soft" onClick={more.onClick} testid="result-more">
            {more.label}
          </BigButton>
        ) : null}
        <BigButton
          tone={mode === "clear" ? "ink" : "soft"}
          onClick={onDone}
          testid="result-done"
        >
          {mode === "clear" ? "Done" : "Back"}
        </BigButton>
      </div>
      {why ? (
        <div
          className="fixed inset-0 z-50 mx-auto flex max-w-[520px] flex-col justify-end bg-[#5d2d4c]/25"
          onClick={() => setWhy(false)}
        >
          <div
            ref={whyDialog}
            role="dialog"
            aria-modal="true"
            aria-label="Why this?"
            tabIndex={-1}
            className="hb-up rounded-t-[30px] bg-white px-6 pb-10 pt-3 outline-none"
            onClick={(e) => e.stopPropagation()}
            data-testid="why-sheet"
          >
            <div className="mx-auto mb-5 h-1.5 w-10 rounded-full bg-[#5d2d4c]/10" />
            <h3 className="font-title text-[28px] leading-tight">Why this?</h3>
            <p className="mt-3 text-[16px] leading-relaxed text-ink-2">
              {o.route
                ? o.route[0].toUpperCase() + o.route.slice(1) + "."
                : "Your answers were in range."}
            </p>
            {o.criterion ? (
              <p className="mt-3 text-[13px] leading-relaxed text-muted">
                {o.criterion}
              </p>
            ) : null}
            {reason ? (
              <p
                className="mt-3 text-[13px] leading-relaxed text-muted"
                data-testid="why-band"
              >
                What started this: your band saw{" "}
                {reason
                  .replace(/^./, (ch) => ch.toLowerCase())
                  .replace(/\.$/, "")}
                .
              </p>
            ) : null}
            <p className="mt-4 text-[13px] text-muted">
              Her Baseline flags changes. It does not diagnose.
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}

const SAY_PHRASE: Record<string, string> = {
  breast_pain: "breast pain",
  breast_red: "a red, warm spot on my breast",
  fever_chills: "fever or chills",
  uterine: "belly pain",
  very_unwell: "I feel very unwell",
  breathless: "I'm short of breath",
  wound: "my wound is worse",
  headache: "a headache",
  vision: "changes in my vision",
  swelling: "new swelling",
  upper_pain: "pain under my ribs",
};

/** What to say when she calls: who she is, what she has, the numbers. One sentence or two. */
export function sayWhat(
  answers: Record<string, boolean> | null,
  readings: { systolic: number; diastolic: number }[],
  tempC: number | null,
  unit: TempUnit = "C",
): string {
  const yes = Object.keys(answers ?? {})
    .filter((k) => answers![k] && SAY_PHRASE[k])
    .map((k) => SAY_PHRASE[k]);
  const list = (xs: string[]) =>
    xs.length > 1
      ? xs.slice(0, -1).join(", ") + " and " + xs[xs.length - 1]
      : xs[0];
  let s = "I had a baby recently";
  if (yes.length) s += ` and I have ${list(yes)}`;
  s += ".";
  const top = [...readings].sort((a, b) => b.systolic - a.systolic)[0];
  if (top) s += ` My blood pressure is ${top.systolic} over ${top.diastolic}.`;
  if (tempC) s += ` My temperature is ${fmtTemp(tempC, unit)}.`;
  return `Say: "${s.replace("have I feel", "feel").replace("have I'm", "am").replace("have my wound", "my wound")}"`;
}
