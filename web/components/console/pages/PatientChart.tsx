"use client";

// A patient's chart: Overview (flags with actions and the engine's work, her nights, what she
// shared), Signal (raw-PPG pipeline), Timeline (everything that happened) and Check-ins.

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { nightLabel } from "@/components/app/common";
import { HeroChart } from "@/components/care/HeroChart";
import { BandSaw } from "@/components/console/BandSaw";
import { BandStatus, NoNight } from "@/components/console/Band";
import { CheckinList } from "@/components/console/CheckinList";
import { FlagCard } from "@/components/console/FlagCard";
import { SignalTab } from "@/components/console/SignalTab";
import { SyncButton } from "@/components/console/Sync";
import { Tiles } from "@/components/console/Tiles";
import { Conversation } from "@/components/console/Conversation";
import { Timeline } from "@/components/console/Timeline";
import { KindChip, TierLabel, tierOfStatus } from "@/components/console/ui";
import { MoodFace } from "@/components/her/Daily";
import { PageSkeleton } from "@/components/ui/Skeleton";
import { useApi } from "@/lib/client/api";
import type { PatientDetail } from "@/lib/client/types";
import { DAY_MS } from "@/lib/config";
import { daysPostpartum, fmtShortDate, fmtTime } from "@/lib/format";
import { useIndex } from "@/lib/hooks";
import { useNow } from "@/lib/client/now";

const TABS = ["overview", "signal", "timeline", "checkins"] as const;
type Tab = (typeof TABS)[number];

