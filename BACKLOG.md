# Backlog

Ordered by rubric impact (creativity 35, SDK and biometric data use 25, working demo 20, polish 20). Top item is next.

## Fri night milestone
- [x] Sensor Bio API client (HTTP/2, typed from OpenAPI), list org members, coverage per member
- [x] `sync` command that caches API responses to gitignored `data/cache/`, pseudonymized at ingestion
- [x] Parse local export: sleep, biometrics, daily scores, skin temp, bbi, ppg, imu (streamed)
- [x] Nightly features per main sleep
- [x] Engine: robust baseline, signed z-scores, multi-signal rule, composite score, explanation, confidence
- [x] Regression tests on the three ground-truth nights (typical, Nov 26, Nov 29) plus Nov 30 low confidence

## Sat 10 AM
- [x] Simulation generator (seedable), S-01 mastitis and S-02 preeclampsia first
- [x] Pipeline writes versioned JSON artifacts for the web app
- [x] Next.js app: clinician ward list ranked by level then score
- [x] Patient detail: level timeline, multi-signal chart against baseline band, "why this flagged"
- [x] Demo clock / time scrubber driving both views, "jump to key moment" buttons
- [x] Real/Simulated tags and not-a-medical-device footer on every screen

## Sat 4 PM
- [x] Mother's app: home, check-in flow, cuff entry flow, result screens per level, consent screen
- [x] Mastitis flow end to end in both views
- [x] Preeclampsia flow end to end in both views (cuff thresholds 140/90 and 160/110)
- [x] Pulse-shape screen trained on PPG-BP with subject-wise CV, applied to band PPG
- [x] Model card page
- [x] Raw PPG snippet viewer with detected beats

## Sat midnight
- [x] S-03 delayed hemorrhage (shock index) and S-04 heart failure trend in the ward
- [x] "Quiet by design" view
- [x] "How it uses Sensor Bio" page: endpoints, signals, raw PPG pipeline, sync status
- [x] Relative oxygen index from red/IR with IMU motion gating
- [x] Background ward R-02..R-0n from best-covered org bands
- [x] How it works, sources, limitations, roadmap pages
- [x] Design pass (seven review rounds; ongoing)

