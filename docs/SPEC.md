# Her Baseline: postpartum monitor on the Sensor Bio band

Build spec for Hack the Waveform (Sensor Bio x Silicon Hills Project). Product name is "Her Baseline" for now; keep it in one config constant so it can be renamed in one edit.

Hard deadline: feature freeze Sunday Dec 6, 10:00 AM Central. Submission Sunday 4:00 PM Central (Devpost text, team number, public GitHub repo link). Live pitch is 3 minutes plus 2 minutes of Q&A.

---

## 1. What we are building

A web app with two views on one engine:

1. **Mother's app** (phone-sized layout): today's status, gentle check-in prompts, blood pressure cuff entry, clear "who to contact and how soon" guidance.
2. **Clinician triage dashboard** (desktop layout): a ward of postpartum patients ranked by risk, with a per-patient detail page showing trends, the reason for each flag, check-in answers and cuff readings.

One-line pitch: it learns a new mother's own baseline, notices when her body drifts from it, asks her the right follow-up, and puts her in front of her doctor before she feels sick enough to call.

### Non-negotiable product rules

- **Flag and route, never diagnose.** UI copy says "your patterns have changed" and "this pattern can be associated with X; your care team should check". Never "you have X". Add a persistent small footer: "Not a medical device. Demonstration only."
- **Everything is labeled.** Every patient card and detail page carries a visible tag: `Real band data` or `Simulated`. Every chart of proxy-derived data says "proxy data" in its caption. No unlabeled synthetic data anywhere.
- **Staged escalation.** Level 0 quiet. Level 1 "watch": visible to clinician only, mother not alerted. Level 2 "check-in": mother's app asks targeted questions or a cuff reading. Level 3 "contact care team": both sides notified, urgency stated.
- **Privacy.** Other hackathon wearers' names and emails must never appear in the app, the repo, screenshots or the video. Map every real user_id to a stable pseudonym ("Patient R-07") at ingestion. Our own wearer is shown as "Patient R-01 (team wearer, real band data)".
- **No secrets or raw data in git.** `.env`, the raw export folder and any API response caches containing identifiers are gitignored from the first commit.

### Lead conditions (must be excellent)

- **Mastitis / infection pattern.** Engine sees: skin temp up, resting HR up, HRV down, breathing rate up versus personal baseline, sustained and rising over 24 to 72 hours. Level 2 check-in asks: breast pain, redness, a hard or warm spot, fever or chills, flu-like aches, also uterine and wound questions so the check-in separates sources. Positive answers route to the care team with "possible breast infection, same-day call recommended".
- **Preeclampsia.** A pulse-shape screen on raw PPG suggests elevated blood pressure, optionally with headache/vision/swelling symptoms. Level 2 asks for a cuff reading (two readings, a few minutes apart). Thresholds: systolic 140 or more or diastolic 90 or more routes to care team same day; systolic 160 or more or diastolic 110 or more is urgent, with "call now" copy. Postpartum preeclampsia can appear days to weeks after birth; say so in the detail view.

### Secondary (ward view only, lighter build)

- **Delayed hemorrhage.** Rules only: HR climbing with falling pulse amplitude; cuff prompt; shock index = HR / systolic; 0.9 or more is flagged, 1.0 or more urgent. Copy says "flags the pattern", never "predicts".
- **Heart failure trend.** Resting HR creeping up over 7 to 10 days, night breathing rate up, activity falling, SpO2 dips if available. Check-in asks breathlessness lying down, swelling, sudden weight gain.

### Roadmap page (static, in-app)

Mental health check-in (band picks the moment, Edinburgh Postnatal Depression Scale does the measuring, she sees results first and chooses to share; one disclosed exception for the self-harm item, which shows crisis resources and alerts the care team), continuous blood pressure on future bands, academic medical center validation, the postpartum dataset opportunity. Do not build mental health detection.

---

## 2. Judging, so every decision can be checked against it

- Creativity 35, SDK and biometric data use 25, working demo 20, polish 20.
- Kickoff also said: inventive, solves a real user problem, could improve or save lives, "a demo worth filming and posting".
- Judges are four Sensor Bio employees. Sensor Bio sells a white-label band, raw signals, SDK, API and a remote monitoring dashboard to researchers and companies. They are proudest of open raw multi-wavelength PPG. They publish validation studies, so assume scientific literacy.
- Implication: make Sensor Bio API usage and raw PPG usage visible in the product. Include a "How it uses Sensor Bio" panel (endpoints called, signals used, raw PPG pipeline). The app must not look like a reskin of their Remote Monitoring page; the engine and the reasons behind each flag are the star.

