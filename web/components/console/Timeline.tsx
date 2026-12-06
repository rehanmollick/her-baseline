"use client";

import { nightLabel } from "@/components/app/common";
import { useState } from "react";
import { MoodFace } from "@/components/her/Daily";
import type { FlagView } from "@/lib/client/types";
import type { Night } from "@/lib/types";
import { Why } from "./Why";
import { fmtShortDate, fmtTime, localDateKey } from "@/lib/format";
import type { EventView } from "@/lib/client/types";

const DOT: Record<string, string> = { engine: "#695a70", rules: "#a53b43", her: "#6e9b84" };

function text(e: EventView): string {
  const d = e.data ?? {};
  switch (e.type) {
    case "night": {
      const label = (d.date ? nightLabel(String(d.date)) : "Night") + (d.late ? " (arrived late, not acted on)" : "");
      if (!d.level) return `${label}: ${lower1(String(d.headline ?? "within her usual range").replace(/\.$/, ""))}`;
      const grade = d.grade === "strong" ? "clear multi-signal change" : d.grade === "mild" ? "mild change" : Number(d.level) >= 2 ? "change" : "one signal, held";
      return `${label}: ${grade} (level ${d.level}), ${lower1(String(d.reason ?? d.headline))}`;
    }
    case "watch_opened":
      return `Quiet watch opened: ${d.reason}`;
    case "checkin_sent":
      return `Check-in sent to her phone: ${d.reason}`;
    case "night_regraded":
      return `${d.date ? nightLabel(String(d.date)) : "A night"} re-scored as more nights came in: level ${d.from} → ${d.to} (${d.grade})`;
    case "band_silent":
      return "No night from her band in over a day: she was asked to check it is charged and worn";
    case "checkin_withheld":
      return `Check-in not sent: she has check-ins turned off (${d.reason}). The care team decides whether to reach out`;
    case "checkin_reminded":
      return "Reminder sent to her phone: the check-in is still waiting";
    case "checkin_overdue":
      return `No answer after ${d.hours} h: the care team should reach out`;
    case "checkin_expired":
      return "Check-in lapsed: she was back in range before answering";
    case "checkin_answered":
      return d.quick === "rough_night" ? "She answered with one tap: rough night, she's fine" : `She answered the check-in${Object.values((d.answers as Record<string, boolean>) ?? {}).some(Boolean) ? " (with symptoms)" : " (no symptoms)"}${d.temperature_c ? `, ${d.temperature_c} °C` : ""}`;
    case "reading":
      return `Cuff ${d.systolic}/${d.diastolic}${d.checkin ? "" : ", logged on her own"}`;
    case "routed":
      return `Rules routed: ${d.route}`;
    case "acknowledged":
      return `${e.actorName ?? e.actor} acknowledged`;
    case "called":
      return `${e.actorName ?? e.actor} called her`;
    case "resolved":
      return e.actor === "engine" || e.actor === "rules" ? `Closed: ${d.resolution}` : `${e.actorName ?? e.actor} resolved${d.resolution ? `: ${d.resolution}` : d.note ? `: ${d.note}` : ""}`;
    case "assigned":
      return `${e.actorName ?? e.actor} assigned the flag`;
    case "note":
      return `${e.actorName ?? e.actor}: ${d.text}`;
    case "mood":
      return "She logged her mood";
    case "message":
      return `She wrote: “${d.text}”`;
    case "care_message":
      return `${e.actorName ?? e.actor} wrote: “${d.text}”`;
    case "settings":
      return "She changed her settings";
    default:
      return e.type;
  }
}

function NightRow({ e, night, label }: { e: EventView; night: Night | null; label: string }) {
  const [open, setOpen] = useState(false);
  if (!night) return <span>{label}</span>;
  return (
    <span className="block">
      <button type="button" onClick={() => setOpen(!open)} className="cursor-pointer text-left hover:underline" aria-expanded={open} data-testid="night-row">
        {label}
      </button>
      {open ? (
        <span className="mt-2 block rounded-xl bg-white p-4 ring-1 ring-[#5d2d4c]/[0.06]" data-testid="night-why">
          <Why flag={{ reason: String(e.data?.headline ?? "") } as FlagView} night={night} checkin={null} />
        </span>
      ) : null}
    </span>
  );
}

export function Timeline({ events, nights = [] }: { events: EventView[]; nights?: Night[] }) {
  const byDate = new Map(nights.map((n) => [n.date, n]));
  const days: { key: string; t: number; items: EventView[] }[] = [];
  for (const e of events) {
    const k = localDateKey(e.t);
    const last = days[days.length - 1];
    if (last?.key === k) last.items.push(e);
    else days.push({ key: k, t: e.t, items: [e] });
  }
  if (!events.length) return <p className="py-10 text-center text-muted">Nothing yet.</p>;
  return (
    <div className="space-y-6" data-testid="timeline">
      {days.map((d) => (
        <section key={d.key}>
          <div className="mb-2 text-[0.75rem] font-semibold uppercase tracking-[0.06em] text-muted">{fmtShortDate(d.t)}</div>
          <ol className="space-y-0">
            {d.items.map((e) => (
              <li key={e.id} className="flex items-start gap-3 border-l border-[#5d2d4c]/[0.08] py-1.5 pl-4" data-testid={`event-${e.type}`}>
                <span className="-ml-[21px] mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ring-4 ring-[#fcedf6]" style={{ background: DOT[e.actor] ?? "#8c2c64" }} />
                <span className="tnum w-[64px] shrink-0 text-[0.8rem] text-muted">{fmtTime(e.t)}</span>
                <span className={`min-w-0 text-[0.9rem] ${e.type === "night" && !e.data?.level ? "text-muted" : "text-ink"}`}>
                  {e.type === "night" ? (
                    <NightRow e={e} night={byDate.get(String(e.data?.date)) ?? null} label={text(e)} />
                  ) : e.type === "mood" ? (
                    <span className="inline-flex items-center gap-2">
                      {text(e)} <MoodFace v={Number(e.data?.value)} size={18} />
                    </span>
                  ) : (
                    text(e)
                  )}
                </span>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}

/** Lower-case the first letter to run on from a colon, but never an acronym ("HRV", not "hRV"). */
function lower1(s: string): string {
  return /^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s;
}
