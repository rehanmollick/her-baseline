# Her Baseline: clinical review (postpartum triage nurse / remote-monitoring safety committee)

Reviewed 2026-12-05 against the running app at http://localhost:3000, `engine/herbaseline/engine/clinical_rules.json` (version 3), `web/app/how-it-works/page.tsx`, `/sources` and `/limitations`.

**How this was tested.** 47 scripted runs through the real phone UI (`/mother?patient=<id>`, "Jump to a key moment", then tapping answers and typing readings), each followed by reading `/patient/<id>` and the ward row in the same browser session. Raw results and screenshots: `/private/tmp/claude-501/s/911288039737/scratchpad/rn/results.json`, `/private/tmp/claude-501/s/911288039737/scratchpad/rn/results-x-.json`, `/private/tmp/claude-501/s/911288039737/scratchpad/rn/b.json`, `/private/tmp/claude-501/s/911288039737/scratchpad/rn/shots/`.

**Not covered, so do not read as checked:**
- The phone's "check-in waiting / overdue" states were read from `web/components/mother/copy.ts`, not driven in the browser.
- The hand-off (partner) page was only opened once, after acknowledgement (see 2.10). Its routed-and-unacknowledged state was not seen.
- `/limitations` was read to about 6,800 characters; the tail of the page was not read.
- "Copy handover note" text was not captured.
- The general check-in was run on S-04 only (R-01's general check-in was seen but not answered).
- Only two screenshots were opened and looked at; the rest of the findings come from page text.

The overall verdict: the published hard thresholds (160/110 single reading, 140/90 twice, 38.0 C, shock index, 911 for heavy bleeding and chest pain) route correctly and the phone and clinician page agreed on level and urgency in every run. The problems are in the combinations: a symptom plus a reading never adds up to more than the worse of the two, and several "our rule" symptom routes are one step less urgent than a triage nurse would accept.

---

## 1. Check-in combinations: what her phone said, what the clinician saw

Legend for Verdict: **UNDER** = less urgent than a triage nurse would want; **OVER** = more urgent than warranted; **WORDING** = routing fine, words could delay or mislead; OK = agree.

In every run the phone and the clinician page showed the same level and urgency. Disagreements in *content* are noted in the row.

### Infection check-in (S-01, day 8, check-in moment Nov 30 7:20 AM)

| # | Answers / thermometer | Her phone | Clinician page | Verdict |
|---|---|---|---|---|
| I1 | All no, thermometer skipped | "Thank you. Nothing more to do right now. Your band saw a change. Your answers say you are okay." | Watch. "No call needed. No symptoms reported; care team keeps watching, check-in repeats if the pattern continues." | WORDING: "Your answers say you are okay" is false reassurance (see 2.4). Routing acceptable only if the check-in really repeats; no repeat time is stated on either side. |
| I2 | All no, 37.4 C | Same as I1 | Watch | OK routing, same wording issue |
| I3 | All no, 38.0 C | "Call your care team today. Your temperature reading is high enough that your care team should hear from you today." | Contact care team, Same day. "Temperature of 38.0 C or more reported". Published criterion. | OK |
| I4 | All no, 38.4 C | Same as I3 | Same day | OK |
| I5 | All no, 39.2 C | "Call your care team now. Your temperature reading is high enough that your care team should hear from you now." | Call now. "Temperature of 39.0 C or more reported: call now" | OK |
| I6 | All no, 35.6 C | "Call your care team today. Your temperature reading is lower than expected." | Same day. "Low temperature reported with a changed pattern" | **UNDER**. Temperature under 36.0 C with heart rate and breathing rate already rising is a sepsis screen positive on two criteria. A triage nurse wants this now, not today. |
| I7 | All no, 100.4 F | Same as I3 (the F to C conversion lands on same-day) | Same day | OK |
| I8 | All no, 103 F | Same as I5 | Call now | OK |
| I9 | "Very unwell, confused, or short of breath" only | "Call your care team now. Feeling this unwell, together with your band's readings, needs to be checked right away." The remaining flow (thermometer) is skipped. | Call now. "Feels very unwell with signs of infection: call now" | **UNDER** for two of the three things the question bundles. New confusion or shortness of breath with a rising temperature and heart rate is a 911 situation (the heart-strain check-in sends breathlessness at rest to 911; this one sends it to a phone line). Also the thermometer is never asked, so the nurse has no number. |
| I10 | Flu-like aches only | "Call your care team today. Your answers and your band's readings fit a pattern your care team should check today." | Same day. "Possible infection, source unclear" | OK |
| I11 | Breast pain + red area, 37.4 C | Same as I10 | Same day. "Possible breast infection, same-day call recommended" | OK routing. Clinician headline reads as a diagnosis (see 3). |
| I12 | Uterine symptoms + 39.2 C | "Call your care team now" (temperature reason only) | Call now. Headline and criterion are the temperature only. | OK urgency. The headline drops the uterine symptoms; they are only in the answers panel lower on the page. |
| I13 | Contradictory: "fever or chills: yes", thermometer 37.4 C | "Call your care team today" | Same day. "Possible infection, source unclear" | OK. Symptom correctly wins over a normal number. |

### Blood pressure (hypertensive) check-in (S-02, day 5)

| # | Answers / cuff | Her phone | Clinician page | Verdict |
|---|---|---|---|---|
| B1 | All no; 118/76, 116/74, no pulse | "Thank you. Nothing more to do right now. Your band saw a change. Your answers and your readings say you are okay." | Watch. "Blood pressure in range; care team keeps watching." | WORDING (false reassurance) |
| B2 | All no; 142/92 twice | "Call your care team today. Both of your blood pressure readings were above the usual range." | Same day. Published criterion (ACOG 140/90). | OK |
| B3 | All no; 150/95 then 138/88 | "Please repeat your reading. One of your two readings was high. Rest for 15 minutes, then take one more, so one odd number does not worry you." | Check-in, "One of two readings was high: repeat in 15 minutes. No call is needed yet". | WORDING. Routing is defensible, but nothing enforces the third reading, nothing tells her what to do if she cannot take it, and the row then waits up to 4 hours. "So one odd number does not worry you" tells her how to feel. |
| B4 | All no; 162/104 once | "Call your care team now. Your blood pressure reading is in a range that needs to be checked right away." Result shown after the first reading, no wait. | Call now. "Severe-range blood pressure". Published criterion. | OK. Correct that one severe reading is enough. |
| B5 | All no; 164/108 twice | Same as B4 | Call now | OK |
| B6 | All no; 88/54 with pulse 118 | "Call your care team now. Your pulse is fast compared with your blood pressure. This needs to be checked right away." | Call now. "Shock index 1.34: call now" | OK urgency; a nurse would accept 911 here. "Shock index 1.34" as the whole headline is not ten-second readable; it should show 88/54 and pulse 118. |
| B7 | All no; 88/54 **no pulse**, then 92/60 | First reading: a 5-minute rest. After the second: "Please repeat your reading. One of your two readings was lower than the other. Rest for 15 minutes, then take one more, so one odd number does not worry you." | Check-in, "One of two readings was low: repeat in 15 minutes. No call is needed yet". | **UNDER**. A systolic of 88 at home with no pulse and no question about bleeding or faintness sits for 20 minutes or more with calming language. Pulse is optional in this check-in, so the shock index never runs. |
| B8 | All no; 84/50 twice, no pulse | "Call your care team now. Both of your blood pressure readings were lower than expected." | Call now. "Low blood pressure on two readings" | OK, but only after the 5-minute wait between readings |
| B9 | Headache + vision; 118/76 twice | "Call your care team today. What you told us should be checked by your care team today, whatever your cuff shows." | Same day. Published criterion (AWHONN POST-BIRTH). | OK |
| B10 | Headache + vision + upper belly pain; 150/98 and 152/100 | Same as B9: "Call your care team **today**" | Same day. Headline is the symptom route only. Panel says "Routed same-day 7:20 AM **on the first reading**". | **UNDER, the most important finding.** Blood pressure of 140/90 or more together with persistent headache, visual changes or right upper belly pain is postpartum preeclampsia with severe features until proven otherwise: immediate evaluation, not a same-day call. The engine takes the worse of two same-day outcomes and stays same-day. The clinician headline does not mention the readings, and "on the first reading" is wrong (she was routed on her symptoms). |
| B11 | New face/hand swelling only, cuff not taken | "Call your care team today ... whatever your cuff shows." Then: "Call first. A blood pressure reading also helps your care team." | Same day | OK |
| B12 | All no; 118/76 with pulse 110, twice | "Call your care team today. Your pulse is fast compared with your blood pressure." | Same day. "Shock index 0.93" | OK to mild OVER. A resting pulse of 110 on day 5 deserves a call, but "shock index" is a bleeding tool; the headline should say "pulse 110 at rest". |
| B13 | All no; she leaves before the cuff | "Next: a blood pressure reading ... It takes about 10 minutes in total" | Check-in. "Waiting for her check-in and cuff readings. **Waiting for her answers.**" Ward: "the care team's to chase after 4 h". | WORDING on the clinician side: she has answered; only the cuff is missing. 4 hours is long for a requested postpartum blood pressure. |

### Bleeding (hemorrhage) check-in (S-03, day 11, 1:16 PM)

| # | Answers / cuff | Her phone | Clinician page | Verdict |
|---|---|---|---|---|
| H1 | All no; 118/76 pulse 80, twice | "Thank you. Nothing more to do right now ... Your answers and your readings say you are okay." | Watch. "No bleeding symptoms reported; care team keeps watching." | WORDING (false reassurance), and the band is still showing heart rate up and pulse amplitude down |
| H2 | "Soaking a pad in an hour or less, or large clots" only | EMERGENCY. "Call 911 now. Heavy bleeding together with a fast heart rate needs emergency help right away." Shown immediately; remaining questions and the cuff are skipped. "Then call your care team. They have already been notified." | Call now. "Emergency first. Her app is telling her to call emergency services now, then her care team. Call her to confirm help is on the way." | OK. This is the right behaviour and the best screen in the app. |
| H3 | Dizzy on standing only; 118/76 pulse 88, twice | "Call your care team today. Your answers and your band's readings fit a pattern your care team should check today." | Same day. "Possible blood loss pattern" | **UNDER**. Orthostatic dizziness with a heart rate that has risen over hours and a falling pulse amplitude is a call-now presentation even with a normal seated pressure. |
| H4 | Dizzy + racing heart, cuff abandoned | "Call your care team today." Then "Call first. A blood pressure reading also helps your care team." | Same day | **UNDER**, same reason, and now with no reading at all |
| H5 | All no; 88/54 pulse 118 | "Call your care team now. Your pulse is fast compared with your blood pressure." | Call now. "Shock index 1.34" | OK to slightly UNDER: in a bleeding check a shock index over 1.3 with a systolic under 90 should be emergency-first. |
| H6 | All no; 84/50 pulse 70, twice | "Call your care team now. Both of your blood pressure readings were lower than expected." | Call now | OK |
| H7 | All no; 104/60 pulse 100, twice | "Call your care team today. Your pulse is fast compared with your blood pressure." | Same day. "Shock index 0.96" | OK for a demonstration; many units would call at 0.9 in a suspected bleed |
| H8 | Contradictory: heavy bleeding yes, everything else would be no, 118/76 pulse 80 | EMERGENCY, Call 911 | Emergency first | OK. A normal reading does not downgrade a reported heavy bleed. |

### Heart-strain trend check-in (S-04, day 27, "Trend continues: targeted check-in")

| # | Answers | Her phone | Clinician page | Verdict |
|---|---|---|---|---|
| C1 | All no | "Thank you. Nothing more to do right now ... Your answers say you are okay." | Watch. "No symptoms reported; care team keeps watching the trend." | WORDING |
| C2 | Chest pain or short of breath at rest | EMERGENCY. "Call 911 now. Chest pain or trouble breathing while you are resting needs emergency help right away." | Emergency first. Published criterion (AWHONN). | OK |
| C3 | Leg/foot swelling only | "Call your care team today" | Same day. "Breathlessness lying down, swelling or night cough with a rising heart rate trend" | OK urgency. **Missing question**: nobody asks whether the swelling is in one leg or painful (clot), and the headline lists three symptoms when she reported one. |
| C4 | Breathless lying flat + leg swelling + sudden weight gain + night cough/gasping | "Call your care team today" | Same day, same headline as C3 | **UNDER**. Four of four heart-failure symptoms on a 7 to 10 day rising heart rate and breathing trend is the same urgency as ankle swelling alone. A nurse wants this seen now. |
| C5 | Contradictory: "wake up gasping: yes", "short of breath at rest: no" | "Call your care team today" | Same day | UNDER (mild). Waking up gasping is breathlessness at rest that she has not recognised as such; it should at least be call-now. |

### General check-in (S-04, "First check-in: general questions")

| # | Answers | Her phone | Clinician page | Verdict |
|---|---|---|---|---|
| G1 | All no (run four times) | "Thank you. Nothing more to do right now ... Your answers say you are okay." | Watch. "No symptoms reported; care team keeps watching." | WORDING |
| G2 | "Any new pain" only | "Call your care team today" | Same day. "Feels unwell with changed patterns". Our rule. | **OVER**. Any new pain in a woman 3 to 4 weeks postpartum (back, nipple, perineal, headache from no sleep) becomes a same-day care-team task. This is the main alarm-fatigue source. Also the headline says "feels unwell" when she answered no to that. |
| G3 | "Everyday reason" only | Reassured, as G1 | Watch. "No symptoms reported". | OK routing. The clinician text does not say she gave an everyday reason. |
| G4 | Contradictory: "unwell in a way that worries you: yes" + "everyday reason: yes" | "Call your care team today" | Same day | OK. Her worry correctly wins. |
| G5 | One tap "Rough night. I'm fine." (seen on R-01, not tapped) | Not run | Not run | Not tested |

---

## 2. Every sentence on her phone

**2.1 All steady (level 0).** "All steady. Nothing needs your attention right now." Acceptable. Footer "Not feeling right? Call your care team any time. You do not need to wait for this app." is exactly right and should stay on every screen.

**2.2 Watch (level 1, clinician only).** Her phone still says "All steady. Nothing needs your attention right now." while the clinician page says "Her patterns have changed". Not telling her is defensible; telling her the opposite is not. Replace on every level 0 and level 1 screen with:
> "Nothing to do right now. Your band is keeping track."

**2.3 Check-in card.** "A quick check-in. Your temperature, heart rate and breathing have been drifting up from your usual. This is a check, not an alarm. It takes about a minute, and your answers go to your care team. Nothing is sent until you finish." Good. For the bleeding check, "A quick check-in" understates it. Suggest:
> "Please answer now: 3 questions about your bleeding."
and add under it: "If you are soaking a pad in an hour or passing large clots, call 911 now. Do not wait for this app."

**2.4 Reassured after answering no.** "Thank you. Nothing more to do right now. Your band saw a change. Your answers say you are okay. Both are common after a birth." and "...Your answers and your readings say you are okay."
- "say you are okay" is a clinical conclusion from a questionnaire. It is the one sentence here a lawyer and a nurse will both circle.
- "we will only check in again if the change continues" gives no time and no safety net.

Replace with:
> "Thank you. You do not need to do anything else right now. Your band noticed a change, and you told us you have none of the symptoms we asked about. Your care team can see your answers and your band keeps watching. If anything changes or you start to feel unwell, call your care team. You do not need to wait for this app."

**2.5 Same-day.** "Call your care team today. Your answers and your band's readings fit a pattern your care team should check today." Clear, not a diagnosis. Two changes:
- "today" at 11 PM means nothing. Say "within the next few hours" or give the line's hours.
- "If you feel much worse, or cannot reach them and it feels urgent, call 911." "Feels urgent" asks an exhausted woman to judge. Replace with: "If you feel worse, or you cannot reach them, call 911."

**2.6 Call now.** "Call your care team now. ... Most women who call are fine after being checked. Calling now is the safe step." The second sentence is kind, but on a 164/108 or shock index 1.34 screen "most women are fine" can be read as permission to wait until the baby is asleep. Replace with:
> "Please call now, even if you feel all right. This cannot wait until later today."

"Your pulse is fast compared with your blood pressure" is good plain language. "Both of your blood pressure readings were lower than expected" is fine.

**2.7 Emergency.** "Call 911 now. Heavy bleeding together with a fast heart rate needs emergency help right away." / "Then call your care team. They have already been notified." Good. Add one line for the woman alone: "Unlock your door and lie down with your feet up while you wait." and "Do not drive yourself."

**2.8 After acknowledgement.** "Your care team is on this. A nurse saw your check-in at 8:10 AM and will call you. If you have not heard from them in 30 minutes, or you feel worse, call them." Good, and it gives a time. Two cautions: it promises a call the clinician page does not make anyone commit to, and for a call-now case 30 minutes is too long; make it 10 minutes and "call 911" for call-now.

**2.9 After "No one picked up".**
- Call-now: "Nobody answered: call 911 now. Tell them the same words." Good.
- Same-day: "Try again in 15 minutes. If you feel worse, call 911. Your care team can see that nobody picked up. If you feel worse, call 911." The 911 line appears twice. There is no end to the loop: after a second failed try she needs "If no one answers a second time, go to your nearest emergency department or call 911."

**2.10 Hand-off ("Send this to someone").** The message text is good: "I need to call my care team now. Please help me make the call. Care team line ... What to tell them ... If nobody answers, call 911." One thing to verify: the hand-off page opened for S-01 after the nurse acknowledged showed "No call is needed right now. If she asks you to call for her, this page will show who to call and what to say." For a partner who was just sent a "please call for me" message, that reads as a stand-down. It should say "Her care team has seen this and will call her. If she has not heard in 30 minutes or gets worse, call (555) 555-0100." (Seen once; the unacknowledged state was not checked.)

**2.11 Cuff flow.**
- "Rest quietly for 5 minutes first" and "This takes about 10 minutes in total" are correct technique for a blood pressure check and wrong for a bleeding check, where they delay the first number. In the bleeding check, take the first reading straight away.
- "If the baby needs you, that comes first." Fine after 118/76. Not fine after a first reading of 150/95 or 88/54. Show it only when the first reading is in range.
- "so one odd number does not worry you" tells her how to feel. Replace with "so your care team has a clear answer."
- "Your first reading was a little high." "A little" minimises. Use "Your first reading was above the usual range."
- Error texts ("The top number is usually the bigger one. Are they swapped?") are helpful and blame-free.

**2.12 Thermometer step.** "If you have a thermometer, what does it read? Your care team will ask for this number if you call. No thermometer nearby? Skip this." Good. Add "Take it under your tongue, not on your forehead, and wait 15 minutes after a hot drink."

**2.13 "What to tell them".** "I am 8 days after giving birth. My band flagged a change and I have ..." Excellent. In the shock index case the script says "My band flagged a change. My blood pressure readings were ..." and should always include the pulse.

**2.14 Waiting / overdue (read from the code, not seen).** "Still here when you have a minute." is too soft for a bleeding check. "Your care team may call or message you to check in." Fine.

Nothing on the phone blames her. Nothing names a condition. The diagnosis-like language is on the clinician side only.

---

## 3. Clinician side

**Is the reason usable in ten seconds at 3 AM?** Mostly yes. The action panel gives level, urgency, a one-line reason, "Routed same-day 8:05 AM on her symptoms, 5 min ago", the criterion and whether it is published or "our rule", and what her phone is telling her. The published / ours label is the most trustworthy thing on the page; keep it.

**Missing from the action panel or the ward row:**
1. **What she actually said and her numbers.** They sit in a separate "Her answers and cuff readings" panel that is below the fold at 1440x900. The headline for a routed patient should carry them: "Yes: painful breast, red area, fever/chills, aches. Thermometer 38.4 C."
2. **The readings behind a shock index.** "Shock index 1.34: call now" forces the nurse to do arithmetic backwards. Show "88/54, pulse 118 (shock index 1.34)".
3. **How to reach her.** No phone number, no preferred contact, no emergency contact, no address for dispatch, no language or interpreter need.
4. **A clock that counts against the urgency.** "Routed 5 min ago" is there; there is no "call-now unacknowledged for 12 min" escalation or colour change, and nothing says who is paged if nobody acknowledges.
5. **Whether she has called.** The ward row did show "She called at 7:25 AM and nobody picked up", which is excellent; it should be in red at the top of the action panel, because it means the failure is ours.
6. **The combination.** In B10 the headline was the headache route only; 150/98 and 152/100 were not in it.
7. **What "Acknowledge" commits to.** It changes her phone to "a nurse ... will call you". The button should say "Acknowledge: I will call her".

**Things a nurse would distrust or misread:**
- **"Possible breast infection, same-day call recommended"** as the large headline (also "possible uterine infection", "possible wound infection", "possible blood loss pattern"). That is a provisional diagnosis in the place a diagnosis goes, in an app that says it never diagnoses. Use "Breast symptoms with a rising temperature and heart rate: same-day call".
- **Skin temperature 35.6 C, "warmer"** in a tile directly above a thermometer reading of 38.4 C and next to a rule that routes under 36.0 C. The caption "wrist skin, not core temperature" is there and the chart footnote says not to read it against thermometer thresholds, but an absolute number in degrees will be read as a temperature. Show the change only: "+0.9 C above her usual wrist temperature".
- **"Blood oxygen estimate 96 %, usually 95 to 98"**. The limitations page says the measure is uncalibrated. A percentage will be read as SpO2, and 95 is the early-warning cutoff. Either hide it from the triage view or show it as "in her usual range" with no number.
- **"Routed same-day 7:20 AM on the first reading"** when she was routed on her symptoms (B10).
- **"Waiting for her answers"** when she has answered and only the cuff is outstanding (B13).
- **"Feels unwell with changed patterns"** when she answered no to feeling unwell and yes to new pain (G2).
- **"Score 100 of 100", "Confidence High (1.00)"**: a nurse will read these as probability of disease.
- "Schedule comparison: routine visit in 13 days" is a pitch line, not a triage fact; move it out of the action panel.

**Is "Level 1: Watch, clinician only" defensible for one bad night?** Yes, as long as three things hold, and the first two already do: the absolute sleeping limits (110 bpm, 26 breaths a minute) bypass it, and she can always call. The third does not hold yet: the limitations page reports 22.6% of real nights were a watch. A list where a quarter of rows are "watch, no action" will be ignored within a week. A watch should not be a row the nurse must look at; it should be a filter. And her phone must stop saying "All steady" on those nights (2.2).

---

## 4. Thresholds, windows and missing questions

| Item | Now | Change | Grade |
|---|---|---|---|
| Blood pressure 140/90 or more **plus** headache, vision change or right upper belly pain | Same day (worse of two same-day outcomes) | Call now. This is the definition of severe features. Add a combination rule: any neuro symptom + either reading at or above 140/90. | **Must change for safety** |
| Bleeding check: dizzy/faint on standing or racing heart, on a rising heart rate and falling pulse amplitude | Same day | Call now; emergency-first if she has fainted or cannot stand | **Must change for safety** |
| Infection check: "very unwell, confused, or short of breath" as one question | Call care team now | Split into three. Shortness of breath or new confusion: emergency-first. "Very unwell": call now. | **Must change for safety** |
| Unanswered bleeding check-in | Care team's task after 4 hours | 30 minutes, with a phone call, not a row | **Must change for safety** |
| Single low reading with no pulse (hypertensive check) | Wait 5 min, then possibly "repeat in 15 minutes" | Any systolic under 90: pulse becomes required, ask about bleeding and faintness, and one low reading with any symptom routes now | **Must change for safety** |
| Call-now routed, not acknowledged | No visible escalation | Page a second person at 10 minutes; state it on the page | **Must change for safety** (before a pilot; for the demo, state it as a gap) |
| Temperature under 36.0 C with rising heart rate/breathing | Same day | Call now | Should change |
| Heart-strain check: several cardiac symptoms together, or "wake up gasping" | Same day | Two or more cardiac symptoms, or waking gasping: call now | Should change |
| Unanswered check-in, general/infection | 12 hours | 4 hours for the infection check; 12 hours is fine for the general one | Should change |
| Unanswered cuff request | 4 hours | 1 to 2 hours | Should change |
| "One of two readings was high: repeat in 15 minutes" | No limit, no fallback | If the third reading is not entered within 30 minutes, route same-day on the high reading | Should change |
| General check-in: "any new pain" | Same day | Ask where and how bad; route only for severe, chest, calf, head or belly pain | Should change (alarm fatigue) |
| Shock index label in the blood pressure check | "Shock index 0.93" for 118/76, pulse 110 | Route on resting pulse 110 or more as a pulse rule; keep shock index for the bleeding check | Should change |
| Diastolic 100 to 109 | Listed under early-warning criteria (`dbp_high: 100`) but not used; routes same-day as 90 or more | Either use it or delete it from the file; the Sources page quotes "diastolic over 100" as a rule the app uses | Should change (consistency) |
| Early-warning heart rate/respiratory/SpO2 values in the file | Not applied to anything she enters (a typed pulse of 130 or 45 alone does nothing unless the shock index trips) | Apply heart rate over 120 or under 50 to any typed pulse | Should change |
| Severe range 160/110, single reading, call now | As is | None. Correct, including not waiting for a second reading. | Fine |
| Hypertension 140/90 on two readings 5 minutes apart, same day | As is | Fine for home triage; say in the docs that this is a triage repeat, not the 4-hour diagnostic interval | Fine for a demonstration |
| Fever 38.0 C / 100.4 F same day; 39.0 C now | As is | Fine | Fine |
| Shock index 0.9 same day, 1.0 now | As is | Fine; consider emergency-first at 1.3 or more in the bleeding check | Fine for a demonstration |
| Heavy bleeding: pad in an hour or large clots, 911 | As is | Define "large" ("bigger than an egg") | Fine |
| Chest pain or breathless at rest, 911 | As is | Fine | Fine |
| Sleeping heart rate 110 / breathing 26 sends only a check-in | As is | A sleeping average of 110 is very abnormal; acceptable as a check-in only if the unanswered window is short | Fine for a demonstration |

**Missing red-flag questions** (all in the AWHONN POST-BIRTH list or standard triage):
- Seizure (hypertensive check): must add.
- Shortness of breath (hypertensive check; pulmonary oedema): must add.
- Fainting or passing out (bleeding check): must add.
- One-sided leg pain, redness, swelling or warmth (no check-in asks; the heart-strain "swelling in legs or feet" hides it): must add.
- Thoughts of harming yourself or the baby (nowhere): should add, at least on the general check-in, with its own route.
- Coughing blood / pink frothy sputum; palpitations (heart-strain check): should add.
- Pain or burning passing urine, flank pain (infection check): should add.
- Severity of the headache and whether it responded to medication: should add.

---

## 5. What a safety committee would ask before any pilot

1. **Does it work on postpartum women at all?** Sensitivity and lead time on real postpartum data, not simulations. *Answered honestly on Limitations*: no real postpartum patient, simulated patients are written vignettes, seeds were searched so scripted moments land, baseline untested on postpartum data.
2. **What is the alert burden per nurse per 100 patients?** *Partly answered*: 2.8% of real nights ended in a check-in and 22.6% in a watch, about 12 times the simulated rate, on non-postpartum volunteers. No staffing model.
3. **Does it work across skin tones, wrist sizes and band fits?** *Answered*: green PPG weakens on darker skin, pipeline run on one wearer, named as the first thing a real study must check.
4. **What happens when nobody acts?** Unanswered check-ins, unacknowledged call-now, care line not answered, out of hours. *Not answered* on the part of Limitations that was read; How it works gives the 12 hour / 4 hour windows only.
5. **Who owns the symptom-routing rules and who signed them off?** Most routes are "our rule", and the combinations in section 4 under-triage. *Partly answered*: thresholds are called "regression-tested, not validated"; no clinical owner named.
6. **Could "you are okay" delay care?** False-reassurance risk when the band is quiet, not worn, loose, or she answers no. *Partly answered* for the band (a slow rise inside her range is missed; short nights are scored later); *not answered* for the reassurance wording.
7. **Are the displayed numbers safe to show?** Wrist skin temperature in degrees, an uncalibrated oxygen percentage, pulse-shape drift never checked against a cuff. *Answered* in Limitations (oxygen is an uncalibrated estimate, drift "has never been checked against a cuff", the classifier abstains on wrist data), but the clinician view still shows the oxygen figure as a percentage.
8. **Regulatory status, consent, data sharing, language and literacy, and who is clinically responsible at 3 AM.** "Not a medical device" is stated on every page. The rest was *not found* in the part of Limitations that was read.

---

## Fix before the demo (most safety-relevant first)

1. **Blood pressure check-in, symptoms plus raised readings** (`/mother?patient=S-02`, headache/vision/upper belly pain = yes, cuff 150/98 and 152/100). Now: "Call your care team today"; clinician headline shows the symptom only and says "on the first reading". Should: call now, with a headline "Headache + vision changes, BP 150/98 and 152/100". Add a combination rule to `clinical_rules.json`.
2. **Bleeding check-in, dizziness or racing heart** (`/mother?patient=S-03`, dizzy = yes, bleeding = no). Now: "Call your care team today", even with no cuff reading. Should: call now.
3. **Infection check-in red-flag question** (`/mother?patient=S-01`, last question). Now: "very unwell, confused, or short of breath" is one question that sends her to the care line. Should: three questions; shortness of breath or confusion go to the 911 screen, as the heart-strain check-in already does.
4. **Reassured screen on every check-in** (all "no" on any patient). Now: "Your answers say you are okay." Should: the replacement in 2.4, with no "okay" and with "if anything changes, call".
5. **Low first reading in the blood pressure check-in** (`/mother?patient=S-02`, 88/54 with no pulse). Now: a rest timer, then "one odd number does not worry you", clinician sees "No call is needed yet". Should: require the pulse under 90 systolic, ask about bleeding and faintness, and show the care line while she waits.
6. **Unanswered bleeding check-in window** (ward row and `/how-it-works`). Now: "the care team's to chase after 4 h". Should: 30 minutes, and say so on the ward row.
7. **Clinician headline wording** (`/patient/S-01` routed, `/patient/S-03`). Now: "Possible breast infection", "Possible blood loss pattern", "Shock index 1.34". Should: what she reported plus her numbers ("Breast pain, red area, fever; thermometer 38.4 C"; "88/54, pulse 118"), no condition name.
8. **Phone on a watch night** (`/mother?patient=S-01`, "Watch: first night off baseline"). Now: "All steady. Nothing needs your attention right now." while the clinician sees a watch. Should: "Nothing to do right now. Your band is keeping track."
9. **Wrist temperature and oxygen tiles** (`/patient/S-01` routed). Now: "Skin temperature 35.6 C" and "Blood oxygen estimate 96 %" beside a thermometer rule. Should: wrist temperature as a difference from her usual; oxygen without a percentage or out of the triage view.
10. **Call-now wording and the same-day "no one picked up" loop** (any call-now result; S-02 142/92 twice then "No one picked up"). Now: "Most women who call are fine after being checked"; same-day says "Try again in 15 minutes" with the 911 line twice and no end. Should: "Please call now, even if you feel all right"; after a second failed call, "go to your nearest emergency department or call 911".
