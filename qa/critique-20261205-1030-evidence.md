# Evidence audit, 2026-12-05 10:30

Seat: Sensor Bio signal-processing engineer who also reviews validation studies. Everything below was recomputed with the project interpreter from `web/public/artifacts/patients/*.json`, `clinical_rules.json`, `engine_stats.json`, `wavelength_agreement.json` and `index.json`, then compared with the rendered pages (Playwright, 1440x900) and the docs. Nothing in the project was changed.

Short version: every number printed on the pages matches the artifacts. The problems are in what is counted, not in the arithmetic. Three matter: (a) the fixed-limits panel leaves the oxygen limit out of the simulated half, where it would have fired on Patient S-04 before Her Baseline did; (b) "106 nights with a formed baseline" includes 42 nights scored in hindsight; (c) "23 alarms against 3" hides the 24 watches the clinician also sees.

## 1. "The same nights under fixed alarm limits" (/quiet)

### Recomputed numbers

Limits read from `clinical_rules.json` > `maternal_early_warning`: heart rate over 120, breathing over 30, oxygen under 95.

Simulated patients (scored nights = timeline nights whose grade is not "unscored"):

| Patient | Scored nights | Highest sleeping HR | Highest sleeping breathing | All-day peak HR (trace) | All-day peak breathing | HR or breathing limit crossed | First watch | First check-in | Page |
|---|---|---|---|---|---|---|---|---|---|
| S-01 | 22 of 27 | 77.5 | 17.94 | 102.6 | 20.8 | no | Nov 29 (night) | Nov 30 (night) | matches |
| S-02 | 22 of 27 | 72.7 | 16.87 | 99.8 | 19.6 | no | Nov 30 (night) | Dec 1 (night) | matches |
| S-03 | 21 of 27 | 77.2 | 16.43 | 118.0 | 20.4 | no | Dec 1 (daytime) | Dec 1 (daytime) | matches |
| S-04 | 22 of 27 | 75.9 | 18.55 | 101.7 | 21.0 | no | Nov 26 (night) | Nov 28 (night) | matches |

Real bands: 106 scored nights on 8 bands; 0 nights over the heart rate or breathing limit; 23 nights under 95% oxygen; 3 nights at level 2 or more. Page shows 0 of 106, 23 and 3. All match.

**No printed number differs from the page.**

### What the page does not count (found while recomputing)

1. **The oxygen limit fires on Patient S-04, and fires first.** The panel's opening sentence names three limits (heart rate, breathing, oxygen under 95%). The simulated table tests only two (`ThresholdComparison.tsx` line 75 checks `hr` and `resp`, not `spo2`). Applying the third the same way the right-hand half applies it to the real bands: S-04 has 5 scored nights under 95% (Nov 25 94.7, Nov 28 94.8, Nov 29 94.4, Dec 1 94.8, Dec 3 94.1). The first, Nov 25, is one day before Her Baseline's first watch (Nov 26) and three days before it asked her (Nov 28). So for one of four simulated mothers the "never fired" cell is wrong under the panel's own stated limits, and the fixed limit was earlier. S-01, S-02 and S-03 have no night under 95% (lowest 95.4, 95.1, 96.3). The oxygen limit is used where it makes fixed limits look noisy and dropped where it makes them look useful. That is the one piece of cherry-picking in the panel.
2. **"23 alarms against 3" compares a clinician-side count with a patient-side count.** Her Baseline also raised 24 watches on those 106 nights, all visible to the clinician. Clinician-facing flags: fixed oxygen limit 23 nights, Her Baseline 27 nights (24 + 3). The honest contrast is "who gets disturbed" (her phone: 3), not "how loud".
3. **Overlap is not shown.** Of the 23 low-oxygen nights, 15 were quiet for the engine, 6 were watches, 2 were check-ins. Two of Her Baseline's 3 check-in nights were also under the oxygen limit.
4. **The 23 are concentrated.** R-01 10, R-17 7, R-05 3, R-19 2, R-07 1; three bands have none. "Repeated alarms" is true of two people.
5. **The low limit is left out.** The same criteria include heart rate under 50. 26 real nights have a sleeping heart rate under 50 (R-01 12, R-05 13, R-19 1). Leaving it out is defensible (the rules file says it is not for sleepers) but it shows the comparison is selective in both directions.
6. **Daytime is checked for the simulated mothers only.** The real bands' daytime trace is not held against the limits.

