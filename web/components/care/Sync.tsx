"use client";

// "Sync from Sensor Bio": pull the latest days for a real band through the API and score them now.

import { useEffect, useState } from "react";
import { useSyncs } from "@/lib/clock";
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