---

## 3. Data available

### 3.1 Local export of our wearer (read-only, never commit)

Path: `/Users/rehan/Downloads/SHP hackathon data/`

```
week1Raw/YYYYMMDD/{ppg.csv, imu.csv, bbi.csv, skin_temperature.csv}   Nov 20 to Nov 26
week2Raw/YYYYMMDD/{ppg.csv, imu.csv, skin_temperature.csv}            Nov 26 to Dec 1 (no bbi)
Week1ComputerMetrics/<user_id>/{activity,biometrics,daily_scores,sleep,spot_check,workout,workout_biometrics}/YYYYMMDD.csv
Week2ComputerMetrics/<user_id>/...
.env   (SENSORBIO_API_KEY, SENSORBIO_BASE_URL, SENSORBIO_WEARER_USER_ID)
```

Facts already verified:

- `ppg.csv`: `ts(ns),ppg_green,ppg_red,ppg_ir`, 50 Hz. Green all day in bursts (about 8 minutes per hour); continuous overnight and during recorded sessions. Red and IR present only overnight and during sessions (7 to 8 continuous hours per night). 30 to 65 MB per day.
- `imu.csv`: `ts(ns),accX,accY,accZ`, 50 Hz, about 4.2M rows and 200+ MB per day. Stream it; never load whole files into memory at once.
- `bbi.csv`: `ts(ns),bbiVal` (ms). Week 1 only.
- `skin_temperature.csv`: `ts(ns),temperature_degC`, one per minute.
- `sleep/*.csv`: header has 29 columns but the stage list columns contain unquoted commas. Parse by splitting each line on commas and taking the first 25 fields. Useful fields: start/end/onset/wake times, time in bed, awake/light/deep minutes, sleep_resting_heart_rate, sleep_avg_heart_rate, sleep_resting_hrv, sleep_avg_hrv, sleep_score, recovery_score. Missing values are `--`.
- `biometrics/*.csv`: `date,timestamp_ms,heart_rate(bpm),respiratory_rate(brpm),hrv(rmssd_ms)`.
- `daily_scores/*.csv`: sleep, recovery, activity scores (circadian is always empty).
- Nov 26 appears in both weeks (duplicate; dedupe). Nov 20 has only short naps.
- Dec 2 to 4 not exported; pull through the API if available, otherwise ignore.

Ground-truth nights the engine must reproduce (main sleep, keyed by sleep start):

| Sleep start | Context | Avg sleep HR | Resting HRV | Resp | Skin temp | Sensor Bio recovery | Expected engine output |
|---|---|---|---|---|---|---|---|
| typical | normal | 47 to 48 | about 90 | about 14.3 | about 34.2 C | varies | Level 0 |
| Nov 26 01:16 | a few drinks the evening of Nov 25 | 51 (highest) | 68 | 14.1 | 34.07 | 44 | Level 1 at most, labeled mild |
| Nov 29 01:09 | long drive, hard late workout, poor nutrition on Nov 28 | 50 | 53 (lowest) | 15.6 (highest) | 34.18 | 55 | Clear multi-signal flag (Level 1, strong) |

Also note Nov 30 02:42 (short late sleep, HRV 147, temp 34.67): treat as low-confidence due to short sleep; the engine should down-weight nights under 4.5 hours.

### 3.2 Sensor Bio REST API (required: SDK/API use is 25 points)

- Docs: https://developers.sensorbio.com/ (OpenAPI document downloadable there; fetch it first and generate a typed client from it).
- Base URL `https://api.sensorbio.com`. Header `Authorization: APIKey <key>`. **HTTP/2 only** (HTTP/1.x returns 464). In Python use `httpx[http2]`; in Node use `undici` or fetch on Node 18+.
- Org key reads every member via `user_id`. Server side only; never ship the key to the browser. All browser data goes through our own backend routes.
- Endpoints named in the docs: `/v1/user`, `/v1/organizations/users`, `/v1/organizations/users/ids`, `/v1/sleep`, `/v1/sleep/details/day`, `/v1/sleep/details/granular`, `/v1/biometrics` (requires `last-timestamp` + `limit`, watermark pagination, may return `links.next`), `/v1/scores`, `/v1/scores/recovery/details`, `/v1/steps`, `/v1/step/details`, `/v1/calorie/details`, `/v1/activities`, `/v1/device-info`, high-rate timeseries endpoints (marked legacy), async raw data export jobs with job-status polling. Timestamps are epoch ms UTC with `tz_offset_in_mins`. "No data" may be 204 or an empty 200; both are success.
- About 20 bands in the org; only 5 or 6 have solid multi-day history. First task: list members, measure coverage per user, pick the best ones for the real-band part of the ward.
- Cache API responses to a local gitignored folder so the app works offline during the demo. Provide `npm run sync` (or equivalent) to refresh.
- If the key fails, stop and notify the human; do not create a new key.

