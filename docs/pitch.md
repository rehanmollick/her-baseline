# Pitch: Her Baseline

3 minutes, then 2 minutes of Q&A. Draft. Numbers marked (check) are re-read from `web/public/artifacts/engine_stats.json`, `pulse_model.json` and `index.json` before the pitch.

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
- "Postpartum preeclampsia can appear a week after a normal discharge, with a normal heart rate. So we look at the shape of the pulse in the raw PPG."
- Two positive nights, then the phone asks for a cuff reading. Fill 152/96, then 164/108.
- Phone: "Call your care team now". Ward: severe-range, ACOG criterion shown.

**2:05 Real data and the quiet patient (35 s).** Patient R-01, then Quiet by design.
- "This is real. Our teammate wore the band for two weeks. The night after a few drinks: mild watch. The night after a long drive and a late workout: a clear multi-signal flag. Both cleared on their own and his phone never buzzed."
- Quiet by design page: "One signal moving alone never raises anything. Across the real bands in this room, (check) nights were ignored on purpose."

**2:40 Sensor Bio and close (20 s).** Sensor Bio page.
- "REST API over HTTP/2 for every band in the org, raw 50 Hz PPG for the pulse-shape pipeline, and we checked our own beat detection against your nightly numbers: within (check) bpm."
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
Three layers. A single signal never raises a level. One bad night is a watch that only the clinician sees. A check-in needs two consecutive nights that share a signal and are substantial together. Measured on healthy simulated patients with our wearer's real variability: a watch on about (check) of nights, a check-in on about (check). The Quiet by design page lists every ignored night.

**Is the simulated data real?**
No, and every screen says so. The baseline variability comes from our wearer's real nights. The infection shape comes from the PhysioNet 2019 sepsis cohort. The sizes of the changes are our parameters. The engine was tuned on real nights first: three of them are regression tests.

**Does the pulse-shape model work?**
Honestly: modestly. Cross-validated AUC about 0.70 on PPG-BP, no better than age, sex, BMI and heart rate alone, and it adds about 0.07 on top of them. On wrist data it abstains, because a sleeping wrist pulse at 48 bpm looks nothing like a seated fingertip pulse. It is there to show the pipeline runs on Sensor Bio raw PPG and to be the trigger for a cuff reading, which is the real measurement. The model card says all of this.

**Why not just use Sensor Bio's recovery score?**
The recovery score answers "how ready are you today". We need "which signals moved, by how much, against her own baseline, and what should we ask her". The explanation object is the product. We do show where the two agree.

**What about the first days when there is no baseline?**
The band goes on in the third trimester, so the baseline exists before birth. Until 5 nights exist, nights are shown as unscored. Postpartum physiology shifts in the first week; a rolling 14-night window follows it.

**New mothers do not sleep 7 hours.**
Right. The engine scores the longest sleep and down-weights anything under 4.5 hours. Pooling fragments across a night is the next engine change.

**Is this a medical device?**
No. Demonstration only. A real version would need clinical validation; the roadmap page names academic medical center validation as the next step.

**Privacy?**
Other wearers are pseudonymized at ingestion; real ids live in one gitignored file. Background real bands show nightly aggregates and coarse times only. A watch is visible to the care team only, by design, and the consent screen says so.

**What did the API not give you?**
Skin temperature is only in the raw export, so only our wearer has it. The overnight raw PPG is duty-cycled (about a minute on, a minute off), which is fine for morphology but worth knowing.

**What would you build next?**
Pulse-shape drift against her own baseline instead of an absolute classifier, pooled fragmented sleep, the mental health check-in on the roadmap page, and a validation study.
