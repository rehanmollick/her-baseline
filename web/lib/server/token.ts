// The ingest endpoint takes nights only from our own services (Sensor Bio sync, simulator).
// They get this token in their environment; set HB_INGEST_TOKEN to fix it across restarts.

import { randomBytes, timingSafeEqual } from "node:crypto";

const g = globalThis as unknown as { __hbIngestToken?: string };

export function ingestToken(): string {
  if (!g.__hbIngestToken) g.__hbIngestToken = process.env.HB_INGEST_TOKEN || randomBytes(24).toString("hex");
  return g.__hbIngestToken;
}

export function tokenOk(header: string | null): boolean {
  const got = Buffer.from((header ?? "").replace(/^Bearer\s+/i, ""));
  const want = Buffer.from(ingestToken());
  return got.length === want.length && timingSafeEqual(got, want);
}
