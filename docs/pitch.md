# Pitch: Her Baseline

3 minutes, then 2 minutes of Q&A. Draft. Numbers are re-read from `web/public/artifacts/engine_stats.json`, `pulse_model.json` and `index.json` before the pitch.

## The 3 minutes

Run at 1440 wide or more with "Presentation size" on. Drive it by hand so the timing follows your voice. The "Start the guided demo" button on the ward is the fallback: it walks the same story in 12 captioned steps and ends back on the ward with the result in numbers. Do not press play on the clock mid-pitch unless you mean to: it pauses by itself the moment someone is routed.

| Time | Click | Say |
|---|---|---|
| 0:00 to 0:20 | Ward at the default clock (Sat Nov 28, 9:00 AM). Nobody waiting; one watch. | "Many serious complications after birth begin at home, after discharge, and the next routine visit can be weeks away. This is a ward on Sensor Bio bands: four simulated mothers, eight real bands from this hackathon. Nobody is waiting on anyone." |
| 0:20 to 0:45 | Band R-01, key moment "Mild watch". Scroll to Raw PPG. Toggle a wavelength off and on. | "Real data. Your raw 50 Hz signal, three wavelengths, with the beats our own pipeline found. The three wavelengths agree on heart rate in 381 of 440 still bursts and 3 of 59 moving ones: the colours tell us about motion. Pulse size tells us about fit. Together they name the one night our numbers were off, a loose band on Dec 1, and the engine drops that night's pulse-shape result. We set the pulse-size floor after seeing that night, so it is a description, not a prediction." |
| 0:45 to 1:00 | Beat microscope on Nov 26, then the drift row. | "The night after a few drinks, the pulse shape moved past our threshold, whether we score it against all the other nights or only the earlier ones: one of ten trusted nights. One night, one person: an anecdote. It is the computation behind the next patient." |
| 1:00 to 1:25 | Mother's app, Patient S-02, key moment "Cuff reading requested". Answer the four questions, enter 152/96, skip the wait, 164/108. | "A simulated mother, day 5, normal pressure all pregnancy, heart rate normal. Her pulse shape drifted two nights, so we ask for the real measurement." Let the red screen sit for two seconds. |
| 1:25 to 1:50 | "Open Patient S-02 in the clinician view". Point at the criterion and the schedule comparison. Click Acknowledge. Go back to her phone. | "A published threshold, not ours. Her next scheduled visit was 16 days away. The nurse acknowledges, and her phone changes." |
| 1:50 to 2:10 | Mother's app, Patient S-01, key moment "Watch: first night off baseline". Then drag the clock to 3:00 AM. | "The other half of the design. On a watch night her phone says exactly what it says on a quiet day. At 3 AM it says one sentence. Signals alone never route anyone; her answers do." |
| 2:10 to 2:35 | Quiet by design. Move the dial from 1.5 to 1 and back. Scroll to the injected-change table. | "On 106 real nights during a hackathon: 3 check-ins. One signal moving alone never asks her anything, and every ignored night is listed. We also injected the infection pattern onto the real nights: at full size the engine asks her by the third night in 11 of 11 runs; at half size, 5 of 11. Small numbers, and we say so." |
| 2:35 to 2:50 | Model card, top three numbers. | "The honest result: pulse shape alone scores 0.70, the same as age and BMI. On the wrist the classifier abstains on every night. So we use change against herself, and it can only ever ask for a cuff." |
| 2:50 to 3:00 | Back to the ward at Dec 1, 8:10 AM. | "It flags and routes. It does not diagnose. Built on your API and your raw signal." |

The strongest single screen for a closing shot is **All three views** in the menu: pick Patient S-01, jump to "Routed to care team", tap "I've called them" in the middle, then Acknowledge on the right, and all three change.

If there are 15 spare seconds: on S-01's "Call your care team today" screen tap "See the page they open". That is the hand-off page for whoever is awake with her: the number, her words in the third person, and "I've called them", which shows on her phone and in the clinician's timeline.

Rehearse the cuff entry; it is the only typing. Answer **No** to all four questions before the cuff: a headache plus a raised first reading now routes call-now at once (symptoms and readings are judged together), which skips the second reading. That is a good thing to show a clinician on purpose, and a surprise if you did not mean it. If you scrub past Dec 3, tell the R-01 story: after two rough nights in a row during hackathon week the engine raised a real check-in on our own teammate.

## Slide outline (only if slides are required; the app is the deck)

1. Title: Her Baseline. One line pitch. Team number.
2. The gap: postpartum complications happen at home, after discharge.
3. Live demo (the app).
4. How it works: baseline, multi-signal deviation, staged escalation.
5. How it uses Sensor Bio: endpoints, raw PPG pipeline, agreement with Sensor Bio's numbers.
6. Honest limits and what comes next.

## Appendix: answers for Q&A

**How do you avoid false alarms?**
Three layers. A single signal never raises a level. One bad night is a watch that only the clinician sees. A check-in needs two consecutive nights that share a signal and are substantial together. Measured on healthy simulated patients with our wearer's real variability: a watch on about 7% of nights, a check-in on about 0.2% of nights, which is 7 of 200 simulated patients getting one in three weeks. On the real bands: 3 check-ins and 24 watches in 106 nights during a hackathon. The Quiet by design page lists every ignored night.

