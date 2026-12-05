"use client";

// React hooks over the cached loaders in data.ts.

import { useEffect, useState } from "react";
import { useSyncs } from "./clock";
import {
  invalidatePatient,
  loadAllPatients,
  loadEngineStats,
  loadIndex,
  loadPatient,
  loadPulseModel,
  loadSensitivity,
  loadSnippets,
  loadUsage,
} from "./data";
import type { EngineStats, Patient, PpgSnippets, PulseModel, SensitivitySweep, SensorBioUsage, WardIndex } from "./types";

export interface Loaded<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
}

function useLoader<T>(key: string, loader: () => Promise<T>): Loaded<T> {
  const [state, setState] = useState<{ key: string; data: T | null; error: string | null }>({
    key,
    data: null,
    error: null,
  });
  useEffect(() => {
    let alive = true;
    loader().then(
      (data) => alive && setState({ key, data, error: null }),
      (e: unknown) => alive && setState({ key, data: null, error: e instanceof Error ? e.message : String(e) }),
    );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const fresh = state.key === key;
  return {
    data: fresh ? state.data : null,
    error: fresh ? state.error : null,
    loading: !fresh || (state.data === null && state.error === null),
  };
}

export function useIndex(): Loaded<WardIndex> {
  return useLoader("index", loadIndex);
}
/** A real band's data changes when someone presses Sync: the version follows the last sync. */
function useSyncVersion(id?: string | null): number {
  const syncs = useSyncs();
  if (id) return syncs[id]?.at ?? 0;
  return Object.values(syncs).reduce((a, s) => a + (s.at ?? 0), 0);
}

export function usePatient(id: string | null | undefined): Loaded<Patient> {
  const v = useSyncVersion(id ?? "");
  return useLoader(`patient:${id ?? ""}:${v}`, () => {
    if (!id) return Promise.reject(new Error("No patient selected"));
    if (v) invalidatePatient(id);
    return loadPatient(id);
  });
}
export function useAllPatients(): Loaded<Patient[]> {
  const syncs = useSyncs();
  const v = useSyncVersion(null);
  return useLoader(`patients:all:${v}`, () => {
    for (const [id, s] of Object.entries(syncs)) if (s.at) invalidatePatient(id);
    return loadAllPatients();
  });
}
export function usePulseModel(): Loaded<PulseModel> {
  return useLoader("pulse_model", loadPulseModel);
}
export function useSnippets(): Loaded<PpgSnippets> {
  return useLoader("snippets", loadSnippets);
}
export function useUsage(): Loaded<SensorBioUsage> {
  return useLoader("usage", loadUsage);
}
export function useEngineStats(): Loaded<EngineStats> {
  return useLoader("engine_stats", loadEngineStats);
}
export function useSensitivity(): Loaded<SensitivitySweep> {
  return useLoader("sensitivity", loadSensitivity);
}
