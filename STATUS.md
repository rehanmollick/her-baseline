# Status

Newest first.

## Fri Dec 4, 11:45 PM CT
- Public repo live: https://github.com/rehanmollick/her-baseline
- Sensor Bio API key verified over HTTP/2. 46 org members; 19 have sleep data, 17 have 5 or more complete nights (HR, HRV and breathing rate). Best-covered real bands for the ward: R-19, R-17, R-32, R-05, R-34, R-07, R-21 plus our wearer R-01 (14 nights, Nov 21 to Dec 4, so the API fills Dec 2 to 4).
- API client is GET-only against an allowlist of read endpoints; it cannot reach the invite, device-lock or email-export endpoints the org key also allows.
- Pseudonyms assigned at ingestion; real ids live only in gitignored `data/private/`.
- Next: export parser, nightly features, engine on the three ground-truth nights.

## Standing instructions from the human (Fri night)
- Away until about 8 AM CT Saturday. Never wait; use the spec fallback, log it here, move on. Never declare finished before the Sunday 10 AM CT freeze.
- Phase 1 (no polish): API client and coverage, export parsing, engine passing ground truth, clinician ward and detail, simulation and scrubber, mastitis and preeclampsia flows end to end in both views.
- Phase 2 (repeat): (a) run as a user with Playwright, screenshot every screen at desktop and phone size, record both lead walkthroughs; (b) critique from four seats (Sensor Bio engineer on the rubric, obstetric nurse, exhausted new mother, senior product designer) into `qa/`; (c) critique to backlog: bugs, then demo credibility, then polish, then bold new ideas; (d) build top items, verify, commit, push; (e) every third cycle a full regression including a check for real names and secrets. Revert experiments that make things worse.
- 7:30 AM CT Saturday: Morning report at the top of this file (screenshot links, what changed overnight, decisions to review, what is wanted from the human).
- Touch nothing outside this project except reading the hackathon data folder.

## Ideas I built / ideas I rejected and why
Built:
- (none yet)

Rejected:
- (none yet)

## Fri Dec 4, 11:15 PM CT
- Setup started. Spec copied to `docs/SPEC.md`, git initialised, `.env` in place and gitignored.
- Pre-commit check active (`.githooks/pre-commit`): blocks `sbak_` keys, literal `.env` values, email addresses, `.env` and `data/` paths. Tested against all four.
- Next: verify API key, member coverage, parse export, engine on the three ground-truth nights.

## Blocked
Nothing.

## Decisions made (override if you disagree)
- Python via `uv` on 3.12 (system Python is 3.15, too new for some scientific wheels).
- Pre-commit also blocks the literal wearer user id, not only the key, so it never lands in git.
