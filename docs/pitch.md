# Pitch: Her Baseline

3 minutes, then 2 minutes of Q&A. Draft. Numbers are re-read from `web/public/artifacts/engine_stats.json`, `pulse_model.json` and `index.json` before the pitch.

## The 3 minutes

**0:00 Hook (20 s).** No slide. Ward on screen, demo clock at Nov 28.
"Most postpartum emergencies happen at home, after discharge, to a woman who is too tired to notice she is getting sick. She has a newborn. She is not going to call. This band already knows what her body does every night. We made it notice when that changes, and ask her."

**0:20 What it is (20 s).** Stay on the ward.
"Her Baseline learns each mother's own normal from the Sensor Bio band. When several signals drift from it together, it watches. If it continues, it asks her a few questions or for a cuff reading. Her answers decide whether her care team is told, and how urgently. It flags and routes. It never diagnoses."

**0:40 Story 1, infection pattern (50 s).** Patient S-01, press play on the demo clock.
- Nov 29: heart rate and breathing move first. Level 1 watch. Switch to her phone: "All steady". She is not alerted for one rough night.
- Nov 30: temperature joins. Level 2. Her phone asks six questions. Answer them live: breast pain yes, red warm spot yes, fever yes.
- Back to the ward: she is at the top. "Possible breast infection, same-day call recommended", with the reason in real units and the criterion it came from.
- Say: "The simulated trajectory is not made up. Its shape is the average drift of 288 real sepsis patients before onset: heart rate first, temperature last."

**1:30 Story 2, blood pressure (35 s).** Patient S-02, jump to "Cuff reading requested".
- "Postpartum preeclampsia can appear a week after a normal discharge, with a normal heart rate. So we look at the shape of the pulse in the raw PPG, against her own baseline. On our teammate's real raw PPG, the pulse shape drifted past the threshold on exactly one night of eleven: the night after drinks."
- "Same computation on a simulated woman:" two drifted nights, then the phone asks for a cuff reading. Fill 152/96, then 164/108.
- Phone: "Call your care team now". Ward: severe-range, ACOG criterion shown.

**2:05 Real data and the quiet patient (35 s).** Patient R-01, then Quiet by design.
- "This is real. Our teammate wore the band for two weeks. The night after a few drinks: mild watch. The night after a long drive and a late workout: a clear multi-signal flag. Both cleared and the phone stayed silent. Then hackathon week: by Dec 3 the engine asked our own teammate how they were feeling. That check-in is real too."
- Quiet by design page: "One signal moving alone never raises anything. On the real bands in this room: 4 check-ins in 106 nights, on people living through a hackathon."

**2:40 Sensor Bio and close (20 s).** Sensor Bio page.
- "REST API over HTTP/2 for every band in the org, raw 50 Hz PPG for the pulse-shape pipeline, and we checked our own beat detection against your nightly numbers: within 1.2 bpm on average."
- "A band she already wears, a baseline that is hers, and a question at the right moment. That is how she gets seen before she feels sick enough to call."

## Slide outline (only if slides are required; the app is the deck)

1. Title: Her Baseline. One line pitch. Team number.
2. The gap: postpartum complications happen at home, after discharge.
3. Live demo (the app).
4. How it works: baseline, multi-signal deviation, staged escalation.
5. How it uses Sensor Bio: endpoints, raw PPG pipeline, agreement with Sensor Bio's numbers.
6. Honest limits and what comes next.

## Appendix: answers for Q&A

**How do you avoid false alarms?**
Three layers. A single signal never raises a level. One bad night is a watch that only the clinician sees. A check-in needs two consecutive nights that share a signal and are substantial together. Measured on healthy simulated patients with our wearer's real variability: a watch on about 9% of nights, a check-in on about 0.4%. On the real bands: 4 check-ins and 22 watches in 106 nights during a hackathon. The Quiet by design page lists every ignored night.

**Is the simulated data real?**
No, and every screen says so. The baseline variability comes from our wearer's real nights. The infection shape comes from the PhysioNet 2019 sepsis cohort. The sizes of the changes are our parameters. The engine was tuned on real nights first: three of them are regression tests.

**Does the pulse-shape model work?**
Honestly: modestly. Cross-validated AUC about 0.70 on PPG-BP, no better than age, sex, BMI and heart rate alone, and it adds about 0.07 on top of them. On wrist data the classifier abstains, because a sleeping wrist pulse at 48 bpm looks nothing like a seated fingertip pulse. So we kept only its direction and score change against her own pulse-shape baseline. On real data that drift was positive on one night of eleven, the night after drinks. It is unvalidated against a cuff. Its only job is to trigger a cuff reading, which is the real measurement. The model card says all of this.

**Why not just use Sensor Bio's recovery score?**
The recovery score answers "how ready are you today". We need "which signals moved, by how much, against her own baseline, and what should we ask her". The explanation object is the product. And they agree: over 106 real nights, median recovery is 60 on nights we stay quiet, 38 on watch nights and 29 on check-in nights, shown on the Sensor Bio page.

**What about the first days when there is no baseline?**
The band goes on in the third trimester, so the baseline exists before birth. Until 5 nights exist, nights are shown as unscored. Postpartum physiology shifts in the first week; a rolling 14-night window follows it.

**New mothers do not sleep 7 hours.**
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

**What would you build next?**
Validate pulse-shape drift against cuff readings, daytime pulse amplitude from the green PPG bursts, the mental health check-in on the roadmap page, and a validation study with a medical center.
