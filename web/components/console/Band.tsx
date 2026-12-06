"use client";

// The band itself, from Sensor Bio's /v1/device-info: battery, and when it last uploaded.
// No data is not the same as quiet: a band silent for more than a day is marked.

import { ago } from "./ui";

export const SILENT_MS = 24 * 3600_000;

export function BandStatus({ device, now, kind }: { device: { type: string | null; battery_pct: number | null; last_upload_ms: number | null } | null; now: number; kind: "sim" | "real" }) {
  if (!device || kind !== "real") return null;
  const silent = device.last_upload_ms !== null && now - device.last_upload_ms > SILENT_MS;
  const low = device.battery_pct !== null && device.battery_pct <= 15;
  return (
    <span className={`inline-flex items-center gap-1.5 text-[0.75rem] ${silent || low ? "font-semibold text-[#b4232b]" : "text-muted"}`} data-testid="band-status" data-silent={silent ? "1" : "0"}>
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
