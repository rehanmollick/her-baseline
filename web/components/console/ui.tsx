"use client";

// Small shared pieces of the care console.

import type { ReactNode } from "react";
import type { FlagView, StatusView, Tone } from "@/lib/client/types";

export const TONE: Record<string, { solid: string; soft: string; fg: string }> = {
  "0": { solid: "#6e9b84", soft: "#e6efe9", fg: "#3f6b55" },
  "1": { solid: "#c9963f", soft: "#f8ecd6", fg: "#7a5418" },
  "2": { solid: "#b9813a", soft: "#f5e6d2", fg: "#74490f" },
  "3": { solid: "#a53b43", soft: "#f6dfe2", fg: "#a53b43" },
  care: { solid: "#8c2c64", soft: "#f6e1ee", fg: "#6e1f4d" },
  calm: { solid: "#d6b36a", soft: "#f8e8f2", fg: "#6f6556" },
};

export function tone(t: Tone) {
  return TONE[String(t)];
}

export function StatusPill({ s, size = "md" }: { s: StatusView; size?: "sm" | "md" }) {
  const c = tone(s.tone);
  const loud = s.key === "routed" && (s.urgency === "now" || s.urgency === "emergency");
  return (
    <span
      data-testid="status-pill"
      data-status={s.key}
      className={`inline-flex items-center gap-2 whitespace-nowrap rounded-full font-semibold ${size === "sm" ? "h-7 px-2.5 text-[0.8rem]" : "h-9 px-3.5 text-[0.9rem]"}`}
      style={{ background: loud ? c.solid : c.soft, color: loud ? "#fff" : c.fg }}
    >
      <span className="relative flex h-2 w-2" style={{ color: loud ? "#fff" : c.solid }}>
        <span className={`absolute inset-0 rounded-full ${s.tone === "calm" ? "ring-2 ring-current ring-inset" : "bg-current"}`} />
        {loud ? <span className="hb-pulse absolute inset-0 rounded-full" /> : null}
      </span>
      {s.word}
    </span>
  );
}

export function KindChip({ kind }: { kind: "sim" | "real" }) {
  return (
    <span className={`inline-flex h-5 shrink-0 items-center whitespace-nowrap rounded-md px-1.5 text-[0.62rem] font-bold uppercase tracking-wide ${kind === "real" ? "bg-[#e6efe9] text-[#3f6b55]" : "bg-[#5d2d4c]/[0.06] text-muted"}`} data-testid="kind-chip">
      {kind === "real" ? "real band" : "sim"}
    </span>
  );
}

export const FLAG_STATUS: Record<FlagView["status"], { label: string; cls: string }> = {
  new: { label: "New", cls: "bg-[#8c2c64] text-white" },
  acknowledged: { label: "Acknowledged", cls: "bg-[#f6e1ee] text-[#6e1f4d]" },
  called: { label: "Called", cls: "bg-[#e6efe9] text-[#3f6b55]" },
  resolved: { label: "Resolved", cls: "bg-[#5d2d4c]/[0.05] text-muted" },
};

export function FlagStatus({ s }: { s: FlagView["status"] }) {
  const v = FLAG_STATUS[s];
  return <span className={`inline-flex h-6 items-center whitespace-nowrap rounded-full px-2.5 text-[0.75rem] font-semibold ${v.cls}`} data-testid="flag-status" data-status={s}>{v.label}</span>;
}

export function flagKindWord(f: Pick<FlagView, "kind" | "urgency">): string {
  if (f.kind === "routed") return f.urgency === "emergency" ? "Emergency" : f.urgency === "now" ? "Call now" : "Call today";
  return f.kind === "checkin" ? "Check-in" : "Watch";
}

export function flagTone(f: Pick<FlagView, "kind" | "urgency">): string {
  return f.kind === "routed" ? "#a53b43" : f.kind === "checkin" ? "#b9813a" : "#c9963f";
}

export function ago(t: number, now = Date.now()): string {
  const d = Math.max(0, now - t);
  if (d < 60_000) return "just now";
  if (d < 3600_000) return `${Math.round(d / 60_000)}m ago`;
  if (d < 24 * 3600_000) return `${Math.round(d / 3600_000)}h ago`;
  return `${Math.round(d / 86400_000)}d ago`;
}

export function Card({ children, className = "", testid }: { children: ReactNode; className?: string; testid?: string }) {
  return (
    <section className={`rounded-[18px] bg-white ring-1 ring-[#5d2d4c]/[0.06] ${className}`} data-testid={testid}>
      {children}
    </section>
  );
}

export function Empty({ title, sub }: { title: string; sub?: string }) {
  return (
    <div className="px-6 py-14 text-center" data-testid="empty">
      <div className="text-[1rem] font-semibold">{title}</div>
      {sub ? <div className="mt-1 text-[0.9rem] text-muted">{sub}</div> : null}
    </div>
  );
}

