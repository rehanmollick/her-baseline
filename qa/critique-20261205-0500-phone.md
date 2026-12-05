# Critique: phone seat and designer seat (2026-12-05, 05:00 round)

Reviewed with a real Chromium driven by Playwright against http://localhost:3000, at 390x844 (touch, 2x) and 1280x720.
All screenshots are in `/private/tmp/claude-501/s/911288039737/scratchpad/c5/shots/` (called SHOTS below). `name.jpg` is the first viewport, `name--bottom.jpg` is scrolled to the end, `name--full.jpg` is the full page.

How to read the evidence:

- "Seen" means I opened the screenshot and looked at it.
- "Measured" means it comes from the DOM (element sizes, font sizes, what element is on top at a point). I did not open every one of the 189 screenshots; where a finding is measured only, it says so.
- No console or page errors were raised on any page in any run.
- No page scrolls horizontally at either size (document width equals viewport width on all 40+ states measured).
- Every page and patient I visited carries a "Simulated" or "Real band data" tag (text count per page was never zero). I did not check each individual chart on `/quiet`, `/sensor-bio`, `/how-it-works` and `/limitations` one by one, so a single untagged chart inside those long pages could have been missed.
- Not covered: the 5-minute wait between two non-severe cuff readings (164/108 goes straight to "call now", so the wait screen never appeared), and guided demo steps 10 to 14.

---

## 1. Bugs, most severe first

### B1. Guided demo is a dead end on a phone at every mother-app step (steps 3, 4 and 7)
- Page and viewport: Guided demo, `/mother?patient=S-01`, 390x844.
- Saw: the guided-demo strip (Back / Next / Exit) is not visible at all. The mother's app fills the screen and covers it. Measured: the strip sits at y=585..747, but the topmost element at the centre of "Next" is the mother's home screen (`home` at step 3, `night-line` at step 4, `phone-footer` at step 7). A real tap on Next timed out for 30 s with "home ... intercepts pointer events". Seen in `p-tour-3.jpg` and `p-tour-7.jpg`: no strip anywhere on screen.
- Effect: anyone who taps "Start the guided demo" on a phone is stranded at step 3 of 14 with no Next and no Exit. The ward page itself invites phone users in ("Start the guided demo" is the biggest button on `/` at 390).
- Should be: the strip stays on top of the mother's full-screen app (raise its z-index above the full-bleed layer, and pin it to the bottom edge since the clock bar is hidden on this page). The mother's content then needs bottom padding equal to the strip height.
- Screenshots: `SHOTS/p-tour-3.jpg`, `SHOTS/p-tour-4.jpg`, `SHOTS/p-tour-7.jpg`.

### B2. "Your care team is on this" tells her something that has not happened
- Page and viewport: `/mother?patient=S-01` after the nurse presses Acknowledge (guided demo step 7), 390x844. Seen.
- Saw: "They saw your check-in at 8:11 AM and are in touch with you. Follow the plan they gave you." The only thing that happened on the clinician side is one press of Acknowledge. Nobody has called her and she has no plan. The red call button also drops to a plain white outline at this point.
- Effect: a tired mother reads "follow the plan they gave you", has no plan, and either waits or feels she missed something. This is the one place where the phone and the clinician view say different things: clinician shows "acknowledged, in care"; phone claims contact.
- Should be: "A nurse saw your check-in at 8:11 AM. They will call you. If you have not heard from them in 30 minutes, call the care team line." Keep the call button filled, not outlined, until a call is logged.
- Screenshot: `SHOTS/p-tour-7.jpg`.

### B3. "What to tell them" produces a broken sentence for the most urgent answer
- Page and viewport: `/mother?patient=S-01`, answer Yes only to "Do you feel very unwell, confused, or short of breath?", 390x844. Measured from on-screen text.
- Saw: "I am 8 days after giving birth. My band flagged a change and I have feeling very unwell, confused or short of breath."
- Should be: "I am 8 days after giving birth. My band flagged a change. I feel very unwell, confused or short of breath." This is the script she reads aloud to a nurse or 911, on the "Call your care team now" screen.
- Screenshot: `SHOTS/f1-06-very-unwell.jpg`.

