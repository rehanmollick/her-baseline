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
import { nameOf } from "@/lib/people";
import type { Patient, PatientState } from "@/lib/types";
import { useWidth } from "@/components/charts/util";
import { devOf, SERIES } from "./HeroChart";
import { reasonWords, statusOf, toneColor, watchKind, type WatchKind } from "./loop";
import { SyncAll, SyncBar, SyncButton, SyncStamp } from "./Sync";

function rank(s: PatientState, wk: WatchKind | null): number {
  if (s.status === "routed" && s.acknowledged_t === null) return s.emergency_first ? 0 : s.urgency === "now" ? 1 : 2;
  if (s.status === "checkin") return 3;
  if (s.status === "routed") return 4;
  if (s.status === "watch") return wk === "clear" ? 5 : 6;
  if (s.status === "reassured") return 7;
  if (s.status === "under_care") return 8;
  return 9;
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
      .map((p) => {
        const s = liveStateAt(p, clock.t, live[p.id] ?? []);
        return { p, s, wk: watchKind(p, s) };
      })
      .sort((a, b) => rank(a.s, a.wk) - rank(b.s, b.wk) || (a.p.source === b.p.source ? 0 : a.p.source === "simulated" ? -1 : 1) || a.p.id.localeCompare(b.p.id));
  }, [patients, clock.ready, clock.t, live]);
  const order = rows.map((r) => r.p.id).join(",");
  const ref = useGridFlip(order);

  const needCall = rows.filter((r) => r.s.status === "routed" && r.s.acknowledged_t === null).length;
  const asked = rows.filter((r) => r.s.status === "checkin").length;
  const watching = rows.filter((r) => r.wk === "clear").length;
  const calm = rows.filter((r) => r.wk === "mild" || r.wk === "short").length;
  const quiet = rows.length - needCall - asked - watching - calm;

  return (
    <main className="mx-auto max-w-[1280px] px-4 pb-16 pt-8 sm:px-8" data-testid="ward">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div>
          <h1 className="page-title">Care team</h1>
          {patients && clock.ready ? <QuietStat patients={patients} t={clock.t} /> : null}
        </div>
        <Summary
          total={rows.length}
          parts={[
            { n: needCall, label: "need a call", color: "#e5484d" },
            { n: asked, label: "asked", color: "#ec7a45" },
            { n: watching, label: "watching", color: "#e2a336" },
            { n: calm, label: "mild", color: "#e6d3a6" },
            { n: quiet, label: "quiet", color: "#3fa37c" },
          ]}
        />
      </div>
      {patients ? (
        <div className="mt-6 flex justify-end">
          <SyncAll ids={patients.filter((p) => p.source === "real").map((p) => p.id)} />
        </div>
      ) : null}
      {error ? <p className="mt-8 text-muted">{error}</p> : null}
      <div ref={ref} className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" data-testid="ward-list">
        {rows.map(({ p, s, wk }) => (
          <Card key={p.id} p={p} s={s} wk={wk} t={clock.t} />
        ))}
        {!rows.length && !error
          ? Array.from({ length: 8 }, (_, i) => <div key={i} className="h-[200px] animate-pulse rounded-[22px] bg-black/[0.045]" data-testid="card-skeleton" />)
          : null}
      </div>
      {patients && clock.ready ? <RealNights patients={patients} t={clock.t} /> : null}
    </main>
  );
}

