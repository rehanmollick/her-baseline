"use client";

// The care team's view of one mother: one chart, four tiles, the loop as steps, and the actions.

import Link from "next/link";
import { useMemo, useState } from "react";
import { DataTag } from "@/components/ui/DataTag";
import { useClock, useLive } from "@/lib/clock";
import { DAY_MS } from "@/lib/config";
import { latestNight } from "@/lib/derive";
import { fmtShortDate, fmtTime, SIGNAL_META } from "@/lib/format";
import { useIndex, usePatient } from "@/lib/hooks";
import { RULES } from "@/lib/rules";
import { liveStateAt as stateAt } from "@/lib/liveState";
import type { Night, Patient, PatientState } from "@/lib/types";
import { Drawer } from "./Drawer";
import { HerFeed } from "./HerFeed";
import { devOf, HeroChart, movedKeys, SERIES, type SeriesKey } from "./HeroChart";
import { loopSteps, plainHeadline, statusOf, toneColor, watchKind, type Step } from "./loop";
import { nameOf, subLineOf } from "@/lib/people";
import { PpgLive } from "./PpgLive";
import { PulseShape } from "./PulseShape";
import { SyncButton } from "./Sync";

export function PatientPage({ id }: { id: string }) {
  const { data: patient, error } = usePatient(id);
  const { data: index } = useIndex();
  const clock = useClock();
  const live = useLive(id);
  const state = useMemo(() => (patient && clock.ready ? stateAt(patient, clock.t, live.responses) : null), [patient, clock.ready, clock.t, live.responses]);
  const [drawer, setDrawer] = useState<null | "why" | "notes">(null);

  if (error) return <main className="mx-auto max-w-[1200px] px-8 py-16 text-muted">{error}</main>;
  if (!patient || !state || !clock.range) return <main className="mx-auto max-w-[1200px] px-8 py-16 text-muted">Loading…</main>;

  const t = clock.t;
  const night = latestNight(patient, t);
  const st = statusOf(state, watchKind(patient, state));
  const col = toneColor(st.tone);
  const steps = loopSteps(patient, state, t, live.responses);
  // two weeks of history and a little room ahead, so the newest night sits near the right edge
  const end = t + 1.5 * DAY_MS;
  const start = end - 15 * DAY_MS;
  const routed = state.status === "routed";
  const acked = state.acknowledged_t !== null;

  return (
    <main className="mx-auto max-w-[1200px] px-4 pb-16 pt-6 sm:px-8" data-testid="patient-detail" data-level={state.level} data-status={state.status} data-urgency={state.urgency ?? ""} data-acked={acked ? "1" : "0"}>
      <Link href="/ward" className="text-[0.86rem] font-medium text-muted no-underline hover:text-ink">
        ‹ Care team
      </Link>

      {/* header: who, where she is, what to do */}
      <div className="mt-3 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="min-w-0">
          <div className="flex items-center gap-3">
            <h1 className="page-title" data-testid="patient-name">{nameOf(patient)}</h1>
            <DataTag tag={patient.tag} size="sm" />
          </div>
          <div className="mt-1.5 text-[0.95rem] text-muted">
            {subLineOf(patient, t) ?? (patient.id === "R-01" ? "Team wearer" : "Hackathon volunteer's band")}
            {night ? <span> · last night {fmtShortDate(night.t)}</span> : null}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            data-level-paint
            data-testid="status-pill"
            className="inline-flex h-11 items-center gap-2.5 rounded-full px-5 text-[1rem] font-semibold"
            style={{ background: st.loud ? col.solid : col.soft, color: st.loud ? "#fff" : col.fg }}
          >
            <span className="relative flex h-2.5 w-2.5" style={{ color: st.loud ? "#fff" : col.solid }}>
              <span className="absolute inset-0 rounded-full bg-current" />
              {st.loud ? <span className="hb-pulse absolute inset-0 rounded-full" /> : null}
            </span>
            {st.word}
          </span>
          {routed && !acked ? (
            <button type="button" className="btn btn-primary h-11" data-testid="ack" onClick={() => live.addCareAck()}>
              Acknowledge
            </button>
          ) : null}
          {routed || state.status === "checkin" ? (
            <button type="button" className="btn h-11" data-testid="call-her" onClick={() => live.addCareOutreach("Called her")}>
              Call her
            </button>
          ) : null}
          {routed && acked ? (
            <button type="button" className="btn btn-primary h-11" data-testid="resolve" onClick={() => live.addResolved()}>
              Resolve
            </button>
          ) : null}
          <button type="button" className="btn btn-ghost h-11" onClick={() => setDrawer("why")} data-testid="why-open">
            Why?
          </button>
        </div>
      </div>

      {/* why, in one sentence */}
      <p key={plainHeadline(patient, state, t)} className="hb-rise mt-6 max-w-[880px] text-[1.45rem] font-medium leading-snug text-ink" data-testid="plain-headline">
        {plainHeadline(patient, state, t)}
      </p>

      <div className="mt-5 empty:hidden">
        <HerFeed live={live.responses} t={t} />
      </div>

      {/* the loop */}
      <Stepper steps={steps} />

      {/* hero */}
      <section className="card-night mt-6 px-5 pb-4 pt-5 sm:px-7">
        <div className="mb-2 flex items-baseline justify-between">
          <div className="text-[0.95rem] font-medium text-white/85">Her signals vs her usual</div>
          <div className="text-[0.78rem] text-white/40">{patient.source === "simulated" ? "Simulated" : "Real band"} · nightly</div>
        </div>
        <HeroChart patient={patient} t={t} start={start} end={end} height={300} />
      </section>

      {patient.nights.some((n) => n.pulse_drift !== null && n.pulse_drift !== undefined) ? (
        <div className="mt-6 grid gap-4 lg:grid-cols-2" data-testid="sensor-science">
          <PulseShape patient={patient} t={t} />
          <PpgLive note={patient.id === "R-01" ? undefined : "Recorded on our team wearer's band, replayed"} />
        </div>
      ) : null}

      {/* tiles */}
      {night ? <Tiles patient={patient} night={night} t={t} threshold={index?.pulse_threshold} /> : null}

      {patient.source === "real" ? <SyncButton id={patient.id} className="mt-6" /> : null}


      <div className="mt-8 flex flex-wrap gap-2">
        <button type="button" className="btn btn-sm" onClick={() => setDrawer("notes")} data-testid="notes-open">
          Chart notes
        </button>
        <Link href={`/mother?patient=${patient.id}`} className="btn btn-sm no-underline" data-testid="open-phone">
          Her phone
        </Link>
      </div>

      <Drawer open={drawer === "why"} onClose={() => setDrawer(null)} title="Why?" testid="why-drawer">
        <Why patient={patient} state={state} night={night} threshold={index?.pulse_threshold} />
      </Drawer>
      <Drawer open={drawer === "notes"} onClose={() => setDrawer(null)} title="Chart notes" testid="notes-drawer">
        <Notes patient={patient} />
      </Drawer>
    </main>
  );
}

