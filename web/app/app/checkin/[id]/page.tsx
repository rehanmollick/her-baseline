"use client";

// A check-in the engine sent her: questions one at a time (a red-flag yes ends them at once),
// a thermometer reading if she has one (infection), then the cuff if the check-in needs it.
// The server runs the rules on every answer and reading; this page only shows what they decided.

import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { useMe } from "@/components/app/MotherShell";
import { Outcome, sayWhat, type OutcomeView } from "@/components/app/Outcome";
import { BigButton, Calling, Cuff, Intro, Question, Rest, Shell } from "@/components/app/screens";
import { ScreenSkeleton, SendError } from "@/components/app/common";
import { api } from "@/lib/client/api";
import { fmtShortDate, fmtTemp } from "@/lib/format";
import { RULES } from "@/lib/rules";
import type { Answers, CheckinKind } from "@/lib/types";

const CHIP: Record<string, string> = {
  breast_pain: "Breast pain", breast_red: "Red, warm spot", fever_chills: "Fever or chills", uterine: "Belly pain", very_unwell: "Very unwell",
  breathless: "Short of breath", wound: "Wound worse", headache: "Headache", vision: "Vision changes", swelling: "Swelling", upper_pain: "Upper belly pain",
};

type Step = { k: "intro" } | { k: "q"; i: number } | { k: "temp" } | { k: "rest"; n: number } | { k: "cuff"; n: number } | { k: "out"; o: OutcomeView } | { k: "calling"; who: "care" | "911" };

