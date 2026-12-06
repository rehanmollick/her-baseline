"use client";

// The Signal tab: our pipeline on Sensor Bio raw data, computed for real on the team wearer (R-01).
// Everything drawn here is read from signal_lab.json, written by engine/herbaseline/ppg/signal_lab.py
// from the raw export: no numbers are typed in by hand.

import { useEffect, useMemo, useState } from "react";
import { nightLabel } from "@/components/app/common";
import { PulseShape } from "@/components/care/PulseShape";
import type { Night } from "@/lib/types";

interface Lab {
  person: string;
  source: string;
  totals: {
    nights_analyzed: number;
    samples: number;
    beats_detected: number;
    beats_kept: number;
    seconds: number;
  };
  gating: {
    accelerometer_bin_s: number;
    still_sd_g: number;
    template_corr: number;
    period_tolerance: number;
    burst_s: [number, number];
  };
  feature_labels: Record<string, [string, string]>;
  oxygen_index_note: string;
  nights: {
    date: string;
    samples: number;
    still_fraction: number;
    still_bursts: number;
    bursts_used: number;
    channels: Record<
      string,
      {
        detected: number;
        kept: number;
        kept_fraction: number | null;
        pulse_pct: number | null;
      }
    >;
    template: number[] | null;
    baseline_template: number[] | null;
    features: Record<string, number | null> | null;
    baseline_features: Record<string, number | null> | null;
    red_ir_ratio: number | null;
    relative_oxygen_index: number | null;
  }[];
  window: {
    t0: number;
    fs: number;
    date: string;
    bin_ms: number;
    motion: number[];
    accel: [number, number][];
    channels: Record<
      "green" | "red" | "ir",
      { y: number[]; peaks: number[]; kept: number[] }
    >;
  } | null;
}

const CH = [
  { k: "green", label: "Green", color: "#a8cdb9" },
  { k: "red", label: "Red", color: "#e08a91" },
  { k: "ir", label: "Infrared", color: "#c9a3d8" },
] as const;

