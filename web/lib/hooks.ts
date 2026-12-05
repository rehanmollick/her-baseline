"use client";

// React hooks over the cached loaders in data.ts.

import { useEffect, useState } from "react";
import {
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
export function usePatient(id: string | null | undefined): Loaded<Patient> {
  return useLoader(`patient:${id ?? ""}`, () =>
    id ? loadPatient(id) : Promise.reject(new Error("No patient selected")),
  );
}
export function useAllPatients(): Loaded<Patient[]> {
  return useLoader("patients:all", loadAllPatients);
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
