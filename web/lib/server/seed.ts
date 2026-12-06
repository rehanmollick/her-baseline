// First start: create the patients, ingest the real bands' history from engine/seed/real_nights.json
// (the exact nights a Sensor Bio sync produces), then let the simulator post its patients' history
// to the ingest endpoint. After this the database is the source of truth and survives restarts.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { getMeta, setMeta } from "./db";
import type { EngineNight } from "./engine";
import { ingest, type IngestRequest } from "./ingest";
import { ensurePatients, REAL } from "./registry";
import { runSimulator } from "./simulator";

const g = globalThis as unknown as { __hbSeeding?: Promise<void> };

export function isSeeded(): boolean {
  return Boolean(getMeta("seeded_at"));
}

export function ensureSeeded(origin: string): Promise<void> {
  if (isSeeded()) return Promise.resolve();
  if (!g.__hbSeeding) {
    g.__hbSeeding = seed(origin).finally(() => {
      g.__hbSeeding = undefined;
    });
  }
  return g.__hbSeeding;
}

async function seed(origin: string): Promise<void> {
  ensurePatients();
  const file = join(process.cwd(), "..", "engine", "seed", "real_nights.json");
  const all = JSON.parse(readFileSync(file, "utf8")) as Record<string, EngineNight[]>;
  const devicesFile = join(process.cwd(), "..", "engine", "seed", "devices.json");
  const devices = existsSync(devicesFile) ? (JSON.parse(readFileSync(devicesFile, "utf8")) as Record<string, IngestRequest["device"]>) : {};
  for (const id of REAL) {
    if (all[id]?.length) await ingest({ patient: id, source: "seed", nights: all[id], backfill: true, device: devices[id] ?? null });
  }
  const sim = await runSimulator(origin, ["reset"]);
  if (!sim.ok) throw new Error("simulator could not post its history: " + String(sim.error ?? "unknown"));
  setMeta("seeded_at", String(Date.now()));
}
