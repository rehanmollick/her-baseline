"use client";

// What we use from Sensor Bio, drawn: the REST endpoints and how often we called them, the signals
// we score, and the raw-PPG pipeline from three wavelengths to one number per night.

import wave from "../../public/artifacts/wavelength_agreement.json";
import { PpgLive } from "@/components/care/PpgLive";
import { PulseShape } from "@/components/care/PulseShape";
import { useClock } from "@/lib/clock";
import { usePatient, useUsage } from "@/lib/hooks";

const SIGNALS = [
  { name: "Sleeping heart rate", from: "API", color: "#ff8f8f" },
  { name: "HRV", from: "API", color: "#b7b1ff" },
  { name: "Breathing rate", from: "API", color: "#6fd8c4" },
  { name: "Blood oxygen", from: "API", color: "#7cc8ff" },
  { name: "Sleep and steps", from: "API", color: "#c9c5bb" },
  { name: "Skin temperature", from: "Raw export", color: "#ffc76b" },
  { name: "Pulse shape", from: "Raw PPG", color: "#7cc8ff" },
];

const PIPE = [
  { k: "1", title: "Three wavelengths", sub: "Green, red, infrared at 50 Hz" },
  { k: "2", title: "Clean beats only", sub: "Still, and all three agree" },
  { k: "3", title: "One average beat", sub: "Per night, foot to foot" },
  { k: "4", title: "Drift from her usual", sub: "Two nights asks for a cuff" },
];

export function BuiltOnSensorBio() {
  const { data: usage } = useUsage();
  const { data: r01 } = usePatient("R-01");
  const clock = useClock();
  const eps = Object.entries(usage?.endpoints ?? {}).sort((a, b) => b[1].calls - a[1].calls);
  const max = Math.max(1, ...eps.map(([, v]) => v.calls));
  const total = eps.reduce((a, [, v]) => a + v.calls, 0);
  const still = wave.summary.still;
  const lastR01 = r01 ? r01.nights.filter((n) => n.pulse_drift !== null && n.pulse_drift !== undefined).pop() : null;
  return (
    <main className="mx-auto max-w-[1100px] px-5 pb-16 pt-10" data-testid="built-on-sensor-bio">
      <div className="eyebrow">Built on Sensor Bio</div>
      <h1 className="page-title mt-1">The band does the hard part</h1>
      <p className="mt-3 max-w-[600px] text-[1.1rem] text-ink-2">Nightly signals from the REST API. Raw PPG for the one signal no API gives: the shape of her pulse.</p>

      <section className="mt-10 grid gap-6 lg:grid-cols-[1.1fr_1fr]">
        <div className="rounded-[24px] bg-white p-6 ring-1 ring-black/[0.05]" data-testid="endpoints">
          <div className="flex items-baseline justify-between">
            <h2 className="text-[1.1rem] font-semibold">REST endpoints</h2>
            <span className="tnum text-[0.85rem] text-muted">
              {total.toLocaleString()} calls · {usage?.http_version ?? "HTTP/2"}
            </span>
          </div>
          <ul className="mt-4 space-y-2.5">
            {eps.map(([path, v]) => (
              <li key={path}>
                <div className="flex items-baseline justify-between text-[0.88rem]">
                  <code className="text-ink">{path}</code>
                  <span className="tnum text-muted">{v.calls.toLocaleString()}</span>
                </div>
                <div className="mt-1 h-1.5 rounded-full bg-black/[0.05]">
                  <div className="h-full rounded-full bg-[#5b54d6]" style={{ width: `${Math.max(1.5, (100 * v.calls) / max)}%` }} />
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-[0.8rem] text-muted">Read-only. {usage?.coverage?.members ?? "–"} hackathon bands, pseudonymized before anything is stored.</p>
        </div>
        <div className="rounded-[24px] bg-white p-6 ring-1 ring-black/[0.05]" data-testid="signals">
          <h2 className="text-[1.1rem] font-semibold">Signals we score</h2>
          <ul className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {SIGNALS.map((s) => (
              <li key={s.name} className="flex items-center justify-between gap-2 rounded-2xl bg-[#f6f5f1] px-3.5 py-2.5">
                <span className="flex items-center gap-2 text-[0.92rem] font-medium">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />
                  {s.name}
                </span>
                <span className="text-[0.72rem] font-semibold uppercase tracking-[0.06em] text-muted">{s.from}</span>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-[0.8rem] text-muted">Heart rate and HRV count as one body system. A watch needs two systems to move.</p>
        </div>
      </section>

      <section className="mt-10" data-testid="ppg-pipeline">
        <h2 className="text-[1.3rem] font-semibold">Raw PPG, from light to one number</h2>
        <ol className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          {PIPE.map((p, i) => (
            <li key={p.k} className="relative rounded-[20px] bg-white px-4 py-4 ring-1 ring-black/[0.05]">
              <span className="text-[0.75rem] font-bold text-[#5b54d6]">{p.k}</span>
              <div className="mt-0.5 font-semibold">{p.title}</div>
              <div className="text-[0.85rem] text-muted">{p.sub}</div>
              {i < PIPE.length - 1 ? <span aria-hidden className="absolute -right-2.5 top-1/2 hidden -translate-y-1/2 text-[1.1rem] text-muted md:block">→</span> : null}
            </li>
          ))}
        </ol>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <PpgLive />
          {r01 && lastR01 && clock.ready ? <PulseShape patient={r01} t={lastR01.t} /> : <div className="card-night h-[260px]" />}
        </div>
        <p className="mt-3 text-[0.9rem] text-ink-2" data-testid="agreement">
          When she is still, all three wavelengths agree on her pulse in <b className="tnum">{still.all_three_agree}</b> of <b className="tnum">{still.bursts_checked}</b> bursts. Only those beats count.
        </p>
      </section>
    </main>
  );
}