// ---------------------------------------------------------------- the loop as steps

function Stepper({ steps }: { steps: Step[] }) {
  if (!steps.length) return <div data-testid="stepper" />;
  return (
    <ol className="no-scrollbar mt-7 flex items-start overflow-x-auto pb-1" data-testid="stepper">
      {steps.map((s, i) => {
        const c = toneColor(s.tone);
        const nextDone = steps[i + 1]?.done;
        return (
          <li key={s.key} className="relative flex min-w-[112px] flex-1 flex-col" data-step={s.key} data-done={s.done ? "1" : "0"}>
            <div className="flex items-center">
              <span
                className="relative z-10 grid h-7 w-7 shrink-0 place-items-center rounded-full transition-all duration-700"
                style={{ background: s.done ? c.solid : "#fff", boxShadow: s.done ? `0 0 0 5px ${c.soft}` : "inset 0 0 0 1.5px #d9d6ce" }}
              >
                {s.done ? (
                  <svg width="12" height="12" viewBox="0 0 12 12" style={{ animation: "hb-fade 400ms both" }}>
                    <path d="M2.5 6.3 5 8.6 9.5 3.6" fill="none" stroke="#fff" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                ) : null}
              </span>
              {i < steps.length - 1 ? (
                <span className="mx-2 h-[2px] flex-1 rounded-full bg-[#ebe9e3]">
                  <span className="block h-full rounded-full transition-all duration-700" style={{ width: nextDone ? "100%" : "0%", background: "#16171a" }} />
                </span>
              ) : null}
            </div>
            <div className={`mt-2.5 pr-3 text-[0.92rem] font-semibold leading-tight tnum ${s.done ? "text-ink" : "text-muted/70"}`}>{s.label}</div>
            <div className="tnum mt-0.5 text-[0.78rem] text-muted">{s.t !== null ? `${fmtShortDate(s.t)} · ${fmtTime(s.t)}` : s.sub && s.done ? s.sub : s.done ? "" : "Waiting"}</div>
          </li>
        );
      })}
    </ol>
  );
}

