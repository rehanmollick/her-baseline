# Demo path: about 2 minutes 20 seconds

Everything happens on one screen: `/presenter`, the split view. The simulator controls run across the top, her phone is on the left and the care console on the right.

Site: https://her-baseline.onrender.com. Locally, run `npm run demo` (a production build on http://localhost:3000, no dev badge).

`node web/scripts/demo-check.mjs` runs this exact path and screenshots every beat. Set `BASE_URL` to check the deployed site.

## Before you start (not timed)

1. **Wake the server.** Open the site about two minutes ahead. The free host sleeps when idle, and the first load can take 30 to 60 s.
2. Go to `/care/signin` and choose **Jordan Lee**, then open `/presenter`.
3. Click **Reset demo** (top right) and wait for the busy note to clear. Everyone is back at the start: Priya and Maya on their baseline, and the real bands at their true current state. The care line and phone push subscriptions are kept.
4. Check the screen:
   - The phone shows **Priya**, reading **On your baseline**, with the calm picture of her week.
   - The console's tier tiles read **0 Call now** and **5 Watch**: R-17 and R-19, plus three real bands with no night in over a day. The rest are **On her baseline**.

## a) Priya, mastitis: the lead (about 75 s)

| Click | What the audience sees |
|---|---|
| Priya's row: **+1 night** | **Night 1.** Nothing changes, anywhere. Her phone stays calm. |
| Priya's row: leave **mastitis** selected, click **Inject**, then **+1 night** | **Night 2.** Priya appears on the worklist as **Watch**: *Breathing and heart rate off her usual*. Her phone stays silent: one night is for her nurse only. |
| Console: click **Priya's row** | Her chart opens on **What the band saw**: a sage night inside her usual, then an amber night with *Breathing and heart rate both above her usual*. The moved tiles light up in turn. |
| Priya's row: **+1 night** | **Night 3.** It holds. A third card turns amber: *Heart rate, temperature and breathing all above her usual and HRV below*, with a *check-in sent* label. Her phone shows one card: **Quick check-in**. |
| Phone: tap **Quick check-in**, then **Start** | One question per screen. Answer **Yes** to *Is one breast painful, or more tender than usual?* and **No** to the rest. Tap **No thermometer**. |
| Phone | **Call your care team today**, with the words to say. Her answers confirm what the band already saw. |
| Console | Her chart header turns red, **Call now**, with *call today* beneath it. The flag shows her answers and the rule. |
| Console: **Acknowledge**. Phone: **Back** | Her phone: **Care team on it**, and *Your care team has seen this. They will call you.* |

## b) Maya, preeclampsia: shorter (about 40 s)

| Click | What the audience sees |
|---|---|
| Phone toggle: **Maya**. Maya's row: **Inject** (preeclampsia), then **+1 night** three times | Night 2 puts her on the worklist as **Watch**. Night 3 sends a **Blood pressure check** to her phone. |
| Console: **Worklist**, then **Maya's row** | **What the band saw**: *HRV below her usual and her pulse shape changed*. The flag's Why shows the pulse-shape drift, scored from her own earlier nights. |
| Phone: **Blood pressure check**, **Start**, **No** to each question, **I've rested**, type **165** and **110**, **Save reading** | **Call your care team now**. The console goes red, **Call now**: *Cuff 165/110*. |

Maya is simulated, so her pulse shape is a simulated drift score. The real heartbeat-shape comparison from raw PPG is R-01's, in part c.

## c) The real bands (about 25 s)

| Click | What the audience sees |
|---|---|
| Console: **Patients**, then **R-34** | A healthy real band. **On her baseline**, and all three nights in **What the band saw** are sage. |
| Phone toggle: **R-01**, then **Trends** | *Your baseline, learned from your own nights*: a green band for each signal, her nights as dots, and one status line each. |
| Console: **Patients**, **R-01**, **Signal** | Raw light in three wavelengths at 50 Hz, her average heartbeat shape against her usual, and our heart rate against Sensor Bio's. |

## After

Click **Reset demo** before the next run.

## If something goes wrong

- **No push:** the phone in the split view is the real app. The check-in card is on Today either way.
- **"+1 night" says "caught up to last night":** you clicked more than four times since the last reset. Click **Reset demo**.
- **Slow first click:** the server was asleep. Wait; nothing is lost.
- **Calling from an outcome screen** dials the demo care line, (512) 555-0142, a reserved fictional number. Tap **Back** instead.