### B4. Status line is cut off at the right edge of the patient header
- Page and viewport: `/patient/S-02` at "Severe range: call now", 390x844. Seen.
- Saw: "Not yet acknowledged · call-now reached 1 min ag" and the rest runs off the card. At 1280 the full line is "Not yet acknowledged · call-now reached 1 min ago (first routed 7:50 AM)", so on the phone the whole "(first routed 7:50 AM)" part is lost as well.
- Should be: let the line wrap (remove the no-wrap on this line below the tablet breakpoint).
- Screenshot: `SHOTS/p-patient-S02-severe.jpg`.

### B5. At 1280x720 the mother's phone frame is taller than the screen, so the second row of actions is cut by the clock bar
- Page and viewport: `/mother?patient=S-02` at call-now, 1280x720. Seen.
- Saw: "No one picked up" and "Call 911" are sliced in half by the fixed clock bar; "What to tell them" is entirely below it. The phone frame scrolls inside itself, which nothing on screen signals.
- With the guided-demo strip up (step 4) it is worse: the strip says "Try it: Answer them yourself" but the "Start" button inside the phone is below the fold. Seen in `d-tour-4.jpg`: the card is cut at "to your care team".
- Should be: size the phone frame to the space that is left (viewport height minus nav, clock bar, disclaimer and the tour strip when it is open), and scale the phone down at heights under 800 px so the first screen of the app fits.
- Screenshots: `SHOTS/d-mother-S02-callnow.jpg`, `SHOTS/d-tour-4.jpg`.

### B6. At 1280x720 the ward shows no complete patient row above the fold
- Page and viewport: `/`, 1280x720. Seen.
- Saw: the intro card, the "Postpartum ward" header and the four count tiles take the first 540 px. The first row (Patient S-02, "Severe-range blood pressure: call now.") starts at y=541 and is cut by the clock bar at y=620; its right-hand text "Last night scored / 1 h ago" is half hidden.
- Should be: on short screens collapse the intro card to one line plus the button (or hide it once the demo clock has moved), so two full rows show.
- Screenshot: `SHOTS/d-ward.jpg`.

### B7. On a phone the guided-demo strip plus the two fixed bars cover about half the screen
- Page and viewport: Guided demo step 5, `/patient/S-01`, 390x844. Seen and measured.
- Saw: strip 520..750 plus clock bar and disclaimer down to 844: 324 of 844 px (38%) is fixed chrome, on top of a 60 px header. Step 8's strip is 297 px tall (measured), leaving about 390 px of page. The "Rule" box the step talks about is cut mid-sentence ("Rising temperature and heart rate against personal baseline plus").
- Should be: while the tour is open on a phone, hide the clock bar and the disclaimer bar (the strip can carry the date), and cap the strip text at three lines with a "more" toggle.
- Screenshot: `SHOTS/p-tour-5.jpg`, `SHOTS/p-tour-8.jpg`.

### B8. After "No one picked up" on a same-day result there are two different 911 instructions stacked
- Page and viewport: `/mother?patient=S-01` result, tap "No one picked up", 390x844. Seen.
- Saw: a box "Try again in 15 minutes. If you feel worse, call 911." and directly under it the older line "If you feel much worse, or cannot reach them and it feels urgent, call 911." Two thresholds ("worse" and "much worse"), and the second says "cannot reach them", which is exactly the state she is in, so read literally it tells her to call 911 now.
- Should be: remove the lower line once the box is showing, and use one wording: "Try again in 15 minutes. If you feel worse while you wait, call 911."
- Screenshot: `SHOTS/m1-23-after-nobody-answered.jpg`.

### B9. Tap targets under 44 px (measured)
- Guided demo strip, 390: "Back" 59x35, "Next" 57x35, "Exit" 27x23. These are the only controls a phone presenter uses. `SHOTS/p-tour-5.jpg`.
- Mother's app: "See the page they open" link is 25 px tall, directly under "Send this to someone". `SHOTS/f2-21-after-save.jpg`.
- Clinician pages at 390: ward filter chips ("All 12" 64x35, "Simulated 4", "Real band data 8"), "Collapse 2 watches" 154x35, all "Jump to key moment" chips (35 px tall), "Copy handover note" 157x35, "Show all 7 events" 142x35.
- `/tonight` at 390: night chips "Nov 21" etc. 72x35, speed "0.5x / 1x / 2x" 42x35, scrub slider 28 px tall. `/quiet` at 390: threshold chips "1", "2" 34x35, slider 28 px.
- `/sensor-bio` at 390: the "On this page" links are 34 px tall.
- Should be: min-height 44 px on anything tappable below the desktop breakpoint. Everything else in the mother's app already passes.

