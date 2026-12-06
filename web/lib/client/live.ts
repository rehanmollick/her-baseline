"use client";

// One server-sent event stream per tab (/api/stream). Every change bumps a revision that data
// hooks watch, so whatever is on screen refetches; toasts listen for the ones worth announcing.

import { useSyncExternalStore } from "react";

export interface Change {
  rev: number;
  t: number;
  patient: string | null;
  type: string;
  text?: string;
}

type L = () => void;
let es: EventSource | null = null;
let rev = 0;
let connected = false;
let last: Change | null = null;
const listeners = new Set<L>();
const changeListeners = new Set<(c: Change) => void>();

function emit() {
  listeners.forEach((l) => l());
}

export function connectLive(as: "mother" | "clinician"): void {
  if (typeof window === "undefined" || es) return;
  es = new EventSource(`/api/stream?as=${as}`);
  es.onopen = () => {
    connected = true;
    rev++; // catch up on anything missed while disconnected
    emit();
  };
  es.onmessage = (ev) => {
    try {
      const c = JSON.parse(ev.data) as Change;
      if (c.type === "hello") return;
      last = c;
      rev++;
      changeListeners.forEach((l) => l(c));
      emit();
    } catch {
      /* ignore */
    }
  };
  es.onerror = () => {
    connected = false;
    emit();
  };
}

export function disconnectLive(): void {
  es?.close();
  es = null;
  connected = false;
  emit();
}

function sub(l: L) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useRevision(): number {
  return useSyncExternalStore(sub, () => rev, () => 0);
}

export function useConnected(): boolean {
  return useSyncExternalStore(sub, () => connected, () => false);
}

export function onChange(l: (c: Change) => void): () => void {
  changeListeners.add(l);
  return () => changeListeners.delete(l);
}

export function lastChange(): Change | null {
  return last;
}
