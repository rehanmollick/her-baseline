# Status

Newest first.

## Sun Dec 6, 4:22 PM CT: pre-demo overhaul (UI, copy and flows only)
- **Palette:** plum and blush tokens everywhere. Muted text is #695a70, because #AFA5BD measures 2.1:1 as text; #AFA5BD is used for borders and on the dark panels.
- **Her app:** silent on a normal day: no mood survey, score tiles or widgets, just a calm week inside her usual and "We'll tell you if anything changes." Sign-in tagline added.
- **Trends:** a band per signal at the engine's own threshold, with dots placed by each night's scored z and direction-aware status lines.
- **Console:** three tiers (On her baseline, Watch, Call now) with counts on the worklist and patients list, and on each row and chart header. The patient chart leads with "What the band saw" for her last three nights.
- **Copy pass:** across both apps.
- **Demo path and checks:** `docs/demo-path.md` is rewritten for Priya's mastitis lead. `web/scripts/demo-check.mjs` runs it in the split view: 26 s on the local production build, 123 s live, both OK.
- **Deploy:** `HB_CARE_LINE` is set on Render. Deployed d391387.
- **Tests:** local e2e 47 passed. Live suite 43 passed with 2 failures, both care-line tests whose assumptions `HB_CARE_LINE` broke. Both are fixed: re-run live, one passes and one skips.
- **Not done:** the mastitis onset is set in the simulator (`engine/`), which was off limits, so night 1 is played before Inject. Live nights take 8 to 16 s each on the free host.

## Sun Dec 6, 3:16 PM CT: demo recorded
- `qa/video/her-baseline-demo.mp4`: 1920x1080, 82.7 s, captions, no audio. It follows `docs/demo-path.md` against the local app from a clean reset, in the `/presenter` split view, then R-01's Signal tab.
- `qa/video/her-baseline-loop.gif`: 12 s, 1440 px, 3.0 MB, from the cuff reading to the red worklist row.
- Both come from `web/scripts/record-demo.mjs`. Neither file is in git; the GIF is ignored like the videos.

## Sun Dec 6, 11:39 AM CT: feature freeze, items 1 to 8
**1–4, done in 17 of the 60 minutes:**
1. **Pulse-shape drift uses earlier nights only.** Leave-one-out is removed from the code, and `test_drift_no_lookahead.py` fails on the old code. No real night's level changed.
2. **The "moved" threshold is 1.25σ, not 1.0σ.**
   - Real nights at Watch or above: before, 81 quiet, 21 mild, 8 watch, 2 check-in; after, 97 quiet, 8 mild, 6 watch, 1 check-in (31 → 15 of 112).
   - Open flags: four of eight bands before, two after (R-17, R-19, both heart rate and breathing over 2σ).
   - The ground-truth nights are unchanged under live (earlier-nights) scoring. In hindsight scoring Nov 25 reads as a single signal, so those two tests now run in the modes the product uses.
   - Healthy simulated mothers: watch rate per night 6.9% → 4.6%, and 1 of 200 got a false check-in. Injected infection on real noise: a check-in by night 3 in 24 of 24 runs.
3. **Care line** (512) 555-0142 is set locally and live. The validator had refused "(512)…" numbers; fixed, with a test. The live suite's care-line tests now restore the clinic's number.
4. **Presenter "Reset demo"** puts everyone back to a clean start. Priya's simulator seed moved 101 → 112, because 101 left her on a watch at every reset; a test checks both demo mothers over a week of reset dates.

**5–8:**
- `docs/devpost.md` (599 words), `docs/pitch.md` and `docs/demo-path.md` are written; the README is updated.
- The number guard now scores the seed with the current engine.
- Deployed. Live suite 45 passed (1 local-only skip); local e2e 47, vitest 66, pytest 88.
- CI was red for four pushes (the new real-wearer drift test failed where there is no raw cache) and is green again since fc0c999. That test now skips without a cache, and a new one checks the shipped seed everywhere.

**Not done, on purpose:** the legacy offline artifacts (`index.json`, scripted S-* stories, `state_vectors`) were not rebuilt. Their scripted care times are fixed clock times that no longer line up with the simulator's night times since last night's real-time stepping fix. Neither app reads them.

## Sun Dec 6, 8:42 AM CT: overnight summary
**Where it stands:** items A to H are done and deployed at https://her-baseline.onrender.com.
- Proof is in `qa/screens/proof/` (an index maps each item to its screenshots and tests).
- Tests: e2e 47, unit 56, engine 82, all in CI. The live suite passes 45 of 45 (1 local-only test skipped).

**How the night went:** after the product was built, I had separate agents review it. Each reported findings, and I verified and fixed each one with a test, most of them shown to fail on the old code.
- **Two code reviews:**
  - privacy (her view is now an allowlist),
  - consent enforcement,
  - state machines,
  - double submits,
  - push ownership,
  - offline cache isolation.
- **A security pass:** the public `/artifacts` data was gated, plus CSRF, push host and input checks.
- **Two UX passes and two first-time-user walkthroughs:**
  - the urgent Call flow,
  - "back to normal" after a resolve,
  - her own messages, and the worklist showing unanswered ones,
  - stale and no-data states.
- **A Sensor Bio engineer's review:** sync costs 1 call when nothing changed, honest R and feature display, atomic cache, retry fixes.
- **Two regression reviews** of the fixes themselves.

**Decisions for you:**
1. **Engine scoring** (not changed, as asked): pulse-shape drift uses future nights, and the 1σ threshold flags too many normal nights. Details are in the 7:45 AM entry.
2. **Care line:** set it on the System page (no redeploy needed). Until then, her Call offers 911 only, and the worklist says so.
3. **Persistent disk on Render:** each deploy reseeds, and the first sync per band is a full pull.
4. **Patient phone numbers:** the console has none to call, which is a product decision.
5. **"No wound" answer:** the infection check-in's wound question would need it, which changes the clinical rules.
6. **`lib/derive.ts`, `state.ts`, `stats.ts`:** unreachable, but they have passing tests. Keep or delete.

## Sun Dec 6, 8:55 AM CT
- **The worklist badge** counts messages waiting for a reply as well as new flags.
- **"Changed" markers** skip a nurse's own actions: each flag now carries who touched it last, which her view never sees.
- **On a phone, every unassigned worklist row has "Assign to me".**
- **Proof screenshots** were regenerated from the current build.
- **The System page says when the next scheduled Sensor Bio pull is due.** Live: "next in 360 min" after a fresh boot.
  - Caveat: each deploy restarts the server and resets the 6 h timer, so with frequent deploys the schedule rarely fires. This is the same persistent-hosting question as decision 3.
- **Her Care tab's empty state** says her own messages show there too.

## Sun Dec 6, 8:17 AM CT: final regression review
No crashes and no privacy leaks. It found two real regressions and some smaller bugs, all fixed:
1. **A partial Sensor Bio pull saved the upload marker,** so the gap was skipped for good. The marker is now saved only after a complete pull, and failed per-day calls count as failures.
2. **Closed check-ins reopened as live calls to action** ("Call 911 now" on a case closed weeks ago). A finished check-in now opens as a read-only record, and the lapsed page says who closed it.
3. **Re-grades never fired for real bands,** because sync re-posts every night. Only nights seen for the first time are exempt now.
4. **The simulator stepped in wall-clock time across daylight-saving switches,** repeating or losing an hour. It now steps in real time, with a test across both switches; December output is byte-identical.
5. **Smaller:**
   - Today never calls a level-2 or unscored night "looked like you".
   - "Add and send to her" can't send twice.
- **Tests:** e2e 47, unit 56, engine 82.

## Sun Dec 6, 7:45 AM CT: a Sensor Bio engineer's review
A separate agent reviewed it as a Sensor Bio engineer would: the API use, raw-PPG processing, the engine and the pipeline.

**Fixed (pipeline and presentation):**
- **Sync calls:** a band with no upload since the last pull costs one `/v1/device-info` call instead of about 45. Checked on a silent band: 1 call per pull.
- **No silent truncation:** a pull that hits the page cap raises instead of dropping the newest records. The cap went from 200 to 1,000 pages, since R-01 has 6.5k records already.
- **Cache and lock:** cache files are written atomically, and the per-band sync lock is shared across bundles.
- **Retries:** no sleep after the last try, jitter added, and Retry-After dates are read. Tested.
- **Signal tab:**
  - The red/IR ratio is shown as her change from her own median, and hidden on untrusted nights. No more calibrated-looking "85.3".
  - Shape features the drift doesn't use (the 50% widths, heart rate) are greyed and marked "not used".
  - The three-wavelength check is described as the quality gate it is: one photodiode, one detector.
- **Her check-in** no longer says pulse-shape drift "can come with rising blood pressure".

**Not changed: about the engine's scoring, which you asked me to keep. These are for your decision:**
1. **Pulse-shape drift is computed leave-one-out over all her nights, future ones included** (`build.py:237,246`). The earlier-nights-only version is computed but unused. The threshold of 2.0 treats correlated features as independent, and the only positive night is also her highest-heart-rate night (a likely confound).
2. **The engine flags normal nights too often:** a 1σ "moved" threshold. The reviewer's null simulation marked 12–13% of perfectly steady nights mild or strong. The project's own figures: 6.9% watches per night in the healthy simulation, 26% of real-band nights. Suggested: calibrate to a target false-watch rate per week, with a small-sample spread correction and a persistence requirement.
3. **Re-scoring:** every ingest re-scores her whole history, so past grades can change. *Done since:* each re-grade is now logged on the care timeline ("re-scored as more nights came in: level 0 → 1"), with a unit test. An engine version on each result is still open.

**The reviewer was impressed by:**
- the GET-only allowlist client, with pseudonymization on arrival;
- the per-pull API telemetry, and the cache kept on a failure;
- the honest negative results (the classifier abstains on wrist data; AUC 0.70 is reported as no better than demographics);
- raw-PPG heart rate checked against Sensor Bio's API.

## Sun Dec 6, 7:23 AM CT: fixes from a second walkthrough (Priya's mastitis check-in, end to end)
- **Closing a case told her "You're back to normal"** while she had suspected mastitis and a GP visit that day. It now says "Your care team has closed this. Follow what they told you."
- **The plan reaches her:** "Add and send to her" next to the note box. The note stays with the team, and the same text arrives in her app as a care-team message.
- **Her check-ins show what the team did** ("Team has seen it", "Team called you", "Closed by your team"). Every one reopens, with real titles ("Infection check"), and an old outcome says what the team has done since.
- **The outcome says "Your care team can see your answers now"**, which holds even when the clinic hasn't set a care line.
- **The nurse sees her No answers too,** and temperatures show in both units ("38.5 °C (101.3 °F)").
- **Left for you:**
  - The nurse has no number to call, because the system holds no patient contact details. That's a product decision.
  - The wound question has no "No wound" answer, which would change the clinical rules.
- **Tests:** the acknowledge/call/resolve e2e test now checks all of this from her side. Totals: e2e 47, unit 55, engine 80.

## Sun Dec 6, 6:54 AM CT: fixes from a first-time-user walkthrough
A separate agent used both apps by clicking, as a tired new mother and as a nurse starting a shift. Fixed what got in the way:
1. **She couldn't write her own message,** only send presets (and a preset sent on one tap). Now she writes in a text box, the presets fill it, and nothing sends until Send.
2. **Her messages never reached the worklist,** only a brief toast labelled with her ID. Now messages waiting for a reply sit on the worklist, by name, until the team answers. The reply box warns when her phone can't be notified.
3. **Call promised a line that wasn't there.** Her care card now says when the clinic hasn't added its number, and the worklist shows a banner with a link to set it.
4. **The patients list called a real band with no data "Quiet".** It now reads "No data".
5. **Today said "Last night looked like you" for a night days old.** It now names the night it describes.
6. **A logged reading didn't say it was saved.** It now says "Saved. One more, please", and why a second reading is wanted.
7. **Nurses can record "No answer"**, and "Called her" is now "Reached her".
- **Her Check-ins tab lists the readings she logged on her own.** Its empty state already said they would show there, and they didn't. Covered in the self-logged reading e2e test.
- e2e test: she writes, it waits on the worklist, the team replies, and it clears. Totals: e2e 47, unit 55, engine 80.

## Sun Dec 6, 6:35 AM CT
- **The clinic sets its own care line on the System page,** stored in the database with no redeploy needed. Her Call buttons dial it, with `HB_CARE_LINE` as the default.
  - Only clinicians can change it, and only to a phone number.
  - e2e test: set a fictional 555-0100 number, her urgent Call links to it, then it's cleared. The auth test covers the new route.
  - The live site is still unset (it needs a real number): your call, now from the System page rather than an environment variable.
- **Tests:** e2e 46, unit 55, engine 80.

## Sun Dec 6, 6:24 AM CT
- **Worklist marks flags that changed since this nurse last looked** (kept per clinician in the browser), for shift handovers.
  - The time is written when she leaves, so live refreshes keep the markers.
  - React's double mount in development is ignored.
  - e2e test: a colleague acknowledges a flag while she's away, and only that row is marked.
