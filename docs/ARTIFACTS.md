# Artifacts and web contract

The Python pipeline (`python -m herbaseline.build`, run from `engine/`) writes JSON into `web/public/artifacts/`. The web app reads only these files, so it runs offline. All times are epoch milliseconds UTC; display them in Central time (`tz_offset_min: -360`).

## Files

| File | What |
|---|---|
| `index.json` | Ward index: demo clock range, every patient's meta, level timeline, scripted responses, care events, key moments |
| `patients/<id>.json` | Full patient: everything in the index entry plus `nights`, `trace`, `simulation` |
| `clinical_rules.json` | Thresholds and check-in question sets. Shared with the Python engine |
| `state_vectors.json` | `[{id, t, level, status, urgency}]`: reference outputs of the Python `state_at`. The TypeScript port must reproduce every row |
| `pulse_model.json` | Pulse-shape screen model card: training data, features, cross-validation, band application, limits |
| `ppg_snippets.json` | Raw PPG snippets with detected beats, and beat templates |
| `sensorbio_usage.json` | Sensor Bio endpoints called, call counts, last sync, coverage per pseudonymized member |
| `engine_stats.json` | Measured false-alarm and detection numbers: healthy simulations, simulated conditions, real bands |
| `sensitivity.json` | The engine re-run at six thresholds (real, healthy-simulated, conditions): the Quiet page dial |
| `daytime_ppg.json` | Real daytime heart rate and pulse amplitude from green PPG bursts, and the fast-pattern rule run on them |

## index.json

```
{
  version, product, generated_at, tz_offset_min,
  demo: { start, end, default },          // ms; the demo clock range and where it starts
  pulse_threshold,                        // threshold on personal pulse-shape drift (z-like score) for a positive night
  simulation_variability,                 // night-to-night spread measured on the real wearer, used by the simulator
  raw_validation: { n_nights, heart_rate: {n, mean_abs_diff_bpm, mean_diff_bpm, spearman, note}, oxygen: {n, spearman, note}, pairs: [...] } | null,
  patients: [PatientIndex]
}
```

`PatientIndex`:

```
{
  id: "S-01" | "R-01" ...,  display: "Patient S-01",
  source: "simulated" | "real",
  tag: "Simulated" | "Real band data",   // MUST be visible on every card and detail page
  tag_detail: string,
  story: string,
  condition: "infection" | "hypertensive" | "hemorrhage" | "heart_failure" | null,
  delivered: "YYYY-MM-DD" | null,        // days postpartum = floor((clock - delivered) / day); null for real bands (not postpartum patients)
  vignette: { age, delivery, feeding, risk_factors: string[], summary, next_scheduled_contact?: { date, what } } | null,
  signals_available: ["hr","hrv","resp","spo2","temp"],
  timeline: [TimelineEntry],              // sorted by t
  scripted: [Response],                   // what the simulated mother answers, and when
  care: [CareEvent],
  key_moments: [{ label, t }],            // "jump to key moment" buttons
  last_data_t
}
```

`TimelineEntry` (one per night at wake + 20 min, plus intraday flags):

```
{ t, kind: "night" | "intraday", date, level: 0|1|2, score: 0..100,
  grade: "none" | "single" | "mild" | "strong" | "unscored",
  checkin_kind: "infection" | "hypertensive" | "hemorrhage" | "heart_failure" | "general" | null,
  reason, headline, detail, pattern, resolved, intraday? }
```

Signals alone never go above level 2. Level 3 only comes from responses (see State).

`Response`: `{ t, type: "checkin", kind, answers: { [question_id]: boolean } }` or `{ t, type: "cuff", systolic, diastolic, heart_rate? }`.

`CareEvent`: `{ t, type: "care_ack" | "care_note" | "care_resolved", text }`.

## patients/<id>.json

Index fields plus:

