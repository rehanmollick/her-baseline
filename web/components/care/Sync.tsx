"use client";

// "Sync from Sensor Bio": pull the latest days for a real band through the API and score them now.

import { useEffect, useState } from "react";
import { useSyncs } from "@/lib/clock";
import { useIndex } from "@/lib/hooks";
import { fmtRelative } from "@/lib/format";

export function startSync(id: string): Promise<void> {
  return fetch("/api/sync", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ patient: id }) }).then(() => undefined);
}

function useNow(ms = 5000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const i = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(i);
  }, [ms]);
  return now;
}

function Icon({ spin }: { spin: boolean }) {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden className={spin ? "animate-spin" : ""}>
      <path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M12.6 1.8v2.6H10" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function SyncButton({ id, compact = false, className = "" }: { id: string; compact?: boolean; className?: string }) {
  const s = useSyncs()[id];
  const now = useNow();
  const running = Boolean(s?.running);
  if (compact) {
    return (
      <button
        type="button"
        onClick={() => startSync(id)}
        disabled={running}
        title={s?.at ? `Synced ${fmtRelative(s.at, now)}` : "Sync from Sensor Bio"}
        aria-label="Sync from Sensor Bio"
        data-testid={`sync-${id}`}
        className={`grid h-8 w-8 cursor-pointer place-items-center rounded-full bg-white/80 text-ink-2 ring-1 ring-black/5 backdrop-blur transition hover:bg-white hover:text-ink disabled:cursor-wait ${className}`}
      >
        <Icon spin={running} />
      </button>
    );
  }
  return (
    <div className={`flex flex-wrap items-center gap-3 ${className}`} data-testid="sync">
      <button type="button" onClick={() => startSync(id)} disabled={running} className="btn h-11 disabled:cursor-wait" data-testid="sync-button">
        <Icon spin={running} />
        {running ? "Syncing…" : "Sync from Sensor Bio"}
      </button>
      {s && !running && s.at ? (
        <span className="hb-rise text-[0.85rem] text-muted" data-testid="sync-result" data-ok={s.ok ? "1" : "0"}>
          {s.ok ? (
            <>
              <span className="font-semibold text-ink">{s.nights} nights scored</span>
              {s.newNights ? <span> · {s.newNights} new</span> : <span> · nothing new</span>}
              {s.seconds ? <span> · {s.seconds}s</span> : null}
              <span> · {fmtRelative(s.at, now)}</span>
            </>
          ) : (
            <span className="text-[#b4232b]">{s.error ?? "Sync failed"}</span>
          )}
        </span>
      ) : null}
    </div>
  );
}

function Mark() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden className="shrink-0">
      <circle cx="6" cy="6" r="5" fill="none" stroke="currentColor" strokeWidth="1.3" />
      <path d="M2.2 6.4h1.9l1-2.2 1.6 4 1-1.8h2.1" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** "via Sensor Bio API · 3 min ago" on every real band. Shows the pull while it runs and the result just after. */
export function SyncStamp({ id, className = "" }: { id: string; className?: string }) {
  const s = useSyncs()[id];
  const idx = useIndex().data;
  const now = useNow(1000);
  const built = idx?.generated_at ? Date.parse(idx.generated_at) : null;
  // only a successful pull counts as "synced"; a refused or failed one keeps the last good time
  const at = s?.ok && s.at ? s.at : built;
  const justDone = Boolean(s?.at && !s.running && now - s.at < (s.ok ? 8000 : 15000));
  let body;
  if (s?.running) body = <span className="hb-shimmer">Pulling from Sensor Bio…</span>;
  else if (justDone && s?.ok) body = <span className="hb-rise font-medium text-[#23704f]">✓ {s.nights} nights scored{s.newNights ? ` · ${s.newNights} new` : ""}</span>;
  else if (justDone && !s?.ok) body = <span className="hb-rise text-[#b4232b]">{s?.error ?? "Sync failed"}</span>;
  else body = <span>via Sensor Bio API{at ? ` · ${fmtRelative(at, now)}` : ""}</span>;
  return (
    <span className={`inline-flex min-w-0 items-center gap-1.5 text-[0.72rem] text-muted ${className}`} data-testid={`stamp-${id}`} data-state={s?.running ? "running" : justDone ? "done" : "idle"}>
      <Mark />
      <span className="truncate">{body}</span>
    </span>
  );
}

/** A thin bar across the top of a card while its band syncs. */
export function SyncBar({ id }: { id: string }) {
  const s = useSyncs()[id];
  if (!s?.running) return null;
  return (
    <span className="pointer-events-none absolute inset-x-0 top-0 z-10 h-[3px] overflow-hidden rounded-t-[22px]">
      <span className="hb-indeterminate absolute inset-y-0 w-1/3 rounded-full bg-[#5b54d6]" />
    </span>
  );
}

/** One button for the whole ward: pull every real band from the Sensor Bio API,
 *  and score each one with the engine as it lands (three at a time). */
export function SyncAll({ ids }: { ids: string[] }) {
  const syncs = useSyncs();
  const [run, setRun] = useState<{ started: number; done: string[]; active: string[]; finished?: number } | null>(null);
  const now = useNow(1000);
  const running = Boolean(run && !run.finished);
  const go = async () => {
    if (running) return;
    const started = Date.now();
    const queue = [...ids];
    const done: string[] = [];
    const active = new Set<string>();
    setRun({ started, done: [], active: [] });
    const worker = async () => {
      for (let id = queue.shift(); id; id = queue.shift()) {
        active.add(id);
        setRun({ started, done: [...done], active: [...active] });
        await startSync(id).catch(() => undefined);
        active.delete(id);
        done.push(id);
        setRun({ started, done: [...done], active: [...active] });
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    setRun({ started, done: [...done], active: [], finished: Date.now() });
  };
  const ok = run ? run.done.filter((id) => syncs[id]?.ok && (syncs[id]?.at ?? 0) >= run.started).length : 0;
  const fresh = run ? run.done.reduce((a, id) => a + ((syncs[id]?.at ?? 0) >= run.started ? (syncs[id]?.newNights ?? 0) : 0), 0) : 0;
  const pct = run ? (100 * (run.done.length + run.active.length * 0.35)) / ids.length : 0;
  return (
    <div className="flex min-w-[260px] flex-col items-end gap-1.5" data-testid="sync-all" data-state={running ? "running" : run?.finished ? "done" : "idle"}>
      <button type="button" onClick={go} disabled={running} className="btn h-10 gap-2 disabled:cursor-wait" data-testid="sync-all-button">
        <Icon spin={running} />
        {running ? `Syncing ${Math.min(run!.done.length + 1, ids.length)} of ${ids.length}` : "Sync from Sensor Bio"}
      </button>
      {run ? (
        <div className="w-full">
          <div className="h-1 overflow-hidden rounded-full bg-black/[0.07]">
            <div className="h-full rounded-full bg-[#5b54d6] transition-all duration-700" style={{ width: `${run.finished ? 100 : Math.max(4, pct)}%`, background: run.finished ? "#3fa37c" : "#5b54d6" }} />
          </div>
          <div className="mt-1 text-right text-[0.75rem] text-muted" data-testid="sync-all-result">
            {run.finished ? (
              <span className="hb-rise text-[#23704f]">
                ✓ {ok} of {ids.length} bands scored · {fresh} new {fresh === 1 ? "night" : "nights"} · {Math.round((run.finished - run.started) / 1000)}s
              </span>
            ) : (
              <span>
                {run.active.join(", ")} · {Math.round((now - run.started) / 1000)}s
              </span>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