export function RowsSkeleton({ n = 6 }: { n?: number }) {
  return (
    <div className="animate-pulse divide-y divide-[#5d2d4c]/[0.05]" aria-busy="true" data-testid="rows-skeleton">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="flex items-center gap-4 px-5 py-4">
          <div className="h-3 w-3 rounded-full bg-[#5d2d4c]/[0.08]" />
          <div className="h-4 w-40 rounded-full bg-[#5d2d4c]/[0.07]" />
          <div className="h-4 flex-1 rounded-full bg-[#5d2d4c]/[0.05]" />
          <div className="h-6 w-24 rounded-full bg-[#5d2d4c]/[0.06]" />
        </div>
      ))}
    </div>
  );
}

/* Three display tiers. The engine's levels and the flag states map into these for the eye;
   the detail (mild, check-in sent, acknowledged) stays as a small sub-label and in the Why panel. */
export type Tier = "baseline" | "watch" | "call";
export const TIER: Record<Tier, { word: string; solid: string; soft: string; fg: string }> = {
  baseline: { word: "On her baseline", solid: "#6e9b84", soft: "#e6efe9", fg: "#3f6b55" },
  watch: { word: "Watch", solid: "#c9963f", soft: "#f8ecd6", fg: "#7a5418" },
  call: { word: "Call now", solid: "#a53b43", soft: "#f6dfe2", fg: "#a53b43" },
};

export function tierOfStatus(s: StatusView): { tier: Tier; sub: string | null } {
  switch (s.key) {
    case "quiet":
      return { tier: "baseline", sub: null };
    case "nodata":
      return { tier: "watch", sub: "no recent nights" };
    case "watch":
      return s.tone === "calm" ? { tier: "baseline", sub: s.word.toLowerCase() } : { tier: "watch", sub: null };
    case "checkin":
    case "waiting":
      return { tier: "watch", sub: s.word.toLowerCase() };
    case "routed":
      return { tier: "call", sub: s.word === "Call now" ? null : s.word.toLowerCase() };
    default:
      return { tier: "call", sub: s.word.toLowerCase() };
  }
}

export function tierOfFlag(f: Pick<FlagView, "kind" | "urgency" | "status">): { tier: Tier; sub: string | null } {
  if (f.kind === "routed") return { tier: "call", sub: f.urgency === "same_day" ? "call today" : f.urgency === "emergency" ? "emergency" : null };
  if (f.kind === "checkin") return { tier: "watch", sub: "check-in sent" };
  return { tier: "watch", sub: null };
}

export function TierLabel({ tier, sub, size = "md", testid, status }: { tier: Tier; sub?: string | null; size?: "sm" | "md" | "lg"; testid?: string; status?: string }) {
  const t = TIER[tier];
  const loud = tier === "call";
  const cls = size === "lg" ? "h-11 px-4 text-[1.15rem] gap-2.5" : size === "md" ? "h-9 px-3.5 text-[0.98rem] gap-2" : "h-8 px-3 text-[0.9rem] gap-2";
  return (
    <span className="inline-flex flex-col items-start gap-0.5" data-testid={testid} data-tier={tier} data-status={status}>
      <span className={`inline-flex items-center whitespace-nowrap rounded-full font-bold tracking-[-0.01em] ${cls}`} style={{ background: loud ? t.solid : t.soft, color: loud ? "#fff" : t.fg }}>
        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: loud ? "#fff" : t.solid }} />
        {t.word}
      </span>
      {sub ? <span className="pl-3 text-[0.75rem] font-medium" style={{ color: t.fg }}>{sub}</span> : null}
    </span>
  );
}

export function TierSummary({ counts, active, onPick }: { counts: Record<Tier, number>; active?: Tier | null; onPick?: (t: Tier | null) => void }) {
  return (
    <div className="grid grid-cols-3 gap-3" data-testid="tier-summary">
      {(["call", "watch", "baseline"] as const).map((k) => {
        const t = TIER[k];
        const on = active === k;
        return (
          <button
            key={k}
            type="button"
            onClick={onPick ? () => onPick(on ? null : k) : undefined}
            disabled={!onPick}
            className={`flex items-center gap-4 rounded-[18px] px-5 py-4 text-left transition-shadow ${onPick ? "cursor-pointer" : "cursor-default"} ${on ? "ring-2" : "ring-1"}`}
            style={{ background: k === "call" && counts[k] ? t.solid : t.soft, color: k === "call" && counts[k] ? "#fff" : t.fg, ["--tw-ring-color" as string]: on ? t.solid : `${t.solid}55` }}
            data-testid={`tier-${k}`}
          >
            <span className="tnum text-[2.4rem] font-bold leading-none">{counts[k]}</span>
            <span className="text-[1.05rem] font-bold leading-tight">{t.word}</span>
          </button>
        );
      })}
    </div>
  );
}
