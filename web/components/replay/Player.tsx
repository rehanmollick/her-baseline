"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { LevelChip } from "@/components/ui/LevelChip";
import { capitalize, fmtDateKey, fmtSigned, fmtTime } from "@/lib/format";
import { geomFor, Stage, type Geom } from "./Stage";
import { burstKind, WAVELENGTHS, type Burst, type ReplayNight, type ReplayRecord, type Wavelength } from "./types";

/** The whole night plays in this long at 1x. */
const NIGHT_MS = 20000;
const SPEEDS = [0.5, 1, 2] as const;
const SCRUB_MAX = 1000;

const CSS = `
@keyframes rp-pop { from { opacity: 0; transform: scale(0.35); } to { opacity: 1; transform: none; } }
.rp-pop { transform-box: fill-box; transform-origin: center; animation: rp-pop 260ms cubic-bezier(0.2, 0.9, 0.3, 1.2) both; }
@keyframes rp-rise { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
.rp-rise { animation: rp-rise 520ms cubic-bezier(0.2, 0.8, 0.2, 1) both; }
`;

function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function Tally({ big, small, label, sub, testid, strong = false }: { big: string; small?: string; label: string; sub: string; testid?: string; strong?: boolean }) {
  return (
    <div className={`rounded-xl bg-surface p-3 xl:px-3 xl:py-2.5 ${strong ? "border-2 border-ink" : "border border-hairline"}`} data-testid={testid}>
      <div className="tnum font-title text-[2rem] font-medium leading-none whitespace-nowrap">
        {big}
        {small ? <span className="text-[1.15rem]"> {small}</span> : null}
      </div>
      <div className="mt-1.5 font-bold leading-tight">{label}</div>
      <div className="tnum text-[0.84rem] leading-snug text-muted">{sub}</div>
    </div>
  );
}

const KIND_TEXT = {
  trusted: "trusted",
  weak: "untrusted: the pulse is under the floor",
  disagree: "untrusted: the wavelengths do not agree",
  moving: "wrist moving, not counted",
} as const;

function latestText(b: Burst): string {
  const parts = [fmtTime(b.t), b.still ? "wrist still" : "wrist moving"];
  if (b.status === "agree") parts.push("three wavelengths agree");
  else {
    const names = (b.odd ?? []).map((k) => WAVELENGTHS.find((w) => w.key === k)?.label.toLowerCase() ?? k).join(" and ");
    parts.push((b.odd ?? []).length === 3 ? `all three ${b.status === "no_beats" ? "dropped out" : "disagreed"}` : names ? `${names} ${b.status === "no_beats" ? "dropped out" : "disagreed"}` : "wavelengths do not agree");
  }
  if (b.pulse_pct !== null) parts.push(`pulse ${b.pulse_pct.toFixed(2)}%`);
  if (b.hr !== null && b.status === "agree") parts.push(`ours ${b.hr.toFixed(1)} bpm`);
  if (b.api_hr !== null) parts.push(`Sensor Bio ${b.api_hr.toFixed(1)} bpm`);
  return parts.join(" · ");
}

