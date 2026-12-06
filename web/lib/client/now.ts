"use client";

import { useSyncExternalStore } from "react";

// The current time for rendering ("2h ago", today's mood), ticking once a minute.
let now = typeof window === "undefined" ? 0 : Date.now();
const subs = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;

function sub(l: () => void) {
  subs.add(l);
  if (!timer) {
    now = Date.now();
    timer = setInterval(() => {
      now = Date.now();
      subs.forEach((s) => s());
    }, 60_000);
  }
  return () => {
    subs.delete(l);
    if (!subs.size && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}

export function useNow(): number {
  return useSyncExternalStore(sub, () => now || Date.now(), () => 0);
}