**Is the simulated data real?**
No, and every screen says so. The baseline variability comes from our wearer's real nights. The infection shape comes from the PhysioNet 2019 sepsis cohort. The sizes of the changes are our parameters. The engine was tuned on real nights first: three of them are regression tests.

**Does the pulse-shape model work?**
Honestly: modestly. Cross-validated AUC about 0.70 on PPG-BP, no better than age, sex, BMI and heart rate alone, and it adds about 0.07 on top of them. On wrist data the classifier abstains, because a sleeping wrist pulse at 48 bpm looks nothing like a seated fingertip pulse. So we kept only its direction and score change against her own pulse-shape baseline. On real data that drift was positive on one of ten trusted nights, the night after drinks. It is unvalidated against a cuff. Its only job is to trigger a cuff reading, which is the real measurement. The model card says all of this.

**Why not just use Sensor Bio's recovery score?**
The recovery score answers "how ready are you today". We need "which signals moved, by how much, against her own baseline, and what should we ask her". The explanation object is the product. And they agree: over 106 real nights, median recovery is 60 on nights we stay quiet, 38 on watch nights and 25 on check-in nights, shown on the Sensor Bio page.

**What about the first days when there is no baseline?**
The band goes on in the third trimester, so the baseline exists before birth. A live system needs 5 nights before it can score. In this demo the first nights of each real band are scored in hindsight against the nights around them, and the limitations page says so. Postpartum physiology shifts in the first week; a rolling 14-night window follows it.

**New mothers do not sleep 8 hours.**
Right, and the simulated mothers do not either: about 5 and a half hours in four stretches. The engine pools every sleep session of the day into one night, and a night under 4.5 hours of total sleep is stepped down one grade, not silenced, because her worst night is often her shortest.

**Why is "usual" so narrow or wide?**
"Usually A to B" is the scoring band itself: her median plus or minus one robust spread, with a floor per signal (1.5 bpm, 20% for HRV, 0.4 breaths, 0.2 C). A value printed outside it is exactly a value that counts as moved.

**Does the baseline keep learning while she is ill?**
No. Flagged nights are kept out of later baselines, so a building illness cannot drag "usual" along with it. For slow drifts we also compare the last 3 nights with a window 8 to 21 nights back.

**Is this a medical device?**
No. Demonstration only. A real version would need clinical validation; the roadmap page names academic medical center validation as the next step.

**Privacy?**
Other wearers are pseudonymized at ingestion; real ids live in one gitignored file. Background real bands show nightly aggregates and coarse times only. A watch is visible to the care team only, by design, and the consent screen says so.

**What did the API not give you?**
Skin temperature is only in the raw export, so only our wearer has it. The overnight raw PPG is duty-cycled (about a minute on, a minute off), which is fine for morphology but worth knowing.

**How do you know a beat is real?**
Three wavelengths give three independent heart rates per burst. They agree within 2 bpm on 381 of 440 still bursts and 3 of 59 moving ones. Agreement is necessary, not sufficient: on Dec 1 the band was loose and the colours still agreed on 32 of 40 bursts. So trust needs both agreement and pulse size (at least 40% of the wearer's own median). That rule names Dec 1 and no other night, and the engine then gives that night no pulse-shape drift. Be straight about it: the 40% floor was chosen after seeing that night, the night-level cut (half the bursts trusted) has one night on each side, and keeping only trusted bursts does not fix that night's heart rate. It withholds a number; it does not correct one. Agreeing bursts sit a median 0.76 bpm from your API heart rate at the same minute; the others 3.6 bpm.

**Did you test on real noise?**
Yes, semi-synthetically: the infection pattern injected onto every run of three clean real nights. Full size: a check-in by night 3 in 11 of 11 runs, by night 2 in 8 of 11. Half size: 5 of 11. Eleven runs is small. Simulated patients alone would have said 100%.

**What would you build next?**
Validate pulse-shape drift against cuff readings, daytime pulse amplitude from the green PPG bursts, the mental health check-in on the roadmap page, and a validation study with a medical center.

**Why not just use standard alarm limits?**
Because on nightly wearable data they are both too quiet and too loud. The Quiet by design page runs the published awake limits over the same nights: heart rate over 120 and breathing over 30 never fire on any of our four simulated mothers (the bleeding patient peaks at 118); the oxygen limit fires for one of the four, a day before our first watch. On healthy volunteers, oxygen under 95% on the band's estimate would have alarmed on 23 of 106 real nights. Her own baseline asked her 3 times and showed the clinician 24 quiet watches. The simulated change sizes are ours, so that half shows the mechanism, not a detection rate. Of the 106 real nights, 64 were scored the way a live system would and 42 in hindsight; all 3 check-ins and 23 of the 24 watches are on the live-scorable nights.

**Who checked the clinical rules?**
Nobody with a licence, and we say so. The thresholds are published ones (ACOG 140/90 and 160/110, 38.0 °C, shock index 0.9, AWHONN POST-BIRTH warning signs) and each is labeled published or ours on screen. We ran a review from an obstetric triage nurse's seat against 47 scripted runs: every published threshold routed correctly, and it found four places our own combinations under-triaged, for example a headache with 150/98 reading "call today". Those are fixed and listed on the Limitations page. A real pilot needs a clinical owner for the rules file.
