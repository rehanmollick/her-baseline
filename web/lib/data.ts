// Loaders for the static JSON artifacts. The app reads only /artifacts/*.json, so it runs offline.
// Every loader is cached in memory (one fetch per file per page load).

import { ARTIFACTS_BASE } from "./config";
import type {
  ClinicalRules,
  EngineStats,
  Patient,
  PpgSnippets,
  PulseModel,
  SensitivitySweep,
  SensorBioUsage,
  WardIndex,
} from "./types";

const cache = new Map<string, Promise<unknown>>();

function load<T>(path: string): Promise<T> {
  const hit = cache.get(path);
  if (hit) return hit as Promise<T>;
  const p = fetch(`${ARTIFACTS_BASE}/${path}`, { cache: "no-store" }).then((r) => {
    if (!r.ok) throw new Error(`Could not load ${path} (${r.status})`);
    return r.json() as Promise<T>;
  });
  p.catch(() => cache.delete(path));
  cache.set(path, p);
  return p;
}

/** Live mode: the artifacts carry a scripted story (her answers, cuff readings and care-team notes
 * at set times) for the old self-playing demo. The app now runs on what is entered live, so the
 * scripted parts are dropped here. Nights and the engine's timeline are untouched. */
function liveOnly<T extends { scripted?: unknown[]; care?: unknown[]; key_moments?: unknown[] }>(p: T): T {
  return { ...p, scripted: [], care: [], key_moments: [] };
}

const liveCache = new Map<string, Promise<unknown>>();
function loadLive<T extends { scripted?: unknown[]; care?: unknown[] }>(path: string, map: (v: T) => T): Promise<T> {
  const hit = liveCache.get(path);
  if (hit) return hit as Promise<T>;
  const p = load<T>(path).then(map);
  p.catch(() => liveCache.delete(path));
  liveCache.set(path, p);
  return p;
}

export function loadIndex(): Promise<WardIndex> {
  return loadLive<WardIndex & { scripted?: unknown[] }>("index.json", (ix) => ({ ...ix, patients: ix.patients.map(liveOnly) }));
}

export function loadPatient(id: string): Promise<Patient> {
  const path = `patients/${encodeURIComponent(id)}.json`;
  const hit = liveCache.get(path);
  if (hit) return hit as Promise<Patient>;
  // through the server: a real band's latest sync (re-scored by the engine) replaces the shipped file
  const p = fetch(`/api/patient/${encodeURIComponent(id)}`, { cache: "no-store" })
    .then((r) => (r.ok ? (r.json() as Promise<Patient>) : load<Patient>(path)))
    .catch(() => load<Patient>(path))
    .then(liveOnly);
  p.catch(() => liveCache.delete(path));
  liveCache.set(path, p);
  return p;
}

/** Drop one patient from the caches (after "Sync from Sensor Bio" rewrote its artifact). */
export function invalidatePatient(id: string): void {
  const path = `patients/${encodeURIComponent(id)}.json`;
  cache.delete(path);
  liveCache.delete(path);
  cache.delete("index.json");
  liveCache.delete("index.json");
}

export function loadAllPatients(): Promise<Patient[]> {
  return loadIndex().then((ix) => Promise.all(ix.patients.map((p) => loadPatient(p.id))));
}

export function loadRules(): Promise<ClinicalRules> {
  return load<ClinicalRules>("clinical_rules.json");
}

export function loadPulseModel(): Promise<PulseModel> {
  return load<PulseModel>("pulse_model.json");
}

export function loadSnippets(): Promise<PpgSnippets> {
  return load<PpgSnippets>("ppg_snippets.json");
}

export function loadUsage(): Promise<SensorBioUsage> {
  return load<SensorBioUsage>("sensorbio_usage.json");
}

export function loadEngineStats(): Promise<EngineStats> {
  return load<EngineStats>("engine_stats.json");
}

export function loadSensitivity(): Promise<SensitivitySweep> {
  return load<SensitivitySweep>("sensitivity.json");
}

/** Clear the in-memory cache (used after the artifacts are regenerated). */
export function clearDataCache(): void {
  cache.clear();
  liveCache.clear();
}
