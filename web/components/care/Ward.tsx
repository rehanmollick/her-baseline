"use client";

// Care team: every patient as a card. Color first, then a week of nights, then at most four words.
// Cards re-sort as the clock moves and as she answers on her phone.

import Link from "next/link";
import { useLayoutEffect, useMemo, useRef } from "react";
import { DataTag } from "@/components/ui/DataTag";
import { useAllLive, useClock } from "@/lib/clock";
import { daysPostpartum } from "@/lib/format";
import { useAllPatients } from "@/lib/hooks";
import { liveStateAt } from "@/lib/liveState";
import type { Patient, PatientState } from "@/lib/types";
import { useWidth } from "@/components/charts/util";
import { devOf, SERIES } from "./HeroChart";
import { reasonWords, statusOf, toneColor } from "./loop";
import { SyncButton } from "./Sync";

function rank(s: PatientState): number {
  if (s.status === "routed" && s.acknowledged_t === null) return s.emergency_first ? 0 : s.urgency === "now" ? 1 : 2;
  if (s.status === "checkin") return 3;
  if (s.status === "routed") return 4;
  if (s.status === "watch") return 5;
  if (s.status === "reassured") return 6;
  if (s.status === "under_care") return 7;
  return 8;
}

/** The furthest any signal sat from her usual that night (worse is up). */
function nightDev(n: Patient["nights"][number]): number {
  let m = -1;
  for (const s of SERIES) {
    const v = devOf(n, s.key);
    if (v !== null && v > m) m = v;
  }
  return m;
}

function useGridFlip(order: string) {
  const ref = useRef<HTMLDivElement | null>(null);
  const pos = useRef<Map<string, DOMRect>>(new Map());
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const items = Array.from(el.querySelectorAll<HTMLElement>("[data-flip-id]"));
    const next = new Map<string, DOMRect>();
    for (const it of items) next.set(it.dataset.flipId!, it.getBoundingClientRect());
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!reduce) {
      for (const it of items) {
        const a = pos.current.get(it.dataset.flipId!);
        const b = next.get(it.dataset.flipId!)!;
        if (!a) continue;
        const dx = a.left - b.left;
        const dy = a.top - b.top;
        if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
        it.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], { duration: 520, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
      }
    }
    pos.current = next;
  }, [order]);
  return ref;
}

export function Ward() {
  const { data: patients, error } = useAllPatients();
  const clock = useClock();
  const live = useAllLive();
  const rows = useMemo(() => {
    if (!patients || !clock.ready) return [];
    return patients
      .map((p) => ({ p, s: liveStateAt(p, clock.t, live[p.id] ?? []) }))
      .sort((a, b) => rank(a.s) - rank(b.s) || (a.p.source === b.p.source ? 0 : a.p.source === "simulated" ? -1 : 1) || a.p.id.localeCompare(b.p.id));
  }, [patients, clock.ready, clock.t, live]);
  const order = rows.map((r) => r.p.id).join(",");
  const ref = useGridFlip(order);

  const needCall = rows.filter((r) => r.s.status === "routed" && r.s.acknowledged_t === null).length;
  const waiting = rows.filter((r) => r.s.status === "checkin").length;
  const watching = rows.filter((r) => r.s.status === "watch").length;
  const quiet = rows.length - needCall - waiting - watching;

  return (
    <main className="mx-auto max-w-[1280px] px-4 pb-16 pt-8 sm:px-8" data-testid="ward">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="page-title">Care team</h1>
        <div className="flex flex-wrap gap-2 text-[0.85rem]" data-testid="ward-summary">
          <Count n={needCall} label="need a call" color="#e5484d" />
          <Count n={waiting} label="asked" color="#ec7a45" />
          <Count n={watching} label="watching" color="#e2a336" />
          <Count n={quiet} label="quiet" color="#3fa37c" />
        </div>
      </div>
      {error ? <p className="mt-8 text-muted">{error}</p> : null}
      <div ref={ref} className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" data-testid="ward-list">
        {rows.map(({ p, s }) => (
          <Card key={p.id} p={p} s={s} t={clock.t} />
        ))}
      </div>
    </main>
  );
}

