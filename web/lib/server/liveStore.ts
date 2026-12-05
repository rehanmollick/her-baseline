// The shared live state: the demo clock, everything she enters on her phone, and every care-team
// action. One copy on the server, pushed to every open window, so the phone and the care-team view
// change together. Kept on disk (gitignored data/) so a restart does not lose a demo in progress.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { LiveEvent } from "../types";

export interface ClockSnap {
  /** demo time, epoch ms, at server wall time `at` */
  t: number;
  playing: boolean;
  /** demo ms per real second */
  speed: number;
  at: number;
}

export interface SyncInfo {
  at: number;
  ok: boolean;
  nights?: number;
  newNights?: number;
  last?: { date: string; level: number; grade: string; headline: string } | null;
  error?: string;
  running?: boolean;
  startedAt?: number;
  apiCalls?: number;
  seconds?: number;
}

export interface Snapshot {
  rev: number;
  now: number;
  clock: ClockSnap | null;
  live: Record<string, LiveEvent[]>;
  syncs: Record<string, SyncInfo>;
}

type Listener = (s: Snapshot) => void;

interface Store {
  rev: number;
  clock: ClockSnap | null;
  live: Record<string, LiveEvent[]>;
  syncs: Record<string, SyncInfo>;
  listeners: Set<Listener>;
  saveTimer: ReturnType<typeof setTimeout> | null;
}

const FILE = join(process.cwd(), "..", "data", "live", "state.json");

function load(): Store {
  const s: Store = { rev: 1, clock: null, live: {}, syncs: {}, listeners: new Set(), saveTimer: null };
  try {
    if (existsSync(FILE)) {
      const v = JSON.parse(readFileSync(FILE, "utf8"));
      s.clock = v.clock ?? null;
      s.live = v.live ?? {};
      s.syncs = v.syncs ?? {};
      s.rev = Number(v.rev) || 1;
      if (s.clock) s.clock = { ...s.clock, playing: false, at: Date.now() };
    }
  } catch {
    /* start clean */
  }
  return s;
}

const g = globalThis as unknown as { __hbLive?: Store };
function store(): Store {
  if (!g.__hbLive) g.__hbLive = load();
  return g.__hbLive;
}

export function snapshot(): Snapshot {
  const s = store();
  return { rev: s.rev, now: Date.now(), clock: s.clock, live: s.live, syncs: s.syncs };
}

function changed() {
  const s = store();
  s.rev += 1;
  const snap = snapshot();
  s.listeners.forEach((l) => {
    try {
      l(snap);
    } catch {
      /* a closed stream */
    }
  });
  if (s.saveTimer) clearTimeout(s.saveTimer);
  s.saveTimer = setTimeout(() => {
    try {
      mkdirSync(dirname(FILE), { recursive: true });
      writeFileSync(FILE, JSON.stringify({ rev: s.rev, clock: s.clock, live: s.live, syncs: s.syncs }));
    } catch {
      /* read-only disk: memory only */
    }
  }, 300);
}

export function subscribe(l: Listener): () => void {
  const s = store();
  s.listeners.add(l);
  return () => s.listeners.delete(l);
}

/** Current demo time on the server, following play. */
export function clockNow(c: ClockSnap | null): number | null {
  if (!c) return null;
  return c.playing ? c.t + ((Date.now() - c.at) / 1000) * c.speed : c.t;
}

export function setClock(patch: { t?: number; playing?: boolean; speed?: number }): void {
  const s = store();
  const cur = s.clock;
  const t = patch.t ?? clockNow(cur) ?? 0;
  s.clock = { t, playing: patch.playing ?? cur?.playing ?? false, speed: patch.speed ?? cur?.speed ?? 3600 * 1000 * 6, at: Date.now() };
  changed();
}

export function addEvent(patient: string, ev: LiveEvent): void {
  const s = store();
  s.live = { ...s.live, [patient]: [...(s.live[patient] ?? []), ev] };
  changed();
}

export function resetLive(patient?: string | null): void {
  const s = store();
  if (patient) {
    const next = { ...s.live };
    delete next[patient];
    s.live = next;
  } else {
    s.live = {};
  }
  changed();
}

export function setSync(patient: string, info: SyncInfo): void {
  const s = store();
  s.syncs = { ...s.syncs, [patient]: info };
  changed();
}
