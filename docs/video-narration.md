# Video narration

Timed to `qa/video/demo-latest.mp4` (87 seconds). The video has captions and no sound. Read these lines over it if you want a voiced version; each line fits the time until the next one. Re-run `node web/scripts/demo-video.mjs` (with `npm run demo` running) to re-record.

| Starts at | On screen caption | Say |
|---|---|---|
| 0:04 | Her Baseline. A postpartum ward where every row is measured against that mother's own baseline. | Her Baseline. A postpartum ward where every row is measured against that mother's own baseline. |
| 0:08 | Real band data: our own wearer, the night after a few drinks. Heart rate up, HRV down: a mild watch, for the clinician only. | Real band data: our own wearer, the night after a few drinks. Heart rate up, HRV down: a mild watch, for the clinician only. |
| 0:13 | Raw 50 Hz PPG from the Sensor Bio band, three wavelengths, with the beats our own pipeline found. | Raw 50 Hz PPG from the Sensor Bio band, three wavelengths, with the beats our own pipeline found. |
| 0:18 | That night's average beat against the baseline beat: the pulse shape drifted. One night, one person. An anecdote, and the computation behind the next patient. | That night's average beat against the baseline beat: the pulse shape drifted. One night, one person. An anecdote, and the computation behind the next patient. |
| 0:24 | A simulated mother, day 5. Normal blood pressure all pregnancy, heart rate normal. Her pulse shape has drifted for two nights. | A simulated mother, day 5. Normal blood pressure all pregnancy, heart rate normal. Her pulse shape has drifted for two nights. |
| 0:29 | So her phone asks a few questions, then for the real measurement: two cuff readings. | So her phone asks a few questions, then for the real measurement: two cuff readings. |
| 0:36 | 164 over 108 is severe range. Unmistakable guidance for her. | 164 over 108 is severe range. Unmistakable guidance for her. |
| 0:40 | The clinician sees the readings, the published criterion, and that her next routine visit was weeks away. | The clinician sees the readings, the published criterion, and that her next routine visit was weeks away. |
| 0:45 | The nurse acknowledges. | The nurse acknowledges. |
| 0:46 | And her phone changes: your care team is on this. | And her phone changes: your care team is on this. |
| 0:50 | Another simulated mother. One rough night is a watch for the clinician. Her phone stays exactly as calm as any other day. | Another simulated mother. One rough night is a watch for the clinician. Her phone stays exactly as calm as any other day. |
| 0:55 | A second night, and temperature joins. Now it asks her, one plain question per screen. | A second night, and temperature joins. Now it asks her, one plain question per screen. |
| 1:00 | Her answers, not the signals, decide the routing: call your care team today. | Her answers, not the signals, decide the routing: call your care team today. |
| 1:04 | Every signal against her own usual range. The infection shape comes from 288 real sepsis patients: heart rate first, temperature last. | Every signal against her own usual range. The infection shape comes from 288 real sepsis patients: heart rate first, temperature last. |
| 1:09 | Quiet by design. One signal moving alone never asks her anything. Every ignored real night is listed. | Quiet by design. One signal moving alone never asks her anything. Every ignored real night is listed. |
| 1:14 | Move the threshold and the whole engine is re-scored on the real nights. | Move the threshold and the whole engine is re-scored on the real nights. |
| 1:18 | Built on the Sensor Bio REST API and raw PPG, and checked against Sensor Bio's own numbers. | Built on the Sensor Bio REST API and raw PPG, and checked against Sensor Bio's own numbers. |

Opening card (0:00 to 0:04): "Many serious complications after birth begin at home, after discharge. The next routine visit can be weeks away. The band she already wears sees every night."

Closing card: "Her Baseline. It flags and routes. It never diagnoses. Built on the Sensor Bio band."
