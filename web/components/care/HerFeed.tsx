"use client";

// What she has shared from her phone outside any check-in: how she has felt this week, readings she
// logged on her own, and messages. Shown to her care team next to the band's view.

import { MoodFace } from "@/components/her/Daily";
import { DAY_MS } from "@/lib/config";
import { fmtShortDate, fmtTime, localDateKey, startOfLocalDay } from "@/lib/format";
import { dailyEvents } from "@/lib/liveState";
import { evaluateBp } from "@/lib/rules";
import type { LiveEvent } from "@/lib/types";

export function HerFeed({ live, t, compact = false }: { live: LiveEvent[]; t: number; compact?: boolean }) {
  const daily = dailyEvents(live, t);
  if (!daily.length) return null;
  const today = startOfLocalDay(t);
  const days = Array.from({ length: 7 }, (_, i) => today - (6 - i) * DAY_MS);
  const moodBy = new Map<string, number>();
  for (const e of daily) if (e.type === "mood" && e.value) moodBy.set(localDateKey(e.t), e.value);
  const notes = daily.filter((e) => e.type !== "mood").slice(-(compact ? 2 : 4)).reverse();
  return (
    <section className={`rounded-[22px] bg-[#f6f5f1] ${compact ? "px-4 py-3" : "px-5 py-4"}`} data-testid="her-feed">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="text-[0.8rem] font-semibold uppercase tracking-[0.08em] text-muted">From her phone</div>
        {moodBy.size ? (
          <div className="flex items-end gap-1.5" data-testid="mood-trend" aria-label="How she felt, last 7 days">
            <span className="mr-1 text-[0.8rem] text-muted">How she feels</span>
            {days.map((d) => {
              const v = moodBy.get(localDateKey(d));
              return v ? <MoodFace key={d} v={v} size={22} /> : <span key={d} className="mb-[8px] h-1.5 w-[22px] rounded-full bg-black/[0.07]" />;
            })}
          </div>
        ) : null}
      </div>
      {notes.length ? (
        <ul className="mt-2.5 space-y-1.5 text-[0.92rem]">
          {notes.map((e) => {
            const bp = e.type === "bp_log" ? evaluateBp([{ systolic: e.systolic!, diastolic: e.diastolic! }]) : null;
            return (
              <li key={e.t + e.type} className="flex items-baseline gap-2" data-testid={`feed-${e.type}`}>
                <span className="tnum shrink-0 text-[0.78rem] text-muted">
                  {fmtShortDate(e.t)} {fmtTime(e.t)}
                </span>
                {e.type === "her_message" ? (
                  <span className="text-ink">&ldquo;{e.text}&rdquo;</span>
                ) : (
                  <span className="text-ink">
                    Logged <b className="tnum">{e.systolic}/{e.diastolic}</b>
                    {bp && (bp.level ?? 0) >= 3 ? <span className="ml-1.5 font-semibold text-[#b4232b]">severe range</span> : bp && bp.route?.includes("high") ? <span className="ml-1.5 font-semibold text-[#a3441a]">above range</span> : <span className="ml-1.5 text-muted">in range</span>}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
