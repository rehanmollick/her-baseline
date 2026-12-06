// Types for the JSON artifacts in /public/artifacts (see docs/ARTIFACTS.md).
// All times are epoch milliseconds UTC.

export type Level = 0 | 1 | 2 | 3;
export type Urgency = null | "same_day" | "now";
export type Status = "quiet" | "watch" | "checkin" | "reassured" | "routed" | "under_care";
export type CheckinKind = "infection" | "hypertensive" | "hemorrhage" | "heart_failure" | "general";
export type Condition = "infection" | "hypertensive" | "hemorrhage" | "heart_failure";
export type Grade = "none" | "single" | "mild" | "strong" | "unscored";
export type SignalKey = "hr" | "hrv" | "resp" | "spo2" | "temp";
export type Answers = Record<string, boolean>;

export interface IntradayInfo {
  t: number;
  hr_rise_bpm?: number;
  amp_drop_pct?: number;
  temp_rise?: number;
  hours?: number;
  hr_now?: number;
  hr_usual?: number;
}

export interface TimelineEntry {
  t: number;
  kind: "night" | "intraday";
  date: string;
  level: 0 | 1 | 2;
  score: number;
  grade: Grade;
  checkin_kind: CheckinKind | null;
  reason: string;
  headline: string;
  detail: string;
  pattern: string | null;
  resolved: boolean;
  intraday?: IntradayInfo;
}

export interface CheckinResponse {
  t: number;
  type: "checkin";
  kind: CheckinKind;
  answers: Answers;
  /** Optional thermometer reading she typed in, in degrees Celsius. */
  temperature_c?: number | null;
  /** A one-tap answer in her own words, e.g. "rough_night": context for the nurse; routes like all-no. */
  quick?: string | null;
}

export interface CuffResponse {
  t: number;
  type: "cuff";
  systolic: number;
  diastolic: number;
  heart_rate?: number | null;
}

export type Response = CheckinResponse | CuffResponse;

/** A care-team event entered live in the clinician view (e.g. the Acknowledge button). Stored in
 * the same live list as responses so it syncs across tabs; stateAt separates them. */
export interface LiveCareEvent {
  t: number;
  /** care_partner: someone she sent the hand-off to reports having made the call. Display only;
   * it never changes a level or stands in for the care team's acknowledgement. */
  /** care_noanswer: she tapped "No one picked up" after calling the care line. Display only. */
  type: "care_ack" | "care_resolved" | "care_outreach" | "care_partner" | "care_noanswer";
  text: string;
}

/** Her everyday use of the app, outside any check-in: how she feels today, a blood pressure
 *  reading she logs on her own, a message to her care team. Never part of a check-in's answers. */
export interface DailyEvent {
  t: number;
  type: "mood" | "bp_log" | "her_message";
  /** mood: 1 (rough) to 5 (great) */
  value?: number;
  systolic?: number;
  diastolic?: number;
  text?: string;
}

/** What the live list may contain: her responses, live care events and her everyday events. */
export type LiveEvent = Response | LiveCareEvent | DailyEvent;

export function isResponse(r: { type: string }): r is Response {
  return r.type === "checkin" || r.type === "cuff";
}

export function isDailyEvent(r: { type: string }): r is DailyEvent {
  return r.type === "mood" || r.type === "bp_log" || r.type === "her_message";
}

export function isCareEvent(r: { type: string }): r is LiveCareEvent {
  return r.type.startsWith("care_");
}

export interface CareEvent {
  t: number;
  type: "care_ack" | "care_note" | "care_resolved" | "care_outreach" | "care_partner" | "care_noanswer";
  text: string;
}

export interface KeyMoment {
  label: string;
  t: number;
}

export interface Vignette {
  age: number;
  delivery: string;
  feeding: string;
  risk_factors: string[];
  summary: string;
  next_scheduled_contact?: { date: string; what: string } | null;
}

export interface PatientIndex {
  id: string;
  display: string;
  source: "simulated" | "real";
  tag: "Simulated" | "Real band data";
  tag_detail: string;
  story: string;
  condition: Condition | null;
  delivered: string | null;
  vignette: Vignette | null;
  signals_available: SignalKey[];
  timeline: TimelineEntry[];
  scripted: Response[];
  care: CareEvent[];
  key_moments: KeyMoment[];
  last_data_t: number;
}

