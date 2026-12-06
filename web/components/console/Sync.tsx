"use client";

// Pull from the Sensor Bio API now. The pull posts to the same ingest endpoint as everything else;
// the engine scores on arrival and the console updates from the live stream.

import { useState } from "react";
import { api } from "@/lib/client/api";
import { toast } from "@/lib/client/toast";

function Icon({ spin }: { spin: boolean }) {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden className={spin ? "animate-spin" : ""}>
      <path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M12.6 1.8v2.6H10" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

interface Out {
  ok: boolean;
  patient: string;
  new_nights?: string[];
  api_calls?: number;
  seconds?: number;
  error?: string;
}

export function SyncButton({ id, label = false }: { id: string; label?: boolean }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      title="Sync from Sensor Bio"
      aria-label={`Sync ${id} from Sensor Bio`}
      data-testid={`sync-${id}`}
      data-state={busy ? "running" : "idle"}
      onClick={async () => {
        setBusy(true);
        const r = await api<Out>("/api/sync", { body: { patient: id } }).catch((e: Error) => ({ ok: false, patient: id, error: e.message }) as Out);
        setBusy(false);
        toast(r.ok ? `${id}: ${r.new_nights?.length ? `${r.new_nights.length} new night` : "nothing new"} · ${r.api_calls} API calls · ${r.seconds}s` : `${id}: ${r.error}`);
      }}
      className={`inline-flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-full text-ink-2 ring-1 ring-[#5d2d4c]/[0.08] hover:text-ink disabled:cursor-wait ${label ? "h-9 bg-white px-3.5 text-[0.85rem] font-medium" : "h-8 w-8 justify-center bg-white"}`}
    >
      <Icon spin={busy} />
      {label ? (busy ? "Syncing…" : "Sync from Sensor Bio") : null}
    </button>
  );
}

export function SyncAllButton() {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      data-testid="sync-all"
      onClick={async () => {
        setBusy(true);
        const r = await api<{ results: Out[] }>("/api/sync", { body: { all: true } }).catch(() => ({ results: [] as Out[] }));
        setBusy(false);
        const ok = r.results.filter((x) => x.ok).length;
        const fresh = r.results.reduce((a, x) => a + (x.new_nights?.length ?? 0), 0);
        toast(`Sensor Bio: ${ok} of ${r.results.length} bands synced · ${fresh} new night${fresh === 1 ? "" : "s"}`);
      }}
      className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-full bg-ink px-4 text-[0.9rem] font-semibold text-white disabled:cursor-wait disabled:opacity-70"
    >
      <Icon spin={busy} />
      {busy ? "Syncing every band…" : "Sync from Sensor Bio"}
    </button>
  );
}
