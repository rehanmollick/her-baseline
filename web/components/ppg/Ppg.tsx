"use client";

// Raw PPG from the Sensor Bio band: three wavelengths overlaid with the detected beats, and a
// "beat microscope" that draws one night's average beat over her baseline beat.

import Link from "next/link";
import { useMemo, useState } from "react";
import { CHART, linePath, scale, useWidth } from "@/components/charts/util";
import { prospective, pulseUntrusted, rawTrust, rRatio, trustSentence, UNTRUSTED_DRIFT, wavelengthAgreement } from "@/components/clinician/patient/extra";
import { fmtSigned } from "@/components/clinician/patient/fmt";
import { fmtDateKey } from "@/lib/format";
import { useSnippets } from "@/lib/hooks";
import type { BeatTemplate, Night, PpgSnippet } from "@/lib/types";

export type Channel = "green" | "red" | "ir";
const CHANNELS: Channel[] = ["ir", "red", "green"];
export const CHANNEL_LABEL: Record<Channel, string> = { green: "Green", red: "Red", ir: "Infrared" };
/** Wavelength colors. Deliberately not the level colors, and each has its own dash pattern. */
const CHANNEL_STYLE: Record<Channel, { stroke: string; dash?: string; width: number }> = {
  ir: { stroke: "#14211e", width: 2 },
  red: { stroke: "#b8388f", dash: "6 3", width: 1.6 },
  green: { stroke: "#2f855a", dash: "2 3", width: 1.6 },
};

export const PPG_CAPTION = "Real band data. Raw infrared PPG from the Sensor Bio band; beats found by our own pipeline.";

function isSnippetList(v: unknown): v is PpgSnippet[] {
  return Array.isArray(v) && v.every((s) => s && typeof s === "object");
}

export interface PpgData {
  loading: boolean;
  error: string | null;
  snippets: PpgSnippet[];
  templates: Record<string, BeatTemplate>;
}

export function usePpg(patientId: string): PpgData {
  const { data, error, loading } = useSnippets();
  return useMemo(() => {
    const list = data && isSnippetList(data[patientId]) ? (data[patientId] as PpgSnippet[]) : [];
    const templates = (patientId === "R-01" ? data?.templates?.band_nights : null) ?? {};
    return { loading, error, snippets: [...list].sort((a, b) => a.date.localeCompare(b.date)), templates };
  }, [data, error, loading, patientId]);
}

/** Index of the snippet nearest to a night date (ties go to the earlier one). */
export function nearestSnippet(snippets: PpgSnippet[], date: string | null): number {
  if (!snippets.length) return -1;
  if (!date) return 0;
  const d0 = Date.parse(date + "T00:00:00Z");
  let best = 0;
  let bd = Infinity;
  snippets.forEach((s, i) => {
    const d = Math.abs(Date.parse(s.date + "T00:00:00Z") - d0);
    if (d < bd) {
      bd = d;
      best = i;
    }
  });
  return best;
}

interface Norm {
  /** drift removed, flipped so the pulse points up, scaled to its own standard deviation */
  y: number[];
  mean: number;
  /** pulsatile part as a share of the raw counts, in percent (SD of the detrended signal / mean) */
  acPct: number;
}

function normalize(raw: number[], fs: number): Norm {
  const n = raw.length;
  const half = Math.max(1, Math.round(fs * 0.75));
  const pre = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) pre[i + 1] = pre[i] + raw[i];
  const det = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - half);
    const b = Math.min(n, i + half + 1);
    det[i] = -(raw[i] - (pre[b] - pre[a]) / (b - a));
  }
  const m = det.reduce((s, v) => s + v, 0) / Math.max(1, n);
  const sd = Math.sqrt(det.reduce((s, v) => s + (v - m) * (v - m), 0) / Math.max(1, n)) || 1;
  const mean = pre[n] / Math.max(1, n);
  return { y: det.map((v) => (v - m) / sd), mean, acPct: mean ? (sd / mean) * 100 : 0 };
}

function useNormalized(s: PpgSnippet | null) {
  return useMemo(() => {
    const out: Partial<Record<Channel, Norm>> = {};
    if (!s) return out;
    for (const c of CHANNELS) {
      const raw = s[c];
      if (Array.isArray(raw) && raw.length > 10) out[c] = normalize(raw, s.fs || 50);
    }
    return out;
  }, [s]);
}

