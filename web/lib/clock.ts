"use client";

// The demo clock and the live responses, shared by every page and across browser tabs.
// A small external store + localStorage (persistence) + BroadcastChannel (other tabs).
// Hydration-safe: the server snapshot is a fixed "not ready" state.

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { CLOCK_SPEEDS } from "./config";
import { loadIndex } from "./data";
import { setTzOffsetMin } from "./format";
import { isCareEvent } from "./types";
import type { Answers, CheckinKind, LiveEvent, Response } from "./types";

const CLOCK_KEY = "herbaseline:clock:v1";
const LIVE_KEY = "herbaseline:live:v1";
const CHANNEL = "herbaseline";
const TICK_MS = 50;

export interface ClockRange {
  start: number;
  end: number;
  default: number;
}

interface ClockState {
  /** Demo time, epoch ms. 0 until the index has loaded (ready === false). */
  t: number;
  playing: boolean;
  /** Demo milliseconds per real second. */
  speed: number;
  ready: boolean;
  range: ClockRange | null;
}

type LiveMap = Record<string, LiveEvent[]>;

const SERVER_CLOCK: ClockState = { t: 0, playing: false, speed: CLOCK_SPEEDS[1].msPerSec, ready: false, range: null };
const EMPTY: LiveEvent[] = [];
const EMPTY_MAP: LiveMap = {};
export const DEFAULT_ACK_TEXT = "Acknowledged in the clinician view";

/** Only her own responses (check-in answers and cuff readings), without live care events. */
export function liveResponses(list: LiveEvent[] | null | undefined): Response[] {
  return (list ?? []).filter((r): r is Response => !isCareEvent(r));
}

let clock: ClockState = SERVER_CLOCK;
let liveMap: LiveMap = EMPTY_MAP;
const clockListeners = new Set<() => void>();
const liveListeners = new Set<() => void>();
let channel: BroadcastChannel | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let lastTick = 0;
let lastPersist = 0;
let started = false;
/** index.generated_at of the artifacts this clock value belongs to. */
let artifactStamp: string | null = null;

function emitClock() {
  clockListeners.forEach((l) => l());
}
function emitLive() {
  liveListeners.forEach((l) => l());
}

function clamp(t: number, r: ClockRange | null): number {
  if (!r) return t;
  return Math.max(r.start, Math.min(r.end, t));
}

function persistClock(force = false) {
  const now = Date.now();
  if (!force && now - lastPersist < 250) return;
  lastPersist = now;
  try {
    localStorage.setItem(CLOCK_KEY, JSON.stringify({ t: clock.t, speed: clock.speed, gen: artifactStamp }));
  } catch {
    /* private mode: the clock still works in this tab */
  }
}

function post(msg: unknown) {
  try {
    channel?.postMessage(msg);
  } catch {
    /* ignore */
  }
}

function setClock(patch: Partial<ClockState>, opts: { broadcast?: boolean; persist?: boolean } = {}) {
  clock = { ...clock, ...patch };
  emitClock();
  if (opts.persist !== false && clock.ready) persistClock(!clock.playing);
  if (opts.broadcast !== false && clock.ready) {
    post({ type: "clock", t: clock.t, playing: clock.playing, speed: clock.speed });
  }
}

function stopTimer() {
  if (timer) clearInterval(timer);
  timer = null;
}

function startTimer() {
  stopTimer();
  lastTick = performance.now();
  timer = setInterval(() => {
    const now = performance.now();
    const dt = now - lastTick;
    lastTick = now;
    if (!clock.playing || !clock.range) return;
    const next = clock.t + (dt / 1000) * clock.speed;
    if (next >= clock.range.end) {
      stopTimer();
      setClock({ t: clock.range.end, playing: false });
    } else {
      setClock({ t: next });
    }
  }, TICK_MS);
}

function readLive(): LiveMap {
  try {
    const raw = localStorage.getItem(LIVE_KEY);
    if (!raw) return EMPTY_MAP;
    const v = JSON.parse(raw);
    return v && typeof v === "object" ? (v as LiveMap) : EMPTY_MAP;
  } catch {
    return EMPTY_MAP;
  }
}