function Count({ n, label, color }: { n: number; label: string; color: string }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1.5 ring-1 ring-black/5 transition-all">
      <span className="h-2 w-2 rounded-full" style={{ background: color, opacity: n ? 1 : 0.3 }} />
      <span className="tnum font-semibold">{n}</span>
      <span className="text-muted">{label}</span>
    </span>
  );
}

function Card({ p, s, t }: { p: Patient; s: PatientState; t: number }) {
  const st = statusOf(s);
  const c = toneColor(st.tone);
  const nights = p.nights.filter((n) => n.t <= t).slice(-7);
  const day = daysPostpartum(p.delivered, t);
  const real = p.source === "real";
  return (
    <div data-flip-id={p.id} className="relative" data-testid={`ward-card-${p.id}`} data-status={s.status} data-urgency={s.urgency ?? ""}>
      <Link
        href={`/patient/${p.id}`}
        data-level-paint
        className="group block overflow-hidden rounded-[22px] bg-white no-underline shadow-[var(--shadow)] ring-1 ring-black/[0.05] transition-[transform,box-shadow] duration-300 hover:-translate-y-0.5 hover:shadow-[var(--shadow-lift)]"
      >
        <div data-level-paint className="px-5 pb-4 pt-4" style={{ background: st.loud ? c.solid : c.soft }}>
          <div className="flex items-center justify-between">
            <span className={`font-title text-[1.7rem] leading-none ${st.loud ? "text-white" : "text-ink"}`}>{p.id}</span>
            <span className={`text-[0.72rem] font-medium ${st.loud ? "text-white/80" : "text-muted"}`}>
              {real ? "" : day !== null && day >= 0 ? `Day ${day}` : ""}
            </span>
          </div>
          <div className="mt-5 flex items-center gap-2" data-testid="card-status">
            <span className="relative flex h-2.5 w-2.5" style={{ color: st.loud ? "#fff" : c.solid }}>
              <span className="absolute inset-0 rounded-full bg-current" />
              {st.loud ? <span className="hb-pulse absolute inset-0 rounded-full" /> : null}
            </span>
            <span className="text-[1.35rem] font-semibold leading-none tracking-tight" style={{ color: st.loud ? "#fff" : c.fg }}>
              {st.word}
            </span>
          </div>
        </div>
        <div className="px-5 pb-4 pt-3">
          <WeekSpark nights={nights} />
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="truncate text-[0.88rem] text-ink-2" data-testid="card-reason">
              {reasonWords(p, s)}
            </span>
            <DataTag tag={p.tag} size="sm" className="!px-1.5 !text-[0.6rem]" />
          </div>
        </div>
      </Link>
      {real ? <SyncButton id={p.id} compact className="absolute right-3 top-3" /> : null}
    </div>
  );
}

function WeekSpark({ nights }: { nights: Patient["nights"] }) {
  const [ref, W] = useWidth<HTMLDivElement>(240);
  const H = 40;
  if (nights.length < 2) return <div ref={ref} className="h-10" />;
  const vals = nights.map(nightDev);
  const lo = -1.5;
  const hi = Math.max(3, ...vals);
  const x = (i: number) => 4 + (i / (nights.length - 1)) * (W - 8);
  const y = (v: number) => 4 + (1 - (Math.max(lo, v) - lo) / (hi - lo)) * (H - 8);
  return (
    <div ref={ref}>
    <svg width={W} height={H} className="block h-10 w-full" aria-label="Last 7 nights">
      <rect x={0} y={y(1)} width={W} height={y(-1) - y(1)} rx={4} fill="#3fa37c" fillOpacity="0.08" />
      <polyline points={vals.map((v, i) => `${x(i)},${y(v)}`).join(" ")} fill="none" stroke="#16171a" strokeOpacity="0.55" strokeWidth="1.6" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      {nights.map((n, i) => (
        <circle key={n.date} cx={x(i)} cy={y(vals[i])} r={n.result.level >= 1 ? 3.4 : 2.2} fill={n.result.level >= 2 ? "#ec7a45" : n.result.level === 1 ? "#e2a336" : "#16171a"} fillOpacity={n.result.level >= 1 ? 1 : 0.45} />
      ))}
    </svg>
    </div>
  );
}