export interface SignalResult {
  key: SignalKey | string;
  label: string;
  unit: string;
  value: number;
  usual_low: number;
  usual_high: number;
  baseline_median: number;
  z: number;
  direction: "worse" | "better" | "usual";
  delta: number;
  text: string;
  word: string;
}

export interface BaselineBand {
  median: number;
  low: number;
  high: number;
  n: number;
}

export interface NightResult {
  grade: Grade;
  score: number;
  level: 0 | 1 | 2;
  level_name: string;
  level_reason: string;
  headline: string;
  detail: string;
  rule: string | null;
  signals: SignalResult[];
  moved: string[];
  confidence: { value: number; label: "high" | "medium" | "low"; reasons: string[] };
  pattern: string | null;
  pattern_text: string | null;
  pattern_evidence: string[];
  checkin_kind: CheckinKind | null;
  baseline: Record<string, BaselineBand>;
  baseline_mode: "causal" | "loo";
  streak: number;
  resolved: boolean;
  downgraded_from: string | null;
  /** One signal clearly off, alone, for three nights running. */
  persistent_single?: string[] | null;
  hard_limit?: string[] | null;
}

export interface Night {
  date: string;
  t: number;
  start_ms: number;
  end_ms: number;
  start_local: string;
  end_local: string;
  hours: number;
  asleep_hours: number;
  fragmentation: number;
  /** Separate sleep stretches in the night (fragmented postpartum sleep). */
  sleep_stretches?: number | null;
  /** Length of the longest unbroken stretch, hours. This is the stretch the engine scores. */
  longest_stretch_hours?: number | null;
  hr: number | null;
  resting_hr?: number | null;
  hrv: number | null;
  resp: number | null;
  temp?: number | null;
  spo2?: number | null;
  pulse_amp?: number | null;
  /** Personal pulse-shape drift: z-like score against her own pulse-shape baseline. */
  pulse_drift?: number | null;
  pulse_drift_detail?: {
    n_baseline_nights: number;
    baseline: string;
    features: { feature: string; value: number; usual: number; z: number; toward_higher_bp: boolean; weight: number }[];
    /** The same drift against EARLIER nights only (what a live system could compute); null until enough earlier nights exist. */
    prospective?: { drift: number; positive: boolean; n_baseline_nights: number } | null;
  } | null;
  pulse_ood?: boolean;
  /** Sensor Bio's own daily scores from /v1/scores (real bands only). */
  sensorbio_scores?: { recovery?: number; sleep?: number; activity?: number } | null;
  raw_ppg?: { channel?: string; n_clean_beats?: number; hr_bpm?: number | null; r_ratio?: number | null; abstained?: boolean } | null;
  pulse_screen_positive?: boolean | null;
  /** Still bursts that night where green, red and infrared gave the same heart rate (team wearer only). */
  wavelength_agreement?: { agree: number; checked: number; share: number; median_spread_bpm?: number | null } | null;
  steps?: number | null;
  late_workout?: boolean;
  sources: Record<string, string>;
  result: NightResult;
}

export interface TracePoint {
  t: number;
  hr?: number | null;
  temp?: number | null;
  resp?: number | null;
  hrv?: number | null;
  amp?: number | null;
  steps?: number | null;
}

export interface Simulation {
  seed: number;
  seeds_tried?: number;
  seed_note?: string;
  baseline?: Record<string, number>;
  condition?: string;
  onset?: string;
  effects_at_full_severity?: Record<string, number>;
  shape_source?: string;
  variability_source?: string;
}

export interface Patient extends PatientIndex {
  nights: Night[];
  trace: TracePoint[];
  trace_step_min: number;
  simulation?: Simulation;
}