### B10. Result headline says "reading" after two readings
- Page and viewport: `/mother?patient=S-02`, after saving 164/108 twice, 390x844. Measured from on-screen text.
- Saw: "Your blood pressure reading is in a range that needs to be checked right away." while the script below says "My blood pressure readings were 164/108 and 164/108."
- Should be: "Your blood pressure readings are in a range ..." when there are two.
- Screenshot: `SHOTS/f2-22-after-save.jpg`.

### B11. Small text (measured)
- Mother's app: only the "SIMULATED" tag (12.6 px) and the disclaimer (13.7 px) are under 14 px. Fine.
- Clinician pages at 390: every eyebrow label ("Days postpartum", "Risk factors", "Medications", "Why this flagged") is 12.9 px, and the "usually 67 to 71" baseline ranges are 13.3 px. The baseline range is the core of the product and should be at least 14 px.
- `/tonight` at 390: chart axis labels are 11 to 11.5 px ("2 AM", "40", "IR", "OK?"). `/how-it-works` at 390: diagram labels are 10.5 to 11 px ("HER USUAL RANGE, PER SIGNAL", "previous 14 nights · median and spread").

### B12. The top navigation on a phone hides where you can go
- Page and viewport: every non-mother page, 390x844. Seen.
- Saw: after "Clinician ward" the next item shows as "Mot" under a fade with a chevron. On `/tonight` the bar shows only "Replay a night" between two chevrons; the route is `/tonight` but the item is called "Replay a night".
- Should be: a "Menu" button that opens the full list on a phone. Lower priority: it works, it is just not discoverable.
- Screenshots: `SHOTS/p-ward.jpg`, `SHOTS/p-tonight.jpg`.

Not bugs, checked and fine: tapping "Call care team line" (a real `tel:+15555550100` link, 78 px tall); "No one picked up" changes the screen in both flows; "+" on an empty cuff field starts at 120 rather than 1; a severe first reading skips the 5-minute wait and goes straight to "Call your care team now"; after her answers the clinician page for S-01 shows "Level 3: Contact care team / Same day / Not yet acknowledged · routed just now", and for S-02 shows "Cuff reading 1: 164/108 mmHg" and "Cuff reading 2: 164/108 mmHg". Phone and clinician agree in every state except B2.

---

## 2. The mother's seat (3 AM, one hand, baby on the other arm)

### Flow A: S-01, the check-in (`/mother?patient=S-01` at "Check-in sent to her phone")

1. Home. "Good morning / Day 8", a card "7 SHORT QUESTIONS · ABOUT 1 MINUTE / A quick check-in", one green "Start" button. Primary action is obvious in under 2 seconds. (`SHOTS/m1-01-home-checkin.jpg`)
   - Unclear or alarming: "Your temperature, heart rate and breathing have been drifting up from your usual." Three vital signs "drifting up" is the first thing she reads, before the reassurance.
     Rewrite: "Your band noticed a few small changes from your usual. A few questions will help your care team know if they matter."
   - Good, keep: "This is a check, not an alarm." and "Nothing is sent until you finish."
   - "Good morning" at 3 AM is a small jar; "Hello" below 5 AM would be kinder.
2. Question 1 of 7: "Is one breast painful, or more tender than usual?" Big Yes / No. I answered Yes. Clear.
3. Question 2: "Do you see a red area, or feel a hard or warm spot on a breast?" Clear.
4. Question 3: "Have you had a fever, chills, or felt shivery?" Clear.
5. Question 4: "Do you feel achy, like you are coming down with the flu?" Clear.
6. Question 5: "Do you have lower belly pain that is getting worse, or bleeding or discharge that smells unusual?"
   - Misread risk: every woman is bleeding on day 8. Half asleep, "or bleeding" reads as its own item and she answers Yes.
     Rewrite: "Is pain low in your belly getting worse, or does your bleeding or discharge smell bad?"
