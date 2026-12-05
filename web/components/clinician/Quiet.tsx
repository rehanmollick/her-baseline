"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { DataTag } from "@/components/ui/DataTag";
import { LevelChip } from "@/components/ui/LevelChip";
import { capitalize, fmtDateKey } from "@/lib/format";
import { useAllPatients } from "@/lib/hooks";
import type { Night, Patient, SignalResult } from "@/lib/types";
import { HealthySimPanel } from "@/components/pages/EngineStatsPanel";
import { useEngineStats } from "@/lib/hooks";
import { LoadError } from "./Ward";

type Filter = "real" | "simulated" | "all";

interface QuietNight {
  patient: Patient;
  night: Night;
  kind: "single" | "held";
  signal: SignalResult | null;
}

/** Where the dot sits against her usual range. z is signed so that right means "worse". */
function RangeDot({ s }: { s: SignalResult }) {
  const W = 190;
  const mid = W / 2;
  const half = 26;
  const z = Math.max(-4.5, Math.min(4.5, s.z));
  const px = mid + (z / 4.5) * (W / 2 - 10);
  return (
    <svg width={W} height={34} role="img" aria-label={`${s.label} against her usual range`} className="block">
      <line x1={4} x2={W - 4} y1={14} y2={14} stroke="#d9dfdc" strokeWidth={2} strokeLinecap="round" />
      <rect x={mid - half} y={7} width={half * 2} height={14} rx={4} fill="#cfe3e0" />
      <circle cx={px} cy={14} r={6} fill="#fff" stroke="#14211e" strokeWidth={2.2} />
      <text x={mid} y={32} fontSize="10" textAnchor="middle" fill="#55635f">
        usual range
      </text>
    </svg>
  );
}

