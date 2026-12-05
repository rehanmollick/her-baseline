# Status

Newest first.

## Fri Dec 4, 11:15 PM CT
- Setup started. Spec copied to `docs/SPEC.md`, git initialised, `.env` in place and gitignored.
- Pre-commit check active (`.githooks/pre-commit`): blocks `sbak_` keys, literal `.env` values, email addresses, `.env` and `data/` paths. Tested against all four.
- Next: verify API key, member coverage, parse export, engine on the three ground-truth nights.

## Blocked
Nothing.

## Decisions made (override if you disagree)
- Python via `uv` on 3.12 (system Python is 3.15, too new for some scientific wheels).
- Pre-commit also blocks the literal wearer user id, not only the key, so it never lands in git.
