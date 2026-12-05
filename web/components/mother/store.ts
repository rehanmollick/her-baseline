"use client";

// Two small things the mother's app keeps on this device only (localStorage):
// the optional thermometer reading from the infection check-in, and the demo sharing switch.
// Neither reaches the care team's view and neither changes routing.

import { useSyncExternalStore } from "react";

const TEMP_KEY = "herbaseline:mother:temperature:v1";
const SHARING_KEY = "herbaseline:mother:sharing:v1";

export interface Temperature {
  /** The number as she typed it, in her unit. */
  value: number;
  unit: "F" | "C";
}

type TempMap = Record<string, Temperature>;

const EMPTY: TempMap = {};
let temps: TempMap | null = null;
let sharing: boolean | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

function loadTemps(): TempMap {
  if (temps) return temps;
  try {
    const raw = localStorage.getItem(TEMP_KEY);
    const v = raw ? JSON.parse(raw) : null;
    temps = v && typeof v === "object" ? (v as TempMap) : EMPTY;
  } catch {
    temps = EMPTY;
  }
  return temps;
}

function saveTemps(next: TempMap) {
  temps = next;
  try {
    localStorage.setItem(TEMP_KEY, JSON.stringify(next));
  } catch {
    /* private mode: kept for this visit only */
  }
  emit();
}

function tempKey(patientId: string, episodeStart: number): string {
  return `${patientId}:${episodeStart}`;
}

export function setTemperature(patientId: string, episodeStart: number, temp: Temperature | null): void {
  const next = { ...loadTemps() };
  if (temp) next[tempKey(patientId, episodeStart)] = temp;
  else delete next[tempKey(patientId, episodeStart)];
  saveTemps(next);
}

export function clearTemperatures(patientId: string): void {
  const next: TempMap = {};
  for (const [k, v] of Object.entries(loadTemps())) if (!k.startsWith(`${patientId}:`)) next[k] = v;
  saveTemps(next);
}

export function useTemperature(patientId: string, episodeStart: number | null): Temperature | null {
  const map = useSyncExternalStore(subscribe, loadTemps, () => EMPTY);
  return episodeStart === null ? null : (map[tempKey(patientId, episodeStart)] ?? null);
}

/** "38.4 °C" or "101.1 °F", in the unit she used. */
export function fmtTemperature(temp: Temperature): string {
  return `${Number(temp.value.toFixed(1))} °${temp.unit}`;
}

function loadSharing(): boolean {
  if (sharing !== null) return sharing;
  try {
    sharing = localStorage.getItem(SHARING_KEY) !== "off";
  } catch {
    sharing = true;
  }
  return sharing;
}

/** Demo only: remembers the position of the sharing switch. It does not change what the demo shows. */
export function useSharing(): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(subscribe, loadSharing, () => true);
  const set = (next: boolean) => {
    sharing = next;
    try {
      localStorage.setItem(SHARING_KEY, next ? "on" : "off");
    } catch {
      /* ignore */
    }
    emit();
  };
  return [on, set];
}
