# Her Baseline

Postpartum monitoring on the Sensor Bio band. It learns a new mother's own baseline, notices when her body drifts from it, asks her the right follow-up, and gets her to her care team early.

[![tests](https://github.com/rehanmollick/her-baseline/actions/workflows/ci.yml/badge.svg)](https://github.com/rehanmollick/her-baseline/actions/workflows/ci.yml)

**Not a medical device.** It flags changes and routes them to a care team. It does not diagnose.

Built at Hack the Waveform (Sensor Bio x Silicon Hills Project, Austin, December 4 to 6, 2026).

**[Live site](https://her-baseline.onrender.com)** (free host: the first load can take about 40 seconds to wake) · **[Devpost](https://devpost.com/software/recov)** · **[43-second demo video](docs/demo.mp4)**

[![Demo video: her phone and her care team's console, side by side](docs/img/demo-poster.jpg)](docs/demo.mp4)

**Her app (`/app`):** silent on a normal day, one check-in when her body drifts, a cuff reading when it matters.

<p>
<img src="docs/img/app-today.png" alt="Her app on a normal day: on your baseline, nothing for you to do" width="250">
<img src="docs/img/app-checkin.png" alt="Her app when the band notices a change: one quick check-in" width="250">
<img src="docs/img/app-cuff.png" alt="Her app asking for a blood pressure cuff reading" width="250">
</p>

**Care console (`/care`):** every mother in one of three tiers, and what the band saw behind each flag.

![Worklist with three tiers: Call now, Watch, On her baseline](docs/img/care-worklist.png)

![Patient chart: What the band saw over her last three nights, each signal against her own baseline](docs/img/care-chart.png)

![Signal tab: the raw-PPG pipeline on the team wearer's real Sensor Bio export](docs/img/care-signal.png)

## How it works

1. **Learns her normal.** Nightly data comes from Sensor Bio bands through the Sensor Bio API. Her previous 14 nights set her own baseline for each signal.
2. **Notices drift.** A night counts only when several signals move away from her baseline together. One signal alone is ignored.
3. **Prompts her for more.** Her phone asks for what the band cannot see: symptoms, a temperature, a cuff reading.
4. **Routes to her care team.** Her answers decide the outcome, and her clinician sees her in one of three tiers: On her baseline, Watch, Call now.

We started with two complications that leave a trace a wearable can read: infection, led by mastitis, and preeclampsia. Real hackathon bands validate the baseline engine; the complications are simulated from published patterns and labeled as simulated in the app.

## Two apps, one pipeline

- **`/app`, her app.** An installable web app (manifest, service worker) that runs full screen on her phone and opens offline with her last data.
  - Silent by default. On a normal day Today shows one calm picture of her week inside her usual and "We'll tell you if anything changes." There is no daily survey and there are no score tiles. When the band finds something, the check-in card is the only thing on screen.
  - Tabs: Today, Trends, Check-ins and Care team, plus Settings with consent and a download of her whole record. Trends draws her baseline as a shaded band for each signal, at the engine's own threshold, with a plain status line. Consent is enforced where the data flows: with check-ins off the band never asks her and the care team is told instead.
  - Check-ins arrive as push notifications (Web Push, with an ntfy fallback), with one reminder if she hasn't answered. If her band sends nothing for over a day, Today says it is waiting for her band (not "on your baseline") and she gets one nudge to check it is charged and worn. She answers one question per screen and types her cuff reading and pulse, and the clinical rules decide what happens next. The outcome tells her what to say when she calls, and Call dials the clinic's care line.
  - She can log a reading anytime and message her care team.
- **`/care`, the care console.**
  - Three tiers, On her baseline, Watch and Call now, with counts on the worklist and the patient list and a label on every row and chart header.
  - A worklist of flags (watch, check-in, routed). Each flag moves new → acknowledged → called → resolved, can be assigned, takes notes, and is marked when she hasn't answered. Triage works from the keyboard: j/k move, a acknowledges, Enter opens. Below the flags, the worklist lists real bands with no night in over a day: no data is not a quiet night.
  - A patient list with search, filter and sort, showing each real band's battery and last upload (from `/v1/device-info`).
  - A chart for each patient. It leads with "What the band saw": her last three nights, each with its tier and one plain sentence. Then Overview (the engine's computation behind every flag, her nights against her usual, two-way messages), Signal (the raw-PPG pipeline), Timeline and Check-ins, plus a CSV export.
  - A System page: engine round trip, Sensor Bio sync runs (each with its API latency p50/p95, HTTP version, status codes and calls per endpoint), and ingest by source.
  - Live updates, with a toast when a patient responds.

```
 Sensor Bio REST API ──► live_sync.py ─┐                      ┌──► flags, check-ins, events ──► /care (SSE)
 (scheduled + on demand)               ├──► POST /api/ingest ─┤
 simulator.py (simulated mothers) ─────┘    store nights      └──► Web Push / ntfy ──► /app
                                            re-score with the engine (Python worker)
 her answers and readings ─► /api/me/* ─► clinical rules (shared JSON) ─► flags ─► both apps
```

- **One ingestion path.** Real bands and simulated mothers arrive as night records at `POST /api/ingest`, which needs a service token.
  - Ingest stores the nights in SQLite and re-scores her whole history with the engine. The engine runs as a long-lived Python worker, so a call takes milliseconds.
  - It then turns what is new into flags, check-ins and timeline events, and publishes the change to every open app.
  - Simulated patients use exactly the code path a real band does.
- **The engine is unchanged by the apps.** `engine/herbaseline/engine` is plain functions over night dicts, tested on its own (`engine/tests`, including three ground-truth nights from our wearer).
- **The rules are shared.** `web/public/artifacts/clinical_rules.json` holds the cuff thresholds, check-in routing and shock index. The Python engine uses it, and so does the TypeScript port in `web/lib/rules.ts`.

Every endpoint is listed in [`docs/API.md`](docs/API.md).

## How it uses Sensor Bio

- **REST API** (read-only, HTTP/2): `/v1/biometrics`, `/v1/sleep`, `/v1/sleep/details/day`, `/v1/scores`, `/v1/steps`, `/v1/device-info`, `/v1/organizations/users/ids`.
  - The client refuses anything but GETs listed in the published spec.
  - Responses are pseudonymized before anything is stored. Member IDs live only in a gitignored map.
- **Raw export** (team wearer only): PPG at 50 Hz in green, red and infrared, plus the accelerometer.
  - `engine/herbaseline/ppg` gates by wrist stillness and finds beats on each wavelength.
  - It keeps only beats that match their burst's median shape, averages a beat template per night, and scores pulse-shape drift against her own earlier nights only, never later ones (`engine/tests/test_drift_no_lookahead.py`).
  - It also computes the red/IR ratio of ratios R, shown only as her change from her own median and never on a night the quality gate rejects. It isn't calibrated for this sensor, so it isn't SpO2.
  - `signal_lab.py` records what that pipeline did on every night for the Signal tab.

## Privacy and security

- **Pseudonyms only.** Band data is pseudonymized before it is stored. The Sensor Bio key and the pseudonym map stay on the server and are never sent to the browser.
- **Her view is an allowlist.** Her app and her export carry her own entries, her check-ins and outcomes, and her care team's replies. Watches, clinician notes and free text never reach her.
- **Consent is enforced where data flows,** not just stored:
  - With check-ins off, the band never asks her.
  - A mood she keeps private never reaches the console or its live stream.
- **Access:**
  - Signed, HttpOnly session cookies (Secure on https), one per role.
  - Every API route checks the session.
  - The engine's data files under `/artifacts` need a clinician session (`web/proxy.ts`).
  - Ingest needs a service token.
- **Hardening:**
  - Request bodies are JSON only, capped at 2 MB, and refused from a foreign Origin.
  - Push subscriptions are accepted only for the browsers' own push services.
  - Push payloads never carry health data.
  - Security headers on every response.
- **Tested** in `e2e/auth.spec.ts`, `lib/server/__tests__/consent.test.ts` and `e2e/a11y.spec.ts` (WCAG A/AA), all in CI.

## Run it

```bash
npm run setup                     # Python 3.12 venv (uv) + web dependencies
cp .env.example .env              # SENSORBIO_API_KEY=... (only needed for live sync)
npm run dev                       # http://localhost:3000  ->  /app and /care
```

- **First start:** the database (`data/app.db`) is created and seeded.
  - Real bands come from `engine/seed/real_nights.json`, through the ingest path.
  - The simulator posts the simulated mothers' history.
- **Presenter:** `/presenter` (not linked anywhere) drives the simulator and shows her phone next to the console.
  - *Inject* adds a condition (preeclampsia, mastitis, hemorrhage, heart failure).
  - *+1 night* posts her next night.
  - *Reset demo* puts everyone back to a clean start. Both simulated mothers go back on their baseline. Real bands are rebuilt from every night we hold, re-scored, and cleared of flags, check-ins and messages. The care line and push subscriptions stay.
- **Demo and submission docs:** [`docs/demo-path.md`](docs/demo-path.md) (the demo click path; `npm run demo` serves a production build for it), [`docs/pitch.md`](docs/pitch.md) (3-minute script and appendix), [`docs/devpost.md`](docs/devpost.md).

| Command | What it does |
|---|---|
| `npm test` | engine tests (pytest), web unit tests (vitest, including ingest on a throwaway DB), number guard |
| `npm --prefix web run e2e` | Playwright against a production build with its own database: the full loop on both apps, worklist, notifications, Signal tab, auth boundaries, consent, and WCAG A/AA (axe) on every main screen. Runs in CI on every push; `BASE_URL=…` points it at a deployed site |
| `cd engine && ../.venv/bin/python -m herbaseline.live_sync R-05` | pull one band from Sensor Bio and post it to ingest |
| `cd engine && ../.venv/bin/python -m herbaseline.simulator advance S-02` | the simulator from the command line |
| `cd engine && ../.venv/bin/python -m herbaseline.ppg.signal_lab` | recompute the Signal tab from the raw export |

Environment:
- `HB_DB_PATH`: database file.
- `HB_SYNC_HOURS`: sync schedule, default 6; 0 turns it off.
- `HB_INGEST_TOKEN`, `HB_SECRET`: otherwise generated.
- `HB_NTFY_URL`: ntfy fallback server.
- `HB_VAPID_SUBJECT`: contact for Web Push.
- `HB_CARE_LINE`: the default care line, dialled by her Call buttons. The clinic can also set its own on the System page (stored in the database, no redeploy). Set one for any real deployment. Without it, Call says plainly that the clinic has not added a number, and on an urgent result it leads with Call 911.

## Layout

```
engine/herbaseline/
  engine/          scoring, levels, patterns, clinical rules (pure functions)
  worker.py        the engine behind a JSON-lines worker for the web server
  simulator.py     simulated mothers, scenarios, posts to /api/ingest
  live_sync.py     Sensor Bio pull for one band, posts to /api/ingest
  sensorbio/       API client (GET-only allowlist), pseudonymization, cache
  ppg/             raw PPG: beats, templates, drift, wavelength agreement, signal_lab
  sim/             trajectory generator and condition shapes
engine/seed/       real bands' nights for first start
web/
  app/app/         her app;  app/care/  the console;  app/presenter/  the presenter
  app/api/         ingest, session, patients, flags, me/*, sync, stream (SSE), presenter
  lib/server/      db (SQLite), ingest, care (flags and rules), engine worker, push, sync, read models
  lib/rules.ts     TypeScript port of the clinical rules (same JSON as the engine)
  components/      app/, console/, care/ (charts), her/ (daily cards)
  proxy.ts         clinician-only gate for the engine's data files under /artifacts
  e2e/             Playwright specs
qa/screens/final/  screenshots of the current build (also in docs/img)
qa/screens/proof/  earlier screenshots, item by item, with an index
```

## The engine in one paragraph

For each night it takes sleeping heart rate, heart rate variability, breathing rate, skin temperature and blood oxygen. Each is compared with a robust personal baseline (median and MAD over the previous 14 nights, with a noise floor per signal) and signed so that positive means worse. A signal has moved at 1.25σ from her baseline and is clearly off at 1.5σ. A night counts only when at least two signals are clearly off, or three moved. (At 1.0σ, 31 of 112 healthy volunteers' real nights reached Watch or above; at 1.25σ it's 15, with the three ground-truth nights unchanged.) "Usually A to B" in the UI is exactly the band the scoring uses, so a sentence can never contradict its flag. Nights under 4.5 hours of total sleep are stepped down one grade rather than silenced, and a hard late workout lowers confidence. Flagged nights are kept out of later baselines so a building illness cannot drag the baseline with it. Beside the baseline there are four plain rules: an absolute limit on one night (sleeping heart rate 110, breathing rate 26) sends a check-in whatever her baseline; the same single signal off three nights running becomes a watch; a value within one display unit of the band edge does not count as moved; and an unanswered check-in gets one reminder on her phone halfway there, then becomes the care team's to chase after 12 hours (4 for a cuff check). A rule set, not a classifier, then names the pattern to decide which questions to ask. Everything the UI says about a flag comes from the explanation object the engine returns.

Three real nights from our wearer are regression tests: a few drinks (mild watch), a long drive plus a hard late workout (clear multi-signal flag), and a short late sleep (low confidence, stepped down, never a check-in).

## Sources

- Sensor Bio developer documentation: https://developers.sensorbio.com/
- Liang Y, Chen Z, Liu G, Elgendi M. A new, short-recorded photoplethysmogram dataset for blood pressure monitoring in China. Sci Data. 2018. PPG-BP, DOI 10.6084/m9.figshare.5459299
- Reyna MA, et al. Early Prediction of Sepsis from Clinical Data: the PhysioNet/Computing in Cardiology Challenge 2019. Crit Care Med. 2020. https://physionet.org/content/challenge-2019/1.0.0/
- Mhyre JM, et al. The Maternal Early Warning Criteria. Obstet Gynecol. 2014.
- UK national postnatal maternity early warning score: PMC11097818
- ACOG guidance on hypertension in pregnancy and postpartum (140/90 and 160/110 thresholds)
- Postpartum shock index ("rule of 1s")

## Limits

- Not validated on postpartum patients. The simulated patients show that the logic works on trajectories we wrote ourselves, which is weaker evidence than real cases.
- The pulse-shape classifier was trained on seated fingertip recordings and reaches a cross-validated AUC of about 0.70, no better than age, sex, BMI and heart rate alone. On real wrist data it abstains, because the wrist pulse during sleep is outside its training data. So the app scores personal pulse-shape drift instead: change against her own earlier nights' pulse shape, along the direction the classifier learned. Five of our wearer's trusted raw-PPG nights have enough earlier nights to score; one is positive, the night after a few drinks. Drift is unvalidated against cuff readings. It can only suggest a cuff check; it does not measure blood pressure.
- Skin temperature is not in the REST API, so only the raw-export wearer has it.
- New mothers sleep in fragments. The engine pools every sleep session of the day into one night (asleep-time-weighted) and steps nights under 4.5 hours of total sleep down one grade. Raw-signal features still come from the longest session only.
- The check-in questions and routing rules follow published warning signs (ACOG, AWHONN POST-BIRTH, Maternal Early Warning Criteria) but have not been reviewed by an obstetric team.
- False alarms on real nights: 15 of 112 healthy volunteers' nights reach Watch or above, and two of the eight bands end on an open watch. Both show heart rate and breathing more than 2σ above usual.
  - 40 of the 112 nights (each band's first nights) are scored in hindsight, because a live system would have nothing yet. All 15 watches fall on the 72 scored the live way.
  - An infection injected onto real nights reaches a check-in by night 3 in 24 of 24 runs (14 of 24 at half size), and 0 of 24 with nothing injected (`web/public/artifacts/hybrid_detection.json`).
- Sessions are fixed demo accounts (three mothers, three clinicians) on a signed cookie. There is no password or SSO.
- On the free deploy the disk is ephemeral: a restart re-seeds the database from the real bands' seed and the simulator. A care line set on the System page goes with it, so set `HB_CARE_LINE` in the host's environment to keep one across deploys.
- The Sensor Bio stream cache is ephemeral there too, so each band's first sync after a restart is a full pull (about 175 API calls, ~25 s). Later pulls fetch only the last 3 days (about 50 calls). A manual pull within a minute of the last good one is refused.
