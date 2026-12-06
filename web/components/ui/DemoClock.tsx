"use client";

import { useMemo, useState } from "react";
import { startScene, useClock } from "@/lib/clock";
import { CLOCK_SPEEDS, DAY_MS } from "@/lib/config";
import { fmtDay, fmtShortDate, fmtTime, startOfLocalDay } from "@/lib/format";

const STEP_MS = 5 * 60 * 1000;

/** The demo clock: the scrubber that drives every view. Dragging it replays days in seconds. */
export function DemoClock({ className = "" }: { className?: string }) {
  const clock = useClock();
  const { t, range, ready, playing, speed } = clock;
  // Phones: one compact line (play, time, speed). The scrubber and reset open on demand.
  const [open, setOpen] = useState(false);

  const ticks = useMemo(() => {
    if (!range) return [];
    const out: { t: number; pct: number; label: string }[] = [];
    let d = startOfLocalDay(range.start);
    if (d < range.start) d += DAY_MS;
    for (; d <= range.end; d += DAY_MS) {
      out.push({ t: d, pct: ((d - range.start) / (range.end - range.start)) * 100, label: fmtShortDate(d) });
    }
    return out;
  }, [range]);

  const pct = range && ready ? ((t - range.start) / (range.end - range.start)) * 100 : 0;

  const speedIdx = Math.max(0, CLOCK_SPEEDS.findIndex((s) => s.msPerSec === speed));
  const nextSpeed = CLOCK_SPEEDS[(speedIdx + 1) % CLOCK_SPEEDS.length];

  const onReset = () => {
    startScene(null);
    window.scrollTo({ top: 0 });
  };

  return (
    <section
      aria-label="Demo clock"
      data-testid="demo-clock"
      data-open={open ? "true" : "false"}
      className={`relative border-t border-black/[0.06] bg-white/85 backdrop-blur-xl ${className}`}
    >
      {/* phones, collapsed: a thin line shows where the clock is in the range */}
      {!open ? (
        <div aria-hidden className="absolute inset-x-0 top-0 h-[3px] bg-hairline sm:hidden">
          <div className="h-full bg-accent" style={{ width: `${pct}%` }} />
        </div>
      ) : null}
      <div className={`mx-auto flex max-w-[1500px] items-center gap-x-2 gap-y-1 px-3 py-1.5 sm:flex-wrap sm:gap-x-4 sm:px-6 sm:py-2 lg:flex-nowrap ${open ? "flex-wrap" : "flex-nowrap"}`}>
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => (playing ? clock.pause() : clock.play())}
            disabled={!ready}
            aria-label={playing ? "Pause the demo clock" : "Play the demo clock"}
            data-testid="clock-play"
            className="btn btn-primary h-11 w-11 shrink-0 !p-0"
          >
            {playing ? (
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
                <rect x="3" y="2" width="3.5" height="12" rx="1" fill="currentColor" />
                <rect x="9.5" y="2" width="3.5" height="12" rx="1" fill="currentColor" />
              </svg>
            ) : (
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden>
                <path d="M4 2.5v11a.6.6 0 0 0 .9.5l9-5.5a.6.6 0 0 0 0-1L4.9 2a.6.6 0 0 0-.9.5z" fill="currentColor" />
              </svg>
            )}
          </button>
          <div className="min-w-0 leading-tight">
            <div className="tnum whitespace-nowrap text-[0.95rem] font-semibold sm:text-[1.05rem]" data-testid="clock-time">
              {ready ? (
                <>
                  {fmtDay(t)} <span className="font-normal text-muted">·</span> {fmtTime(t)}{" "}
                  <span className="hidden text-[0.74rem] font-normal text-muted sm:inline">Central</span>
                </>
              ) : (
                <span className="inline-block h-4 w-40 animate-pulse rounded-full bg-black/[0.07] align-middle" aria-busy="true" />
              )}
            </div>
          </div>
        </div>

        <div className={`order-last w-full min-w-0 sm:block lg:order-none lg:flex-1 ${open ? "block" : "hidden"}`} id="demo-clock-scrubber">
          <input
            type="range"
            className="clock-range"
            aria-label="Demo time. Drag to replay days in seconds"
            data-testid="clock-range"
            min={range?.start ?? 0}
            max={range?.end ?? 1}
            step={STEP_MS}
            value={ready ? t : 0}
            disabled={!ready}
            style={{ ["--fill" as string]: `${pct}%` }}
            onChange={(e) => clock.setT(Number(e.target.value))}
          />
          <div className="relative mx-[11px] h-[18px]" aria-hidden>
            {ticks.map((k, i) => (
              <div key={k.t} className="absolute top-0 -translate-x-1/2" style={{ left: `${k.pct}%` }}>
                <div className="mx-auto h-[5px] w-px bg-hairline-strong" />
                <div
                  className={`tnum whitespace-nowrap text-[0.7rem] leading-[13px] text-muted ${i % 2 ? "pz-hide hidden sm:block" : ""}`}
                >
                  {k.label}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-2">
          {/* phones, collapsed: one large button that steps through the speeds */}
          <button
            type="button"
            onClick={() => clock.setSpeed(nextSpeed.msPerSec)}
            aria-label={`Clock speed ${CLOCK_SPEEDS[speedIdx].label}. Tap for ${nextSpeed.label}`}
            data-testid="clock-speed-cycle"
            className={`btn tnum h-11 min-w-[3.9rem] !px-2.5 text-[0.84rem] font-bold sm:hidden ${open ? "hidden" : ""}`}
          >
            {CLOCK_SPEEDS[speedIdx].label}
          </button>
          <div
            role="group"
            aria-label="Clock speed"
            className={`overflow-hidden rounded-full bg-black/[0.04] p-0.5 sm:flex ${open ? "flex" : "hidden"}`}
          >
            {CLOCK_SPEEDS.map((s) => (
              <button
                key={s.label}
                type="button"
                aria-pressed={speed === s.msPerSec}
                onClick={() => clock.setSpeed(s.msPerSec)}
                className={`tnum min-h-11 cursor-pointer rounded-full px-3 text-[0.82rem] font-semibold leading-none transition-colors sm:min-h-0 sm:px-2.5 sm:py-1.5 sm:text-[0.76rem] ${
                  speed === s.msPerSec ? "bg-ink text-white" : "bg-transparent text-ink-2 hover:bg-black/5"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              // the next morning, 8 AM Central: last night's band data has synced and been scored
              const day = startOfLocalDay(t) + 8 * 3600 * 1000;
              clock.setT(day > t + 60000 ? day : day + DAY_MS);
            }}
            disabled={!ready || (range ? t >= range.end : true)}
            className={`btn btn-sm min-h-11 sm:inline-flex sm:min-h-8 ${open ? "inline-flex" : "hidden"}`}
            data-testid="clock-next-morning"
            title="Jump to the next morning, when last night's data has come in"
          >
            Next morning ›
          </button>
          <button
            type="button"
            onClick={onReset}
            className={`btn btn-sm min-h-11 sm:inline-flex sm:min-h-8 ${open ? "inline-flex" : "hidden"}`}
            data-testid="clock-reset"
            title="Back to the start of the story and clear answers entered during the demo"
          >
            Reset demo
          </button>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-controls="demo-clock-scrubber"
            aria-label={open ? "Hide the clock scrubber" : "Show the clock scrubber and reset"}
            data-testid="clock-expand"
            className="btn h-11 w-11 shrink-0 !p-0 sm:hidden"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden className={open ? "" : "rotate-180"}>
              <path d="M3 6l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
      </div>
    </section>
  );
}
