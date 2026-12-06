"use client";

// The worklist's banners and strips: what the care team must not miss besides the flags themselves.

import Link from "next/link";
import { ago } from "@/components/console/ui";
import { fmtShortDate, fmtTime } from "@/lib/format";

/** No care line set: mothers' Call buttons can only offer 911. */
export function NoCareLineBanner() {
  return (
    <div
      className="mt-4 rounded-[14px] bg-[#f8ecd6] px-4 py-3 text-[0.9rem] text-[#7a5418]"
      data-testid="no-care-line-banner"
    >
      <span className="font-semibold">
        Mothers&apos; Call buttons can&apos;t reach the clinic:
      </span>{" "}
      no care line is set, so they can only offer 911.{" "}
      <Link
        href="/care/system"
        className="font-semibold text-[#7a5418] underline"
      >
        Add it on System
      </Link>
    </div>
  );
}

/** The Sensor Bio integration itself is failing: real bands' quiet is not real. */
export function SyncFailingBanner({
  sync,
}: {
  sync: { since: number | null; error: string | null };
}) {
  return (
    <div
      className="mt-4 rounded-[14px] bg-[#f6dfe2] px-4 py-3 text-[0.9rem] text-[#84262f]"
      role="alert"
      data-testid="sync-failing"
    >
      <span className="font-semibold">Sensor Bio sync is failing</span>
      {sync.since
        ? ` since ${fmtShortDate(sync.since)} ${fmtTime(sync.since)}`
        : ""}
      {sync.error ? ` (${sync.error})` : ""}. Real bands&apos; new nights are
      not arriving, so a quiet night may just be missing data.{" "}
      <Link
        href="/care/system"
        className="font-semibold text-[#84262f] underline"
      >
        System
      </Link>
    </div>
  );
}

/** Her messages the team has not answered yet. */
export function UnreadMessages({
  messages,
  now,
}: {
  messages: { patient: string; name: string; text: string; t: number }[];
  now: number;
}) {
  return (
    <section
      className="mt-4 rounded-[16px] bg-white px-5 py-3.5 ring-1 ring-[#5d2d4c]/[0.06]"
      data-testid="unread-messages"
    >
      <h2 className="text-[0.92rem] font-semibold">
        Messages waiting for a reply · {messages.length}
      </h2>
      <ul className="mt-2 divide-y divide-[#5d2d4c]/[0.05]">
        {messages.map((m) => (
          <li key={m.patient}>
            <Link
              href={`/care/patients/${m.patient}#conversation`}
              className="flex items-baseline gap-3 py-2 text-[0.9rem] no-underline hover:bg-[#5d2d4c]/[0.015]"
              data-testid={`unread-${m.patient}`}
            >
              <span className="w-20 shrink-0 font-semibold text-ink">
                {m.name}
              </span>
              <span className="min-w-0 flex-1 truncate text-ink-2">
                “{m.text}”
              </span>
              <span className="tnum shrink-0 text-[0.8rem] text-muted">
                {now ? ago(m.t, now) : ""}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Real bands with no night in over a day: no data is not a quiet night. */
export function SilentBands({
  silent,
  now,
}: {
  silent: { id: string; name: string; lastNight: number | null }[];
  now: number;
}) {
  return (
    <section
      className="mt-4 rounded-[16px] bg-white px-5 py-3.5 ring-1 ring-[#5d2d4c]/[0.06]"
      data-testid="silent"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[0.92rem] font-semibold">
          No night in over a day · {silent.length}
        </h2>
        <span className="text-[0.78rem] text-muted">
          Band off, not worn or not syncing. No data is not a quiet night.
        </span>
      </div>
      <ul className="mt-2 flex flex-wrap gap-2 text-[0.85rem]">
        {silent.map((p) => (
          <li key={p.id}>
            <Link
              href={`/care/patients/${p.id}`}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#fcedf6] px-3 py-1 text-ink no-underline hover:bg-[#5d2d4c]/[0.06]"
              data-testid={`silent-${p.id}`}
            >
              <span className="font-medium">{p.name}</span>
              <span className="tnum text-muted">
                {!p.lastNight
                  ? "never"
                  : now
                    ? `${Math.max(1, Math.floor((now - p.lastNight) / 86400_000))} d`
                    : ""}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
