// Defensive readers for optional artifact fields that arrived after the shared types were written
// (absolute limits, persistent single signal, prospective drift, red/IR ratio, extra vignette
// lines), plus the routing history of the current episode. Local to the patient page.

import { fmtTime } from "@/lib/format";
import { RULES } from "@/lib/rules";
import { stateAt } from "@/lib/state";
import type { LiveEvent, Night, NightResult, PatientIndex, PatientState, Response, SignalResult, Urgency } from "@/lib/types";

function strList(v: unknown): string[] {
  if (typeof v === "string" && v.trim()) return [v];
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.trim().length > 0) : [];
}

// ---------------------------------------------------------------- absolute limits

export interface HardLimit {
  text: string;
  label: string;
  value: string | null;
  unit: string;
  limit: string | null;
}

/** "sleeping breathing rate 27 breaths/min (limit 26)" -> parts. Unparsed strings are kept whole. */
export function hardLimits(r: NightResult | null | undefined): HardLimit[] {
  const raw = strList((r as unknown as { hard_limit?: unknown } | null | undefined)?.hard_limit);
  return raw.map((text) => {
    const m = text.match(/^(.*?)\s+(-?\d+(?:\.\d+)?)\s*([^()]*?)\s*\(\s*limit\s+(-?\d+(?:\.\d+)?)[^)]*\)\s*\.?$/i);
    if (!m) return { text, label: text, value: null, unit: "", limit: null };
    return { text, label: m[1].trim(), value: m[2], unit: m[3].trim(), limit: m[4] };
  });
}

/** Our note on the absolute limits, from clinical_rules.json. */
export function bandLimitsNote(): string | null {
  const note = (RULES as unknown as { band_limits?: { note?: unknown } }).band_limits?.note;
  return typeof note === "string" && note ? note : null;
}

/** The second half of the note: whose limits these are and why they sit where they do. */
export function bandLimitsShortNote(): string {
  const note = bandLimitsNote();
  const m = note?.match(/Our limits?,[^]*$/);
  return m ? m[0] : "Our limit, set below the awake Maternal Early Warning Criteria because these are sleeping averages.";
}

// ---------------------------------------------------------------- persistent single signal

export interface PersistentSingle {
  /** nights running, when the artifact says so */
  nights: number | null;
  /** the signal that has been off, when it can be matched to a tile */
  signal: SignalResult | null;
  texts: string[];
}

/** The same single signal clearly off for 3 or more nights running: a quiet watch. Reads
 * `result.persistent_single`; falls back to the engine's own reason sentence. */
export function persistentSingle(r: NightResult | null | undefined): PersistentSingle | null {
  if (!r) return null;
  const texts = strList((r as unknown as { persistent_single?: unknown }).persistent_single);
  const reason = r.level_reason ?? "";
  const fromReason = /one signal\b[^.]*\bfor\s+\d+\s+nights?\s+running/i.test(reason);
  if (!texts.length && !fromReason) return null;
  const hay = [...texts, fromReason ? reason : ""].join(" ").toLowerCase();
  const n = hay.match(/(\d+)\s*\+?\s+nights?/);
  const signals = Array.isArray(r.signals) ? r.signals : [];
  const signal =
    signals.find((s) => s.label && hay.includes(s.label.toLowerCase())) ??
    signals.find((s) => texts.some((x) => x === s.key)) ??
    signals.filter((s) => s.direction === "worse").sort((a, b) => Math.abs(b.z) - Math.abs(a.z))[0] ??
    null;
  return { nights: n ? Number(n[1]) : null, signal, texts };
}

export function persistentTitle(p: PersistentSingle): string {
  return p.nights ? `One signal, off for ${p.nights} nights` : "One signal, off for several nights";
}

// ---------------------------------------------------------------- prospective drift, red/IR ratio

export interface Prospective {
  drift: number;
  positive: boolean;
  n: number | null;
}