## Sun 10 AM freeze
- [x] End-to-end Playwright test walking both lead scenarios
- [x] `npm run demo` offline in under a minute
- [ ] Demo video from the real app (75 to 90 s) (captioned 96 s version exists; needs the human's voice and a wrist shot)

## Sun noon
- [ ] README final, `docs/devpost.md`, `docs/pitch.md`

## Phase 2, cycle 1 (from qa/critique-20261205-0000.md, score 77/100)

Bugs and safety
- [x] Blood pressure symptoms route on their own even with an in-range cuff
- [x] Red-flag "now" tier for infection and breathing check-ins; 911 first for heavy bleeding and chest pain
- [x] Low cuff reading is repeated before it routes
- [x] Printed usual range is the scoring band; value never equals a range edge
- [x] Short nights stepped down one grade, not silenced; sleep sessions pooled
- [x] Simulated mothers sleep in fragments (about 5.5 h in 4 stretches)
- [x] S-02 vignette: no hypertension in pregnancy
- [x] Default clock at the start of the story (Nov 28 9 AM); S-04 moments inside the range
- [x] One coherent sentence per ward row; in-care state; acknowledged rows demoted (agent)
- [x] Patient page: coherence fixes, shorter page, driving signal first, Acknowledge button (agent)
- [x] Mother's app: Level 0 and Level 1 identical, sleep wording, 911 first, cuff hints, demo controls out of the phone (agent)
- [x] Docs pages agree with the app (agent); README, pitch, devpost (done)

Demo credibility
- [x] Real pulse-shape drift result (Nov 26) on the model card
- [x] Engine vs Sensor Bio recovery score on real nights
- [x] Key moments for R-01
- [x] PPG viewer follows the clock, three wavelengths, beat microscope (agent)
- [x] "Without the band" schedule comparison; handover note (agent)

Bold ideas, not started
- [x] Real daytime pulse amplitude from green PPG bursts (hemorrhage signal made real)
- [x] Sensitivity dial on the Quiet page
- [ ] Live sync on stage with a safe fallback
- [x] Support-person route for an unanswered urgent check-in (hand-off page and "No one picked up" flag)

## Phase 2, cycle 2 (from qa/critique-20261205-0100.md, score 83/100)

- [x] Thermometer tiers, swelling alone, shock index on any reading
- [x] Absolute band limits; persistent single-signal watch
- [x] Dead zone at the band edge; at most one extra decimal
- [x] Prospective drift beside hindsight; worst validation night named; R instead of a percent-like index (data)
- [x] One simulated cohort for the dial and the stats (data)
- [x] Wavelength agreement (multi-wavelength trust check)
- [x] Injected-change test on real nights
- [x] Guided demo; unanswered check-in rule; CI
- [x] Mother's app: emergency eyebrow, copy, wrong-unit path, partner hand-off (agent)
- [x] Patient page: rule box, drift toggle, type floor, in-care color (agent)
- [x] Shell: Evidence menu, presentation size, stats wording, nurse load (agent)
- [x] Video recut (script written; record after agents finish)
- [x] Critique 3 (89/100)

Ideas parked
- Wear it on stage (live sync works: `npm run sync`; needs the human on site)
- Replay real nights with an edited rule
- Printable one-page handover
- Skin tone and fit panel (needs more wearers with raw exports)

## Phase 2, cycle 3 (from qa/critique-20261205-0300.md, score 89/100)

- [x] Dial at the shipped setting reproduces the shipped real-band counts (shared night preparation, test)
- [x] Trust rule: agreement AND pulse size; names the loose-band night; engine drops that night's drift
- [x] Wavelength panel: counts, failure split, odd one out, same-minute API comparison, honest limit
- [x] Unanswered check-in: counted, tasks on ward and patient page, gentler card and outreach card on her phone
- [x] Guided demo docked, Acknowledge step, backward-jump note, merged S-03/S-04 step
- [x] R-01 check-in owned in the header, tour and ward
- [x] Video in tour order with the trust panel and a closing card (75 s)
- [x] Injected-change: 0% row, intervals, any-three-nights column
- [x] One-tap "rough night"; loose-band tip; thermometer wrong-unit path
- [x] Replay a real night (/tonight) (agent)
- [x] Critique 4 (running)

Still open from the critiques
- Voice and a wrist in the video (needs the human; narration script is in docs/video-narration.md)
- "Without the band" timeline for the whole ward
- Show one of the engine's own misses from the injected-change test as a patient page
- Which watches are on their second night (nurse)

## From the phone critique (Dec 5, 4:10 AM)
- [x] Same-day result after "No one picked up": merge the two stacked 911 lines into one.
- [x] Infection check-in question 5: reword so normal postpartum bleeding does not invite a Yes.
- [x] Walk guided demo steps 8 to 14 at 390 wide. (now an end-to-end test)
- [x] Decide whether real bands should be called "Band R-xx" instead of "Patient R-xx" (naive judge item 10). (renamed)

## Now (Sat Dec 5, 6:15 AM): what is left, in order
- [ ] Act on the obstetric-nurse clinical review (running): anything marked "must change for safety" first.
- [ ] Pull data again mid-morning once bands have uploaded last night; rerun `npm run build:stats` only if night counts change; run `npm test`.
- [ ] If the human loosens the band for ten minutes: pull, run the trust rule on it, add the result to /sensor-bio and the docs whichever way it comes out.
- [ ] Video: human voice and a wrist shot (human). Then final record after the freeze.
- [ ] Team number in README, Devpost and pitch (human).
- [ ] Keep running first-time-judge tests after each batch of changes; target 85+ from a judge told nothing.
- [ ] Sunday 10 AM freeze: bug fixes only. Final video, README, Devpost, pitch by Sunday noon.

## Ideas parked (see STATUS for why)
- Live sync on stage with a safe fallback (the demo runs on cached data by design; `npm run sync` is the live path).
- Opening the ward on a busy moment; speech synthesis for the paused row; text-to-speech narration.
