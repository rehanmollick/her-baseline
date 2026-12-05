"use client";

import { useState, type ReactNode } from "react";
import { DataTag } from "@/components/ui/DataTag";

export function PanelHead({ title, sub, tag, eyebrow, right }: { title: string; sub?: string; tag?: string; eyebrow?: string; right?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
      <div className="min-w-0">
        {eyebrow ? <div className="eyebrow mb-1">{eyebrow}</div> : null}
        <h2 className="section-title">{title}</h2>
        {sub ? <p className="mt-1 max-w-[80ch] text-[0.9rem] text-muted">{sub}</p> : null}
      </div>
      <div className="flex items-center gap-2">
        {right}
        {tag ? <DataTag tag={tag} size="sm" /> : null}
      </div>
    </div>
  );
}

/** Neutral badge for anything the care team already has. Not a level color. */
export function InCareBadge({ children = "In care", className = "" }: { children?: ReactNode; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border-[1.5px] border-ink bg-surface px-2.5 py-0.5 text-[0.78rem] font-bold leading-tight text-ink ${className}`}>
      <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden>
        <path d="M2 6.4 4.8 9 10 3.4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {children}
    </span>
  );
}

export function LiveBadge() {
  return <span className="rounded bg-accent-soft px-1.5 py-[1px] text-[0.68rem] font-bold uppercase tracking-wider text-accent-strong">entered live</span>;
}

/** A card whose body is collapsed behind its heading. Open by default only when `defaultOpen`;
 * once the reader toggles it, their choice sticks. */
export function DisclosureCard({
  title,
  sub,
  tag,
  defaultOpen,
  testid,
  children,
  summary,
}: {
  title: string;
  sub?: string;
  tag?: string;
  defaultOpen: boolean;
  testid?: string;
  children: ReactNode;
  /** shown next to the title while collapsed */
  summary?: ReactNode;
}) {
  const [user, setUser] = useState<boolean | null>(null);
  const open = user ?? defaultOpen;
  return (
    <section className="card mt-5 p-4 sm:px-6 sm:py-4" data-testid={testid} data-open={open ? "1" : "0"}>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <button type="button" className="group flex min-w-0 flex-1 basis-[16rem] items-center gap-3 text-left" aria-expanded={open} onClick={() => setUser(!open)}>
          <span aria-hidden className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-[1.5px] border-hairline-strong text-[0.9rem] transition-transform group-hover:border-accent ${open ? "rotate-90" : ""}`}>
            ›
          </span>
          <span className="min-w-0">
            <span className="section-title block">{title}</span>
            {sub ? <span className="mt-0.5 block max-w-[90ch] text-[0.9rem] text-muted">{sub}</span> : null}
          </span>
        </button>
        <div className="flex items-center gap-3">
          {!open && summary ? <span className="text-[0.86rem] text-muted">{summary}</span> : null}
          <button type="button" className="btn btn-sm" onClick={() => setUser(!open)}>
            {open ? "Hide" : "Show"}
          </button>
          {tag ? <DataTag tag={tag} size="sm" /> : null}
        </div>
      </div>
      {open ? <div className="mt-4">{children}</div> : null}
    </section>
  );
}