function Panel({
  title,
  caption,
  children,
  right,
  testid,
}: {
  title: string;
  caption: string;
  children: React.ReactNode;
  right?: React.ReactNode;
  testid?: string;
}) {
  return (
    <section
      className="rounded-[18px] bg-[#2e1b3c] px-5 pb-4 pt-4 text-white ring-1 ring-white/[0.06]"
      data-testid={testid}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-[0.95rem] font-semibold text-white/90">{title}</h3>
        {right}
      </div>
      <p className="mt-0.5 text-[0.8rem] text-white/55">{caption}</p>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Stat({ v, label }: { v: string; label: string }) {
  return (
    <div>
      <div className="tnum text-[1.5rem] font-semibold leading-none tracking-tight">
        {v}
      </div>
      <div className="mt-1 text-[0.75rem] text-white/50">{label}</div>
    </div>
  );
}

function RawPanel({ w }: { w: NonNullable<Lab["window"]> }) {
  const W = 1000;
  const G = 74; // label gutter
  const lane = 92;
  const accH = 44;
  const H = lane * 3 + accH + 26;
  const n = w.channels.ir.y.length;
  const x = (i: number) => G + (i / (n - 1)) * (W - G);
  const secs = n / w.fs;
  const binW = (w.bin_ms / 1000 / secs) * (W - G);
  const moving = (i: number) =>
    w.motion[Math.floor(i / w.fs / (w.bin_ms / 1000))] === 1;
  const accMax = Math.max(0.01, ...w.accel.map((a) => Math.abs(a[1])));
  return (
    // on a phone the 30 s window keeps a readable width and scrolls sideways
    <div className="-mx-2 overflow-x-auto px-2">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full min-w-[640px]"
        data-testid="raw-ppg"
      >
        <defs>
          <pattern
            id="hb-hatch"
            width="8"
            height="8"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <rect width="8" height="8" fill="#e08a91" fillOpacity="0.07" />
            <line
              x1="0"
              y1="0"
              x2="0"
              y2="8"
              stroke="#e08a91"
              strokeOpacity="0.25"
              strokeWidth="2"
            />
          </pattern>
        </defs>
        {w.motion.map((m, b) =>
          m ? (
            <rect
              key={b}
              x={G + b * binW}
              y={0}
              width={binW}
              height={H - 22}
              fill="url(#hb-hatch)"
              data-testid="motion-bin"
            />
          ) : null,
        )}
        {Array.from({ length: Math.floor(secs / 5) + 1 }, (_, s) => (
          <g key={s}>
            <line
              x1={G + (s * 5 * (W - G)) / secs}
              x2={G + (s * 5 * (W - G)) / secs}
              y1={0}
              y2={H - 22}
              stroke="#fff"
              strokeOpacity="0.05"
            />
            <text
              x={G + (s * 5 * (W - G)) / secs + 3}
              y={H - 8}
              fill="#fff"
              fillOpacity="0.35"
              fontSize="11"
            >
              {s * 5}s
            </text>
          </g>
        ))}
        {CH.map((c, ci) => {
          const ch = w.channels[c.k];
          const top = ci * lane;
          const y = (v: number) =>
            top + lane / 2 - Math.max(-1.2, Math.min(1.2, v)) * (lane * 0.36);
          const kept = new Set(ch.kept);
          return (
            <g key={c.k}>
              <text
                x={0}
                y={top + lane / 2 + 4}
                fill={c.color}
                fontSize="12"
                fontWeight="600"
                opacity="0.9"
              >
                {c.label}
              </text>
              <polyline
                points={ch.y
                  .map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`)
                  .join(" ")}
                fill="none"
                stroke={c.color}
                strokeWidth="1.4"
                strokeOpacity="0.9"
              />
              {ch.peaks.map((p) => {
                const ok = kept.has(p) && !moving(p);
                return ok ? (
                  <circle
                    key={p}
                    cx={x(p)}
                    cy={y(ch.y[p]) - 7}
                    r="3.2"
                    fill={c.color}
                    data-kept="1"
                  />
                ) : (
                  <g
                    key={p}
                    data-kept="0"
                    stroke="#fff"
                    strokeOpacity="0.55"
                    strokeWidth="1.4"
                  >
                    <line
                      x1={x(p) - 3}
                      x2={x(p) + 3}
                      y1={y(ch.y[p]) - 10}
                      y2={y(ch.y[p]) - 4}
                    />
                    <line
                      x1={x(p) + 3}
                      x2={x(p) - 3}
                      y1={y(ch.y[p]) - 10}
                      y2={y(ch.y[p]) - 4}
                    />
                  </g>
                );
              })}
            </g>
          );
        })}
        <g>
          <text
            x={0}
            y={lane * 3 + accH / 2 + 10}
            fill="#fff"
            fillOpacity="0.6"
            fontSize="12"
            fontWeight="600"
          >
            Motion
          </text>
          <polyline
            points={w.accel
              .map(
                ([t, v]) =>
                  `${(G + (t / secs) * (W - G)).toFixed(1)},${(lane * 3 + accH / 2 + 6 - (v / accMax) * (accH / 2 - 4)).toFixed(1)}`,
              )
              .join(" ")}
            fill="none"
            stroke="#fff"
            strokeOpacity="0.55"
            strokeWidth="1.2"
          />
        </g>
      </svg>
    </div>
  );
}

function TemplatePanel({ night }: { night: Lab["nights"][number] }) {
  const W = 420;
  const H = 180;
  if (!night.template || !night.baseline_template) return null;
  const all = [...night.template, ...night.baseline_template];
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const pts = (vals: number[]) =>
    vals.map(
      (v, i) =>
        `${(10 + (i / (vals.length - 1)) * (W - 20)).toFixed(1)},${(10 + (1 - (v - lo) / (hi - lo || 1)) * (H - 20)).toFixed(1)}`,
    );
  const p = (vals: number[]) => pts(vals).join(" ");
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="h-[180px] w-full"
      preserveAspectRatio="none"
      data-testid="template-overlay"
    >
      {/* the difference between the two beats, shaded */}
      <polygon
        points={[
          ...pts(night.template),
          ...pts(night.baseline_template).reverse(),
        ].join(" ")}
        fill="#c9a3d8"
        fillOpacity="0.18"
      />
      <polyline
        points={p(night.baseline_template)}
        fill="none"
        stroke="#a8cdb9"
        strokeWidth="2"
        strokeDasharray="5 4"
        vectorEffect="non-scaling-stroke"
      />
      <polyline
        points={p(night.template)}
        fill="none"
        stroke="#c9a3d8"
        strokeWidth="2.4"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

function OxygenPanel({
  nights,
  pick,
}: {
  nights: Lab["nights"];
  pick: string;
}) {
  const W = 420;
  const H = 150;
  const vals = nights.map((n) => n.relative_oxygen_index);
  const nums = vals.filter((v): v is number => v !== null);
  if (nums.length < 2) return null;
  const lo = Math.min(...nums) - 1;
  const hi = Math.max(...nums) + 1;
  const x = (i: number) => 16 + (i / (nights.length - 1)) * (W - 32);
  const y = (v: number) => 10 + (1 - (v - lo) / (hi - lo)) * (H * 0.55);
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="h-[150px] w-full"
      data-testid="oxygen-trend"
    >
      <polyline
        points={vals
          .map((v, i) => (v === null ? "" : `${x(i)},${y(v)}`))
          .filter(Boolean)
          .join(" ")}
        fill="none"
        stroke="#a9c1e8"
        strokeWidth="2"
      />
      {nights.map((n, i) => (
        <g key={n.date}>
          {n.relative_oxygen_index !== null ? (
            <circle
              cx={x(i)}
              cy={y(n.relative_oxygen_index)}
              r={n.date === pick ? 4.5 : 2.8}
              fill={n.date === pick ? "#fff" : "#a9c1e8"}
            />
          ) : null}
          {/* signal quality: share of infrared beats kept */}
          <rect
            x={x(i) - 7}
            y={H - 8 - (n.channels.ir?.kept_fraction ?? 0) * 40}
            width={14}
            height={(n.channels.ir?.kept_fraction ?? 0) * 40}
            rx={2}
            fill="#c9a3d8"
            fillOpacity={n.date === pick ? 0.9 : 0.45}
          />
        </g>
      ))}
      <text x={16} y={H - 54} fill="#fff" fillOpacity="0.35" fontSize="10">
        clean infrared beats ↓
      </text>
    </svg>
  );
}

interface Agreement {
  agree_within_bpm: number;
  summary: {
    still: { bursts_checked: number; all_three_agree: number };
    moving: { bursts_checked: number; all_three_agree: number };
  };
  trust_rule: { untrusted_nights: string[]; night_min_trusted_share: number };
  nights: {
    date: string;
    still: { agree_share: number; bursts_checked: number };
    moving: { agree_share: number; bursts_checked: number };
    trusted_share: number;
    trusted_night: boolean;
    hr_trusted_bursts: number | null;
    api_sleeping_hr: number | null;
  }[];
}

/** Each wavelength finds the pulse on its own; a burst counts only when all three agree. */
function AgreementPanel({ a }: { a: Agreement }) {
  const W = 420;
  const H = 120;
  const n = a.nights.length;
  const bw = (W - 20) / n;
  const s = a.summary;
  return (
    <Panel
      testid="panel-agreement"
      title="Three wavelengths, cross-checked"
      caption={`A quality gate, not three independent measurements: green, red and infrared share one photodiode and sampling, and each runs the same beat detector. A burst passes when all three rates agree within ${a.agree_within_bpm} bpm: ${s.still.all_three_agree} of ${s.still.bursts_checked} still bursts, ${s.moving.all_three_agree} of ${s.moving.bursts_checked} while moving (most moving bursts fail for lack of clean beats, not disagreement). Nights that fail this gate, or whose pulse is too weak, never feed her pulse-shape baseline.`}
    >
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-[120px] w-full"
        data-testid="agreement-bars"
      >
        {a.nights.map((x, i) => {
          const h = x.still.agree_share * (H - 28);
          const hm = x.moving.bursts_checked
            ? x.moving.agree_share * (H - 28)
            : 0;
          return (
            <g key={x.date}>
              <rect
                x={10 + i * bw + 2}
                y={H - 18 - h}
                width={bw * 0.55}
                height={h}
                rx={2}
                fill={x.trusted_night ? "#a8cdb9" : "#e08a91"}
                fillOpacity="0.85"
              />
              <rect
                x={10 + i * bw + 2 + bw * 0.58}
                y={H - 18 - hm}
                width={bw * 0.25}
                height={Math.max(1, hm)}
                rx={1}
                fill="#e08a91"
                fillOpacity="0.5"
              />
              <text
                x={10 + i * bw + bw / 2}
                y={H - 4}
                textAnchor="middle"
                fill="#fff"
                fillOpacity="0.4"
                fontSize="9"
              >
                {new Date(
                  Date.parse(x.date + "T12:00:00Z") - 86400_000,
                ).getUTCDate()}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="flex flex-wrap gap-4 text-[0.72rem] text-white/55">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-3 rounded-sm bg-[#a8cdb9]" />
          still, trusted night
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-3 rounded-sm bg-[#e08a91]" />
          untrusted night
          {a.trust_rule.untrusted_nights.length
            ? ` (${a.trust_rule.untrusted_nights.map((d) => nightLabel(d).replace("Night of ", "")).join(", ")})`
            : ""}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-1.5 rounded-sm bg-[#e08a91]/50" />
          while moving
        </span>
      </div>
      <table
        className="tnum mt-3 w-full text-[0.8rem]"
        data-testid="hr-validation"
      >
        <thead className="text-white/55">
          <tr>
            <th className="py-1 text-left font-medium">Night</th>
            <th className="py-1 text-right font-medium">
              Our heart rate, raw PPG
            </th>
            <th className="py-1 text-right font-medium">Sensor Bio API</th>
            <th className="py-1 text-right font-medium">Difference</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/[0.06]">
          {a.nights
            .filter((x) => x.hr_trusted_bursts && x.api_sleeping_hr)
            .slice(-6)
            .map((x) => (
              <tr key={x.date}>
                <td className="py-1 text-white/75">
                  {nightLabel(x.date).replace("Night of ", "")}
                </td>
                <td className="py-1 text-right">
                  {x.hr_trusted_bursts!.toFixed(1)} bpm
                </td>
                <td className="py-1 text-right text-white/55">
                  {x.api_sleeping_hr!.toFixed(1)} bpm
                </td>
                <td className="py-1 text-right text-white/55">
                  {(x.hr_trusted_bursts! - x.api_sleeping_hr!).toFixed(1)}
                </td>
              </tr>
            ))}
        </tbody>
      </table>
    </Panel>
  );
}

export function SignalTab({
  patientId,
  nights,
  kind,
}: {
  patientId: string;
  nights: Night[];
  kind: "sim" | "real";
}) {
  const [lab, setLab] = useState<Lab | null>(null);
  const [agree, setAgree] = useState<Agreement | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const isWearer = patientId === "R-01";
  useEffect(() => {
    if (!isWearer) return;
    fetch("/artifacts/signal_lab.json")
      .then((r) => r.json())
      .then(setLab)
      .catch(() => undefined);
    fetch("/artifacts/wavelength_agreement.json")
      .then((r) => r.json())
      .then(setAgree)
      .catch(() => undefined);
  }, [isWearer]);
  const night = useMemo(
    () =>
      lab
        ? (lab.nights.find((n) => n.date === pick) ??
          lab.nights[lab.nights.length - 1])
        : null,
    [lab, pick],
  );

  if (!isWearer) {
    const hasPulse = nights.some(
      (n) => n.pulse_drift !== null && n.pulse_drift !== undefined,
    );
    return (
      <div className="space-y-4" data-testid="signal-tab">
        <p className="rounded-[14px] bg-white px-5 py-4 text-[0.92rem] text-ink-2 ring-1 ring-[#5d2d4c]/[0.06]">
          {kind === "sim"
            ? "Simulated mothers have no raw light signal. Her pulse-shape drift comes from the simulator; the heartbeat drawn here is our wearer's real wrist beat, moved by that drift."
            : "This band shares nightly data through the Sensor Bio REST API. Raw PPG lives in the band's raw export, which only the team wearer (R-01) has given us."}
        </p>
        {hasPulse ? (
          <PulseShape
            patient={{ nights, source: kind === "real" ? "real" : "simulated" }}
            t={nights[nights.length - 1].t}
          />
        ) : null}
      </div>
    );
  }
  if (!lab || !night)
    return (
      <div
        className="h-[520px] animate-pulse rounded-[18px] bg-[#2e1b3c]/10"
        data-testid="signal-loading"
      />
    );
  const t = lab.totals;
  const fl = lab.feature_labels;
  // red/infrared: her own change, and never on a night the pipeline does not trust
  const untrusted = Boolean(agree?.trust_rule.untrusted_nights.includes(night.date));
  const rs = lab.nights
    .filter((n) => n.red_ir_ratio !== null && !agree?.trust_rule.untrusted_nights.includes(n.date))
    .map((n) => n.red_ir_ratio as number)
    .sort((x, y) => x - y);
  const rMedian = rs.length ? rs[Math.floor(rs.length / 2)] : null;
  const rDelta = night.red_ir_ratio !== null && rMedian ? ((night.red_ir_ratio - rMedian) / rMedian) * 100 : null;
  return (
    <div className="space-y-4" data-testid="signal-tab">
      <section
        className="grid grid-cols-2 items-end gap-x-10 gap-y-4 rounded-[18px] bg-[#2e1b3c] px-6 py-5 text-white lg:flex lg:flex-wrap"
        data-testid="processing-stats"
      >
        <Stat
          v={`${(t.samples / 1e6).toFixed(1)}M`}
          label="raw samples processed"
        />
        <Stat v={t.beats_detected.toLocaleString()} label="beats detected" />
        <Stat v={t.beats_kept.toLocaleString()} label="clean beats kept" />
        <Stat v={String(t.nights_analyzed)} label="nights analyzed" />
        <div className="col-span-2 max-w-[360px] text-[0.78rem] text-white/55 lg:ml-auto">
          {lab.source}. Processed in {t.seconds} s.
        </div>
      </section>

      {lab.window ? (
        <Panel
          testid="panel-raw"
          title={`Raw PPG, a sample · ${nightLabel(lab.window.date)}`}
          caption={`30 seconds of light at three wavelengths. Dots: beats kept. Crosses: beats found but rejected. Shaded: wrist moving (accelerometer SD over ${lab.gating.still_sd_g} g in a ${lab.gating.accelerometer_bin_s} s bin), so ignored.`}
        >
          <RawPanel w={lab.window} />
        </Panel>
      ) : null}

      <div className="text-[0.8rem] font-medium text-muted">Pick a night for the panels below</div>
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Night">
        {lab.nights.map((n) => (
          <button
            key={n.date}
            type="button"
            role="tab"
            aria-selected={n.date === night.date}
            onClick={() => setPick(n.date)}
            className={`cursor-pointer rounded-full px-3 py-1 text-[0.8rem] font-medium ring-1 ${n.date === night.date ? "bg-ink text-white ring-ink" : "bg-white text-ink-2 ring-[#5d2d4c]/[0.08]"}`}
            data-testid={`night-${n.date}`}
          >
            {nightLabel(n.date).replace("Night of ", "")}
          </button>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <Panel
            testid="panel-template"
            title="Average beat vs her usual"
            caption={`${night.channels.ir.kept.toLocaleString()} clean infrared beats averaged, foot to foot, against her other nights. The shape, not the rate.`}
          >
            <TemplatePanel night={night} />
            <div className="mt-1 flex gap-4 text-[0.75rem] text-white/60">
              <span className="flex items-center gap-1.5">
                <span className="h-0 w-5 border-t-2 border-dashed border-[#a8cdb9]" />
                her other nights
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-[3px] w-5 rounded bg-[#c9a3d8]" />
                {nightLabel(night.date).toLowerCase()}
              </span>
            </div>
            {night.features && night.baseline_features ? (
              <table
                className="tnum mt-3 w-full text-[0.8rem]"
                data-testid="shape-features"
              >
                <thead className="text-white/55">
                  <tr>
                    <th className="py-1 text-left font-medium">
                      Shape feature
                    </th>
                    <th className="py-1 text-right font-medium">This night</th>
                    <th className="py-1 text-right font-medium">Her usual</th>
                    <th className="py-1 text-right font-medium">Change</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {Object.keys(night.features).map((k) => {
                    const a = night.features![k];
                    const b = night.baseline_features![k];
                    const ch =
                      a !== null && b ? ((a - b) / Math.abs(b)) * 100 : null;
                    // the drift score uses only the features stable on the wrist (engine/herbaseline/ppg/drift.py)
                    const used = DRIFT_FEATURES.includes(k);
                    return (
                      <tr key={k} className={used ? "" : "text-white/55"} data-used={used || undefined}>
                        <td className={`py-1 ${used ? "text-white/75" : ""}`}>
                          {fl[k]?.[0] ?? k}
                          {used ? null : <span className="ml-1.5 text-[0.7rem]">· not used</span>}
                        </td>
                        <td className="py-1 text-right">
                          {a === null || a === undefined ? "–" : k === "hr_bpm" ? a.toFixed(1) : a.toFixed(3)}
                          {fl[k]?.[1] ? ` ${fl[k][1]}` : ""}
                        </td>
                        <td className="py-1 text-right text-white/55">
                          {b === null || b === undefined ? "–" : k === "hr_bpm" ? b.toFixed(1) : b.toFixed(3)}
                        </td>
                        <td
                          className="py-1 text-right"
                          style={{
                            color:
                              used && ch !== null && Math.abs(ch) >= 10
                                ? "#e8b47e"
                                : "rgba(255,255,255,0.55)",
                          }}
                        >
                          {ch === null
                            ? "–"
                            : `${ch > 0 ? "+" : ""}${ch.toFixed(0)}%`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : null}
          </Panel>
          <Panel
            testid="panel-night"
            title="What the pipeline did that night"
            caption="Still periods first, then gap-free bursts, then beats that match their burst's own median shape."
          >
            <dl className="tnum grid grid-cols-2 gap-x-6 gap-y-2 text-[0.85rem]">
              <dt className="text-white/50">Samples read</dt>
              <dd className="text-right">{night.samples.toLocaleString()}</dd>
              <dt className="text-white/50">Wrist still</dt>
              <dd className="text-right">
                {Math.round(night.still_fraction * 100)}% of the night
              </dd>
              <dt className="text-white/50">Still bursts used</dt>
              <dd className="text-right">
                {night.bursts_used} of {night.still_bursts}
              </dd>
              {(["ir", "green"] as const).map((c) => (
                <div key={c} className="contents">
                  <dt className="text-white/50">
                    {c === "ir" ? "Infrared" : "Green"} beats kept
                  </dt>
                  <dd className="text-right">
                    {night.channels[c].kept.toLocaleString()} of{" "}
                    {night.channels[c].detected.toLocaleString()}
                    {night.channels[c].pulse_pct !== null ? (
                      <span className="text-white/55">
                        {" "}
                        · pulse {night.channels[c].pulse_pct!.toFixed(2)}% of DC
                      </span>
                    ) : null}
                  </dd>
                </div>
              ))}
            </dl>
          </Panel>
        </div>
        <div className="space-y-4">
          <Panel
            testid="panel-oxygen"
            title="Red/infrared ratio and signal quality"
            caption={lab.oxygen_index_note}
          >
            {/* R against her own median, not a calibrated-looking number: the textbook line is not
                calibrated for this sensor, and an untrusted night's R is mostly noise */}
            <div className="flex items-baseline gap-6">
              <Stat
                v={untrusted ? "–" : rDelta === null ? "–" : `${rDelta > 0 ? "+" : ""}${rDelta.toFixed(0)}%`}
                label={untrusted ? "untrusted night: not shown" : "R vs her median"}
              />
              <Stat
                v={untrusted || night.red_ir_ratio === null ? "–" : night.red_ir_ratio.toFixed(2)}
                label="ratio of ratios R"
              />
              <Stat
                v={
                  night.channels.ir.kept_fraction !== null
                    ? `${Math.round(night.channels.ir.kept_fraction * 100)}%`
                    : "–"
                }
                label="infrared beats clean"
              />
            </div>
            <OxygenPanel nights={lab.nights} pick={night.date} />
          </Panel>
          {agree ? <AgreementPanel a={agree} /> : null}
        </div>
      </div>
    </div>
  );
}

/** The pulse-shape features the drift score uses (the 50% width flips on the wrist; heart rate is not shape). */
const DRIFT_FEATURES = ["rise_time_s", "rise_frac", "area_ratio", "refl_index", "dia_delay_s", "apg_b_a", "apg_d_a"];
