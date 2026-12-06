"use client";

// Everyone monitored, searchable and sortable. Real bands can be pulled from Sensor Bio here.

import Link from "next/link";
import { useMemo, useState } from "react";
import { ago, Card, Empty, KindChip, RowsSkeleton, TierLabel, TierSummary, tierOfStatus, type Tier } from "@/components/console/ui";
import { useNow } from "@/lib/client/now";
import { BandStatus, isSilent, NoNight } from "@/components/console/Band";
import { SyncButton, SyncAllButton } from "@/components/console/Sync";
import { nightLabel } from "@/components/app/common";
import { useApi } from "@/lib/client/api";
import type { PatientSummary } from "@/lib/client/types";

const RANK: Record<string, number> = { routed: 0, waiting: 1, checkin: 1, acknowledged: 2, called: 2, watch: 3, nodata: 3, quiet: 4 };

function Spark({ week }: { week: PatientSummary["week"] }) {
  if (week.length < 2) return <span className="text-[0.8rem] text-muted">–</span>;
  const W = 110;
  const H = 26;
  const lo = -1.5;
  const hi = Math.max(3, ...week.map((w) => w.dev));
  const x = (i: number) => 3 + (i / (week.length - 1)) * (W - 6);
  const y = (v: number) => 3 + (1 - (Math.max(lo, v) - lo) / (hi - lo)) * (H - 6);
  return (
    <svg width={W} height={H} aria-label="Last 7 nights">
      <rect x={0} y={y(1)} width={W} height={y(-1) - y(1)} rx={3} fill="#6e9b84" fillOpacity="0.1" />
      <polyline points={week.map((w, i) => `${x(i)},${y(w.dev)}`).join(" ")} fill="none" stroke="#2d1d2c" strokeOpacity="0.5" strokeWidth="1.4" />
      {week.map((w, i) => (
        <circle key={w.date} cx={x(i)} cy={y(w.dev)} r={w.level >= 1 ? 2.8 : 1.8} fill={w.level >= 2 ? "#b9813a" : w.level === 1 ? "#c9963f" : "#2d1d2c"} fillOpacity={w.level ? 1 : 0.45} />
      ))}
    </svg>
  );
}

