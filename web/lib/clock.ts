"use client";

// The demo clock and the live responses, shared by every page and across browser tabs.
// A small external store mirrored from the server (app/api/live) over server-sent events.
// Hydration-safe: the server snapshot is a fixed "not ready" state.

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { CLOCK_SPEEDS } from "./config";
import { loadIndex } from "./data";
import { setTzOffsetMin } from "./format";
import { isResponse } from "./types";
import type { Answers, CheckinKind, LiveEvent, Response } from "./types";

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

interface ServerClock {
  t: number;
  playing: boolean;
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

interface Snapshot {
  rev: number;
  now: number;
  clock: ServerClock | null;
  live: LiveMap;
  syncs: Record<string, SyncInfo>;
}

const SERVER_CLOCK: ClockState = { t: 0, playing: false, speed: CLOCK_SPEEDS[1].msPerSec, ready: false, range: null };
const EMPTY: LiveEvent[] = [];
const EMPTY_MAP: LiveMap = {};
const EMPTY_SYNCS: Record<string, SyncInfo> = {};
export const DEFAULT_ACK_TEXT = "Acknowledged in the clinician view";

/** Only her own responses (check-in answers and cuff readings), without live care events. */
export function liveResponses(list: LiveEvent[] | null | undefined): Response[] {
  return (list ?? []).filter((r): r is Response => isResponse(r));
}

// The live state lives on the server (app/api/live). Every window holds a copy, updated by a
// server-sent event stream, and writes through POST. Local changes apply at once (optimistic).
let clock: ClockState = SERVER_CLOCK;
let liveMap: LiveMap = EMPTY_MAP;
let syncs: Record<string, SyncInfo> = EMPTY_SYNCS;
let server: ServerClock | null = null;
/** server-time of our own latest clock change and live write: older snapshots never undo them */
let localClockAt = 0;
let localLiveAt = 0;
/** server wall clock minus ours */
let skew = 0;
let connected = false;
const clockListeners = new Set<() => void>();
const liveListeners = new Set<() => void>();
const connListeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;
let started = false;
let es: EventSource | null = null;
let lastClockPost = 0;
let pendingClock: ReturnType<typeof setTimeout> | null = null;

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

function serverT(): number | null {
  if (!server) return null;
  return server.playing ? server.t + ((Date.now() + skew - server.at) / 1000) * server.speed : server.t;
}

function api(body: unknown): void {
  fetch("/api/live", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => {
    /* the stream will resync */
  });
}

function postClock(force = false) {
  const send = () => {
    lastClockPost = Date.now();
    pendingClock = null;
    api({ op: "clock", t: clock.t, playing: clock.playing, speed: clock.speed });
  };
  if (pendingClock) clearTimeout(pendingClock);
  if (force || Date.now() - lastClockPost > 120) send();
  else pendingClock = setTimeout(send, 120);
}

function stopTimer() {
  if (timer) clearInterval(timer);
  timer = null;
}

function startTimer() {
  if (timer) return;
  timer = setInterval(() => {
    if (!clock.playing || !clock.range || !server) return;
    const st = serverT();
    if (st === null) return;
    if (st >= clock.range.end) {
      stopTimer();
      clock = { ...clock, t: clock.range.end, playing: false };
      emitClock();
      postClock(true);
      return;
    }
    clock = { ...clock, t: clamp(st, clock.range) };
    emitClock();
  }, TICK_MS);
}

function applyServerClock() {
  if (!clock.range) return;
  if (!server) {
    // nobody has set a clock yet: start the story at the default moment
    clock = { ...clock, t: clock.range.default, playing: false, ready: true };
    emitClock();
    return;
  }
  clock = { ...clock, t: clamp(serverT() ?? clock.range.default, clock.range), playing: server.playing, speed: server.speed, ready: true };
  emitClock();
  if (server.playing) startTimer();
  else stopTimer();
}

function applySnapshot(s: Snapshot) {
  skew = s.now - Date.now();
  // a snapshot sent before our own latest change is an echo of an older state: skip that part
  if (!s.clock || s.clock.at >= localClockAt - 20) server = s.clock;
  if (s.live !== undefined && s.now >= localLiveAt - 20) {
    liveMap = s.live ?? EMPTY_MAP;
    emitLive();
  }
  syncs = s.syncs ?? EMPTY_SYNCS;
  emitLive();
  applyServerClock();
}

function connect() {
  if (es) es.close();
  es = new EventSource("/api/live/stream");
  es.onopen = () => {
    connected = true;
    connListeners.forEach((l) => l());
  };
  es.onmessage = (ev) => {
    try {
      applySnapshot(JSON.parse(ev.data) as Snapshot);
    } catch {
      /* ignore a bad frame */
    }
  };
  es.onerror = () => {
    connected = false;
    connListeners.forEach((l) => l());
  };
}

function start() {
  if (started || typeof window === "undefined") return;
  started = true;
  loadIndex()
    .then((ix) => {
      setTzOffsetMin(ix.tz_offset_min);
      const range: ClockRange = { ...ix.demo, default: clamp(ix.demo.default, ix.demo) };
      clock = { ...clock, range };
      applyServerClock();
      connect();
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

function localClock(patch: Partial<ClockState>, force = false) {
  localClockAt = Date.now() + skew;
  clock = { ...clock, ...patch };
  // our own change wins locally until the server echoes it back
  server = { t: clock.t, playing: clock.playing, speed: clock.speed, at: Date.now() + skew };
  emitClock();
  if (clock.playing) startTimer();
  else stopTimer();
  postClock(force);
}

export function setT(t: number): void {
  if (!clock.ready) return;
  localClock({ t: clamp(t, clock.range) });
}

export function play(): void {
  if (!clock.ready || !clock.range) return;
  const t = clock.t >= clock.range.end ? clock.range.start : clock.t;
  localClock({ t, playing: true }, true);
}

export function pause(): void {
  localClock({ playing: false }, true);
}

export function setSpeed(msPerSec: number): void {
  localClock({ speed: msPerSec }, true);
}

/** Back to the default demo time, paused. Does not clear live responses (see resetAllLive). */
export function resetClock(): void {
  if (!clock.range) return;
  localClock({ t: clock.range.default, playing: false }, true);
}

export function getClockT(): number {
  return clock.t;
}

/** A clean start in one step: one patient's live events (or everyone's) cleared and the clock set,
 *  paused. With no time given it goes to the demo's default moment, the same one the app opens at. */
export function startScene(patientId: string | null, t?: number): void {
  localClockAt = localLiveAt = Date.now() + skew;
  if (patientId) {
    const next = { ...liveMap };
    delete next[patientId];
    liveMap = next;
  } else {
    liveMap = EMPTY_MAP;
  }
  emitLive();
  const at = t ?? clock.range?.default;
  if (at !== undefined && clock.range) {
    clock = { ...clock, t: clamp(at, clock.range), playing: false };
    server = { t: clock.t, playing: false, speed: clock.speed, at: Date.now() + skew };
    emitClock();
    stopTimer();
  }
  api({ op: "scene", ...(patientId ? { patient: patientId } : {}), ...(at !== undefined ? { t: at } : {}) });
}

export function resetAllLive(): void {
  liveMap = EMPTY_MAP;
  emitLive();
  api({ op: "reset" });
}

function addLive(patientId: string, r: LiveEvent) {
  localLiveAt = Date.now() + skew;
  liveMap = { ...liveMap, [patientId]: [...(liveMap[patientId] ?? []), r] };
  emitLive();
  api({ op: "add", patient: patientId, event: r });
}

function resetLiveFor(patientId: string) {
  localLiveAt = Date.now() + skew;
  const next = { ...liveMap };
  delete next[patientId];
  liveMap = next;
  emitLive();
  api({ op: "reset", patient: patientId });
}

/** Whether the live stream is up (both sides in step). */
export function useConnected(): boolean {
  return useSyncExternalStore(
    (l) => {
      start();
      connListeners.add(l);
      return () => connListeners.delete(l);
    },
    () => connected,
    () => false,
  );
}

/** The last "Sync from Sensor Bio" result per band. */
export function useSyncs(): Record<string, SyncInfo> {
  return useSyncExternalStore(
    subscribeLive,
    () => syncs,
    () => EMPTY_SYNCS,
  );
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
  /** The care team closes the episode (seen, treated or cleared). */
  addResolved: (text?: string) => void;
  addCheckin: (kind: CheckinKind, answers: Answers, temperatureC?: number | null, quick?: string | null) => void;
  addCuff: (systolic: number, diastolic: number, heartRate?: number | null) => void;
  /** How she feels today, 1 (rough) to 5 (great). */
  addMood: (value: number) => void;
  /** A blood pressure reading she takes on her own, outside any check-in. */
  addBpLog: (systolic: number, diastolic: number) => void;
  /** A short message to her care team. */
  addMessage: (text: string) => void;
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
      addLive(patientId, r);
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
  const addResolved = useCallback(
    (text?: string) => add({ t: Math.round(clock.t), type: "care_resolved", text: text ?? "Seen by the care team. Episode closed." }),
    [add],
  );
  const addMood = useCallback((value: number) => add({ t: Math.round(clock.t), type: "mood", value }), [add]);
  const addBpLog = useCallback((systolic: number, diastolic: number) => add({ t: Math.round(clock.t), type: "bp_log", systolic, diastolic }), [add]);
  const addMessage = useCallback((text: string) => add({ t: Math.round(clock.t), type: "her_message", text }), [add]);
  const reset = useCallback(() => {
    if (!patientId) return;
    resetLiveFor(patientId);
  }, [patientId]);

  return useMemo(
    () => ({ responses, addCheckin, addCuff, addCareAck, addCareOutreach, addPartnerCalled, addNoAnswer, addResolved, addMood, addBpLog, addMessage, reset }),
    [responses, addCheckin, addCuff, addCareAck, addCareOutreach, addPartnerCalled, addNoAnswer, addResolved, addMood, addBpLog, addMessage, reset],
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
