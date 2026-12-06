"use client";

// The worklist: every open flag, most urgent first. New, acknowledged, called, resolved.

import Link from "next/link";
import { useState } from "react";
import { ago, Card, Empty, flagKindWord, FlagStatus, flagTone, KindChip, RowsSkeleton } from "@/components/console/ui";
import { api, useApi } from "@/lib/client/api";
import type { FlagView, Session } from "@/lib/client/types";

type Tab = "open" | "mine" | "all";

export function Worklist() {
  const [tab, setTab] = useState<Tab>("open");
  const [kind, setKind] = useState<"all" | "routed" | "checkin" | "watch">("all");
  const url = tab === "all" ? "/api/flags?status=all" : tab === "mine" ? "/api/flags?mine=1" : "/api/flags";
  const { data, loading, reload } = useApi<{ flags: FlagView[] }>(url);
  const { data: sess } = useApi<{ session: Session }>("/api/session", { live: false });
  const rows = (data?.flags ?? []).filter((f) => kind === "all" || f.kind === kind);
  const counts = { routed: 0, checkin: 0, watch: 0 } as Record<string, number>;
  for (const f of data?.flags ?? []) counts[f.kind]++;
  return (
    <main className="mx-auto max-w-[1180px] px-5 pb-16 pt-7 sm:px-8" data-testid="worklist">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[1.6rem] font-semibold tracking-tight">Worklist</h1>
          <p className="mt-0.5 text-[0.92rem] text-muted">Flags from the engine and from her answers. Most urgent first.</p>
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
        <div className="hidden grid-cols-[minmax(0,1.3fr)_minmax(0,2fr)_120px_130px_120px_90px] gap-4 border-b border-black/[0.06] px-5 py-2.5 text-[0.72rem] font-semibold uppercase tracking-[0.06em] text-muted lg:grid">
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
            <li key={f.id} className="group relative grid grid-cols-1 gap-x-4 gap-y-1.5 px-5 py-3.5 hover:bg-black/[0.015] lg:grid-cols-[minmax(0,1.3fr)_minmax(0,2fr)_120px_130px_120px_90px] lg:items-center" data-testid={`flag-${f.id}`} data-patient={f.patient} data-kind={f.kind} data-status={f.status}>
              <Link href={`/care/patients/${f.patient}?flag=${f.id}`} className="absolute inset-0" aria-label={`Open ${f.patientName}`} />
              <span className="flex min-w-0 items-center gap-2.5">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: f.status === "resolved" ? "#d9d6ce" : flagTone(f) }} />
                <span className="truncate font-semibold">{f.patientName}</span>
                <KindChip kind={f.patientKind} />
              </span>
              <span className="truncate text-[0.92rem] text-ink-2" data-testid="flag-reason">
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
                      await api(`/api/flags/${f.id}`, { body: { action: "acknowledge" } });
                      reload();
                    }}
                    data-testid="quick-ack"
                  >
                    Ack
                  </button>
                ) : null}
              </span>
              <span className="truncate text-[0.85rem] text-muted">{f.assigneeName ? (f.assignee === sess?.session.id ? "You" : f.assigneeName) : "Unassigned"}</span>
              <span className="tnum text-[0.85rem] text-muted lg:text-right">{ago(f.openedAt)}</span>
            </li>
          ))}
        </ul>
      </Card>
    </main>
  );
}