export function Player({
  date,
  night,
  record,
  floorPct,
  medianPct,
  floorShare,
  nightShare,
}: {
  date: string;
  night: ReplayNight;
  record: ReplayRecord | null;
  floorPct: number;
  medianPct: number;
  floorShare: number;
  nightShare: number;
}) {
  const { onset_ms: onset, wake_ms: wake, bursts } = night;
  const span = Math.max(1, wake - onset);

  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<number>(1);
  const [seen, setSeen] = useState(0);
  const [atEnd, setAtEnd] = useState(false);
  const [width, setWidth] = useState(0);

  // Playback position lives outside React: 0 = sleep onset, 1 = wake.
  const pRef = useRef(0);
  const speedRef = useRef(1);
  const geomRef = useRef<Geom>(geomFor(0));
  const seenRef = useRef(0);
  const endRef = useRef(false);
  const labelRef = useRef("");
  const playedToEndRef = useRef(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const lineRef = useRef<HTMLDivElement | null>(null);
  const clipRef = useRef<SVGRectElement | null>(null);
  const timeRef = useRef<HTMLSpanElement | null>(null);
  const rangeRef = useRef<HTMLInputElement | null>(null);
  const verdictRef = useRef<HTMLDivElement | null>(null);

  /** Per-frame work: move the playhead, reveal the Sensor Bio line, move the scrubber, set the
   * clock text. Writes only (transform, attributes, text), so no layout is read back. */
  const position = useCallback(
    (p: number) => {
      const g = geomRef.current;
      const px = g.padL + p * g.plotW;
      if (lineRef.current) lineRef.current.style.transform = `translate3d(${px.toFixed(2)}px,0,0)`;
      if (clipRef.current) clipRef.current.setAttribute("width", px.toFixed(1));
      const label = fmtTime(onset + p * span);
      if (label !== labelRef.current) {
        labelRef.current = label;
        if (timeRef.current) timeRef.current.textContent = label;
        if (rangeRef.current) rangeRef.current.setAttribute("aria-valuetext", label);
      }
      const range = rangeRef.current;
      if (range) {
        const v = String(Math.round(p * SCRUB_MAX));
        if (range.value !== v) range.value = v;
        range.style.setProperty("--fill", `${(p * 100).toFixed(2)}%`);
      }
    },
    [onset, span],
  );

  /** position() plus the two things React draws: how many bursts have arrived, and whether it is morning. */
  const paint = useCallback(
    (p: number) => {
      position(p);
      const t = onset + p * span;
      let n = 0;
      if (p >= 1) n = bursts.length;
      else while (n < bursts.length && bursts[n].t <= t) n++;
      if (n !== seenRef.current) {
        seenRef.current = n;
        setSeen(n);
      }
      const end = p >= 1;
      if (end !== endRef.current) {
        endRef.current = end;
        setAtEnd(end);
      }
    },
    [position, bursts, onset, span],
  );

  const seek = useCallback(
    (p: number) => {
      const c = Math.max(0, Math.min(1, p));
      pRef.current = c;
      playedToEndRef.current = false;
      setPlaying(false);
      paint(c);
    },
    [paint],
  );

  const restart = useCallback(() => {
    pRef.current = 0;
    paint(0);
    setPlaying(true);
  }, [paint]);

  const toggle = useCallback(() => {
    if (pRef.current >= 1) {
      restart();
      return;
    }
    setPlaying((v) => !v);
  }, [restart]);

  // The clock: one requestAnimationFrame loop while playing.
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(100, Math.max(0, now - last));
      last = now;
      let p = pRef.current + (dt * speedRef.current) / NIGHT_MS;
      if (p >= 1) {
        p = 1;
        pRef.current = p;
        playedToEndRef.current = true;
        paint(p);
        setPlaying(false);
        return;
      }
      pRef.current = p;
      paint(p);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, paint]);

  // Autoplay once on load. With reduced motion, start at the end state instead.
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        pRef.current = 1;
        paint(1);
      } else {
        setPlaying(true);
      }
    });
    return () => cancelAnimationFrame(id);
  }, [paint]);

  // Stage width (drawn in real pixels so type stays the same size on a phone and on a projector).
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const w = Math.floor(entries[0].contentRect.width);
      setWidth((prev) => (prev === w ? prev : w));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useLayoutEffect(() => {
    geomRef.current = geomFor(width);
    position(pRef.current);
  }, [width, position]);

  // When the night plays through to morning, bring the verdict into view.
  useEffect(() => {
    if (atEnd && playedToEndRef.current) verdictRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [atEnd]);

  // Keyboard: space toggles play, arrow keys scrub.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      const tag = el?.tagName ?? "";
      const ownRange = el === rangeRef.current;
      if (!ownRange && (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el?.isContentEditable)) return;
      if (e.key === " " || e.code === "Space") {
        if (tag === "BUTTON" || tag === "A") return;
        e.preventDefault();
        toggle();
      } else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        seek(pRef.current + (e.key === "ArrowRight" ? 0.02 : -0.02));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle, seek]);

  // ---- running tallies over the bursts that have arrived ----
  const shown = bursts.slice(0, seen);
  const still = shown.filter((b) => b.still);
  const agree = still.filter((b) => b.status === "agree").length;
  const trusted = still.filter((b) => b.trusted).length;
  const fails: Record<Wavelength, number> = { green: 0, red: 0, ir: 0 };
  for (const b of still) if (b.status !== "agree") for (const k of b.odd ?? []) fails[k]++;
  const worst = WAVELENGTHS.map((w) => ({ ...w, n: fails[w.key] })).sort((a, b) => b.n - a.n);
  const tie = worst[0].n > 0 && worst[1].n === worst[0].n;
  const diffs = shown.filter((b) => b.trusted && b.hr !== null && b.api_hr !== null).map((b) => Math.abs((b.hr as number) - (b.api_hr as number)));
  const medDiff = median(diffs);
  const latest = seen > 0 ? bursts[seen - 1] : null;
  const geom = geomFor(width);

  // ---- morning ----
  const rt = record?.raw_trust ?? null;
  const res = record?.result ?? null;
  const moved = res ? res.signals.filter((s) => res.moved.includes(s.key)) : [];
  const drift = record?.pulse_drift;
  const fullStill = bursts.filter((b) => b.still);
  const fullAgree = fullStill.filter((b) => b.status === "agree").length;

  return (
    <div className="flex flex-col gap-5">
      <style>{CSS}</style>

      <section className="card p-4 sm:p-6">
        {/* ---------------- transport ---------------- */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-3">
          <button type="button" className="btn btn-primary min-w-[6.6rem]" onClick={toggle} data-testid="replay-play" aria-label={playing ? "Pause" : atEnd ? "Play again" : "Play"}>
            <svg width="13" height="14" viewBox="0 0 13 14" aria-hidden>
              {playing ? (
                <g fill="currentColor">
                  <rect x="1" y="1" width="4" height="12" rx="1" />
                  <rect x="8" y="1" width="4" height="12" rx="1" />
                </g>
              ) : (
                <path d="M2 1.2 L12 7 L2 12.8 Z" fill="currentColor" />
              )}
            </svg>
            {playing ? "Pause" : atEnd ? "Replay" : "Play"}
          </button>
          <button type="button" className="btn" onClick={restart} data-testid="replay-restart">
            Restart
          </button>
          <div className="flex items-center gap-1" role="group" aria-label="Replay speed">
            {SPEEDS.map((s) => (
              <button
                key={s}
                type="button"
                className="btn btn-sm tnum"
                aria-pressed={speed === s}
                title={`Whole night in about ${Math.round(NIGHT_MS / 1000 / s)} seconds`}
                onClick={() => {
                  speedRef.current = s;
                  setSpeed(s);
                }}
              >
                {s}x
              </button>
            ))}
          </div>
          <div className="ml-auto flex items-baseline gap-2">
            <span className="text-[0.84rem] text-muted">Night of {fmtDateKey(date)} · Central time</span>
            <span ref={timeRef} className="tnum font-title inline-block min-w-[6.4rem] text-right text-[2.1rem] font-medium leading-none" data-testid="replay-time" aria-live="off">
              {fmtTime(onset)}
            </span>
          </div>
        </div>
        <div className="mt-3">
          <input
            ref={rangeRef}
            type="range"
            min={0}
            max={SCRUB_MAX}
            step={1}
            defaultValue={0}
            className="clock-range"
            aria-label="Position in the night, from sleep onset to wake"
            data-testid="replay-scrub"
            onChange={(e) => seek(Number(e.currentTarget.value) / SCRUB_MAX)}
          />
          <div className="tnum flex justify-between text-[0.8rem] text-muted">
            <span>Asleep {fmtTime(onset)}</span>
            <span className="hidden sm:inline">Space plays and pauses; arrow keys scrub</span>
            <span>Awake {fmtTime(wake)}</span>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-x-6 gap-y-3 xl:grid-cols-[minmax(0,1fr)_15.5rem]">
        {/* ---------------- running tallies ---------------- */}
        <div className="grid grid-cols-2 content-start gap-3 lg:grid-cols-5 xl:order-last xl:grid-cols-1 xl:gap-2.5">
          <Tally big={String(seen)} small={`of ${bursts.length}`} label="bursts of raw PPG seen" sub={`${still.length} still, ${shown.length - still.length} moving`} />
          <Tally big={String(agree)} small={`of ${still.length}`} label="three wavelengths agree" sub="still bursts, within 2 bpm" testid="replay-tally-agree" />
          <Tally big={String(trusted)} small={`of ${still.length}`} label="trusted" sub="agree, and the pulse is at or above the floor" testid="replay-tally-trusted" strong />
          <Tally
            big={worst[0].n === 0 ? "None" : tie ? "Tie" : worst[0].label}
            label="failed most often"
            sub={worst[0].n === 0 ? "no wavelength has dropped out or disagreed yet" : worst.filter((w) => w.n > 0).map((w) => `${w.label.toLowerCase()} ${w.n}`).join(", ") + ": dropped out or disagreed"}
          />
          <div className="col-span-2 lg:col-span-1 xl:col-span-1">
            <Tally
              big={medDiff === null ? "n/a" : medDiff.toFixed(1)}
              small={medDiff === null ? undefined : "bpm"}
              label="median gap to Sensor Bio"
              sub={`our heart rate against /v1/biometrics, ${diffs.length} trusted bursts`}
            />
          </div>
        </div>

        <div className="min-w-0">
        {/* ---------------- latest burst ---------------- */}
        <div className="flex min-h-[2.6rem] flex-wrap items-center gap-x-2 gap-y-0.5 rounded-lg border border-hairline bg-surface-2 px-3 py-1.5 text-[0.9rem] leading-snug" aria-live="off">
          <span className="eyebrow">Latest burst</span>
          {latest ? (
            <>
              <span className="tnum">{latestText(latest)}</span>
              <span className="font-bold">→ {KIND_TEXT[burstKind(latest)]}</span>
            </>
          ) : (
            <span className="text-muted">waiting for the first burst after sleep onset</span>
          )}
        </div>

        {/* ---------------- the stage ---------------- */}
        <div ref={stageRef} className="relative mt-3" data-testid="replay-stage">
          {width > 0 ? (
            <Stage bursts={bursts} seen={seen} onset={onset} wake={wake} geom={geom} floorPct={floorPct} medianPct={medianPct} floorShare={floorShare} clipRef={clipRef} />
          ) : (
            <div className="h-[520px]" />
          )}
          <div ref={lineRef} aria-hidden className="pointer-events-none absolute bottom-0 left-0 top-0 w-0" style={{ willChange: "transform" }}>
            <div className="absolute bottom-0 top-[24px] -ml-px w-[2px] rounded-full bg-accent opacity-80" />
            <div className="absolute top-[22px] z-20 -ml-[5px] h-[10px] w-[10px] rounded-full bg-accent" />
          </div>
        </div>
        </div>
        </div>
      </section>

      {/* ---------------- morning ---------------- */}
      <div ref={verdictRef}>
        {atEnd ? (
          <section className="card rp-rise border-2 border-ink p-4 sm:p-6" data-testid="replay-verdict">
            <div className="eyebrow">Morning · awake {fmtTime(wake)} · night of {fmtDateKey(date)}</div>
            <h2 className="section-title mt-1">What the engine concluded</h2>
            <div className="mt-3 grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div>
                <div className="text-[0.84rem] font-bold text-muted">1. Can this night&apos;s raw PPG be trusted?</div>
                {rt ? (
                  <>
                    <p className="mt-1 text-[1.2rem] font-bold leading-snug" data-testid="replay-trust">
                      <span className={`mr-2 inline-block rounded-md border-[1.5px] border-ink px-2 py-0.5 align-[0.1em] text-[0.82rem] tracking-[0.06em] ${rt.trusted ? "bg-ink text-white" : "border-dashed bg-surface text-ink"}`}>
                        {rt.trusted ? "TRUSTED" : "UNTRUSTED"}
                      </span>
                      <span className="tnum">
                        {rt.trusted
                          ? `${rt.trusted_bursts} of ${rt.bursts_checked} still bursts trusted`
                          : rt.weak_pulse && rt.median_pulse_pct != null
                            ? `weak pulse ${rt.median_pulse_pct.toFixed(2)}% against the usual ${(rt.own_median_pulse_pct ?? medianPct).toFixed(2)}%: the band was probably loose`
                            : `only ${rt.trusted_bursts} of ${rt.bursts_checked} still bursts trusted`}
                      </span>
                    </p>
                    <p className="mt-2 max-w-[62ch] text-[0.95rem]">
                      {rt.trusted ? (
                        <>
                          A night is trusted when at least <span className="tnum">{Math.round(nightShare * 100)}%</span> of its still bursts are: the three
                          wavelengths agree on the heart rate and the pulse is at or above <span className="tnum">{Math.round(floorShare * 100)}%</span> of
                          her own median. This night feeds the pulse-shape work and the baseline for other nights.
                        </>
                      ) : (
                        <>
                          No pulse-shape drift is computed for this night and it is kept out of the baseline for other nights. Only{" "}
                          <span className="tnum">
                            {rt.trusted_bursts} of {rt.bursts_checked}
                          </span>{" "}
                          still bursts were trusted, although the three wavelengths agreed on <span className="tnum">{fullAgree}</span>: agreement alone would
                          have passed this night. Pulse size is what caught it.
                        </>
                      )}
                    </p>
                  </>
                ) : (
                  <p className="mt-1 text-muted">No trust record for this night.</p>
                )}
                {typeof drift === "number" ? (
                  <p className="tnum mt-2 max-w-[62ch] text-[0.95rem]" data-testid="replay-drift">
                    <strong>Pulse-shape drift {fmtSigned(drift, 1)}</strong>:{" "}
                    {record?.pulse_screen_positive ? "positive, one night only: watched, never acted on." : "not positive. Nothing to watch."}
                  </p>
                ) : null}
              </div>

              <div className="lg:border-l lg:border-hairline lg:pl-5">
                <div className="text-[0.84rem] font-bold text-muted">2. Did her night move away from her own baseline?</div>
                {res ? (
                  <>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                      <LevelChip level={res.level} size="lg" showNumber />
                      <span className="text-[1.2rem] font-bold leading-snug">{res.headline}</span>
                    </div>
                    {moved.length ? (
                      <ul className="tnum mt-2 list-disc pl-5 text-[0.95rem]">
                        {moved.map((s) => (
                          <li key={s.key}>{capitalize(s.text)}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-2 text-[0.95rem]">{res.detail}</p>
                    )}
                    {res.level > 0 ? <p className="mt-2 max-w-[62ch] text-[0.95rem]">{res.level_reason}</p> : null}
                    <p className="mt-1 text-[0.95rem]">
                      <strong>Confidence: {res.confidence.label}</strong>
                      {res.confidence.reasons.length ? ` (${res.confidence.reasons.join("; ")})` : ""}
                    </p>
                    <p className="mt-1 text-[0.84rem] text-muted">Nightly values from the Sensor Bio API sleep summary, scored against her own earlier nights.</p>
                  </>
                ) : (
                  <p className="mt-1 text-muted">No engine result for this night.</p>
                )}
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-hairline pt-3">
              <Link href="/patient/R-01" className="link font-bold">
                See this night on the patient page
              </Link>
              <Link href="/sensor-bio" className="link font-bold">
                How the trust rule works
              </Link>
              <span className="text-[0.84rem] text-muted">
                This wearer is a hackathon volunteer, not a postpartum patient. The engine flags and routes; it never diagnoses.
              </span>
            </div>
          </section>
        ) : (
          <div className="rounded-[14px] border border-dashed border-hairline-strong px-4 py-4 text-[0.95rem] text-muted sm:px-6" data-testid="replay-verdict-pending">
            <span className="eyebrow mr-2">Morning</span>
            The verdict for this night appears when the playhead reaches {fmtTime(wake)}.
          </div>
        )}
      </div>
    </div>
  );
}