export interface WardIndex {
  version: number;
  product: string;
  generated_at: string;
  tz_offset_min: number;
  demo: { start: number; end: number; default: number };
  pulse_threshold: number;
  simulation_variability?: Record<string, number>;
  raw_validation?: RawValidation;
  recovery_agreement?: {
    n_nights: number;
    spearman: number | null;
    /** One Spearman coefficient per person, sorted, and their median. */
    within_person_spearman?: number[];
    within_person_median?: number | null;
    median_recovery_by_level: Record<string, { nights: number; median_recovery: number }>;
    note: string;
  } | null;
  patients: PatientIndex[];
}

// ---- clinical_rules.json ----

export interface BpThreshold {
  systolic: number;
  diastolic?: number;
  level: number;
  urgency: Urgency;
  criterion: string;
}

export interface CheckinQuestion {
  id: string;
  text: string;
  group: string;
}

export interface CheckinRoutingRule {
  when_any_group: string[];
  level: number;
  urgency: Urgency;
  route: string;
  criterion: string;
  /** Emergency services come first on her phone (911 before the care-team line). */
  emergency_first?: boolean;
}

export interface CheckinSpec {
  title: string;
  why: string;
  questions: CheckinQuestion[];
  needs_cuff?: boolean;
  routing: CheckinRoutingRule[];
  none: { level: number; route: string };
}

export interface ClinicalRules {
  version: number;
  note: string;
  blood_pressure: {
    same_day: BpThreshold & { diastolic: number };
    urgent: BpThreshold & { diastolic: number };
    low: BpThreshold;
    readings_required: number;
    minutes_between: number;
  };
  shock_index: {
    flag: { value: number; level: number; urgency: Urgency; criterion: string };
    urgent: { value: number; level: number; urgency: Urgency; criterion: string };
  };
  maternal_early_warning: Record<string, string | number>;
  checkins: Record<CheckinKind, CheckinSpec>;
  /** Thermometer tiers for the infection check-in. */
  temperature?: { same_day_c: number; now_c: number; low_c: number; level?: number; note?: string };
  /** Symptoms and readings judged together: either alone routes the same day, both together route now. */
  combinations?: {
    kind: CheckinKind;
    when_any_group: string[];
    any_reading_at_or_above: { systolic: number; diastolic: number };
    level: number;
    urgency: Urgency;
    route: string;
    criterion: string;
  }[];
  /** Absolute limits on one night, whatever her baseline: a check-in on their own. */
  band_limits?: { sleeping_hr_bpm?: number; sleeping_resp_brpm?: number; note?: string };
}

// ---- sensitivity.json ----

export interface SensitivityRow {
  z_clear: number;
  shipped: boolean;
  real: { nights: number; watch: number; checkin: number; people?: number };
  healthy_simulated: {
    nights: number;
    watch: number;
    checkin: number;
    checkin_rate_per_night?: number;
    patients?: number;
    simulated_healthy_patients?: number;
    single_signal_nights_ignored?: number;
    patients_with_any_false_checkin?: number;
  };
  conditions: { condition: string; runs: number; reached_checkin: number; median_hours_to_checkin: number | null }[];
}

export interface SensitivitySweep {
  generated_at?: string;
  what: string;
  note: string;
  healthy_simulated_patients?: number;
  rows: SensitivityRow[];
}

// ---- rule outcomes ----

export interface RuleOutcome {
  level: number | null;
  urgency: Urgency;
  route?: string | null;
  criterion: string | null;
  value?: number;
  positive?: string[];
  emergency_first?: boolean;
}

export interface ResponseOutcome {
  level: number;
  urgency: Urgency;
  route: string | null;
  criterion: string | null;
  status: "none" | "waiting" | "routed" | "reassured";
  value?: number;
  positive?: string[];
  emergency_first?: boolean;
}

export interface CuffReading {
  systolic: number;
  diastolic: number;
}

// ---- state at a clock time ----

export interface PatientState {
  level: Level;
  status: Status;
  urgency: Urgency;
  route: string | null;
  criterion: string | null;
  entry_t: number | null;
  score: number;
  episode: { kind: CheckinKind; start_t: number } | null;
  prompt: { kind: CheckinKind; since_t: number } | null;
  answers: Answers | null;
  cuff: CuffResponse[];
  acknowledged_t: number | null;
  /** True only when routed and the matched rule says emergency services come first. */
  emergency_first: boolean;
  /** The care team reaching out about an unanswered check-in (recorded live in the clinician view). */
  outreach?: { t: number; text?: string | null } | null;
  /** Her one-tap answer for this episode, if she used it (e.g. "rough_night"). */
  quick?: string | null;
  /** Thermometer reading she typed in during the check-in, if any (degrees Celsius). */
  temperature_c?: number | null;
  /** The episode started from a blood pressure reading she logged on her own. */
  self_logged?: boolean;
}

