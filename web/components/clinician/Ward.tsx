"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { DataTag } from "@/components/ui/DataTag";
import { LevelChip } from "@/components/ui/LevelChip";
import { useAllLive, useClock } from "@/lib/clock";
import { buildWardRows, type WardRow } from "@/lib/derive";
import { fmtDaysPostpartum, fmtRelative, levelName } from "@/lib/format";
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
  const counts = useMemo(() => {
    const c = [0, 0, 0, 0];
    for (const r of shown) c[r.state.level]++;
    return c;
  }, [shown]);
  const nSim = rows.filter((r) => r.patient.source === "simulated").length;
  const nReal = rows.length - nSim;

  const listRef = useFlip<HTMLOListElement>(shown.map((r) => r.patient.id).join(","));

  if (error) return <LoadError message={error} />;

  return (
    <main className="mx-auto max-w-[1500px] px-3 pb-10 pt-6 sm:px-6 sm:pt-8">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div>
          <div className="eyebrow">Clinician triage</div>
          <h1 className="page-title mt-1">Postpartum ward</h1>
          <p className="mt-2 max-w-[62ch] text-muted">
            Ranked by level, then urgency, then score. Each row leads with the reason, measured against her own
            baseline. Move the demo clock and the list re-ranks.
          </p>
        </div>
        <div role="group" aria-label="Filter by data source" className="flex flex-wrap gap-2">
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

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4" data-testid="level-counts">
        {[3, 2, 1, 0].map((lv) => (
          <div key={lv} className="card flex flex-col-reverse items-start justify-between gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-3" data-count-level={lv}>
            <div className="min-w-0">
              <LevelChip level={lv} size="sm" />
              <div className="mt-1.5 text-[0.8rem] leading-tight text-muted">
                {lv === 3
                  ? "Both sides notified"
                  : lv === 2
                    ? "Her phone is asking"
                    : lv === 1
                      ? "Clinician only"
                      : "Within her usual range"}
              </div>
            </div>
            <div className="tnum font-title text-[2.2rem] font-medium leading-none sm:text-[2.6rem]" aria-label={`${counts[lv]} at ${levelName(lv)}`}>
              {clock.ready && index ? counts[lv] : "–"}
            </div>
          </div>
        ))}
      </div>

      <ol ref={listRef} className="mt-5 flex flex-col gap-2.5" data-testid="ward-list">
        {shown.map((r, i) => (
          <WardRowCard key={r.patient.id} row={r} rank={i + 1} t={clock.t} />
        ))}
      </ol>
      {!index || !clock.ready ? <div className="card mt-5 p-8 text-muted">Loading the ward…</div> : null}
      {index && clock.ready && shown.length === 0 ? <div className="card mt-5 p-8 text-muted">No patients match this filter.</div> : null}

      <p className="mt-6 max-w-[80ch] text-[0.86rem] text-muted">
        Simulated patients carry a written clinical vignette and an injected condition trajectory. Real band data
        comes from Sensor Bio bands worn by hackathon volunteers, shown under pseudonyms. They are not postpartum
        patients, so days postpartum reads n/a.
      </p>
    </main>
  );
}

function WardRowCard({ row, rank, t }: { row: WardRow; rank: number; t: number }) {
  const { patient: p, state, reason, syncT } = row;
  return (
    <li data-flip-id={p.id} data-testid={`ward-row-${p.id}`} data-level={state.level} className="relative">
      <Link
        href={`/patient/${p.id}`}
        className={`card group grid grid-cols-[1fr_auto] items-start gap-x-5 gap-y-2 border-l-[6px] px-4 py-3.5 no-underline transition-shadow hover:shadow-[0_6px_24px_rgba(20,33,30,0.12)] md:grid-cols-[15.5rem_1fr_9.5rem_1.25rem] md:items-center md:px-5 ${EDGE[state.level]}`}
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span className="tnum w-5 text-[0.8rem] text-muted" aria-label={`Rank ${rank}`}>
              {rank}
            </span>
            <span className="text-[1.15rem] font-bold leading-tight">{p.display}</span>
            <DataTag tag={p.tag} size="sm" />
          </div>
          <div className="tnum ml-[1.9rem] mt-0.5 text-[0.86rem] text-muted">
            Days postpartum: <span className="font-bold text-ink-2">{fmtDaysPostpartum(p.delivered, t).replace("Day ", "")}</span>
          </div>
        </div>

        <div className="col-start-2 row-start-1 justify-self-end md:hidden">
          <LevelChip level={state.level} urgency={state.urgency} size="sm" />
        </div>

        <div className="col-span-2 min-w-0 md:col-span-1">
          <div className="hidden md:mb-1.5 md:block">
            <LevelChip level={state.level} urgency={state.urgency} size="md" />
          </div>
          <div className="text-[1.08rem] font-bold leading-snug">{reason.title}</div>
          {reason.detail ? <div className="tnum mt-0.5 text-[0.92rem] leading-snug text-ink-2">{reason.detail}</div> : null}
          {reason.note ? <div className="mt-0.5 text-[0.88rem] leading-snug text-muted">{reason.note}</div> : null}
        </div>

        <div className="tnum col-span-2 text-[0.86rem] leading-tight text-muted md:col-span-1 md:text-right">
          <span className="md:block">Last sync</span>{" "}
          <span className="font-bold text-ink-2 md:block">{syncT === null ? "no data yet" : fmtRelative(syncT, t)}</span>
        </div>
        <span aria-hidden className="hidden text-[1.3rem] text-hairline-strong transition-colors group-hover:text-accent md:block">
          ›
        </span>
      </Link>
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
