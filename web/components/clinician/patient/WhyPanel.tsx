"use client";

import { CHART } from "@/components/charts/util";
import { DataTag } from "@/components/ui/DataTag";
import { capitalize, fmtDateKey, fmtDateTime, fmtRelative } from "@/lib/format";
import type { Night, Patient, PatientState, SignalResult, TimelineEntry } from "@/lib/types";
import { fmtDuration, fmtSignal, fmtSigned, plural } from "./fmt";
import type { CareInfo } from "./model";
import { bandLimitsLine, bandLimitsShortNote, hardLimits, persistentSingle, persistentTitle, prospective, pulseUntrusted, rawTrust, untrustedReason, UNTRUSTED_DRIFT } from "./extra";
import { InCareBadge, SignalsChip } from "./parts";

/** The band reads wrist skin; staff must not compare it with the thermometer tiers (38.0, 39.0 °C). */
const WRIST_NOTE = "wrist skin, not core temperature";

const PULSE_FEATURE_NAMES: Record<string, string> = {
  rise_time_s: "rise time",
  rise_frac: "rise time as a share of the beat",
  area_ratio: "area before the peak",
  refl_index: "reflected wave height",
  dia_delay_s: "delay to the reflected wave",
  apg_b_a: "second-derivative b/a",
  apg_d_a: "second-derivative d/a",
};

/** Sentences that tell someone to act. Dropped once she has answered or the care team has her. */
const IMPERATIVE = /time to ask|next step|watching quietly|would prompt|no action/i;

function sentences(s: string | null | undefined): string[] {
  return (s ?? "").split(/(?<=\.)\s+/).filter(Boolean);
}

function descriptive(s: string | null | undefined): string {
  const out = sentences(s)
    .filter((x) => !IMPERATIVE.test(x))
    .join(" ")
    // "watch" wording does not apply once she has answered or been treated
    .replace(/^No longer enough to watch:\s*/i, "");
  return out.charAt(0).toUpperCase() + out.slice(1);
}

function words(s: SignalResult): { glyph: string; text: string; moved: boolean } {
  // inside the engine's small dead zone: just past the edge of her range, not counted as moved
  if (s.direction === "usual") return { glyph: "→", text: s.value > s.usual_high || s.value < s.usual_low ? "at the edge of her range" : "in range", moved: false };
  const glyph = s.delta > 0 ? "↑" : "↓";
  if (s.direction === "better") return { glyph, text: `${s.word}, not a concern`, moved: false };
  return { glyph, text: s.word, moved: true };
}

function BigTile({
  label,
  value,
  unit,
  arrow,
  line1,
  line2,
  badge,
  children,
  className = "",
  testid,
}: {
  testid?: string;
  label: string;
  value: string;
  unit?: string;
  arrow?: string;
  line1?: string;
  line2?: string;
  badge?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`rounded-xl border-2 border-ink bg-surface px-3 py-2.5 ${className}`} data-moved="1" data-testid={testid}>
      <div className="text-[0.86rem] font-bold leading-tight text-ink-2">{label}</div>
      <div className="tnum mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1">
        <span className="text-[2rem] font-bold leading-none">{value}</span>
        {unit ? <span className="min-w-0 self-end text-[0.8rem] text-muted">{unit}</span> : null}
        {badge ? <span className="ml-auto">{badge}</span> : null}
      </div>
      {line1 ? <div className="tnum mt-1.5 text-[0.88rem] leading-tight text-ink-2">{line1}</div> : null}
      {line2 || arrow ? (
        <div className="text-[0.86rem] font-bold leading-tight text-ink">
          {arrow ? <span aria-hidden>{arrow} </span> : null}
          {line2}
        </div>
      ) : null}
      {children}
    </div>
  );
}

const BADGE = "shrink-0 rounded bg-ink px-1.5 py-[1px] text-[0.69rem] font-bold uppercase tracking-wider text-white";