```
nights: [{
  date, t, start_ms, end_ms, start_local, end_local, hours, asleep_hours, fragmentation,
  sleep_stretches?, longest_stretch_hours?,   // simulated: stretches of unbroken sleep
  pooled_sessions?, pooled_asleep_hours?,     // real: sleep sessions pooled into this night
  sensorbio_scores?: { recovery?, sleep?, activity? },   // Sensor Bio's own scores from /v1/scores
  hr, resting_hr, hrv, resp, temp?, spo2?, pulse_amp?, pulse_drift?, pulse_screen_positive?, steps?,
  pulse_drift_detail?: { n_baseline_nights, baseline, features: [{ feature, value, usual, z, toward_higher_bp, weight }] },   // real wearer only
  pulse_ood?,                             // real wrist data: the pulse-shape screen abstained (outside training distribution)
  raw_ppg?: { channel, n_clean_beats, hr_bpm, r_ratio, relative_oxygen_index, screen_probability_raw, abstained },
  late_workout?, sources: { [signal]: string },
  result: {
    grade, score, level, level_name, level_reason, headline, detail, rule,
    signals: [{ key, label, unit, value, usual_low, usual_high, baseline_median, z, direction: "worse"|"better"|"usual", delta, text, word }],
    moved: [signal keys], confidence: { value, label: "high"|"medium"|"low", reasons: [] },
    pattern, pattern_text, pattern_evidence: [], checkin_kind,
    baseline: { [signal]: { median, low, high, n } }, baseline_mode: "causal" | "loo", streak, resolved, downgraded_from
  }
}],
trace: [{ t, hr?, temp?, resp?, hrv?, amp?, steps? }],   // 15 min steps (60 min for background real bands)
trace_step_min,
simulation?: { seed, seeds_tried, seed_note, baseline, condition, onset, effects_at_full_severity, shape_source, variability_source }
```

`z` is signed so that positive always means worse. `grade: "single"` nights are the "quiet by design" nights: one signal moved alone and was ignored.

## State at a clock time

Reference: `engine/herbaseline/state.py` (`state_at(patient, t, live)`), which calls `apply_responses` in `engine/herbaseline/engine/levels.py` and the rules in `engine/herbaseline/engine/rules.py`. Port these three to TypeScript exactly.

```
state_at(patient, t, live?) -> {
  level: 0|1|2|3,
  status: "quiet" | "watch" | "checkin" | "reassured" | "routed" | "under_care",
  urgency: null | "same_day" | "now",
  route, criterion,            // plain-language routing line and the clinical criterion it came from
  entry_t, score,
  episode: { kind, start_t } | null,
  prompt: { kind, since_t } | null,     // the mother's app should show this check-in now
  answers, cuff: [], acknowledged_t
}
```

- `live` is the list of responses entered in the app during the demo (same shape as `scripted`, with `t` set to the demo clock when entered). When an episode has any live response, live replaces the script for that episode.
- `live` may also carry care events clicked in the clinician view: `{ t, type: "care_ack", text }`. They are merged into the care list and set `acknowledged_t`.
- The state also returns `emergency_first` (true when the matched routing rule says emergency services come before the care line).
- Level names: 0 Quiet, 1 Watch (clinician only, mother not alerted), 2 Check-in (mother's app asks), 3 Contact care team.

## Web lib contract (web/lib)

- `types.ts`: types for everything above.
- `data.ts`: `loadIndex()`, `loadPatient(id)`, `loadRules()`, `loadPulseModel()`, `loadSnippets()`, `loadUsage()`: fetch from `/artifacts/...`, cached in memory.
- `rules.ts`: `evaluateBp(readings)`, `shockIndex(hr, systolic)`, `evaluateCheckin(kind, answers)`, `applyResponses(level, kind, answers, cuff, heartRate)`.
- `state.ts`: `stateAt(patient, t, live)`.
- `clock.ts`: demo clock store shared by both views and across tabs (localStorage + BroadcastChannel): `useClock()` gives `{ t, setT, playing, play, pause, speed }`; `useLive(patientId)` gives live events plus `addCheckin`, `addCuff`, `addCareAck`, `reset`; `liveResponses(events)` filters to her answers and cuff readings.
- `format.ts`: Central-time date formatting, days postpartum, level names and colors.
