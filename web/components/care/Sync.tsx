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