export interface StateVector {
  id: string;
  t: number;
  level: number;
  status: Status;
  urgency: Urgency;
}

// ---- ppg_snippets.json ----

export interface PpgSnippet {
  date: string;
  note?: string;
  start_local?: string;
  fs: number;
  channel?: string;
  raw?: number[];
  filtered?: number[];
  filtered_note?: string;
  beat_peaks?: number[];
  beat_feet?: number[];
  hr_bpm?: number;
  red?: number[];
  ir?: number[];
  green?: number[];
}

export interface BeatTemplate {
  label?: string;
  channel?: string;
  n_beats?: number;
  n_subjects?: number;
  points: number[];
}

export interface PpgSnippets {
  generated_at?: string;
  note?: string;
  templates?: {
    note?: string;
    band_nights?: Record<string, BeatTemplate>;
    ppg_bp_normal?: BeatTemplate;
    ppg_bp_hypertension?: BeatTemplate;
  };
  // patient id -> snippets (e.g. "R-01")
  [patientId: string]: unknown;
}

// ---- sensorbio_usage.json ----

export interface UsageCoverageRow {
  patient: string;
  sleep_sessions?: number;
  main_nights?: number;
  nights_with_hr_hrv_resp?: number;
  first_night?: string;
  last_night?: string;
  median_hours?: number;
  [k: string]: unknown;
}

export interface SensorBioUsage {
  endpoints?: Record<string, { calls: number; bytes?: number }>;
  last_sync?: string;
  http_version?: string;
  coverage?: {
    members?: number;
    date_range?: string[];
    members_with_5_plus_nights?: number;
    rows?: UsageCoverageRow[];
  };
}

// ---- pulse_model.json (read defensively; everything optional) ----

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type PulseModel = Record<string, any>;

// ---- engine_stats.json (read defensively) ----

export interface EngineStats {
  generated_at?: string;
  healthy_simulated?: {
    simulated_healthy_patients?: number;
    nights_scored?: number;
    single_signal_nights_ignored?: number;
    watch_nights?: number;
    checkin_nights?: number;
    watch_rate_per_night?: number;
    checkin_rate_per_night?: number;
    patients_with_any_false_checkin?: number;
    note?: string;
  };
  simulated_conditions?: {
    patient: string;
    condition: string;
    runs: number;
    reached_checkin: number;
    first_checkin_named_the_pattern: number;
    median_hours_from_onset_to_checkin: number;
    note?: string;
  }[];
  real_bands?: {
    people?: number;
    nights_scored?: number;
    quiet?: number;
    single_signal_ignored?: number;
    held_back_low_confidence?: number;
    watch?: number;
    checkin?: number;
    note?: string;
  };
}

export interface RawValidation {
  n_nights?: number;
  heart_rate?: {
    n?: number;
    mean_abs_diff_bpm?: number;
    mean_diff_bpm?: number;
    spearman?: number;
    /** The night our pipeline disagrees most with the API, with the IR pulse amplitude that night. */
    worst_night?: { date: string; diff_bpm: number; pulse_amplitude_pct?: number | null; median_pulse_amplitude_pct?: number | null } | null;
    mean_abs_diff_without_worst_bpm?: number;
    range_without_worst_bpm?: [number, number];
    note?: string;
  };
  oxygen?: { n?: number; spearman?: number; note?: string };
  pairs?: {
    date: string;
    raw_hr?: number | null;
    api_hr?: number | null;
    raw_oxygen_index?: number | null;
    /** Our uncalibrated red/IR ratio R (lower R goes with higher oxygen). */
    raw_r_ratio?: number | null;
    /** IR pulse amplitude as a percent of raw counts. */
    pulse_amplitude_pct?: number | null;
    api_spo2?: number | null;
  }[];
}