// ---------------------------------------------------------------- tiles

function valueOf(n: Night, key: SeriesKey): number | null {
  if (key === "pulse") return n.pulse_drift ?? null;
  const v = n[key as keyof Night];
  return typeof v === "number" ? v : null;
}

/** What a tile's number means against her own usual, in three words or fewer. */
export function plainDev(key: string, z: number, up: boolean, threshold = 2): string {
  if (key === "pulse") return z >= threshold * 1.5 ? "Well outside usual" : z >= threshold ? "Outside her usual" : "Her usual shape";
  const a = Math.abs(z);
  if (a < 1) return "Her usual";
  const dir = up ? "above" : "below";
  return a >= 2 ? `Well ${dir} usual` : `${dir[0].toUpperCase()}${dir.slice(1)} her usual`;
}

function Tiles({ patient, night, t, threshold }: { patient: Patient; night: Night; t: number; threshold?: number }) {
  const moved = movedKeys(night.result.level >= 1 ? night : null);
  const available = SERIES.filter((s) => valueOf(night, s.key) !== null && s.key !== ("spo2" as string));
  const order = [...available].sort((a, b) => Number(moved.includes(b.key)) - Number(moved.includes(a.key)));
  const four = order.slice(0, 4);
  const recent = patient.nights.filter((n) => n.t <= t).slice(-7);
  return (
    <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4" data-testid="tiles">
      {four.map((s) => {
        const v = valueOf(night, s.key)!;
        const z = devOf(night, s.key) ?? 0;
        const sig = night.result.signals.find((x) => x.key === s.key);
        const meta = s.key === "pulse" ? { label: "Pulse shape", unit: "drift", digits: 1 } : SIGNAL_META[s.key];
        const worse = s.key === "pulse" ? Boolean(night.pulse_screen_positive) : sig?.direction === "worse";
        const up = s.key === "pulse" ? z > 0 : (sig?.delta ?? 0) > 0;
        const vals = recent.map((n) => valueOf(n, s.key));
        return (
          <div key={s.key} className="card px-4 pb-3 pt-3.5" data-moved={worse ? "1" : "0"}>
            <div className="flex items-center justify-between">
              <span className="text-[0.8rem] font-medium text-muted">{s.key === "pulse" ? "Pulse shape" : meta.label.replace("Sleeping heart rate", "Sleeping HR").replace("Heart rate variability", "HRV")}</span>
              <span className="text-[0.95rem] font-semibold transition-colors duration-700" style={{ color: worse ? "#e5484d" : "#3fa37c" }} aria-label={worse ? "away from her usual" : "in her usual"}>
                {Math.abs(z) < 1 ? "→" : up ? "↑" : "↓"}
              </span>
            </div>
            <div className="mt-1.5 text-[1.3rem] font-semibold leading-tight tracking-tight" style={{ color: worse ? "#b4232b" : "#16171a" }} data-testid={`tile-words-${s.key}`}>
              {plainDev(s.key, z, up, threshold)}
            </div>
            <div className="tnum mt-0.5 text-[0.8rem] text-muted">
              {s.key === "pulse" ? "from raw PPG" : `${v.toFixed(meta.digits)} ${meta.unit.replace("breaths/min", "/min")}`}
              {sig && s.key !== "pulse" ? <span> · usually {sig.usual_low.toFixed(meta.digits)}–{sig.usual_high.toFixed(meta.digits)}</span> : null}
            </div>
            <Spark values={vals} band={sig ? [sig.usual_low, sig.usual_high] : null} color={worse ? "#e5484d" : "#16171a"} threshold={s.key === "pulse" ? 2 : null} />
          </div>
        );
      })}
    </div>
  );
}

function Spark({ values, band, color, threshold }: { values: (number | null)[]; band: [number, number] | null; color: string; threshold: number | null }) {
  const W = 220;
  const H = 34;
  const nums = values.filter((v): v is number => v !== null);
  if (nums.length < 2) return <div className="h-[34px]" />;
  const all = [...nums, ...(band ?? []), ...(threshold !== null ? [threshold] : [])];
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const span = hi - lo || 1;
  const x = (i: number) => 3 + (i / (values.length - 1)) * (W - 6);
  const y = (v: number) => 4 + (1 - (v - lo) / span) * (H - 8);
  const pts = values.map((v, i) => (v === null ? null : `${x(i).toFixed(1)},${y(v).toFixed(1)}`)).filter(Boolean);
  const last = values.length - 1;
  const lv = values[last];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 h-[34px] w-full" preserveAspectRatio="none" aria-hidden>
      {band ? <rect x={0} y={y(band[1])} width={W} height={Math.max(2, y(band[0]) - y(band[1]))} rx={3} fill="#3fa37c" fillOpacity="0.1" /> : null}
      {threshold !== null ? <line x1={0} x2={W} y1={y(threshold)} y2={y(threshold)} stroke="#e5484d" strokeOpacity="0.35" strokeDasharray="3 3" /> : null}
      <polyline points={pts.join(" ")} fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" style={{ transition: "stroke 700ms" }} />
      {lv !== null ? <circle cx={x(last)} cy={y(lv)} r="3" fill={color} /> : null}
    </svg>
  );
}

