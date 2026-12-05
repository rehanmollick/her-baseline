"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useWavelengthAgreement } from "@/components/pages/WavelengthAgreement";
import { DataTag } from "@/components/ui/DataTag";
import { dateKeyToMs, fmtDateKey, fmtDay } from "@/lib/format";
import { usePatient } from "@/lib/hooks";
import { Player } from "./Player";
import type { ReplayFile, ReplayRecord } from "./types";

const WEARER = "R-01";
const DEFAULT_NIGHT = "2026-11-26";

/** The four nights worth showing, with the one-line context the team wearer gave us. */
const FEATURED: { date: string; title: string; sub: string }[] = [
  { date: "2026-11-26", title: "The night after a few drinks", sub: "Mild watch; pulse-shape drift positive" },
  { date: "2026-11-29", title: "After a hard day", sub: "Clear flag: several signals moved together" },
  { date: "2026-11-27", title: "A typical quiet night", sub: "Nothing moved" },
  { date: "2026-12-01", title: "A loose band", sub: "Weak pulse: the night is untrusted" },
];

function useReplayFile(): { data: ReplayFile | null; failed: boolean } {
  const [state, setState] = useState<{ data: ReplayFile | null; failed: boolean }>({ data: null, failed: false });
  useEffect(() => {
    let alive = true;
    fetch("/artifacts/night_replay.json", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<ReplayFile>) : Promise.reject(new Error(String(r.status)))))
      .then((d) => alive && setState({ data: d, failed: false }))
      .catch(() => alive && setState({ data: null, failed: true }));
    return () => {
      alive = false;
    };
  }, []);
  return state;
}

/** /tonight: one real night from the team wearer's band, replayed burst by burst. */
export function NightReplay() {
  const params = useSearchParams();
  const { data: file, failed } = useReplayFile();
  const patient = usePatient(WEARER);
  const wl = useWavelengthAgreement();

  const dates = file ? Object.keys(file.nights).sort() : [];
  const asked = params.get("night");
  const date = asked && dates.includes(asked) ? asked : dates.includes(DEFAULT_NIGHT) ? DEFAULT_NIGHT : (dates[0] ?? DEFAULT_NIGHT);
  const night = file?.nights[date] ?? null;
  const record = (patient.data?.nights.find((n) => n.date === date) as ReplayRecord | undefined) ?? null;
  const featured = FEATURED.filter((f) => dates.includes(f.date));
  const others = dates.filter((d) => !featured.some((f) => f.date === d));

  const pick = (d: string) => {
    // Next keeps useSearchParams in step with history.replaceState; no navigation, no scroll jump.
    window.history.replaceState(null, "", `?night=${d}`);
  };

  return (
    <main className="mx-auto max-w-[1500px] px-3 pb-14 pt-6 sm:px-6 sm:pt-8" data-testid="replay">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="eyebrow">Real band data · team wearer</div>
          <h1 className="page-title mt-1">A real night, replayed</h1>
        </div>
        <DataTag tag="Real band data" />
      </div>
      <p className="mt-2 max-w-[112ch] text-[1.08rem] text-ink-2">
        One real night from a Sensor Bio band, replayed in about 20 seconds: every burst of raw PPG as it arrived, checked by three wavelengths and
        by pulse size, then the verdict the engine reached in the morning. The engine&apos;s thresholds were tuned on this wearer&apos;s nights, and the
        nights of Nov 21 to 25 are scored in hindsight because no earlier baseline existed yet.
      </p>

      {/* ---------------- night selector ---------------- */}
      <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4" role="group" aria-label="Choose a night">
        {featured.map((f) => {
          const on = f.date === date;
          return (
            <button
              key={f.date}
              type="button"
              onClick={() => pick(f.date)}
              aria-pressed={on}
              data-testid={`replay-night-${f.date}`}
              className={`rounded-xl px-3.5 py-2.5 text-left transition-colors ${
                on ? "border-2 border-accent bg-accent-soft" : "border-2 border-transparent bg-surface outline outline-1 outline-hairline hover:outline-accent"
              }`}
            >
              <div className="tnum text-[0.8rem] font-bold uppercase tracking-[0.06em] text-muted">{fmtDay(dateKeyToMs(f.date))}</div>
              <div className="mt-0.5 font-bold leading-tight">{f.title}</div>
              <div className="text-[0.86rem] leading-snug text-ink-2">{f.sub}</div>
            </button>
          );
        })}
      </div>
      {others.length ? (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5" role="group" aria-label="Other nights">
          <span className="mr-1 text-[0.84rem] text-muted">Other nights</span>
          {others.map((d) => (
            <button key={d} type="button" onClick={() => pick(d)} aria-pressed={d === date} data-testid={`replay-night-${d}`} className="btn btn-sm tnum">
              {fmtDateKey(d)}
            </button>
          ))}
        </div>
      ) : null}

      <div className="mt-5">
        {night ? (
          <Player
            key={date}
            date={date}
            night={night}
            record={record}
            floorPct={file?.pulse_floor_pct ?? 0.217}
            medianPct={file?.own_median_pulse_pct ?? 0.542}
            floorShare={wl?.trust_rule?.amp_floor_share_of_own_median ?? 0.4}
            nightShare={wl?.trust_rule?.night_min_trusted_share ?? 0.5}
          />
        ) : (
          <div className="card p-6 text-muted">{failed ? "The replay data could not be loaded." : "Loading the night…"}</div>
        )}
      </div>

      {/* ---------------- what is real ---------------- */}
      <section className="card mt-5 p-4 sm:p-6">
        <h2 className="section-title">What is real here, and what is not shown</h2>
        <div className="mt-2 grid grid-cols-1 gap-x-8 gap-y-2 text-[0.95rem] lg:grid-cols-2">
          <p>
            <strong>Real:</strong> every burst and the time it was recorded, the still or moving call from the accelerometer, the three heart rates
            behind each agreement check, the infrared pulse size, our own heart rate, Sensor Bio&apos;s <span className="tnum">/v1/biometrics</span>{" "}
            heart rate beside it, and the verdict the engine reached for the night. Nothing on this page is simulated.
          </p>
          <p>
            <strong>Not shown:</strong> the raw waveform itself, which is on the patient page with the detected beats. Replay speed is the only thing
            sped up: a night of several hours passes in about 20 seconds. One wearer, a hackathon volunteer; a few nights are a demonstration, not a
            validation.
          </p>
        </div>
      </section>
    </main>
  );
}
