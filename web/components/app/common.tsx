"use client";

import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";
import { fmtShortDate } from "@/lib/format";
import type { EventView } from "@/lib/client/types";

/** Screen header for a tab: big title, optional right-hand action. */
export function Header({ title, eyebrow, right }: { title: ReactNode; eyebrow?: ReactNode; right?: ReactNode }) {
  return (
    <header className="px-6 pt-[calc(env(safe-area-inset-top)+22px)]">
      <div className="flex items-center justify-between">
        <div className="text-[13px] font-medium uppercase tracking-[0.08em] text-muted">{eyebrow}</div>
        {right}
      </div>
      <h1 className="font-title mt-1 text-[36px] leading-[1.05] text-ink" data-testid="screen-title">
        {title}
      </h1>
    </header>
  );
}

export function SettingsLink() {
  return (
    <Link href="/app/settings" aria-label="Settings" className="grid h-10 w-10 place-items-center rounded-full text-ink-2 hover:bg-[#5d2d4c]/5" data-testid="settings-link">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
      </svg>
    </Link>
  );
}

export function Empty({ title, sub }: { title: string; sub?: string }) {
  return (
    <div className="rounded-[24px] border border-dashed border-[#5d2d4c]/10 px-5 py-8 text-center" data-testid="empty">
      <div className="text-[16px] font-semibold text-ink">{title}</div>
      {sub ? <div className="mt-1 text-[14px] text-muted">{sub}</div> : null}
    </div>
  );
}

export function ScreenSkeleton() {
  return (
    <div className="animate-pulse px-6 pt-[calc(env(safe-area-inset-top)+26px)]" aria-busy="true" data-testid="screen-skeleton">
      <div className="h-3 w-24 rounded-full bg-[#5d2d4c]/[0.06]" />
      <div className="mt-3 h-9 w-56 rounded-full bg-[#5d2d4c]/[0.07]" />
      <div className="mx-auto mt-8 h-[150px] w-[150px] rounded-full bg-[#5d2d4c]/[0.05]" />
      <div className="mt-8 h-24 rounded-[24px] bg-[#5d2d4c]/[0.04]" />
      <div className="mt-3 h-24 rounded-[24px] bg-[#5d2d4c]/[0.04]" />
    </div>
  );
}

/** "Night of Nov 25": nights are named by the evening they began (the record is dated by the morning). */
export function nightLabel(morningDate: string): string {
  const t = Date.parse(morningDate + "T12:00:00Z") - 24 * 3600_000;
  return `Night of ${fmtShortDate(t + 6 * 3600_000)}`;
}

export const careWords: Record<string, string> = {
  acknowledged: "Your care team has seen this. They will call you.",
  called: "Your care team called you.",
  resolved: "Your care team has closed this. Follow what they told you, and message or call them if anything changes.",
};

export function latestCare(events: EventView[]): EventView | null {
  return events.find((e) => ["acknowledged", "called", "resolved", "care_message"].includes(e.type) && e.actor !== "engine" && e.actor !== "rules") ?? null;
}

/** A write that did not reach the server: say so plainly, and let her try again. */
export function SendError({ onRetry, onClose }: { onRetry?: () => void; onClose: () => void }) {
  return (
    <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+16px)] z-[60] mx-auto flex max-w-[480px] items-center gap-3 rounded-2xl bg-[#2d1d2c] px-4 py-3 text-[14px] text-white shadow-[var(--shadow-lift)]" role="alert" data-testid="send-error">
      <span className="min-w-0 flex-1">Couldn&apos;t send. Check your connection and try again.</span>
      {onRetry ? (
        <button type="button" onClick={onRetry} className="cursor-pointer font-semibold text-[#9f9aff]">
          Retry
        </button>
      ) : null}
      <button type="button" onClick={onClose} aria-label="Dismiss" className="cursor-pointer text-white/60">
        ✕
      </button>
    </div>
  );
}

/** A bottom sheet behaves as a dialog: focus moves into it, Escape closes it, and focus goes back
 * to what opened it. Put the returned ref on the sheet's panel. */
export function useDialog(onClose: () => void, open = true) {
  const ref = useRef<HTMLDivElement | null>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close.current();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      before?.focus?.();
    };
  }, [open]);
  return ref;
}
