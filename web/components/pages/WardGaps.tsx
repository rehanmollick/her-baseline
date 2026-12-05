"use client";

import Link from "next/link";
import { DataTag } from "@/components/ui/DataTag";
import { LevelChip } from "@/components/ui/LevelChip";
import { useIndex } from "@/lib/hooks";

interface Gap {
  id: string;
  story: string;
  next_contact: string;
  day_watch: number | null;
  day_asked: number | null;
  day_routed: number | null;
  day_next_contact: number;
  days_before_next_contact: number | null;
}

/** One strip per simulated patient: when the engine watched, asked and routed, against her next scheduled visit. */
export function WardGaps() {
  const { data: index } = useIndex();
  const gaps = ((index as unknown as { ward_gaps?: Gap[] } | null)?.ward_gaps ?? []).filter((g) => g.day_routed !== null);
  if (!gaps.length) return null;
  const maxDay = Math.max(...gaps.map((g) => g.day_next_contact));
  const W = 1000;
  const padL = 12;
  const padR = 12;
  const x = (d: number) => padL + (d / maxDay) * (W - padL - padR);
  return (
    <section className="card p-4 sm:p-6" data-testid="ward-gaps">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="eyebrow">Schedule comparison, not an outcome</div>
          <h2 className="section-title mt-1">Without the band, when would someone have looked?</h2>
        </div>
        <DataTag tag="Simulated" />
      </div>
      <p className="mt-1 max-w-[92ch] text-[0.95rem]">
        For each simulated mother: the day after birth the engine first watched, the day it asked her, the day her answers
        routed her to the care team, and the day of her next routine visit. The space between the last two is what the band
        is for. These are written stories, so this compares schedules; it claims no outcome.
      </p>
      <div className="mt-4 flex flex-col gap-4">
        {gaps.map((g) => (
          <div key={g.id} className="rounded-xl border border-hairline bg-surface p-3 sm:p-4" data-testid={`ward-gap-${g.id}`}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <div>
                <Link href={`/patient/${g.id}`} className="font-bold underline">
                  Patient {g.id}
                </Link>
                <span className="ml-2 text-muted">{g.story}</span>
              </div>
              <div className="tnum text-[1.02rem]">
                <strong className="text-[1.25rem]">{Math.round(g.days_before_next_contact ?? 0)} days</strong> before her next scheduled
                contact
              </div>
            </div>
            <svg viewBox={`0 0 ${W} 58`} className="mt-2 w-full" role="img" aria-label={`Timeline for patient ${g.id} from birth to her next routine visit`}>
              <line x1={x(0)} x2={x(g.day_next_contact)} y1={22} y2={22} stroke="var(--hairline-strong)" strokeWidth={3} />
              <rect x={x(g.day_routed as number)} width={x(g.day_next_contact) - x(g.day_routed as number)} y={15} height={14} rx={7} fill="var(--accent)" fillOpacity={0.25} />
              {g.day_watch !== null ? <circle cx={x(g.day_watch)} cy={22} r={5} fill="var(--l1-fg)" /> : null}
              {g.day_asked !== null ? <circle cx={x(g.day_asked)} cy={22} r={5} fill="var(--l2-fg)" /> : null}
              <circle cx={x(g.day_routed as number)} cy={22} r={7} fill="var(--l3-fg)" />
              <circle cx={x(0)} cy={22} r={4} fill="var(--muted)" />
              <circle cx={x(g.day_next_contact)} cy={22} r={6} fill="var(--ink)" />
              <text x={x(0)} y={50} fontSize="15" fill="var(--muted)">
                Birth
              </text>
              <text x={x(g.day_routed as number)} y={50} textAnchor="middle" fontSize="15" fontWeight={700} fill="var(--l3-fg)">
                Care team · day {g.day_routed}
              </text>
              <text x={x(g.day_next_contact)} y={50} textAnchor="end" fontSize="15" fontWeight={700} fill="var(--ink)">
                Next visit · day {g.day_next_contact}
              </text>
            </svg>
            <div className="tnum mt-1 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[0.9rem] text-muted">
              {g.day_watch !== null && g.day_watch !== g.day_asked ? (
                <span className="flex items-center gap-1.5">
                  <LevelChip level={1} size="sm" /> day {g.day_watch}
                </span>
              ) : null}
              <span className="flex items-center gap-1.5">
                <LevelChip level={2} size="sm" /> day {g.day_asked}
              </span>
              <span className="flex items-center gap-1.5">
                <LevelChip level={3} size="sm" /> day {g.day_routed}
              </span>
              <span>
                {g.day_watch === g.day_asked ? "The fast pattern was flagged and asked about the same day. " : ""}
                Next scheduled contact: {g.next_contact.toLowerCase()}.
              </span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