### Framing

- **Awake limits on sleeping data.** Not a fair comparator by itself: nobody deploys the Maternal Early Warning Criteria on sleeping averages, so "never fired asleep" is a strawman. The page does say "published awake limits ... applied to the sleeping signals" and adds the all-day peak, which is the fair part and should lead. The real-band note ends "The limits were written for awake readings, which is part of the point", which turns the weakness into the argument. Plain enough for a reader who reads the small print; not for one who reads the three big numbers.
- **"Never fired" on simulated patients.** Honest only with the sentence that follows it ("The sizes of the simulated changes are our own parameters, so this shows the mechanism, not a detection rate"). S-03 is the sharp case: the bleeding effect is +30 bpm by the team's choice, the trace is 15-minute averages, and the peak lands at 118.0 against a limit of 120. A slightly larger parameter, or a one-minute trace, and the fixed limit fires. The page admits "within 2 bpm"; it should also say the trace is 15-minute averages. At step 7 of the guided demo that caveat sentence is cut off by the tour bar (screenshot /private/tmp/claude-501/s/911288039737/scratchpad/c9/out/tour7a.png).
- **The engine has fixed limits too.** /how-it-works and /limitations say a sleeping heart rate of 110 or breathing of 26 sends a check-in whatever her baseline. The panel reads as "baselines, not limits"; the product is "baselines plus limits".
- **Blood pressure limits** are part of the same criteria and are absent. S-02's 164/108 crosses them, but only because the engine asked for a cuff. Worth one clause: it is the strongest honest version of the argument.

**One sentence to add** (under the simulated table): "On oxygen, the fixed limit does fire for Patient S-04: 5 of her scored nights are under 95%, the first on Nov 25, a day before our first watch; that drop is also our own parameter."

**One sentence to remove or reword**: the tile label "nights Her Baseline asked a question, and nobody was alarmed" should become "nights Her Baseline asked her a question (the clinician also saw 24 watches)".

### Same claim elsewhere

| Where | Words | Stronger than the page? |
|---|---|---|
| `docs/video-narration.md` line 26 (caption 1:19) | "On the same nights, standard alarm limits stay silent for all four mothers, and an oxygen limit would alarm 23 times on healthy volunteers." | Yes, the strongest. "Standard alarm limits" with no restriction to heart rate and breathing is false for S-04 on oxygen. No "awake limits on sleeping data", no "our own parameters", no "wrist estimate". |
| Guided demo step 7 caption (`web/components/ui/GuidedTour.tsx` line 136) | "A fixed oxygen limit would have alarmed on 23 of 106 real nights; her own baseline asked 3 times. The standard heart rate and breathing limits never fire on our four simulated mothers." | Yes. Drops "awake", "band's estimate", "healthy volunteers" and the mechanism caveat; the caveat on the page is hidden behind the tour bar. |
| `docs/devpost.md` line 46 | "The published awake alarm limits (heart rate over 120, breathing over 30) never fire on any of the four simulated mothers, whose changes are large for them and small for a population. A fixed oxygen limit on the band's estimate would have alarmed on 23 of 106 real nights; Her Baseline asked a question on 3." | Yes, by omission: no statement that the change sizes are the team's parameters, no healthy volunteers, no watches. |
| `docs/pitch.md` line 81 | "...Her own baseline catches the change and asks her 3 times instead. The simulated change sizes are ours, so that half shows the mechanism, not a detection rate." | Mostly matches and keeps the caveat. One sentence is wrong: "catches the change and asks her 3 times" joins the simulated half (a change) to the real half (3 asks on healthy volunteers with no known change). |

## 2. Three other headline claims

