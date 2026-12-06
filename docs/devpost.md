# Her Baseline

Team [TEAM NUMBER] · Not a medical device. Demonstration only.

## What it does

Many serious postpartum complications start at home, days after discharge. Her Baseline learns a new mother's nightly normal from her Sensor Bio band and notices when she drifts from it.

**Her app** (`/app`, installable) stays quiet on one rough night. When a change holds, it sends a check-in: one question per screen, then her cuff reading. It ends with one next step and the words to say when she calls.

**The care console** (`/care`) is a live worklist with a chart per patient. Every flag has a Why panel with the engine's arithmetic. One-night watches are shown to clinicians only.

It flags and routes. It never diagnoses.

## How we built it

**One pipeline.**
- Sensor Bio syncs and our simulator both post to `/api/ingest`, where a Python engine scores each night.
- Next.js and SQLite; Web Push with an ntfy fallback.
- 200 tests in CI (Playwright, vitest, pytest).

**The engine.** Sleeping heart rate, HRV, breathing, skin temperature and blood oxygen are each scored against her own 14-night baseline. A lone signal is ignored on purpose.

**Ground truth.** Three of a teammate's real nights are regression tests: a typical night stays quiet, Nov 25 (drinks) is a mild watch, and Nov 28 (long drive, hard workout) is a clear multi-signal flag.

## Sensor Bio API and raw PPG

**The REST API**, server side, with an organization key and HTTP/2:
- `/v1/organizations/users/ids` lists members.
- Each sync calls `/v1/device-info`, `/v1/sleep`, `/v1/scores`, `/v1/sleep/details/day`, `/v1/biometrics` and `/v1/steps`.
- About 50 calls per routine sync, one when nothing is new; Retry-After honoured.
- Pseudonymized on arrival; the key never reaches a browser.

**Raw PPG** from the raw export: green, red and infrared at 50 Hz, plus the accelerometer. Over 11 nights:
- 21.5 million samples;
- 31,742 beats found, 26,582 kept (still bursts, shape-matched beats).

**The Signal tab** shows:
- each night's average beat against her usual, and the red/IR ratio;
- a three-wavelength gate: the rates agree within 2 bpm in 381 of 440 still bursts, but only 3 of 59 while moving;
- passing bursts against Sensor Bio's heart rate for the same minute: a median 0.76 bpm apart.

A pulse-size floor marks the one night the band was loose, and that night never feeds her baseline. Pulse-shape drift uses earlier nights only: of 5 scorable nights, one crossed the threshold, Nov 25.

## Real vs simulated

- **Real:** eight volunteers' bands, 112 nights. Raw PPG and skin temperature: one teammate only. Nobody is postpartum.
- **Simulated, and labeled SIM everywhere:** four postpartum mothers. A hidden presenter page injects preeclampsia, mastitis, hemorrhage or heart failure.

## Challenges

**False alarms.** Our first threshold (1.0σ) put 31 of 112 healthy real nights at Watch or above, and left four of eight bands flagged.
- At 1.25σ it's 15 of 112 nights and two bands, with all three ground-truth nights unchanged.
- An infection injected onto real noise reaches a check-in by night 3 in 24 of 24 runs (14 of 24 at half size). With nothing injected, 0 of 24.

**Look-ahead.** Drift first compared each night with future nights too. Now it uses earlier nights only, and a test proves it.

**Limits.** The pulse-shape model's AUC is about 0.70, so it only suggests a cuff reading. Nothing is validated on postpartum patients.

## What's next

- Calibrate thresholds to a target false-watch rate.
- Validate drift against cuff readings.
- Run a postpartum pilot with an obstetric team, with push set up on day one.
