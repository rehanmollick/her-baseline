"use client";

// The sixth beat: a rough real night from our own wearer's band, and what fixed clinical limits
// would have done with it. Fixed limits alarm; her own baseline lets the care team see a quiet
// watch and asks her nothing.

import { HeroChart } from "@/components/care/HeroChart";
import { DAY_MS } from "@/lib/config";
import { fmtShortDate } from "@/lib/format";
import { usePatient } from "@/lib/hooks";
import { RULES } from "@/lib/rules";

const NIGHT = "2026-11-29";
/** What the wearer told us about that day (the ground-truth note in engine/tests/test_ground_truth.py). */
const CONTEXT = "long drive, hard late workout, poor food";

export function QuietBeat() {
  const { data: p } = usePatient("R-01");
  if (!p) return <div className="h-[420px] animate-pulse rounded-[28px] bg-white/60" />;
  const night = p.nights.find((n) => n.date === NIGHT);
  if (!night) return null;
  const mewc = RULES.maternal_early_warning;
  const spo2Low = Number(mewc.spo2_low);
  const scored = p.nights.filter((n) => n.result.grade !== "unscored");
  const fixedAlarms = scored.filter((n) => n.spo2 !== null && n.spo2 !== undefined && n.spo2 < spo2Low).length;
  const asked = scored.filter((n) => n.result.level >= 2).length;
  return (
    <section className="grid gap-5" data-testid="quiet-beat">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <div className="eyebrow">Real band · R-01, our team wearer</div>
          <h2 className="font-title mt-1 text-[2rem] leading-tight">
            {fmtShortDate(night.t)}: {CONTEXT}.
          </h2>
        </div>
        <span className="text-[0.85rem] text-muted">Not a postpartum patient. The same engine, on a real night.</span>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-[26px] bg-[#fce4e5] p-6" data-testid="fixed-limits">
          <div className="text-[0.8rem] font-semibold uppercase tracking-[0.08em] text-[#b4232b]/80">Fixed clinical limits</div>
          <div className="mt-2 flex items-center gap-3">
            <span className="relative flex h-3.5 w-3.5 text-[#e5484d]">
              <span className="absolute inset-0 rounded-full bg-current" />
              <span className="hb-pulse absolute inset-0 rounded-full" />
            </span>
            <span className="font-title text-[2.6rem] leading-none text-[#b4232b]">Alarm</span>
          </div>
          <p className="mt-3 text-[1.1rem] font-medium text-ink">
            Oxygen {Math.round(night.spo2 ?? 0)}%, under {spo2Low}%.
          </p>
          <p className="mt-4 text-[0.95rem] text-ink-2">
            Would alarm on <b className="tnum">{fixedAlarms}</b> of her <b className="tnum">{scored.length}</b> nights.
          </p>
          <p className="mt-2 text-[0.75rem] text-muted">{String(mewc.source)}, oxygen under {spo2Low}% on the band&apos;s nightly estimate.</p>
        </div>
        <div className="rounded-[26px] bg-[#e7f3ec] p-6" data-testid="her-baseline-verdict">
          <div className="text-[0.8rem] font-semibold uppercase tracking-[0.08em] text-[#23704f]/80">Her Baseline</div>
          <div className="mt-2 flex items-center gap-3">
            <span className="h-3.5 w-3.5 rounded-full bg-[#3fa37c]" />
            <span className="font-title text-[2.6rem] leading-none text-[#23704f]">Stayed quiet</span>
          </div>
          <p className="mt-3 text-[1.1rem] font-medium text-ink">Care team saw a quiet watch. She was asked nothing.</p>
          <p className="mt-4 text-[0.95rem] text-ink-2">
            Asked her on <b className="tnum">{asked}</b> of her <b className="tnum">{scored.length}</b> nights.
          </p>
          <p className="mt-2 text-[0.75rem] text-muted">Her oxygen is often under {spo2Low}% asleep. Her own usual knows that; a fixed line does not.</p>
        </div>
      </div>
      <div className="card-night px-5 pb-3 pt-4">
        <div className="mb-1 flex items-baseline justify-between">
          <div className="text-[0.9rem] font-medium text-white/85">R-01&apos;s nights vs its usual</div>
          <div className="text-[0.74rem] text-white/40">Real band · Sensor Bio API and raw export</div>
        </div>
        <HeroChart patient={p} t={night.t + 6 * 3600_000} start={night.t - 8 * DAY_MS} end={night.t + 2 * DAY_MS} height={210} />
      </div>
    </section>
  );
}