export function Quiet() {
  const { data: patients, error } = useAllPatients();
  const { data: stats } = useEngineStats();
  const [filter, setFilter] = useState<Filter>("real");

  const view = useMemo(() => {
    const ps = (patients ?? []).filter((p) => filter === "all" || p.source === filter);
    const rows: QuietNight[] = [];
    let scored = 0;
    let single = 0;
    let held = 0;
    let watch = 0;
    let checkin = 0;
    let quiet = 0;
    for (const p of ps) {
      for (const n of p.nights) {
        const r = n.result;
        if (!r || r.grade === "unscored") continue;
        scored++;
        if (r.level === 1) watch++;
        else if (r.level === 2) checkin++;
        else quiet++;
        const isHeld = Boolean(r.downgraded_from);
        if (isHeld) held++;
        if (r.grade === "single" && !isHeld) single++;
        if (isHeld || r.grade === "single") {
          const key = r.moved?.[0];
          const sig = r.signals.find((s) => s.key === key) ?? [...r.signals].sort((a, b) => b.z - a.z)[0] ?? null;
          rows.push({ patient: p, night: n, kind: isHeld ? "held" : "single", signal: sig });
        }
      }
    }
    rows.sort((a, b) => b.night.t - a.night.t || a.patient.id.localeCompare(b.patient.id));
    return { rows, scored, single, held, watch, checkin, quiet, people: ps.length };
  }, [patients, filter]);

  if (error) return <LoadError message={error} />;
  const ready = Boolean(patients);
  const label = filter === "real" ? "real" : filter === "simulated" ? "simulated" : "";

  return (
    <main className="mx-auto max-w-[1500px] px-3 pb-12 pt-6 sm:px-6 sm:pt-8">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div>
          <div className="eyebrow">The false-alarm answer</div>
          <h1 className="page-title mt-1">Quiet by design</h1>
          <p className="mt-2 max-w-[66ch] text-[1.08rem] text-ink-2">
            One signal moving on its own never raises a level. These are the nights the engine saw something, and
            chose to stay quiet, with the reason for each.
          </p>
        </div>
        <div role="group" aria-label="Filter by data source" className="flex flex-wrap gap-2">
          {(
            [
              ["real", "Real band data"],
              ["simulated", "Simulated"],
              ["all", "All"],
            ] as [Filter, string][]
          ).map(([k, l]) => (
            <button key={k} type="button" className="btn btn-sm" aria-pressed={filter === k} onClick={() => setFilter(k)} data-testid={`quiet-filter-${k}`}>
              {l}
            </button>
          ))}
        </div>
      </div>

      <div className="card mt-5 p-4 sm:p-6" data-testid="quiet-headline">
        <p className="font-title text-[1.55rem] font-medium leading-snug sm:text-[1.9rem]">
          {ready ? (
            <>
              <span className="tnum">{view.scored}</span> {label} nights scored across <span className="tnum">{view.people}</span> {view.people === 1 ? "person" : "people"}.{" "}
              <span className="tnum">{view.single}</span> single-signal nights ignored
              {view.held ? (
                <>
                  , <span className="tnum">{view.held}</span> held back for low confidence
                </>
              ) : null}
              . <span className="tnum">{view.watch}</span> {view.watch === 1 ? "watch" : "watches"}, <span className="tnum">{view.checkin}</span>{" "}
              {view.checkin === 1 ? "check-in" : "check-ins"}.
            </>
          ) : (
            "Counting nights…"
          )}
        </p>
        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-5">
          <Tile n={view.scored} label="nights scored" sub="with a formed baseline" ready={ready} />
          <Tile n={view.single} label="single-signal nights" sub="ignored by design" ready={ready} strong />
          <Tile n={view.held} label="held back" sub="low-confidence night" ready={ready} strong />
          <Tile n={view.watch} label="watch nights" sub="clinician only; she is not alerted" ready={ready} chip={1} />
          <Tile n={view.checkin} label="check-in nights" sub="her phone asks" ready={ready} chip={2} />
        </div>
        <p className="mt-3 text-[0.84rem] text-muted">
          Counted from the nightly results in the artifacts for the current filter. A watch is shown to the clinician
          only, so the mother is asked something on check-in nights and on no others.
          {filter === "real" && stats?.real_bands?.note ? ` ${stats.real_bands.note}` : ""}
        </p>
      </div>

      <div className="mt-5">
        <HealthySimPanel />
      </div>

      <h2 className="section-title mt-7">Every night it stayed quiet, and why</h2>

      <div className="mt-5 flex flex-col gap-2.5" data-testid="quiet-list">
        {view.rows.map(({ patient: p, night: n, kind, signal: s }) => {
          const r = n.result;
          const others = r.signals.filter((x) => x.key !== s?.key && x.direction !== "worse").length;
          return (
            <Link
              key={p.id + n.date}
              href={`/patient/${p.id}`}
              className="card grid grid-cols-1 items-center gap-x-6 gap-y-2 px-4 py-3.5 no-underline transition-shadow hover:shadow-[0_6px_24px_rgba(20,33,30,0.12)] md:grid-cols-[13rem_minmax(0,1fr)_200px_minmax(0,19rem)] md:px-5"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[1.05rem] font-bold">{p.display}</span>
                  <DataTag tag={p.tag} size="sm" />
                </div>
                <div className="tnum mt-0.5 text-[0.86rem] text-muted">
                  Night of {fmtDateKey(n.date)} · {n.hours} h in bed
                </div>
              </div>
              <div className="min-w-0">
                <div className="eyebrow">{kind === "held" ? "Several signals moved, on a night we could not trust" : "The one signal that moved"}</div>
                <div className="tnum mt-0.5 text-[1.12rem] font-bold leading-snug">{s ? capitalize(s.text) : r.detail}</div>
                <div className="text-[0.86rem] text-muted">
                  {kind === "held" ? r.detail : `${others} other signal${others === 1 ? "" : "s"} stayed in range`}
                </div>
              </div>
              <div className="hidden md:block">{s ? <RangeDot s={s} /> : null}</div>
              <div className="min-w-0">
                <div className="eyebrow">Why it stayed quiet</div>
                <div className="mt-0.5 text-[0.95rem] leading-snug">{capitalize(r.rule) || r.headline}</div>
                {r.confidence.label !== "high" ? (
                  <div className="text-[0.84rem] text-muted">
                    Confidence {r.confidence.label}
                    {r.confidence.reasons.length ? `: ${r.confidence.reasons.join("; ")}` : ""}
                  </div>
                ) : null}
              </div>
            </Link>
          );
        })}
        {ready && view.rows.length === 0 ? <div className="card p-8 text-muted">No ignored nights for this filter.</div> : null}
        {!ready ? <div className="card p-8 text-muted">Loading nights…</div> : null}
      </div>
    </main>
  );
}

function Tile({ n, label, sub, ready, strong = false, chip }: { n: number; label: string; sub: string; ready: boolean; strong?: boolean; chip?: number }) {
  return (
    <div className={`rounded-xl p-3 ${strong ? "border-2 border-ink" : "border border-hairline bg-surface-2"}`}>
      <div className="tnum font-title text-[2.5rem] font-medium leading-none">{ready ? n : "–"}</div>
      <div className="mt-1 flex flex-wrap items-center gap-2 text-[0.92rem] font-bold leading-tight">
        {label}
        {chip !== undefined ? <LevelChip level={chip} size="sm" className="!text-[0.68rem]" /> : null}
      </div>
      <div className="text-[0.8rem] leading-tight text-muted">{sub}</div>
    </div>
  );
}