/** Overlay of the raw wavelengths (normalized) with the beats the pipeline found. */
export function PpgStrip({
  snippet,
  show,
  height = 150,
  compact = false,
}: {
  snippet: PpgSnippet;
  show: Channel[];
  height?: number;
  compact?: boolean;
}) {
  const [ref, width] = useWidth<HTMLDivElement>(compact ? 380 : 900);
  const norm = useNormalized(snippet);
  const fs = snippet.fs || 50;
  const n = Math.max(...CHANNELS.map((c) => norm[c]?.y.length ?? 0), 1);
  const padL = compact ? 8 : 52;
  const padR = 8;
  const AX = 22;
  const top = 8;
  const x = scale(0, Math.max(1, n - 1), padL, width - padR);
  const y = scale(-3.2, 3.2, height - AX - 4, top);
  const yc = (v: number) => y(Math.max(-3.2, Math.min(3.2, v)));
  const secs = Math.floor((n - 1) / fs);
  const ir = norm.ir?.y;
  const peaks = (snippet.beat_peaks ?? []).filter((i) => i >= 0 && i < n);
  const feet = (snippet.beat_feet ?? []).filter((i) => i >= 0 && i < n);
  const beatRef: Channel | null = show.includes("ir") ? "ir" : (show[0] ?? null);
  const refY = beatRef ? norm[beatRef]?.y : ir;

  return (
    <div ref={ref} className="w-full overflow-hidden rounded-lg border border-hairline bg-surface-2">
      <svg width={width} height={height} role="img" aria-label="Raw PPG, three wavelengths overlaid, with detected beats" className="block">
        {!compact ? (
          <>
            {[-2, 0, 2].map((v) => (
              <g key={v}>
                <line x1={padL} x2={width - padR} y1={y(v)} y2={y(v)} stroke={CHART.grid} />
                <text x={padL - 6} y={y(v) + 3.8} fontSize="13" textAnchor="end" fill={CHART.muted}>
                  {v > 0 ? `+${v}` : v}
                </text>
              </g>
            ))}
            <text transform={`translate(13 ${(height - AX) / 2 + 4}) rotate(-90)`} fontSize="13" textAnchor="middle" fill={CHART.muted}>
              pulse, in SD
            </text>
          </>
        ) : null}
        {feet.map((i) => (
          <line key={`f${i}`} x1={x(i)} x2={x(i)} y1={top} y2={height - AX} stroke={CHART.hairline} strokeDasharray="2 4" />
        ))}
        {[...show].reverse().map((c) => {
          const d = norm[c]?.y;
          if (!d) return null;
          const st = CHANNEL_STYLE[c];
          return <path key={c} d={linePath(d.map((v, i) => [x(i), yc(v)]))} fill="none" stroke={st.stroke} strokeWidth={compact ? st.width - 0.3 : st.width} strokeDasharray={st.dash} strokeLinejoin="round" />;
        })}
        {refY ? peaks.map((i) => <circle key={`p${i}`} cx={x(i)} cy={yc(refY[i])} r={compact ? 3.2 : 4.2} fill="#fff" stroke={CHART.accent} strokeWidth={2} />) : null}
        {Array.from({ length: secs + 1 }, (_, k) => k).map((k) =>
          k % (width < 620 ? 2 : 1) === 0 ? (
            <text key={k} x={x(k * fs)} y={height - 6} fontSize="13" textAnchor={k === 0 ? "start" : "middle"} fill={CHART.muted}>
              {k} s
            </text>
          ) : null,
        )}
      </svg>
    </div>
  );
}

function ChannelLegend({ snippet, show }: { snippet: PpgSnippet; show: Channel[] }) {
  const norm = useNormalized(snippet);
  return (
    <>
      {CHANNELS.filter((c) => show.includes(c) && norm[c]).map((c) => {
        const st = CHANNEL_STYLE[c];
        return (
          <span key={c} className="tnum inline-flex items-center gap-1.5">
            <svg width="22" height="8" aria-hidden>
              <line x1="0" x2="22" y1="4" y2="4" stroke={st.stroke} strokeWidth={st.width + 0.6} strokeDasharray={st.dash} />
            </svg>
            <span className="text-ink-2">{CHANNEL_LABEL[c]}</span>
            <span>ripple {norm[c]!.acPct.toFixed(norm[c]!.acPct < 0.1 ? 3 : 2)}% of raw counts in these 12 s</span>
          </span>
        );
      })}
    </>
  );
}

