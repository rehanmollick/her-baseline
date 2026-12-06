"use client";

// Raw PPG from the band, three wavelengths, drawn like a live monitor. A 12-second still stretch
// recorded overnight on the team wearer's band, played on a loop. Beats our pipeline found pulse.

import { useEffect, useRef, useState } from "react";
import { useSnippets } from "@/lib/hooks";
import type { PpgSnippet } from "@/lib/types";

const CH = [
  { key: "green", label: "Green", color: "#5ef0a0" },
  { key: "red", label: "Red", color: "#ff6b6b" },
  { key: "ir", label: "Infrared", color: "#b48cff" },
] as const;

function bandpass(x: number[]): number[] {
  // remove slow drift (moving average over ~1.2 s) and smooth (~0.1 s), flip upright
  const n = x.length;
  const w = 60;
  const out: number[] = new Array(n);
  let acc = 0;
  const pre: number[] = [0];
  for (let i = 0; i < n; i++) pre.push((acc += x[i]));
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - w / 2);
    const b = Math.min(n, i + w / 2);
    out[i] = -(x[i] - (pre[b] - pre[a]) / (b - a));
  }
  const sm: number[] = out.map((_, i) => {
    let s = 0;
    let c = 0;
    for (let k = -2; k <= 2; k++) {
      const v = out[i + k];
      if (v !== undefined) {
        s += v;
        c++;
      }
    }
    return s / c;
  });
  const sorted = [...sm].sort((a, b) => a - b);
  const lo = sorted[Math.floor(n * 0.03)];
  const hi = sorted[Math.floor(n * 0.97)];
  return sm.map((v) => (v - lo) / (hi - lo || 1));
}

export function PpgLive({ className = "", note }: { className?: string; note?: string }) {
  const { data } = useSnippets();
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const [hr, setHr] = useState<number | null>(null);
  const [beat, setBeat] = useState(0);

  useEffect(() => {
    const snips = (data?.["R-01"] as PpgSnippet[] | undefined) ?? [];
    const sn = snips.find((s) => s.green && s.red && s.ir) ?? null;
    const cv = canvas.current;
    if (!sn || !cv) return;
    setHr(sn.hr_bpm ?? null);
    const series = CH.map((c) => bandpass((sn[c.key] as number[]) ?? []));
    const fs = sn.fs || 50;
    const n = series[0].length;
    const peaks = new Set(sn.beat_peaks ?? []);
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    const t0 = performance.now();
    let lastBeat = -1;
    const draw = (now: number) => {
      const dpr = window.devicePixelRatio || 1;
      const W = cv.clientWidth;
      const H = cv.clientHeight;
      if (cv.width !== W * dpr) {
        cv.width = W * dpr;
        cv.height = H * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const windowS = 6;
      const span = windowS * fs;
      const head = (((now - t0) / 1000) * fs) % n;
      // faint grid
      ctx.strokeStyle = "rgba(255,255,255,0.05)";
      ctx.lineWidth = 1;
      for (let gx = 0; gx < W; gx += 40) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, H);
        ctx.stroke();
      }
      const laneH = H / 3;
      series.forEach((s, ci) => {
        const top = ci * laneH;
        ctx.beginPath();
        for (let k = 0; k <= span; k++) {
          const idx = Math.floor(head - span + k + n) % n;
          const px = (k / span) * W;
          const py = top + laneH * 0.85 - s[idx] * laneH * 0.7;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        const grad = ctx.createLinearGradient(0, 0, W, 0);
        grad.addColorStop(0, "rgba(0,0,0,0)");
        grad.addColorStop(0.25, CH[ci].color);
        grad.addColorStop(1, CH[ci].color);
        ctx.strokeStyle = grad;
        ctx.lineWidth = 2;
        ctx.shadowColor = CH[ci].color;
        ctx.shadowBlur = 12;
        ctx.stroke();
        ctx.shadowBlur = 0;
        // the write head
        const lastIdx = Math.floor(head) % n;
        ctx.beginPath();
        ctx.arc(W - 2, top + laneH * 0.85 - s[lastIdx] * laneH * 0.7, 3.5, 0, Math.PI * 2);
        ctx.fillStyle = "#fff";
        ctx.fill();
      });
      const hIdx = Math.floor(head);
      for (let k = hIdx - 2; k <= hIdx; k++) {
        if (peaks.has((k + n) % n) && lastBeat !== (k + n) % n) {
          lastBeat = (k + n) % n;
          setBeat((b) => b + 1);
        }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [data]);

  return (
    <section className={`card-night overflow-hidden px-6 pb-5 pt-5 ${className}`} data-testid="ppg-live">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span key={beat} className="relative flex h-2.5 w-2.5 text-[#ff6b6b]">
            <span className="absolute inset-0 rounded-full bg-current" />
            <span className="absolute inset-0 rounded-full bg-current" style={{ animation: "hb-pulse 900ms var(--ease) both" }} />
          </span>
          <span className="text-[0.95rem] font-medium text-white/90">Raw PPG · three wavelengths</span>
        </div>
        <div className="tnum flex items-baseline gap-1 text-white">
          <span className="text-[1.6rem] font-semibold leading-none">{hr ? Math.round(hr) : "–"}</span>
          <span className="text-[0.78rem] text-white/50">bpm</span>
        </div>
      </div>
      <div className="relative mt-3">
        <canvas ref={canvas} className="block h-[170px] w-full" />
        <div className="pointer-events-none absolute inset-y-0 left-0 flex flex-col justify-around text-[0.72rem] font-medium">
          {CH.map((c) => (
            <span key={c.key} style={{ color: c.color }} className="opacity-80">
              {c.label}
            </span>
          ))}
        </div>
      </div>
      <div className="mt-2 text-[0.75rem] text-white/40">Sensor Bio raw PPG · 50 Hz · {note ?? "recorded overnight, replayed"}</div>
    </section>
  );
}
