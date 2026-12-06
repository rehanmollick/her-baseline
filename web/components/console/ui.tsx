"use client";

// Small shared pieces of the care console.

import type { ReactNode } from "react";
import type { FlagView, StatusView, Tone } from "@/lib/client/types";

export const TONE: Record<string, { solid: string; soft: string; fg: string }> = {
  "0": { solid: "#3fa37c", soft: "#e7f3ec", fg: "#23704f" },
  "1": { solid: "#e2a336", soft: "#fbf0d9", fg: "#8a5a00" },
  "2": { solid: "#ec7a45", soft: "#fde8dc", fg: "#a3441a" },
  "3": { solid: "#cf3238", soft: "#fce4e5", fg: "#b4232b" },
  care: { solid: "#5b54d6", soft: "#eeedfb", fg: "#3f39b0" },
  calm: { solid: "#d6b36a", soft: "#f5f3ee", fg: "#6f6556" },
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
    <span className={`inline-flex h-5 shrink-0 items-center whitespace-nowrap rounded-md px-1.5 text-[0.62rem] font-bold uppercase tracking-wide ${kind === "real" ? "bg-[#e7f3ec] text-[#23704f]" : "bg-black/[0.06] text-muted"}`} data-testid="kind-chip">
      {kind === "real" ? "real band" : "sim"}
    </span>
  );
}

export const FLAG_STATUS: Record<FlagView["status"], { label: string; cls: string }> = {
  new: { label: "New", cls: "bg-[#5b54d6] text-white" },
  acknowledged: { label: "Acknowledged", cls: "bg-[#eeedfb] text-[#3f39b0]" },
  called: { label: "Called", cls: "bg-[#e7f3ec] text-[#23704f]" },
  resolved: { label: "Resolved", cls: "bg-black/[0.05] text-muted" },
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
  return f.kind === "routed" ? "#cf3238" : f.kind === "checkin" ? "#ec7a45" : "#e2a336";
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
    <section className={`rounded-[18px] bg-white ring-1 ring-black/[0.06] ${className}`} data-testid={testid}>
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
    <div className="animate-pulse divide-y divide-black/[0.05]" aria-busy="true" data-testid="rows-skeleton">
      {Array.from({ length: n }, (_, i) => (
        <div key={i} className="flex items-center gap-4 px-5 py-4">
          <div className="h-3 w-3 rounded-full bg-black/[0.08]" />
          <div className="h-4 w-40 rounded-full bg-black/[0.07]" />
          <div className="h-4 flex-1 rounded-full bg-black/[0.05]" />
          <div className="h-6 w-24 rounded-full bg-black/[0.06]" />
        </div>
      ))}
    </div>
  );
}