| Claim | Recomputed | Verdict |
|---|---|---|
| "381 of 440 still bursts agree, 3 of 59 moving" (/sensor-bio; `docs/pitch.md` lines 12 and 72; `docs/devpost.md` line 41; `README.md` line 44) | Summary block and the sum of the 11 per-night rows both give 381 of 440 (86.6%, shown as 87%) and 3 of 59 (5.1%). Per-night still agreement 31 to 40; Dec 1 is 32; Nov 26 is 33 (tour step 10 says 33 of 40). One untrusted night, Dec 1. | Matches everywhere. |
| "106 real nights, 3 check-ins, 24 watches" (/quiet, /limitations, `docs/pitch.md` lines 17 and 39) | `engine_stats.json`: 106, 3, 24, quiet 56, single-signal 22, held back 1. Patient files: 106 nights, level 2 on 3, level 1 on 24, 5 stepped down (4 strong to mild, 1 mild to single). 56 + 22 + 1 + 24 + 3 = 106. | Numbers match. The home ward's end-of-clock banner (`web/components/clinician/Ward.tsx` line 209) does not carry this figure; it says "Four simulated mothers were routed on their own answers and are in care; nobody is waiting", which is true. |
| Same claim, the qualifier | /quiet prints "of 106 nights with a formed baseline". In the patient files 42 of the 106 real nights have `baseline_mode: "loo"` (leave-one-out, uses later nights) and 64 are causal. The 42 hindsight nights produced 41 quiet and 1 watch; all 3 check-ins and 23 of 24 watches are on the 64 causal nights. | **Mismatch in wording.** What a live system could have scored: 3 check-ins in 64 nights (4.7%, not 2.8%) and 23 watches in 64 (36%, not 22.6%). /limitations discloses the leave-one-out scoring but in the bullet above it says "Before that the engine says the baseline is still forming and does not score", which contradicts it. The Poisson "per 100 people" panel on /quiet inherits the 106 denominator. |
| "Routed 10 to 16 days before her next routine visit" (/how-it-works; tour step 12; `docs/video-narration.md` line 29) | From `index.json` `ward_gaps`, (next contact minus routed) in days: S-01 13.04, S-02 16.05, S-03 9.82, S-04 14.99. | Stored values 13.0, 16.0, 9.8, 15.0 are right. The low end is 9.8, shown as "10 days" on /how-it-works and as "10 to 16". Rounding up the favourable end is small but avoidable: "about 10 to 16". |

Also checked on /sensor-bio: endpoint calls sum to 11,356 (matches); mean difference +1.21 bpm and 0.97 without Dec 1 (matches the table); heart rate Spearman 0.86 (matches); R against oxygen from the printed table gives -0.70 against the artifact's 0.72 (table rounding; sign is described in words, fine).

## 3. /sensor-bio, /model-card, /limitations, /tonight as an engineer

These four pages are unusually candid. The items below are what is left.

**/sensor-bio**
- Overclaim: eyebrow "Only possible with multi-wavelength raw PPG" and heading "Three wavelengths, one trust rule". By the page's own table, wavelength agreement flags no night (Dec 1 has 32 of 40, inside the 31 to 40 range). Dec 1 is named by infrared pulse size alone, a single-wavelength quantity, and still against moving is decided by the accelerometer. The three-wavelength check has not yet changed any decision. The page nearly says this ("Agreement alone flags no night") but the heading says the opposite.
- Fitted after the fact: the 40% floor and 50% night share. Disclosed well ("Both cuts were set after seeing these 11 nights ... It has not predicted a bad night yet"). No change needed on the page; the tour step 11 caption keeps "a rule we set afterwards". Good.
- Inconsistent figures for the same night between two tables on one page: trust table "Dec 1 ... 49.9 / 50.8 / 47.6" against validation table "Dec 1 ... 51.2 ... +3.6"; Nov 24 pulse size 0.74% against 0.59%; median pulse 0.542% against "a median of 0.53%". The cause (40 bursts against 30, different quality step) is one clause in a footnote of the first table. The headline "+3.6 bpm" is +2.3 on the other burst set. Say which set each table uses in its header.
- Missing caveat: both rank correlations (0.86, 0.72) include Dec 1, the night the same page declares untrusted. Without it the R against oxygen figure is 0.68 from the printed values. State n and that the untrusted night is in.
- "0.72 rank agreement, lower R with higher Sensor Bio SpO2": a sign-flipped Spearman under a new name. Print "Spearman -0.72 (lower R, higher oxygen)".
- Scatter chart: axes and units present. No fault.

