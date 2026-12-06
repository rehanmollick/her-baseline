"use client";

// The worklist: every open flag, most urgent first. New, acknowledged, called, resolved.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import {
  ago,
  Card,
  Empty,
  flagKindWord,
  FlagStatus,
  flagTone,
  KindChip,
  RowsSkeleton,
} from "@/components/console/ui";
import { api, useApi } from "@/lib/client/api";
import { useNow } from "@/lib/client/now";
import { toast } from "@/lib/client/toast";
import { fmtShortDate, fmtTime } from "@/lib/format";
import type { FlagView, Session } from "@/lib/client/types";

type Tab = "open" | "mine" | "all";

export function Worklist() {
  const [tab, setTab] = useState<Tab>("open");
  const [kind, setKind] = useState<"all" | "routed" | "checkin" | "watch">(
    "all",
  );
  const url =
    tab === "all"
      ? "/api/flags?status=all"
      : tab === "mine"
        ? "/api/flags?mine=1"
        : "/api/flags";
  const { data, loading, reload } = useApi<{
    flags: FlagView[];
    response: {
      routed: number;
      acknowledged: number;
      median_minutes: number | null;
    };
    silent: {
      id: string;
      name: string;
      kind: string;
      lastNight: number | null;
    }[];
    sync: { failing: boolean; since: number | null; error: string | null };
    messages: { patient: string; name: string; text: string; t: number }[];
    careLine: boolean;
  }>(url);
  const { data: sess } = useApi<{ clinician: Session | null }>("/api/session", {
    live: false,
  });
  const rows = (data?.flags ?? []).filter(
    (f) => kind === "all" || f.kind === kind,
  );
  const router = useRouter();
  const now = useNow();
  // what changed since this nurse last looked (kept in this browser). The time is written when she
  // leaves (page hidden or unloaded, or the worklist unmounts), so it stays put while she is here.
  const seenKey = sess?.clinician
    ? `hb-worklist-seen-${sess.clinician.id}`
    : null;
  const seenRaw = useSyncExternalStore(
    () => () => undefined,
    () => (seenKey ? localStorage.getItem(seenKey) : null),
    () => null,
  );
  const seenAt = seenRaw ? Number(seenRaw) : null;
  useEffect(() => {
    if (!seenKey) return;
    const since = Date.now();
    const mark = () => localStorage.setItem(seenKey, String(Date.now()));
    const onHide = () => document.visibilityState === "hidden" && mark();
    window.addEventListener("pagehide", mark);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("pagehide", mark);
      document.removeEventListener("visibilitychange", onHide);
      if (Date.now() - since > 1000) mark(); // not an instant remount
    };
  }, [seenKey]);
  // keyboard triage: j/k move, Enter opens, a acknowledges
  // the cursor follows the flag, not the position: acknowledging re-sorts the list
  const [curId, setCurId] = useState<number | null>(null);
  const cur = rows.findIndex((f) => f.id === curId);
  useEffect(() => {
    const setCur = (fn: (c: number) => number) => {
      const i = fn(cur);
      if (rows[i]) setCurId(rows[i].id);
    };
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))
      )
        return;
      // Enter on a focused button or link does what that control does, not open the selected row
      if (e.key === "Enter" && el?.closest("button, a, [role=tab]")) return;
      if (e.key === "j" || e.key === "ArrowDown")
        setCur((c) => Math.min(rows.length - 1, c + 1));
      else if (e.key === "k" || e.key === "ArrowUp")
        setCur((c) => Math.max(0, c - 1));
      else if (e.key === "Enter" && rows[cur])
        router.push(`/care/patients/${rows[cur].patient}?flag=${rows[cur].id}`);
      else if (e.key === "a" && rows[cur]?.status === "new")
        void api(`/api/flags/${rows[cur].id}`, {
          body: { action: "acknowledge" },
        }).then(reload, (err: Error) =>
          toast(`Not saved: ${err.message}`, { tone: "alert" }),
        );
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [rows, cur, router, reload]);
  useEffect(() => {
    if (cur >= 0)
      document
        .querySelector(`[data-row="${cur}"]`)
        ?.scrollIntoView({ block: "nearest" });
  }, [cur]);
  const counts = { routed: 0, checkin: 0, watch: 0 } as Record<string, number>;
  for (const f of data?.flags ?? []) counts[f.kind]++;
  return (
    <main
      className="mx-auto max-w-[1180px] px-5 pb-16 pt-7 sm:px-8"
      data-testid="worklist"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[1.6rem] font-semibold tracking-tight">
            Worklist
          </h1>
          <p className="mt-0.5 text-[0.92rem] text-muted">
            Flags from the engine and from her answers. Most urgent first.
          </p>
          <p
            className="mt-1 hidden text-[0.78rem] text-muted xl:block"
            data-testid="keys"
          >
            <Kbd>j</Kbd> <Kbd>k</Kbd> move · <Kbd>Enter</Kbd> open ·{" "}
            <Kbd>a</Kbd> acknowledge
          </p>
          {data?.response.routed ? (
            <p
              className="tnum mt-1 text-[0.85rem] text-ink-2"
              data-testid="response-time"
            >
              Last 7 days: {data.response.routed} needed a call
              {data.response.median_minutes !== null
                ? ` · median ${data.response.median_minutes < 60 ? `${Math.round(data.response.median_minutes)} min` : `${(data.response.median_minutes / 60).toFixed(1)} h`} to acknowledge`
                : " · none acknowledged yet"}
            </p>
          ) : null}
        </div>
        <div
          className="flex rounded-full bg-black/[0.05] p-1 text-[0.88rem]"
          role="tablist"
        >
          {(["open", "mine", "all"] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`cursor-pointer rounded-full px-3.5 py-1.5 font-medium ${tab === t ? "bg-white text-ink shadow-sm" : "text-muted"}`}
              data-testid={`tab-${t}`}
            >
              {t === "open"
                ? "Open"
                : t === "mine"
                  ? "Assigned to me"
                  : "All, with resolved"}
            </button>
          ))}
        </div>
      </div>
      {data && !data.careLine ? (
        <div className="mt-4 rounded-[14px] bg-[#fdf3dc] px-4 py-3 text-[0.9rem] text-[#8a5a00]" data-testid="no-care-line-banner">
          <span className="font-semibold">Mothers&apos; Call buttons can&apos;t reach the clinic:</span> no care line is set, so they can only offer 911.{" "}
          <Link href="/care/system" className="font-semibold text-[#8a5a00] underline">
            Add it on System
          </Link>
        </div>
      ) : null}
      {data?.sync.failing ? (
        <div
          className="mt-4 rounded-[14px] bg-[#fce4e5] px-4 py-3 text-[0.9rem] text-[#8f1d24]"
          role="alert"
          data-testid="sync-failing"
        >
          <span className="font-semibold">Sensor Bio sync is failing</span>
          {data.sync.since
            ? ` since ${fmtShortDate(data.sync.since)} ${fmtTime(data.sync.since)}`
            : ""}
          {data.sync.error ? ` (${data.sync.error})` : ""}. Real bands&apos; new
          nights are not arriving, so their quiet is not real.{" "}
          <Link
            href="/care/system"
            className="font-semibold text-[#8f1d24] underline"
          >
            System
          </Link>
        </div>
      ) : null}
      <div className="mt-5 flex flex-wrap gap-2 text-[0.85rem]">
        {(["all", "routed", "checkin", "watch"] as const).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setKind(k)}
            className={`cursor-pointer rounded-full px-3 py-1 font-medium ring-1 ${kind === k ? "bg-ink text-white ring-ink" : "bg-white text-ink-2 ring-black/[0.08]"}`}
            data-testid={`filter-${k}`}
          >
            {k === "all"
              ? "All kinds"
              : k === "routed"
                ? `Needs a call · ${counts.routed}`
                : k === "checkin"
                  ? `Check-ins · ${counts.checkin}`
                  : `Watches · ${counts.watch}`}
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
        {data && !rows.length ? (
          <Empty
            title={tab === "mine" ? "Nothing assigned to you" : "Nothing open"}
            sub="New flags appear here the moment a night is ingested."
          />
        ) : null}
        <ul className="divide-y divide-black/[0.05]">
          {rows.map((f, i) => (
            <li
              key={f.id}
              data-row={i}
              data-current={i === cur || undefined}
              data-urgent={
                (f.kind === "routed" &&
                  f.status === "new" &&
                  (f.urgency === "now" || f.urgency === "emergency")) ||
                undefined
              }
              className="group relative px-5 py-3.5 hover:bg-black/[0.015] data-[urgent]:bg-[#fef2f2] data-[urgent]:shadow-[inset_4px_0_0_#cf3238] data-[current]:bg-[#5b54d6]/[0.06] data-[current]:shadow-[inset_3px_0_0_#5b54d6] xl:grid xl:gap-x-4 xl:grid-cols-[minmax(190px,1.3fr)_minmax(0,2fr)_100px_150px_110px_80px] xl:items-center"
              data-testid={`flag-${f.id}`}
              data-patient={f.patient}
              data-kind={f.kind}
              data-status={f.status}
            >
              <Link
                href={`/care/patients/${f.patient}?flag=${f.id}`}
                className="absolute inset-0"
                aria-label={`Open ${f.patientName}`}
              />
              <div className="flex min-w-0 flex-col gap-1 xl:hidden">
                <div className="flex items-center gap-2.5">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{
                      background:
                        f.status === "resolved" ? "#d9d6ce" : flagTone(f),
                    }}
                  />
                  <span className="truncate font-semibold">
                    {f.patientName}
                  </span>
                  <KindChip kind={f.patientKind} />
                  <span
                    className="ml-auto shrink-0 text-[0.85rem] font-medium"
                    style={{ color: flagTone(f) }}
                  >
                    {flagKindWord(f)}
                  </span>
                  <FlagStatus s={f.status} />
                  {seenAt && f.updatedAt > seenAt && f.status !== "resolved" ? (
                    <Changed />
                  ) : null}
                </div>
                <div className="pl-5 text-[0.88rem] leading-snug">
                  <span className="line-clamp-2 text-ink-2">
                    {f.overdue ? <Overdue /> : null}
                    {f.reason}
                  </span>
                  <span className="mt-0.5 block text-[0.8rem] text-muted">
                    {f.assigneeName ?? "Unassigned"} · {ago(f.openedAt)}
                  </span>
                </div>
              </div>
              <div className="hidden xl:contents">
                <span className="flex min-w-0 items-center gap-2.5">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{
                      background:
                        f.status === "resolved" ? "#d9d6ce" : flagTone(f),
                    }}
                  />
                  <span className="truncate font-semibold">
                    {f.patientName}
                  </span>
                  <KindChip kind={f.patientKind} />
                </span>
                <span
                  className="truncate text-[0.92rem] text-ink-2"
                  data-testid="flag-reason"
                >
                  {f.overdue ? <Overdue /> : null}
                  {f.reason}
                  {f.status === "resolved" && f.resolution ? (
                    <span className="text-muted"> · {f.resolution}</span>
                  ) : null}
                </span>
                <span
                  className="text-[0.88rem] font-medium"
                  style={{ color: flagTone(f) }}
                >
                  {flagKindWord(f)}
                </span>
                <span className="relative z-10 flex items-center gap-2">
                  <FlagStatus s={f.status} />
                  {seenAt && f.updatedAt > seenAt && f.status !== "resolved" ? (
                    <Changed />
                  ) : null}
                  {f.status === "new" ? (
                    <button
                      type="button"
                      className="cursor-pointer rounded-full px-2 py-0.5 text-[0.75rem] font-semibold text-[#5b54d6] opacity-0 hover:bg-[#eeedfb] group-hover:opacity-100"
                      onClick={async () => {
                        await api(`/api/flags/${f.id}`, {
                          body: { action: "acknowledge" },
                        }).catch((e: Error) =>
                          toast(`Not saved: ${e.message}`, { tone: "alert" }),
                        );
                        reload();
                      }}
                      data-testid="quick-ack"
                    >
                      Ack
                    </button>
                  ) : null}
                </span>
                {f.assigneeName ||
                f.status === "resolved" ||
                !sess?.clinician ? (
                  <span className="truncate text-[0.85rem] text-muted">
                    {f.assigneeName
                      ? f.assignee === sess?.clinician?.id
                        ? "You"
                        : f.assigneeName
                      : "Unassigned"}
                  </span>
                ) : (
                  // one click to take it, without opening the chart
                  <button
                    type="button"
                    className="relative z-10 w-fit cursor-pointer rounded-full px-2.5 py-1 text-[0.82rem] font-medium text-[#5b54d6] ring-1 ring-[#5b54d6]/30 hover:bg-[#5b54d6]/[0.06]"
                    data-testid={`take-${f.id}`}
                    onClick={async () => {
                      await api(`/api/flags/${f.id}`, {
                        body: { action: "assign", to: sess.clinician!.id },
                      }).catch((e: Error) =>
                        toast(`Not saved: ${e.message}`, { tone: "alert" }),
                      );
                      reload();
                    }}
                  >
                    Assign to me
                  </button>
                )}
                <span className="tnum text-[0.85rem] text-muted xl:text-right">
                  {ago(f.openedAt)}
                </span>
              </div>
            </li>
          ))}
        </ul>
      </Card>
      {data?.messages.length ? (
        <section className="mt-4 rounded-[16px] bg-white px-5 py-3.5 ring-1 ring-black/[0.06]" data-testid="unread-messages">
          <h2 className="text-[0.92rem] font-semibold">Messages waiting for a reply · {data.messages.length}</h2>
          <ul className="mt-2 divide-y divide-black/[0.05]">
            {data.messages.map((m) => (
              <li key={m.patient}>
                <Link href={`/care/patients/${m.patient}#conversation`} className="flex items-baseline gap-3 py-2 text-[0.9rem] no-underline hover:bg-black/[0.015]" data-testid={`unread-${m.patient}`}>
                  <span className="w-20 shrink-0 font-semibold text-ink">{m.name}</span>
                  <span className="min-w-0 flex-1 truncate text-ink-2">“{m.text}”</span>
                  <span className="tnum shrink-0 text-[0.8rem] text-muted">{now ? ago(m.t, now) : ""}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {data?.silent.length ? (
        <section
          className="mt-4 rounded-[16px] bg-white px-5 py-3.5 ring-1 ring-black/[0.06]"
          data-testid="silent"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-[0.92rem] font-semibold">
              No night in over a day · {data.silent.length}
            </h2>
            <span className="text-[0.78rem] text-muted">
              Band off, not worn or not syncing. No data is not a quiet night.
            </span>
          </div>
          <ul className="mt-2 flex flex-wrap gap-2 text-[0.85rem]">
            {data.silent.map((p) => (
              <li key={p.id}>
                <Link
                  href={`/care/patients/${p.id}`}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#f6f5f1] px-3 py-1 text-ink no-underline hover:bg-black/[0.06]"
                  data-testid={`silent-${p.id}`}
                >
                  <span className="font-medium">{p.name}</span>
                  <span className="tnum text-muted">
                    {!p.lastNight
                      ? "never"
                      : now
                        ? `${Math.max(1, Math.floor((now - p.lastNight) / 86400_000))} d`
                        : ""}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </main>
  );
}

function Overdue() {
  return (
    <span
      className="mr-2 inline-flex h-5 items-center rounded-md bg-[#fce4e5] px-1.5 align-[1px] text-[0.68rem] font-bold uppercase tracking-wide text-[#b4232b]"
      data-testid="overdue"
    >
      No answer
    </span>
  );
}

function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="rounded border border-black/15 bg-white px-1 font-sans text-[0.72rem] text-ink-2">
      {children}
    </kbd>
  );
}

function Changed() {
  return (
    <span
      className="ml-1.5 inline-flex items-center gap-1 whitespace-nowrap text-[0.72rem] font-semibold text-[#5b54d6]"
      data-testid="changed"
      title="Changed since you last looked"
    >
      <span className="h-1.5 w-1.5 rounded-full bg-[#5b54d6]" />
      changed
    </span>
  );
}
