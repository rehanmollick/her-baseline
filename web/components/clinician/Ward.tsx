"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { DataTag } from "@/components/ui/DataTag";
import { LevelChip } from "@/components/ui/LevelChip";
import { pause, play, resetClock, setT, useAllLive, useClock, useLive } from "@/lib/clock";
import { DAY_MS } from "@/lib/config";
import { buildWardRows, quickAnswerText, routedSince, splitWard, type WardRow } from "@/lib/derive";
import { daysPostpartum, fmtDateTime, fmtRelative, fmtTime, levelName } from "@/lib/format";
import { useAllPatients, useIndex } from "@/lib/hooks";
import { useFlip } from "@/lib/useFlip";
import type { Patient } from "@/lib/types";

type Filter = "all" | "simulated" | "real";

const EDGE = ["border-l-[var(--l0-solid)]", "border-l-[var(--l1-solid)]", "border-l-[var(--l2-solid)]", "border-l-[var(--l3-solid)]"];

export function Ward() {
  const { data: index, error } = useIndex();
  const { data: all } = useAllPatients();
  const clock = useClock();
  const live = useAllLive();
  const [filter, setFilter] = useState<Filter>("all");

  const full = useMemo(() => {
    const m = new Map<string, Patient>();
    for (const p of all ?? []) m.set(p.id, p);
    return m;
  }, [all]);

  const rows = useMemo(
    () => (index && clock.ready ? buildWardRows(index.patients, clock.t, live, full) : []),
    [index, clock.ready, clock.t, live, full],
  );
  const shown = useMemo(() => rows.filter((r) => filter === "all" || r.patient.source === filter), [rows, filter]);

  // While the clock plays, stop at the moment someone is routed, so the "not yet acknowledged" row is
  // seen instead of flying past (the scripted care team acknowledges within the hour).
  const routedBefore = useRef<Set<string> | null>(null);
  const [pausedFor, setPausedFor] = useState<{ id: string; escalated: boolean } | null>(null);
  useEffect(() => {
    if (!rows.length) return;
    // "S-02" once she is routed, plus "S-02:now" once it is call-now: stepping up pauses the clock again
    const now = new Set<string>();
    for (const r of rows) {
      if (r.state.status !== "routed") continue;
      now.add(r.patient.id);
      if (r.state.urgency === "now" && r.state.acknowledged_t === null) now.add(`${r.patient.id}:now`);
    }
    const before = routedBefore.current;
    routedBefore.current = now;
    if (!before || !clock.playing) return;
    const fresh = rows.find((r) => now.has(r.patient.id) && !before.has(r.patient.id));
    const stepped = fresh ? null : rows.find((r) => now.has(`${r.patient.id}:now`) && !before.has(`${r.patient.id}:now`));
    const row = fresh ?? stepped;
    if (!row) return;
    pause();
    if (fresh) {
      const since = routedSince(fresh.patient, fresh.state, clock.t, live[fresh.patient.id]);
      if (since !== null) setT(since + 60_000);
    }
    const id = row.patient.id;
    setPausedFor({ id, escalated: !fresh });
    // after the reorder animation settles, put her row just under the pinned note
    window.setTimeout(() => {
      const el = document.querySelector(`[data-testid="ward-row-${id}"]`);
      const under = window.innerWidth < 640 ? 230 : 190;
      if (el) window.scrollTo({ top: Math.max(0, window.scrollY + el.getBoundingClientRect().top - under), behavior: "smooth" });
    }, 650);
  }, [rows, clock.playing, clock.t, live]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (clock.playing) setPausedFor(null);
  }, [clock.playing]);
  const pausedRow = pausedFor ? rows.find((r) => r.patient.id === pausedFor.id) : undefined;
  const pausedLive = useLive(pausedFor?.id ?? null);
  // the clock has run out: say how the week ended instead of stopping silently
  const weekOver = Boolean(clock.range && !clock.playing && clock.t >= clock.range.end - 60_000);
  const lateCheckins = rows.filter((r) => r.patient.source === "real" && (r.state.status === "checkin" || r.state.status === "routed")).length;
  const groups = useMemo(() => splitWard(shown), [shown]);
  const counts = useMemo(() => {
    const c = [0, 0, 0, 0];
    for (const r of shown) c[r.state.level]++;
    return c;
  }, [shown]);
  const unacked = shown.filter((r) => r.kind === "routed").length;
  // check-ins past their window that nobody has chased, and the ones the care team has reached out on
  const unanswered = shown.filter((r) => r.unanswered).length;
  const chased = shown.filter((r) => r.kind === "checkin" && r.outreach).length;
  // the last three days of the demo clock are hackathon week
  const lateClock = Boolean(clock.range && clock.t >= clock.range.end - 3 * DAY_MS);
  const inCare3 = counts[3] - unacked;
  const nSim = rows.filter((r) => r.patient.source === "simulated").length;
  const nReal = rows.length - nSim;

  const listRef = useFlip<HTMLDivElement>(shown.map((r) => r.patient.id).join(","));

  if (error) return <LoadError message={error} />;
  const ready = Boolean(index && clock.ready);

  return (
    <main className="mx-auto max-w-[1500px] px-3 pb-28 pt-5 sm:px-6 sm:pb-10 sm:pt-6">
      <Link
        href="/mother"
        className="mb-3 flex items-center justify-between gap-3 rounded-xl border-[1.5px] border-accent bg-accent-soft px-3.5 py-2.5 text-[0.95rem] font-bold !text-accent-strong no-underline sm:hidden"
        data-testid="open-mother-app"
      >
        <span>
          On a phone? Open the mother&apos;s app
          <span className="block text-[0.82rem] font-normal text-ink-2">This page is the clinician&apos;s desktop view.</span>
        </span>
        <svg width="16" height="16" viewBox="0 0 14 14" aria-hidden className="shrink-0">
          <path d="M5 2l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </Link>
      <section
        className="pz-tight mb-5 flex flex-col gap-3 rounded-2xl border-[1.5px] border-accent bg-surface px-4 py-3.5 [@media(max-height:780px)_and_(min-width:640px)]:mb-3 [@media(max-height:780px)_and_(min-width:640px)]:py-2.5 sm:flex-row sm:items-center sm:justify-between sm:px-6"
        data-testid="pitch"
      >
        <div className="min-w-0 flex-1">
          <p className="font-title text-[1.4rem] leading-snug sm:text-[1.62rem] [@media(max-height:780px)_and_(min-width:640px)]:text-[1.34rem]">
            The band can only ask her a question. Only her answers or a cuff reading reach a nurse.
          </p>
          <ol className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[0.95rem] [@media(max-height:780px)_and_(min-width:640px)]:mt-1.5 [@media(max-height:780px)_and_(min-width:640px)]:text-[0.88rem]" aria-label="How it works, in three steps" data-testid="pitch-steps">
            <li className="flex items-center gap-2 rounded-full border border-hairline-strong bg-surface-2 py-1 pl-1.5 pr-3">
              <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden>
                <rect x="8" y="2" width="10" height="22" rx="3" fill="none" stroke="#0e5a52" strokeWidth="1.8" />
                <rect x="6" y="8" width="14" height="10" rx="3" fill="#cfe3e0" stroke="#0e5a52" strokeWidth="1.8" />
                <path d="M8.5 13h2l1.3-2.4 2 4.6 1.2-2.2h2.5" fill="none" stroke="#0e5a52" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span>
                <strong>Her band</strong> notices a drift from her own baseline
              </span>
            </li>
            <li aria-hidden className="text-muted max-[1400px]:hidden">→</li>
            <li className="flex items-center gap-2 rounded-full border border-hairline-strong bg-surface-2 py-1 pl-1.5 pr-3">
              <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden>
                <rect x="7" y="2" width="12" height="22" rx="3" fill="#cfe3e0" stroke="#0e5a52" strokeWidth="1.8" />
                <path d="M11 9.2c.3-1.2 1.2-1.8 2.2-1.8 1.3 0 2.2.9 2.2 2 0 1.6-2.1 1.8-2.1 3.4" fill="none" stroke="#0e5a52" strokeWidth="1.6" strokeLinecap="round" />
                <circle cx="13.3" cy="16.2" r="1" fill="#0e5a52" />
              </svg>
              <span>
                <strong>Her phone</strong> asks her
              </span>
            </li>
            <li aria-hidden className="text-muted max-[1400px]:hidden">→</li>
            <li className="flex items-center gap-2 rounded-full border border-hairline-strong bg-surface-2 py-1 pl-1.5 pr-3">
              <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden>
                <circle cx="13" cy="9" r="4.2" fill="#cfe3e0" stroke="#0e5a52" strokeWidth="1.8" />
                <path d="M4.5 23c.8-4.6 4.2-7 8.5-7s7.700 2.400 8.500 7" fill="none" stroke="#0e5a52" strokeWidth="1.800" strokeLinecap="round" />
                <path d="M13 17.500v4M11 19.500h4" stroke="#0e5a52" strokeWidth="1.600" strokeLinecap="round" />
              </svg>
              <span>
                <strong>Her answers</strong> reach a nurse
              </span>
            </li>
          </ol>
          <p className="pz-hide mt-2 text-[0.9rem] leading-snug text-muted [@media(max-height:780px)_and_(min-width:640px)]:hidden">
            For the weeks after birth, on the band she already wears, before she feels sick enough to call. Below: a ward on Sensor Bio bands, four simulated mothers and eight real bands from this
            hackathon, every one labeled.
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-stretch gap-1 sm:w-[19rem]">
          <button
            type="button"
            className="btn btn-primary whitespace-nowrap !px-5 !py-3 !text-[1.05rem]"
            onClick={() => window.dispatchEvent(new Event("herbaseline:tour-start"))}
            data-testid="tour-start-hero"
          >
            Start the guided demo
          </button>
          <span className="pz-hide text-center text-[0.8rem] text-muted">12 steps, about 5 minutes</span>
          <button type="button" className="btn mt-1 whitespace-nowrap !py-2" onClick={() => play()} data-testid="hero-play">
            ▶ Or play the week
          </button>
          <span className="pz-hide text-center text-[0.8rem] text-muted">1 minute; stops when someone needs a nurse</span>
        </div>
      </section>
      {pausedFor && pausedRow && pausedRow.state.status === "routed" && pausedRow.state.acknowledged_t === null ? (
        <div className="sticky top-[64px] z-20 mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border-[1.5px] border-[var(--l3-solid)] bg-l3-bg px-4 py-2.5 text-[0.98rem] shadow-md" role="status" data-testid="paused-note">
          <span>
            <strong>Clock paused:</strong>{" "}
            {pausedFor.escalated
              ? `Patient ${pausedFor.id} just stepped up to call-now and nobody has acknowledged yet.`
              : `Patient ${pausedFor.id} was just routed to the care team and nobody has acknowledged yet.`}
          </span>
          <span className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                pausedLive.addCareAck();
                play();
              }}
              data-testid="paused-ack"
            >
              Acknowledge and carry on
            </button>
            <button type="button" className="btn btn-sm" onClick={() => play()} data-testid="paused-carry-on">
              Carry on without
            </button>
          </span>
        </div>
      ) : null}
      {weekOver ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border-[1.5px] border-ink bg-surface px-4 py-2.5 text-[0.98rem]" role="status" data-testid="week-over">
          <span>
            <strong>End of the demo clock.</strong> Four simulated mothers were routed on their own answers and are in care; nobody is waiting.{" "}
            {lateCheckins > 0 ? `${lateCheckins} of the real bands below ${lateCheckins === 1 ? "has" : "have"} a check-in open, unanswered: real nights in a hackathon week.` : ""}
          </span>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              resetClock();
              window.scrollTo({ top: 0 });
              play();
            }}
            data-testid="week-replay"
          >
            ▶ Replay the week
          </button>
        </div>
      ) : null}
      <div className="grid grid-cols-1 items-end gap-x-8 gap-y-3 xl:grid-cols-[minmax(0,1fr)_minmax(0,42rem)]">
        <div>
          <div className="eyebrow">Clinician triage</div>
          <h1 className="page-title mt-1">Postpartum ward</h1>
          <p className="pz-hide mt-1 max-w-[76ch] text-[0.9rem] leading-snug text-muted [@media(max-height:780px)_and_(min-width:640px)]:hidden">
            Ranked by who is still waiting on someone: not yet acknowledged first, then check-ins, then patients
            already in care. One reason per row, measured against her own baseline.
          </p>
          <div role="group" aria-label="Filter by data source" className="mt-2.5 flex flex-wrap gap-2">
            {(
              [
                ["all", `All ${rows.length || ""}`],
                ["simulated", `Simulated ${nSim || ""}`],
                ["real", `Real band data ${nReal || ""}`],
              ] as [Filter, string][]
            ).map(([k, label]) => (
              <button key={k} type="button" className="btn btn-sm tnum" aria-pressed={filter === k} onClick={() => setFilter(k)} data-testid={`filter-${k}`}>
                {label}
              </button>
            ))}
            
          </div>
        </div>
        <div className="grid grid-cols-4 gap-2 sm:gap-2.5" data-testid="level-counts">
          {[3, 2, 1, 0].map((lv) => {
            // Red means someone is waiting: the Level 3 tile is red only for unacknowledged patients.
            const waiting = lv === 3 && ready && unacked > 0;
            const calm3 = lv === 3 && !waiting;
            return (
              <div key={lv} className="card flex flex-col justify-between gap-1 px-2.5 py-2 sm:px-3.5 sm:py-2.5" data-count-level={lv}>
                <div
                  className={`tnum font-title text-[1.9rem] font-medium leading-none sm:text-[2.2rem] ${waiting ? "text-l3" : ""}`}
                  aria-label={lv === 3 ? `${counts[3]} at ${levelName(3)}: ${unacked} waiting, ${inCare3} in care` : `${counts[lv]} at ${levelName(lv)}`}
                  data-testid={lv === 3 ? "l3-count" : undefined}
                >
                  {!ready ? "–" : waiting ? unacked : counts[lv]}
                </div>
                <div className="hidden sm:block">
                  <LevelChip level={lv} size="sm" subdued={calm3} className="!text-[0.74rem]" />
                </div>
                <div className="text-[0.72rem] font-bold leading-tight sm:hidden">{levelName(lv)}</div>
                <div className="text-[0.72rem] leading-tight text-muted sm:text-[0.78rem]">
                  {lv === 3 ? (
                    !ready || counts[3] === 0 ? (
                      <span className="hidden sm:inline">Nobody waiting</span>
                    ) : (
                      <>
                        {unacked > 0 ? (
                          <strong className="text-l3" data-testid="unacked-count">
                            {unacked} waiting
                          </strong>
                        ) : null}
                        {unacked > 0 && inCare3 > 0 ? " · " : null}
                        {inCare3 > 0 ? (
                          <span className="font-bold text-ink-2" data-testid="in-care-count">
                            {inCare3} in care
                          </span>
                        ) : null}
                        {unacked === 0 ? <span className="hidden sm:inline">, acknowledged</span> : null}
                      </>
                    )
                  ) : (
                    <>
                      {lv === 2 && ready && unanswered > 0 ? (
                        <strong className="text-ink" data-testid="unanswered-count">
                          {unanswered} unanswered
                        </strong>
                      ) : null}
                      {lv === 2 && ready && chased > 0 ? (
                        <span className="font-bold text-ink-2" data-testid="chased-count">
                          {unanswered > 0 ? " · " : ""}
                          {chased} reached out
                        </span>
                      ) : null}
                      {lv === 2 && ready && (unanswered > 0 || chased > 0) ? null : (
                        <span className="hidden sm:inline">{lv === 2 ? "Her phone is asking" : lv === 1 ? "Clinician only" : "Within her usual range"}</span>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div ref={listRef} className="relative mt-4 flex flex-col gap-5 [overflow-anchor:none]" data-testid="ward-list">
        {groups.postpartum.length ? (
          <WardGroup
            id="postpartum"
            title="Postpartum patients"
            sub="Each has a written clinical vignette. The day shown is days since birth."
            rows={groups.postpartum}
            t={clock.t}
          />
        ) : null}
        {groups.background.length ? (
          <WardGroup
            id="background"
            title="Background: real bands, not postpartum patients"
            sub="Sensor Bio bands worn by hackathon volunteers, under pseudonyms. They show how the same engine behaves on real nights. &ldquo;She&rdquo; and &ldquo;her&rdquo; in these rows are the product&apos;s voice, not a description of the wearer."
            rows={groups.background}
            t={clock.t}
            foldWatches
            hackathonWeek={lateClock}
          />
        ) : null}
      </div>
      {!ready ? <div className="card mt-5 p-8 text-muted">Loading the ward…</div> : null}
      {ready && shown.length === 0 ? <div className="card mt-5 p-8 text-muted">No patients match this filter.</div> : null}

      <p className="mt-6 max-w-[80ch] text-[0.86rem] text-muted">
        Simulated patients carry a written clinical vignette and an injected condition trajectory. Real band data
        comes from Sensor Bio bands worn by hackathon volunteers, shown under pseudonyms.
      </p>
    </main>
  );
}

function WardGroup({
  id,
  title,
  sub,
  rows,
  t,
  foldWatches = false,
  hackathonWeek = false,
}: {
  id: string;
  title: string;
  sub: string;
  rows: WardRow[];
  t: number;
  /** Offer a control that folds the watch rows away (the real-band group). */
  foldWatches?: boolean;
  /** The clock is in hackathon week: say so when several real bands are flagged at once. */
  hackathonWeek?: boolean;
}) {
  const [folded, setFolded] = useState(false);
  const isWatch = (r: WardRow) => r.state.level === 1 && r.kind !== "in_care";
  const nWatch = rows.filter(isWatch).length;
  const nCheckin = rows.filter((r) => r.state.level === 2).length;
  const canFold = foldWatches && nWatch > 0;
  const hide = canFold && folded;
  const shown = hide ? rows.filter((r) => !isWatch(r)) : rows;
  return (
    <section aria-labelledby={`ward-group-${id}`} data-testid={`ward-group-${id}`}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-1">
        <h2 id={`ward-group-${id}`} className="font-title text-[1.3rem] font-medium leading-tight">
          {title} <span className="tnum font-sans text-[0.86rem] font-normal text-muted">{rows.length}</span>
        </h2>
        <p className="text-[0.84rem] text-muted">{sub}</p>
        {canFold ? (
          <button
            type="button"
            className="btn btn-sm tnum ml-auto"
            aria-expanded={!folded}
            onClick={() => setFolded((f) => !f)}
            data-testid="watch-fold"
          >
            {folded ? `Show ${nWatch} ${nWatch === 1 ? "watch" : "watches"}` : `Collapse ${nWatch} ${nWatch === 1 ? "watch" : "watches"}`}
          </button>
        ) : null}
      </div>
      {hackathonWeek && nCheckin + nWatch >= 3 ? (
        <p className="tnum mt-1.5 rounded-lg border border-hairline-strong bg-surface px-3 py-1.5 text-[0.92rem] text-ink-2" data-testid="hackathon-week-line">
          <strong className="text-ink">Hackathon week: short nights.</strong> {nCheckin} real {nCheckin === 1 ? "band" : "bands"} at check-in today
          {nWatch ? `, ${nWatch} more at watch` : ""}. These are volunteers building through the night, not patients; it is what the engine
          does on a bad week.
        </p>
      ) : null}
      <ol className="mt-2 flex flex-col gap-1.5">
        {shown.map((r, i) => (
          <WardRowCard key={r.patient.id} row={r} rank={i + 1} t={t} />
        ))}
      </ol>
      {hide ? (
        <p className="tnum mt-1.5 px-1 text-[0.86rem] text-muted" data-testid="watches-folded">
          {nWatch} {nWatch === 1 ? "watch is" : "watches are"} folded away. Nobody is called on a watch and she is not alerted.
        </p>
      ) : null}
    </section>
  );
}

/** "Day 8" for postpartum patients; nothing for background bands (the group header says why). */
function DayBadge({ row, t }: { row: WardRow; t: number }) {
  const d = daysPostpartum(row.patient.delivered, t);
  if (d === null) return null;
  return (
    <span className="tnum whitespace-nowrap text-[0.86rem] text-muted">
      {d < 0 ? (
        "Before birth"
      ) : (
        <span title={`${d} days postpartum`}>
          Day <span className="font-bold text-ink-2">{d}</span>
        </span>
      )}
    </span>
  );
}

/** Simulated rows: when the last night was scored. Real bands: the real last sync. */
function Freshness({ row, t, compact }: { row: WardRow; t: number; compact: boolean }) {
  const real = row.patient.source === "real";
  const at = real ? row.syncT : row.scoredT;
  if (compact) {
    return (
      <span className="whitespace-nowrap" title={real ? "Last band sync" : "When the last night was scored"}>
        {real ? "Synced" : "Scored"} <span className="font-bold text-ink-2">{at === null ? "no data yet" : fmtRelative(at, t)}</span>
      </span>
    );
  }
  return (
    <>
      <span className="lg:block">{real ? "Last sync" : "Last night scored"}</span>{" "}
      <span className="font-bold text-ink-2 lg:block">{at === null ? "no data yet" : fmtRelative(at, t)}</span>
    </>
  );
}

function CareMarker({ row, t }: { row: WardRow; t: number }) {
  if (row.kind === "routed") {
    return (
      <div className="mt-1 flex items-center gap-2 text-[0.9rem] font-bold text-l3" data-testid="not-acknowledged">
        <span aria-hidden className="relative inline-flex h-2.5 w-2.5">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--l3-solid)] opacity-60" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[var(--l3-solid)]" />
        </span>
        <span>
          Not yet acknowledged{row.routedT !== null ? ` · routed ${fmtRelative(row.routedT, t)}` : ""}
          {row.noAnswerT ? (
            <span className="block" data-testid="no-answer-flag">
              She called at {fmtTime(row.noAnswerT)} and nobody picked up
            </span>
          ) : null}
        </span>
      </div>
    );
  }
  if (row.kind === "in_care") {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border-[1.5px] border-ink-2 bg-surface px-2 py-[1px] align-[0.08em] text-[0.78rem] font-bold text-ink-2" data-testid="in-care">
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
          <path d="M2 6.4l2.6 2.6L10 3.4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="tnum">
          In care{row.care ? ` · ${row.care.how} ${fmtRelative(row.care.sinceT, t)}` : ""}
        </span>
      </span>
    );
  }
  return null;
}

/** Check-in rows: how long her phone has been asking, and when it becomes the care team's to chase. */
function WaitingMarker({ row, t }: { row: WardRow; t: number }) {
  const w = row.waiting;
  if (!w) return null;
  const bleeding = w.windowMs < 3_600_000;
  const span = bleeding ? `${Math.round(w.windowMs / 60_000)}-minute` : `${Math.round(w.windowMs / 3_600_000)}-hour`;
  const after = bleeding ? `${Math.round(w.windowMs / 60_000)} min` : `${Math.round(w.windowMs / 3_600_000)} h`;
  const why = bleeding ? " for a bleeding check" : w.windowMs < 12 * 3_600_000 ? " for a cuff check" : "";
  const waited = fmtRelative(w.sinceT, t).replace(/ ago$/, "");
  const chased = Boolean(row.outreach);
  return (
    <div className="tnum mt-1 flex items-start gap-x-2 text-[0.84rem] text-ink-2" data-testid="checkin-waiting" data-overdue={w.overdue ? "true" : "false"}>
      <svg width="13" height="13" viewBox="0 0 14 14" aria-hidden className="mt-[0.2em] shrink-0">
        <circle cx="7" cy="7" r="5.6" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <path d="M7 3.8V7l2.2 1.4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
      <span>
        <strong>{waited === "just now" ? "Waiting since just now" : `Waiting ${waited}`}</strong>, since {fmtDateTime(w.sinceT)}
        {chased
          ? ` · past the ${span} window; the care team has reached out`
          : w.overdue
            ? ` · past the ${span} window${why}: the care team's to chase`
            : ` · the care team's to chase after ${after} without an answer${why ? ` (${why.trim().replace(/^for a /, "")})` : ""}`}
      </span>
    </div>
  );
}

/** The nurse's task on an unanswered check-in: record that someone reached out, and how. */
function OutreachTask({ row }: { row: WardRow }) {
  const live = useLive(row.patient.id);
  return (
    <div
      className="-mt-1 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-b-[14px] border border-t-0 border-hairline-strong bg-surface-2 px-4 py-2 lg:px-5"
      data-testid={`outreach-task-${row.patient.id}`}
    >
      <span className="text-[0.9rem] font-bold">Unanswered: the care team&apos;s to chase.</span>
      <span className="text-[0.86rem] text-muted">Call or message her, then record it:</span>
      <span className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-sm btn-primary" onClick={() => live.addCareOutreach("Reached her")} data-testid={`outreach-reached-${row.patient.id}`}>
          Reached her
        </button>
        <button type="button" className="btn btn-sm" onClick={() => live.addCareOutreach("Left a message")} data-testid={`outreach-message-${row.patient.id}`}>
          Left a message
        </button>
      </span>
    </div>
  );
}

function WardRowCard({ row, rank, t }: { row: WardRow; rank: number; t: number }) {
  const { patient: p, state, reason, kind } = row;
  const loud = kind === "routed";
  const inCare = kind === "in_care";
  const quick = quickAnswerText(row.quick);
  const compact = state.level === 0 && !inCare && !quick;
  const edge = inCare ? "border-l-ink-2" : EDGE[state.level];
  const tone = loud
    ? "!border-y-[var(--l3-solid)] !border-r-[var(--l3-solid)] bg-l3-bg/60 shadow-[0_4px_20px_rgba(163,18,42,0.18)]"
    : "";
  return (
    <li data-flip-id={p.id} data-testid={`ward-row-${p.id}`} data-level={state.level} data-kind={kind} className="relative">
      <Link
        href={`/patient/${p.id}`}
        className={`card group grid grid-cols-[1fr_auto] items-start gap-x-5 gap-y-1.5 border-l-[6px] px-4 no-underline transition-shadow hover:shadow-[0_6px_24px_rgba(20,33,30,0.12)] lg:grid-cols-[17rem_14.5rem_minmax(0,1fr)_7.5rem] lg:items-center lg:gap-x-4 lg:gap-y-0 lg:px-5 ${
          compact ? "py-2 lg:py-1.5" : loud ? "py-3.5 lg:py-3.5" : inCare ? "py-2.5 lg:py-2" : "py-3 lg:py-2.5"
        } ${edge} ${tone}`}
      >
        <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-0.5 lg:flex-nowrap">
          <span className="tnum w-4 shrink-0 text-[0.82rem] text-muted" aria-label={`Rank ${rank}`}>
            {rank}
          </span>
          <span className={`whitespace-nowrap font-bold leading-tight ${compact ? "text-[1.02rem]" : "text-[1.1rem]"}`}>{p.display}</span>
          <DataTag tag={p.tag} size="sm" />
          <DayBadge row={row} t={t} />
        </div>

        <div className="col-start-2 row-start-1 justify-self-end lg:col-start-auto lg:row-start-auto lg:justify-self-start">
          <LevelChip
            level={state.level}
            urgency={state.urgency}
            size="sm"
            subdued={inCare}
            className={compact || inCare ? "" : "lg:!px-3 lg:!py-1 lg:!text-[0.88rem]"}
          />
          {inCare ? (
            <div className="mt-1 hidden lg:block">
              <CareMarker row={row} t={t} />
            </div>
          ) : null}
        </div>

        <div className="col-span-2 min-w-0 lg:col-span-1">
          {p.id === "R-01" ? (
            <span className="mb-1 inline-block whitespace-nowrap rounded-full border border-accent bg-accent-soft px-2 py-[1px] text-[0.74rem] font-bold text-accent-strong" data-testid="wearer-badge">
              Team wearer · raw PPG inside
            </span>
          ) : null}
          {compact ? (
            <div className="tnum text-[0.88rem] leading-snug">
              <span className="font-bold text-ink-2">{reason.title}</span>
              {reason.detail ? <span className="text-muted"> {reason.detail}</span> : null}
            </div>
          ) : (
            <>
              <div className={`leading-snug ${loud ? "text-[1.22rem] font-bold" : inCare ? "text-[0.98rem] font-semibold text-ink-2" : "text-[1.06rem] font-bold"}`}>
                {inCare ? (
                  <span className="mb-1 block lg:hidden">
                    <CareMarker row={row} t={t} />
                  </span>
                ) : null}
                {reason.title}
              </div>
              {reason.detail ? (
                <div className={`tnum mt-0.5 leading-snug ${inCare ? "line-clamp-2 text-[0.86rem] text-muted" : "text-[0.92rem] text-ink-2"}`} title={inCare ? reason.detail : undefined}>
                  {reason.detail}
                </div>
              ) : null}
              {loud ? <CareMarker row={row} t={t} /> : null}
              {kind === "checkin" && row.waiting ? <WaitingMarker row={row} t={t} /> : null}
              {quick ? (
                <div className="mt-1 text-[0.9rem] font-bold text-ink-2" data-testid="quick-answer">
                  {quick}
                </div>
              ) : null}
            </>
          )}
        </div>

        <div className="tnum col-span-2 text-[0.84rem] leading-tight text-muted lg:col-span-1 lg:text-right">
          <Freshness row={row} t={t} compact={compact} />
        </div>
      </Link>
      {row.unanswered ? <OutreachTask row={row} /> : null}
    </li>
  );
}

export function LoadError({ message }: { message: string }) {
  return (
    <main className="mx-auto max-w-3xl px-6 py-16">
      <div className="card p-8">
        <h1 className="section-title">The data files could not be loaded</h1>
        <p className="mt-2 text-muted">
          {message}. Run <code>python -m herbaseline.build</code> from <code>engine/</code> to write the artifacts.
        </p>
      </div>
    </main>
  );
}