/** One bar for the whole ward: how many cards sit in each state. */
function Summary({ total, parts }: { total: number; parts: { n: number; label: string; color: string }[] }) {
  return (
    <div className="w-full max-w-[460px]" data-testid="ward-summary">
      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-black/[0.05]">
        {parts.map((x) => (
          <div key={x.label} className="h-full transition-[width] duration-500 ease-out" style={{ width: `${total ? (100 * x.n) / total : 0}%`, background: x.color }} />
        ))}
      </div>
      <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[0.82rem]">
        {parts.map((x) => (
          <span key={x.label} className={`inline-flex items-center gap-1.5 ${x.n ? "" : "opacity-35"}`} data-testid={`summary-${x.label.replace(/ /g, "-")}`}>
            <span className="h-2 w-2 rounded-full" style={{ background: x.color }} />
            <span className="tnum font-semibold">{x.n}</span>
            <span className="text-muted">{x.label}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

/** Every real band night scored so far, one dot each. The honest rate of the engine on real data. */
function realNights(patients: Patient[], t: number) {
  return patients
    .filter((p) => p.source === "real")
    .flatMap((p) => p.nights.filter((n) => n.t <= t && n.result.grade !== "unscored").map((n) => ({ id: p.id, n })))
    .sort((a, b) => a.n.t - b.n.t);
}

/** "78 of 106 real band nights stayed quiet", up to the clock. */
function QuietStat({ patients, t }: { patients: Patient[]; t: number }) {
  const nights = realNights(patients, t);
  if (!nights.length) return null;
  const quiet = nights.filter((x) => x.n.result.level === 0).length;
  return (
    <p className="mt-2 text-[1rem] text-ink-2" data-testid="quiet-stat" data-n={quiet} data-of={nights.length}>
      <b className="tnum font-semibold text-ink">{quiet}</b> of <b className="tnum font-semibold text-ink">{nights.length}</b> real band nights stayed quiet
    </p>
  );
}

function RealNights({ patients, t }: { patients: Patient[]; t: number }) {
  const nights = realNights(patients, t);
  if (!nights.length) return null;
  const kind = (r: Patient["nights"][number]["result"]) =>
    r.level >= 2 ? "asked" : r.level === 1 ? (r.downgraded_from || (r.grade === "mild" && !r.persistent_single) ? "mild" : "watch") : "quiet";
  const quiet = nights.filter((x) => kind(x.n.result) === "quiet").length;
  const neverAsked = nights.filter((x) => x.n.result.level < 2).length;
  const color = { quiet: "#3fa37c", mild: "#e6d3a6", watch: "#e2a336", asked: "#ec7a45" } as const;
  return (
    <section className="mt-12 rounded-[22px] bg-white px-6 py-6 ring-1 ring-black/[0.05] sm:px-8" data-testid="real-nights">
      <div className="flex flex-wrap items-end gap-x-10 gap-y-4">
        <Big n={quiet} of={nights.length} label="real nights stayed quiet" testid="real-quiet" />
        <Big n={neverAsked} of={nights.length} label="never asked her anything" testid="real-never-asked" />
        <span className="ml-auto inline-flex items-center gap-1.5 text-[0.75rem] text-muted">
          <SensorBioMark /> via Sensor Bio API
        </span>
      </div>
      <div className="mt-5 flex flex-wrap gap-[5px]" aria-label="Every real night, oldest first">
        {nights.map(({ id, n }) => {
          const k = kind(n.result);
          return (
            <span
              key={id + n.date}
              title={`${id} · ${n.date} · ${k}`}
              className="h-3 w-3 rounded-full"
              style={{ background: k === "mild" ? "transparent" : color[k], boxShadow: k === "mild" ? `inset 0 0 0 2px ${color.mild}` : undefined, animation: "hb-fade 400ms both" }}
            />
          );
        })}
      </div>
    </section>
  );
}

function Big({ n, of, label, testid }: { n: number; of: number; label: string; testid: string }) {
  return (
    <div data-testid={testid} data-n={n} data-of={of}>
      <div className="tnum flex items-baseline gap-1.5">
        <span className="font-title text-[2.6rem] leading-none">{n}</span>
        <span className="text-[1rem] text-muted">of {of}</span>
      </div>
      <div className="mt-1 text-[0.85rem] text-ink-2">{label}</div>
    </div>
  );
}

export function SensorBioMark({ className = "" }: { className?: string }) {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" className={className} aria-hidden>
      <circle cx="6" cy="6" r="5" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path d="M2.2 6.4h1.9l1-2.2 1.6 4 1-1.8h2.1" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Card({ p, s, wk, t }: { p: Patient; s: PatientState; wk: WatchKind | null; t: number }) {
  const st = statusOf(s, wk);
  const calm = st.tone === "calm";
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
            <span className={`font-title text-[1.7rem] leading-none ${st.loud ? "text-white" : "text-ink"}`} data-testid="card-name">{nameOf(p)}</span>
            <span className={`tnum text-[0.72rem] font-medium ${st.loud ? "text-white/80" : "text-muted"}`}>
              {real ? "" : `${p.id}${day !== null && day >= 0 ? ` · Day ${day}` : ""}`}
            </span>
          </div>
          <div className="mt-5 flex items-center gap-2" data-testid="card-status">
            <span className="relative flex h-2.5 w-2.5" style={{ color: st.loud ? "#fff" : c.solid }}>
              <span className={`absolute inset-0 rounded-full ${calm ? "ring-2 ring-current ring-inset" : "bg-current"}`} />
              {st.loud ? <span className="hb-pulse absolute inset-0 rounded-full" /> : null}
            </span>
            <span className={`text-[1.35rem] leading-none tracking-tight ${calm ? "font-medium" : "font-semibold"}`} style={{ color: st.loud ? "#fff" : c.fg }}>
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
            {real ? null : <DataTag tag={p.tag} size="sm" className="!px-1.5 !text-[0.6rem]" />}
          </div>
          {real ? <SyncStamp id={p.id} className="mt-1.5 flex" /> : null}
        </div>
      </Link>
      {real ? <SyncBar id={p.id} /> : null}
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
