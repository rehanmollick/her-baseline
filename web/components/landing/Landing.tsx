"use client";

// The way in: what this is in one sentence, and two doors.

import Link from "next/link";
import { useEffect } from "react";
import { Orb } from "@/components/her/Orb";
import { loadPatient } from "@/lib/data";

export function Landing() {
  // warm the two story patients so her phone opens without a loading screen
  useEffect(() => {
    void loadPatient("S-02").catch(() => undefined);
    void loadPatient("S-01").catch(() => undefined);
  }, []);
  return (
    <main className="relative mx-auto flex min-h-[calc(100dvh-56px-40px)] max-w-[1200px] flex-col items-center justify-center overflow-hidden px-6 py-14 text-center" data-testid="landing">
      <div aria-hidden className="pointer-events-none absolute left-1/2 top-[44%] -z-10 -translate-x-1/2 -translate-y-1/2 opacity-[0.22] blur-[2px]">
        <Orb tone="baseline" size={560} />
      </div>
      <div className="eyebrow hb-rise">Postpartum, on the Sensor Bio band</div>
      <h1 className="font-title hb-rise mt-3 text-[clamp(3.2rem,8vw,6rem)] leading-[0.95] text-ink" style={{ animationDelay: "60ms" }}>
        Her Baseline
      </h1>
      <p className="hb-rise mt-6 max-w-[660px] text-[clamp(1.1rem,2.2vw,1.4rem)] leading-snug text-ink-2" style={{ animationDelay: "120ms" }} data-testid="landing-sentence">
        Her Baseline notices when a new mother&apos;s body drifts from her own normal, asks her the right question, and gets her to her care team early.
      </p>
      <div className="hb-rise mt-10 flex w-full max-w-[640px] flex-col gap-3 sm:flex-row" style={{ animationDelay: "180ms" }}>
        <Link href="/story/maya" className="group flex flex-1 items-center justify-between gap-4 rounded-[24px] bg-ink px-7 py-6 text-left text-white no-underline shadow-[0_20px_40px_-18px_rgba(22,23,26,0.6)] transition-transform hover:-translate-y-0.5" data-testid="cta-story">
          <span>
            <span className="block text-[1.25rem] font-semibold">Follow Maya&apos;s week</span>
            <span className="mt-0.5 block text-[0.9rem] text-white/60">Her phone and her care team, side by side</span>
          </span>
          <span aria-hidden className="text-[1.4rem] transition-transform group-hover:translate-x-1">→</span>
        </Link>
        <Link href="/ward" className="group flex flex-1 items-center justify-between gap-4 rounded-[24px] bg-white px-7 py-6 text-left text-ink no-underline ring-1 ring-black/[0.08] transition-transform hover:-translate-y-0.5" data-testid="cta-ward">
          <span>
            <span className="block text-[1.25rem] font-semibold">Explore the ward</span>
            <span className="mt-0.5 block text-[0.9rem] text-muted">Every patient, real bands included</span>
          </span>
          <span aria-hidden className="text-[1.4rem] transition-transform group-hover:translate-x-1">→</span>
        </Link>
      </div>
      <Link href="/story/priya" className="hb-rise mt-6 text-[0.92rem] font-medium text-muted no-underline hover:text-ink" style={{ animationDelay: "240ms" }} data-testid="cta-priya">
        Or follow Priya&apos;s week: mastitis while breastfeeding →
      </Link>
    </main>
  );
}