7. Question 6: "If you have a cesarean or tear wound: is it more red, swollen, painful or leaking?"
   - "tear wound" is not a phrase she uses, and there is no answer for "I do not have one" other than guessing No.
     Rewrite: "If you have stitches or a cesarean cut: is it getting more red, swollen, painful, or leaking?" with a hint under No: "No, or no stitches".
8. Question 7: "Do you feel very unwell, confused, or short of breath?" Three things in one. A Yes here goes to "Call your care team now". Acceptable because any one of them should; keep, but fix the script sentence (B3).
9. "One last thing · optional / If you have a thermometer, what does it read?" with "Save and finish" and "Skip". Clear, and "No thermometer nearby? Skip this." is exactly right. (`SHOTS/m1-09-temperature.jpg`)
10. Result. "CONTACT CARE TEAM · TODAY / Call your care team today / Your answers and your band's readings fit a pattern your care team should check today." One red button "Call care team line (555) 555-0100", then "No one picked up". Primary action obvious. No diagnosis anywhere: the word "infection" never reaches her. (`SHOTS/m1-20-result.jpg`, seen)
    - "CONTACT CARE TEAM · TODAY" in red capitals is the clinician's routing label, not her language. Rewrite the eyebrow: "TODAY, NOT URGENT" or drop it; the headline already says it.
    - "fit a pattern your care team should check today" is vague in a way that invites the worst guess. Rewrite: "Your answers and your band's readings together are worth a call today. Most calls like this end with simple advice."
    - "Your care team has already been notified." She may read this as "so I do not need to call". Rewrite: "Your care team can already see this. Please still call: do not wait for them to call you."
    - "See the page they open" (under "Send this to someone"): "they" has no referent and it looks like a demo control. Rewrite: "Preview what they will see", or move it to the demo controls.
11. Tap "Call care team line": opens the dialer link; the screen does not change. Fine, but when she comes back from the call nothing asks "Did you get through?". The "No one picked up" button carries that alone.
12. Tap "No one picked up": box "Try again in 15 minutes. If you feel worse, call 911." plus the second 911 line (B8). (`SHOTS/m1-23-after-nobody-answered.jpg`, seen)
    - At 3 AM "try again in 15 minutes" is a lot to ask with no timer and no reminder. Suggest: "We will remind you in 15 minutes" and actually show a countdown, the way the cuff flow does.
13. Later, after the nurse acknowledges: "Your care team is on this ... Follow the plan they gave you." See B2; this is the most misleading sentence in her app.

### Flow B: S-02, the cuff (`/mother?patient=S-02` at "Cuff reading requested")

1. Home. "4 SHORT QUESTIONS · ABOUT 1 MINUTE / A quick check-in / Your band noticed a change that is worth a blood pressure check." Calm and specific. Keep. (`SHOTS/m2-01-home.jpg`)
2. Four questions: "Do you have a headache that will not go away?", "Any changes in your vision, like blurring, flashing lights or spots?", "Any pain high in your belly, or under your ribs on the right side?", "Is there new swelling in your face or hands?" All clear. I answered No to all four.
   - On a second run I answered Yes to all four. The next screen said "Your care team should hear from you today. Let's also get your blood pressure." and offered "See who to call first". Four classic warning signs together read as too relaxed with "today"; consider "Call your care team now. If you can, take a reading while you wait." for two or more Yes answers. This is a clinical rules question, flagged for the team, not a copy bug.
3. "Get ready for your reading": four numbered steps, then "This takes about 10 minutes in total: 2 readings, 5 minutes apart. If the baby needs you, that comes first. Each reading is saved, so you can leave and come back without starting over." then "I'm ready". (`SHOTS/f2-01-cuff-intro.jpg`)
   - "Rest quietly for 5 minutes first." and then a button "I'm ready" with no timer: she will tap straight through. Either offer "Start a 5-minute rest timer" or say "If you have just been sitting still, go ahead."
   - "If the baby needs you, that comes first." is the best sentence in the app. Keep.