const FEATURE_INFO: Record<string, { name: string; unit: string; digits: number; scale?: number }> = {
  rise_time_s: { name: "Rise time (foot to peak)", unit: "ms", digits: 0, scale: 1000 },
  rise_frac: { name: "Rise time as a share of the beat", unit: "%", digits: 1, scale: 100 },
  area_ratio: { name: "Area before the peak", unit: "% of beat area", digits: 1, scale: 100 },
  refl_index: { name: "Reflected wave height", unit: "of peak", digits: 2 },
  dia_delay_s: { name: "Delay to the reflected wave", unit: "ms", digits: 0, scale: 1000 },
  apg_b_a: { name: "Second-derivative b/a", unit: "", digits: 2 },
  apg_d_a: { name: "Second-derivative d/a", unit: "", digits: 2 },
};

const NO_DATES: string[] = [];

/** One night's average beat over her baseline beat (median of her other nights). */
export function BeatMicroscope({
  templates,
  date,
  night,
  height = 210,
  exclude = NO_DATES,
}: {
  templates: Record<string, BeatTemplate>;
  date: string;
  night: Night | null;
  height?: number;
  /** nights whose raw signal was not trusted: kept out of the baseline beat, as the engine does */
  exclude?: string[];
}) {
  const [ref, width] = useWidth<HTMLDivElement>(420);
  const tpl = templates[date];
  const others = useMemo(() => Object.entries(templates).filter(([d, v]) => d !== date && !exclude.includes(d) && v.points?.length === tpl?.points?.length).map(([, v]) => v.points), [templates, date, tpl, exclude]);
  if (!tpl || others.length < 2) return <div className="rounded-lg border border-dashed border-hairline-strong p-4 text-muted">No average beat for this night.</div>;
  const n = tpl.points.length;
  const median = Array.from({ length: n }, (_, i) => {
    const col = others.map((o) => o[i]).sort((a, b) => a - b);
    const m = col.length >> 1;
    return col.length % 2 ? col[m] : (col[m - 1] + col[m]) / 2;
  });
  const lo = Array.from({ length: n }, (_, i) => Math.min(...others.map((o) => o[i])));
  const hi = Array.from({ length: n }, (_, i) => Math.max(...others.map((o) => o[i])));
  const padL = 34;
  const padR = 8;
  const AX = 24;
  const x = scale(0, n - 1, padL, width - padR);
  const y = scale(0, 1.05, height - AX, 10);
  const env = `M${hi.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("L")}L${lo.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).reverse().join("L")}Z`;
  // label the shaded envelope on the plot, at its widest point on the falling side of the beat
  let wide = Math.round(n * 0.45);
  for (let i = Math.round(n * 0.3); i < Math.round(n * 0.8); i++) if (hi[i] - lo[i] > hi[wide] - lo[wide]) wide = i;
  const envLabelX = Math.min(x(wide) + 26, width - padR - 172);
  const envLabelY = Math.max(24, y(hi[wide]) - 26);
  const detail = night?.pulse_drift_detail ?? null;
  const baseN = detail?.n_baseline_nights ?? others.length;
  const pro = prospective(night);
  const positive = Boolean(night?.pulse_screen_positive);
  const d = night?.pulse_drift ?? null;
  const outside = tpl.points.filter((v, i) => v < lo[i] - 1e-9 || v > hi[i] + 1e-9).length;
  const feats = night?.pulse_drift_detail?.features ?? [];
  const rise = feats.find((f) => f.feature === "rise_frac");
  const untrusted = pulseUntrusted(night);
  return (
    <div>
      <div ref={ref} className="w-full overflow-hidden rounded-lg border border-hairline bg-surface-2">
        <svg width={width} height={height} role="img" aria-label={`Average beat on ${fmtDateKey(date)} over the baseline beat`} className="block">
          {[0, 0.5, 1].map((v) => (
            <g key={v}>
              <line x1={padL} x2={width - padR} y1={y(v)} y2={y(v)} stroke={CHART.grid} />
              <text x={padL - 5} y={y(v) + 3.8} fontSize="13" textAnchor="end" fill={CHART.muted}>
                {v}
              </text>
            </g>
          ))}
          <path d={env} fill={CHART.band} opacity={0.75} />
          <path d={linePath(median.map((v, i) => [x(i), y(v)]))} fill="none" stroke={CHART.bandEdge} strokeWidth={2} strokeDasharray="5 3" />
          {rise ? (
            <>
              <line x1={x(rise.usual * (n - 1))} x2={x(rise.usual * (n - 1))} y1={y(1.03)} y2={height - AX} stroke={CHART.bandEdge} strokeWidth={1.2} strokeDasharray="3 3" />
              <line x1={x(rise.value * (n - 1))} x2={x(rise.value * (n - 1))} y1={y(1.03)} y2={height - AX} stroke={CHART.ink} strokeWidth={1.2} />
              <text x={x(Math.max(rise.value, rise.usual) * (n - 1)) + 5} y={height - AX - 7} fontSize="13" fill={CHART.ink} stroke="#fff" strokeWidth={3} paintOrder="stroke">
                peak at {(rise.value * 100).toFixed(1)}% of the beat (usually {(rise.usual * 100).toFixed(1)}%)
              </text>
            </>
          ) : null}
          <path d={linePath(tpl.points.map((v, i) => [x(i), y(v)]))} fill="none" stroke={CHART.ink} strokeWidth={2.4} strokeLinejoin="round" />
          <line x1={x(wide)} x2={envLabelX - 3} y1={y((hi[wide] + lo[wide]) / 2)} y2={envLabelY + 3} stroke={CHART.bandEdge} strokeWidth={1.2} />
          <text x={envLabelX} y={envLabelY} fontSize="13" fill={CHART.accent} stroke="#fff" strokeWidth={3} paintOrder="stroke">
            shaded: range of the other {others.length} nights
          </text>
          <text x={padL} y={height - 6} fontSize="13" fill={CHART.muted}>
            foot
          </text>
          <text x={width - padR} y={height - 6} fontSize="13" textAnchor="end" fill={CHART.muted}>
            next foot (time scaled to one beat)
          </text>
        </svg>
      </div>
      <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[0.8rem] text-muted">
        <span className="inline-flex items-center gap-1.5">
          <svg width="22" height="8" aria-hidden>
            <line x1="0" x2="22" y1="4" y2="4" stroke={CHART.ink} strokeWidth="2.6" />
          </svg>
          <span className="tnum text-ink-2">
            {fmtDateKey(date)}, average of {tpl.n_beats ?? "all"} clean beats
          </span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <svg width="22" height="8" aria-hidden>
            <line x1="0" x2="22" y1="4" y2="4" stroke={CHART.bandEdge} strokeWidth="2.2" strokeDasharray="5 3" />
          </svg>
          baseline beat (median of the other {others.length} nights)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-3 w-5 rounded-sm" style={{ background: CHART.band }} /> range of the other nights
        </span>
      </div>
      <p className="tnum mt-1.5 text-[0.86rem] text-ink-2">
        {outside > 0 ? (
          <>
            <strong>
              {outside} of {n} points
            </strong>{" "}
            of this night&apos;s beat fall outside the range of every other night.
          </>
        ) : (
          <>This night&apos;s beat stays inside the range of the other nights.</>
        )}
        {untrusted ? " The raw signal was not trusted on this night, so the beat is drawn for inspection only: no drift is computed from it and it is kept out of the baseline for other nights." : exclude.length ? ` The baseline leaves out ${exclude.map((d) => fmtDateKey(d)).join(", ")} (raw signal untrusted).` : ""}
      </p>
      {feats.length ? (
        <table className="tnum mt-2 w-full text-[0.84rem]">
          <thead>
            <tr className="text-left text-[0.72rem] uppercase tracking-wider text-muted">
              <th className="py-1 pr-2 font-bold">Beat feature (largest changes)</th>
              <th className="py-1 pr-2 font-bold">This night</th>
              <th className="py-1 pr-2 font-bold">Usual</th>
              <th className="py-1 font-bold">Change</th>
            </tr>
          </thead>
          <tbody>
            {feats.map((f) => {
              const info = FEATURE_INFO[f.feature] ?? { name: f.feature, unit: "", digits: 3 };
              const k = info.scale ?? 1;
              return (
                <tr key={f.feature} className="border-t border-hairline">
                  <td className="py-1 pr-2">{info.name}</td>
                  <td className="py-1 pr-2 font-bold">
                    {(f.value * k).toFixed(info.digits)} <span className="font-normal text-muted">{info.unit}</span>
                  </td>
                  <td className="py-1 pr-2">{(f.usual * k).toFixed(info.digits)}</td>
                  <td className="py-1">
                    {Math.abs(f.z) > SD_CAP ? `beyond ${f.z > 0 ? "+" : "−"}${SD_CAP} SD` : `${fmtSigned(f.z, 1)} SD`}{" "}
                    <span className="text-muted">{Math.abs(f.z) < 1 ? "" : f.toward_higher_bp ? "· direction that goes with higher BP" : "· other direction"}</span>
                    {Math.abs(f.z) > SD_CAP ? <span className="block text-[0.76rem] leading-snug text-muted">(her baseline for this feature is only {baseN} nights; large values are unstable)</span> : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : null}
      {feats.length && d !== null ? (
        <p className="tnum mt-2 text-[0.84rem] leading-snug text-ink-2" data-testid="drift-explain">
          <strong>How the rows become one number:</strong> pulse-shape drift is the weighted sum over all beat features, not any single row.{" "}
          {!positive && feats.some((f) => f.toward_higher_bp && Math.abs(f.z) >= 1)
            ? `Here the other features outweigh the ${feats.filter((f) => f.toward_higher_bp && Math.abs(f.z) >= 1).length > 1 ? "rows" : "row"} pointing toward higher blood pressure, so the sum is ${fmtSigned(d, 1)} and the night is not positive.`
            : positive
              ? `Here the sum is ${fmtSigned(d, 1)}, so the night is positive.`
              : `Here the sum is ${fmtSigned(d, 1)}, so the night is not positive.`}
          {pro ? ` With earlier nights only (prospective, ${pro.n ?? "?"} nights) it is ${fmtSigned(pro.drift, 1)}.` : ""}
        </p>
      ) : null}
    </div>
  );
}

/** SD values past this are printed as "beyond ±4 SD": with about ten baseline nights the spread is too small to trust. */
const SD_CAP = 4;

function drift(night: Night | null): number | null {
  return night && night.pulse_drift !== null && night.pulse_drift !== undefined ? night.pulse_drift : null;
}

export function DriftBadge({ night, threshold, simulated = false }: { night: Night | null; threshold: number; simulated?: boolean }) {
  const d = drift(night);
  if (pulseUntrusted(night)) {
    return (
      <span className="tnum" data-testid="drift-untrusted">
        Pulse-shape drift <strong>{UNTRUSTED_DRIFT}</strong>
      </span>
    );
  }
  if (d === null) return <span className="text-muted">No pulse-shape result for this night (no raw PPG export).</span>;
  const pro = prospective(night);
  return (
    <span className="tnum">
      Pulse-shape drift{simulated ? "" : ", hindsight (leave-one-out)"} <strong className="text-[1.05em]">{fmtSigned(d, 1)}</strong>{" "}
      <span className={`rounded px-1.5 py-[1px] text-[0.72rem] font-bold uppercase tracking-wider ${night?.pulse_screen_positive ? "bg-ink text-white" : "border border-hairline-strong text-muted"}`}>
        {night?.pulse_screen_positive ? "Positive" : "Not positive"}
      </span>{" "}
      {simulated ? null : pro ? (
        <>
          · Prospective <strong className="text-[1.05em]">{fmtSigned(pro.drift, 1)}</strong>{" "}
          <span className="text-muted">
            (earlier nights only{pro.n !== null ? `, ${pro.n} nights` : ""}; {pro.positive ? "positive" : "not positive"})
          </span>{" "}
        </>
      ) : (
        <span className="text-muted">· prospective needs 5 earlier nights </span>
      )}
      <span className="text-muted">· positive at +{threshold.toFixed(1)} or more</span>
    </span>
  );
}

/** Trust badge. Trusted needs BOTH: the three wavelengths, each processed on its own, agree on the
 * heart rate (stillness, not motion) AND the pulse is not far below her own usual size (band fit). */
export function WavelengthBadge({ night, compact = false }: { night: Night | null; compact?: boolean }) {
  const w = wavelengthAgreement(night);
  const t = rawTrust(night);
  const ts = trustSentence(night);
  if (!w && !ts) return null;
  const untrusted = ts !== null && !ts.trusted;
  const label = ts ? (ts.trusted ? "Trusted" : "Untrusted") : "Agreement";
  const text = ts ? ts.text : `3 wavelengths agree on ${w!.agree} of ${w!.checked} still bursts (${w!.pct}%)`;
  return (
    <div
      className={`tnum ${compact ? "mt-1.5" : `mt-2 rounded-lg border px-3 py-2 ${untrusted ? "border-[1.5px] border-dashed border-ink bg-surface-2" : "border-hairline-strong bg-surface"}`}`}
      data-testid="wavelength-agreement"
      data-trusted={ts ? (ts.trusted ? "1" : "0") : ""}
    >
      <span className="text-[0.86rem] leading-snug text-ink">
        <span
          className={`mr-2 inline-flex items-center gap-1 rounded-full border-[1.5px] px-2 py-[1px] align-middle text-[0.72rem] font-bold uppercase tracking-wider ${untrusted ? "border-dashed border-ink bg-surface text-ink" : "border-ink"}`}
        >
          <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden>
            {untrusted ? (
              <path d="M3 3l6 6M9 3l-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            ) : (
              <path d="M2 6.4 4.8 9 10 3.4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            )}
          </svg>
          {label}
        </span>
        <strong>{text.charAt(0).toUpperCase() + text.slice(1)}</strong>
      </span>
      <span className={`block text-[0.8rem] leading-snug text-muted ${compact ? "" : "mt-0.5"}`}>
        {untrusted && w ? `The three wavelengths still agreed on ${w.agree} of ${w.checked} bursts, so agreement alone did not catch this; pulse size did. ` : ""}
        {untrusted
          ? compact
            ? ""
            : `${t?.floorPct !== null && t?.floorPct !== undefined ? `Floor for this wearer: ${t.floorPct.toFixed(2)}%. ` : ""}The night is also kept out of the baseline for other nights. `
          : compact
            ? "Agreement rules out motion; pulse size checks the fit. Trust needs both. "
            : `Each wavelength is processed on its own. Agreement (heart rate within 2 bpm${w && w.spread !== null ? `; median spread ${w.spread.toFixed(2)} bpm` : ""}) rules out motion; pulse size${
                t?.floorPct !== null && t?.floorPct !== undefined ? ` above her floor of ${t.floorPct.toFixed(2)}%` : ""
              } checks the band's fit. Trust needs both. `}
        {!compact && t?.pulsePct !== null && t?.pulsePct !== undefined
          ? `Pulse size is the night's median over ${t.checked ?? "its"} still bursts (infrared), not the 12 seconds drawn above: single bursts vary. `
          : ""}
        <Link className="link" href="/sensor-bio">
          How we use Sensor Bio
        </Link>
        {" · "}
        <Link className="link" href="/tonight">
          Replay a night burst by burst
        </Link>
      </span>
    </div>
  );
}

/** Our own red/IR ratio, shown as the ratio itself so it cannot be read as SpO2. */
export function RRatioLine({ night }: { night: Night | null }) {
  const r = rRatio(night);
  if (r === null) return null;
  return (
    <p className="tnum mt-1.5 text-[0.84rem] leading-snug text-ink-2" data-testid="r-ratio">
      <strong>Red/IR ratio R = {r.toFixed(2)}</strong> from our own raw-PPG pipeline; lower R goes with higher oxygen; uncalibrated, so it is not shown as a percentage.
      {night?.spo2 !== null && night?.spo2 !== undefined ? <span className="text-muted"> Sensor Bio&apos;s own blood oxygen estimate for this night, from their API: {night.spo2.toFixed(0)}%.</span> : null}
    </p>
  );
}

/** The full viewer: night selector, wavelength toggles, overlay strip and the beat microscope.
 * Follows the demo clock: opens on the snippet nearest to the latest night at or before the clock. */
export function PpgViewer({
  patientId,
  nights,
  latestDate,
  threshold = 2,
}: {
  patientId: string;
  nights: Night[];
  /** date of the latest night at or before the demo clock */
  latestDate: string | null;
  threshold?: number;
}) {
  const ppg = usePpg(patientId);
  const [pick, setPick] = useState<{ date: string; forClock: string | null } | null>(null);
  const [show, setShow] = useState<Channel[]>(CHANNELS);

  // nights that have an average beat, up to the clock
  const dates = useMemo(() => Object.keys(ppg.templates).filter((d) => !latestDate || d <= latestDate).sort(), [ppg.templates, latestDate]);
  if (ppg.loading) return <div className="p-6 text-muted">Loading raw PPG…</div>;
  if (ppg.error || ppg.snippets.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-hairline-strong p-6 text-muted">
        No raw PPG snippet is available for {patientId} yet. Snippets are written by the Python pipeline from the raw 50 Hz export.
      </div>
    );
  }
  const snippetsUpto = ppg.snippets.filter((s) => !latestDate || s.date <= latestDate);
  const snippetDates = snippetsUpto.map((s) => s.date);
  // open on the latest night that has a raw snippet at or before the clock (Dec 1 once the clock is past it)
  const clockDefault = snippetDates.length ? snippetDates[snippetDates.length - 1] : (dates[dates.length - 1] ?? null);
  const date = pick && pick.forClock === latestDate && (dates.includes(pick.date) || snippetDates.includes(pick.date)) ? pick.date : clockDefault;
  if (!date) {
    return <div className="rounded-lg border border-dashed border-hairline-strong p-6 text-muted">No raw PPG has been recorded before this point on the demo clock.</div>;
  }
  const snippet = ppg.snippets.find((s) => s.date === date) ?? null;
  const night = nights.find((n) => n.date === date) ?? null;
  const allDates = [...new Set([...dates, ...snippetDates])].sort();
  const untrustedDates = nights.filter((n) => pulseUntrusted(n)).map((n) => n.date);
  const choose = (d: string) => setPick({ date: d, forClock: latestDate });
  const avail = snippet ? CHANNELS.filter((c) => Array.isArray(snippet[c]) && (snippet[c] as number[]).length > 0) : [];
  const shown = show.filter((c) => avail.includes(c));
  const peaks = snippet?.beat_peaks?.length ?? 0;

  return (
    <div>
      {snippetsUpto.length ? (
        <div className="mb-2 flex flex-wrap items-center gap-1.5" data-testid="ppg-snippet-nights">
          <span className="eyebrow mr-1">Raw 12 s snippets</span>
          {snippetsUpto.map((sn) => (
            <button key={sn.date} type="button" className="btn btn-sm !px-2.5 text-left" aria-pressed={sn.date === date} data-testid={`ppg-snippet-${sn.date}`} onClick={() => choose(sn.date)}>
              <span className="tnum font-bold">{fmtDateKey(sn.date)}</span>
              {sn.note ? <span className="font-normal text-ink-2">{sn.note}</span> : null}
            </button>
          ))}
        </div>
      ) : null}
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        <span className="eyebrow mr-1">Average beat, any night</span>
        {allDates.map((d) => {
          const n = nights.find((x) => x.date === d);
          const bad = untrustedDates.includes(d);
          return (
            <button key={d} type="button" className="btn btn-sm tnum !px-2.5" aria-pressed={d === date} onClick={() => choose(d)} title={bad ? "Raw signal untrusted on this night: no drift computed" : snippetDates.includes(d) ? "Raw snippet and average beat" : "Average beat only"}>
              {fmtDateKey(d)}
              {n?.pulse_screen_positive ? <span className="rounded bg-ink px-1 text-[0.69rem] font-bold uppercase text-white">pos</span> : null}
              {bad ? <span className="rounded border border-dashed border-ink px-1 text-[0.69rem] font-bold uppercase text-ink">untrusted</span> : null}
            </button>
          );
        })}
      </div>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="text-[0.92rem] font-bold">
              Raw PPG, 12 seconds{snippet?.note ? <span className="font-normal text-muted"> · {snippet.note}</span> : null}
            </div>
            {snippet && avail.length > 1 ? (
              <div role="group" aria-label="Wavelengths shown" className="flex overflow-hidden rounded-full border-[1.5px] border-hairline-strong">
                {avail.map((c) => {
                  const on = shown.includes(c);
                  return (
                    <button
                      key={c}
                      type="button"
                      aria-pressed={on}
                      data-testid={`ppg-channel-${c}`}
                      onClick={() => setShow((cur) => (cur.includes(c) ? (cur.length > 1 ? cur.filter((k) => k !== c) : cur) : [...cur, c]))}
                      className={`px-3 py-1.5 text-[0.78rem] font-bold leading-none ${on ? "bg-accent text-white" : "bg-surface text-ink-2 hover:bg-accent-soft"}`}
                    >
                      {CHANNEL_LABEL[c]}
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
          {snippet ? (
            <>
              <PpgStrip snippet={snippet} show={shown} height={230} />
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[0.8rem] text-muted">
                <ChannelLegend snippet={snippet} show={shown} />
              </div>
              <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[0.8rem] text-muted">
                <span className="tnum inline-flex items-center gap-1.5">
                  <svg width="12" height="12" aria-hidden>
                    <circle cx="6" cy="6" r="4" fill="#fff" stroke={CHART.accent} strokeWidth="2" />
                  </svg>
                  <strong className="text-ink-2">{peaks} beats detected</strong> on infrared{snippet.hr_bpm ? ` · ${snippet.hr_bpm} bpm` : ""}; dashed lines mark each beat&apos;s foot
                </span>
                {snippet.start_local ? <span className="tnum">Starts {snippet.start_local.replace("T", " ")} Central · {snippet.fs} Hz</span> : null}
              </div>
              <WavelengthBadge night={night} />
              <RRatioLine night={night} />
              <p className="mt-1.5 max-w-[80ch] text-[0.8rem] text-muted">
                Y axis: each wavelength has its slow drift removed (1.5 s moving average), is flipped so the pulse points up, and is scaled to its own standard deviation, so the three can share one axis.
              </p>
            </>
          ) : (
            <div className="rounded-lg border border-dashed border-hairline-strong p-4 text-[0.92rem] text-muted">
              No raw snippet was exported for {fmtDateKey(date)}; the average beat on the right comes from the whole night&apos;s raw PPG. The snippet row above lists the nights that have one.
            </div>
          )}
        </div>
        <div className="min-w-0">
          <div className="mb-2 text-[0.92rem] font-bold">
            Beat microscope <span className="font-normal text-muted">· that night&apos;s average beat over her baseline beat</span>
          </div>
          <BeatMicroscope templates={ppg.templates} date={date} night={night} exclude={untrustedDates} />
          <p className="mt-2 text-[0.9rem]">
            <DriftBadge night={night} threshold={threshold} />
          </p>
        </div>
      </div>
    </div>
  );
}

/** Compact strip for the first screen: last night's raw PPG and the pulse-shape result. */
export function PpgCompact({
  patientId,
  night,
  nights,
  latestDate,
  threshold = 2,
}: {
  patientId: string;
  night: Night | null;
  /** all her nights, so the strip can show the trust result of the snippet's own night */
  nights?: Night[];
  latestDate: string | null;
  threshold?: number;
}) {
  const ppg = usePpg(patientId);
  if (ppg.loading || ppg.snippets.length === 0) return null;
  const upto = ppg.snippets.filter((s) => !latestDate || s.date <= latestDate);
  if (!upto.length) return null;
  const snippet = upto[upto.length - 1];
  const same = snippet.date === latestDate;
  const snipNight = same ? night : (nights?.find((n) => n.date === snippet.date) ?? null);
  return (
    <div>
      <PpgStrip snippet={snippet} show={CHANNELS} height={104} compact />
      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.78rem] text-muted">
        <ChannelNames />
        <span className="tnum">
          12 s from the night of {fmtDateKey(snippet.date)}
          {same ? "" : " (latest night with a raw snippet)"}
          {snippet.note ? ` · ${snippet.note}` : ""} · {snippet.beat_peaks?.length ?? 0} beats found
        </span>
      </div>
      <WavelengthBadge night={snipNight} compact />
      <p className="mt-2 text-[0.9rem]">
        <span className="text-muted">Night of {night ? fmtDateKey(night.date) : "n/a"}: </span>
        <DriftBadge night={night} threshold={threshold} />
      </p>
    </div>
  );
}

function ChannelNames() {
  return (
    <>
      {CHANNELS.map((c) => {
        const st = CHANNEL_STYLE[c];
        return (
          <span key={c} className="inline-flex items-center gap-1">
            <svg width="18" height="8" aria-hidden>
              <line x1="0" x2="18" y1="4" y2="4" stroke={st.stroke} strokeWidth={st.width + 0.4} strokeDasharray={st.dash} />
            </svg>
            {CHANNEL_LABEL[c]}
          </span>
        );
      })}
    </>
  );
}
