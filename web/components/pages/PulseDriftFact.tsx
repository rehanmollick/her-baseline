"use client";

import Link from "next/link";
import { fmtDateKey } from "@/lib/format";
import { useIndex, usePatient } from "@/lib/hooks";

/** What personal pulse-shape drift did on the real wearer, read from patients/R-01.json
 * (nights[].pulse_drift and pulse_screen_positive). Nothing here is hardcoded. */
export function usePulseDriftFact() {
  const { data: p } = usePatient("R-01");
  const { data: index } = useIndex();
  const nights = (p?.nights ?? []).filter((n) => typeof n.pulse_drift === "number");
  const positives = nights.filter((n) => n.pulse_screen_positive);
  return {
    ready: Boolean(p),
    n: nights.length,
    positives: positives.map((n) => ({ date: n.date, drift: n.pulse_drift as number })),
    threshold: index?.pulse_threshold,
  };
}

/** One sentence: "On the real wearer, 1 of 11 nights was positive (Nov 26)." */
export function PulseDriftFact({ link = true }: { link?: boolean }) {
  const f = usePulseDriftFact();
  if (!f.ready) return <span className="text-muted">Loading the real wearer&apos;s nights…</span>;
  if (f.n === 0) return <span>No real nights with raw PPG have a drift value yet.</span>;
  const k = f.positives.length;
  const dates = f.positives.map((x) => fmtDateKey(x.date)).join(", ");
  return (
    <span data-testid="pulse-drift-fact" className="tnum">
      On the real wearer&apos;s raw PPG, <strong>{k} of {f.n} nights</strong> {k === 1 ? "was" : "were"} positive
      {k ? ` (${dates})` : ""}
      {f.threshold !== undefined ? `, against a drift threshold of ${f.threshold}` : ""}.
      {link ? (
        <>
          {" "}
          <Link className="link" href="/patient/R-01">
            See that night on Patient R-01
          </Link>
          .
        </>
      ) : null}
    </span>
  );
}
