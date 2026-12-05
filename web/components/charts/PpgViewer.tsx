"use client";

import { useState } from "react";
import { fmtDateKey } from "@/lib/format";
import { useSnippets } from "@/lib/hooks";
import type { PpgSnippet } from "@/lib/types";
import { CHART, extent, linePath, scale, useWidth } from "./util";

type Channel = "green" | "red" | "ir";
const CHANNEL_LABEL: Record<Channel, string> = { green: "Green", red: "Red", ir: "Infrared" };

function isSnippetList(v: unknown): v is PpgSnippet[] {
  return Array.isArray(v) && v.every((s) => s && typeof s === "object");
}

/** Raw PPG from the Sensor Bio band with the beats our pipeline detected. */
export function PpgViewer({ patientId }: { patientId: string }) {
  const { data, error, loading } = useSnippets();
  const [idx, setIdx] = useState(0);
  const [channel, setChannel] = useState<Channel | null>(null);
  const [ref, width] = useWidth<HTMLDivElement>(1000);

  const list = data && isSnippetList(data[patientId]) ? (data[patientId] as PpgSnippet[]) : null;
  if (loading) return <div className="p-6 text-muted">Loading raw PPG…</div>;
  if (error || !list || list.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-hairline-strong p-6 text-muted">
        No raw PPG snippet is available for {patientId} yet. Snippets are written by the Python pipeline from the raw
        50 Hz export.
      </div>
    );
  }
  const s = list[Math.min(idx, list.length - 1)];
  const fs = s.fs || 50;
  const channels = (["green", "red", "ir"] as Channel[]).filter((c) => Array.isArray(s[c]) && (s[c] as number[]).length > 0);
  const ch: Channel | null = channel && channels.includes(channel) ? channel : ((s.channel as Channel) ?? channels[0] ?? null);
  const raw = (ch && s[ch]) || s.raw || [];
  const filt = s.filtered ?? [];
  const n = Math.max(raw.length, filt.length);
  const padL = 8;
  const padR = 8;
  const H1 = 130;
  const H2 = 170;
  const AX = 24;
  const x = scale(0, Math.max(1, n - 1), padL, width - padR);

  const [rlo, rhi] = extent(raw, 0.1);
  const yr = scale(rlo, rhi, H1 - 8, 22);
  const [flo, fhi] = extent(filt, 0.14);
  const yf = scale(flo, fhi, H1 + H2 - 10, H1 + 26);
  const secs = Math.floor((n - 1) / fs);
  const peaks = (s.beat_peaks ?? []).filter((i) => i >= 0 && i < filt.length);
  const feet = (s.beat_feet ?? []).filter((i) => i >= 0 && i < filt.length);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {list.map((sn, i) => (
          <button key={sn.date + i} type="button" className="btn btn-sm tnum" aria-pressed={i === idx} onClick={() => setIdx(i)}>
            {fmtDateKey(sn.date)}
            {sn.note ? <span className="font-normal text-muted">· {sn.note}</span> : null}
          </button>
        ))}
        {channels.length > 1 ? (
          <div role="group" aria-label="Raw channel" className="ml-auto flex overflow-hidden rounded-full border-[1.5px] border-hairline-strong">
            {channels.map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={c === ch}
                onClick={() => setChannel(c)}
                className={`px-3 py-1.5 text-[0.78rem] font-bold leading-none ${c === ch ? "bg-accent text-white" : "bg-surface text-ink-2 hover:bg-accent-soft"}`}
              >
                {CHANNEL_LABEL[c]}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      <div ref={ref} className="w-full overflow-hidden rounded-lg border border-hairline bg-surface-2">
        <svg width={width} height={H1 + H2 + AX} role="img" aria-label="Raw PPG snippet with detected beats" className="block">
          <text x={padL + 4} y={15} fontSize="11.5" fontWeight={700} fill={CHART.muted} letterSpacing="0.05em">
            RAW {ch ? CHANNEL_LABEL[ch].toUpperCase() : ""} PPG, {fs} Hz, SENSOR COUNTS AS RECORDED
          </text>
          <path d={linePath(raw.map((v, i) => [x(i), yr(v)]))} fill="none" stroke={CHART.ink} strokeWidth={1.3} />
          <line x1={0} x2={width} y1={H1 + 0.5} y2={H1 + 0.5} stroke={CHART.grid} />
          <text x={padL + 4} y={H1 + 16} fontSize="11.5" fontWeight={700} fill={CHART.muted} letterSpacing="0.05em">
            FILTERED {s.channel ? `(${String(s.channel).toUpperCase()})` : ""} WITH DETECTED BEATS
          </text>
          {feet.map((i) => (
            <line key={`f${i}`} x1={x(i)} x2={x(i)} y1={H1 + 24} y2={H1 + H2 - 4} stroke={CHART.hairline} strokeDasharray="2 4" />
          ))}
          <path d={linePath(filt.map((v, i) => [x(i), yf(v)]))} fill="none" stroke={CHART.accent} strokeWidth={1.8} strokeLinejoin="round" />
          {peaks.map((i) => (
            <circle key={`p${i}`} cx={x(i)} cy={yf(filt[i])} r={4.5} fill="#fff" stroke={CHART.accent} strokeWidth={2} />
          ))}
          {Array.from({ length: secs + 1 }, (_, k) => k).map((k) => (
            <g key={k}>
              <line x1={x(k * fs)} x2={x(k * fs)} y1={H1 + H2} y2={H1 + H2 + 4} stroke={CHART.hairline} />
              {k % (width < 560 ? 2 : 1) === 0 ? (
                <text x={x(k * fs)} y={H1 + H2 + 17} fontSize="10.5" textAnchor={k === 0 ? "start" : "middle"} fill={CHART.muted}>
                  {k} s
                </text>
              ) : null}
            </g>
          ))}
        </svg>
      </div>
      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[0.82rem] text-muted">
        <span className="tnum">
          <strong className="text-ink-2">{peaks.length} beats detected</strong>
          {s.hr_bpm ? ` · ${s.hr_bpm} bpm in this snippet` : ""}
        </span>
        {s.start_local ? <span className="tnum">Starts {s.start_local.replace("T", " ")} Central</span> : null}
        <span className="inline-flex items-center gap-1.5">
          <svg width="12" height="12" aria-hidden>
            <circle cx="6" cy="6" r="4" fill="#fff" stroke={CHART.accent} strokeWidth="2" />
          </svg>
          systolic peak
        </span>
        <span>dashed line: beat foot</span>
      </div>
      {s.filtered_note ? <p className="mt-1 max-w-[90ch] text-[0.8rem] text-muted">Filtered trace: {s.filtered_note}</p> : null}
    </div>
  );
}
