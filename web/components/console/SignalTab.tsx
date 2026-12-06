"use client";

// Placeholder until the raw-PPG analysis lands: the heartbeat-shape comparison and the raw strip.
import { PpgLive } from "@/components/care/PpgLive";
import { PulseShape } from "@/components/care/PulseShape";
import type { Night } from "@/lib/types";

export function SignalTab({ patientId, nights, kind }: { patientId: string; nights: Night[]; kind: "sim" | "real" }) {
  const hasPulse = nights.some((n) => n.pulse_drift !== null && n.pulse_drift !== undefined);
  if (!hasPulse) return <p className="py-10 text-center text-muted">Raw PPG analysis needs the band&apos;s raw export. {patientId} has nightly API data only.</p>;
  const last = nights[nights.length - 1];
  return (
    <div className="grid gap-4 lg:grid-cols-2" data-testid="signal-tab">
      <PulseShape patient={{ nights, source: kind === "real" ? "real" : "simulated" }} t={last.t} />
      <PpgLive note={patientId === "R-01" ? undefined : "Recorded on our team wearer's band, replayed"} />
    </div>
  );
}
