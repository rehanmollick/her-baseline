// Shapes of /artifacts/night_replay.json and the extra per-night fields the replay reads from R-01.

import type { Night } from "@/lib/types";

export type Wavelength = "green" | "red" | "ir";

export interface Burst {
  /** When the burst was recorded, epoch ms. */
  t: number;
  /** The accelerometer says the wrist was still. */
  still: boolean;
  /** Do the three wavelengths give the same heart rate (within 2 bpm), differ, or did one find no clean beats. */
  status: "agree" | "differ" | "no_beats";
  /** Which wavelength dropped out or disagreed. */
  odd: Wavelength[] | null;
  /** agree AND infrared pulse size at or above the floor. */
  trusted: boolean;
  /** Our heart rate from infrared, bpm. */
  hr: number | null;
  /** Infrared pulse size, % of raw counts. */
  pulse_pct: number | null;
  /** Nearest Sensor Bio /v1/biometrics heart rate within 2.5 minutes. */
  api_hr: number | null;
}

export interface ReplayNight {
  onset_ms: number;
  wake_ms: number;
  bursts: Burst[];
}

export interface ReplayFile {
  pulse_floor_pct: number;
  own_median_pulse_pct: number;
  note?: string;
  nights: Record<string, ReplayNight>;
}

export interface RawTrust {
  trusted: boolean;
  trusted_bursts: number;
  bursts_checked: number;
  weak_pulse: boolean;
  median_pulse_pct: number | null;
  own_median_pulse_pct: number | null;
}

/** The R-01 night record with the trust fields the shared Night type does not list. */
export type ReplayRecord = Night & { raw_trust?: RawTrust | null; pulse_untrusted?: boolean | null };

export type BurstKind = "trusted" | "weak" | "disagree" | "moving";

export function burstKind(b: Burst): BurstKind {
  if (!b.still) return "moving";
  if (b.trusted) return "trusted";
  if (b.status === "agree") return "weak";
  return "disagree";
}

export const WAVELENGTHS: { key: Wavelength; label: string; short: string; color: string }[] = [
  // Restrained wavelength accents. Deliberately NOT the level palette; always shown with a text label.
  { key: "green", label: "Green", short: "G", color: "#3f8f5f" },
  { key: "red", label: "Red", short: "R", color: "#b0686a" },
  { key: "ir", label: "Infrared", short: "IR", color: "#394246" },
];
