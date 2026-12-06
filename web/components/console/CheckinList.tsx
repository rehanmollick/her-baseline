"use client";

import { RULES } from "@/lib/rules";
import { useNow } from "@/lib/client/now";
import { fmtShortDate, fmtTime } from "@/lib/format";
import type { CheckinView } from "@/lib/client/types";

const KIND: Record<string, string> = {
  hypertensive: "Blood pressure",
  infection: "Infection",
  hemorrhage: "Bleeding",
  heart_failure: "Breathing and swelling",
  general: "General",
};

export function CheckinList({
  checkins,
  onMessage,
}: {
  checkins: CheckinView[];
  onMessage?: () => void;
}) {
  const now = useNow();
  if (!checkins.length)
    return (
      <p className="py-10 text-center text-muted">
        No check-ins sent to her yet.
      </p>
    );
  return (
    <div className="space-y-3" data-testid="checkin-list">
      {checkins.map((c) => {
        const spec = RULES.checkins[c.kind as keyof typeof RULES.checkins];
        return (
          <section
            key={c.id}
            className="rounded-[16px] bg-white p-5 ring-1 ring-[#5d2d4c]/[0.06]"
            data-testid={`checkin-row-${c.id}`}
            data-status={c.status}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="font-semibold">
                {KIND[c.kind] ?? c.kind} check-in
              </span>
              <span className="tnum text-[0.85rem] text-muted">
                sent {fmtShortDate(c.sentAt)} {fmtTime(c.sentAt)}
                {c.answeredAt
                  ? ` · answered ${fmtTime(c.answeredAt)}`
                  : ""} · {c.status}
              </span>
            </div>
            {c.reason ? (
              <p
                className="mt-1 text-[0.85rem] text-ink-2"
                data-testid="checkin-why"
              >
                <span className="text-muted">Sent because: </span>
                {c.reason}
              </p>
            ) : null}
            {c.answers ? (
              <ul className="mt-3 grid gap-1 text-[0.88rem] sm:grid-cols-2">
                {spec.questions.map((q) => (
                  <li key={q.id} className="flex gap-2">
                    <span
                      className={`w-8 shrink-0 font-semibold ${c.answers![q.id] ? "text-[#a53b43]" : "text-muted"}`}
                    >
                      {c.answers![q.id] ? "Yes" : "No"}
                    </span>
                    <span className="text-ink-2">{q.text}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p
                className="mt-2 text-[0.88rem] text-muted"
                data-testid="checkin-waiting"
              >
                {c.status === "expired" ? (
                  "Not answered."
                ) : c.overdue ? (
                  <>
                    <span className="font-semibold text-[#a53b43]">
                      {now
                        ? `No answer for ${Math.floor((now - c.sentAt) / 3600_000)} h: reach out.`
                        : "No answer yet: reach out."}
                    </span>
                    {onMessage ? (
                      <button
                        type="button"
                        onClick={onMessage}
                        className="ml-3 cursor-pointer font-semibold text-[#8c2c64] hover:underline"
                        data-testid="checkin-message"
                      >
                        Message her
                      </button>
                    ) : null}
                  </>
                ) : (
                  "Waiting for her answers."
                )}
              </p>
            )}
            {c.readings.length || c.temperatureC ? (
              <div className="tnum mt-3 flex flex-wrap gap-2 text-[0.88rem]">
                {c.readings.map((r, i) => (
                  <span
                    key={i}
                    className="rounded-full bg-[#fcedf6] px-3 py-1 font-semibold"
                  >
                    {r.systolic}/{r.diastolic}
                  </span>
                ))}
                {c.temperatureC ? (
                  <span className="rounded-full bg-[#fcedf6] px-3 py-1 font-semibold">
                    {c.temperatureC.toFixed(1)} °C
                  </span>
                ) : null}
              </div>
            ) : null}
            {c.outcome?.route ? (
              <p className="mt-3 text-[0.88rem]">
                <span className="text-muted">Outcome: </span>
                {c.outcome.route}
              </p>
            ) : null}
            {c.status === "waiting" ? (
              <p
                className="mt-2 text-[0.88rem]"
                data-testid="checkin-cuff-owed"
              >
                {c.overdue ? (
                  <>
                    <span className="font-semibold text-[#a53b43]">
                      {now
                        ? `Cuff reading still not in after ${Math.floor((now - c.sentAt) / 3600_000)} h: reach out.`
                        : "Cuff reading still not in: reach out."}
                    </span>
                    {onMessage ? (
                      <button
                        type="button"
                        onClick={onMessage}
                        className="ml-3 cursor-pointer font-semibold text-[#8c2c64] hover:underline"
                      >
                        Message her
                      </button>
                    ) : null}
                  </>
                ) : (
                  <span className="text-muted">
                    Answered; waiting for her cuff reading.
                  </span>
                )}
              </p>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}