export default function CheckinFlow() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { me, reload } = useMe();
  const c = me?.checkins.find((x) => String(x.id) === id) ?? null;
  const [step, setStep] = useState<Step | null>(null);
  const [answers, setAnswers] = useState<Answers>({});
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<null | (() => void)>(null);
  if (!me) return <ScreenSkeleton />;
  if (!c) return <Shell onBack={() => router.push("/app")}><p className="mt-10 text-[17px] text-muted">This check-in is no longer open.</p></Shell>;
  const kind = c.kind as CheckinKind;
  const spec = RULES.checkins[kind];
  const needsCuff = Boolean(spec.needs_cuff);
  const closed = !["open", "waiting"].includes(c.status);
  const chips = [...Object.keys(c.answers ?? answers).filter((k) => (c.answers ?? answers)[k] && CHIP[k]).map((k) => CHIP[k]), ...c.readings.map((r) => `${r.systolic}/${r.diastolic}`)];
  // what the care team has done since, so an old outcome never reads as still waiting on her
  const teamFlag = me.flags.find((f) => f.checkinId === c.id);
  // her own events say whether a clinician (not the engine) closed it
  const teamClosed = Boolean(teamFlag && me.events.some((e) => e.type === "resolved" && Number(e.data?.flag) === teamFlag.id));
  const teamWord = teamFlag?.status === "resolved" ? "Your care team has closed this" : teamFlag?.status === "called" ? "Your care team called you" : teamFlag?.status === "acknowledged" ? "Your care team has seen this" : null;
  // a check-in that lapsed before she answered (opened later from an old notification): not "all clear"
  if (c.status === "expired" && !step)
    return (
      <main className="h-[100dvh]" data-testid="checkin-expired">
        <Shell
          onBack={() => router.push("/app")}
          footer={
            <div className="space-y-2">
              <BigButton tone="soft" onClick={() => setStep({ k: "calling", who: "care" })} testid="expired-call">
                Call your care team
              </BigButton>
              <BigButton onClick={() => router.push("/app")} testid="expired-done">
                Back to today
              </BigButton>
            </div>
          }
        >
          <div className="flex flex-1 flex-col justify-center">
            <h2 className="font-title text-[32px] leading-tight text-ink">This check-in has closed</h2>
            <p className="mt-3 text-[17px] text-muted">
              {teamClosed
                ? "Your care team closed this check-in, so there is nothing to fill in. If you feel unwell, message or call them."
                : "Your band's readings went back to your usual before you answered, so there is nothing to fill in. If you feel unwell, call your care team."}
            </p>
          </div>
        </Shell>
      </main>
    );
  // a finished check-in (in range, or a call the team has since closed) is a record, not a call to action
  if (!step && closed && (c.status === "reassured" || (c.status === "routed" && teamFlag?.status === "resolved")))
    return (
      <main className="h-[100dvh]" data-testid="checkin-history">
        <Shell
          onBack={() => router.push("/app/checkins")}
          footer={
            <BigButton onClick={() => router.push("/app/checkins")} testid="history-done">
              Back
            </BigButton>
          }
        >
          <div className="mt-4">
            <div className="text-[13px] font-semibold uppercase tracking-[0.1em] text-muted">{fmtShortDate(c.sentAt)}</div>
            <h2 className="font-title mt-1 text-[32px] leading-tight text-ink">{spec.title}</h2>
            <p className="mt-2 text-[16px] font-medium text-[#6e1f4d]">{teamWord ?? (c.status === "reassured" ? "All clear. Your care team can see your answers." : "")}</p>
            {chips.length ? (
              <div className="mt-5 flex flex-wrap gap-2">
                {chips.map((x) => (
                  <span key={x} className="tnum rounded-full bg-white px-4 py-1.5 text-[16px] font-semibold text-ink ring-1 ring-[#5d2d4c]/5">
                    {x}
                  </span>
                ))}
              </div>
            ) : (
              <p className="mt-5 text-[16px] text-muted">You answered no to every question.</p>
            )}
            {c.temperatureC ? <p className="mt-3 text-[15px] text-ink-2">Temperature: {fmtTemp(c.temperatureC, me.units)}</p> : null}
          </div>
        </Shell>
      </main>
    );
  const cur: Step = step ?? (closed ? { k: "out", o: { ...(c.outcome ?? { status: c.status, urgency: null, route: null, criterion: null }), status: c.status } } : c.status === "waiting" ? { k: "rest", n: c.readings.length + 1 } : { k: "intro" });

  const submit = async (full: Answers, extra: { temperature_c?: number | null; quick?: string } = {}) => {
    setBusy(true);
    let o: OutcomeView;
    try {
      o = await api<OutcomeView>(`/api/me/checkins/${c.id}`, { body: { answers: full, ...extra } });
    } catch {
      setBusy(false);
      setFailed(() => () => void submit(full, extra));
      return;
    }
    setBusy(false);
    reload();
    // a blood pressure check-in takes the cuff even when her answers already route the same day:
    // the reading can make it more urgent (symptoms and readings together)
    const urgent = o.status === "routed" && (o.urgency === "now" || o.emergency_first);
    if (needsCuff && (o.status === "waiting" || (o.status === "routed" && !urgent))) setStep({ k: "rest", n: 1 });
    else setStep({ k: "out", o });
  };
  const answer = (i: number, yes: boolean) => {
    if (busy) return; // her answers are already on their way
    const q = spec.questions[i];
    const next = { ...answers, [q.id]: yes };
    setAnswers(next);
    const urgent = yes && spec.routing.some((r) => r.urgency === "now" && r.when_any_group.includes(q.group));
    if (i + 1 < spec.questions.length && !urgent) return setStep({ k: "q", i: i + 1 });
    const full: Answers = {};
    for (const qq of spec.questions) full[qq.id] = Boolean(next[qq.id]);
    if (kind === "infection" && !urgent) {
      setAnswers(full);
      return setStep({ k: "temp" });
    }
    void submit(full);
  };
  const reading = async (sys: number, dia: number, pulse: number | null, n: number) => {
    setBusy(true);
    let o: OutcomeView;
    try {
      o = await api<OutcomeView>("/api/me/readings", { body: { systolic: sys, diastolic: dia, heart_rate: pulse, checkin: c.id } });
    } catch {
      setBusy(false);
      setFailed(() => () => void reading(sys, dia, pulse, n));
      return;
    }
    setBusy(false);
    reload();
    if (o.status === "waiting") setStep({ k: "rest", n: n + 1 });
    else setStep({ k: "out", o });
  };

  return (
    <main data-testid="checkin-flow" data-kind={kind} className="min-h-[100dvh]">
      {failed ? (
        <SendError
          onRetry={() => {
            const f = failed;
            setFailed(null);
            f();
          }}
          onClose={() => setFailed(null)}
        />
      ) : null}
      <div key={JSON.stringify(cur).slice(0, 40)} className="hb-screen min-h-[100dvh]">
        {cur.k === "intro" ? (
          <div className="h-[100dvh]">
            <Intro busy={busy} reason={c.reason} title={spec.title} needsCuff={needsCuff} onStart={() => setStep({ k: "q", i: 0 })} onBack={() => router.push("/app")} onRough={needsCuff ? null : () => void submit({}, { quick: "rough_night" })} />
          </div>
        ) : cur.k === "q" ? (
          <div className="h-[100dvh]">
            <Question busy={busy} i={cur.i} total={spec.questions.length} text={spec.questions[cur.i].text} onAnswer={(y) => answer(cur.i, y)} onBack={() => setStep(cur.i === 0 ? { k: "intro" } : { k: "q", i: cur.i - 1 })} />
          </div>
        ) : cur.k === "temp" ? (
          <Thermometer initialUnit={me?.units ?? "F"} busy={busy} onSave={(tc) => void submit(answers, { temperature_c: tc })} onBack={() => setStep({ k: "q", i: spec.questions.length - 1 })} />
        ) : cur.k === "rest" ? (
          <div className="h-[100dvh]">
            <Rest n={cur.n} prev={c.readings} onReady={() => setStep({ k: "cuff", n: cur.n })} onBack={() => router.push("/app")} />
          </div>
        ) : cur.k === "cuff" ? (
          <div className="h-[100dvh]">
            <Cuff key={cur.n} n={cur.n} onSave={(s, d, p) => reading(s, d, p, cur.n)} onBack={() => setStep({ k: "rest", n: cur.n })} />
          </div>
        ) : cur.k === "calling" ? (
          <div className="h-[100dvh]">
            <Calling who={cur.who} urgent={c.outcome?.urgency === "now" || c.outcome?.urgency === "emergency"} number={me?.careLine} onEnd={() => router.push("/app")} />
          </div>
        ) : (
          <Outcome
            more={needsCuff && c.status === "routed" && c.readings.length === 0 ? { label: "Add your cuff reading", onClick: () => setStep({ k: "rest", n: c.readings.length + 1 }) } : undefined}
            team={teamWord}
            reason={c.reason} o={cur.o} chips={chips} say={sayWhat(c.answers ?? answers, c.readings, c.temperatureC, me?.units ?? "F")} onDone={() => router.push("/app")} onCall={(who) => setStep({ k: "calling", who })} />
        )}
      </div>
    </main>
  );
}

