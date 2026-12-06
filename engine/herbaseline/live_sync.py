"""Sync one real band from the Sensor Bio API and score it with the engine, now.

    python -m herbaseline.live_sync R-05

Pulls the latest days for one pseudonymized member (the last few days are always re-fetched),
re-runs the engine on all of that member's nights and writes the result to
data/live/patients/<id>.json (gitignored), which the web app serves in place of the shipped
artifact. The shipped artifacts in web/public/artifacts are left untouched.

Prints one JSON line with a summary (pseudonyms only, never a user id).
"""
from __future__ import annotations

import datetime as dt
import json
import sys
import time

from . import config
from .build import build_real, load_pulse_by_date, pulse_threshold
from .sensorbio.client import SensorBioClient, SensorBioError, _first_list
from .sensorbio.pseudonym import Pseudonyms
from .sensorbio.sync import _read, _write, pull_user

REFETCH_DAYS = 3
OUT_DIR = config.DATA_DIR / "live" / "patients"


def _forget_recent(pseud: str) -> None:
    """Drop the cached sleep for the last few days so they are asked for again."""
    today = dt.date.today()
    for i in range(REFETCH_DAYS + 1):
        d = (today - dt.timedelta(days=i)).isoformat()
        for ep in ("sleep", "sleep_details_day", "scores"):
            p = config.CACHE_DIR / pseud / ep / f"{d}.json"
            if p.exists():
                p.unlink()


def pull_recent(c: SensorBioClient, ps: Pseudonyms, pseud: str) -> dict[str, int]:
    """The last few days only: sleep, scores and sleep details per day, then the biometrics and
    steps streams since then, merged into the cached streams. A first-time band gets a full pull."""
    if _read(pseud, "biometrics", "all") is None:
        return pull_user(c, ps, pseud)
    uid = ps.user_id(pseud)
    today = dt.date.today()
    counts = {"days": 0, "biometrics_new": 0, "steps_new": 0}
    for i in range(REFETCH_DAYS + 1):
        d = (today - dt.timedelta(days=i)).isoformat()
        sl = ps.scrub(c.sleep(uid, d)) or {"data": []}
        _write(pseud, "sleep", d, sl)
        try:
            sc = c.scores(uid, d)
        except SensorBioError:
            sc = None
        if sc:
            _write(pseud, "scores", d, ps.scrub(sc))
        if _first_list(sl):
            try:
                det = c.sleep_details_day(uid, d)
            except SensorBioError:
                det = None
            if det:
                _write(pseud, "sleep_details_day", d, ps.scrub(det))
        counts["days"] += 1
    since = int(dt.datetime.combine(today - dt.timedelta(days=REFETCH_DAYS), dt.time(), dt.timezone.utc).timestamp() * 1000)
    for name, path in (("biometrics", "/v1/biometrics"), ("steps", "/v1/steps")):
        old = (_read(pseud, name, "all") or {}).get("data", [])
        try:
            recs = list(c.paged(path, uid, since_ms=since, limit=1000))
        except SensorBioError:
            recs = []
        keep = [r for r in old if int(r.get("timestamp") or 0) < since]
        seen = {int(r.get("timestamp") or 0) for r in keep}
        fresh = [r for r in ps.scrub({"data": recs})["data"] if int(r.get("timestamp") or 0) not in seen]
        merged = sorted(keep + fresh, key=lambda r: int(r.get("timestamp") or 0))
        _write(pseud, name, "all", {"data": merged})
        counts[f"{name}_new"] = max(0, len(merged) - len(old))
    return counts


def main(argv: list[str] | None = None) -> int:
    args = argv if argv is not None else sys.argv[1:]
    if not args or not args[0].startswith("R-"):
        print(json.dumps({"ok": False, "error": "usage: live_sync R-xx"}))
        return 2
    pseud = args[0]
    t0 = time.time()
    shipped = config.ARTIFACTS_DIR / "patients" / f"{pseud}.json"
    before = json.loads(shipped.read_text()) if shipped.exists() else None
    prev_live = OUT_DIR / f"{pseud}.json"
    if prev_live.exists():
        before = json.loads(prev_live.read_text())
    before_dates = {n["date"] for n in (before or {}).get("nights", [])}

    if pseud == config.WEARER_PSEUDONYM:
        from . import export
        if not export.available():
            # the wearer's nights also use the raw export (skin temperature, raw PPG), which lives
            # only on the team laptop; scoring without it would quietly change the shipped nights
            print(json.dumps({"ok": False, "error": "R-01 syncs only on the team laptop (raw export)"}))
            return 2
    ps = Pseudonyms()
    if pseud not in ps.map.values():
        print(json.dumps({"ok": False, "error": f"{pseud} is not a known band"}))
        return 2
    with SensorBioClient() as c:
        counts = pull_recent(c, ps, pseud)
        calls = len(c.calls)

    is_wearer = pseud == config.WEARER_PSEUDONYM
    patient = build_real(pseud, is_wearer, load_pulse_by_date() if is_wearer else {}, pulse_threshold())
    if not patient:
        print(json.dumps({"ok": False, "error": "fewer than 5 nights: nothing to score yet", "api_calls": calls}))
        return 1
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    tmp = OUT_DIR / f".{pseud}.json.tmp"
    tmp.write_text(json.dumps(patient))
    tmp.replace(OUT_DIR / f"{pseud}.json")

    nights = patient["nights"]
    new = [n["date"] for n in nights if n["date"] not in before_dates]
    last = nights[-1]
    r = last["result"]
    print(json.dumps({
        "ok": True,
        "patient": pseud,
        "nights": len(nights),
        "new_nights": new,
        "last": {"date": last["date"], "level": r["level"], "grade": r["grade"], "headline": r["headline"]},
        "api_calls": calls,
        "pulled": counts,
        "seconds": round(time.time() - t0, 1),
    }))
    return 0


if __name__ == "__main__":
    sys.exit(main())
