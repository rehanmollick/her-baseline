"use client";

import { useMemo } from "react";
import { resetAllLive, useClock } from "@/lib/clock";
import { CLOCK_SPEEDS, DAY_MS } from "@/lib/config";
import { fmtDay, fmtShortDate, fmtTime, startOfLocalDay } from "@/lib/format";

const STEP_MS = 5 * 60 * 1000;

/** The demo clock: the scrubber that drives every view. Dragging it replays days in seconds. */
export function DemoClock({ className = "" }: { className?: string }) {
  const clock = useClock();
  const { t, range, ready, playing, speed } = clock;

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

  const onReset = () => {
    resetAllLive();
    clock.reset();
  };

  return (
    <section
      aria-label="Demo clock"
      data-testid="demo-clock"
      className={`border-t-2 border-accent bg-surface shadow-[0_-6px_24px_rgba(20,33,30,0.10)] ${className}`}
    >
      <div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2 sm:px-6 lg:flex-nowrap">
        <div className="flex min-w-0 items-center gap-3">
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
            <div className="eyebrow !text-accent">Demo clock</div>
            <div className="tnum whitespace-nowrap text-[1.12rem] font-bold" data-testid="clock-time">
              {ready ? (
                <>
                  {fmtDay(t)} <span className="font-normal text-muted">·</span> {fmtTime(t)}{" "}
                  <span className="text-[0.72rem] font-normal text-muted">Central</span>
                </>
              ) : (
                <span className="text-muted">Loading…</span>
              )}
            </div>
          </div>
        </div>

        <div className="order-last w-full min-w-0 lg:order-none lg:flex-1">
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
                  className={`tnum whitespace-nowrap text-[0.66rem] leading-[13px] text-muted ${i % 2 ? "hidden sm:block" : ""}`}
                >
                  {k.label}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-2">
          <div role="group" aria-label="Clock speed" className="flex overflow-hidden rounded-full border-[1.5px] border-hairline-strong">
            {CLOCK_SPEEDS.map((s) => (
              <button
                key={s.label}
                type="button"
                aria-pressed={speed === s.msPerSec}
                onClick={() => clock.setSpeed(s.msPerSec)}
                className={`tnum px-2.5 py-1.5 text-[0.76rem] font-bold leading-none ${
                  speed === s.msPerSec ? "bg-accent text-white" : "bg-surface text-ink-2 hover:bg-accent-soft"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
          <button type="button" onClick={onReset} className="btn btn-sm" data-testid="clock-reset" title="Back to the default demo time and clear answers entered during the demo">
            Reset demo
          </button>
        </div>
      </div>
    </section>
  );
}