- **Tests:** e2e 45, unit 55, engine 80.

## Sun Dec 6, 6:11 AM CT
- **The Python side follows America/Chicago with daylight saving** instead of a fixed −6 h: the simulator, the generator, `build.py`'s daily keys and daytime PPG. I flagged this earlier as left for you.
  - Output for the current window is byte-identical (same hash over 70 simulated nights).
  - A window across the March switch runs cleanly.
  - Engine 80/80 and the number guard pass.

## Sun Dec 6, 5:59 AM CT: latest regression review
No serious regressions. Fixed its five low findings:
- A malformed URL can't make the proxy throw (it got a 404 instead of a possible 500).
- The origin check accepts proxy chains and a dropped default port.
- The Trends "through" header applies to real bands only.
- The sync-failing banner shows the date, and stays off where no Sensor Bio key is configured.
- Re-subscribing refreshes a phone's place under the 5-phone cap.

## Sun Dec 6, 5:52 AM CT
- **Her sheets (night, message, why) are real dialogs:** announced as dialogs, focus moves in, Escape closes them, and focus returns to what opened them. axe can't see a closed sheet, so a keyboard e2e test covers this.
- **The whole suite against the live URL:** 41 of 41, with 1 local-only test skipped. Totals: e2e 44, unit 55, engine 80.

## Sun Dec 6, 5:37 AM CT
- **The worklist warns when the Sensor Bio integration itself is failing** (the last three pulls all failed): "Sensor Bio sync is failing since 5:35 AM (API key refused). Real bands' new nights are not arriving, so their quiet is not real." It links to System, and a unit test covers when it shows and clears.
- **README** has a privacy and security section in one place.
- **The chart says when check-ins can't reach her phone,** so the care team knows to call instead of waiting on an answer. That's true for every real band today, since none of their wearers use the app yet.
- **Today asks her to turn on notifications until a check-in can actually reach her.** Her view now says whether she's reachable (a push subscription or an ntfy topic, with notifications on). Tested locally; the test is skipped against a deployed site, where an ntfy topic would mean real messages to ntfy.sh.
- **Trends' week of moods** steps calendar days, so a daylight-saving day is never skipped.
- **Tests:** e2e 43, unit 55, engine 80.

## Sun Dec 6, 5:26 AM CT
- **Proof set:** `qa/screens/proof/` has screenshots of the current build for items A to H, with an index mapping each item to its screenshots and tests. The old `qa/screens/product` folder is gone.
- **Fixed while making it:** the outcome offered "Add your cuff reading" after a severe reading had already routed her. It now appears only when her answers routed the check-in before any reading. A test assertion covers it.

## Sun Dec 6, 5:21 AM CT
- **An overdue check-in reads as overdue:** the patient's status says "No answer" (or "No cuff reading") in the list and chart, not "Check-in sent".
- **Settings warns plainly when nothing reaches her phone yet** (no push, no ntfy), so she could miss a check-in.
- **README:** `HB_CARE_LINE` is needed for a real deployment, and it says what Call does without it.
- **Tests:** e2e 42, unit 54, engine 80.

## Sun Dec 6, 5:17 AM CT: security pass
A separate agent probed the running app (black-box) and read the code. It found nothing critical in production. Fixed:
- **The artifacts gate could be bypassed with a differently cased path** (`/Artifacts/...`) on a case-insensitive dev disk. The proxy now checks the path itself, case-insensitively. Tested.
- **Push subscriptions could point the server at any https host** (a blind probe of internal hosts). Now:
  - only the browsers' push services are accepted (FCM, Mozilla, Windows, Apple);
  - at most 5 phones per mother, oldest dropped first;
  - an 8 s send timeout.
- **CSRF:** request bodies must be JSON (a cross-site form can only send text/plain), and a foreign Origin gets 403. Verified live behind Render's proxy.
- **Input:**
  - Messages require text (a missing one used to be stored as "undefined").
  - The one-tap answer is limited to the app's own option.
  - Pulse is range-checked.
  - Runtime faults return "bad request" instead of echoing internals.
- **Push text:** a care-team push says "Open Her Baseline to read it" and never carries the message, matching the comment that payloads never carry health data.
- **The reviewer checked and found sound:** signed sessions with constant-time compares, cookie flags, every cross-tenant path, prepared statements throughout, no `dangerouslySetInnerHTML`, safe filenames, and secrets kept server-side.
- **The whole suite against the live URL:** 41 of 41. Totals: e2e 42, unit 54, engine 80.

## Sun Dec 6, 4:56 AM CT
- **Privacy: the engine's data files were public.** `/artifacts/patients/R-05.json` and the rest (the real bands' pseudonymized nights, raw-PPG summaries) could be downloaded without signing in, because static files skip the API's session checks.
  - A Next proxy now requires a clinician session for `/artifacts/*`. Verified live: anonymous requests get 401.
  - An e2e test covers anonymous users, mothers and clinicians.
- **Removed** the five create-next-app placeholder icons from `public/`.

## Sun Dec 6, 4:50 AM CT
- **An overdue check-in on the console has a "Message her" action** that opens the conversation (e2e test).
- **Closed flags** keep their notes without a note box inviting more.
- **Small phones:** the orb gives way on short screens, so her status, the reason and the Call button are all on the first screen at 320×568.
- **README screenshots** come from the current build.
- **Worklist "Assign to me"** in one click (e2e test).
- **Front-end performance on the live free tier:** her app's first contentful paint is 0.66 s (TTFB 115 ms, 149 KB of JS); the console's is 0.32 s (180 KB of JS).
- **Live suite:** 37 of 38 on the first run. The one failure was a test reading the first toast while the five-minute overdue sweep's toast arrived; the tests now look for their own toast. Totals: e2e 39, unit 54, engine 80.

## Sun Dec 6, 4:37 AM CT: second UX pass
- **Stale data now looks stale on both sides:**
  - The console marks a real band with no night in over a day: "No night since Dec 3" in the patients list, and with the count of missed nights in the chart header. "API checked 5h ago" replaces "synced", which read as fresh data.
  - Her Trends says "Through the night of Dec 3" when the data is old, and opens with the same calm sentence Today uses.
  - "Waiting for your band" now applies to real bands only, matching the console.
- **The silent-band rule:** a real band with no night in over 36 h. Simulated patients are excluded everywhere.
- **Wording:**
  - The Timeline keeps acronyms ("HRV", not "hRV").
  - Empty states are plain ("No check-ins sent to her yet").
  - The locked consent says "Required while you are monitored", and "ntfy instead" became "Or use the ntfy app".
  - The cuff hints are dashes, so the fields don't look filled in.
  - The Signal tab says the raw panel is a sample and what the night picker controls; heart rate is shown to a tenth.
- **Layout:** the System cards stack and their table cells don't wrap; the battery line stays on one line.
- **Kept on purpose:** a watch raised only by a mild or short night shows as "Mild night" / "Short night" rather than "Watching", so a nurse can tell it from a persistent one.

## Sun Dec 6, 4:18 AM CT: fixes from a regression review of tonight's diff
It found no serious regressions. Fixed:
- **Catch-up syncs:** when a band was offline and several nights arrive at once, only the newest acts live. The earlier ones are history (their own time, no push), so she's never pushed a check-in that a later night in the same batch closed. The test fails on the old code.
- **A watch acknowledged before it became a check-in** stays out of her view. Care actions now record the flag's kind at that moment.
- **Sweeps** are each guarded on their own and log failures.
- **Overdue check-ins** no longer reset a flag the team has already acknowledged or called.
- **Silence is checked on real bands only.** Simulated patients' nights come from the presenter, so they no longer fill the "no night" strip or get band nudges.
- **Left alone (cosmetic):** fixed-24 h steps in charts and the postpartum day count can be an hour off on the two daylight-saving switch days. Database keys aren't affected.
- **Tests:** e2e 39, unit 54, engine 80.

## Sun Dec 6, 4:04 AM CT
- **Found by the live suite: a failed first seed left the wearer with 1 timeline event instead of 14.** A seed attempt stored R-01's nights, then failed before scoring them (most likely a cold Python worker on the free tier). The retry treated Dec 4 as "already seen", so the other 13 nights counted as older and were never acted on. Now only scored nights count as seen.
  - A test reproduces the stored-but-unscored state, and it fails on the old code.
  - The per-patient ingest lock now lives on `globalThis`, so every bundle shares it.
  - The live site now shows 14 events for R-01.
- **The server log now says how the first-start seed went,** and a failure retries once after 15 s. On Render's free tier a fresh boot logs "[seed] ready in 18.6 s".
- **Live-connection test** allows for Render's proxy, which reports a disconnect at the next 15 s heartbeat.
- **The whole suite against the live URL:** 37 of 38 on the first run. The one failure was this timing; it passes now. Totals: e2e 39, unit 52, engine 80.

## Sun Dec 6, 3:47 AM CT: fixes from a fresh-eyes UX review
A separate agent browsed both apps at phone, tablet and desktop sizes and reported its top 10 issues. Fixed:
1. **Her urgent Call could reach no one.** With no care line configured, it showed a pretend call screen. Now it's a real `tel:` link, or an honest screen that leads with Call 911 on an urgent result. It covers the tab bar, and the hydration error on `/app/care?call` is gone. An e2e test checks it.
2. **"Call now" didn't say why.** Today now says "Your reading was 165/110, with a headache", from her own data, and hides the calm night card that contradicted it.
3. **The week strip named nights by the wake-up day.** It now uses the evening the night began, like every other screen.
4. **The Why panel read like engine output.** It now leads with what she reported and the rule outcome, then "What the band saw" at clinical precision (69 bpm, 15.4/min, 0.1 σ).
5. **On the worklist, an unacknowledged call-now row looked like the watches.** It now has a red band (the tint keeps its red text at 4.6:1, and the a11y test now covers an urgent row). Ages read in hours under a day, then days.
6. **The chart's status pill looked like a button.** It's now a label beside her name.
7. **Demo wording removed:** "hackathon volunteer", "team wearer", the repo path on the Signal tab. Real bands read "Real Sensor Bio band", even on existing databases.
8. **Tablet (768 px):** the sidebar gives way to the top bar, so the chart has room. "How you felt" says how to fill it in. Check-ins is headed "Your answers and readings".
- **Not changed:**
  - The clinician table keeps clinical wording ("better than usual") while her Trends says "lower than your usual": different readers.
  - The chart's temperature stays in °C for clinicians.
- **HB_CARE_LINE:** the deployment still has no clinic number set. It needs a real one, so it's your call.

## Sun Dec 6, 3:26 AM CT
- **System page, Sensor Bio API cost per pull,** from the client's own call log: p50/p95 latency, HTTP version, status codes, bytes, and calls per endpoint.
  - Live R-05 pull from the deployed server: 177 calls (a full pull after the deploy), p50 146 ms, p95 212 ms, all HTTP/2, all 200.
  - Local: 44 calls, p50 165 ms. 20 of the 44 go to `/v1/biometrics` (paged).
  - Stored in a new `sync_runs.api` column (an additive migration). Python test added.
  - **Checked against the API:** `/v1/biometrics` returns 50 records per page whether `limit` is 1000 or 5000, so a bigger page size can't cut calls. Three days is about 860 records in 19 calls. The client follows the API's `next` links, so nothing changes.
- **Tests:** e2e 38, unit 51, engine 80.

## Sun Dec 6, 3:21 AM CT: fixes from a second independent review (her app, console, remaining routes, simulator and sync)
1. **A double-tapped Save recorded the cuff reading twice.** A double-tapped 85/55 counted as "low twice" and routed her to a call. Save now locks while sending, and the server treats the same numbers within 30 s as one reading. The test fails on the old code.
2. **Push stayed with the previous account after sign-out.** One mother's messages kept arriving on the next account's phone. Now:
   - sign-out unsubscribes;
   - opening her app re-binds the phone's subscription to whoever is signed in;
   - a mother can only remove her own subscription.
3. **A failed Sensor Bio call erased the cached last 3 days** before the nights were rebuilt. The cache is now kept and the run is recorded as partial, with a Python test.
4. **The offline cache could show the last account's record.** The service worker now clears her data on any sign-in, sign-out or account switch, from any page. The test fails on the old worker.
5. **The simulator's state file wasn't safe.** Writes are now atomic, progress is saved per patient, failures return a JSON error, and the server runs one simulator at a time. Python test added.
6. **Her check-in screens:**
   - A lapsed check-in said "All clear"; it now says it closed.
   - A blood-pressure check-in routed by her answers lets her come back and add the cuff reading.
   - Today leads with a call the team hasn't picked up yet.
7. **Smaller:**
   - A failed note keeps its text.
   - Enter on a focused button no longer opens the worklist row.
   - Rough-night and quick messages can't double-send.
   - The notification test reports failures.
   - The session cookie is Secure on https, verified live.
