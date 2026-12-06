"use client";

// Her everyday app below the orb: last night in plain words, how she feels today, her week, a
// blood pressure reading whenever she wants, and her care team one tap away.
// A quiet watch is for the care team only, so nothing here ever hints at one.

import { nightLabel, useDialog } from "@/components/app/common";
import { useState, type ReactNode } from "react";
import { fmtTempDelta, fmtTime, localDateKey, type TempUnit } from "@/lib/format";
import type { DailyEvent, Night } from "@/lib/types";

export const MOODS = [
  { v: 1, label: "Rough", color: "#a53b43" },
  { v: 2, label: "Low", color: "#b9813a" },
  { v: 3, label: "Okay", color: "#c9963f" },
  { v: 4, label: "Good", color: "#7fbf6a" },
  { v: 5, label: "Great", color: "#6e9b84" },
] as const;

export function MoodFace({ v, size = 34, muted = false }: { v: number; size?: number; muted?: boolean }) {
  const m = MOODS[Math.min(4, Math.max(0, v - 1))];
  // mouth from frown (1) to big smile (5)
  const curve = [-5, -2.5, 0, 3, 5.5][m.v - 1];
  return (
    <svg width={size} height={size} viewBox="0 0 34 34" aria-label={m.label} role="img">
      <circle cx="17" cy="17" r="16" fill={muted ? "#ecdfea" : m.color} />
      <circle cx="12" cy="14" r="1.9" fill={muted ? "#afa5bd" : "#fff"} />
      <circle cx="22" cy="14" r="1.9" fill={muted ? "#afa5bd" : "#fff"} />
      <path d={`M10.5 ${21 - curve / 2} Q17 ${21 + curve} 23.5 ${21 - curve / 2}`} fill="none" stroke={muted ? "#afa5bd" : "#fff"} strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

function Card({ children, className = "", testid }: { children: ReactNode; className?: string; testid?: string }) {
  return (
    <div className={`rounded-[24px] bg-white p-4 ring-1 ring-[#5d2d4c]/[0.05] ${className}`} data-testid={testid}>
      {children}
    </div>
  );
}

function hm(h: number) {
  return `${Math.floor(h)}h ${String(Math.round((h % 1) * 60)).padStart(2, "0")}m`;
}

const SIG_NAME: Record<string, string> = { hr: "Heart rate", resp: "breathing", temp: "temperature", hrv: "HRV" };

/** Last night for her, in plain words. Level 0 and 1 read the same: a watch is not hers to worry about. */
export function herNightWords(n: Night): string {
  const r = n.result;
  if (r.grade === "unscored") return "Still learning your normal.";
  if (r.level >= 2) return "A little different from your usual.";
  if (r.grade === "none") {
    const have = ["hr", "resp", "temp"].filter((k) => r.signals.some((s) => s.key === k)).map((k) => SIG_NAME[k]);
    const list = have.length > 1 ? have.slice(0, -1).join(", ") + " and " + have[have.length - 1] : (have[0] ?? "Your signals");
    return `${list[0].toUpperCase()}${list.slice(1)} ${have.length === 1 ? "was" : "were"} inside your usual range.`;
  }
  return "A small change. Nothing for you to do.";
}

export function LastNightCard({ night, onOpen, now, unit = "C" }: { night: Night; onOpen: () => void; now?: number; unit?: TempUnit }) {
  const stale = now ? now - night.t > 36 * 3600_000 : false;
  const temp = night.result.signals.find((s) => s.key === "temp");
  return (
    <button type="button" onClick={onOpen} className="block w-full cursor-pointer text-left" data-testid="last-night">
      <Card>
        <div className="flex items-baseline justify-between">
          <span className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">{stale ? "Latest night" : "Last night"}</span>
          <span className="text-[13px] text-muted">{nightLabel(night.date).replace("Night of ", "")}</span>
        </div>
        <p className="mt-1.5 text-[17px] font-medium leading-snug text-ink" data-testid="last-night-words">
          {herNightWords(night)}
        </p>
        <div className="mt-3 grid grid-cols-3 gap-2 text-[13px] text-muted">
          <span>
            Sleep <b className="tnum block text-[17px] font-semibold text-ink">{hm(night.asleep_hours)}</b>
          </span>
          <span>
            Heart <b className="tnum block text-[17px] font-semibold text-ink">{night.hr !== null ? Math.round(night.hr) : "–"}</b>
          </span>
          <span>
            {temp ? "Temp" : "Breathing"}{" "}
            <b className="tnum block text-[17px] font-semibold text-ink">
              {temp ? (Math.abs(temp.delta) < 0.05 ? "usual" : fmtTempDelta(temp.delta, unit)) : night.resp !== null ? night.resp.toFixed(0) : "–"}
            </b>
          </span>
        </div>
      </Card>
    </button>
  );
}

export function MoodCard({ today, onPick }: { today: number | null; onPick: (v: number) => void }) {
  return (
    <Card testid="mood-card">
      <div className="flex items-baseline justify-between">
        <span className="text-[16px] font-semibold text-ink">How are you feeling today?</span>
        {today ? (
          <span key={today} className="hb-rise text-[13px] font-medium text-[#3f6b55]" data-testid="mood-saved">
            Saved
          </span>
        ) : null}
      </div>
      <div className="mt-3 flex justify-between">
        {MOODS.map((m) => (
          <button
            key={m.v}
            type="button"
            onClick={() => onPick(m.v)}
            data-testid={`mood-${m.v}`}
            aria-pressed={today === m.v}
            className={`flex cursor-pointer flex-col items-center gap-1 rounded-2xl px-1.5 py-1 transition-transform active:scale-95 ${today === m.v ? "bg-[#5d2d4c]/[0.05]" : ""}`}
          >
            <span className={`transition-transform ${today === m.v ? "scale-110" : today ? "opacity-50" : ""}`}>
              <MoodFace v={m.v} size={38} />
            </span>
            <span className={`text-[11px] font-medium ${today === m.v ? "text-ink" : "text-muted"}`}>{m.label}</span>
          </button>
        ))}
      </div>
    </Card>
  );
}

export function WeekStrip({ nights, onOpen }: { nights: Night[]; onOpen: (n: Night) => void }) {
  return (
    <Card testid="week">
      <div className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">Your week</div>
      <div className="mt-3 grid grid-cols-7 gap-1">
        {nights.map((n) => {
          const out = n.result.level >= 2;
          return (
            <button key={n.date} type="button" onClick={() => onOpen(n)} className="flex cursor-pointer flex-col items-center gap-1.5 rounded-xl py-1.5 hover:bg-[#5d2d4c]/[0.04]" data-testid={`week-${n.date}`}>
              <span className="text-[11px] font-medium text-muted">{/* the evening the night began, like everywhere else */}{new Date(Date.parse(n.date + "T12:00:00Z") - 86400_000).toUTCString().slice(0, 3)}</span>
              <span className="h-3 w-3 rounded-full" style={{ background: out ? "#b9813a" : n.result.grade === "unscored" ? "#afa5bd" : "#6e9b84" }} />
              <span className="tnum text-[11px] text-ink-2">{Math.round(n.asleep_hours * 10) / 10}h</span>
            </button>
          );
        })}
      </div>
    </Card>
  );
}

export function RowButton({ icon, title, sub, onClick, testid, tone = "#8c2c64" }: { icon: ReactNode; title: string; sub?: string; onClick: () => void; testid?: string; tone?: string }) {
  return (
    <button type="button" onClick={onClick} data-testid={testid} className="flex w-full cursor-pointer items-center gap-3.5 rounded-[24px] bg-white p-4 text-left ring-1 ring-[#5d2d4c]/[0.05] transition-transform active:scale-[0.99]">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl" style={{ background: tone + "1a", color: tone }}>
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-semibold text-ink">{title}</span>
        {sub ? <span className="block text-[13px] text-muted">{sub}</span> : null}
      </span>
      <svg width="16" height="16" viewBox="0 0 20 20" className="shrink-0 text-muted">
        <path d="M7.5 4l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}

export function CuffIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3" y="7" width="12" height="10" rx="3" />
      <path d="M15 12h3a3 3 0 0 1 3 3v2" />
      <path d="M7 12h4" />
    </svg>
  );
}

export function CareTeamCard({ onMessage, onCall, lastMessage, hasLine = true }: { onMessage: () => void; onCall: () => void; lastMessage: DailyEvent | null; hasLine?: boolean }) {
  return (
    <Card testid="care-team-card">
      <div className="flex items-center gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#f6e1ee] text-[15px] font-semibold text-[#6e1f4d]">RN</span>
        <span className="min-w-0 flex-1">
          <span className="block text-[16px] font-semibold text-ink">Your care team</span>
          <span className="block truncate text-[13px] text-muted">{lastMessage ? `You: "${lastMessage.text}" · ${fmtTime(lastMessage.t)}` : hasLine ? "Your care team's line" : "Your clinic hasn't added its number yet"}</span>
        </span>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" onClick={onMessage} className="h-11 cursor-pointer rounded-2xl bg-[#5d2d4c]/[0.05] text-[15px] font-semibold text-ink" data-testid="message-care">
          Message
        </button>
        <button type="button" onClick={onCall} className="h-11 cursor-pointer rounded-2xl bg-ink text-[15px] font-semibold text-white" data-testid="call-care-team">
          Call
        </button>
      </div>
    </Card>
  );
}

export const QUICK_MESSAGES = ["Can someone call me?", "I have a question about feeding", "I'm feeling low", "Just checking in"];

export function MessageSheet({ onSend, onClose }: { onSend: (text: string) => Promise<unknown> | void; onClose: () => void }) {
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const [sending, setSending] = useState(false);
  const [text, setText] = useState("");
  const dialog = useDialog(onClose);
  return (
    <div className="fixed inset-0 z-50 mx-auto flex max-w-[520px] flex-col justify-end bg-[#5d2d4c]/25" style={{ animation: "hb-fade 200ms both" }} onClick={onClose}>
      <div ref={dialog} role="dialog" aria-modal="true" aria-label="Message your care team" tabIndex={-1} className="hb-up rounded-t-[30px] bg-white px-6 pb-10 pt-3 outline-none" onClick={(e) => e.stopPropagation()} data-testid="message-sheet">
        <div className="mx-auto mb-5 h-1.5 w-10 rounded-full bg-[#5d2d4c]/10" />
        {sent ? (
          <div className="py-6 text-center" data-testid="message-sent">
            <div className="font-title text-[28px] leading-tight">Sent</div>
            <p className="mt-2 text-[15px] text-muted">Your care team can see it now.</p>
            <button type="button" onClick={onClose} className="mt-6 h-12 w-full cursor-pointer rounded-2xl bg-ink text-[16px] font-semibold text-white">
              Done
            </button>
          </div>
        ) : (
          <>
            <h3 className="font-title text-[28px] leading-tight">Message your care team</h3>
            {error ? (
              <p className="mt-2 text-[14px] font-medium text-[#a53b43]" role="alert" data-testid="message-error">
                Couldn&apos;t send. Check your connection and try again.
              </p>
            ) : null}
            {/* her own words; the common ones are a tap away and only fill the box */}
            <form
              className="mt-4"
              onSubmit={async (e) => {
                e.preventDefault();
                const m = text.trim();
                if (!m || sending) return; // one tap, one message
                setError(false);
                setSending(true);
                try {
                  await onSend(m);
                  setSent(m);
                } catch {
                  setError(true);
                } finally {
                  setSending(false);
                }
              }}
            >
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value.slice(0, 500))}
                rows={3}
                placeholder="Write to your care team"
                aria-label="Your message"
                className="block w-full resize-none rounded-2xl bg-[#5d2d4c]/[0.04] px-4 py-3 text-[16px] text-ink outline-none focus:ring-2 focus:ring-[#8c2c64]"
                data-testid="message-text"
              />
              <div className="mt-2 flex flex-wrap gap-2">
                {QUICK_MESSAGES.map((m) => (
                  <button key={m} type="button" onClick={() => setText(m)} className="cursor-pointer rounded-full bg-[#5d2d4c]/[0.04] px-3 py-1.5 text-[14px] font-medium text-ink-2 hover:bg-[#5d2d4c]/[0.07]" data-testid="quick-message">
                    {m}
                  </button>
                ))}
              </div>
              <button type="submit" disabled={!text.trim() || sending} className="mt-4 h-12 w-full cursor-pointer rounded-2xl bg-ink text-[16px] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40" data-testid="message-send">
                {sending ? "Sending…" : "Send"}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}

export function NightSheet({ night, onClose }: { night: Night; onClose: () => void }) {
  const r = night.result;
  const dialog = useDialog(onClose);
  return (
    <div className="fixed inset-0 z-50 mx-auto flex max-w-[520px] flex-col justify-end bg-[#5d2d4c]/25" style={{ animation: "hb-fade 200ms both" }} onClick={onClose}>
      <div ref={dialog} role="dialog" aria-modal="true" aria-label={nightLabel(night.date)} tabIndex={-1} className="hb-up rounded-t-[30px] bg-white px-6 pb-10 pt-3 outline-none" onClick={(e) => e.stopPropagation()} data-testid="night-sheet">
        <div className="mx-auto mb-5 h-1.5 w-10 rounded-full bg-[#5d2d4c]/10" />
        <div className="text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">{nightLabel(night.date)}</div>
        <h3 className="font-title mt-1 text-[28px] leading-tight">{herNightWords(night)}</h3>
        <div className="mt-5 grid grid-cols-3 gap-2">
          {[
            { k: "Asleep", v: hm(night.asleep_hours) },
            { k: "Heart", v: night.hr !== null ? `${Math.round(night.hr)} bpm` : "–" },
            { k: "Breathing", v: night.resp !== null ? `${night.resp.toFixed(1)} /min` : "–" },
          ].map((x) => (
            <div key={x.k} className="rounded-2xl bg-[#5d2d4c]/[0.04] px-3 py-3">
              <div className="text-[12px] text-muted">{x.k}</div>
              <div className="tnum mt-0.5 text-[16px] font-semibold">{x.v}</div>
            </div>
          ))}
        </div>
        <p className="mt-4 text-[14px] text-muted">{r.grade === "unscored" ? "Your band needs a few nights to learn your normal." : "Compared with your own usual, not anyone else's."}</p>
      </div>
    </div>
  );
}

/** Her mood today (the latest she tapped on this local day). */
export function moodToday(daily: DailyEvent[], t: number): number | null {
  const key = localDateKey(t);
  const today = daily.filter((e) => e.type === "mood" && localDateKey(e.t) === key);
  return today.length ? (today[today.length - 1].value ?? null) : null;
}

/** How far her most-changed signal was from her usual that night, in her own spreads (0 = right on it). */
export function nightDrift(n: Night): number | null {
  if (n.result.grade === "unscored" || !n.result.signals.length) return null;
  return Math.max(0, ...n.result.signals.map((s) => (s.direction === "worse" ? Math.abs(s.z) : Math.min(Math.abs(s.z), 1))));
}

/** The calm picture on a normal day: her nights as dots inside a soft band that is her usual. No numbers, no scores. */
export function BaselineWeek({ nights, onOpen }: { nights: Night[]; onOpen: () => void }) {
  const W = 300;
  const H = 96;
  const top = 14;
  const bot = H - 14;
  const MAX = 3;
  const y = (d: number) => bot - (Math.min(d, MAX) / MAX) * (bot - top);
  const bandTop = y(1.25);
  const pts = nights.map((n, i) => ({ n, d: nightDrift(n), x: nights.length === 1 ? W / 2 : 16 + (i * (W - 32)) / (nights.length - 1) }));
  const inside = pts.filter((p) => p.d !== null && p.d < 1.25).length;
  return (
    <button type="button" onClick={onOpen} className="block w-full cursor-pointer text-left" data-testid="last-night">
      <div className="rounded-[28px] bg-[#fffafd]/70 p-5 ring-1 ring-[#5d2d4c]/[0.05]" data-testid="baseline-week">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Your last ${pts.length} nights: ${inside} inside your usual range`}>
          <defs>
            <linearGradient id="bw" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="#6e9b84" stopOpacity="0.10" />
              <stop offset="1" stopColor="#6e9b84" stopOpacity="0.28" />
            </linearGradient>
          </defs>
          <rect x="4" y={bandTop} width={W - 8} height={bot - bandTop + 8} rx="18" fill="url(#bw)" />
          {pts.length > 1 ? (
            <polyline points={pts.filter((p) => p.d !== null).map((p) => `${p.x},${y(p.d!)}`).join(" ")} fill="none" stroke="#6e9b84" strokeOpacity="0.45" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          ) : null}
          {pts.map((p, i) =>
            p.d === null ? (
              <circle key={p.n.date} cx={p.x} cy={bot - 6} r="4" fill="none" stroke="#afa5bd" strokeWidth="1.5" />
            ) : (
              <circle key={p.n.date} cx={p.x} cy={y(p.d)} r={i === pts.length - 1 ? 6.5 : 4.5} fill={p.d >= 1.25 ? "#c9963f" : "#6e9b84"} stroke="#fffafd" strokeWidth="2" />
            ),
          )}
        </svg>
        <p className="mt-3 text-center text-[15px] leading-snug text-ink-2">
          Your last {pts.length} nights, against your own usual.
        </p>
        <p className="mt-1 text-center text-[15px] font-medium text-[#5d2d4c]">We&apos;ll tell you if anything changes.</p>
      </div>
    </button>
  );
}
