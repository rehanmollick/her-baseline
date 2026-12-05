# Video narration

Timed to `qa/video/demo-latest.mp4` (about a minute and a half). The video has captions and no sound. Read these lines over it for a voiced version; each line fits the time until the next. To re-record: `npm run demo` in one terminal, `node web/scripts/demo-video.mjs` in another.

Opening card (0:00): "Many serious complications after birth begin at home, after discharge. The next routine visit can be weeks away. The band she already wears sees every night."

| Starts at | Caption (say this) |
|---|---|
| 0:04 | Her Baseline. The band alone can only ask her a question. Only her answers or a cuff reading reach a nurse. |
| 0:09 | A simulated mother, day 7. Heart rate and breathing moved together against her own baseline: a watch, for the clinician only. |
| 0:14 | Her phone at the same moment: exactly as calm as any other day. |
| 0:17 | A second night, and temperature joins. Now it asks her, one plain question per screen. |
| 0:22 | Her answers, not the signals, decide the routing: call your care team today. |
| 0:26 | One loop, three people, one clock: her phone, whoever is awake with her, and her nurse. |
| 0:29 | Someone she trusts makes the call. Her phone and her care team both see it. |
| 0:33 | The nurse acknowledges, and her phone changes. |
| 0:37 | Another simulated mother, day 5. Heart rate normal. The shape of her pulse has drifted from her own baseline for two nights. |
| 0:41 | So her phone asks for the real measurement: two cuff readings. |
| 0:47 | 164 over 108 is severe range. Unmistakable guidance for her. |
| 0:51 | The clinician sees the readings, the published criterion, and that her next routine visit was weeks away. |
| 0:55 | The nurse acknowledges. |
| 0:58 | And her phone changes: your care team is on this. |
| 1:03 | Real band data: our own wearer. Raw 50 Hz PPG from the Sensor Bio band, three wavelengths, with the beats our own pipeline found. |
| 1:08 | Three colours, three independent heart rates. They agree when the wrist is still, not when it moves. A rule we set afterwards, adding pulse size, names the one night our numbers were off. |
| 1:13 | One real night, replayed as it arrived: every burst of raw PPG checked by three wavelengths and by pulse size, our heart rate against Sensor Bio's. |
| 1:19 | Why her own baseline? On the same nights the awake heart rate and breathing limits stay silent for all four simulated mothers, and an oxygen limit would alarm 23 times on healthy volunteers. |
| 1:24 | Quiet by design. One signal moving alone never asks her anything. Move the threshold and the whole engine is re-scored on real nights. |

Result card: "Routed 10 to 16 days before her next routine visit. That is four simulated mothers. On 106 real nights from real bands, the phone asked 3 times."

Closing card: "Her Baseline. A postpartum monitor on the band she already wears. It flags and routes; it never diagnoses. Built on the Sensor Bio API and raw PPG."
