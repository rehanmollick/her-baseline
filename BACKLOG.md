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
- [ ] Design pass

## Sun 10 AM freeze
- [x] End-to-end Playwright test walking both lead scenarios
- [x] `npm run demo` offline in under a minute
- [ ] Demo video from the real app (75 to 90 s)

## Sun noon
- [ ] README final, `docs/devpost.md`, `docs/pitch.md`
