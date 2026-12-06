"use client";

// The loop as one picture. A dot travels it the way a night travels through the product.

import Link from "next/link";

const STAGES = [
  { title: "Her band, every night", sub: "Heart, HRV, breathing, temperature, raw PPG", color: "#3fa37c" },
  { title: "Against her own normal", sub: "Her last 14 nights, not population averages", color: "#3fa37c" },
  { title: "A quiet watch", sub: "Care team only. She sees nothing.", color: "#e2a336" },
  { title: "She's asked", sub: "A few taps, or a cuff reading", color: "#ec7a45" },
  { title: "The rules decide", sub: "Stand down, call today, or call now", color: "#e5484d" },
  { title: "Her care team acts", sub: "Acknowledge, call, resolve", color: "#5b54d6" },
];

export function HowItWorks() {
  const R = 41; // percent of the box, centre to node
  return (
    <main className="mx-auto max-w-[1100px] px-5 pb-16 pt-10" data-testid="how-it-works">
      <div className="eyebrow">How it works</div>
      <h1 className="page-title mt-1">One loop, every night</h1>
      <p className="mt-3 max-w-[560px] text-[1.1rem] text-ink-2">Quiet until her own body says otherwise. Then one question, and the right call.</p>

      {/* the loop: a circle on wide screens */}
      <div className="relative mx-auto mt-10 hidden aspect-square w-full max-w-[760px] md:block" data-testid="loop-diagram">
        <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
          <defs>
            <marker id="hb-arrow" viewBox="0 0 6 6" refX="3" refY="3" markerWidth="3" markerHeight="3" orient="auto">
              <path d="M0 0 6 3 0 6z" fill="#c9c5bb" />
            </marker>
          </defs>
          <circle cx="50" cy="50" r={R} fill="none" stroke="#e2dfd7" strokeWidth="0.6" strokeDasharray="1.2 1.6" />
          {STAGES.map((_, i) => {
            const a0 = ((i + 0.5) / STAGES.length) * 2 * Math.PI - Math.PI / 2;
            const a1 = ((i + 0.62) / STAGES.length) * 2 * Math.PI - Math.PI / 2;
            return <path key={i} d={`M${50 + R * Math.cos(a0)} ${50 + R * Math.sin(a0)} A${R} ${R} 0 0 1 ${50 + R * Math.cos(a1)} ${50 + R * Math.sin(a1)}`} fill="none" stroke="#c9c5bb" strokeWidth="0.6" markerEnd="url(#hb-arrow)" />;
          })}
          <circle r="1.6" fill="#5b54d6">
            <animateMotion dur="9s" repeatCount="indefinite" path={`M50 ${50 - R} A${R} ${R} 0 1 1 ${50 - 0.01} ${50 - R}`} />
          </circle>
        </svg>
        <div className="absolute left-1/2 top-1/2 w-[38%] -translate-x-1/2 -translate-y-1/2 text-center">
          <div className="font-title text-[2.2rem] leading-none">Her Baseline</div>
          <p className="mt-3 text-[0.95rem] text-muted">One signal alone never asks her anything. Two together, on her own scale, start a quiet watch.</p>
          <Link href="/story/maya" className="btn btn-primary mt-5 no-underline">
            See it in Maya&apos;s week →
          </Link>
        </div>
        {STAGES.map((s, i) => {
          const a = (i / STAGES.length) * 2 * Math.PI - Math.PI / 2;
          return (
            <div key={s.title} className="absolute w-[190px] -translate-x-1/2 -translate-y-1/2 rounded-[20px] bg-white px-4 py-3 text-center shadow-[var(--shadow)] ring-1 ring-black/[0.05]" style={{ left: `${50 + R * Math.cos(a)}%`, top: `${50 + R * Math.sin(a)}%` }}>
              <div className="mx-auto mb-1.5 flex h-6 w-6 items-center justify-center rounded-full text-[0.75rem] font-bold text-white" style={{ background: s.color }}>
                {i + 1}
              </div>
              <div className="text-[0.98rem] font-semibold leading-tight">{s.title}</div>
              <div className="mt-1 text-[0.8rem] leading-snug text-muted">{s.sub}</div>
            </div>
          );
        })}
      </div>

      {/* the loop: a column on phones */}
      <ol className="mt-8 space-y-3 md:hidden">
        {STAGES.map((s, i) => (
          <li key={s.title} className="flex items-start gap-3 rounded-[20px] bg-white p-4 ring-1 ring-black/[0.05]">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[0.8rem] font-bold text-white" style={{ background: s.color }}>
              {i + 1}
            </span>
            <span>
              <span className="block font-semibold">{s.title}</span>
              <span className="block text-[0.9rem] text-muted">{s.sub}</span>
            </span>
          </li>
        ))}
        <li className="pl-10 text-[0.9rem] text-muted">…and back to quiet.</li>
      </ol>
    </main>
  );
}
