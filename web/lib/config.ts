// The product name lives here and only here. Rename in one edit.
export const PRODUCT_NAME = "Her Baseline";
export const PRODUCT_TAGLINE = "Postpartum monitoring on the Sensor Bio band";
export const DISCLAIMER = "Not a medical device. Demonstration only.";

export const ARTIFACTS_BASE = "/artifacts";

// Demo clock speeds, in demo milliseconds per real second.
export const HOUR_MS = 3600 * 1000;
export const DAY_MS = 24 * HOUR_MS;
export const CLOCK_SPEEDS: { label: string; msPerSec: number }[] = [
  { label: "1 h/s", msPerSec: HOUR_MS },
  { label: "6 h/s", msPerSec: 6 * HOUR_MS },
  { label: "1 day/s", msPerSec: DAY_MS },
];

// Fallback only; the real value comes from index.json (tz_offset_min).
/** The clinic's time zone: every date and time in both apps is shown in it. */
export const TIME_ZONE = "America/Chicago";

// Mirrors engine/herbaseline/engine/signals.py. Used only to explain a night's grade in words
// ("what would have had to be different"); the grades themselves come from the artifacts.
/** A signal counts as moved at this many spreads from her median, in the adverse direction. */
export const ENGINE_Z_MILD = 1.25;
/** A signal counts as clearly off at this many spreads. */
export const ENGINE_Z_STRONG = 1.5;
