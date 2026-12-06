"use client";

// The band itself, from Sensor Bio's /v1/device-info: battery, and when it last uploaded.
// No data is not the same as quiet: a band silent for more than a day is marked.

import { nightLabel } from "@/components/app/common";
import { ago } from "./ui";

export const SILENT_MS = 24 * 3600_000;

export function BandStatus({ device, now, kind }: { device: { type: string | null; battery_pct: number | null; last_upload_ms: number | null } | null; now: number; kind: "sim" | "real" }) {
  if (!device || kind !== "real") return null;
  const silent = device.last_upload_ms !== null && now - device.last_upload_ms > SILENT_MS;
  const low = device.battery_pct !== null && device.battery_pct <= 15;
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-[0.75rem] ${silent || low ? "font-semibold text-[#a53b43]" : "text-muted"}`} data-testid="band-status" data-silent={silent ? "1" : "0"}>
      <svg width="16" height="9" viewBox="0 0 16 9" aria-hidden>
        <rect x="0.5" y="0.5" width="13" height="8" rx="2" fill="none" stroke="currentColor" opacity="0.6" />
        <rect x="14" y="3" width="1.5" height="3" rx="0.5" fill="currentColor" opacity="0.6" />
        <rect x="2" y="2" width={Math.max(0.5, ((device.battery_pct ?? 0) / 100) * 10)} height="5" rx="1" fill="currentColor" />
      </svg>
      {device.battery_pct !== null ? `${device.battery_pct}%` : "–"}
      {device.last_upload_ms ? <span>· {silent ? `no data for ${Math.round((now - device.last_upload_ms) / 3600_000)} h` : `uploaded ${ago(device.last_upload_ms, now)}`}</span> : null}
    </span>
  );
}

/** A real band with no night in over 36 h: the data is not current, whatever the last sync says. */
export function NoNight({ last, kind, now, compact = false }: { last: { date: string; t: number } | null; kind: "sim" | "real"; now: number; compact?: boolean }) {
  if (kind !== "real" || !now || (last && now - last.t <= 36 * 3600_000)) return null;
  const missed = last ? Math.max(1, Math.floor((now - last.t) / 86400_000)) : null;
  return (
    <span className="inline-flex items-center whitespace-nowrap rounded-full bg-[#f8ecd6] px-2 py-0.5 text-[0.75rem] font-semibold text-[#7a5418]" data-testid="no-night">
      {last ? `No night since ${nightLabel(last.date).replace("Night of ", "")}${compact ? "" : ` · ${missed} missed`}` : "No nights yet"}
    </span>
  );
}

/** True when a real band's latest night is over 36 h old. */
export function isSilent(last: { t: number } | null, kind: "sim" | "real", now: number): boolean {
  return kind === "real" && !!now && (!last || now - last.t > 36 * 3600_000);
}
