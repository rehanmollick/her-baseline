"use client";

// Small things the mother's app keeps on this device only (localStorage):
// the thermometer reading in the unit she typed (the value itself travels with her check-in and
// counts toward routing), the demo sharing switch, and her place in the blood pressure flow so
// she can leave during the wait and pick up at the second reading.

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

// ---- her place in the blood pressure flow, per episode ----

const CUFF_KEY = "herbaseline:mother:cuff-place:v1";

export interface CuffPlace {
  /** Readings saved when this place was written. A different count means the place is stale. */
  taken: number;
  /** Wall-clock time (ms) when the rest between readings is over. */
  waitUntil: number;
  /** True while the blood pressure screens are open, so a reload returns her there. */
  open: boolean;
}

type CuffMap = Record<string, CuffPlace>;
const EMPTY_CUFF: CuffMap = {};
let cuffPlaces: CuffMap | null = null;

function loadCuff(): CuffMap {
  if (cuffPlaces) return cuffPlaces;
  try {
    const raw = localStorage.getItem(CUFF_KEY);
    const v = raw ? JSON.parse(raw) : null;
    cuffPlaces = v && typeof v === "object" ? (v as CuffMap) : EMPTY_CUFF;
  } catch {
    cuffPlaces = EMPTY_CUFF;
  }
  return cuffPlaces;
}

function saveCuff(next: CuffMap) {
  cuffPlaces = next;
  try {
    localStorage.setItem(CUFF_KEY, JSON.stringify(next));
  } catch {
    /* private mode: kept for this visit only */
  }
  emit();
}

/** Read once, outside React state (used when the app opens). */
export function readCuffPlace(patientId: string, episodeStart: number | null): CuffPlace | null {
  if (episodeStart === null) return null;
  return loadCuff()[tempKey(patientId, episodeStart)] ?? null;
}

export function setCuffPlace(patientId: string, episodeStart: number, place: CuffPlace | null): void {
  const next = { ...loadCuff() };
  if (place) next[tempKey(patientId, episodeStart)] = place;
  else delete next[tempKey(patientId, episodeStart)];
  saveCuff(next);
}

export function clearCuffPlaces(patientId: string): void {
  const next: CuffMap = {};
  for (const [k, v] of Object.entries(loadCuff())) if (!k.startsWith(`${patientId}:`)) next[k] = v;
  saveCuff(next);
}

export function useCuffPlace(patientId: string, episodeStart: number | null): CuffPlace | null {
  const map = useSyncExternalStore(subscribe, loadCuff, () => EMPTY_CUFF);
  return episodeStart === null ? null : (map[tempKey(patientId, episodeStart)] ?? null);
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

// ---- wall clock, coarse ----
// The rest between two cuff readings runs on real time (she is really sitting still), not the demo clock.

const TICK_MS = 10 * 1000;
function subscribeTick(l: () => void) {
  const id = setInterval(l, TICK_MS);
  return () => clearInterval(id);
}
const wallSnapshot = () => Math.ceil(Date.now() / TICK_MS) * TICK_MS;

/** Real time in ms, rounded up to 10 seconds so it is stable between ticks. */
export function useWallClock(): number {
  return useSyncExternalStore(subscribeTick, wallSnapshot, () => 0);
}
