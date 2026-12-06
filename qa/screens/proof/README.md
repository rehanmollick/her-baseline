# Proof, item by item

Screenshots of the current build, from `web/scripts/shots.mjs` and `web/scripts/flow-shots.mjs`. Every item is also covered by tests that run in CI on every push: 42 Playwright e2e, 54 vitest, 80 pytest.

| Item | What it shows | Screenshots | Tests |
|---|---|---|---|
| **A. Two real apps** | Her installable app (sign-in, Today, Trends, Check-ins, Care team, Settings) and the console (sign-in, worklist, patients, chart, check-ins), with a SQLite database behind both | `A/` | `e2e/product.spec.ts` (tabs, settings persist, worklist keyboard, assign, patients search/filter/sort), `e2e/auth.spec.ts` |
| **B. One ingestion pipeline** | The System page (engine round trip, Sensor Bio sync runs with API latency and calls per endpoint, ingest by source) and the hidden `/presenter` split view | `B/` | `lib/server/__tests__/ingest.test.ts`, `sync.test.ts`, `e2e/loop.spec.ts` (every simulated scenario goes through `/api/ingest`) |
| **C. Real notifications** | Settings: Web Push, the ntfy fallback, and a plain warning when nothing reaches her phone | `C/` | `e2e/notify.spec.ts` (check-in push via ntfy to a local mock, nothing clinical on the lock screen), `consent.test.ts` (push ownership and allowed hosts) |
| **D. Signal tab** | The real wearer's raw PPG (three wavelengths, beats kept and rejected, motion shading), the average beat against her usual, the pipeline's work, red/IR ratio, the three-wavelength cross-check, our heart rate against Sensor Bio's | `D/` | `e2e/product.spec.ts` (Signal tab panels), `engine/tests` |
| **E. Why panel** | What she reported and the rule outcome, then the engine's computation for that night; any night in the timeline opens to its own computation | `E/` | `e2e/product.spec.ts` (night drill-down), `e2e/loop.spec.ts` |
| **F. The real wearer** | R-01's two weeks, the nights of Nov 25 (mild) and Nov 28 (clear multi-signal change) as events; her phone when the band has gone quiet | `F/` | `e2e/product.spec.ts` ("the real wearer's two weeks"), `engine/tests` (ground-truth nights) |
| **G. Check-in flows** | Today → intro (why the band asked) → questions → rest → cuff → outcome with what to say → why; log a reading; the care team card | `G/` | `e2e/loop.spec.ts` (all three blood pressure outcomes, mastitis, hemorrhage, shock index, self-logged severe reading, messaging), `rules-parity.test.ts` |
| **H. Shipped quality** | A 320×568 phone, a 768 tablet, the console on a phone | `H/` | `e2e/a11y.spec.ts` and the severe-reading loop (WCAG A/AA on every main screen), the 320×568 fit test, error-state tests |
