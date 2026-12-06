"use client";

import Link from "next/link";
import { Empty, Header, ScreenSkeleton } from "@/components/app/common";
import { useMe } from "@/components/app/MotherShell";
import { fmtShortDate, fmtTemp, fmtTime } from "@/lib/format";
import type { CheckinView } from "@/lib/client/types";

const TITLE: Record<string, string> = { hypertensive: "Blood pressure check", infection: "Infection check", hemorrhage: "Bleeding check", heart_failure: "Breathing and swelling check", general: "Quick check-in" };

function outcomeChip(c: CheckinView, team: string | null): { text: string; cls: string } {
  // once the care team has acted, that is what she needs to see
  if (team === "resolved") return { text: "Closed by your team", cls: "bg-[#f6e1ee] text-[#6e1f4d]" };
  if (team === "called") return { text: "Team called you", cls: "bg-[#f6e1ee] text-[#6e1f4d]" };
  if (team === "acknowledged") return { text: "Team has seen it", cls: "bg-[#f6e1ee] text-[#6e1f4d]" };
  if (c.status === "open") return { text: "Waiting for you", cls: "bg-[#f5e6d2] text-[#74490f]" };
  if (c.status === "waiting") return { text: "Needs a reading", cls: "bg-[#f5e6d2] text-[#74490f]" };
  if (c.status === "reassured") return { text: "All clear", cls: "bg-[#e6efe9] text-[#3f6b55]" };
  if (c.status === "expired") return { text: "Closed", cls: "bg-[#5d2d4c]/[0.05] text-muted" };
  const u = c.outcome?.emergency_first ? "Call 911" : c.outcome?.urgency === "now" ? "Call now" : "Call today";
  return { text: u, cls: "bg-[#f6dfe2] text-[#a53b43]" };
}

export default function Checkins() {
  const { me } = useMe();
  if (!me) return <ScreenSkeleton />;
  // readings she took on her own (a check-in's readings show on the check-in)
  const logged = me.events.filter((e) => e.type === "reading" && !e.data?.checkin).slice(0, 20);
  return (
    <main data-testid="checkins">
      <Header eyebrow="Your answers and readings" title="Check-ins" />
      <div className="mt-5 space-y-2.5 px-5">
        {me.checkins.length || logged.length ? null : <Empty title="No check-ins yet" sub="Your band asks only when your own normal changes. Readings you log show here too." />}
        {me.checkins.map((c) => {
          const team = c.status === "routed" ? (me.flags.find((f) => f.checkinId === c.id && f.kind === "routed")?.status ?? null) : null;
          const chip = outcomeChip(c, team === "new" ? null : team);
          const open = c.status === "open" || c.status === "waiting";
          const body = (
            <div className="flex items-center gap-3 rounded-[22px] bg-white p-4 ring-1 ring-[#5d2d4c]/[0.05]">
              <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-semibold text-ink">{TITLE[c.kind] ?? "Check-in"}</span>
                <span className="tnum block text-[13px] text-muted">
                  {fmtShortDate(c.sentAt)} {fmtTime(c.sentAt)}
                  {c.readings.length ? ` · ${c.readings.map((r) => `${r.systolic}/${r.diastolic}`).join(", ")}` : ""}
                  {c.temperatureC ? ` · ${fmtTemp(c.temperatureC, me.units)}` : ""}
                </span>
              </span>
              <span className={`shrink-0 rounded-full px-2.5 py-1 text-[12px] font-semibold ${chip.cls}`}>{chip.text}</span>
            </div>
          );
          // every check-in opens again: an open one to finish it, a closed one to see her answers and what to say
          return (
            <Link key={c.id} href={`/app/checkin/${c.id}`} className="block no-underline" data-testid={`checkin-${c.id}`} data-open={open || undefined}>
              {body}
            </Link>
          );
        })}
        {logged.length ? (
          <section className="pt-3" data-testid="logged-readings">
            <div className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">Readings you logged</div>
            <div className="divide-y divide-[#5d2d4c]/[0.05] rounded-[22px] bg-white ring-1 ring-[#5d2d4c]/[0.05]">
              {logged.map((e) => (
                <div key={e.id} className="tnum flex items-baseline justify-between px-4 py-3">
                  <span className="text-[16px] font-semibold text-ink">
                    {String(e.data?.systolic)}/{String(e.data?.diastolic)}
                  </span>
                  <span className="text-[13px] text-muted">
                    {fmtShortDate(e.t)} {fmtTime(e.t)}
                  </span>
                </div>
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </main>
  );
}