4. "Blood pressure · reading 1 of 2 / First reading / Enter the numbers shown on your cuff." Fields "Top number (SYS)", "Bottom number (DIA)", "Pulse (optional)", each with large − and + and a big number. "Save reading" is obvious. I typed 164 and 108. (`SHOTS/f2-11-entry-filled.jpg`, seen)
   - The empty Pulse field shows a grey dash that looks like a minus sign between the − and + buttons. Use an empty field or the word "skip".
   - On a 390x844 phone the demo controls ("Demo: start over", "Demo: fill scripted reading") sit right under the disclaimer. Fine for a demo; they are dashed and labelled.
5. Result after reading 1, no 5-minute wait: "CONTACT CARE TEAM · NOW / Call your care team now / Your blood pressure reading is in a range that needs to be checked right away. / Most women who call are fine after being checked. Calling now is the safe step." Then "Call care team line", and side by side "No one picked up" and "Call 911". (`SHOTS/f2-21-after-save.jpg`, seen)
   - This is the right amount of alarm: one instruction, one reason, one sentence of reassurance. No "you have high blood pressure", no "preeclampsia".
   - Solid dark red, white serif headline: frightening but honest. I would not soften it.
   - "No one picked up" and "Call 911" are the same size side by side; a thumb aiming at one can hit the other. Put "Call 911" full width under "No one picked up", or the reverse.
   - "Call first. Add a reading after, if you can." then "Add your second reading". Good order. Keep.
6. "Add your second reading": "Second reading / Your first reading (164/108) is saved. Enter the numbers shown on your cuff." Typed 164/108 again, saved. Result repeats with "My blood pressure readings were 164/108 and 164/108." (B10 for the headline grammar.)
7. Tap "No one picked up": "Nobody answered: call 911 now. Tell them the same words." with "Call 911". Direct and correct for this level. Keep. (`SHOTS/f2-30-nobody.jpg`, text measured)
8. "Send this to someone" opens "Copy these words: I need to call my care team now. Please help me make the call. / Care team line: (555) 555-0100 / What to tell them: ... / If nobody answers, call 911." Useful. "Copy these words:" with no copy button visible in the text I captured: confirm there is a one-tap copy on a phone without a share sheet. (`SHOTS/f2-32-send.jpg`)

### S-03 (`/mother?patient=S-03` at "Shock index over 1: call now")
"EMERGENCY / Call 911 now / Heavy bleeding together with a fast heart rate needs emergency help right away." One huge "Call 911" button, then "Then call your care team. They have already been notified." Seen in `SHOTS/p-mother-S03-callnow.jpg`. Nothing to change; this screen is correct.

### Sentences that read as a diagnosis
None found in the mother's app. "You have ..." does not appear. The only "I have ..." is inside "What to tell them", listing the symptoms she herself reported. The clinician page says "Possible breast infection, same-day call recommended", which is hedged and is on the clinician side only.

---

## 3. The designer's seat: the 10 most valuable fixes

