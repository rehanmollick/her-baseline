# Pitch: Her Baseline (3 minutes)

The live walkthrough follows `docs/demo-path.md`. Click **Reset demo** on `/presenter` before you start. About 360 spoken words, which leaves time for the clicks.

## Script

| Time | On screen | Say |
|---|---|---|
| 0:00–0:20 **Hook** | Her app's sign-in on the phone | "Most serious postpartum complications start at home, days after discharge: infection, high blood pressure, bleeding, heart failure. The person who has to notice is exhausted, up every two hours, and has been told feeling awful is normal. Her band sees her heart, breathing and temperature every night. Nobody compares tonight with her own last two weeks." |
| 0:20–0:45 **Product** | Phone: Maya's Today ("On your baseline"). Laptop: the worklist | "Her Baseline does. It learns her normal from her Sensor Bio band. She gets a calm app that asks her the right questions when her own normal changes. Her care team gets a worklist, most urgent first, with the reason in plain words." |
| 0:45–2:00 **Live walkthrough** | `/presenter`: Maya → preeclampsia → Inject, then +1 night three times. Phone: answer the check-in. Laptop: acknowledge | "Maya is four days after a C-section. I'll give her preeclampsia and play the nights forward. Night one, nothing. Night two, her pulse shape drifts: her nurse sees a watch, and Maya sees nothing, because one night isn't worth scaring a new mother. Night three, it holds, so her phone asks. She has a headache that won't go away. She sits and rests, then takes her cuff: 165 over 110. The app tells her to call now and gives her the exact words. On the worklist she jumps to the top in red, with her answers and her reading. The nurse acknowledges, and Maya's phone says her team has seen it and will call." |
| 2:00–2:30 **Real-data proof** | Laptop: R-01's chart, Signal tab, then Timeline → Nov 28 → Why | "That was simulated. This isn't. R-01 is a teammate who wore the band. These are her raw beats from Sensor Bio's export: green, red and infrared light at 50 hertz, 26,582 clean beats kept. The three wavelengths agree within 2 bpm on 87% of still bursts, and our heart rate is within a median 0.76 bpm of Sensor Bio's. Her night of November 28, after a long drive and a hard workout, is a clear multi-signal flag, and Why shows the arithmetic." |
| 2:30–2:50 **Limits** | Stay on Why | "What it isn't: it is not validated on postpartum patients, and the band has no blood pressure sensor, so a pulse-shape change only ever asks for a cuff. It flags and routes. It never diagnoses." |
| 2:50–3:00 **Close** | Back to the worklist | "Her own baseline, a question at the right time, and a care team that sees it first. Built on Sensor Bio's API and raw signal." |

## Appendix slides

### 1. "There's no blood pressure sensor."
- The band can't measure blood pressure. The cuff does, and the rules use ACOG's thresholds: 140/90, and 160/110 as severe.
- What the band adds is timing. Her pulse shape, from raw PPG and scored against her own earlier nights, decides when to ask for a cuff reading.
- The pulse-shape model is modest: its cross-validated AUC is about 0.70. So it is a trigger, never a measurement.

**Say:** "The band tells her when to take her cuff, and the cuff tells us the number."

### 2. "The patients are simulated."
- The four mothers are simulated and labeled SIM everywhere. The change sizes are ours.
- The infection's time course is the average pre-onset trajectory of 288 sepsis patients (PhysioNet 2019).
- We also injected an infection onto eight volunteers' real nights. The engine reached a check-in by night 3 in 24 of 24 runs at full size, 14 of 24 at half size, and 0 of 24 with nothing injected.

**Say:** "The simulation shows the logic. The real bands show the noise it has to survive."

### 3. "Won't it cry wolf?"
- On 112 real nights from healthy volunteers, our first threshold put 31 nights at Watch or above. At 1.25σ it's 15, with our three ground-truth nights unchanged. Two of eight bands are flagged.
- Neither flag is subtle: heart rate and breathing are both more than 2σ above her usual.
- One night is a watch only her care team sees. She is asked only when a change holds or a hard limit is crossed.

**Say:** "Every alert costs a new mother sleep, so the default is quiet."

### 4. "Where does her baseline come from?"
- It's her own last 14 nights (median and spread), from 5 nights on. Flagged nights are kept out, so an illness can't drag the baseline along with it.
- Pulse-shape drift uses earlier nights only. A test proves no later night can change it.
- In this demo, each real band's first nights (40 of 112) are scored against the nights around them, because a live system would have nothing yet. All 15 watches fall on the 72 nights scored the live way.

**Say:** "Ideally the band goes on in the third trimester, so her baseline exists before the baby does."

### 5. "Are you diagnosing?"
- No. It flags and routes.
- The band's signals alone never tell her to call. Her answers and her cuff readings, run through published warning signs (ACOG, AWHONN POST-BIRTH, Maternal Early Warning Criteria), decide that.
- Every flag carries its reason in real units, for example "sleeping heart rate 78, usually 66 to 68", so a clinician can disagree.

**Say:** "It decides when to ask, never what she has."

### 6. "Consent and privacy?"
- She controls check-ins and sharing her mood. Turn check-ins off and the band never asks her; her team is told instead.
- Band data is pseudonymized on arrival. The Sensor Bio key never leaves the server.
- Her app shows only what is hers: no watches and no clinician notes. Sessions are signed cookies, and every route checks the role.

**Say:** "Consent is enforced where the data flows, not only stored in a settings table."

### 7. "Why not Whoop or Oura?"
- A consumer score talks to the wearer. This loop needs her care team: a worklist, check-ins, clinical rules and escalation.
- We needed an organization API across many bands and raw three-wavelength PPG for pulse shape and a quality gate. Sensor Bio gave us both.
- The engine is device-agnostic at the ingest boundary. Any band that reports nightly heart rate, HRV and breathing could feed it.

**Say:** "The hard part isn't the sensor. It's who sees the change and what happens next."
