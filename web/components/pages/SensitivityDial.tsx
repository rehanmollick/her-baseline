"use client";

import { useState } from "react";
import { healthyCohort } from "@/components/pages/EngineStatsPanel";
import { DataTag } from "@/components/ui/DataTag";
import { LevelChip } from "@/components/ui/LevelChip";
import { useEngineStats, useSensitivity } from "@/lib/hooks";

const CONDITION_LABEL: Record<string, string> = {
  infection: "Infection pattern",
  hypertensive: "Blood pressure pattern",
  hemorrhage: "Bleeding pattern",
  heart_failure: "Slow heart-strain trend",
};

function hours(h: number | null): string {
  if (h === null) return "not reached";
  if (h < 48) return `${Math.round(h)} h`;
  const d = h / 24;
  return `${d.toFixed(1)} days`;
}

/** The false-alarm trade-off as a dial. Every number was computed by re-running the engine at that setting. */
export function SensitivityDial() {
  const { data: sweep } = useSensitivity();
  const { data: stats } = useEngineStats();
  const [picked, setI] = useState<number | null>(null);
  if (!sweep || !sweep.rows.length) return null;
  const i = picked ?? Math.max(0, sweep.rows.findIndex((r) => r.shipped));
  const cohort = healthyCohort(stats, sweep);
  const rows = sweep.rows;
  const row = rows[i];
  const shipped = rows.find((r) => r.shipped) ?? row;
  const pct = (n: number, d: number) => `${((100 * n) / d).toFixed(n / d < 0.01 && n > 0 ? 2 : 1)}%`;
  return (
    <section className="card mt-5 p-4 sm:p-6" data-testid="sensitivity-dial">
      <div className="eyebrow">Try it: the false-alarm trade-off</div>
      <h2 className="section-title mt-1">How far off her baseline counts as &ldquo;clearly off&rdquo;?</h2>
      <p className="mt-1 max-w-[86ch] text-[0.95rem] text-muted">
        Move the threshold and the whole engine is re-scored: the real bands, healthy simulated patients, and the four
        simulated conditions. Lower is more sensitive and noisier. The app ships at{" "}
        <span className="tnum">{shipped.z_clear}</span>.{cohort ? ` Simulated healthy cohort: ${cohort.label}.` : ""}
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-4">
        <label htmlFor="sens-range" className="font-bold">
          Threshold
        </label>
        <input
          id="sens-range"
          type="range"
          min={0}
          max={rows.length - 1}
          step={1}
          value={i}
          onChange={(e) => setI(Number(e.target.value))}
          className="clock-range w-[min(100%,360px)]"
          aria-valuetext={`${row.z_clear} robust sigmas`}
          data-testid="sens-range"
        />
        <div className="tnum text-[1.6rem] font-bold leading-none">
          {row.z_clear.toFixed(2)}
          <span className="ml-1.5 text-[0.9rem] font-normal text-muted">robust sigmas{row.shipped ? " · shipped setting" : ""}</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {rows.map((r, k) => (
            <button key={r.z_clear} type="button" className="btn btn-sm" aria-pressed={k === i} onClick={() => setI(k)}>
              <span className="tnum">{r.z_clear}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-hairline bg-surface p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="font-bold">Real bands</div>
            <DataTag tag="Real band data" size="sm" />
          </div>
          <div className="tnum mt-3 flex items-end gap-5">
            <div>
              <div className="text-[2.2rem] font-bold leading-none" data-testid="sens-real-checkin">
                {row.real.checkin}
              </div>
              <div className="mt-1.5">
                <LevelChip level={2} size="sm" />
              </div>
            </div>
            <div>
              <div className="text-[2.2rem] font-bold leading-none">{row.real.watch}</div>
              <div className="mt-1.5">
                <LevelChip level={1} size="sm" />
              </div>
            </div>
          </div>
          <div className="tnum mt-2 text-[0.88rem] text-muted">
            nights, of {row.real.nights} real nights on people living through a hackathon fortnight
          </div>
        </div>

        <div className="rounded-xl border border-hairline bg-surface p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="font-bold">Healthy simulated patients</div>
            <DataTag tag="Simulated" size="sm" />
          </div>
          <div className="tnum mt-3 text-[2.2rem] font-bold leading-none">
            {pct(row.healthy_simulated.checkin, row.healthy_simulated.nights)}
          </div>
          <div className="mt-1.5 text-[0.95rem] font-bold">of healthy nights end in a check-in</div>
          <div className="tnum mt-1 text-[0.88rem] text-muted">
            {row.healthy_simulated.checkin} of {row.healthy_simulated.nights} nights; a watch on{" "}
            {pct(row.healthy_simulated.watch, row.healthy_simulated.nights)} (clinician only)
          </div>
          <div className="mt-1 text-[0.82rem] text-muted">One sleeper&apos;s noise, simulated: quote the real bands, not this.</div>
        </div>

        <div className="rounded-xl border border-hairline bg-surface p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="font-bold">Simulated conditions: time to her check-in</div>
            <DataTag tag="Simulated" size="sm" />
          </div>
          <table className="tnum mt-2 w-full text-[0.92rem]">
            <tbody>
              {row.conditions.map((c) => (
                <tr key={c.condition} className="border-t border-hairline">
                  <td className="py-1.5 pr-2">{CONDITION_LABEL[c.condition] ?? c.condition}</td>
                  <td className="py-1.5 pr-2 text-right font-bold">{hours(c.median_hours_to_checkin)}</td>
                  <td className="py-1.5 text-right text-muted">
                    {c.reached_checkin} of {c.runs}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-1.5 text-[0.82rem] text-muted">median from onset; runs that reached a check-in</div>
        </div>
      </div>
      <NurseMonday real={row.real} zClear={row.z_clear} shipped={row.shipped} />

      <p className="mt-3 max-w-[100ch] text-[0.86rem] text-muted">
        {sweep.note} The simulated conditions are caught at every setting, which says the simulated effects are large; it is
        the slow trend that pays for a stricter threshold.
      </p>
    </section>
  );
}

/** Idea from the nurse's review: the alert load in staffing terms. A panel of 100 mothers at the
 * real-band rates of the selected dial setting. Every number is real nights scaled to 100. */
function NurseMonday({ real, zClear, shipped }: { real: { nights: number; watch: number; checkin: number }; zClear: number; shipped: boolean }) {
  const PANEL = 100;
  if (!real.nights) return null;
  const perDay = (n: number) => (n / real.nights) * PANEL;
  const about = (v: number) => (v >= 10 ? String(Math.round(v)) : v.toFixed(1).replace(/\.0$/, ""));
  const checkins = perDay(real.checkin);
  const watches = perDay(real.watch);
  return (
    <div className="mt-4 rounded-xl border-2 border-ink bg-surface p-4" data-testid="nurse-monday">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="eyebrow">A nurse&apos;s Monday</div>
          <h3 className="font-title text-[1.25rem] font-medium leading-tight">
            A panel of <span className="tnum">{PANEL}</span> mothers, at this setting
          </h3>
        </div>
        <span className="rounded-md border-[1.5px] border-dashed border-ink-2 px-2 py-[1px] text-[0.72rem] font-bold uppercase tracking-[0.06em] text-ink-2">
          Extrapolated from real band data
        </span>
      </div>
      <div className="tnum mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex items-center gap-3">
          <div className="text-[2.2rem] font-bold leading-none" data-testid="monday-checkins">
            {about(checkins)}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2 font-bold">
              check-ins a day <LevelChip level={2} size="sm" />
            </div>
            <div className="text-[0.86rem] text-muted">Her phone asks first. The care team hears only if her answers route her, or she does not answer.</div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-[2.2rem] font-bold leading-none" data-testid="monday-watches">
            {about(watches)}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2 font-bold">
              watches a day <LevelChip level={1} size="sm" />
            </div>
            <div className="text-[0.86rem] text-muted">Read by the nurse on the ward list, one line each. Nobody is called and she is not alerted.</div>
          </div>
        </div>
      </div>
      <p className="tnum mt-3 max-w-[100ch] text-[0.88rem] text-muted">
        From {real.checkin} check-in {real.checkin === 1 ? "night" : "nights"} and {real.watch} watch {real.watch === 1 ? "night" : "nights"} in {real.nights} real
        nights at threshold {zClear}
        {shipped ? " (the shipped setting)" : ""}, scaled to {PANEL} people. Extrapolated from hackathon volunteers, who are not postpartum
        patients: <strong className="text-ink-2">postpartum sleep will be worse</strong>, so expect more than this. Move the dial to see what a
        stricter or looser threshold does to the day.
      </p>
    </div>
  );
}