- **The reviewer checked and found correct:** the outcome screen's urgency modes, the what-to-say sentences, temperature units, ownership checks on every `/api/me` route, and clinician-only routes.
- **The whole suite against the live URL:** 37 of 37. Totals: e2e 38, unit 51, engine 79.

## Sun Dec 6, 2:55 AM CT: fixes from an independent code review
A fresh review of `lib/server` and the API routes (by a separate agent that didn't see my reasoning) reported seven bugs and three smaller ones. I checked each against the code, fixed it, and added a test; where it made sense, I confirmed the test fails on the old code.
1. **A clinician's note could reach her.** The note box doubles as the resolve note, and her view passed resolutions and event notes through. Her view is now an allowlist: her own entries, her check-ins and outcomes, the team's replies, and acknowledge, call or resolve on flags she can see, with no notes. No clinician free text ever reaches her app or export.
2. **Watches leaked to her.** Acknowledging a watch pushed "They will call you" to her phone, and clinician actions on watches showed in her feed. Now nothing about a watch reaches her.
3. **The fast daytime (bleeding) pattern ignored check-ins off.** It shares one helper with nightly changes now, and it re-surfaces the care team's flag as urgent.
4. **Re-scored older nights were acted on as current.** Sync re-posts recent days, so an older night changing level could expire today's check-in or ask about the past. Only her current night is acted on; a late or re-scored older night is logged, marked "arrived late, not acted on". The test fails on the old code.
5. **"Waiting" check-ins never timed out.** She answered but never sent the cuff reading, and it blocked every later check-in. These are now reminded and go overdue like unanswered ones, and the console says the cuff reading is owed.
6. **Every extra cuff reading reset the routed flag to new,** even after the care team acknowledged or resolved it. It now escalates only when a reading is more urgent, and opens a new flag if the old one was closed.
7. **Mood consent was checked when moods were read.** Turning sharing on revealed earlier private moods, and the clinician stream heard that a private mood happened. Consent is now stamped on each mood when she logs it, and the bus has a mother-only audience.
- **Smaller:**
  - Response time starts when a flag became a call.
  - Her export carries all her events, not the app's recent 400.
  - Times follow America/Chicago's daylight-saving rules instead of a fixed −6 h, with tests for both seasons and the switch days.
- **Not changed (flagged):** the Python pipeline also uses a fixed −6 h (simulator, daily steps in `build.py`, daytime PPG). It's correct for all current data, which is standard time, but it would be an hour off in summer. Changing it touches the shipped generator and data you asked to keep.
- **The whole suite against the live URL:** 36 of 36. Totals: e2e 37, unit 49, engine 77.

## Sun Dec 6, 2:30 AM CT
- **A silent band, from her side:**
  - When nothing has arrived for over 36 h, Today shows a gray orb and "Waiting for your band: Nothing since the night of Dec 3. Is it charged and on your wrist?" It used to say "On your baseline", which the app couldn't know.
  - She also gets one push nudge per gap, from the five-minute sweep. It's logged on the care timeline, and a unit test checks it fires once per gap.
  - Mild-night wording no longer says "today" ("A small change. Nothing for you to do.").
- **Tests:** e2e 37, unit 41, engine 77.

## Sun Dec 6, 2:24 AM CT
- **No data is not a quiet night:** the worklist lists every patient whose latest night is over 36 h old, longest silent first, each linking to the chart. Right now that's three real bands (R-01, R-21, R-32) and the simulated patients the simulator keeps behind. Unit and e2e tests cover it, and the API doc has the new fields.
- **Push on iPhone:** Settings now says how to get it (Share, Add to Home Screen, open from there), since iOS gives Web Push only to installed apps. Other browsers without push are pointed to ntfy. Checked with iPhone emulation.
- **Presenter on a narrow screen:** the controls wrap and the phone shows alone, sized to fit. No page in either app overflows sideways at 360, 768 or 1024 px.
- **Tests:** e2e 36, unit 40, engine 77.

## Sun Dec 6, 2:17 AM CT
- **Small phones (320×568, iPhone SE first gen):**
  - The cuff keypad slid under the Save button. Now the flow's content area scrolls rather than overlap at any height, and short screens get a compact keypad and number fields, so 0 and delete stay on screen.
  - The call-now outcome is compacted on short screens, so Call and Back both fit.
  - Nothing overflows sideways on any of her screens.
  - A new e2e test measures all of this. The flow-screenshot script takes `VIEWPORT=WxH`.
- **Tests:** e2e 35, unit 39, engine 77.

## Sun Dec 6, 2:12 AM CT
- **Hardening for a real deployment:**
  - **Request bodies** are capped at 2 MB while streaming (413), with or without a Content-Length. The largest real request is about 300 KB.
  - **Security headers** on every response: nosniff, referrer policy, framing limited to this site (the presenter still embeds both apps), permissions policy. Verified on the live URL.
  - **Retry-After:** the Sensor Bio client honors it on 429 and 5xx (capped at 30 s), with backoff as the fallback, tested with a mock transport.
- **Dead demo redirects removed** (`/quiet`, `/roadmap` and others pointed at deleted pages); they now 404, and a test checks it.
- **The whole suite against the live URL:** 33 of 33. Totals: e2e 34, unit 39, engine 77. CI runs all three.

## Sun Dec 6, 2:02 AM CT
- **CI now runs the end-to-end suite on every push:** a production build, the Python engine and Chromium. 32 of 32 passed on the first run (1.5 min). It also runs ruff on the engine for errors and unused names; five unused imports were removed, and engine tests are unchanged at 75.
- **The patients test now really checks sorting,** by name.

## Sun Dec 6, 1:56 AM CT
- **The °F/°C setting was a dead control; now it works everywhere she sees a temperature:** Trends (value and usual range), the last-night card's change, check-in history, the thermometer's default unit, and the what-to-say sentence. Changing it reaches her open app over the live stream. Unit and e2e tests cover it.
- **Audit of every other control:** notifications (honored in `notifyMother`), assignment, sort and filter, messaging, the call buttons and the presenter controls all do what they say.
- **Tests:** e2e 32, unit 39, engine 75.

## Sun Dec 6, 1:51 AM CT
- **Consent is enforced, not just stored.** Before, two of the three toggles changed nothing.
  - **Check-ins off:** the band never asks her. A level-2 change becomes a check-in flag for the care team ("she has check-ins off: reach out"), logged on the timeline, without stacking.
  - **Mood sharing off** (now "Share my daily mood"): her mood is kept for her own Trends, never shown in the chart, and never published to the console.
  - Messages always reach the team, since sending one is an explicit act.
  - Settings live in one module (`lib/server/settings.ts`).
  - Unit and e2e tests cover both.
- **Download my data** in Settings: her whole record as JSON (nights with the engine's verdict, check-ins, readings, moods, messages), built from her own view, so nothing care-team-only. Tested, including that no watches or notes leak.
- **Tests:** e2e 31, unit 37, engine 75.

## Sun Dec 6, 1:44 AM CT
- **Check-ins tab:** each check-in says why it was sent ("Sent because: …"), and an unanswered one past due reads "No answer for 14 h: reach out", matching the flag card. The overdue rule is computed on the server, the same one the sweep uses.
- **Live stream:**
  - A dead connection now unsubscribes on the next heartbeat instead of throwing from a timer.
  - The System page shows open live connections.
  - A test checks that closing a tab releases its connection.
- **Sensor Bio etiquette:** a manual pull within a minute of the last good one is refused (each pull is about 50 API calls). Checked on the live site: one R-05 pull went through, and the immediate second was refused.
- **Found on the live site:** each band's first pull after a deploy is a full-history pull (177 calls, 26 s), because the free plan's disk is ephemeral and the stream cache starts empty. Fixing it needs either a persistent disk or shipping the pseudonymized streams in the image. Documented, not changed.
- **Tests:** e2e 29, unit 34, engine 75.

## Sun Dec 6, 1:35 AM CT
- **Worklist from the keyboard:** j/k move, a acknowledges, Enter opens. The cursor follows the flag when acknowledging re-sorts the list. There's a hint on desktop and an e2e test.
- **Engine worker resilience is tested:** after a SIGKILL the next call starts a fresh worker, and a scoring call in flight fails within milliseconds instead of hanging for the 30 s timeout.
- **Left alone on purpose:** `lib/derive.ts`, `lib/state.ts` and `lib/stats.ts` (about 1,000 lines from the demo-clock era). The app never imports them, but they carry their own passing tests (a port of the engine's state logic), and the brief says to keep the existing tests. Your call whether they go.
- **Tests:** e2e 27, unit 32, engine 75.

## Sun Dec 6, 1:31 AM CT
- **The check-in flow and both sign-in screens are WCAG A/AA clean too.** axe checks the intro, question, cuff and outcome screens inside the severe-reading test.
  - Question progress is a real progressbar.
  - The checker waits for entrance animations to settle.
- **The whole suite passes against the live URL:** 25 of 25 (loop, product, auth, a11y).

## Sun Dec 6, 1:21 AM CT
- **Accessibility:** WCAG 2 A/AA clean on every main screen of both apps, checked by axe in a new e2e spec.
  - The muted gray went from #80848c to #63676e, and the alert red from #e5484d to #cf3238, so both pass 4.5:1 contrast on every background they sit on.
  - The Signal tab's night picker is a real tab list.
  - Dim captions in the dark panels went from 40–45% to 55% white.
- **Tests:** e2e 25, unit 30, engine 75. CI is green.

## Sun Dec 6, 1:10 AM CT
- **Check-in reminder:** one push to her phone halfway to overdue (6 h, or 2 h for a cuff check), never once the check-in is already the care team's. It shows on the care timeline, not in her feed.
- **Her check-in reasons in plain words,** e.g. "The shape of your pulse changed on 2 nights, which can come with rising blood pressure".
- **Phone layouts:**
  - Why becomes one stacked row per signal.
  - On the Signal tab: stats in a grid, header buttons on one line, and the raw PPG window stays readable and scrolls sideways.
- **Auth tests:**
  - With no session, every route returns 401.
  - A mother's session opens nothing on the care side.
  - One mother cannot answer or read another mother's check-in.
- **The build no longer rewrites `tsconfig.json`:** the committed one already has the build's type paths.
- **Tests:** e2e 23, unit 30, engine 75.

## Sun Dec 6, 12:59 AM CT
- **Her check-in says why the band asked**, in her words (e.g. "Heart rate and breathing off your usual"), on the intro screen and in Why on the outcome.
- **Why on the console says which way each signal moved:** "2.64 σ below", not "+2.64 σ" on a lower HRV.
- **Trends:**
  - The sleep bars had no height (a percentage of an unsized column). They now show, with last night's hours.
  - Nights are named the same way everywhere in her app: the night of the evening it began.
- **Console on a phone:** the chart tabs stay on one line, and worklist rows show the whole reason.
- **Response time is a true median,** counting only clinician actions, with a unit test.
- **The focus ring yields** to components that draw their own (no double ring on the cuff).
- **Tests:** e2e 20 local and 19 against the live URL, unit 28, engine 75.

## Sun Dec 6, 12:45 AM CT
- **Rules parity test:** the clinical rules live in the Python engine and in the TypeScript port that answers her check-ins. A vitest case runs 200+ cases through both: every single-symptom answer, cuff readings across the thresholds, the shock index and the thermometer. Both decide the same.
- **Timeline:** any night opens to the engine's computation for that night, quiet ones included.
- **Worklist:** how many flags needed a call in the last 7 days, and the median time to acknowledge one.
- **Tests:** e2e 20, unit 27, engine 75.

## Sun Dec 6, 12:36 AM CT: hardening, found by running the suite against the live site
- **The CSV export never reached the repo:** its route folder `nights.csv` matched the `*.csv` ignore rule. It moved to `/api/patients/:id/export`, and I checked that no other source file is ignored.
- **The first sign-in after a deploy took over 15 s** (it waited for the first-start seed). Seeding now starts in the background at boot, and sign-in never waits; it takes 0.17 s on a fresh deploy.
- **Double submit on a slow network:** her question buttons now lock while her answers are sending.
- **Error states:**
  - Her app says when a check-in, reading, mood or message fails, and lets her retry. A message shows "Sent" only once it was.
  - The console toasts a failed action, note or reply.
- **One visible keyboard focus ring** across both apps.
- **Tests:** e2e 20 local, 19 against the live URL (the notifications spec needs a local mock), unit 26, engine 75.

## Sun Dec 6, 12:05 AM CT
- **Band status from `/v1/device-info`, through the same pipeline:** sync posts battery and last upload with the nights. The console shows both on every real band and marks one silent for over a day: no data is not quiet.
- **Signal tab, three-wavelength cross-check:** a burst counts only when all three wavelengths agree within 2 bpm. Nights without enough agreement are excluded from the pulse-shape baseline. Our raw-PPG heart rate sits within about 1.5 bpm of Sensor Bio's API on most nights.
- **System page:** engine round trip, sync runs (trigger, API calls, duration, outcome), ingest by source, and notifications sent.
- **Sensor Bio sync:** all 8 real bands synced through the pipeline: about 50 API calls and 7 to 13 s each.
- **Tests:** e2e 19, unit 26, engine 75. CI is green.

## Sat Dec 5, 11:56 PM CT: polish on the product
- **Her check-in:** a blood-pressure check-in takes the cuff even after her symptoms route it the same day, so a severe reading escalates to "call now". The outcome screen tells her what to say in a real sentence ("I had a baby recently and I have a headache. My blood pressure is 165 over 110.").
- **Pulse on every cuff reading:** the shock index applies to check-ins and to her own readings.
- **Calling:** her Call buttons dial the clinic's care line (`HB_CARE_LINE`). With none configured, the app says so; the pretend call screen is gone.
- **Offline:** her installed app opens with her last data and shows an offline banner. Her cached data is cleared when she signs out.
- **Messages both ways:** the care team replies from the chart; she sees it in her Care team thread and gets a notification.
- **Console:**
  - CSV export of a patient's nights with the engine's verdict on each.
  - Last Sensor Bio sync shown on the patient list.
  - The timeline names each night and its grade, e.g. the wearer's night of Nov 25 is a mild change and Nov 28 a clear multi-signal change.
  - Why names the pattern rule when a pattern raised the level.
- **Engineering:**
  - `GET /api/health` reports the database and the engine round trip (1 ms), and Render now health-checks it.
  - API reference in `docs/API.md`.
  - CI's web job now installs Python, since the ingest tests use the engine worker. CI is green.
  - A worker that can't start now fails calls at once instead of timing out.
  - Lint is clean.
- **Security fix:** an unknown flag action used to resolve the flag. Actions and assignees are now validated, with tests.
- **Tests:** engine 75, unit 26, e2e 18 (now including offline and two-way messages). Every deploy is checked against `/api/health`.

## Sat Dec 5, 11:40 PM CT: D, C, E, presenter, deploy
- **D. Signal tab** (R-01, real raw export). `engine/herbaseline/ppg/signal_lab.py` runs the unchanged `band.process_night` over 11 nights: 21.5M samples, 31,742 beats detected, 26,582 kept. The tab draws:
  - 30 s of raw green/red/IR with every beat marked (kept or rejected), and the accelerometer-gated motion bins shaded;
  - each night's average beat over her other nights, with 10 shape features in real values;
  - the red/IR ratio as a relative oxygen index, labelled "not SpO2", with signal quality;
  - per-night processing counts.
- **C. Notifications:** Web Push (VAPID keys in the database), an ntfy fallback, and a test send in Settings. An engine check-in notifies her phone, and the e2e test checks delivery through a local mock. Lock-screen text never carries health data.
- **E. Why panel** on every flag: each signal's value, her baseline (median, range, nights), deviation in σ, what it counts as, the rule fired, how many systems agreed, confidence with its reasons, and the routing rule with what she reported.
- **Unanswered check-ins** become the care team's to chase after 12 h (4 h for a cuff check): a "No answer" mark, a toast, and a timeline event.
- **Hemorrhage on the same pipeline:** awake daytime samples ride along with nights, and the engine worker runs the fast-pattern detector. Example: "Heart rate up 19 bpm over 2.5 h, pulse 34% weaker".
- **Pulse on every cuff reading:** the shock index applies to check-ins and to readings she logs herself.
- **Presenter** (`/presenter`, hidden): simulator controls, and her phone frame next to the console. Each role now has its own session cookie, so one browser can be both.
- **README** rewritten for engineers: architecture, data flow, how Sensor Bio data is used, run and test, layout.
- **Deployed** at https://her-baseline.onrender.com.
  - Render's health check pointed at a deleted route, and one deploy served stale code until a clean-cache build.
  - Two Render quirks remain: the free plan's disk resets on restart, so it re-seeds; and auto-deploy is off, so each deploy is triggered by hand.
  - 15 e2e specs pass against the live URL.
- **Tests:** engine 75, unit 26 (ingest, events, worklist, overdue, restart), e2e 16 on a production build.

## Sat Dec 5, 11:05 PM CT: a real product (A and B)
- **Two apps, no demo scaffolding:**
  - `/app` is her installable app: manifest, icons, service worker, full screen with no drawn frame. It has sign-in (Maya, Priya, or the team wearer R-01), tabs for Today, Trends, Check-ins and Care team, plus Settings with consent that persists. The check-in, cuff, thermometer, outcome ("what to say"), mood, log-a-reading and message flows moved in.
  - `/care` is the clinician console:
    - sign-in;
    - a worklist of flags (watch, check-in, routed) moving new → acknowledged → called → resolved, assignable, with notes;
    - a patient list with search, filter and sort, and Sensor Bio sync;
    - a patient chart with Overview, Signal, Timeline and Check-ins tabs;
    - live updates, with a toast when a patient responds.
- **SQLite** (`node:sqlite`, `data/app.db`): patients, nights, checkins, readings, flags, notes, events, sync_runs, push_subs. It survives restarts.
- **One ingestion path, `POST /api/ingest`** (service token): it stores the nights, re-scores the patient with the unchanged engine in a long-lived Python worker, then turns new results into flags, check-ins and events.
  - The Sensor Bio sync (on demand, and every 6 h) posts there.
  - The simulator service (`engine/herbaseline/simulator.py`) posts there too.
  - First start seeds the real bands from `engine/seed/real_nights.json` (full precision) through the same function.
- **Removed:** the demo clock, story mode, captions, the landing page, the old pages and their components.
- **Tests:**
  - Engine: 75 pass.
  - Unit: 25 pass, including new ingest tests for engine results, idempotency, validation, check-in → rules → flag, worklist states, and data surviving a restart.
  - e2e: 12 new specs, run against a production build with its own database.
    - The three cuff readings run through simulator → engine → phone → console within 1 s.
    - Acknowledge, call and resolve show on her phone; mastitis paths; a self-logged severe reading; auth and privacy; the real wearer's history; search and filter; consent persistence; the manifest.
  - The old e2e specs tested the removed demo UI and were replaced by these.
- **Bug found by the new tests:** a severe cuff reading after symptoms had already routed "call today" could not escalate. A blood pressure check-in now keeps accepting readings, and a more urgent one re-raises the flag.
- **Simulator time:** a reset leaves 4 nights of headroom before today, so "advance" plays real nights in order and never posts a night later than last night.

## Sat Dec 5, 10:20 PM CT: items 4 to 9 done
- **4. Her app, every day.** Below the orb:
  - Last night in plain words ("Heart rate, breathing and temperature looked like you."). A quiet watch is never hinted at.
  - "How are you feeling today?" with 5 faces. The care team sees it as a 7-day row.
  - "Log a blood pressure reading", anytime. The same blood pressure rule as a check-in decides it, and a severe one reaches the care team and routes.
  - Her week (7 tappable nights), and a care-team card with Message (quick replies) and Call.
  - The care side shows all of it under "From her phone".
- **5. Plain words.** One-sentence headline on every patient page and in story mode, e.g. "Pulse shape drifted 2 nights. Cuff read 152/96 with a headache." Tiles lead with "Well above usual" / "Her usual"; the number is small underneath. The chart's usual range is a labelled green band with "↑ further from her usual".
- **6. Sensor Bio on stage.**
  - Heartbeat-shape overlay: her usual beat against last night's, "from Sensor Bio raw PPG, 50 Hz". It's on Maya's page, in her "Band notices" beat, and on R-01's page. For a simulated mother, the usual beat is our wearer's real wrist beat and the drift toward the PPG-BP high blood pressure beat is simulated. The card says so.
  - The three-wavelength strip sits next to the overlay.
  - The ward header says "N of M real band nights stayed quiet". One "Sync from Sensor Bio" button pulls every real band, three at a time, with a progress bar. The API was slow tonight (up to 98 s per band).
- **7. Quiet by design** is an optional 6th story beat. R-01, Nov 29 (long drive, hard late workout, poor food): fixed limits (MEWC oxygen under 95%) alarm, and would alarm on 10 of its 14 nights. Her Baseline asked on 0.
- **8. About:** 3 items. How it works (the loop as one animated diagram), Built on Sensor Bio (endpoints with real call counts, signals, raw-PPG pipeline with live visuals), Limitations and roadmap (mental health check-in, continuous blood pressure on a future band, a postpartum dataset for Sensor Bio, a pilot). 7 old pages and every component only they used are deleted; old URLs redirect.
- **9. Bugs:** all four fixed in the story-mode commit, each now covered by a test (clean state on load, clock moving back, headache-only reason, Reset matches open time, no bare loading screen).
- **Tests:** e2e runs against a production build on :3100 (`npm run e2e`). The dev server's recompiles were hot-reloading pages mid-click and made tests flaky. 25 e2e, 75 engine and 19 unit tests pass; the number guard passes.

## Sat Dec 5, 8:10 PM CT: story mode (items 1 to 3)
- **A way in.** `/` is a landing page: the name, one sentence, and two doors: "Follow Maya's week" and "Explore the ward". The ward moved to `/ward`.
- **Story mode** (`/story/maya`, `/story/priya`): her phone on the left, her care team's view on the right, both live. A 5-step bar runs along the top.
  - Next moves the clock to the next moment in her own data. When it's the viewer's turn, Next waits and a hint points at her phone or the care side.
  - Captions are 10 words or fewer, and a test checks every beat.
  - The beat is read from live state, never from a script: answers and readings are typed by the viewer and the rules decide.
- **Names.** Maya (S-02, 34, first baby) and Priya (S-01, 29, breastfeeding). Ana (S-03) and Grace (S-04) are in the ward only. Ages and births come from each vignette; the first names are ours. Names show on the phone greeting, ward cards and the patient page. Real bands stay R-xx.
- **Nav:** Story, Care team, About. About has 3 items (pages rebuilt in item 8). The free clock shows only on the ward, patient pages and her app alone.
- **Bug fixes from your run:**
  - Stale state: the server starts clean at the default moment on every boot, and a story start clears that patient. Moving the clock back now erases events after the new time.
  - "Headache, vision" with only a headache: ward reasons now come from her actual yes-answers and readings.
  - Open time vs Reset time: both now use the one default (Nov 28, 9 AM).
  - Blank "Loading…": the phone shows a skeleton of its home screen, and the landing page preloads both stories.
- **Tests:** `e2e/story.spec.ts` covers the landing, every beat of both stories, the care team acting, Restart, clean state on load, the clock moving back, and Reset matching the open time. 18 e2e tests pass.
- **Screenshots:** `qa/screens/story/`.

## Sat Dec 5, 7:45 PM CT: deployed, and the ward is honest about real bands
Public link: https://her-baseline.onrender.com (Render, one Docker container, free plan).

Deploy:
- Not Vercel: its serverless instances can't share the live state between her phone and the care team, and can't run the Python engine for Sync. One container runs exactly like the laptop.
- The key and the band-to-user-id map reach the server only as Render secret files. The map covers the 8 ward bands, not all 47. Nothing under `data/` is in the image.
- Checked the served pages and JSON for every real user id and the key: none found. The loop tests (6, two browsers) pass against the live URL.
- Differs from local: the server sleeps after 15 min idle (first load about 1 min). A restart or redeploy resets the demo state. Everyone with the link shares one demo. R-01 can't sync there (needs the raw export). The first sync of a band after a restart is a full pull (R-05: 174 calls, 42 s). Every push to main redeploys.

Item 1 (ward credibility):
- Cause: heart rate and HRV move together after a drink or a late workout, and the engine counted them as two signals. 13 of the strong real watches were mostly that.
- Fix: they now count as one body system. Alone they reach a mild watch at most, never a strong flag or a check-in. All ground-truth tests pass (Nov 26 is still a mild watch).
- Real check-ins drop from 3 to 1. The one left is R-32 on Dec 1: heart rate 9 sigma above usual, breathing up too.
- Watches stay about 1 in 4 real nights. Most are mild or short-night, and the ward shows them calmly: grey card, hollow dot, the reason in words ("Only 3.5 h asleep", "Heart rate and HRV").
- New strip on the ward: every real night as a dot, and "X of Y real nights stayed quiet" / "never asked her anything" up to the clock.
- Not done: low-confidence short nights still open a watch. A test requires it ("a new mother's worst night is often her shortest"), so I kept it and made those watches calm.

## Sat Dec 5, 12:15 PM CT: the loop is complete and tested both sides

All six goal items are met and covered by `web/e2e` (11 tests, all pass, two separate browser contexts, 1 s limits where "within a second" is the claim):
1. **Phone check-in and cuff, care team updates within a second.** `loop.spec.ts`: 118/76 + 116/75 stands down, 150/95 + 148/94 routes same day, 165/110 says call now.
2. **Acknowledge and Resolve reach her phone.** Same spec: "Your care team has seen this", then "closed this".
3. **Sync from Sensor Bio.** `ward-sync.spec.ts` presses Sync on a real band: 49 to 66 API calls, about 8 to 12 s, the engine re-scores every night, every open window sees the result. Today's pull matched the shipped nights exactly for R-01 and R-05 (no new nights uploaded yet). Synced data lands in `data/live/` (gitignored) and is served in place of the shipped file; shipped artifacts and the number guard are untouched.
4. **A rough real night stays quiet, visibly.** R-01 on Dec 2: one signal (HRV) moved alone; the chart pins "1 signal alone · stayed quiet" and the status is Quiet.
5. **Three nav items (Her app, Care team, About); screens are visual.** Desktop and phone screenshots of every main view: `qa/screens/loop/main-*-desktop.png` and `main-*-phone.png` (`node web/scripts/loop-screens.mjs` regenerates them).
6. **Engine tests:** 75 pass. Web unit tests 19 pass. Number guard passes.

Mastitis check-in (`infection.spec.ts`): no symptoms and the one-tap "Rough night, I'm fine" stand down; breast pain routes same day; very unwell says call now; breathless says call 911.

Removed: the guided demo and the old scripted e2e walk (`demo.spec.ts`), both built on scripted answers.

Next, until the Sunday 10 AM freeze: visual quality and smoothness of this loop only.

12:40 PM: played the clock at 1 day/s across ward, patient and phone together: no console errors, cards re-sort, charts slide. Fixed a check-in notification that stayed on her phone after the check-in closed. Loop steps name her symptom ("Breast pain"). Before/after of the patient page: `qa/screens/loop/before-after-patient.png`.

## Sat Dec 5, 11:10 AM CT: redesign around the loop, step 1 done (blood pressure)

**Tagged `pre-redesign`** (pushed) before any change.

**What works now, live, both sides.** Her phone and the care-team page share one server-side state (`/api/live`, pushed over server-sent events). Nothing is scripted any more: the old scripted answers and care notes are dropped at load, and the rules decide from what she enters.
- Her phone gets the check-in as a notification, asks one question per screen, then two cuff readings.
- The care-team page updates within a second: her answers, each reading, the outcome, then Acknowledge, Call her and Resolve, which show on her phone.
- Proven by `web/e2e/loop.spec.ts` (two separate browser contexts, 1 s timeouts): 118/76 + 116/75 stands down; 150/95 + 148/94 routes same day; 165/110 says call now. All 3 pass.
- Screenshots, phone and care team side by side: `qa/screens/loop/pair-bp-normal.png`, `pair-bp-same-day.png`, `pair-bp-call-now.png` (plus `*-resolved.png`).

**Also changed:** nav is Her app, Care team, About (everything else). New palette (warm paper, ink, sage/honey/apricot/rose status colors), Inter + Instrument Serif. Guided demo removed (it played scripted answers).

**Not touched:** engine, data, engine tests (75 pass), web unit tests (19 pass), number guard (passes). `lib/state.ts` is unchanged; a thin `lib/liveState.ts` applies a Resolve click at once instead of at the next scored night.

**Known:** the old end-to-end walk (`e2e/demo.spec.ts`) tests the removed scripted demo and will fail; it gets replaced by loop tests. Ward grid, mastitis flow, Sync from Sensor Bio and the visual pass are next.

## Morning report (Sat Dec 5, written 6:15 AM CT for 7:30)

**Where it stands.** Every milestone in SPEC section 9 through Saturday midnight is functionally met, a day early. A fresh clone runs with `npm run demo` (re-checked 4:20 AM, all routes 200). Green right now (7:20 AM): 75 engine tests, 19 web unit tests, 8 end-to-end walks (one at phone width), the full mother's-app walk, the headline-number check, CI. No key, email or name in tracked files.

**Scores overnight.** Informed four-seat reviews: 77 → 83 → 89 → 91 → 90 → 91. First-time judges told nothing: 81, 81, 82, 82, 81, 82, 80. The gap is the real risk for unattended judging. What the first-time judges still mark down is not fixable in code: the clinical episodes are simulated, raw PPG depth is one wearer, and the video is silent with no person in it.

**Look at these first** (in `qa/screens/morning/`):
- [01-ward-home.png](qa/screens/morning/01-ward-home.png): home, with the pitch, the rule and "Start the guided demo"
- [02-ward-routed.png](qa/screens/morning/02-ward-routed.png): ward with one mother not yet acknowledged
- [11-three-seats.png](qa/screens/morning/11-three-seats.png): new, "All three views": her phone, the hand-off page, the nurse's row, one clock
- [03-patient-call-now.png](qa/screens/morning/03-patient-call-now.png) and [04-her-phone-call-now.png](qa/screens/morning/04-her-phone-call-now.png): both sides at call-now
- [05-hand-off-page.png](qa/screens/morning/05-hand-off-page.png): new, the page someone she trusts opens
- [06-real-band.png](qa/screens/morning/06-real-band.png), [09-replay.png](qa/screens/morning/09-replay.png), [10-wavelengths.png](qa/screens/morning/10-wavelengths.png): real band, a night replayed, three wavelengths
- [07-quiet.png](qa/screens/morning/07-quiet.png), [08-phone-390.png](qa/screens/morning/08-phone-390.png)
- Video: [qa/video/demo-latest.mp4](qa/video/demo-latest.mp4) (about 1 min 40 s, captions, no sound). Words to read over it: `docs/video-narration.md`.
- Fastest way to see everything: `npm run demo`, open the ward, press **Start the guided demo** (12 steps, about 4 minutes; it plays her answers and cuff readings itself and you press Acknowledge).

**What changed overnight.**
- **Safety (found by our own reviews, all fixed and tested):** a nurse's acknowledgement no longer removes "Call 911 now" in an emergency or the 911 button on call-now; red-flag answers end the questions and route at once; a bleeding check needs a pulse; her phone no longer says the care team is "in touch" when nobody has called.
- **Evidence:** three-wavelength agreement (381 of 440 still bursts, 3 of 59 moving), a trust rule that names the one night our pipeline got wrong and withholds its result (set after the fact, and every page says so), daytime pulse size, an injected-change test on real nights with one miss shown on purpose, a sensitivity dial that re-scores the engine.
- **Product:** home pitch with the rule in one sentence; guided demo that plays her side and ends on numbers; "play the week" pauses each time someone needs a nurse, in story order; Replay a night; hand-off page; All three views; "No one picked up" reaches the ward; Limitations lists what each review caught.
- **First-run clarity:** real bands are "Band R-xx"; Sensor Bio page folds its lower sections; Quiet page leads with the real-band result; captions trimmed to two lines.
- **Guard rails:** `scripts/check_numbers.py` checks 24 hard-coded numbers in docs, tour and video script against the data, in `npm test` and CI.
- **Data:** synced at 5:55 AM. No new nights yet (bands upload after people wake); nothing in the demo changed except sync times.

**Decisions for you to review** (full list under "Decisions made").
1. **Our wearer's real nights raise a real check-in in hackathon week** (Dec 3 and 4). It is now a guided-demo step ("it asked our own teammate") because judges wanted a real band going through the levels. Remove it if the wearer would rather not show it.
2. **The trust rule's two cuts were set after seeing the one bad night.** Every page and doc says so. Keep, or drop to "pulse size explains the night".
3. **Real bands are "Band R-xx"**, no longer "Patient R-xx". One line in the data build if you prefer the old name.
4. **Three new surfaces since 4 AM:** hand-off page, All three views, and the "No one picked up" flag. All display only: none changes a level or counts as the care team's acknowledgement. Cut any that feels like one too many.
5. **S-04 answers her targeted check-in 2.5 hours after it is sent** (was 45 minutes) so that playing the week pauses on the infection story first.
6. **Clinical rules changed after a nurse-seat review at 6:30 AM** (rules version 4; see the 6:41 entry below): combined symptoms and readings route call-now, dizziness in the bleeding check routes call-now, breathlessness or confusion goes to 911, low temperature routes call-now, and the false reassurance wording is gone. Her items 7 to 10 are left for you.
7. Not done on purpose: opening the ward on a busy moment (the quiet ward is the claim); reading the paused row aloud; text-to-speech narration.

**What I want from you.**
1. **A voice and a wrist for the video.** One take reading `docs/video-narration.md` over `qa/video/demo-latest.mp4`, and two seconds of the band on a wrist. Every reviewer, informed or not, said a silent video with no person will not be reposted.
2. **Ten minutes with the band loosened one notch**, then sync the band. That turns the trust rule from a description of one night into a prediction: the only new evidence still obtainable. Tell me (STEER.md) and I will pull it and add the result, whichever way it comes out.
3. **Sync your band when you are up** so last night is in the demo; I will pull again mid-morning.
4. **The team number** for the Devpost draft and title slide.
5. **Run the guided demo once** and put anything that reads wrong aloud in `STEER.md`.

**Next for me:** keep cycling review → fix → verify, pull data again mid-morning, and stop adding features at the Sunday 10 AM freeze. After that: bug fixes, final video from the real app, README, Devpost and pitch by Sunday noon.

## Sat Dec 5, 10:21 AM CT
**Cycle 20: evidence audit from a Sensor Bio engineer's seat, 85/100** (29, 21, 18, 17). File: `qa/critique-20261205-1030-evidence.md`. It recomputed every headline number from the shipped data and **all of them matched** (381 of 440 and 3 of 59; 106 nights, 3 check-ins, 24 watches; the ward gaps; the new fixed-limit panel). What it found was framing, now corrected:
- **The fixed-limit comparison was one-sided.** The panel named three limits but tested the simulated mothers on two. The oxygen limit does fire for one of the four (the slow heart-strain patient, five nights, the first a day before our first watch). The table now shows oxygen for every simulated mother and the note says so. The real-band tile now reads "asked her 3 times; the clinician also saw 24 quiet watches".
- **42 of the 106 real nights are scored in hindsight** (each band's first nights). Quiet by design now states the split: on the 64 nights a live system could score, 3 check-ins (4.7%) and 23 watches (35.9%). Limitations says the same. The pitch Q&A carries it.
- Captions in the guided demo, the video, the pitch and the Devpost draft now say "the awake heart rate and breathing limits", not "standard alarm limits", and carry the "our parameters" caveat.
- Smaller: the wavelength panel's heading no longer says "only possible with"; Replay a night says its thresholds were tuned on this wearer and that Nov 21 to 25 are hindsight verdicts.
- Its ask for 2 more points on SDK use is the same as everyone's: one raw-signal result on something other than the tuned wearer nights (the loosened-band test, item 2 under "What I want from you").

## Sat Dec 5, 10:07 AM CT
**Cycle 19: one new piece of evidence for the core claim.** Several first-time judges asked for "a case a threshold product gets wrong and this one gets right". Built from data the app already ships, on **Quiet by design**: the published awake alarm limits (heart rate over 120, breathing over 30, oxygen under 95%) run over the same nights.
- Too quiet: they never fire on any of the four simulated mothers (the bleeding patient's daytime peak is 118 bpm, and the panel says so). Her Baseline had asked each of them. The simulated change sizes are our parameters, so the panel says it shows the mechanism, not a detection rate.
- Too loud: an oxygen limit on the band's estimate would have alarmed on 23 of 106 real nights from healthy volunteers; Her Baseline asked on 3.
- It is guided-demo step 7, a shot in the video (now about 1 min 40 s), an answer in the pitch Q&A, a line in the Devpost draft, and its numbers are covered by the number guard and an end-to-end test.

## Sat Dec 5, 9:53 AM CT
**Cycle 18: seventh first-time judge, 80/100** (27, 21, 17, 15). File: `qa/naive-judge-20261205-0945.md`. Seven judges told nothing: 81, 81, 82, 82, 81, 82, 80. Both paths ran to the end with nothing broken.
- **Decision: stop reshuffling the guided demo.** The first-time judges now contradict each other on order (three asked for the real-band block last; this one wants raw PPG at step 2) and on length (15, 12, 10, 8, 7). The scores have not moved with any reorder. The tour stays at 12 steps in the current order; further changes are bug fixes only.
- Fixed from it: four captions that promised something the screen did not show; the dial step holds at the sensitive setting for three seconds with its result cards in view; "All three views" marks the stage she is actually in when her answers were entered early; the real-band section says that "she" and "her" are the product's voice; the home page says "about 5 minutes".
- What every first-time judge marks down and code cannot fix: clinical outcomes are simulated, pulse-shape drift fires on one real night of one wearer, nothing streams live, and the video is silent with no person in it. Items 1 and 2 under "What I want from you" are the only way to move those.
- Regression at 9:40 AM: all suites, fresh-clone build and route check, no secrets or names, CI green. The pre-commit hook now also refuses home-directory paths.

## Sat Dec 5, 8:55 AM CT
**Cycle 17: designer-seat visual review, polish 16/20** (18.5 with its top eight fixes). File: `qa/critique-20261205-0900-design.md`. Done:
- "Open her phone view" was dark text on a teal button (a CSS layering bug); fixed for every link styled as a primary button.
- Acknowledge sits directly under the action headline, above the fold at 1440x900.
- Level chips wrap inside their cards on the mother's page and "All three views" instead of poking out or forcing a sideways scroll.
- Ward row sub-reasons clamp to two lines instead of cutting mid-word. The pause note is tinted to match the red row. Phone frames fade at the bottom edge so content reads as continuing, not cut off.
- Also: the clinician panel lists every other rule met at the same urgency ("Also met (published criterion): Temperature 38.0 °C or more"), so one of our rules never hides a published one.
- Not done: hiding the disclaimer line while the guided demo is open on short screens (the brief requires it on every screen).
- 9:35 AM: synced again. Only 2 of 46 members have uploaded last night and neither is in the ward, so the demo data is unchanged. Video re-recorded on the redesigned pages.

## Sat Dec 5, 8:20 AM CT
**Cycle 16: sixth first-time judge, 82/100** (28, 21, 17, 16). File: `qa/naive-judge-20261205-0815.md`. It took "play the week" first, then the guided demo. Six judges told nothing: 81, 81, 82, 82, 81, 82. Fixed from it:
- **"Play the week" is now really about a minute:** the pause note has "Acknowledge and carry on" (one click), so the whole week runs in about 35 seconds with five clicks, and ends on the closing banner. The note disappears once she is acknowledged.
- **The guided demo's clock no longer jumps after the viewer (or the demo) has entered her answers,** so "Acknowledged 45 min after routing" no longer appears on a call-now patient.
- On "All three views" the description hides during the guided demo, so the phone frames are taller and the changed lines are in frame.
- The home pitch now shows the idea as a three-step picture (her band notices a drift, her phone asks her, her answers reach a nurse).
- The dial step and the raw PPG step in the guided demo have their own play buttons (turn the dial to 1 and back; toggle green off and on), so no step is caption-only reading.
- Synced again at 8:25 AM: still no new nights from any band.
- Its remaining asks are not code: more than one real wearer for pulse shape, something visibly live from a band, and a no-reading video cut.

## Sat Dec 5, 8:04 AM CT
**Cycle 15: consistency review after the rule changes, 89/100 mean** (engineer 90, nurse 88, mother 91, designer 88). File: `qa/critique-20261205-0800.md`. No unsafe routing: all ten new-rule cases routed as written through the real phone, and both sides agreed every time. Fixed from it:
- **Questions she was never asked no longer read "No" for the nurse.** When a red-flag yes ends the check-in, only what she was asked is recorded; the panel shows "Not asked" and the summary says "Yes to 1 of 1 asked (a red-flag answer ended the questions; 2 not asked)".
- A clinician label said "on her thermometer reading" when she was routed on her symptoms (a wording bug introduced by this morning's route rename).
- "Reading of the rule: first reading is high, second reading needed" under a call-now headline now reads "By the cuff readings alone".
- Limitations now matches rules version 4 (low temperature routes now; three unanswered windows; which rules are published and which are ours). Sources lists the maternal sepsis screens our own infection rules borrow from.
- Smaller: pulse field says "needed with a low top number"; "All three views" is the page's name everywhere; her phone's patient chooser no longer shows a condition name for S-01; docs no longer state the video length to the second.
- Play the week has an ending banner with "Replay the week" and the pause note has "carry on" (done in the 7:35 cycle).
- 75 Python tests, 19 web unit tests, 8 end-to-end walks, mother's-app walk, tour check: all green.

## Sat Dec 5, 7:35 AM CT
**Cycle 14: fifth first-time judge, 81/100** (27, 22, 17, 15). File: `qa/naive-judge-20261205-0730.md`. Five judges told nothing have now scored 81, 81, 82, 82, 81: stable, and its advice to the other judges was "press play the week: one minute and you get it". Done from its list:
- **Home headline is now the rule itself:** "The band can only ask her a question. Only her answers or a cuff reading reach a nurse." Each button has its own caption (guided: 12 steps, about 4 minutes; play the week: 1 minute).
- **Guided demo is 12 steps** (was 15): the watch night is one step on "All three views" (nurse sees a Watch, her phone stays calm, side by side); "How often does it ask her?" (106 real nights, 3 times) moved up to right after the first mother's story; the second mother's drift and cuff readings are one step; the real-band block is two steps.
- After the demo plays her answers or presses a button, the caption changes to say what just happened. Buttons the demo presses are scrolled into view and outlined first.
- The routed-patient steps open scrolled to the evidence the caption names. "Done" is the closing button.
- 75 Python tests, 19 web unit tests, 8 end-to-end walks green.

## Sat Dec 5, 7:17 AM CT
**Cycle 13: fourth first-time judge, 82/100** (creativity 28, SDK 22, demo 17, polish 15). File: `qa/naive-judge-20261205-0700.md`. It named the one new idea unprompted ("the band may only ask; only her answers or a cuff reading reach a nurse"), so the home pitch is working. Its structural ask, the third time a first-time judge has made it, is now done:
- **Guided demo reordered:** both simulated mothers run uninterrupted (steps 1 to 10), then the real-band evidence as one block (our wearer's raw PPG, the Sensor Bio page, the real check-in), then Quiet by design and the closing ward.
- **The hand-off and the acknowledgement are steps 6 and 7, on "All three views":** the viewer taps "I've called them", then Acknowledge, and watches all three seats change. This replaces two single-page steps.
- "Play the week" is a real button under "Start the guided demo". "Replay a real night" on the Sensor Bio step is a secondary button. The pinned pause note no longer covers the routed row's headline. The clock says "press play" on the ward only.
- Presentation size at 1440 is fixed: nav no longer clipped, the first patient row is above the fold, clock labels do not collide (it hides "How it works" and "Replay a night" from the nav in that mode; both are still in the guided demo).
- First-time-judge scores so far: 81, 81, 82, 82. Creativity moved 27 → 28. The rest of the gap is what code cannot fix (simulated cases, one wearer, a silent video with no person).
- 75 Python tests, 19 web unit tests, 8 end-to-end walks, mother's-app walk: all green.

## Sat Dec 5, 6:41 AM CT
**Cycle 12: obstetric-nurse clinical review.** File: `qa/critique-20261205-0630-nurse.md` (47 scripted runs through the real phone, each checked against the clinician page). The published thresholds all routed correctly and the two sides agreed in every run. The under-triage was in combinations and in our own symptom rules. Changed (rules version 4, both the Python engine and the web mirror, with tests):
- **Headache, vision changes or upper belly pain together with a raised reading (140/90 or more) now routes call-now, on the first raised reading.** Either alone still routes the same day. (She found "headache plus 150/98" read "today".)
- **Bleeding check: dizziness or a racing heart routes call-now** (was same-day), care team first; heavy bleeding stays 911 first.
- **Infection check: "short of breath or confused" is its own question and goes to the 911 screen.** "Very unwell" stays call-now. Fever and aches were merged into one question so the check-in is still seven screens.
- **A thermometer reading under 36.0 °C routes call-now** (was same-day).
- **A low cuff reading (top number under 90) needs the pulse**, and the repeat-reading screen now says to call if she feels faint or gets a headache while waiting.
- **An unanswered bleeding check-in is the care team's after 30 minutes** (was 4 hours); the ward row says so.
- **"Your answers say you are okay" is gone.** After all "no": "You told us you have none of the symptoms we asked about... If anything changes or you start to feel unwell, call your care team. You do not need to wait for this app."
- Also done from her list: clinician headlines no longer name a possible condition ("Breast symptoms with a rising temperature and heart rate: same-day call recommended" instead of "Possible breast infection"), and call-now says "Please call now, even if you feel all right."
- Not changed, for you to decide: "All steady" on her phone on a watch night (it is the invisible-watch claim, and a test asserts the two screens match); wrist temperature and oxygen tiles beside thermometer rules; "Most women who call are fine" on call-now.
- 75 Python tests, 19 web unit tests, 8 end-to-end walks, mother's-app walk, number check: all green.

## Sat Dec 5, 5:33 AM CT
**Cycle 11: seventh review (adversarial bug hunt), 91/100** (creativity 32, SDK 24, demo 18, polish 17). File: `qa/critique-20261205-0530.md`. The guided demo survived two full runs at both sizes plus Back, Skip, reload and restart with no errors. Bugs it found, all fixed:
- **Unsafe, fixed:** on a call-now patient, if she had reported "No one picked up" and the nurse then acknowledged, the red 911 button disappeared. After an acknowledgement on call-now her phone now keeps a "Call 911" button and says "You said nobody picked up: if your phone has not rung in 10 minutes, call 911." A new end-to-end test covers this and the emergency case.
- The hand-off now records which number was called (911 or the care line) everywhere it is shown. Opposite notes no longer stack on her phone.
- "A nurse will call you in 10/30 minutes" ages out after two hours into "your care team is looking after this", with the date.
- Skipping an Acknowledge step in the guided demo still acknowledges, so the next step's words stay true.
- Clinician timeline tags hand-off and no-answer events "From her side", not "Care team".
- Also new: `scripts/check_numbers.py` checks 24 hard-coded headline numbers in the docs, the guided demo and the video script against the built data; it runs in `npm test` and CI.
- Known and left: while the clock plays, the first pause is the slow-trend patient (S-04) 37 minutes before S-01; changing it means re-seeding the simulation.
- 73 Python tests, 19 web unit tests, 7 end-to-end walks, mother's-app walk, all green.

## Sat Dec 5, 5:12 AM CT
**Cycle 10: third first-time judge, 82/100** (creativity 27, SDK 22, demo 17, polish 16). File: `qa/naive-judge-20261205-0515.md`. It took the guided demo with its play buttons and nothing broke. What it asked for, now done:
- The judge presses Acknowledge (one button in the guide strip presses it on the page) instead of the demo doing it silently; same on the call-now patient.
- The Sensor Bio step lands at the top of the page (13,418 beats, 46 bands, 2,722 calls) and offers "Replay a real night" as its button.
- Her phone frame shrinks to fit above the guide strip, so "What to tell them" and the cuff buttons are no longer cut off during the tour.
- Patient steps stay at the top of the page, so the name and level are visible.
- Step 8 is two lines: "When pulse shape drifts for nights, we ask for a cuff reading; we never estimate blood pressure."
- Fixed a contradiction in S-02's vignette (it said no home cuff while the card listed one).
- Real bands are now "Band R-xx". Sensor Bio page folds its three lower sections. Quiet page leads with the real-band result. "All three views" opens on a live moment.
- Naive scores so far: 81, 81, 82. Informed: 90 to 91. What the naive judges still mark down cannot be fixed in code: clinical episodes are simulated, raw PPG depth is one wearer, the video is silent with no person in it.
- 73 Python tests, 19 web unit tests, 6 end-to-end walks green.

## Sat Dec 5, 4:54 AM CT
**Cycle 9: second first-time judge, 81/100 again** (creativity 27, SDK 22, demo 17, polish 15). File: `qa/naive-judge-20261205-0500.md`. Same score as the first naive judge even after the home-page fixes, for new reasons: a Next-only judge never saw the check-in or cuff entry happen, the ending buried the number, and pulse shape was shown before saying what it is for. The gap between informed critics (90) and naive judges (81) is the main risk for unattended judging.
- Fixed: guided demo steps 4 and 11 now have "Play her answers" / "Play her readings": the demo taps and types on her phone at a readable pace and ends on her result screen (Skip is beside it). The last step leads with the numbers and offers "See all three seats". Step 8 opens by saying what pulse shape is for. The home pitch has a "play the week" link.
- Fixed: the patient page chip now reads "Band alone reached: Check-in; her answers lowered it to Watch" instead of looking like a second verdict.
- Also from review 6: rows no longer collide while re-ranking; small wording fixes.
- Not done (decision): opening the ward on a busy moment instead of the quiet default. The quiet ward is the product's claim and the pitch starts there; the play link and the pause-on-route cover the "dead" first screen.
- 73 Python tests, 19 web unit tests, 6 end-to-end walks green.

## Sat Dec 5, 4:43 AM CT
**Cycle 8: two ideas from critique 6 built.**
- **Three seats** (`/together`, in the menu): her phone, the hand-off page and the care team's row side by side on one clock. A tap in any seat changes the other two. It is in the video (97 s) and is the suggested closing shot in the pitch notes.
- **The failure path is visible:** when she taps "No one picked up", the ward row, the timeline and the three-seats view say she called and nobody answered, and her phone tells her the care team can see that.
- 73 Python tests, 19 web unit tests, 6 end-to-end walks, mother's-app walk, all green.

## Sat Dec 5, 4:32 AM CT
**Cycle 7: sixth review, 90/100** (creativity 32, SDK 24, demo 17, polish 17; by seat: engineer 91, nurse 88, mother 92, designer 88). File: `qa/critique-20261205-0445.md`. It says a first-time judge would now land around 86 to 88 (was 81), and that the new surfaces cost a point each until their bugs were fixed. All five listed bugs are fixed:
- **Unsafe, fixed:** a nurse pressing Acknowledge took "Call 911 now" off her phone in an emergency. An emergency screen now never changes on an acknowledgement; it adds "Your care team saw this at 1:34 PM. Still call 911 first." Call-now waits 10 minutes for the nurse's call, same-day 30.
- Ward no longer scrolls itself away from the row that paused the clock; the row lands just under the pinned note.
- Hand-off round trip: one message at the top of her phone, no "Please still call" beside it; the clinician timeline tags it "Hand-off" and says it is not the care team's acknowledgement; the emergency hand-off page has its own wording ("I've called 911").
- R-01's "Team wearer · raw PPG inside" chip no longer collides with the level pill.
- Docs: step counts, "All quiet", and the review count corrected. Limitations lists reviews 5 and 6.
- 73 Python tests, 19 web unit tests (new: hand-off script grammar for every symptom), 5 end-to-end walks, mother's-app walk.

## Sat Dec 5, 4:10 AM CT
**Cycle 6: phone-size and small-laptop critique, plus regression.** File: `qa/critique-20261205-0500-phone.md` (390x844 and 1280x720, mother's seat and designer's seat).
- Fixed: the guided demo's Back/Next strip was hidden under her full-screen app on a phone (steps 3, 4, 7); it now sits above it and the buttons are 44 px. Her phone no longer claims contact that has not happened after a nurse only acknowledges ("A nurse saw your check-in at 8:11 AM and will call you. If you have not heard in 30 minutes, or you feel worse, call them."). A broken call script ("I have feeling very unwell") is repaired. The patient header status no longer clips at 390. The phone frame and the ward pitch fit a 1280x720 laptop. "Your care team has already been notified" now says "has been sent this. Please still call."
- New: hand-off page (`/partner`), reached from "Send this to someone" on her result screen.
- Regression: 73 Python tests, 17 web unit tests, 5 end-to-end walks, the full mother's-app walk script (updated for the red-flag early exit), no console errors, CI green. No API key, email or name in tracked files; member names are never written to disk. One local path in the spec made home-relative.
- Left for later (logged in BACKLOG): two stacked 911 lines after "No one picked up" on a same-day result; question wording "bleeding or discharge that smells unusual"; guided demo steps 8 to 14 not yet walked at phone width by a critic.

## Sat Dec 5, 3:55 AM CT
**Cycle 5: first-impression test.** A "naive judge" (told nothing, no docs, 8 minutes, browser only) scored **81/100**: creativity 27, SDK and data 23, working demo 17, polish 14. File: `qa/naive-judge-20261205-0345.md`. Lower than the informed critics (91) because the home page did not say what the product is, the best moment took three minutes to reach, and pages are dense. That gap is the most useful finding of the night.
- Fixed: the ward now opens with the one-sentence pitch and a filled "Start the guided demo" button. Pressing play on the clock now pauses at the moment someone is routed, with a pinned note, so the red "not yet acknowledged" row is seen. Guided demo cut from 16 to 14 steps, Sensor Bio proof moved to right after the real-band step, and it ends back on the ward with the result in numbers.
- Fixed: "Signals alone: Check-in" chip reads "Band alone reached: Check-in"; "Ignored by design (one signal)" reads "One signal only, no action"; the two drift scores are in plain words; the wearer's row on the ward says "Team wearer · raw PPG inside"; the Sensor Bio page has an "On this page" row; the empty presenter box on the phone page is hidden; the dial is labeled as sensitivity.
- Video re-recorded (89 s): the trust-rule caption says the rule was set afterwards, a new shot shows a real night replaying, and a result card comes before the end card.
- Not done from that list (decision): renaming real bands from "Patient R-xx" to "Band R-xx" (touches every screen and test for little gain); collapsing evidence sections by default (the informed critics and the SDK rubric line reward them being visible; the contents row is the compromise).
- 73 Python tests, 17 web unit tests, 4 end-to-end walks green.

## Sat Dec 5, 3:34 AM CT
**Cycle 4.** Fourth independent critique: **91/100** (89 before): creativity 31, SDK and data use 24, working demo 18, polish 18. File: `qa/critique-20261205-0400.md`. It clicked through about 45 live phone flows; all matched the clinician side on level and urgency and none read as a diagnosis.
- Fixed from it: a red-flag yes now ends the questions at once (it used to wait behind an optional thermometer screen); a bleeding check needs the pulse so it cannot end in reassurance without a shock index; the one-tap "rough night" answer is labeled as such for the nurse; thermometer notes follow the real tiers; the pitch no longer says "nothing is flagged" over a ward with one watch; the trust rule's "set after seeing that night" caveat is now in the pitch, Devpost, README and the panel itself.
- New: **Replay a night** (`/tonight`): one real night from our wearer replayed burst by burst, three wavelengths and pulse size per burst, our heart rate against Sensor Bio's, then the morning verdict. The guided demo ends on it.
- New: "Without the band" schedule comparison for the four simulated mothers (routed 10 to 16 days before the next routine visit) on How it works.
- New: the injected-change panel shows one run the engine missed, on purpose; Limitations lists what each critique caught and what changed.
- README now has screenshots. Video re-recorded with bottom captions (77 s).
- 73 Python tests, 17 web unit tests, 4 end-to-end walks, CI green.

## Sat Dec 5, 3:10 AM CT
**Cycle 3 built and regression-checked.** 72 Python tests, 17 web unit tests, 4 end-to-end walks, CI green, no secrets or real identifiers in the repo or its history, no console errors on any route.
- **Video: `qa/video/demo-latest.mp4`** (75 s, in the guided demo's order: stakes card, S-01 watch with a calm phone, her answers route her, real raw PPG, the three-colour trust panel, S-02 cuff to call-now, nurse acknowledges, her phone changes, the dial, closing card). Narration lines with timings: `docs/video-narration.md`.
- Guided demo is now a docked strip above the clock (never covers what it describes) and clicks Acknowledge itself.
- Ward: unanswered check-ins are counted, have "Reached her" and "Left a message" tasks, and the real-band group owns hackathon week in one sentence.
- Wavelength panel on the Sensor Bio page shows counts, why bursts fail, which colour dropped out, the trust rule per night, and its honest limit.
- Patient page: Dec 1 raw snippet now shows the weak pulse, marked untrusted, with no drift computed.
- Mother's app: one-tap "Rough night, I'm fine" on general check-ins only, a gentler second card, "Your band was a little loose last night" for the real wearer.
- Screens: `qa/screens/cycle3-shell/`, `qa/screens/cycle3-patient/`, `qa/screens/cycle3-mother/`.
- Next: critique 4.

## Sat Dec 5, 3:00 AM CT
**Cycle 3.** Third independent critique: **89/100** (83 before): creativity 30, SDK and data use 23, working demo 18, polish 18. File: `qa/critique-20261205-0300.md`. Its sharpest finding: the wavelength check passed the one night our own pipeline got wrong.
- Fixed in the engine: **trust is now agreement AND pulse size** (infrared pulse at least 40% of the wearer's own median). It names Dec 1, the loose-band night, and no other night. Agreement alone names none. An untrusted night gets no pulse-shape drift value and stays out of drift baselines, so the rule changes what the engine uses. Agreeing bursts are a median 0.76 bpm from the API's heart rate at the same minute; other bursts 3.58 bpm. Stated honestly: trusted bursts alone do not fix that night's heart rate.
- The dial, the stats and the injected-change test now score exactly the nights the app ships (one shared preparation), so the real-band counts can no longer disagree between panels.
- Injected-change test has a 0% row (0 of 11), 95% intervals, and an "any three nights" column.
- One-tap "Rough night, I'm fine" answer and a recorded care-team outreach are in the state logic (Python and web).
- Running now (3 agents): tour docked with an Acknowledge step, ward counts and tasks for unanswered check-ins, wavelength panel rewrite; patient page trust badge and Dec 1 snippet; mother's app one-tap answer, gentler second card, loose-band tip.

## Sat Dec 5, 2:40 AM CT
**Cycle 2 built.** All suites green (70 Python, 15 web unit, 4 end-to-end including the guided demo). CI green.
- Mother's app: "EMERGENCY" on 911-first screens, thermometer tiers and a wrong-unit correction, cuff flow resumes where she left it, "Nobody answered" next step, "Send this to someone" hand-off, calmer copy.
- Patient page: what raised the level leads the rule box, drift shown in hindsight and prospectively, wavelength trust badge, routed vs stepped-up times, in-care rows no longer red, 13 px type floor.
- Shell: "Evidence" menu, "Presentation size" switch (125% for projectors), honest wording on the Sensor Bio page (the worst night is named and explained by a loose band), a nurse's-Monday alert load tied to the dial.
- **Recut video: `qa/video/demo-latest.mp4`** (87 s, committed, 3 MB): stakes card, real raw PPG first, S-02 with the acknowledge loop, S-01, the dial, closing card.
- Screens: `qa/screens/cycle2-shell/`, `qa/screens/cycle2-patient/`, `qa/screens/cycle2-mother/`.
- Next: stats finish, critique 3.

## Sat Dec 5, 2:20 AM CT
**Cycle 2.** Second independent critique: **83/100** (was 77): creativity 28, SDK and data use 21, working demo 17, polish 17. File: `qa/critique-20261205-0100.md`. Acting on it:
- Done in the engine: thermometer tiers (39.0 C or more is call-now, under 36.0 C routes too), face or hand swelling routes on its own, absolute band limits on one night (sleeping heart rate 110, breathing 26) send a check-in, the same single signal off three nights running becomes a watch, a dead zone so a value 0.02 outside the band no longer counts as moved, pulse-shape drift computed prospectively as well as in hindsight (Nov 26 is positive both ways), the worst raw-validation night named instead of claiming "no scatter".
- New real-data result: **green, red and infrared agree on heart rate in 87% of still bursts (381 of 440) and 5% of moving ones (3 of 59).** The light itself says when to trust a beat.
- New real-noise test: infection pattern injected onto real nights. Full size: asked by night 3 in 11 of 11 runs. Half size: 5 of 11. On the Quiet page.
- Running now (3 agents): mother's app copy and thermometer flows, patient page honesty fixes and type size, shell (Evidence menu, presentation size, Sensor Bio and model card statistics wording, one simulated cohort, nurse load).
- Then: recut video (stakes card, raw PPG first, acknowledge loop, closing card), full regression, critique 3.

## Sat Dec 5, 2:05 AM CT
- **Guided demo** button (top right): the whole story as 15 captioned steps that drive the clock and pages. A stranger can run the demo with one button. Covered by an end-to-end test.
- **CI on GitHub** (engine and web tests) is green. It caught a real problem: the lockfile only installed on this Mac. Fixed, so a fresh clone installs on Linux too.
- Shock index now applies to any cuff reading with a pulse (the critic's adversarial test found 95/60 with pulse 110 passing as fine outside a bleeding check-in).
- Typed read-only endpoint layer generated from Sensor Bio's OpenAPI document, with tests that the client cannot reach write endpoints.
- Demo video re-recorded from the production build, 1080p, 90 seconds: `qa/video/` (local).
- Round 2 critique still running (slow). Carrying on with my own list meanwhile.

## Sat Dec 5, 12:55 AM CT
**Cycle 1 finished. Cycle 2 critique running.**
- All suites green: 65 Python tests, 15 web unit tests, 3 end-to-end walks. Fresh clone: `npm run demo` serves in 11 seconds.
- Patient page: "In care" state, working Acknowledge button (her phone changes to "Your care team is on this"), handover note, driving signal first, schedule comparison ("next scheduled contact without the band"), three-wavelength PPG viewer and beat microscope on R-01. Page is about a third shorter.
- Mother's app: Level 0 and Level 1 are text-identical (asserted by script), sleep described in stretches, 911 first where the rule says so, cuff hints, demo controls moved out of the phone, night mode from midnight to 5 AM, optional thermometer reading (38.0 C or more routes same-day and reaches the clinician).
- Screens: `qa/screens/cycle1-ward/`, `qa/screens/cycle1-patient/`, `qa/screens/cycle1-mother/`. Video: `qa/video/demo-2026-12-05-06-47.mp4` (91 s, local).

## Sat Dec 5, 12:45 AM CT
**Phase 2, cycle 1.** Independent four-seat critique scored the app 77/100 (`qa/critique-20261205-0000.md`). Acted on so far:
- **Unsafe gap fixed:** headache or vision changes with a normal cuff reading used to end in "nothing more to do". Symptoms now route same-day on their own; red-flag answers (very unwell, chest pain or breathless at rest, heavy bleeding) route call-now, with 911 first for the last two. A single low reading is repeated before it routes.
- **Sleep made real:** simulated mothers sleep about 5.5 hours in 4 stretches. The engine pools every sleep session of the day (12 of 106 real nights were pooled) and steps short nights down one grade instead of silencing them.
- **"Usually A to B" is now the scoring band itself**, so a sentence can never contradict its flag.
- Ward: one sentence per row by state, an "In care" state, acknowledged rows ranked below unacknowledged ones, postpartum patients and background real bands in separate groups.
- New, all on real data: personal pulse-shape drift (positive on 1 of 11 nights, the night after drinks); agreement with Sensor Bio's recovery score (median 57 on quiet nights, about 30 on flagged nights, 106 nights); daytime pulse amplitude from green PPG bursts (245 bursts, 0 fast-pattern flags, amplitude swings about 10-fold in an ordinary day).
- Sensitivity dial on Quiet by design: the engine re-run at six thresholds on real, healthy-simulated and condition data.
- Default demo clock now opens at the start of the story (Nov 28, 9 AM).
- Still running: patient page fixes and mother's app fixes (two agents). Then walkthrough, video, critique 2.

## Sat Dec 5, 12:05 AM CT
**Phase 1 done.** Both lead flows work end to end in both views.
- Clinician ward (ranked, re-ranks with the demo clock), patient detail (why it flagged in real units, timeline, baseline charts, continuous trace, answers and cuff readings, suggested action with criterion, raw PPG viewer for R-01), Quiet by design, How it works, Sensor Bio, Model card, Sources, Limitations, Roadmap.
- Mother's phone app: calm home (identical at Level 0 and Level 1), one-question-per-screen check-in, cuff flow, result screens for same-day and call-now, consent screen. Live answers replace the script and sync to the clinician view across tabs.
- Tests: 55 Python, 8 web unit (the TypeScript state logic reproduces all 726 reference rows from Python), 3 Playwright end-to-end walks (S-01, S-02, quiet + labels).
- `npm run demo` builds in about 8 seconds and serves offline.
- Pulse-shape model (honest): AUC 0.70 on PPG-BP, same as age, sex, BMI and heart rate alone. On our wrist data it abstains on all 11 nights (out of distribution). Shown that way in the app.
- Our raw-PPG heart rate is within 1.2 bpm of Sensor Bio's sleeping heart rate on average (rank correlation 0.86); our red/IR oxygen index ranks nights like Sensor Bio's SpO2 (0.72), 11 nights.
- Infection simulation now follows the average pre-onset drift of 288 PhysioNet sepsis patients.
- Measured false alarms on 200 healthy simulated patients: watch on 8.3% of nights, check-in on 0.39% of nights (7% of patients get one in 3 weeks). First rule set gave 15%; fixed by requiring consecutive nights to share a signal and be substantial together.
- Screens: `qa/screens/2026-12-05T05-52-06/` (clinician), `qa/screens/20261205-054752-mother/` (phone). Videos: `qa/video/` (local, not committed).
- Now: Phase 2 cycle 1 (independent four-seat critique running).

## Fri Dec 4, 11:20 PM CT
**Friday-night milestone met.**
- Engine reproduces the ground-truth nights on real band data: Nov 26 = mild watch (Level 1, score under 50), Nov 29 = strong multi-signal flag (Level 1, HRV, breathing and heart rate all off), Nov 30 short sleep = low confidence and quiet, typical nights = Level 0. 43 Python tests pass.
- Nov 29 explanation reads: "Breathing rate 15.8 breaths/min, usually 13.8 to 14.5; heart rate variability 53 ms, usually 75 to 100; sleeping heart rate 50 bpm, usually 47 to 48."
- Export parser (sleep, biometrics, skin temp, bbi, streamed ppg and imu) and API sync (1,939 calls, 12 members cached, pseudonymized).
- Four simulated patients generated from a seeded generator whose night-to-night variability is measured on our wearer: S-01 infection pattern (watch Nov 29, check-in Nov 30, routed same day), S-02 blood pressure pattern (pulse screen positive twice, cuff 152/96 then 164/108, call now), S-03 fast bleeding pattern flagged intraday Dec 1 13:30 (shock index over 1), S-04 slow heart-rate and breathing creep.
- Ward has 12 patients: 4 simulated, our wearer R-01, 7 real pseudonymized hackathon bands.
- In progress (parallel agents): pulse-shape model on PPG-BP, Next.js foundation and clinician dashboard, mother's phone app.

## Fri Dec 4, 10:55 PM CT
- Public repo live: https://github.com/rehanmollick/her-baseline
- Sensor Bio API key verified over HTTP/2. 46 org members; 19 have sleep data, 17 have 5 or more complete nights (HR, HRV and breathing rate). Best-covered real bands for the ward: R-19, R-17, R-32, R-05, R-34, R-07, R-21 plus our wearer R-01 (14 nights, Nov 21 to Dec 4, so the API fills Dec 2 to 4).
- API client is GET-only against an allowlist of read endpoints; it cannot reach the invite, device-lock or email-export endpoints the org key also allows.
- Pseudonyms assigned at ingestion; real ids live only in gitignored `data/private/`.
- Next: export parser, nightly features, engine on the three ground-truth nights.

## Standing instructions from the human (Fri night)
- Away until about 8 AM CT Saturday. Never wait; use the spec fallback, log it here, move on. Never declare finished before the Sunday 10 AM CT freeze.
- Phase 1 (no polish): API client and coverage, export parsing, engine passing ground truth, clinician ward and detail, simulation and scrubber, mastitis and preeclampsia flows end to end in both views.
- Phase 2 (repeat): (a) run as a user with Playwright, screenshot every screen at desktop and phone size, record both lead walkthroughs; (b) critique from four seats (Sensor Bio engineer on the rubric, obstetric nurse, exhausted new mother, senior product designer) into `qa/`; (c) critique to backlog: bugs, then demo credibility, then polish, then bold new ideas; (d) build top items, verify, commit, push; (e) every third cycle a full regression including a check for real names and secrets. Revert experiments that make things worse.
- 7:30 AM CT Saturday: Morning report at the top of this file (screenshot links, what changed overnight, decisions to review, what is wanted from the human).
- Touch nothing outside this project except reading the hackathon data folder.

## Ideas I built / ideas I rejected and why
Built:
- Read-only API client that cannot reach the write endpoints the org key allows.
- "Mild" vs "strong" watch grades.
- Slow-trend comparison (last 3 nights vs 8 to 21 nights back) because a rolling baseline follows a slow drift and would miss a heart-failure creep.
- Intraday fast-pattern detector for the bleeding pattern (heart rate up 15+ bpm against the same time of day with pulse amplitude down 25%+).
- Personal pulse-shape drift: the fingertip-trained classifier abstains on the wrist, so the app scores change against her own pulse-shape baseline along the direction the classifier learned. On our wearer's 11 real nights exactly one is positive: Nov 26, the night after drinks. Shown on the model card.
- Infection trajectory shape derived from 288 PhysioNet sepsis patients instead of a made-up ramp.
- Raw-signal check: our own beat detection vs Sensor Bio's nightly heart rate and SpO2, on the Sensor Bio page.
- Measured false-alarm and detection numbers (`engine_stats.json`) shown on Quiet by design and Limitations.
- Two-step S-04 story: a general check-in is reassured, the trend continues, a targeted check-in routes her.
- The printed usual range is the scoring band (median plus or minus one robust spread), so a sentence can never contradict its flag.
- Sleep-session pooling and one-grade step-down for short nights (the nurse seat's strongest objection).
- Sensitivity dial: measured trade-off at six thresholds.
- Daytime pulse amplitude from green PPG bursts on real data, with the honest finding that amplitude alone is far too noisy.
- Agreement with Sensor Bio's recovery score across 106 real nights.
- Red-flag tier and 911-first routing; symptoms route without waiting for the cuff.
- Trust rule from the raw signal: three wavelengths must agree AND the pulse must not be weak. It caught the one night our numbers were off (a loose band) and nothing else; the engine then drops that night's pulse-shape drift.
- One-tap "rough night, I'm fine" answer; recorded outreach for unanswered check-ins; a loose-band tip for the wearer.
- "No one picked up" on her phone now reaches the nurse: the ward row and timeline say "She called at 8:10 AM and nobody picked up" (critique 6, idea B). Display only.
- Three seats (`/together`): her phone, the hand-off page and the care team's row side by side on one clock (from critique 6, idea A).
- Fixed-limit comparison on Quiet by design: the published awake alarm limits run over the same nights (never fire on the four simulated mothers; an oxygen limit would alarm on 23 of 106 real nights; we asked on 3). From a first-time judge's request to show a case a threshold product gets wrong.
- Hand-off page (`/partner`): the person she sends the call to gets one screen and an "I've called them" button that her phone and the clinician see. Display only; it never changes a level or counts as the care team's acknowledgement.
- Replay a real night burst by burst (`/tonight`).
- "Without the band" schedule comparison; an error log of what our own reviews caught; one engine miss shown on purpose.
- Semi-synthetic detection test: the infection pattern injected onto real nights from the real bands at six sizes. At S-01's full size the engine reaches a check-in by the third night in 11 of 11 runs and by the second in 8 of 11; at half size 5 of 11. Small n, stated. On the Quiet page.
- Guided demo: 15 captioned steps that drive the clock and pages.
- Unanswered check-in after 12 hours tells the care team to reach out.
- Thermometer reading in the infection check-in; 38.0 C or more routes same-day.
- CI on GitHub; it caught a lockfile that only installed on this Mac.

Rejected:
- Scoring resting HR and average sleeping HR as two signals: they move together and would double count.
- Printing SpO2 from our own red/IR ratio as a percentage: uncalibrated. The app uses Sensor Bio's nightly SpO2 from the API for scoring and shows our ratio only as a relative index.
- Publishing minute-level traces for other hackathon members: unnecessary for the ward and more identifying.
- The ward reading the paused row aloud with speech synthesis (critique 6, idea C): a gimmick on stage next to a human presenter, and one more thing that can fail in a browser.
- A voiceover generated by text-to-speech for the video: a real voice is better; the timed narration is in `docs/video-narration.md` for the human to read.
- Scoring a judge's own band live by name: we never store names, by design, so a band can only be found by its pseudonym.
- Using the absolute pulse-shape probability on wrist data: out of distribution on all 11 nights. Kept only on the model card as the honest result.
- Raising the threshold to 1.75 or 2.0 even though the sweep shows the simulated conditions are still caught: it would stop the real Nov 26 night reading as a mild watch, which is one of the ground-truth nights.
- Tuning the watch rate down further: a watch is clinician-only and costs her nothing; the check-in rate is the one that matters and is 0.39% of healthy nights.

## Fri Dec 4, 10:40 PM CT
- Setup started. Spec copied to `docs/SPEC.md`, git initialised, `.env` in place and gitignored.
- Pre-commit check active (`.githooks/pre-commit`): blocks `sbak_` keys, literal `.env` values, email addresses, `.env` and `data/` paths. Tested against all four.
- Next: verify API key, member coverage, parse export, engine on the three ground-truth nights.

## Blocked
Nothing.

## Decisions made (override if you disagree)
- Python via `uv` on 3.12 (system Python is 3.15, too new for some scientific wheels).
- Pre-commit also blocks the literal wearer user id, not only the key, so it never lands in git.
- Grades: I split "deviating" into mild (2 signals off, only 1 clearly, or 3 slightly) and strong (2 or more clearly off). Both are Level 1 for one night. This is what makes Nov 26 read as mild and Nov 29 as strong.
- Level 2 needs 2 consecutive deviating nights with the latest strong, or the score rising by 10 or more.
- HRV is scored in log space with a 20% noise floor; heart rate floor 1.5 bpm, breathing 0.4, skin temp 0.2 C, SpO2 1.5 points. Without floors, a very steady sleeper turns tiny changes into big z-scores.
- Low-confidence nights (under 4.5 h asleep) never raise a level unless 3 signals are clearly off.
- Flagged nights are kept out of later baselines so a building illness does not drag the baseline with it.
- Demo clock runs Nov 26 to Dec 5 and opens at Dec 1 6 PM, so R-01 is green at the default view and their Nov 26 and Nov 29 watches replay while scrubbing. Simulated stories land Nov 29 to Dec 1.
- **Our own wearer's real data for Dec 3 and Dec 4 raises a real Level 2 general check-in** (heart rate up, HRV down to 39 ms on Dec 4, breathing up on Dec 3). I left it in, unanswered, at the end of the clock. It is honest and it shows the generic check-in path on real data.
- Real background bands (R-05, R-07, R-17, R-19, R-21, R-32, R-34) are shown as "real band data, pseudonymized hackathon volunteer, not a postpartum patient". Their sleep times are rounded to 30 minutes and only hourly heart rate is published, since the repo is public.
- Simulated patient seeds are searched so the healthy period is quiet and scripted moments land on scripted days. The search is disclosed in each patient file.
- Skin temperature is not in the Sensor Bio REST API, so only R-01 (raw export) has it; other real bands are scored on heart rate, HRV, breathing and SpO2.
