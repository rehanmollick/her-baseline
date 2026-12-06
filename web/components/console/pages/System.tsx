"use client";

// System: the pipeline's own health. Engine worker, Sensor Bio sync runs, what has been ingested.

import { Card, Empty, RowsSkeleton } from "@/components/console/ui";
import { ago } from "@/components/console/ui";
import { SyncAllButton } from "@/components/console/Sync";
import { useState } from "react";
import { api, useApi } from "@/lib/client/api";
import { toast } from "@/lib/client/toast";
import { useNow } from "@/lib/client/now";

interface Sys {
  engine: { ok: boolean; ms: number };
  schedule_hours: number;
  next_sync_at: number | null;
  counts: Record<string, number>;
  ingests: { source: string; nights: number; last: number }[];
  syncs: {
    patient_id: string;
    trigger: string;
    started_at: number;
    finished_at: number | null;
    ok: number | null;
    nights: number | null;
    new_nights: number | null;
    api_calls: number | null;
    error: string | null;
    api: string | null;
  }[];
  notifications: {
    t: number;
    patient: string;
    via: string;
    title: string;
    ok: boolean;
  }[];
}

function Stat({ v, label, ok }: { v: string; label: string; ok?: boolean }) {
  return (
    <div>
      <div className="tnum flex items-center gap-2 text-[1.4rem] font-semibold leading-none">
        {ok !== undefined ? (
          <span
            className={`h-2.5 w-2.5 rounded-full ${ok ? "bg-[#6e9b84]" : "bg-[#a53b43]"}`}
          />
        ) : null}
        {v}
      </div>
      <div className="mt-1 text-[0.78rem] text-muted">{label}</div>
    </div>
  );
}

