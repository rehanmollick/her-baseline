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

export function loadIndex(): Promise<WardIndex> {
  return load<WardIndex>("index.json");
}

export function loadPatient(id: string): Promise<Patient> {
  return load<Patient>(`patients/${encodeURIComponent(id)}.json`);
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
}