function Chart() {
  const { id } = useParams<{ id: string }>();
  const q = useSearchParams();
  const focus = Number(q.get("flag")) || null;
  const [tab, setTab] = useState<Tab>((q.get("tab") as Tab) || "overview");
  const { data, error, reload } = useApi<PatientDetail>(`/api/patients/${id}`);
  const { data: index } = useIndex();
  const now = useNow();
  const asPatient = useMemo(() => (data ? { nights: data.nights, source: data.patient.kind === "real" ? ("real" as const) : ("simulated" as const) } : null), [data]);
  if (error) return <main className="p-10 text-muted">{error.message}</main>;
  if (!data || !asPatient) return <PageSkeleton />;
  const p = data.patient;
  const open = data.flags.filter((f) => f.status !== "resolved");
  const closed = data.flags.filter((f) => f.status === "resolved").slice(0, 5);
  const last = data.nights[data.nights.length - 1] ?? null;
  const end = (last?.t ?? now) + 1.5 * DAY_MS;
  const day = daysPostpartum(p.delivered, now);
  const shared = data.events.filter((e) => e.type === "mood" || (e.type === "reading" && !e.data?.checkin)).slice(0, 8);
  const nightOf = (date: string | null) => (date ? data.nights.find((n) => n.date === date) ?? null : null);
  const ckOf = (cid: number | null) => (cid ? data.checkins.find((c) => c.id === cid) ?? null : null);
  const routingOf = (fid: number) => data.events.find((e) => e.type === "routed" && e.data?.flag === fid)?.data ?? null;
  return (
    <main className="mx-auto max-w-[1180px] px-5 pb-16 pt-6 sm:px-8" data-testid="patient-chart" data-status={p.status.key}>
      <Link href="/care/patients" className="text-[0.85rem] font-medium text-muted no-underline hover:text-ink">
        ‹ Patients
      </Link>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <h1 className="text-[1.9rem] font-semibold tracking-tight" data-testid="patient-name">
              {p.name}
            </h1>
            <KindChip kind={p.kind} />
            {/* her state is a label beside her name, not a button in the action row */}
            <TierLabel {...tierOfStatus(p.status)} size="lg" testid="status-pill" status={p.status.key} />
          </div>
          <div className="mt-0.5 text-[0.9rem] text-muted">
            {p.kind === "sim" ? `${p.age} · ${p.line}${day !== null && day >= 0 ? ` · day ${day} after birth` : ""}` : p.line}
            {last ? ` · latest: ${nightLabel(last.date).replace("Night", "night")} · ${p.nights} nights` : ""}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <NoNight last={last ? { date: last.date, t: last.t } : null} kind={p.kind} now={now} />
            {!p.reachable ? (
              <span className="inline-flex items-center whitespace-nowrap rounded-full bg-[#f8ecd6] px-2 py-0.5 text-[0.75rem] font-semibold text-[#7a5418]" data-testid="not-reachable" title="No push subscription or ntfy topic on her phone">
                Check-ins can&apos;t reach her phone
              </span>
            ) : null}
            <BandStatus device={p.device} now={now} kind={p.kind} />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a href={`/api/patients/${p.id}/export`} className="inline-flex h-9 items-center whitespace-nowrap rounded-full bg-white px-3.5 text-[0.85rem] font-medium text-ink-2 no-underline ring-1 ring-[#5d2d4c]/[0.08] hover:text-ink" data-testid="export-csv" download>
            Export nights
          </a>
          {p.kind === "real" ? <SyncButton id={p.id} label /> : null}
        </div>
      </div>
      <div className="mt-5 flex gap-1 overflow-x-auto border-b border-[#5d2d4c]/[0.07]" role="tablist">
        {TABS.map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`-mb-px shrink-0 cursor-pointer whitespace-nowrap border-b-2 px-2.5 py-2 sm:px-3 text-[0.92rem] font-medium ${tab === t ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink"}`} data-testid={`chart-tab-${t}`}>
            {t === "overview" ? "Overview" : t === "signal" ? "Signal" : t === "timeline" ? "Timeline" : `Check-ins${data.checkins.length ? ` · ${data.checkins.length}` : ""}`}
          </button>
        ))}
      </div>

      {tab === "overview" ? (
        <div className="mt-5 space-y-5">
          <BandSaw nights={data.nights} />
          {open.map((f) => (
            <FlagCard key={f.id} flag={f} night={nightOf(f.nightDate)} checkin={ckOf(f.checkinId)} routing={routingOf(f.id)} threshold={index?.pulse_threshold} highlight={focus === f.id} onChange={reload} />
          ))}
          {!open.length ? (
            <div className="rounded-[18px] bg-[#e6efe9] px-5 py-4 text-[0.95rem] text-[#3f6b55]" data-testid="no-open-flags">
              Nothing open. {last ? `Her latest night: ${last.result?.headline.toLowerCase()}.` : ""}
            </div>
          ) : null}
          <section className="card-night px-5 pb-3 pt-4">
            <div className="mb-1 flex items-baseline justify-between">
              <div className="text-[0.92rem] font-medium text-white/85">Her nights vs her usual</div>
              <div className="text-[0.74rem] text-white/40">{p.kind === "real" ? "Real Sensor Bio band" : "Simulated"} · nightly</div>
            </div>
            <HeroChart patient={asPatient} t={last?.t ?? now} start={end - 15 * DAY_MS} end={end} height={280} />
          </section>
          <Tiles nights={data.nights} threshold={index?.pulse_threshold} />
          <Conversation patientId={p.id} events={data.events} onSent={reload} reachable={p.reachable} />
          {shared.length ? (
            <section className="rounded-[18px] bg-white p-5 ring-1 ring-[#5d2d4c]/[0.06]" data-testid="her-shared">
              <div className="text-[0.75rem] font-semibold uppercase tracking-[0.06em] text-muted">From her phone</div>
              <ul className="mt-2 space-y-1.5">
                {shared.map((e) => (
                  <li key={e.id} className="flex items-center gap-3 text-[0.9rem]">
                    <span className="tnum w-[110px] shrink-0 text-[0.8rem] text-muted">
                      {fmtShortDate(e.t)} {fmtTime(e.t)}
                    </span>
                    {e.type === "mood" ? <MoodFace v={Number(e.data?.value)} size={20} /> : e.type === "message" ? <span>“{String(e.data?.text)}”</span> : <span className="tnum">Logged {String(e.data?.systolic)}/{String(e.data?.diastolic)}</span>}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {closed.length ? (
            <section>
              <div className="mb-2 text-[0.75rem] font-semibold uppercase tracking-[0.06em] text-muted">Recently closed</div>
              <div className="space-y-3">
                {closed.map((f) => (
                  <FlagCard key={f.id} flag={f} night={nightOf(f.nightDate)} checkin={ckOf(f.checkinId)} routing={routingOf(f.id)} threshold={index?.pulse_threshold} highlight={focus === f.id} onChange={reload} />
                ))}
              </div>
            </section>
          ) : null}
        </div>
      ) : tab === "signal" ? (
        <div className="mt-5">
          <SignalTab patientId={p.id} nights={data.nights} kind={p.kind} />
        </div>
      ) : tab === "timeline" ? (
        <div className="mt-5">
          <Timeline events={data.events} nights={data.nights} />
        </div>
      ) : (
        <div className="mt-5">
          <CheckinList
            checkins={data.checkins}
            onMessage={() => {
              setTab("overview");
              setTimeout(() => document.getElementById("conversation")?.scrollIntoView({ behavior: "smooth" }), 60);
            }}
          />
        </div>
      )}
    </main>
  );
}

export function PatientChart() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Chart />
    </Suspense>
  );
}