function SmallTile({ s }: { s: SignalResult }) {
  const f = fmtSignal(s);
  const w = words(s);
  return (
    <div className={`rounded-lg px-2.5 py-2 ${w.moved ? "border-[1.5px] border-ink bg-surface" : "border border-hairline bg-surface-2"}`} data-moved={w.moved ? "1" : "0"}>
      <div className={`text-[0.78rem] font-bold leading-tight ${w.moved ? "text-ink-2" : "text-muted"}`}>{capitalize(s.label)}</div>
      <div className="tnum mt-0.5 flex items-baseline gap-1">
        <span className="text-[1.15rem] font-bold leading-none text-ink-2">{f.value}</span>
        <span className="text-[0.75rem] text-muted">{s.unit}</span>
        {w.moved ? <span className={`ml-auto self-center ${BADGE}`}>Moved</span> : null}
      </div>
      <div className="tnum mt-0.5 text-[0.76rem] leading-tight text-muted">usually {f.range}</div>
      {s.key === "temp" ? <div className="text-[0.76rem] leading-tight text-muted" data-testid="wrist-note">{WRIST_NOTE}</div> : null}
      <div className={`text-[0.76rem] leading-tight ${w.moved ? "font-bold text-ink" : "text-muted"}`}>
        <span aria-hidden>{w.glyph} </span>
        {w.text}
      </div>
    </div>
  );
}

/** Last nights of pulse-shape drift against the screen threshold. */
function DriftSpark({ nights, threshold }: { nights: Night[]; threshold: number }) {
  const W = 150;
  const H = 46;
  const vals = nights.map((n) => n.pulse_drift ?? null);
  const all = [...vals.filter((v): v is number => v !== null), threshold, 0];
  const lo = Math.min(...all) - 0.4;
  const hi = Math.max(...all) + 0.5;
  const x = (i: number) => 6 + (i * (W - 12)) / Math.max(1, nights.length - 1);
  const y = (v: number) => H - 4 - ((v - lo) / (hi - lo)) * (H - 8);
  return (
    <svg width={W} height={H} className="mt-1 block" role="img" aria-label="Pulse-shape drift on recent nights against the threshold">
      <line x1={0} x2={W} y1={y(threshold)} y2={y(threshold)} stroke={CHART.ink} strokeDasharray="4 3" strokeWidth={1} />
      <polyline points={vals.map((v, i) => (v === null ? "" : `${x(i)},${y(v)}`)).join(" ")} fill="none" stroke={CHART.muted} strokeWidth={1.4} />
      {vals.map((v, i) => (v === null ? null : <circle key={i} cx={x(i)} cy={y(v)} r={v >= threshold ? 4.2 : 2.6} fill={v >= threshold ? CHART.ink : "#fff"} stroke={CHART.ink} strokeWidth={1.4} />))}
    </svg>
  );
}

/** "sleeping heart rate up 6 bpm over 12 days" -> label, arrow, value, rest. */
function parseEvidence(e: string): { label: string; arrow: string; value: string; rest: string } | null {
  const m = e.match(/^(.*?)\s+(up|down)\s+([\d.]+)\s*(%|[a-zA-Z/]+(?:\/min)?)?\s*(.*)$/);
  if (!m) return null;
  return { label: capitalize(m[1]), arrow: m[2] === "up" ? "↑" : "↓", value: `${m[2] === "up" ? "+" : "−"}${m[3]}${m[4] === "%" ? "%" : ""}`, rest: `${m[4] && m[4] !== "%" ? m[4] : ""} ${m[5] ?? ""}`.trim() };
}