function writeLive(next: LiveMap) {
  liveMap = next;
  try {
    localStorage.setItem(LIVE_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
  emitLive();
  post({ type: "live" });
}

function start() {
  if (started || typeof window === "undefined") return;
  started = true;
  liveMap = readLive();
  try {
    channel = new BroadcastChannel(CHANNEL);
    channel.onmessage = (ev: MessageEvent) => {
      const m = ev.data as { type?: string; t?: number; playing?: boolean; speed?: number };
      if (m?.type === "clock" && typeof m.t === "number") {
        // Another tab drives the clock: follow it, and stop driving from here.
        stopTimer();
        clock = {
          ...clock,
          t: clamp(m.t, clock.range),
          playing: Boolean(m.playing),
          speed: typeof m.speed === "number" ? m.speed : clock.speed,
        };
        emitClock();
      } else if (m?.type === "live") {
        liveMap = readLive();
        emitLive();
      }
    };
  } catch {
    channel = null;
  }
  window.addEventListener("storage", (ev) => {
    if (ev.key === LIVE_KEY) {
      liveMap = readLive();
      emitLive();
    }
  });
  loadIndex()
    .then((ix) => {
      setTzOffsetMin(ix.tz_offset_min);
      const range: ClockRange = { ...ix.demo, default: clamp(ix.demo.default, ix.demo) };
      artifactStamp = ix.generated_at ?? null;
      let t = range.default;
      let speed = clock.speed;
      try {
        const raw = localStorage.getItem(CLOCK_KEY);
        if (raw) {
          const v = JSON.parse(raw) as { t?: number; speed?: number; gen?: string | null };
          // A value saved by the app against an older build of the artifacts is stale (the range and
          // the stories may have moved): start from the default again. A bare {t} (the screenshot
          // scripts and tests write one) is taken as is. Either way it is clamped to the range.
          const savedByApp = "gen" in v || "speed" in v;
          const stale = savedByApp && (v.gen ?? null) !== artifactStamp;
          if (!stale && typeof v.t === "number" && Number.isFinite(v.t)) t = v.t;
          if (typeof v.speed === "number" && CLOCK_SPEEDS.some((s) => s.msPerSec === v.speed)) speed = v.speed;
        }
      } catch {
        /* ignore */
      }
      clock = { ...clock, t: clamp(t, range), speed, range, ready: true };
      emitClock();
    })
    .catch(() => {
      /* pages show their own load error */
    });
}

// Start as soon as this module is evaluated in the browser, so the clock is ready
// before any page's own data callbacks run.
start();

function subscribeClock(l: () => void) {
  start();
  clockListeners.add(l);
  return () => {
    clockListeners.delete(l);
  };
}
function subscribeLive(l: () => void) {
  start();
  liveListeners.add(l);
  return () => {
    liveListeners.delete(l);
  };
}

// ---- actions (usable outside React too) ----

export function setT(t: number): void {
  if (!clock.ready) return;
  // If this tab is not the one ticking, scrubbing takes over and pauses.
  setClock({ t: clamp(t, clock.range), playing: clock.playing && timer !== null });
}

export function play(): void {
  if (!clock.ready || !clock.range) return;
  const t = clock.t >= clock.range.end ? clock.range.start : clock.t;
  setClock({ t, playing: true });
  startTimer();
}

export function pause(): void {
  stopTimer();
  setClock({ playing: false });
}

export function setSpeed(msPerSec: number): void {
  setClock({ speed: msPerSec });
}

/** Back to the default demo time, paused. Does not clear live responses (see resetAllLive). */
export function resetClock(): void {
  stopTimer();
  if (!clock.range) return;
  setClock({ t: clock.range.default, playing: false });
}

export function getClockT(): number {
  return clock.t;
}

export function resetAllLive(): void {
  writeLive({});
}

// ---- hooks ----

export interface Clock {
  /** Demo time, epoch ms UTC. 0 while `ready` is false (first paint only). */
  t: number;
  ready: boolean;
  range: ClockRange | null;
  playing: boolean;
  /** Demo milliseconds per real second. */
  speed: number;
  setT: (t: number) => void;
  play: () => void;
  pause: () => void;
  setSpeed: (msPerSec: number) => void;
  /** Reset the clock to the default demo time. */
  reset: () => void;
}

export function useClock(): Clock {
  const s = useSyncExternalStore(
    subscribeClock,
    () => clock,
    () => SERVER_CLOCK,
  );
  return useMemo(
    () => ({
      t: s.t,
      ready: s.ready,
      range: s.range,
      playing: s.playing,
      speed: s.speed,
      setT,
      play,
      pause,
      setSpeed,
      reset: resetClock,
    }),
    [s],
  );
}

export interface Live {
  /** Everything entered in the app for this patient, each stamped with the demo clock: her check-in
   * answers and cuff readings, plus care-team acknowledgements from the clinician view. Pass this
   * straight to stateAt, which separates the two. */
  responses: LiveEvent[];
  /** The clinician acknowledges the routed patient. Syncs to her phone like any live response. */
  addCareAck: (text?: string) => void;
  /** The care team reached out about an unanswered check-in ("Reached her", "Left a message"). */
  addCareOutreach: (text: string) => void;
  /** Someone she sent the hand-off to taps "I've called them". Display only. */
  addPartnerCalled: (called911?: boolean) => void;
  /** She tapped "No one picked up" after calling the care line. Display only. */
  addNoAnswer: () => void;
  addCheckin: (kind: CheckinKind, answers: Answers, temperatureC?: number | null, quick?: string | null) => void;
  addCuff: (systolic: number, diastolic: number, heartRate?: number | null) => void;
  reset: () => void;
}

export function useLive(patientId: string | null | undefined): Live {
  const map = useSyncExternalStore(
    subscribeLive,
    () => liveMap,
    () => EMPTY_MAP,
  );
  const responses = (patientId && map[patientId]) || EMPTY;

  const add = useCallback(
    (r: LiveEvent) => {
      if (!patientId) return;
      const cur = readLive();
      writeLive({ ...cur, [patientId]: [...(cur[patientId] ?? []), r] });
    },
    [patientId],
  );
  const addCheckin = useCallback(
    (kind: CheckinKind, answers: Answers, temperatureC?: number | null, quick?: string | null) => {
      const r: Response = { t: Math.round(clock.t), type: "checkin", kind, answers };
      if (temperatureC !== null && temperatureC !== undefined) r.temperature_c = Math.round(temperatureC * 10) / 10;
      if (quick) r.quick = quick;
      add(r);
    },
    [add],
  );
  const addCuff = useCallback(
    (systolic: number, diastolic: number, heartRate?: number | null) => {
      const r: Response = { t: Math.round(clock.t), type: "cuff", systolic, diastolic };
      if (heartRate) r.heart_rate = heartRate;
      add(r);
    },
    [add],
  );
  const addCareAck = useCallback(
    (text?: string) => add({ t: Math.round(clock.t), type: "care_ack", text: text ?? DEFAULT_ACK_TEXT }),
    [add],
  );
  const addCareOutreach = useCallback(
    (text: string) => add({ t: Math.round(clock.t), type: "care_outreach", text }),
    [add],
  );
  const addPartnerCalled = useCallback(
    (called911 = false) =>
      add({
        t: Math.round(clock.t),
        type: "care_partner",
        text: called911 ? "Someone she sent the hand-off to reports having called 911 for her." : "Someone she sent the hand-off to reports having called the care line for her.",
      }),
    [add],
  );
  const addNoAnswer = useCallback(
    () => add({ t: Math.round(clock.t), type: "care_noanswer", text: "She called the care line and nobody picked up." }),
    [add],
  );
  const reset = useCallback(() => {
    if (!patientId) return;
    const cur = { ...readLive() };
    delete cur[patientId];
    writeLive(cur);
  }, [patientId]);

  return useMemo(
    () => ({ responses, addCheckin, addCuff, addCareAck, addCareOutreach, addPartnerCalled, addNoAnswer, reset }),
    [responses, addCheckin, addCuff, addCareAck, addCareOutreach, addPartnerCalled, addNoAnswer, reset],
  );
}

/** Live responses for every patient (the ward list needs all of them). */
export function useAllLive(): Record<string, LiveEvent[]> {
  return useSyncExternalStore(
    subscribeLive,
    () => liveMap,
    () => EMPTY_MAP,
  );
}
