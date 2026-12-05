# Her Baseline

Postpartum monitoring on the Sensor Bio band. It learns a new mother's own baseline, notices when her body drifts from it, asks her the right follow-up, and puts her in front of her care team before she feels sick enough to call.

Built for Hack the Waveform (Sensor Bio x Silicon Hills Project). Team number: TBD.

[![tests](https://github.com/rehanmollick/her-baseline/actions/workflows/ci.yml/badge.svg)](https://github.com/rehanmollick/her-baseline/actions/workflows/ci.yml)

**Not a medical device. Demonstration only.** It flags changes and routes them to a care team. It does not diagnose.

![The ward: one mother routed and not yet acknowledged, with the reason in real units](docs/img/ward.png)

![Her phone, the page she sends to someone she trusts, and her care team's row, on one clock](docs/img/three-views.png)

| Her phone | The clinician's view |
|---|---|
| ![Call your care team now, after two cuff readings](docs/img/mother.png) | ![Why it flagged, in real units, with the suggested action](docs/img/patient.png) |

A captioned walkthrough of about a minute and a half is in [`qa/video/demo-latest.mp4`](qa/video/demo-latest.mp4).

## What it does

Three views on one engine, driven by a shared demo clock (see them side by side under **All three views**):

- **Clinician ward** (desktop): postpartum patients ranked by level, each with the reason for the flag in real units ("sleeping heart rate 78 bpm, usually 66 to 68"), trends against her personal baseline, her check-in answers and cuff readings, and the clinical criterion behind each suggested action.
- **Mother's app** (phone): a calm status, a short check-in when the engine needs to ask, a blood pressure cuff flow, and one clear next step with how soon.
- **Hand-off page**: when she taps "Send this to someone", the person she trusts gets one screen with who to call, how soon and what to say, and can report that the call was made.

Escalation is staged:

| Level | Name | Who sees it | Comes from |
|---|---|---|---|
| 0 | Quiet | nobody | within her baseline, or one signal moved alone |
| 1 | Watch | clinician only | one night with several signals off her baseline |
| 2 | Check-in | her phone asks | sustained multi-signal change, a pulse-shape pattern, or a fast intraday pattern |
| 3 | Contact care team | both | only from her answers, cuff readings or hard thresholds |

A single signal moving on its own never raises a level. That is the false-alarm answer, and the "Quiet by design" page shows every night it was applied.

## How it uses Sensor Bio

- **REST API** over HTTP/2 with an organization key, server side only: `/v1/organizations/users/ids`, `/v1/sleep`, `/v1/sleep/details/day`, `/v1/scores`, `/v1/biometrics`, `/v1/steps`, `/v1/device-info`. The client is generated against the published OpenAPI document and is read-only by construction.
- **Raw export**: 50 Hz green, red and IR PPG, 50 Hz accelerometer, beat-to-beat intervals and skin temperature, read in place and streamed.
- **Three wavelengths as a trust check**: each overnight burst is processed once per wavelength. Green, red and infrared agree on heart rate within 2 bpm in 381 of 440 still bursts and 3 of 59 moving ones. Trust needs agreement and pulse size together; that rule names the one loose-band night, and the engine drops that night's pulse-shape result. The pulse-size floor was set after seeing that night.
- **Raw PPG pipeline**: accelerometer-gated still periods, 0.5 to 8 Hz bandpass, beat segmentation, per-beat morphology, a red/IR relative oxygen index, and personal pulse-shape drift whose direction is learned from a public cuff-labeled dataset. Our own beat detection is checked against Sensor Bio's nightly numbers on the same nights, and the engine's flags are compared with Sensor Bio's recovery score; both results are on the "Sensor Bio" page.

![Three wavelengths, three independent heart rates, and the trust rule](docs/img/wavelengths.png)

**All three views.** `/together` puts her phone, the hand-off page and her care team's row side by side on one clock. Tap in any seat and the other two change.

**Hand-off page.** "Send this to someone" on her result screen opens a one-screen page for the person she trusts: who to call, how soon, what to say in the third person, and "I've called them", which shows on her phone and in the clinician's timeline without standing in for the care team's acknowledgement.

**Replay a night.** The "Replay a night" page plays one real night from our wearer in about 20 seconds: every burst of raw PPG as it arrived, checked by three wavelengths and by pulse size, our heart rate against Sensor Bio's, and the verdict the engine reached in the morning.

![A real night replayed burst by burst](docs/img/replay.png)

## Data, labeled

Every patient and chart carries a tag.

- **Real band data**: our own wearer (Band R-01, raw export plus API) and the best-covered hackathon bands via the API, pseudonymized at ingestion. The hackathon volunteers are not postpartum patients and are shown as a background ward.
- **Simulated**: four postpartum patients (infection pattern, high blood pressure pattern, delayed bleeding pattern, slow heart-strain trend). The simulator takes its night-to-night variability from our wearer's real data and injects a condition trajectory on top. The infection trajectory shape is the average pre-onset drift of 288 patients from the PhysioNet 2019 sepsis cohort.

No real names, emails or account ids are in this repository. Real ids exist only in a gitignored local file.

## Run it

Requirements: Node 20+, Python 3.11+ with [uv](https://docs.astral.sh/uv/).

```bash
npm run setup     # Python venv, Python deps, web deps
npm run demo      # starts the app at http://localhost:3000 from the committed artifacts, fully offline
npm test          # engine tests (including the ground-truth nights) and web tests
```

The app reads only the JSON in `web/public/artifacts/`, which is committed, so the demo needs no network and no API key.

New here? Press **Start the guided demo** at the top of the ward. It walks the whole story in 12 captioned steps: it only moves the demo clock and changes page, so everything you see is the real app. Or drag the demo clock yourself and use the "jump to key moment" buttons on any patient.

To refresh from the Sensor Bio API (needs `.env`, see `.env.example`):

```bash
npm run sync        # coverage report, pull, rebuild artifacts
npm run build:data  # rebuild artifacts from the local cache and raw export only
npm run build:stats # re-measure false alarms, the sensitivity sweep and the injected-change test
```

### Fresh data on stage

The ward can be refreshed from the bands in a few minutes, so last night's sleep from anyone wearing a band in the organization shows up scored against their own two-week baseline:

```bash
npm run sync        # about 7 minutes: coverage, pull, rebuild artifacts (needs .env)
npm run demo
```

The demo clock's end stretches to the newest real night. If the sync fails, the committed artifacts still run the whole demo offline.

After cloning, turn on the secret check: `git config core.hooksPath .githooks`

## Layout

```
engine/herbaseline/
  sensorbio/     read-only HTTP/2 API client, pseudonymization, sync
  export.py      raw export parser (streamed)
  features.py    nightly features per main sleep
  engine/        baseline, multi-signal scoring, patterns, levels, clinical rules
  ppg/           beat segmentation, pulse-shape model, band application
  sim/           seeded patient simulator, sepsis-derived trajectory shape
  state.py       patient state at a clock time (reference for the web port)
  build.py       writes web/public/artifacts
  stats.py       measured false-alarm and detection numbers
engine/tests/    ground-truth regression tests, engine, state and PPG tests
web/             Next.js app (clinician ward, mother's app, explainer pages)
docs/            build spec, artifact contract
qa/              screenshots, critiques, walkthrough videos
```

## The engine in one paragraph

For each night it takes sleeping heart rate, heart rate variability, breathing rate, skin temperature and blood oxygen. Each is compared with a robust personal baseline (median and MAD over the previous 14 nights, with a noise floor per signal) and signed so that positive means worse. A night counts only when at least two signals are clearly off, or three slightly. "Usually A to B" in the UI is exactly the band the scoring uses, so a sentence can never contradict its flag. Nights under 4.5 hours of total sleep are stepped down one grade rather than silenced, and a hard late workout lowers confidence. Flagged nights are kept out of later baselines so a building illness cannot drag the baseline with it. Beside the baseline there are four plain rules: an absolute limit on one night (sleeping heart rate 110, breathing rate 26) sends a check-in whatever her baseline; the same single signal off three nights running becomes a watch; a value within one display unit of the band edge does not count as moved; and an unanswered check-in becomes the care team's to chase after 12 hours (4 for a cuff check). A rule set, not a classifier, then names the pattern to decide which questions to ask. Everything the UI says about a flag comes from the explanation object the engine returns.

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
- The pulse-shape classifier was trained on seated fingertip recordings and reaches a cross-validated AUC of about 0.70, no better than age, sex, BMI and heart rate alone. On real wrist data it abstains, because the wrist pulse during sleep is outside its training data. So the app scores personal pulse-shape drift instead: change against her own pulse-shape baseline, along the direction the classifier learned. Of our wearer's 10 trusted raw-PPG nights one is positive, the night after a few drinks. Drift is unvalidated against cuff readings. It can only suggest a cuff check; it does not measure blood pressure.
- Skin temperature is not in the REST API, so only the raw-export wearer has it.
- New mothers sleep in fragments. The engine pools every sleep session of the day into one night (asleep-time-weighted) and steps nights under 4.5 hours of total sleep down one grade. Raw-signal features still come from the longest session only.
- The check-in questions and routing rules follow published warning signs (ACOG, AWHONN POST-BIRTH, Maternal Early Warning Criteria) but have not been reviewed by an obstetric team.
- False-alarm and detection numbers measured by the code are on the Limitations page and in `web/public/artifacts/engine_stats.json`.
