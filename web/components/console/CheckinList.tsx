"use client";

import { RULES } from "@/lib/rules";
import { fmtShortDate, fmtTime } from "@/lib/format";
import type { CheckinView } from "@/lib/client/types";

const KIND: Record<string, string> = { hypertensive: "Blood pressure", infection: "Infection", hemorrhage: "Bleeding", heart_failure: "Breathing and swelling", general: "General" };

export function CheckinList({ checkins }: { checkins: CheckinView[] }) {
  if (!checkins.length) return <p className="py-10 text-center text-muted">The engine has not asked her anything.</p>;
  return (
    <div className="space-y-3" data-testid="checkin-list">
      {checkins.map((c) => {
        const spec = RULES.checkins[c.kind as keyof typeof RULES.checkins];
        return (
          <section key={c.id} className="rounded-[16px] bg-white p-5 ring-1 ring-black/[0.06]" data-testid={`checkin-row-${c.id}`} data-status={c.status}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="font-semibold">{KIND[c.kind] ?? c.kind} check-in</span>
              <span className="tnum text-[0.85rem] text-muted">
                sent {fmtShortDate(c.sentAt)} {fmtTime(c.sentAt)}
                {c.answeredAt ? ` · answered ${fmtTime(c.answeredAt)}` : ""} · {c.status}
              </span>
            </div>
            {c.answers ? (
              <ul className="mt-3 grid gap-1 text-[0.88rem] sm:grid-cols-2">
                {spec.questions.map((q) => (
                  <li key={q.id} className="flex gap-2">
                    <span className={`w-8 shrink-0 font-semibold ${c.answers![q.id] ? "text-[#b4232b]" : "text-muted"}`}>{c.answers![q.id] ? "Yes" : "No"}</span>
                    <span className="text-ink-2">{q.text}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-[0.88rem] text-muted">{c.status === "expired" ? "Not answered." : "Waiting for her answers."}</p>
            )}
            {c.readings.length || c.temperatureC ? (
              <div className="tnum mt-3 flex flex-wrap gap-2 text-[0.88rem]">
                {c.readings.map((r, i) => (
                  <span key={i} className="rounded-full bg-[#f6f5f1] px-3 py-1 font-semibold">
                    {r.systolic}/{r.diastolic}
                  </span>
                ))}
                {c.temperatureC ? <span className="rounded-full bg-[#f6f5f1] px-3 py-1 font-semibold">{c.temperatureC.toFixed(1)} °C</span> : null}
              </div>
            ) : null}
            {c.outcome?.route ? <p className="mt-3 text-[0.88rem]"><span className="text-muted">Outcome: </span>{c.outcome.route}</p> : null}
          </section>
        );
      })}
    </div>
  );
}