export function WhyPanel({
  patient,
  state,
  care,
  night,
  entry,
  t,
  pulseThreshold,
}: {
  patient: Patient;
  state: PatientState;
  care: CareInfo;
  night: Night | null;
  entry: TimelineEntry | null;
  t: number;
  pulseThreshold?: number;
}) {
  const thr = pulseThreshold ?? 2;
  const simulated = patient.source === "simulated";
  const intraday = entry && entry.kind === "intraday" && (!night || entry.t >= night.t) ? entry : null;
  const r = night?.result ?? null;
  const inCare = care.inCare;
  // she has answered, or the care team has her: describe, do not instruct
  const settled = inCare || state.status === "routed" || state.status === "reassured";
  const flagged = Boolean((r && r.level >= 1) || intraday);
  const title = inCare ? "In care: what the band shows" : flagged ? "Why this flagged" : "Why this is quiet";

  const signals = r?.signals ?? [];
  // when a daytime pattern is the driver, last night is context: every nightly signal is a small tile
  const moved = intraday ? [] : signals.filter((s) => s.direction === "worse").sort((a, b) => Math.abs(b.z) - Math.abs(a.z));
  const rest = intraday ? signals : signals.filter((s) => s.direction !== "worse");
  const patternNight = Boolean(r && r.level >= 1 && r.grade === "none");
  const hasDrift = night !== null && night.pulse_drift !== null && night.pulse_drift !== undefined;
  const pulseDriver = hasDrift && (r?.pattern === "hypertensive" || r?.pattern === "pulse_watch" || Boolean(night?.pulse_screen_positive));
  const trendDriver = r?.pattern === "heart_failure" && r.pattern_evidence.length > 0;
  const recentDrift = night ? patient.nights.filter((n) => n.t <= night.t).slice(-7) : [];
  const evidence = trendDriver ? r!.pattern_evidence.map((e) => ({ e, p: parseEvidence(e) })) : [];
  const limits = hardLimits(r);
  const persistent = intraday ? null : persistentSingle(r);
  const pro = prospective(night);
  const untrusted = pulseUntrusted(night);
  const trust = rawTrust(night);
  const limitsLine = bandLimitsLine();
  const driverCount = (pulseDriver ? 1 : 0) + evidence.filter((x) => x.p).length + limits.length;
  if (persistent?.signal) {
    // the signal that has been off for nights running leads the tiles
    const i = moved.findIndex((m) => m.key === persistent.signal!.key);
    if (i > 0) moved.unshift(...moved.splice(i, 1));
  }
  // What actually raised the level when it was not the nightly multi-signal score.
  const raisedBy: { what: string; text: string } | null = intraday
    ? { what: "Fast daytime pattern", text: `${intraday.headline} (flagged ${fmtDateTime(intraday.t)})` }
    : limits.length
      ? { what: "Absolute limit, one night is enough", text: limits.map((h) => capitalize(h.text)).join("; ") }
      : persistent
        ? { what: "Persistent single signal", text: `${persistentTitle(persistent)}${persistent.signal ? `: ${persistent.signal.label}` : ""}` }
        : r && r.level >= 1 && (r.grade === "none" || r.grade === "single") && !r.downgraded_from
          ? { what: pulseDriver ? "Pulse-shape pattern" : "Pattern", text: r.headline }
          : null;

  // the pulse-shape tile carries a sparkline, so it takes two columns next to other tiles
  const soloPulse = pulseDriver && driverCount === 1 && moved.length === 0;
  const tileUnits = driverCount + moved.length + (pulseDriver ? 1 : 0) + limits.length;
  const tileCols = soloPulse ? "md:grid-cols-[minmax(0,25rem)_minmax(0,1fr)] md:gap-x-6" : tileUnits === 4 ? "md:grid-cols-4" : tileUnits === 5 ? "md:grid-cols-5" : "md:grid-cols-3";
  const nightHeadline0 = r ? (patternNight ? (settled ? descriptive(r.level_reason) || r.headline : r.level_reason) : settled ? r.headline.replace(/\s*No action\.?$/, "") : r.headline) : "";
  const nightHeadline = persistent && !patternNight ? persistentTitle(persistent) : nightHeadline0;
  const nightSub = r && !patternNight ? (settled ? descriptive(r.level_reason) : r.level_reason) : "";
  const baselineN = r ? Math.max(0, ...Object.values(r.baseline ?? {}).map((b) => b.n)) : 0;
  const confReasons = r ? r.confidence.reasons : [];
  const workoutSaid = confReasons.some((x) => /workout/i.test(x));
  const pooled = night as (Night & { pooled_sessions?: number | null; pooled_asleep_hours?: number | null }) | null;
  const sleepLine = pooled?.pooled_sessions && pooled.pooled_asleep_hours
    ? `${plural(pooled.pooled_sessions, "sleep session")} pooled, ${fmtDuration(pooled.pooled_asleep_hours, 1)} asleep`
    : night
    ? `${fmtDuration(night.hours)} in bed, ${fmtDuration(night.asleep_hours)} asleep${
        night.sleep_stretches && night.longest_stretch_hours ? `, in ${plural(night.sleep_stretches, "stretch", "stretches")} (longest ${fmtDuration(night.longest_stretch_hours)})` : ""
      }`
    : "";

  return (
    <section className="card p-4 sm:p-5" data-testid="why-panel">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          {!inCare && !intraday && r ? <SignalsChip level={r.level} current={state.level} /> : null}
          <h2 className="eyebrow">
            {title} · {night ? `night of ${fmtDateKey(night.date)}, scored ${fmtRelative(night.t, t)}` : "no night scored yet"}
          </h2>
        </div>
        <DataTag tag={patient.tag} size="sm" />
      </div>

      {inCare ? (
        <div className="mt-3 rounded-xl border-[1.5px] border-ink bg-surface-2 p-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <InCareBadge />
            <span className="tnum text-[0.84rem] text-muted">
              {care.ackT !== null ? `acknowledged ${fmtRelative(care.ackT, t)}` : care.latest ? `since ${fmtDateTime(care.latest.t)}` : ""}
            </span>
          </div>
          <div className="font-title mt-1.5 text-[1.45rem] font-medium leading-snug" data-testid="why-headline">
            In care: {care.latest?.text ?? "the care team has acknowledged this."}
          </div>
          <p className="mt-1 text-[0.92rem] text-muted">The signals below are context for the care team. Nothing here asks for a new action.</p>
        </div>
      ) : null}

      {intraday ? (
        <div className={`mt-3 ${inCare ? "" : "rounded-xl border border-hairline-strong bg-surface-2 p-3.5"}`} data-testid="intraday">
          <div className="flex flex-wrap items-center gap-3">
            {inCare ? <div className="eyebrow">Daytime pattern that flagged</div> : <SignalsChip level={intraday.level} />}
            <span className="tnum text-[0.84rem] text-muted">
              {inCare ? "" : "Daytime pattern, flagged at "}
              {fmtDateTime(intraday.t)}
            </span>
          </div>
          <div className={`font-title mt-1.5 font-medium leading-snug ${inCare ? "text-[1.2rem]" : "text-[1.5rem]"}`} data-testid={inCare ? undefined : "why-headline"}>
            {intraday.headline}
          </div>
          {!settled ? <p className="mt-0.5 text-ink-2">{intraday.reason}</p> : null}
          {intraday.intraday ? (
            <div className="mt-2.5 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
              {intraday.intraday.hr_now !== undefined ? (
                <BigTile label="Resting heart rate, now" value={`${intraday.intraday.hr_now}`} unit="bpm" arrow="↑" line1={intraday.intraday.hr_usual !== undefined ? `usually about ${intraday.intraday.hr_usual} at this hour` : undefined} line2="higher" />
              ) : null}
              {intraday.intraday.amp_drop_pct !== undefined ? (
                <BigTile label="Pulse amplitude" value={`−${Math.round(intraday.intraday.amp_drop_pct)}%`} arrow="↓" line1="against earlier today" line2="weaker" />
              ) : null}
              {intraday.intraday.hr_rise_bpm !== undefined ? (
                <BigTile label="Heart rate rise" value={fmtSigned(intraday.intraday.hr_rise_bpm, 0)} unit="bpm" arrow="↑" line1={intraday.intraday.hours !== undefined ? `over ${fmtDuration(intraday.intraday.hours)}` : undefined} line2="rising" />
              ) : null}
              {intraday.intraday.temp_rise !== undefined ? (
                <div className="rounded-xl border border-hairline bg-surface p-3" data-moved="0">
                  <div className="text-[0.86rem] font-bold leading-tight text-muted">Skin temperature</div>
                  <div className="tnum mt-1.5 flex items-baseline gap-1.5 text-ink-2">
                    <span className="text-[1.6rem] font-bold leading-none">{fmtSigned(intraday.intraday.temp_rise, 1)}</span>
                    <span className="text-[0.82rem] text-muted">°C</span>
                    <span className="ml-auto text-[1.3rem] leading-none text-hairline-strong" aria-hidden>
                      →
                    </span>
                  </div>
                  <div className="mt-1.5 text-[0.84rem] leading-tight text-muted">not raised, so less like an infection pattern</div>
                  <div className="text-[0.8rem] leading-tight text-muted">{WRIST_NOTE}</div>
                </div>
              ) : null}
            </div>
          ) : (
            <p className="tnum mt-1 text-[1.02rem]">{intraday.detail}</p>
          )}
          <p className="mt-2.5 text-[0.88rem] text-muted">
            This pattern can be associated with blood loss. The engine flags the pattern; it does not predict or diagnose. Her care team should check.
          </p>
        </div>
      ) : null}

      {night && r ? (
        <div className={inCare || intraday ? "mt-3" : "mt-2"}>
          {inCare ? (
            <div className="eyebrow mb-1">Signals last night</div>
          ) : intraday ? (
            <div className="eyebrow mb-1">Last night, for context</div>
          ) : null}
          <div className={`font-title font-medium leading-snug ${inCare || intraday ? "text-[1.15rem]" : "text-[1.6rem]"}`} data-testid={inCare || intraday ? undefined : "why-headline"}>
            {nightHeadline}
          </div>
          {nightSub && nightSub.replace(/\.$/, "") !== nightHeadline.replace(/\.$/, "") ? <p className={`mt-0.5 text-ink-2 ${inCare || intraday ? "text-[0.92rem]" : "text-[1rem]"}`}>{nightSub}</p> : null}

          {driverCount > 0 || moved.length > 0 ? (
            <div className={`mt-2.5 grid grid-cols-2 gap-2.5 ${tileCols}`}>
              {limits.map((h) => (
                <BigTile
                  key={h.text}
                  className="col-span-2"
                  label={`Above an absolute limit: ${h.label}${h.value !== null ? ` ${h.value}` : ""}${h.limit !== null ? `, limit ${h.limit}` : ""}`}
                  value={h.value ?? "Over"}
                  unit={h.unit || undefined}
                  arrow="↑"
                  line1={h.limit !== null ? `limit ${h.limit}${h.unit ? ` ${h.unit}` : ""}, whatever her baseline` : undefined}
                  line2="above the limit on one night"
                  badge={<span className={BADGE}>Limit</span>}
                >
                  <div className="mt-1 text-[0.8rem] leading-snug text-muted" data-testid="hard-limit-note">
                    {bandLimitsShortNote()}
                  </div>
                </BigTile>
              ))}
              {pulseDriver && night ? (
                <BigTile
                  testid="drift-tile"
                  className={soloPulse ? "col-span-2 md:col-span-1" : "col-span-2"}
                  label="Pulse-shape drift"
                  value={fmtSigned(night.pulse_drift as number, 1)}
                  arrow={(night.pulse_drift as number) >= thr ? "↑" : undefined}
                  line1={
                    simulated
                      ? `against her own pulse shape; positive at +${thr.toFixed(1)} or more`
                      : pro
                        ? `Against all her other nights ${fmtSigned(night.pulse_drift as number, 1)} · against earlier nights only ${fmtSigned(pro.drift, 1)}${pro.n !== null ? ` (${plural(pro.n, "night")})` : ""}`
                        : `Against all her other nights ${fmtSigned(night.pulse_drift as number, 1)} · the earlier-nights-only score needs 5 earlier nights`
                  }
                  line2={simulated ? "cuff asked after 2 positive nights" : `positive at +${thr.toFixed(1)} or more${pro ? `; earlier-nights-only ${pro.positive ? "positive" : "not positive"}` : ""}`}
                  badge={
                    <span className={`shrink-0 rounded px-1.5 py-[1px] text-[0.69rem] font-bold uppercase tracking-wider ${night.pulse_screen_positive ? "bg-ink text-white" : "border border-hairline-strong text-muted"}`}>
                      {night.pulse_screen_positive ? "Positive" : "Not positive"}
                    </span>
                  }
                >
                  <div className="flex flex-wrap items-end gap-x-3">
                    <DriftSpark nights={recentDrift} threshold={thr} />
                    <div className="tnum pb-1 text-[0.78rem] leading-tight text-muted">
                      last {recentDrift.length} nights{simulated ? "" : ", against all her other nights"}
                      <br />
                      dashed line: threshold
                    </div>
                  </div>
                  <div className="mt-1 text-[0.8rem] leading-tight text-muted">
                    {simulated
                      ? "Simulated drift. On a real band this comes from raw PPG beat shape."
                      : `From ${night.raw_ppg?.n_clean_beats ?? "the"} clean beats of raw ${(night.raw_ppg?.channel ?? "").toUpperCase()} PPG.${
                          night.pulse_drift_detail?.features?.[0] ? ` Largest change: ${PULSE_FEATURE_NAMES[night.pulse_drift_detail.features[0].feature] ?? night.pulse_drift_detail.features[0].feature}.` : ""
                        }`}
                  </div>
                </BigTile>
              ) : null}
              {pulseDriver && driverCount === 1 && moved.length === 0 && r.pattern_text ? (
                <p className="col-span-2 self-center text-[1rem] leading-relaxed md:col-span-1">
                  <span className="eyebrow mb-1 block">Pattern</span>
                  {r.pattern_text}
                </p>
              ) : null}
              {evidence.map(({ e, p }) =>
                p ? <BigTile key={e} label={p.label} value={p.value} unit={p.rest} arrow={p.arrow} line1="slow trend" badge={<span className={BADGE}>Trend</span>} /> : null,
              )}
              {moved.map((s) => {
                const f = fmtSignal(s);
                const w = words(s);
                const lead = persistent?.signal?.key === s.key;
                return (
                  <BigTile
                    key={s.key}
                    label={capitalize(s.label)}
                    value={f.value}
                    unit={s.unit}
                    arrow={w.glyph}
                    line1={`usually ${f.range}`}
                    line2={lead && persistent?.nights ? `${w.text}, ${persistent.nights} nights running` : w.text}
                    badge={lead ? <span className={BADGE}>{persistent?.nights ? `${persistent.nights} nights` : "Persistent"}</span> : undefined}
                  >
                    {s.key === "temp" ? (
                      <div className="mt-0.5 text-[0.8rem] leading-tight text-muted" data-testid="wrist-note">
                        {WRIST_NOTE}
                      </div>
                    ) : null}
                  </BigTile>
                );
              })}
            </div>
          ) : null}

          {untrusted ? (
            <div className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-1.5 rounded-xl border-[1.5px] border-dashed border-ink bg-surface-2 px-3 py-2.5" data-testid="drift-tile" data-untrusted="1">
              <div className="min-w-0">
                <div className="text-[0.86rem] font-bold leading-tight text-ink-2">Pulse-shape drift</div>
                <div className="mt-0.5 text-[1.15rem] font-bold leading-tight">{UNTRUSTED_DRIFT}</div>
              </div>
              <p className="tnum min-w-0 flex-1 basis-[22rem] text-[0.86rem] leading-snug text-ink-2">
                {trust ? `${capitalize(untrustedReason(trust))}. ` : ""}
                The engine drops the drift for this night and keeps the night out of her pulse-shape baseline. The nightly signals below come from Sensor Bio&apos;s own processing and are scored as usual.{" "}
                <a className="link" href="#raw-ppg">
                  See the raw signal ↓
                </a>
              </p>
            </div>
          ) : null}

          {rest.length ? (
            <>
              {driverCount > 0 || moved.length > 0 ? <div className="eyebrow mb-1 mt-3">{moved.length ? "Did not move" : "Nightly signals, none moved in a direction of concern"}</div> : null}
              <div className={`grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5 ${driverCount > 0 || moved.length > 0 ? "" : "mt-3"}`}>
                {rest.map((s) => (
                  <SmallTile key={s.key} s={s} />
                ))}
              </div>
            </>
          ) : null}
          {signals.length === 0 ? <p className="mt-3 text-muted">{r.detail}</p> : null}

          {r.pattern_text && !(pulseDriver && driverCount === 1 && moved.length === 0) ? (
            <p className="mt-3 max-w-[90ch] text-[0.98rem]">
              <span className="eyebrow mr-2">Pattern</span>
              {r.pattern_text}
            </p>
          ) : null}

          <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-2 border-t border-hairline pt-3 text-[0.88rem] md:grid-cols-3">
            <div>
              {raisedBy ? (
                <>
                  <dt className="eyebrow">What raised the level (our rule)</dt>
                  <dd className="mt-0.5 font-bold" data-testid="raised-by">
                    {raisedBy.what}: {raisedBy.text.charAt(0).toLowerCase() + raisedBy.text.slice(1)}
                  </dd>
                  <dd className="tnum mt-1 text-muted" data-testid="baseline-score">
                    <span className="font-bold text-ink-2">Nightly baseline score (not what flagged her):</span> {r.rule || "no rule fired"} · score {r.score} of 100 · baseline from {plural(baselineN, "night")}
                  </dd>
                </>
              ) : (
                <>
                  <dt className="eyebrow">Rule that fired (ours)</dt>
                  <dd className="mt-0.5 font-bold">{capitalize(r.rule) || "No rule fired"}</dd>
                  <dd className="tnum text-muted">
                    Score {r.score} of 100 · {r.streak > 0 ? `${plural(r.streak, "night")} away from baseline${r.streak > 1 ? " in a row" : ""}` : "no streak"} · baseline from {plural(baselineN, "night")}
                  </dd>
                </>
              )}
              {r.downgraded_from ? <dd className="text-muted">Would have scored “{r.downgraded_from}”; stepped down because confidence was low.</dd> : null}
              {limitsLine ? (
                <dd className="tnum mt-1 text-[0.8rem] leading-snug text-muted" data-testid="band-limits-line">
                  {limitsLine}
                </dd>
              ) : null}
            </div>
            <div>
              <dt className="eyebrow">Confidence</dt>
              <dd className="mt-0.5 font-bold">
                {capitalize(r.confidence.label)}
                <span className="tnum font-normal text-muted"> ({r.confidence.value.toFixed(2)})</span>
              </dd>
              <dd className="tnum text-muted">
                {confReasons.length ? `${capitalize(confReasons.join("; "))}.` : pooled?.pooled_sessions ? "" : "Full night."} {capitalize(sleepLine)}.{night.late_workout && !workoutSaid ? " Hard workout late the evening before." : ""}
              </dd>
            </div>
            <div>
              {night.sensorbio_scores?.recovery !== undefined && night.sensorbio_scores?.recovery !== null ? (
                <>
                  <dt className="eyebrow">Sensor Bio recovery score</dt>
                  <dd className="tnum mt-0.5">
                    <strong>{night.sensorbio_scores.recovery}</strong> of 100 that morning, from /v1/scores.
                  </dd>
                  <dd className="text-muted">Recovery says how ready; this panel says which signals moved, and why.</dd>
                </>
              ) : pulseDriver ? null : (
                <>
                  <dt className="eyebrow">Pulse-shape screen</dt>
                  <dd className="tnum mt-0.5 text-muted">
                    {hasDrift ? (
                      <>
                        <strong className="text-ink">{night.pulse_screen_positive ? "Positive" : "Not positive"}</strong>: drift {fmtSigned(night.pulse_drift as number, 1)} (positive at +{thr.toFixed(1)} or more).{" "}
                        {simulated ? "Simulated drift." : ""}
                      </>
                    ) : untrusted ? (
                      `${UNTRUSTED_DRIFT}.`
                    ) : night.pulse_ood || night.raw_ppg?.abstained ? (
                      "Abstained: too few nights of raw PPG for a personal pulse-shape baseline."
                    ) : (
                      "Not run: no raw PPG export for this band and night."
                    )}
                  </dd>
                </>
              )}
            </div>
            {!pulseDriver && hasDrift && night.sensorbio_scores?.recovery !== undefined && night.sensorbio_scores?.recovery !== null ? (
              <div className="md:col-span-3">
                <dt className="eyebrow">Pulse-shape screen</dt>
                <dd className="tnum mt-0.5 text-muted">
                  <strong className="text-ink">{night.pulse_screen_positive ? "Positive" : "Not positive"}</strong>: drift {fmtSigned(night.pulse_drift as number, 1)} hindsight (leave-one-out){pro ? `, ${fmtSigned(pro.drift, 1)} prospective (earlier nights only${pro.n !== null ? `, ${plural(pro.n, "night")}` : ""})` : "; prospective needs 5 earlier nights"}, against her own pulse-shape baseline (positive at +{thr.toFixed(1)} or more), from{" "}
                  {night.raw_ppg?.n_clean_beats ?? "the"} clean beats of raw {(night.raw_ppg?.channel ?? "").toUpperCase()} PPG. A positive night suggests a blood pressure check; it is not a measurement.
                </dd>
              </div>
            ) : null}
          </dl>
        </div>
      ) : (
        <p className="mt-4 text-muted">The band has not completed a night before this point on the demo clock.</p>
      )}
    </section>
  );
}