**/model-card**
- No overclaim found. AUC 0.70 equal to demographics alone, 11 of 11 abstentions, hindsight against prospective drift, "one positive night is also what chance alone could give": this is how a model card should read.
- Missing caveat: sensitivity and specificity are given to two decimals with no interval; with 54 positives the 0.65 sensitivity is roughly plus or minus 0.13.
- Chart: the drift chart's vertical axis shows -3, 0, +3 with the "positive at +2.0" line but no axis title or unit in the extracted text; label it "drift (in spreads of her own nights)". Checked from page text, not pixel by pixel.
- The simulated hypertensive patient's drift (+3.6 at full severity) is the team's parameter for an effect the card says is unproven. The card says simulated drift is labeled; add that its size was chosen, not measured.

**/limitations**
- Contradiction: "A baseline needs at least five nights. Before that the engine says the baseline is still forming and does not score." Five bullets later: "the first nights of each real band are scored against a leave-one-out baseline that includes later nights". The first sentence is true for simulated patients only.
- Missing: the 42 of 106 figure, and its effect on the quoted 2.8% and 22.6%.
- Missing: any limitation for the fixed-limits panel (oxygen on S-04; watches not counted).
- "The multi-signal thresholds were tuned on one wearer's known rough nights" is disclosed here, but see /tonight.

**/tonight**
- Result fitted after the fact shown as a verdict: the featured nights ("The night after a few drinks: Mild watch", "After a hard day: Clear flag") are on the wearer whose known rough nights the thresholds were tuned on (per /limitations). The page says "the verdict the engine reached in the morning". If these are the tuning nights, say so on the card: "thresholds were tuned on this wearer, so this is a replay, not a test".
- Missing caveat: for "Other nights" Nov 21 to Nov 25 the verdict comes from the leave-one-out baseline, so it is not what the engine would have "reached in the morning".
- Charts: heart rate axis has bpm, pulse size axis says "% of raw counts, log scale". No fault. "Nothing on this page is simulated" is accurate.

**/how-it-works** (read for claim 2)
- Overclaim in the lead: "puts her in front of her care team before she feels sick enough to call". That is an outcome claim; the panel below correctly says "compares schedules; it claims no outcome". Use "earlier than her next scheduled visit, in simulation".

## 4. Guided demo, 12 steps, 1440x900, primary button on each step

Ran once from the home page. All 12 steps reached, every "Play" action completed (10.8 s, 2.7 s, 2.7 s, 6.8 s, 11.9 s, 2.7 s, 5.3 s), no console or page errors. Screenshots in /private/tmp/claude-501/s/911288039737/scratchpad/c9/out/ (tour1a.png to tour12a.png).

| Step | Screen | Finding |
|---|---|---|
| 2 | /together S-01, Nov 29 7:31 AM | Caption: "Heart rate and breathing moved together against her own usual range." The screen shows only "Level 1: Watch. Watching quietly; she is not alerted." No signal is visible, so the caption's evidence is not on screen. |
| 4 | /patient/S-01 | Caption ends "She is first on the ward". The ward is not on this screen. Minor. |
| 7 | /quiet | Caption stronger than the page (section 1). The table's caveat line ("...our own parameters, so this shows the mechanism, not a detection rate") is clipped behind the tour bar; the reader sees "never fired" four times and no caveat. |
| 9 | /patient/S-02 | After Acknowledge: "Her phone changes, and the ward row drops to in care." Neither the phone nor the ward is on this screen. Minor. |
| 10 | /patient/R-01, Nov 26 | "33 of 40 bursts that night" matches the artifact. Caption text does not change after "Toggle green off and on" (other steps confirm what happened). |
| 12 | / at Dec 1 8:11 AM | Caption: "In simulation, routed 10 to 16 days before the next routine visit". On this screen three mothers are routed (13, 16 and 15 days) and Patient S-03, the source of the "10" (9.8), is shown as "Quiet, within her usual range" and has not been routed yet. The caption then says S-03 is "not shown in this tour". The range on screen is 13 to 16. Also, that note is prefixed "Try it:", which is the wrong label for a note. |
| End | after Done | About 1.5 s after pressing Done on step 12 the DOM held two `main` elements (the /sensor-bio page and the ward). Not confirmed visible; worth a look for screen readers and for any `main` selector in tests. |

