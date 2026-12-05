"use client";

// Presentation size: scales the whole UI to 125% for projectors. Stored in localStorage and applied
// as a class on <html> (CSS zoom, see globals.css), so sticky bars and the phone frame scale with it.

import { useEffect, useSyncExternalStore } from "react";

export const PRESENTATION_KEY = "herbaseline:presentation:v1";
export const PRESENTATION_ZOOM = 1.25;
const CLASS = "presentation";
const listeners = new Set<() => void>();

function read(): boolean {
  return typeof document !== "undefined" && document.documentElement.classList.contains(CLASS);
}

function apply(on: boolean): void {
  document.documentElement.classList.toggle(CLASS, on);
  listeners.forEach((l) => l());
}

export function setPresentation(on: boolean): void {
  try {
    if (on) localStorage.setItem(PRESENTATION_KEY, "1");
    else localStorage.removeItem(PRESENTATION_KEY);
  } catch {
    /* private mode */
  }
  apply(on);
}

function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** [on, set]. The first caller on a page applies the stored choice. */
export function usePresentation(): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(subscribe, read, () => false);
  useEffect(() => {
    try {
      if (localStorage.getItem(PRESENTATION_KEY) === "1" && !read()) apply(true);
    } catch {
      /* private mode */
    }
  }, []);
  return [on, setPresentation];
}