### 3.3 Proxy datasets (all public; download, cite in README and in-app Sources page)

- **PPG-BP** (Figshare, DOI 10.6084/m9.figshare.5459299): 219 subjects, 657 short fingertip PPG segments at 1 kHz, cuff BP, hypertension stage labels. Use: train the pulse-shape screen.
- **PhysioNet/CinC Challenge 2019 sepsis** (https://physionet.org/content/challenge-2019/1.0.0/): hourly HR, temp, resp, SpO2, BP for ICU patients with sepsis onset labels. Use: realistic deterioration trajectory shapes for the infection simulation.
- **VitalDB** (https://physionet.org/content/vitaldb/1.0.0/, `pip install vitaldb`): surgical cases with PPG, arterial pressure and estimated blood loss. Use: shape of HR and pulse amplitude change during bleeding for the hemorrhage replay. Optional; if it eats more than an hour, synthesize from published physiology and label it.
- Clinical rule sources: Maternal Early Warning Criteria (Mhyre 2014: HR under 50 or over 120, RR under 10 or over 30, SpO2 under 95, SBP under 90 or over 160, DBP over 100), UK national postnatal MEWS table (PMC11097818), postpartum shock index (rule of 1s), ACOG blood pressure thresholds.

If a download is blocked or slow, do not stall: build the synthetic generator first (section 5), wire real proxy data in later.

---

## 4. The engine

Write it as a small, testable library (pure functions, unit tests, no UI dependencies). Python is fine for the pipeline; expose results to the web app as JSON or via a thin API. Pick whichever keeps iteration fastest.

### 4.1 Nightly features (per person, per main sleep)

- `sleep_avg_hr`, `sleep_resting_hr`
- `hrv_rmssd` (resting and average)
- `resp_rate` (mean of overnight values)
- `skin_temp` (mean over the sleep window, plus deviation from personal mean)
- `spo2_estimate` from red/IR PPG ratio of ratios during still periods (use IMU to gate motion). Report as "relative oxygen index" unless calibration is credible; do not print clinical-looking SpO2 percentages from an uncalibrated formula without a caption.
- Pulse-shape features from overnight green or IR PPG (see 4.4)
- Sleep duration and fragmentation (for confidence weighting)
- Daytime: resting HR trend, step count, active minutes

### 4.2 Baseline and deviation

- Baseline = robust rolling statistics (median and MAD) over the previous 14 nights, minimum 5 nights; leave-one-out when scoring history.
- Per-signal robust z-score, signed so that "worse" is positive (HR up, HRV down, temp up, resp up, SpO2 down).
- **Multi-signal rule:** a night scores as a deviation only if at least 2 signals exceed |z| of about 1.5 in the adverse direction, or 3 exceed about 1.0. A single signal moving alone never raises the level. Tune so the three ground-truth rows in 3.1 come out right, and write those as regression tests.
- Composite score 0 to 100 plus an explanation object: which signals moved, by how much in real units ("sleeping heart rate 51, usually 47 to 48"). The UI shows the explanation in plain language.
- Persistence: Level 1 needs one deviating night; Level 2 needs deviation sustained or rising across 2 consecutive periods, or any clinical hard threshold; Level 3 comes from check-in answers, cuff readings or hard thresholds.
- Confidence: down-weight short sleep (under 4.5 h), nights after logged hard evening workouts, and sparse data. Show confidence in the UI.

### 4.3 Pattern matching (which follow-up to ask)

Rules, not a trained classifier:

- Infection pattern: temp up + HR up, with HRV down and/or resp up, rising over 24 to 72 h.
- Hypertensive pattern: pulse-shape screen positive on 2 or more nights, HR not necessarily elevated; symptoms (headache, vision changes, swelling) raise priority.
- Hemorrhage pattern: HR up fast (hours), pulse amplitude down, temp not elevated.
- Heart failure trend: slow HR creep over a week or more, resp up at night, activity down.
- Unclassified deviation: generic "how are you feeling" check-in.

### 4.4 Pulse-shape screen (the one trained model)

- From PPG-BP: resample to 50 Hz to match our band, bandpass 0.5 to 8 Hz, segment beats, extract morphology features (rise time, pulse width at 50 percent, systolic/diastolic area ratio, augmentation or reflection index, second-derivative a/b/d ratios where recoverable at 50 Hz), train a small regularized logistic regression or gradient boosting model for hypertension vs normal with subject-wise cross-validation. Report AUC honestly, whatever it is.
- Apply the same feature extraction to our band's overnight PPG to show the pipeline runs on Sensor Bio raw data. Our wearer should screen negative.
- Output is a "suggests a blood pressure check" trigger only. The UI must show the honest caveat: trained on fingertip clinical data, applied to wrist data, a demonstration of method.
- Include a model card page: data, features, CV result, limits.

---

## 5. Patients in the demo ward

| ID | Story | Source |
|---|---|---|
| R-01 | Healthy recovery, green | Real: our wearer |
| R-01 replay | "A rough night that clears": the Nov 25 and Nov 28 nights shown as a watch that resolves without alerting the patient | Real |
| S-01 | Mastitis building over 3 days, day 9 postpartum | Simulated on a real sepsis trajectory shape |
| S-02 | Postpartum preeclampsia, day 5 | Simulated; pulse-shape positive; cuff readings 152/96 then 164/108 |
| S-03 | Delayed hemorrhage, day 11 | Simulated (VitalDB shape or physiology-based) |
| S-04 | Heart failure trend, weeks 3 to 5 | Simulated |
| R-02 .. R-0n | Background ward | Real: best-covered hackathon bands via API, pseudonymized |

Simulation generator requirements:

- Start from a realistic healthy baseline (derive variance and day/night structure from our wearer's real data, shifted to plausible postpartum female values: resting HR in the 60s to 70s, etc.).
- Inject condition trajectories with onset time, slope and noise as parameters; seedable and reproducible.
- Generate nightly features and minute-level traces so charts look real, plus scripted check-in answers and cuff readings.
- Each simulated patient has a short clinical vignette (age, delivery type, days postpartum, risk factors) written carefully and plausibly.
- A **time scrubber / demo clock** drives the whole app: dragging it replays days in seconds, and both views update (levels change, prompts appear, clinician list re-ranks). Provide "jump to key moment" buttons per patient.

---

## 6. Screens

Clinician dashboard:
- Ward list ranked by level then score: pseudonym, days postpartum, level chip, top reason in plain words, last sync, data tag (Real/Simulated).
- Patient detail: timeline of level changes; multi-signal chart against the baseline band; "why this flagged" panel with real units; check-in answers; cuff readings and shock index; suggested action with the clinical criterion it came from; raw PPG snippet viewer with the detected beats (shows off the raw signal).
- "Quiet by design" view: nights that deviated on one signal only and were ignored, with the reason. This is the false-alarm answer; make it easy to show in Q&A.

Mother's app (phone frame):
- Home: calm status, days postpartum, last night summary in plain words.
- Check-in flow: short, kind, one question per screen.
- Cuff entry flow with instructions (seated, arm at heart level, two readings).
- Result screens for each level with exact next step and urgency. For urgent thresholds, unmistakable "call now" guidance and emergency number copy.
- Consent and data sharing screen (what goes to the care team automatically, what does not).

Shared:
- "How it works" page with the three-layer diagram.
- "How it uses Sensor Bio" page: endpoints, signals, raw PPG pipeline, sync status.
- Sources, model card, limitations, roadmap pages.

Design direction: calm, clinical, warm. Not a fitness app, not dark-mode-hacker. High contrast, large type, generous spacing, restrained color (level colors carry meaning, so use them only for levels and always with a text label). Must look good projected on a wall and in a 1080p screen recording.

---

## 7. Stack (defaults; change only with a clear reason)

- Next.js (App Router) + TypeScript + Tailwind, charts with Recharts or visx.
- Python 3.11+ for the data pipeline, engine and model (numpy, pandas, scipy, scikit-learn, httpx[http2]). Pipeline writes versioned JSON artifacts the web app reads; a small server route can also call the engine live for the scrubber if needed.
- No database unless needed; JSON files are fine.
- Runs fully offline from cached data with one command (`npm run demo`). Deployment to a public URL is optional and only after the offline demo is solid; if deploying, the API key stays server-side and real-user data stays pseudonymized.
- Public GitHub repo. README with what it is, how to run, data sources, limitations, team number placeholder.

---

## 8. Working loop (autonomous, the human is mostly away)

Repeat until the freeze:

1. Pick the highest-value unfinished item from `BACKLOG.md` (keep it ordered by rubric impact).
2. Build it. Commit small and often with clear messages. Push to GitHub.
3. **Verify like a user.** Run the app, drive it with Playwright (or a browser tool), take screenshots of every changed screen at desktop and phone sizes, save to `qa/screens/<timestamp>/`. Look at them. Fix what looks wrong before moving on.
4. Run unit tests (engine regression tests on the three ground-truth nights must always pass) and an end-to-end Playwright test that walks both lead scenarios through the scrubber.
5. Every few cycles run a **critique pass**: review the product as (a) a Sensor Bio engineer scoring the rubric, (b) an obstetric nurse, (c) an exhausted new mother, (d) a designer. Write findings to `qa/critique-<timestamp>.md`, convert the best ones to backlog items. Include new feature ideas, UI/UX improvements, and anything that would make the demo more convincing.
6. Record a short screen video of the two lead walkthroughs whenever they materially improve (Playwright video is fine) into `qa/video/`.
7. Update `STATUS.md` (what works, what is next, what is blocked, decisions needed) and push it.

### Talking to the human

- The human checks from a phone. Keep `STATUS.md` at the repo root current and readable on a small screen: newest update first, screenshots linked.
- **Push notifications:** if `NTFY_TOPIC` is set in `.env`, send `curl -d "<message>" https://ntfy.sh/$NTFY_TOPIC` when: a milestone completes, a decision is needed, something is blocked for more than 20 minutes, and once every 2 hours as a heartbeat with a one-line summary. Never put secrets, names or health data in a notification.
- **Decisions:** do not stop and wait. Make the most reasonable choice, record it under "Decisions made (override if you disagree)" in `STATUS.md`, notify, and keep going. Only stop for: spending money, anything that would publish real people's identifiable data, deleting data outside the repo, or a failing API key.
- **Steering:** the human may reply in this session from the phone, or add lines to `STEER.md` / open GitHub issues labeled `steer`. Check both at the start of every cycle and treat them as top priority.

### Guardrails

- Never commit `.env`, the raw export, or unpseudonymized API caches. Add a pre-commit check that greps staged files for `sbak_` and for email addresses and fails if found.
- Read the raw export folder in place; do not copy the multi-GB IMU files into the repo.
- No medical claims beyond section 1. No fabricated validation numbers: every statistic shown in the app must come from the code's own computation or a cited source.
- If a proxy dataset or a library is unavailable, fall back and label, do not stall.

---

## 9. Milestones

| When (Central) | Must be true |
|---|---|
| Fri night | Repo created and pushed; API client works and lists members with coverage; pipeline parses the local export; engine reproduces the three ground-truth rows; tests pass |
| Sat 10 AM | Clinician ward list and patient detail render from real + simulated data; scrubber works |
| Sat 4 PM | Mastitis and preeclampsia flows work end to end in both views; pulse-shape model trained with a model card |
| Sat midnight | Hemorrhage and heart-failure ward patients; "quiet by design" view; Sensor Bio usage page; design pass |
| Sun 10 AM | **Feature freeze.** Only bug fixes after this. Demo video recorded from the real app (target 75 to 90 seconds, both lead scenarios, then the quiet patient) |
| Sun noon | README final; Devpost draft text in `docs/devpost.md`; slide outline with appendix answers in `docs/pitch.md`; limitations and sources pages final |

## 10. Definition of done for the demo

- `npm run demo` starts everything offline in under a minute on this Mac.
- A stranger can click: ward list, S-01 detail, scrub through 3 days, see watch then check-in then routed; switch to the mother's phone view and complete the check-in; same for S-02 with the cuff flow; then open the quiet-by-design view and R-01.
- Every screen has its Real/Simulated tag and the not-a-medical-device footer.
- No real names or emails anywhere. No secrets in git history.
- The engine explanation for Nov 28 reads correctly in plain English.