function Thermometer({ onSave, onBack, busy, initialUnit }: { onSave: (c: number | null) => void; onBack: () => void; busy: boolean; initialUnit: "C" | "F" }) {
  const [v, setV] = useState("");
  const [unit, setUnit] = useState<"C" | "F">(initialUnit);
  const n = Number(v);
  const c = unit === "F" ? (n - 32) * (5 / 9) : n;
  const valid = v !== "" && c > 34 && c < 43;
  return (
    <div className="h-[100dvh]">
      <Shell
        onBack={onBack}
        footer={
          <div className="space-y-2">
            <BigButton onClick={() => valid && onSave(Math.round(c * 10) / 10)} disabled={!valid || busy} testid="temp-save">
              Save temperature
            </BigButton>
            <BigButton tone="soft" onClick={() => onSave(null)} disabled={busy} testid="temp-skip">
              No thermometer
            </BigButton>
          </div>
        }
      >
        <div className="mt-4">
          <div className="text-[13px] font-semibold uppercase tracking-[0.1em] text-muted">Optional</div>
          <h2 className="font-title mt-1 text-[32px] leading-tight text-ink">Do you have a temperature reading?</h2>
        </div>
        <div className="mt-8 flex items-end justify-center gap-3">
          <input value={v} onChange={(e) => setV(e.target.value.replace(/[^\d.]/g, "").slice(0, 5))} inputMode="decimal" placeholder={unit === "F" ? "98.6" : "37.0"} className="tnum w-[180px] border-b-2 border-ink bg-transparent text-center text-[56px] font-semibold text-ink outline-none placeholder:text-[#5d2d4c]/15" data-testid="temp-input" />
          <div className="mb-3 flex rounded-full bg-[#5d2d4c]/[0.05] p-1">
            {(["F", "C"] as const).map((u) => (
              <button key={u} type="button" onClick={() => setUnit(u)} className={`cursor-pointer rounded-full px-3 py-1 text-[15px] font-semibold ${unit === u ? "bg-white shadow-sm" : "text-muted"}`}>
                °{u}
              </button>
            ))}
          </div>
        </div>
      </Shell>
    </div>
  );
}
