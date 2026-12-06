# API

All endpoints are JSON. Her app and the care console use signed session cookies (one per role:
`hb_mother`, `hb_clinician`). Our own services (Sensor Bio sync, simulator) use the ingest token.

## Ingest (services)

| Method | Path | Auth | Body | Does |
|---|---|---|---|---|
| POST | `/api/ingest` | `Authorization: Bearer $HB_INGEST_TOKEN` | `{ patient, source: "sensorbio" \| "simulator" \| "seed", nights: [...], backfill?, profile?, samples? }` | Upserts nights, re-scores the patient with the engine, turns new results into flags, check-ins and events, runs the fast daytime pattern over `samples`, publishes the change |

A night is the engine's input record: `date` (YYYY-MM-DD, the morning it ended), `end_ms`, and any of `hr`, `hrv`, `resp`, `temp`, `spo2`, `hours`, `asleep_hours`, `pulse_drift`, `pulse_screen_positive`, `late_workout`, `steps`. Missing signals are skipped. At most 400 nights and 5,000 samples per request. Re-posting the same nights adds nothing (idempotent).

## Session

| Method | Path | Body | Does |
|---|---|---|---|
| GET | `/api/session` | | `{ mother, clinician, accounts }` |
| POST | `/api/session` | `{ role: "mother" \| "clinician", id }` | Signs in (sets the role's cookie) |
| DELETE | `/api/session?as=mother\|clinician` | | Signs out of that app |

## Her app (mother cookie)

| Method | Path | Body | Does |
|---|---|---|---|
| GET | `/api/me` | | Her nights, check-ins, care-team actions and her own events. Never watches or clinician notes |
| POST | `/api/me/checkins/:id` | `{ answers: { [questionId]: boolean }, temperature_c?, quick? }` | Runs the clinical rules; returns the outcome (`waiting`, `reassured`, `routed` with urgency) |
| POST | `/api/me/readings` | `{ systolic, diastolic, heart_rate?, checkin? }` | A cuff reading, in a check-in or on her own. Blood pressure rule and shock index |
| POST | `/api/me/mood` | `{ value: 1..5 }` | How she feels today |
| POST | `/api/me/messages` | `{ text }` | A message to her care team |
| GET, POST | `/api/me/settings` | partial settings | Consent, notifications, units, ntfy topic |
| GET | `/api/me/export` | | Her whole record as a JSON download: nights with the engine's verdict, check-ins, readings, moods, messages. Nothing care-team-only |
| GET, POST, DELETE | `/api/me/push` | PushSubscription | Web Push subscription (GET returns the VAPID public key) |
| POST | `/api/me/push/test` | | Sends her a test notification |

## Care console (clinician cookie)

| Method | Path | Body | Does |
|---|---|---|---|
| GET | `/api/flags?status=all&mine=1` | | The worklist, most urgent first; `response` (flags needing a call this week, median minutes to first clinician action); `silent` (real bands with no night in over 36 h); `sync` (whether the Sensor Bio pulls are failing: the last three all failed) |
| POST | `/api/flags/:id` | `{ action: "acknowledge" \| "called" \| "resolve", note? }`, `{ action: "assign", to }`, `{ action: "note", text }` | Moves a flag; her app hears about acknowledge, called and resolve |
| GET | `/api/patients` | | Everyone monitored, with status and last 7 nights |
| GET | `/api/patients/:id` | | Nights with engine results, flags with notes, check-ins with readings, timeline |
| POST | `/api/patients/:id/messages` | `{ text }` | Writes to her: her Care team thread, and a notification |
| GET | `/api/patients/:id/export` | | Every night with its signals and the engine's level, grade, score, confidence and rule |
| POST | `/api/sync` | `{ patient }` or `{ all: true }` | Pulls from the Sensor Bio API now (posts to `/api/ingest`) |
| POST | `/api/presenter` | `{ op: "advance" \| "inject" \| "reset" \| "status", patient?, scenario? }` | The simulator's controls. `advance` and `inject` touch simulated patients only. `reset` puts everyone back to a clean demo: the simulated mothers on their baseline, real bands rebuilt from their stored nights. It never calls Sensor Bio. |

## Live and health

| Method | Path | Does |
|---|---|---|
| GET | `/api/stream?as=mother\|clinician` | Server-sent events, one per change: `{ rev, t, patient, type, text? }`. A mother hears only about herself. A comment heartbeat every 15 s; a connection that fails it is dropped |
| GET, POST | `/api/clinic` | `{ care_line }` | Clinician only: the clinic's care line, which her Call buttons dial (`""` falls back to `HB_CARE_LINE`) |
| GET | `/api/system` | Clinician only: engine round trip, sync schedule and runs, ingest counts by source, notifications sent, open live connections |
| GET | `/api/health` | Database and engine worker round trip; counts; last successful sync. No patient data |