export function Patients() {
  const { data, loading } = useApi<{ patients: PatientSummary[] }>("/api/patients");
  const now = useNow();
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<"all" | "sim" | "real" | "flagged">("all");
  const [sort, setSort] = useState<"urgency" | "name" | "night">("urgency");
  const [tier, setTier] = useState<Tier | null>(null);
  const counts = (data?.patients ?? []).reduce((c, p) => ({ ...c, [tierOfStatus(p.status).tier]: c[tierOfStatus(p.status).tier] + 1 }), { baseline: 0, watch: 0, call: 0 } as Record<Tier, number>);
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (data?.patients ?? [])
      .filter((p) => !s || p.name.toLowerCase().includes(s) || p.id.toLowerCase().includes(s))
      .filter((p) => kind === "all" || (kind === "flagged" ? p.openFlags > 0 : p.kind === kind))
      .filter((p) => !tier || tierOfStatus(p.status).tier === tier)
      .sort((a, b) =>
        sort === "name" ? a.name.localeCompare(b.name) : sort === "night" ? (b.last?.t ?? 0) - (a.last?.t ?? 0) : RANK[a.status.key] - RANK[b.status.key] || a.name.localeCompare(b.name),
      );
  }, [data, q, kind, sort, tier]);
  return (
    <main className="mx-auto max-w-[1180px] px-5 pb-16 pt-7 sm:px-8" data-testid="patients">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[1.6rem] font-semibold tracking-tight">Patients</h1>
          <p className="mt-0.5 text-[0.92rem] text-muted">{data ? `${data.patients.length} monitored · ${data.patients.filter((p) => p.kind === "real").length} on real Sensor Bio bands` : " "}</p>
        </div>
        <SyncAllButton />
      </div>
      {data ? (
        <div className="mt-5">
          <TierSummary counts={counts} active={tier} onPick={setTier} />
        </div>
      ) : null}
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or ID" className="h-10 w-[260px] rounded-full bg-white px-4 text-[0.92rem] outline-none ring-1 ring-[#5d2d4c]/[0.08] focus:ring-2 focus:ring-[#8c2c64]" data-testid="search" />
        <div className="flex gap-1.5 text-[0.85rem]">
          {(["all", "flagged", "sim", "real"] as const).map((k) => (
            <button key={k} type="button" onClick={() => setKind(k)} className={`cursor-pointer rounded-full px-3 py-1.5 font-medium ring-1 ${kind === k ? "bg-ink text-white ring-ink" : "bg-white text-ink-2 ring-[#5d2d4c]/[0.08]"}`} data-testid={`pfilter-${k}`}>
              {k === "all" ? "All" : k === "flagged" ? "Flagged" : k === "sim" ? "Simulated" : "Real bands"}
            </button>
          ))}
        </div>
        <label className="ml-auto flex items-center gap-2 text-[0.85rem] text-muted">
          Sort
          <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className="h-9 cursor-pointer rounded-full bg-white px-3 text-ink ring-1 ring-[#5d2d4c]/[0.08]" data-testid="sort">
            <option value="urgency">Most urgent</option>
            <option value="name">Name</option>
            <option value="night">Latest night</option>
          </select>
        </label>
      </div>
      <Card className="mt-4 overflow-hidden">
        {loading && !data ? <RowsSkeleton n={8} /> : null}
        {data && !rows.length ? <Empty title="No one matches" sub="Try another name or filter." /> : null}
        <ul className="divide-y divide-[#5d2d4c]/[0.05]">
          {rows.map((p) => (
            <li key={p.id} className="relative px-5 py-3.5 hover:bg-[#5d2d4c]/[0.015] xl:grid xl:gap-x-4 xl:grid-cols-[minmax(220px,1.4fr)_150px_minmax(0,1.6fr)_130px_120px_40px] xl:items-center" data-testid={`patient-${p.id}`} data-name={p.name} data-status={p.status.key}>
              <Link href={`/care/patients/${p.id}`} className="absolute inset-0" aria-label={`Open ${p.name}`} />
              <div className="flex min-w-0 flex-col gap-1 xl:hidden">
                <div className="flex items-center gap-2">
                  <span className="truncate font-semibold">{p.name}</span>
                  <KindChip kind={p.kind} />
                  <span className="ml-auto shrink-0">
                    <TierLabel {...tierOfStatus(p.status)} size="sm" testid="status-pill" status={p.status.key} />
                  </span>
                </div>
                <div className="flex items-baseline gap-3 text-[0.88rem]">
                  <span className="min-w-0 flex-1 truncate text-ink-2">{p.status.reason ?? (p.status.key === "nodata" ? "No night from her band in over a day" : p.last ? "Every signal inside her usual range" : "Waiting for her first nights")}</span>
                  <span className="shrink-0 text-[0.8rem] text-muted">{isSilent(p.last, p.kind, now) ? <NoNight last={p.last} kind={p.kind} now={now} compact /> : p.last ? nightLabel(p.last.date) : "No nights yet"}</span>
                </div>
              </div>
              <div className="hidden xl:contents">
              <span className="min-w-0">
                <span className="flex items-center gap-2">
                  <span className="truncate font-semibold">{p.name}</span>
                  <KindChip kind={p.kind} />
                </span>
                <span className="block truncate text-[0.8rem] text-muted">{p.kind === "sim" ? `${p.age} · ${p.line}` : p.line}</span>
              </span>
              <span>
                <TierLabel {...tierOfStatus(p.status)} size="sm" testid="status-pill" status={p.status.key} />
              </span>
              <span className="truncate text-[0.9rem] text-ink-2">{p.status.reason ?? (p.status.key === "nodata" ? "No night from her band in over a day" : p.last ? "Every signal inside her usual range" : "Waiting for her first nights")}</span>
              <span className="text-[0.82rem] text-muted">
                {isSilent(p.last, p.kind, now) ? <NoNight last={p.last} kind={p.kind} now={now} compact /> : p.last ? nightLabel(p.last.date) : "No nights yet"}
                {p.lastSync ? <span className="block whitespace-nowrap text-[0.72rem]" data-testid="last-sync">API checked {ago(p.lastSync.at, now)}</span> : null}
                <span className="block">
                  <BandStatus device={p.device} now={now} kind={p.kind} />
                </span>
              </span>
              <Spark week={p.week} />
              <span className="relative z-10 flex justify-end">{p.kind === "real" ? <SyncButton id={p.id} /> : null}</span>
              </div>
            </li>
          ))}
        </ul>
      </Card>
    </main>
  );
}
