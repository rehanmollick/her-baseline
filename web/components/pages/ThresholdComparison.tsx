"use client";

import { DataTag } from "@/components/ui/DataTag";
import { fmtDateKey } from "@/lib/format";
import { useAllPatients } from "@/lib/hooks";
import { RULES } from "@/lib/rules";
import type { Patient } from "@/lib/types";

const MEW = RULES.maternal_early_warning as { hr_high: number; rr_high: number; spo2_low: number; source: string };

/** Nights with a formed baseline: the same nights the engine scores. */
function scored(p: Patient) {
  const dates = new Set(p.timeline.filter((e) => e.kind === "night" && e.grade !== "unscored").map((e) => e.date));
  return p.nights.filter((n) => dates.has(n.date));
}

/** First time the engine reached this level, from a night or from a daytime pattern. */
function firstAt(p: Patient, level: number): { date: string; daytime: boolean } | null {
  const e = [...p.timeline].sort((a, b) => a.t - b.t).find((x) => x.level >= level);
  return e ? { date: e.date, daytime: e.kind !== "night" } : null;
}

/**
 * The same nights under fixed alarm limits. A fixed limit asks "is this number abnormal for anyone?";
 * the engine asks "is this unusual for her?". Counted live from the patient files the app ships.
 */
export function ThresholdComparison() {
  const all = useAllPatients();
  if (!all.data) return null;
  const sims = all.data.filter((p) => p.source === "simulated");
  const reals = all.data.filter((p) => p.source === "real");

  const realNights = reals.flatMap((p) => scored(p));
  const hrRr = realNights.filter((n) => (n.hr ?? 0) > MEW.hr_high || (n.resp ?? 0) > MEW.rr_high).length;
  const spo2 = realNights.filter((n) => n.spo2 !== null && n.spo2 !== undefined && n.spo2 < MEW.spo2_low).length;
  const oursWatch = reals.reduce((a, p) => a + p.timeline.filter((e) => e.kind === "night" && e.level === 1).length, 0);
  const oursAsk = reals.reduce((a, p) => a + p.timeline.filter((e) => e.kind === "night" && e.level >= 2).length, 0);

  return (
    <section className="card mb-5 p-4 sm:p-6" data-testid="threshold-comparison">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="eyebrow">Why her own baseline, not a fixed limit</div>
          <h2 className="section-title mt-1">The same nights under fixed alarm limits</h2>
        </div>
      </div>
      <p className="mt-1 max-w-[80ch] text-[0.95rem] text-ink-2">
        A fixed limit asks whether a number is abnormal for anyone. The published awake limits are a heart rate over {MEW.hr_high}, breathing over{" "}
        {MEW.rr_high} a minute, or oxygen under {MEW.spo2_low}% ({MEW.source}). Here they are applied to the sleeping signals the band records.
      </p>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-hairline-strong p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[1.02rem] font-bold">Mostly silent: the four simulated mothers</h3>
            <DataTag tag="Simulated" size="sm" />
          </div>
          <div className="mt-2 overflow-x-auto">
            <table className="table-hb tnum w-full text-[0.9rem] [&_th]:!whitespace-normal">
              <thead>
                <tr>
                  <th>Patient</th>
                  <th>Highest heart rate and breathing</th>
                  <th>Fixed limits</th>
                  <th>Her Baseline</th>
                </tr>
              </thead>
              <tbody>
                {sims.map((p) => {
                  const ns = scored(p);
                  const hr = Math.max(...ns.map((n) => n.hr ?? 0));
                  const rr = Math.max(...ns.map((n) => n.resp ?? 0));
                  // the continuous trace covers the day too: a daytime peak counts against the limit
                  const dayHr = Math.max(0, ...(p.trace ?? []).map((x) => x.hr ?? 0));
                  const dayRr = Math.max(0, ...(p.trace ?? []).map((x) => x.resp ?? 0));
                  const fired = ns.some((n) => (n.hr ?? 0) > MEW.hr_high || (n.resp ?? 0) > MEW.rr_high) || dayHr > MEW.hr_high || dayRr > MEW.rr_high;
                  const lowO2 = ns.filter((n) => n.spo2 !== null && n.spo2 !== undefined && n.spo2 < MEW.spo2_low);
                  const watch = firstAt(p, 1);
                  const ask = firstAt(p, 2);
                  return (
                    <tr key={p.id} data-testid={`threshold-row-${p.id}`}>
                      <td className="whitespace-nowrap font-bold">{p.display}</td>
                      <td>
                        asleep {hr.toFixed(0)} bpm, {rr.toFixed(1)} /min
                        {dayHr ? <span className="block text-muted">all-day peak {dayHr.toFixed(0)} bpm</span> : null}
                      </td>
                      <td>
                        <span className="block whitespace-nowrap font-bold">heart rate, breathing: {fired ? "fired" : "never fired"}</span>
                        <span className={`block ${lowO2.length ? "font-bold" : "text-muted"}`} data-testid={`threshold-o2-${p.id}`}>
                          oxygen: {lowO2.length ? `fired on ${lowO2.length} ${lowO2.length === 1 ? "night" : "nights"}, first ${fmtDateKey(lowO2[0].date)}` : "never fired"}
                        </span>
                      </td>
                      <td>
                        {ask && watch && ask.date === watch.date
                          ? `asked her ${fmtDateKey(ask.date)}${ask.daytime ? " (daytime pattern, within hours)" : ""}`
                          : `${watch ? `watch ${fmtDateKey(watch.date)}` : "no watch"}${ask ? `, asked her ${fmtDateKey(ask.date)}` : ""}`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-[0.86rem] text-muted">
            The heart rate and breathing limits never fire: each change is large against her own nights and small against a population limit (the bleeding
            patient&apos;s daytime peak comes within 2 bpm). The oxygen limit does fire for one of the four, the slow heart-strain trend, a day before
            our first watch. The sizes of the simulated changes are our own parameters, so this shows the mechanism, not a detection rate.
          </p>
        </div>

        <div className="rounded-xl border border-hairline-strong p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[1.02rem] font-bold">Too loud: the real bands</h3>
            <DataTag tag="Real band data" size="sm" />
          </div>
          <div className="mt-3 grid grid-cols-3 gap-3 text-center">
            <div className="rounded-lg bg-surface-2 p-3">
              <div className="text-[1.9rem] font-bold leading-none" data-testid="threshold-hrrr">
                {hrRr}
              </div>
              <div className="mt-1 text-[0.84rem] text-ink-2">
                nights over the heart rate or breathing limit, of {realNights.length}
              </div>
            </div>
            <div className="rounded-lg bg-surface-2 p-3">
              <div className="text-[1.9rem] font-bold leading-none" data-testid="threshold-spo2">
                {spo2}
              </div>
              <div className="mt-1 text-[0.84rem] text-ink-2">nights under the oxygen limit on the band&apos;s estimate: {spo2} alarms</div>
            </div>
            <div className="rounded-lg border-2 border-accent bg-accent-soft p-3">
              <div className="text-[1.9rem] font-bold leading-none" data-testid="threshold-ours">
                {oursAsk}
              </div>
              <div className="mt-1 text-[0.84rem] text-ink-2">
                nights Her Baseline asked her a question; the clinician also saw {oursWatch} quiet watches
              </div>
            </div>
          </div>
          <p className="mt-2 text-[0.86rem] text-muted">
            Healthy volunteers. A fixed oxygen limit turns a wrist estimate that normally sits at 91 to 96% into repeated alarms, and the heart rate and breathing
            limits are too far away to notice anything. The limits were written for awake readings, which is part of the point: nightly wearable data needs
            its own yardstick.
          </p>
        </div>
      </div>
    </section>
  );
}