export function System() {
  const { data, loading } = useApi<Sys>("/api/system");
  const now = useNow();
  return (
    <main
      className="mx-auto max-w-[1180px] px-5 pb-16 pt-7 sm:px-8"
      data-testid="system"
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[1.6rem] font-semibold tracking-tight">System</h1>
          <p className="mt-0.5 text-[0.92rem] text-muted">
            Every night arrives through one path, from Sensor Bio or the
            simulator, and is scored as it lands.
          </p>
        </div>
        <SyncAllButton />
      </div>
      {loading && !data ? <RowsSkeleton /> : null}
      {data ? (
        <>
          <Card
            className="mt-5 flex flex-wrap gap-x-10 gap-y-4 px-6 py-5"
            testid="system-stats"
          >
            <Stat
              v={data.engine.ok ? `${data.engine.ms} ms` : "down"}
              label="engine worker round trip"
              ok={data.engine.ok}
            />
            <Stat
              v={data.schedule_hours ? `every ${data.schedule_hours} h` : "off"}
              label={data.schedule_hours && data.next_sync_at && now ? `scheduled Sensor Bio sync · next in ${Math.max(0, Math.round((data.next_sync_at - now) / 60_000))} min` : "scheduled Sensor Bio sync"}
            />
            <Stat
              v={data.counts.nights.toLocaleString()}
              label="nights ingested"
            />
            <Stat
              v={data.counts.samples.toLocaleString()}
              label="daytime samples"
            />
            <Stat
              v={data.counts.events.toLocaleString()}
              label="timeline events"
            />
            <Stat v={String(data.counts.open_flags)} label="open flags" />
            <Stat
              v={String(data.counts.push_subscriptions)}
              label="phones with push"
            />
            <Stat
              v={String(data.counts.live_connections)}
              label="live connections"
            />
          </Card>
          <div className="mt-5 grid items-start gap-5">
            <Card className="overflow-hidden" testid="ingests">
              <div className="border-b border-[#5d2d4c]/[0.06] px-5 py-3 text-[0.8rem] font-semibold uppercase tracking-[0.06em] text-muted">
                Ingested, by source
              </div>
              <ul className="divide-y divide-[#5d2d4c]/[0.05]">
                {data.ingests.map((i) => (
                  <li
                    key={i.source}
                    className="tnum flex items-center justify-between px-5 py-3 text-[0.92rem]"
                  >
                    <span className="font-medium">
                      {i.source === "sensorbio"
                        ? "Sensor Bio API"
                        : i.source === "seed"
                          ? "First-start seed"
                          : "Simulator"}
                    </span>
                    <span className="text-muted">
                      {i.nights} nights · {ago(i.last, now)}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
            <Card className="overflow-hidden" testid="sync-runs">
              <div className="border-b border-[#5d2d4c]/[0.06] px-5 py-3 text-[0.8rem] font-semibold uppercase tracking-[0.06em] text-muted">
                Sensor Bio sync runs
              </div>
              {!data.syncs.length ? (
                <Empty
                  title="No syncs yet"
                  sub="Press Sync from Sensor Bio, or wait for the schedule."
                />
              ) : null}
              <div className="overflow-x-auto">
                <table className="tnum w-full text-[0.85rem] [&_td]:whitespace-nowrap">
                  <tbody className="divide-y divide-[#5d2d4c]/[0.05]">
                    {data.syncs.map((s, i) => (
                      <tr key={i}>
                        <td className="px-5 py-2.5 font-medium">
                          {s.patient_id}
                        </td>
                        <td className="py-2.5 pr-4 text-muted">{s.trigger}</td>
                        <td className="py-2.5 pr-4 text-muted">
                          {ago(s.started_at, now)}
                        </td>
                        <td className="py-2.5 pr-4">
                          {s.finished_at
                            ? `${((s.finished_at - s.started_at) / 1000).toFixed(1)} s`
                            : "running"}
                        </td>
                        <td className="py-2.5 pr-4">
                          {s.api_calls ?? "–"} calls
                        </td>
                        <td
                          className="py-2.5 pr-4 text-muted"
                          data-testid="sync-latency"
                        >
                          {latency(s.api)}
                        </td>
                        <td className="py-2.5 pr-4">
                          {s.new_nights ? `${s.new_nights} new` : "nothing new"}
                        </td>
                        <td className="px-5 py-2.5 text-right">
                          {s.ok === null ? (
                            ""
                          ) : s.ok ? (
                            <span className="font-semibold text-[#3f6b55]">
                              ok
                            </span>
                          ) : (
                            <span className="font-semibold text-[#a53b43]">
                              {s.error ?? "failed"}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>
          <CareLine />
          <Endpoints runs={data.syncs} />
          {data.notifications.length ? (
            <Card className="mt-5 overflow-hidden" testid="notifications-log">
              <div className="border-b border-[#5d2d4c]/[0.06] px-5 py-3 text-[0.8rem] font-semibold uppercase tracking-[0.06em] text-muted">
                Notifications sent (this process)
              </div>
              <ul className="divide-y divide-[#5d2d4c]/[0.05] text-[0.88rem]">
                {data.notifications.map((n, i) => (
                  <li key={i} className="flex justify-between px-5 py-2.5">
                    <span>
                      {n.patient} · {n.title}
                    </span>
                    <span className="text-muted">
                      {n.via} {n.ok ? "" : "(failed)"} · {ago(n.t, now)}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
        </>
      ) : null}
    </main>
  );
}

type Api = {
  p50_ms: number;
  p95_ms: number;
  http: string[];
  bytes: number;
  status: Record<string, number>;
  endpoints: Record<string, number>;
};

function parseApi(raw: string | null): Api | null {
  try {
    return raw ? (JSON.parse(raw) as Api) : null;
  } catch {
    return null;
  }
}

/** "p50 210 ms · p95 640 ms · HTTP/2" */
function latency(raw: string | null): string {
  const a = parseApi(raw);
  return a
    ? `p50 ${a.p50_ms} ms · p95 ${a.p95_ms} ms · ${a.http.join(", ")}`
    : "";
}

/** The latest pull that recorded it: how many calls each Sensor Bio endpoint took, and the status codes. */
function Endpoints({
  runs,
}: {
  runs: { patient_id: string; api: string | null }[];
}) {
  const run = runs.find((r) => parseApi(r.api));
  const a = run ? parseApi(run.api) : null;
  if (!run || !a) return null;
  const rows = Object.entries(a.endpoints).sort((x, y) => y[1] - x[1]);
  return (
    <Card className="mt-5 overflow-hidden" testid="api-endpoints">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#5d2d4c]/[0.06] px-5 py-3">
        <span className="text-[0.8rem] font-semibold uppercase tracking-[0.06em] text-muted">
          Sensor Bio API, latest pull ({run.patient_id})
        </span>
        <span className="tnum text-[0.8rem] text-muted">
          {Object.entries(a.status)
            .map(([k, v]) => `${v}× ${k}`)
            .join(" · ")}{" "}
          · {(a.bytes / 1024).toFixed(0)} KB
        </span>
      </div>
      <table className="tnum w-full text-[0.85rem]">
        <tbody className="divide-y divide-[#5d2d4c]/[0.05]">
          {rows.map(([path, n]) => (
            <tr key={path}>
              <td className="px-5 py-2 font-mono text-[0.8rem]">GET {path}</td>
              <td className="px-5 py-2 text-right">
                {n} {n === 1 ? "call" : "calls"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

/** The number her Call buttons dial. Set here by the clinic, without a redeploy. */
function CareLine() {
  const { data, reload } = useApi<{ care_line: string | null; from_env: boolean }>("/api/clinic", { live: false });
  const [v, setV] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const value = v ?? data?.care_line ?? "";
  return (
    <Card className="mt-5 px-5 py-4" testid="care-line">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-[0.8rem] font-semibold uppercase tracking-[0.06em] text-muted">Clinic care line</span>
        <span className="text-[0.8rem] text-muted">{data?.care_line ? "Her Call buttons dial this number." : "Not set: her Call buttons can only offer 911."}</span>
      </div>
      <form
        className="mt-3 flex flex-wrap gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const ok = await api("/api/clinic", { body: { care_line: value } }).then(
            () => true,
            (err: Error) => (toast(`Not saved: ${err.message}`, { tone: "alert" }), false),
          );
          setBusy(false);
          if (ok) {
            setV(null);
            reload();
            toast(value ? `Care line set to ${value}` : "Care line cleared");
          }
        }}
      >
        <input
          value={value}
          onChange={(e) => setV(e.target.value)}
          inputMode="tel"
          placeholder="e.g. +1 512 555 0100"
          aria-label="Clinic care line"
          className="h-10 min-w-0 flex-1 rounded-full bg-[#fcedf6] px-4 text-[0.92rem] outline-none focus:ring-2 focus:ring-[#8c2c64]"
          data-testid="care-line-input"
        />
        <button type="submit" disabled={busy} className="btn h-10" data-testid="care-line-save">
          Save
        </button>
      </form>
    </Card>
  );
}