// ---------------------------------------------------------------- drawers

function Why({ patient, state, night, threshold }: { patient: Patient; state: PatientState; night: Night | null; threshold?: number }) {
  const sigs = night?.result.signals.filter((s) => s.direction === "worse") ?? [];
  const kind = state.episode?.kind ?? null;
  const spec = kind ? RULES.checkins[kind] : null;
  const yes = spec && state.answers ? spec.questions.filter((q) => state.answers![q.id]) : [];
  return (
    <div className="space-y-6 text-[0.95rem]">
      <section>
        <div className="eyebrow">Last night</div>
        <p className="mt-2 font-medium">{night?.result.headline ?? "No night yet"}</p>
        <ul className="mt-2 space-y-1.5 text-ink-2">
          {sigs.map((s) => (
            <li key={s.key} className="tnum">
              {s.text}
            </li>
          ))}
          {night?.pulse_drift !== null && night?.pulse_drift !== undefined ? (
            <li className="tnum">
              Pulse shape (from raw PPG): {plainDev("pulse", night.pulse_drift, true, threshold ?? 2).toLowerCase()}
              <span className="text-muted"> (drift {night.pulse_drift.toFixed(1)}{threshold ? `, flags at ${threshold}` : ""})</span>
            </li>
          ) : null}
        </ul>
      </section>
      {state.route ? (
        <section>
          <div className="eyebrow">Routing</div>
          <p className="mt-2 text-ink-2">{state.route.charAt(0).toUpperCase() + state.route.slice(1)}.</p>
          {state.criterion ? <p className="mt-2 text-[0.85rem] text-muted">{state.criterion}</p> : null}
        </section>
      ) : null}
      {yes.length ? (
        <section>
          <div className="eyebrow">She said yes to</div>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-ink-2">
            {yes.map((q) => (
              <li key={q.id}>{q.text}</li>
            ))}
          </ul>
        </section>
      ) : null}
      <section>
        <div className="eyebrow">The rule</div>
        <p className="mt-2 text-ink-2">Two or more signals must move together, against her own usual. One signal alone never alerts. Her answers and readings decide any call.</p>
      </section>
      <p className="text-[0.8rem] text-muted">{patient.tag_detail}. Flags and routes. Does not diagnose.</p>
    </div>
  );
}

function Notes({ patient }: { patient: Patient }) {
  const v = patient.vignette as (Record<string, unknown> & { age?: number; delivery?: string; feeding?: string; summary?: string; risk_factors?: string[] }) | null;
  if (!v) return <p className="text-ink-2">{patient.story}</p>;
  const extras = Object.entries(v).filter(([k, val]) => !["age", "delivery", "feeding", "summary", "risk_factors", "next_scheduled_contact"].includes(k) && (typeof val === "string" || typeof val === "number"));
  return (
    <dl className="space-y-4 text-[0.95rem]">
      <div>
        <dt className="eyebrow">Age</dt>
        <dd className="mt-1">{v.age}</dd>
      </div>
      <div>
        <dt className="eyebrow">Delivery</dt>
        <dd className="mt-1">
          {v.delivery}. {v.feeding}.
        </dd>
      </div>
      <div>
        <dt className="eyebrow">Summary</dt>
        <dd className="mt-1 text-ink-2">{v.summary}</dd>
      </div>
      {v.risk_factors?.length ? (
        <div>
          <dt className="eyebrow">Risk factors</dt>
          <dd className="mt-1">
            <ul className="list-disc space-y-0.5 pl-5 text-ink-2">
              {v.risk_factors.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </dd>
        </div>
      ) : null}
      {extras.map(([k, val]) => (
        <div key={k}>
          <dt className="eyebrow">{k.replace(/_/g, " ")}</dt>
          <dd className="mt-1 text-ink-2">{String(val)}</dd>
        </div>
      ))}
      <p className="pt-2 text-[0.8rem] text-muted">Written for the simulation.</p>
    </dl>
  );
}
