# Demo path: 90 seconds

Three screens:
- **Laptop tab 1:** `/presenter`, the simulator.
- **Laptop tab 2:** `/care`, the console.
- **Phone:** `/app`, signed in as Maya.

Site: https://her-baseline.onrender.com (or `npm run dev` and http://localhost:3000).

## Before you start (not timed)

1. **Wake the server.** Open the site about two minutes ahead: the free host sleeps when idle, and the first load can take 30 to 60 s.
2. **Laptop, tab 2.** Go to `/care/signin` and choose **Jordan Lee**.
3. **Laptop, tab 1.** Open `/presenter` (signed in as Jordan, from the previous step) and click **Reset demo** (top right). Wait until the busy note clears.
   - The reset puts both simulated mothers on their baseline.
   - It rebuilds the real bands from their stored nights, at their true current state.
   - The care line and phone push subscriptions are kept.
4. **Phone.** Go to `/app/signin` and tap **Maya**.
   - She should read **On your baseline**.
   - For push, Add to Home Screen, open it from there, and turn on Settings → Notifications. Without push, the check-in still shows on Today.
5. **Laptop, tab 2.** Check the worklist:
   - two watches (R-17, R-19);
   - no yellow "can't reach the clinic" banner. If the banner shows, go to **System**, enter `(512) 555-0142` as the care line, and save.

## The 90 seconds

| Time | Where | Click | What the audience sees |
|---|---|---|---|
| 0:00 | Phone | Nothing | Maya, **On your baseline**. |
| 0:05 | Presenter | Maya's row: leave **preeclampsia** selected, click **Inject**, then **+1 night** | Night 1. Nothing changes anywhere. |
| 0:12 | Presenter, then console | **+1 night** on Maya's row | Night 2. Maya appears on the worklist as a **Watch**: *Pulse shape drifted last night*. Her phone is unchanged; watches are for clinicians only. |
| 0:22 | Presenter | **+1 night** on Maya's row | Night 3. The change holds, so a check-in is sent. Her phone gets the push, or Today shows **Blood pressure check**. |
| 0:28 | Phone | Tap the push, or tap the **Blood pressure check** card | **Let's check your blood pressure**, with *Why your band asked: the shape of your pulse changed on 2 nights.* |
| 0:33 | Phone | **Start**. **Yes** to "a headache that will not go away", **No** to the rest | One question per screen. |
| 0:45 | Phone | **Sit and rest**: tap **I've rested** | The 5-minute rest timer (skipped for the demo). |
| 0:48 | Phone | Type **165**, then **110**. Tap **Save reading** | **Call your care team now**, with her chips (Headache, 165/110) and the words to say. |
| 0:58 | Console | Worklist | Maya is at the top in red: **Call now**, *Cuff 165/110, headache*. |
| 1:03 | Console | Open Maya's row and click **Acknowledge** (or press `a` on the worklist row) | The flag shows her answers and the reading, and **Why** shows the rule. |
| 1:12 | Phone | Today | **Your care team has seen this. They will call you.** |
| 1:18 | Console | **Patients** → **R-01** → **Signal** | The real wearer: raw beats in three wavelengths, the average beat against her usual, our heart rate against Sensor Bio's. |
| 1:30 | | Stop | |

## After

Click **Reset demo** on `/presenter` before the next run.

## If something goes wrong

- **No push:** open `/app` on the phone. The check-in card is on Today either way.
- **"+1 night" says "caught up to last night":** you clicked more than four times since the last reset. Click **Reset demo**.
- **Slow first click:** the server was asleep. Wait for it; nothing is lost.
- **Calling from the outcome screen** dials the demo care line, (512) 555-0142, a reserved fictional number. Tap **Back** instead.
