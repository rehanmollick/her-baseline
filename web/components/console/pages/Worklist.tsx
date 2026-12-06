"use client";

// The worklist: every open flag, most urgent first. New, acknowledged, called, resolved.

import Link from "next/link";
import { useState } from "react";
import { ago, Card, Empty, flagKindWord, FlagStatus, flagTone, KindChip, RowsSkeleton } from "@/components/console/ui";
import { api, useApi } from "@/lib/client/api";
import { toast } from "@/lib/client/toast";
import type { FlagView, Session } from "@/lib/client/types";

type Tab = "open" | "mine" | "all";

export function Worklist() {
  const [tab, setTab] = useState<Tab>("open");
  const [kind, setKind] = useState<"all" | "routed" | "checkin" | "watch">("all");
  const url = tab === "all" ? "/api/flags?status=all" : tab === "mine" ? "/api/flags?mine=1" : "/api/flags";
  const { data, loading, reload } = useApi<{ flags: FlagView[]; response: { routed: number; acknowledged: number; median_minutes: number | null } }>(url);
  const { data: sess } = useApi<{ clinician: Session | null }>("/api/session", { live: false });
  const rows = (data?.flags ?? []).filter((f) => kind === "all" || f.kind === kind);
  const counts = { routed: 0, checkin: 0, watch: 0 } as Record<string, number>;
  for (const f of data?.flags ?? []) counts[f.kind]++;
  return (
    <main className="mx-auto max-w-[1180px] px-5 pb-16 pt-7 sm:px-8" data-testid="worklist">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[1.6rem] font-semibold tracking-tight">Worklist</h1>
          <p className="mt-0.5 text-[0.92rem] text-muted">Flags from the engine and from her answers. Most urgent first.</p>
          {data?.response.routed ? (
            <p className="tnum mt-1 text-[0.85rem] text-ink-2" data-testid="response-time">
              Last 7 days: {data.response.routed} needed a call
              {data.response.median_minutes !== null ? ` · median ${data.response.median_minutes < 60 ? `${Math.round(data.response.median_minutes)} min` : `${(data.response.median_minutes / 60).toFixed(1)} h`} to acknowledge` : " · none acknowledged yet"}
            </p>
          ) : null}
        </div>
        <div className="flex rounded-full bg-black/[0.05] p-1 text-[0.88rem]" role="tablist">
          {(["open", "mine", "all"] as const).map((t) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`cursor-pointer rounded-full px-3.5 py-1.5 font-medium ${tab === t ? "bg-white text-ink shadow-sm" : "text-muted"}`} data-testid={`tab-${t}`}>
              {t === "open" ? "Open" : t === "mine" ? "Assigned to me" : "All, with resolved"}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-5 flex flex-wrap gap-2 text-[0.85rem]">
        {(["all", "routed", "checkin", "watch"] as const).map((k) => (
          <button key={k} type="button" onClick={() => setKind(k)} className={`cursor-pointer rounded-full px-3 py-1 font-medium ring-1 ${kind === k ? "bg-ink text-white ring-ink" : "bg-white text-ink-2 ring-black/[0.08]"}`} data-testid={`filter-${k}`}>
            {k === "all" ? "All kinds" : k === "routed" ? `Needs a call · ${counts.routed}` : k === "checkin" ? `Check-ins · ${counts.checkin}` : `Watches · ${counts.watch}`}
          </button>
        ))}
      </div>
      <Card className="mt-4 overflow-hidden">
        <div className="hidden grid-cols-[minmax(190px,1.3fr)_minmax(0,2fr)_100px_150px_110px_80px] gap-4 border-b border-black/[0.06] px-5 py-2.5 text-[0.72rem] font-semibold uppercase tracking-[0.06em] text-muted xl:grid">
          <span>Patient</span>
          <span>Why</span>
          <span>Kind</span>
          <span>Status</span>
          <span>Assigned</span>
          <span className="text-right">Opened</span>
        </div>
        {loading && !data ? <RowsSkeleton /> : null}
        {data && !rows.length ? <Empty title={tab === "mine" ? "Nothing assigned to you" : "Nothing open"} sub="New flags appear here the moment a night is ingested." /> : null}
        <ul className="divide-y divide-black/[0.05]">
          {rows.map((f) => (
            <li key={f.id} className="group relative px-5 py-3.5 hover:bg-black/[0.015] xl:grid xl:gap-x-4 xl:grid-cols-[minmax(190px,1.3fr)_minmax(0,2fr)_100px_150px_110px_80px] xl:items-center" data-testid={`flag-${f.id}`} data-patient={f.patient} data-kind={f.kind} data-status={f.status}>
              <Link href={`/care/patients/${f.patient}?flag=${f.id}`} className="absolute inset-0" aria-label={`Open ${f.patientName}`} />
              <div className="flex min-w-0 flex-col gap-1 xl:hidden">
                <div className="flex items-center gap-2.5">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: f.status === "resolved" ? "#d9d6ce" : flagTone(f) }} />
                  <span className="truncate font-semibold">{f.patientName}</span>
                  <KindChip kind={f.patientKind} />
                  <span className="ml-auto shrink-0 text-[0.85rem] font-medium" style={{ color: flagTone(f) }}>
                    {flagKindWord(f)}
                  </span>
                  <FlagStatus s={f.status} />
                </div>
                <div className="flex items-baseline gap-3 pl-5 text-[0.88rem]">
                  <span className="min-w-0 flex-1 truncate text-ink-2">{f.overdue ? <Overdue /> : null}{f.reason}</span>
                  <span className="shrink-0 text-[0.8rem] text-muted">
                    {f.assigneeName ?? "Unassigned"} · {ago(f.openedAt)}
                  </span>
                </div>
              </div>
              <div className="hidden xl:contents">
              <span className="flex min-w-0 items-center gap-2.5">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: f.status === "resolved" ? "#d9d6ce" : flagTone(f) }} />
                <span className="truncate font-semibold">{f.patientName}</span>
                <KindChip kind={f.patientKind} />
              </span>
              <span className="truncate text-[0.92rem] text-ink-2" data-testid="flag-reason">
                {f.overdue ? <Overdue /> : null}
                {f.reason}
                {f.status === "resolved" && f.resolution ? <span className="text-muted"> · {f.resolution}</span> : null}
              </span>
              <span className="text-[0.88rem] font-medium" style={{ color: flagTone(f) }}>
                {flagKindWord(f)}
              </span>
              <span className="relative z-10 flex items-center gap-2">
                <FlagStatus s={f.status} />
                {f.status === "new" ? (
                  <button
                    type="button"
                    className="cursor-pointer rounded-full px-2 py-0.5 text-[0.75rem] font-semibold text-[#5b54d6] opacity-0 hover:bg-[#eeedfb] group-hover:opacity-100"
                    onClick={async () => {
                      await api(`/api/flags/${f.id}`, { body: { action: "acknowledge" } }).catch((e: Error) => toast(`Not saved: ${e.message}`, { tone: "alert" }));
                      reload();
                    }}
                    data-testid="quick-ack"
                  >
                    Ack
                  </button>
                ) : null}
              </span>
              <span className="truncate text-[0.85rem] text-muted">{f.assigneeName ? (f.assignee === sess?.clinician?.id ? "You" : f.assigneeName) : "Unassigned"}</span>
              <span className="tnum text-[0.85rem] text-muted xl:text-right">{ago(f.openedAt)}</span>
              </div>
            </li>
          ))}
        </ul>
      </Card>
    </main>
  );
}

function Overdue() {
  return (
    <span className="mr-2 inline-flex h-5 items-center rounded-md bg-[#fce4e5] px-1.5 align-[1px] text-[0.68rem] font-bold uppercase tracking-wide text-[#b4232b]" data-testid="overdue">
      No answer
    </span>
  );
}