1. **Guided-demo strip on phone mother pages.** Current: rendered under the mother's full-screen layer, invisible and untappable. Proposed: strip above everything, anchored to bottom:0 on `/mother` at phone width, with matching bottom padding on the app. (B1)
2. **Acknowledged state copy and button on her phone.** Current: "They saw your check-in at 8:11 AM and are in touch with you. Follow the plan they gave you." with an outlined call button. Proposed: "A nurse saw your check-in at 8:11 AM. They will call you. Not heard in 30 minutes? Call the care team line." with the call button still filled. (B2)
3. **Desktop phone frame height at 1280x720.** Current: frame about 560 px tall inside a 565 px area, with the app's second row cut by the clock bar and the "Start" button hidden when the tour strip is up. Proposed: frame height = available height, scale 0.85 under 800 px tall, and a visible scroll hint (fade plus "scroll" chevron) at the bottom edge of the phone. (B5)
4. **Ward intro card on short screens.** Current: about 190 px of serif intro above the triage header at 1280x720, pushing every patient row below the fold. Proposed: under 800 px height, one line of text with the button on the right (about 64 px), or collapse after first visit. (B6)
5. **Fixed chrome budget on phone during the tour.** Current: strip (up to 297 px) + clock bar (64 px) + disclaimer (33 px). Proposed: during the tour hide the clock bar and disclaimer bar, clamp strip text to 3 lines, put the date in the strip's eyebrow. (B7)
6. **Patient header status line at 390.** Current: single no-wrap line, clipped at "1 min ag". Proposed: wrap to two lines: "Not yet acknowledged" in bold on line one, "call-now reached 1 min ago · first routed 7:50 AM" on line two. (B4)
7. **Tour controls as real touch targets.** Current: Back 59x35, Next 57x35, Exit 27x23 text link. Proposed: Back and Next 48 px tall, Next at least 96 px wide and on the right edge under the thumb, Exit as a 44 px icon button in the strip's top-right corner. (B9)
8. **"No one picked up" beside "Call 911".** Current: two equal 170 px buttons in one row on the call-now screen. Proposed: stack them full width, "No one picked up" first, "Call 911" second with the red outline, so neither is hit by accident.
9. **One 911 line, not two, after "No one picked up" on a same-day result.** Current: boxed "If you feel worse, call 911." above unboxed "If you feel much worse, or cannot reach them and it feels urgent, call 911." Proposed: hide the lower line while the box is showing; add a visible 15-minute countdown inside the box. (B8)
10. **Minimum type and tap sizes on the clinician phone layout.** Current: eyebrow labels 12.9 px, baseline ranges ("usually 67 to 71") 13.3 px, chips 35 px tall, chart axes 11 px on `/tonight`. Proposed: 14 px floor for baseline ranges and status words, 44 px chips below the desktop breakpoint, 12.5 px floor for axis labels with fewer ticks. (B9, B11)

Smaller items, if there is time: phone top nav shows "Mot" clipped (use a Menu button); the empty Pulse field's grey dash reads as a minus; "See the page they open" is a 25 px link with unclear wording; "Good morning" in the small hours.

---

## 4. Already good: do not change

- **The mother's home in a quiet state**: "All steady / Nothing needs your attention right now." with last night's sleep in plain words ("About 7 and a half hours of sleep in 4 stretches"). No numbers to worry over, no score. (`SHOTS/p-tour-3.jpg`, seen)
- **"This is a check, not an alarm." and "Nothing is sent until you finish."** on the check-in card.
- **One question per screen with full-width Yes / No** and "Why am I being asked this?" as an opt-in ("They are not a test, and there are no wrong answers.").
- **The optional thermometer step** with "No thermometer nearby? Skip this."
- **"If the baby needs you, that comes first. Each reading is saved, so you can leave and come back without starting over."**
- **Cuff entry**: "Top number (SYS)" / "Bottom number (DIA)" labels, huge numerals, − and + that start at a sensible value, pulse marked optional.
- **A severe first reading skips the wait** and goes straight to "Call your care team now", with "Call first. Add a reading after, if you can."
- **"Most women who call are fine after being checked. Calling now is the safe step."** Exactly the right reassurance at the right place.
- **"What to tell them"** as a ready-to-read script including her own numbers, and "Send this to someone" for a partner.
- **"Nobody answered: call 911 now. Tell them the same words."** on the call-now level.
- **The S-03 emergency screen**: one headline, one reason, one enormous "Call 911" button.
- **No diagnosis words on her side**, while the clinician sees the hedged "Possible breast infection" with "OUR RULE (NOT A PUBLISHED CRITERION)" labelled honestly.
- **"Not feeling right? Call your care team any time. You do not need to wait for this app."** on every home state.
- **Provenance tags**: the dashed "SIMULATED" and solid black "REAL BAND DATA" chips are instantly distinguishable and present on every row of the ward and every page header I saw.
- **"On a phone? Open the mother's app / This page is the clinician's desktop view."** at the top of the ward at 390.
- **The patient page at 1280x720** fits the whole clinical header (vignette, risk factors, medications, cuff) and the key-moment chips in one screen without clipping. (`SHOTS/d-patient-S02-severe.jpg`, seen)
- **`/tonight` at both sizes**: the four named nights ("The night after a few drinks", "A loose band") make the primary action obvious. (`SHOTS/d-tonight.jpg`, `SHOTS/p-tonight.jpg`, seen)
- **Phone and clinician stay in step**: her live answers and both cuff readings appeared on the clinician page immediately, with matching level and wording.