/** Drift computed with EARLIER nights only (what a live system has). Null when it needs more nights. */
export function prospective(night: Night | null | undefined): Prospective | null {
  const p = (night?.pulse_drift_detail as unknown as { prospective?: { drift?: unknown; positive?: unknown; n_baseline_nights?: unknown } | null } | null | undefined)?.prospective;
  if (!p || typeof p.drift !== "number" || !Number.isFinite(p.drift)) return null;
  return { drift: p.drift, positive: Boolean(p.positive), n: typeof p.n_baseline_nights === "number" ? p.n_baseline_nights : null };
}

export function hasProspective(nights: Night[]): boolean {
  return nights.some((n) => prospective(n) !== null);
}

/** Red/IR ratio of ratios R from our own raw-PPG pipeline. Uncalibrated; not SpO2. */
export function rRatio(night: Night | null | undefined): number | null {
  const v = (night?.raw_ppg as unknown as { r_ratio?: unknown } | null | undefined)?.r_ratio;
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

// ---------------------------------------------------------------- extra vignette lines

const VIGNETTE_LABEL: Record<string, string> = {
  medications: "Medications",
  blood_loss_at_delivery: "Blood loss at delivery",
  hemoglobin_at_discharge: "Hemoglobin at discharge",
  home_cuff: "Home cuff",
};

const KNOWN_VIGNETTE = new Set(["age", "delivery", "feeding", "risk_factors", "summary", "next_scheduled_contact"]);

/** Any further lines the artifact's vignette carries (medications, blood loss, hemoglobin, cuff...).
 * Only what is in the artifact; nothing is invented here. */
export function vignetteExtras(v: unknown): { label: string; value: string }[] {
  if (!v || typeof v !== "object") return [];
  const out: { label: string; value: string }[] = [];
  for (const [k, raw] of Object.entries(v as Record<string, unknown>)) {
    if (KNOWN_VIGNETTE.has(k) || raw === null || raw === undefined) continue;
    const value = Array.isArray(raw) ? strList(raw).join("; ") : typeof raw === "string" || typeof raw === "number" ? String(raw) : "";
    if (!value) continue;
    const label = VIGNETTE_LABEL[k] ?? k.replace(/_/g, " ");
    out.push({ label: label.charAt(0).toUpperCase() + label.slice(1), value });
  }
  return out;
}

// ---------------------------------------------------------------- routing history

const URG: Record<string, number> = { same_day: 1, now: 2 };
const rank = (u: Urgency) => (u ? (URG[u] ?? 0) : 0);

export function urgencyShort(u: Urgency): string {
  return u === "now" ? "call-now" : "same-day";
}

const ORDINAL = ["first", "second", "third", "fourth", "fifth"];

/** What in a group of same-time responses caused a routing change, in plain words. */
export function routeCause(responses: Response[], cuffIndex: number, route?: string | null): string {
  const last = responses[responses.length - 1];
  if (!last) return "";
  if (last.type === "cuff") return `on the ${ORDINAL[cuffIndex - 1] ?? `${cuffIndex}th`} reading`;
  if (/^(low )?temperature/i.test(route ?? "")) return "on her thermometer reading";
  return "on her symptoms";
}

export interface RouteStep {
  t: number;
  urgency: Urgency;
  cause: string;
}

export interface RouteHistory {
  /** when she first became routed in this episode */
  first: RouteStep;
  /** when the CURRENT urgency was reached (same as `first` when it never changed) */
  current: RouteStep;
  steppedUp: boolean;
}

/** Re-runs stateAt at each of her response times in the current episode. */
export function routeHistory(p: PatientIndex, state: PatientState, t: number, live: LiveEvent[]): RouteHistory | null {
  if (state.status !== "routed" || !state.episode) return null;
  const lv = live.filter((r): r is Response => !r.type.startsWith("care_") && r.t <= t);
  const list = (lv.length ? lv : (p.scripted ?? []).filter((r) => r.t <= t)).filter((r) => r.t >= state.episode!.start_t).sort((a, b) => a.t - b.t);
  let first: RouteStep | null = null;
  let current: RouteStep | null = null;
  let cuffN = 0;
  for (let i = 0; i < list.length; ) {
    let j = i;
    while (j < list.length && list[j].t === list[i].t) j++;
    const group = list.slice(i, j);
    cuffN += group.filter((r) => r.type === "cuff").length;
    const st = stateAt(p, group[0].t, live);
    if (st.status === "routed") {
      const step: RouteStep = { t: group[0].t, urgency: st.urgency, cause: routeCause(group, cuffN, st.route) };
      if (!first) first = step;
      if (!current || rank(st.urgency) !== rank(current.urgency)) current = step;
    } else {
      first = null;
      current = null;
    }
    i = j;
  }
  if (!first || !current) return null;
  return { first, current, steppedUp: current.t !== first.t && rank(current.urgency) > rank(first.urgency) };
}

/** "Routed same-day 7:50 AM on her symptoms" */
export function routedLine(s: RouteStep): string {
  return `Routed ${urgencyShort(s.urgency)} ${fmtTime(s.t)} ${s.cause}`.trim();
}

/** "Stepped up to call-now 8:09 AM on the second reading" */
export function steppedLine(s: RouteStep): string {
  return `Stepped up to ${urgencyShort(s.urgency)} ${fmtTime(s.t)} ${s.cause}`.trim();
}

/** "30 min", "2 h 5 min" */
export function fmtInterval(ms: number): string {
  const min = Math.max(0, Math.round(ms / 60000));
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** "Acknowledged 30 min after routing" (and, after a step-up, how long after the step-up). */
export function ackIntervalLine(h: RouteHistory | null, ackT: number | null): string | null {
  if (!h || ackT === null || ackT < h.first.t) return null;
  const base = `Acknowledged ${fmtInterval(ackT - h.first.t)} after ${h.steppedUp ? "first routing" : "routing"}`;
  return h.steppedUp && ackT >= h.current.t ? `${base}, ${fmtInterval(ackT - h.current.t)} after the step-up to ${urgencyShort(h.current.urgency)}` : base;
}

// ---------------------------------------------------------------- wavelength agreement

export interface WavelengthAgreement {
  agree: number;
  checked: number;
  pct: number;
  spread: number | null;
}

/** Share of still overnight bursts where heart rate from green, red and infrared, each processed
 * on its own, agrees within 2 bpm. Real raw PPG only; null when the artifact has none. */
export function wavelengthAgreement(night: Night | null | undefined): WavelengthAgreement | null {
  const w = (night as unknown as { wavelength_agreement?: { agree?: unknown; checked?: unknown; share?: unknown; median_spread_bpm?: unknown } | null } | null | undefined)?.wavelength_agreement;
  if (!w || typeof w.agree !== "number" || typeof w.checked !== "number" || w.checked <= 0) return null;
  const share = typeof w.share === "number" ? w.share : w.agree / w.checked;
  return { agree: w.agree, checked: w.checked, pct: Math.round(share * 100), spread: typeof w.median_spread_bpm === "number" ? w.median_spread_bpm : null };
}

// ---------------------------------------------------------------- raw-signal trust (agreement AND pulse size)

export interface RawTrust {
  trusted: boolean;
  weakPulse: boolean;
  /** median pulse size on this night's still bursts, percent of raw counts */
  pulsePct: number | null;
  /** the wearer's own median pulse size across nights */
  ownPct: number | null;
  floorPct: number | null;
  trustedBursts: number | null;
  checked: number | null;
}

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** `night.raw_trust` from the engine: trusted needs the three wavelengths to agree AND a pulse that
 * is not far below the wearer's own usual size. Null when the artifact has no trust result. */
export function rawTrust(night: Night | null | undefined): RawTrust | null {
  const n = night as unknown as { raw_trust?: Record<string, unknown> | null; pulse_untrusted?: unknown } | null | undefined;
  const r = n?.raw_trust;
  if (!r || typeof r !== "object") {
    return n?.pulse_untrusted === true ? { trusted: false, weakPulse: false, pulsePct: null, ownPct: null, floorPct: null, trustedBursts: null, checked: null } : null;
  }
  return {
    trusted: r.trusted !== false && n?.pulse_untrusted !== true,
    weakPulse: r.weak_pulse === true,
    pulsePct: num(r.median_pulse_pct),
    ownPct: num(r.own_median_pulse_pct),
    floorPct: num(r.pulse_floor_pct),
    trustedBursts: num(r.trusted_bursts),
    checked: num(r.bursts_checked),
  };
}

/** The engine dropped this night's pulse-shape drift because the raw signal was not trusted. */
export function pulseUntrusted(night: Night | null | undefined): boolean {
  const t = rawTrust(night);
  return t !== null && !t.trusted;
}

export const UNTRUSTED_DRIFT = "Not computed: raw signal untrusted";

const pct = (v: number) => `${v.toFixed(2)}%`;

/** "weak pulse 0.11% against her usual 0.54%: the band was probably loose" (or a plain fallback). */
export function untrustedReason(t: RawTrust): string {
  if (t.pulsePct !== null && t.ownPct !== null && (t.weakPulse || (t.floorPct !== null && t.pulsePct < t.floorPct))) {
    return `weak pulse ${pct(t.pulsePct)} against her usual ${pct(t.ownPct)}: the band was probably loose`;
  }
  if (t.trustedBursts !== null && t.checked !== null) return `only ${t.trustedBursts} of ${t.checked} still bursts passed both checks`;
  return "the raw signal did not pass the trust checks";
}

/** One sentence for the trust badge, from agreement and pulse size together. */
export function trustSentence(night: Night | null | undefined): { trusted: boolean; text: string } | null {
  const t = rawTrust(night);
  const w = wavelengthAgreement(night);
  if (!t) return null;
  if (!t.trusted) return { trusted: false, text: `${untrustedReason(t)}. No pulse-shape drift is computed for this night.` };
  const parts: string[] = [];
  if (w) parts.push(`3 wavelengths agree on ${w.agree} of ${w.checked} still bursts`);
  if (t.pulsePct !== null) parts.push(`pulse size ${pct(t.pulsePct)}${t.ownPct !== null ? ` (her usual ${pct(t.ownPct)})` : ""}`);
  return { trusted: true, text: parts.join("; ") || "the raw signal passed both checks" };
}

// ---------------------------------------------------------------- absolute limits, stated once

/** "Absolute limits on any single night: sleeping heart rate 110 bpm, breathing rate 26. Our limits, ..." */
export function bandLimitsLine(): string | null {
  const b = (RULES as unknown as { band_limits?: { sleeping_hr_bpm?: unknown; sleeping_resp_brpm?: unknown } }).band_limits;
  const hr = num(b?.sleeping_hr_bpm);
  const resp = num(b?.sleeping_resp_brpm);
  if (hr === null && resp === null) return null;
  const parts = [hr !== null ? `sleeping heart rate ${hr} bpm` : "", resp !== null ? `breathing rate ${resp}` : ""].filter(Boolean);
  return `Absolute limits on any single night: ${parts.join(", ")}. Our limits, below the awake Maternal Early Warning Criteria.`;
}

// ---------------------------------------------------------------- one-tap answer, care-team outreach

export const QUICK_ROUGH_NIGHT = "She answered with one tap: rough night, I'm fine (no symptom questions answered)";

/** The line for a one-tap answer; null when she answered the questions. */
export function quickLine(quick: string | null | undefined): string | null {
  if (!quick) return null;
  return quick === "rough_night" ? QUICK_ROUGH_NIGHT : `She answered with one tap: ${quick.replace(/_/g, " ")} (no symptom questions answered)`;
}

/** What the nurse recorded, lower-cased for the middle of a sentence: "left a message". */
export function outreachWhat(text: string | null | undefined): string {
  const s = (text ?? "").trim().replace(/\.$/, "");
  return s ? s.charAt(0).toLowerCase() + s.slice(1) : "no detail recorded";
}
