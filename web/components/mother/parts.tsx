"use client";

import { createContext, useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * Where presenter-only shortcuts are drawn: a node OUTSIDE her phone screen (the side panel on
 * desktop, the "Demo controls" disclosure on a real phone). Null means there is nowhere to put
 * them, and they are not drawn at all.
 */
export const DemoSlotContext = createContext<HTMLElement | null>(null);

/** Big, calm primitives for the phone. Every tap target is at least 48px tall. */

export function BigButton({
  children,
  onClick,
  variant = "primary",
  href,
  testId,
  disabled,
  className = "",
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: "primary" | "secondary" | "urgent" | "urgent-outline" | "on-urgent";
  href?: string;
  testId?: string;
  disabled?: boolean;
  className?: string;
}) {
  // Text colors are marked important: the global `a { color: inherit }` rule is unlayered and
  // would otherwise win over utilities when this renders as a link.
  const tone = {
    primary: "bg-accent !text-[var(--on-accent,#fff)] border-accent active:bg-accent-strong",
    secondary: "bg-surface !text-ink border-hairline-strong active:bg-accent-soft",
    urgent: "bg-[var(--l3-solid)] !text-white border-[var(--l3-solid)]",
    "urgent-outline": "bg-surface !text-l3 border-[var(--l3-solid)]",
    "on-urgent": "bg-white !text-l3 border-white",
  }[variant];
  const cls = `flex min-h-[60px] w-full items-center justify-center gap-2 rounded-2xl border-2 px-5 py-3 text-center text-[1.15rem] font-bold leading-tight no-underline transition-colors ${tone} ${
    disabled ? "cursor-not-allowed opacity-45" : "cursor-pointer"
  } ${className}`;
  if (href) {
    return (
      <a href={href} className={cls} data-testid={testId}>
        {children}
      </a>
    );
  }
  return (
    <button type="button" onClick={onClick} className={cls} data-testid={testId} disabled={disabled}>
      {children}
    </button>
  );
}

/** A quiet text action. Still 48px tall so a thumb can hit it. */
export function TextAction({
  children,
  onClick,
  testId,
  className = "",
}: {
  children: ReactNode;
  onClick: () => void;
  testId?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid={testId}
      className={`inline-flex min-h-[48px] cursor-pointer items-center justify-center px-3 text-[0.95rem] font-semibold text-accent underline decoration-[1.5px] underline-offset-4 ${className}`}
    >
      {children}
    </button>
  );
}

/**
 * Presenter-only shortcut. It never appears inside her app: it is portalled into the presenter
 * controls beside (or under) the phone, so a screen recording of the phone shows only product.
 */
export function DemoAction({
  children,
  onClick,
  testId,
}: {
  children: ReactNode;
  onClick: () => void;
  testId?: string;
}) {
  const slot = useContext(DemoSlotContext);
  if (!slot) return null;
  return createPortal(
    <button
      type="button"
      onClick={onClick}
      data-testid={testId}
      className="flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-xl border border-dashed border-hairline-strong bg-surface px-4 text-[0.92rem] font-semibold text-ink-2 hover:border-accent"
    >
      {children}
    </button>,
    slot,
  );
}

export function BackBar({ onBack, label = "Back", right }: { onBack: () => void; label?: string; right?: ReactNode }) {
  return (
    <div className="flex min-h-[48px] items-center justify-between">
      <button
        type="button"
        onClick={onBack}
        data-testid="back"
        className="-ml-2 flex min-h-[48px] min-w-[48px] cursor-pointer items-center gap-1 rounded-full px-2 text-[1rem] font-semibold text-ink-2"
      >
        <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden>
          <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {label}
      </button>
      {right}
    </div>
  );
}

export function Card({ children, className = "", testId }: { children: ReactNode; className?: string; testId?: string }) {
  return (
    <div data-testid={testId} className={`rounded-[20px] border border-hairline bg-surface p-5 ${className}`}>
      {children}
    </div>
  );
}

export function Dots({ total, index }: { total: number; index: number }) {
  return (
    <div
      className="flex items-center gap-2"
      role="progressbar"
      aria-valuemin={1}
      aria-valuemax={total}
      aria-valuenow={index + 1}
      aria-label={`Question ${index + 1} of ${total}`}
    >
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={`h-2.5 rounded-full transition-all ${
            i === index ? "w-7 bg-accent" : i < index ? "w-2.5 bg-accent" : "w-2.5 bg-hairline-strong"
          }`}
        />
      ))}
    </div>
  );
}

export function RowLink({ children, onClick, testId }: { children: ReactNode; onClick: () => void; testId?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-testid={testId}
      className="flex min-h-[56px] w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border border-hairline bg-surface px-5 text-left text-[1.05rem] font-semibold text-ink"
    >
      <span>{children}</span>
      <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden className="shrink-0 text-muted">
        <path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}

export function PhoneIcon({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden className="shrink-0">
      <path
        d="M6.6 3.5h2.6l1.4 4-1.9 1.4a11 11 0 0 0 5.4 5.4l1.4-1.9 4 1.4v2.6a2 2 0 0 1-2.2 2A16 16 0 0 1 4.6 5.7a2 2 0 0 1 2-2.2z"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}