Nothing was broken. Clock, statuses and routing all behaved as captioned.

## 5. Score

| Rubric line | Score | Reasoning |
|---|---|---|
| Creativity (35) | 29 | Personal baseline to check-in to hand-off to acknowledgement on one clock is a real product idea, and using three wavelengths as a signal-trust check is the kind of thing we hoped someone would try. |
| SDK and biometric data use (25) | 21 | Seven endpoints, 47 bands, raw 50 Hz three-wavelength PPG through their own beat pipeline and checked against our numbers; but every raw-signal result is one wearer and 11 nights, and the multi-wavelength check has not yet changed a decision. |
| Working demo (20) | 18 | Twelve steps ran clean with no errors and every action landed; the simulated half carries the story and two captions do not match their screens. |
| Polish (20) | 17 | Labels, units and caveats are better than most clinical posters; lost points for the asymmetric fixed-limits panel, the hidden caveat at step 7 and two tables that disagree on one page. |
| **Total** | **85 / 100** | |

**To add 2 points to "SDK and biometric data use" I would need to see** one raw-signal result that is prospective and not on the team wearer: for example the trust rule, frozen as it is now, run on raw PPG from a second band (ideally a different skin tone or wrist size) and shown to name or not name a night without retuning; or a real night where three-wavelength agreement, not pulse size, is what changed the engine's output. Either one turns "we processed the raw signal" into "the raw signal did work the API numbers could not".

## Fix list

1. **`web/components/pages/ThresholdComparison.tsx`, simulated table.** Now: all four rows "never fired", testing heart rate and breathing only. Should: test oxygen under 95% too, or state the exclusion. With it, S-04 reads "oxygen limit fired Nov 25 (5 nights)", a day before the first watch. Add the sentence from section 1.
2. **`docs/video-narration.md` line 26.** Now: "standard alarm limits stay silent for all four mothers". Should: "the awake heart rate and breathing limits stay silent for our four simulated mothers, whose change sizes we chose".
3. **/quiet headline and `Quiet.tsx`.** Now: "of 106 nights with a formed baseline". Should: "106 nights; 42 early nights are scored in hindsight against later nights. On the 64 nights a live system could score: 3 check-ins (4.7%), 23 watches (36%)."
4. **`ThresholdComparison.tsx`, third tile.** Now: "nights Her Baseline asked a question, and nobody was alarmed". Should: "nights Her Baseline asked her a question; the clinician also saw 24 watches".
5. **`web/components/ui/GuidedTour.tsx` line 136 (step 7 caption).** Now: no caveat, and the page's caveat is hidden by the tour bar. Should: add "awake limits, on a wrist estimate, healthy volunteers; simulated sizes are ours", and scroll so the caveat line is visible.
6. **`GuidedTour.tsx` line 203 (step 12), `docs/video-narration.md` line 29, /how-it-works S-03 row.** Now: "10 to 16 days" while S-03 (9.8 days) is still Quiet on screen. Should: "13 to 16 days for the three you see; about 10 for the bleeding patient later that day", and "9.8" or "about 10".
7. **/limitations, "The engine".** Now: "Before that the engine says the baseline is still forming and does not score." Should: "For simulated patients... For the real bands the first nights are scored in hindsight (42 of 106)."
8. **`docs/pitch.md` line 81 and `docs/devpost.md` line 46.** Now: "Her own baseline catches the change and asks her 3 times instead"; devpost has no parameter caveat. Should: separate the halves ("on the real nights it asked 3 times; on the simulated ones it asked before the fixed limits moved") and add "the simulated sizes are ours" to devpost.
9. **/sensor-bio heading and tables.** Now: "Only possible with multi-wavelength raw PPG"; Dec 1 is 49.9 / 50.8 in one table and 51.2 in the other. Should: "Agreement tells us about motion; pulse size, one wavelength, is what names the bad night", and a header on each table naming its burst set.
10. **/tonight featured nights and /how-it-works lead.** Now: "the verdict the engine reached in the morning"; "before she feels sick enough to call". Should: note that thresholds were tuned on this wearer and that Nov 21 to 25 are hindsight verdicts; replace the lead with "earlier than her next scheduled visit, in simulation".
