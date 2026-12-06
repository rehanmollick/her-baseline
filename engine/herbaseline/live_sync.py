"""Sync one real band from the Sensor Bio API and score it with the engine, now.

    python -m herbaseline.live_sync R-05

Pulls the latest days for one pseudonymized member (the last few days are always re-fetched),
and POSTs that member's nights to the web app's ingest endpoint, where the engine scores them and
any new flags or check-ins are created: the same path the simulator uses.

Prints one JSON line with a summary (pseudonyms only, never a user id).
"""
from __future__ import annotations

import datetime as dt
import json
import os
import sys
import time
import urllib.request
from typing import Any

from . import config
from .build import load_pulse_by_date, prepare_real_nights
from .sensorbio.client import SensorBioClient, SensorBioError, _first_list
from .sensorbio.pseudonym import Pseudonyms
from .sensorbio.sync import _read, _write, pull_user

REFETCH_DAYS = 3


def _forget_recent(pseud: str) -> None:
    """Drop the cached sleep for the last few days so they are asked for again."""
    today = dt.date.today()
    for i in range(REFETCH_DAYS + 1):
        d = (today - dt.timedelta(days=i)).isoformat()
        for ep in ("sleep", "sleep_details_day", "scores"):
            p = config.CACHE_DIR / pseud / ep / f"{d}.json"
            if p.exists():
                p.unlink()


def pull_recent(c: SensorBioClient, ps: Pseudonyms, pseud: str) -> dict[str, Any]:
    """The last few days only: sleep, scores and sleep details per day, then the biometrics and
    steps streams since then, merged into the cached streams. A first-time band gets a full pull."""
    if _read(pseud, "biometrics", "all") is None:
        return pull_user(c, ps, pseud)
    uid = ps.user_id(pseud)
    today = dt.date.today()
    counts: dict[str, Any] = {"days": 0, "biometrics_new": 0, "steps_new": 0}
    for i in range(REFETCH_DAYS + 1):
        d = (today - dt.timedelta(days=i)).isoformat()
        sl = ps.scrub(c.sleep(uid, d)) or {"data": []}
        _write(pseud, "sleep", d, sl)
        try:
            sc = c.scores(uid, d)
        except SensorBioError:
            sc = None
            counts.setdefault("failed", []).append(f"scores {d}")
        if sc:
            _write(pseud, "scores", d, ps.scrub(sc))
        if _first_list(sl):
            try:
                det = c.sleep_details_day(uid, d)
            except SensorBioError:
                det = None
                counts.setdefault("failed", []).append(f"sleep details {d}")
            if det:
                _write(pseud, "sleep_details_day", d, ps.scrub(det))
        counts["days"] += 1
    since = int(dt.datetime.combine(today - dt.timedelta(days=REFETCH_DAYS), dt.time(), dt.timezone.utc).timestamp() * 1000)
    for name, path in (("biometrics", "/v1/biometrics"), ("steps", "/v1/steps")):
        old = (_read(pseud, name, "all") or {}).get("data", [])
        try:
            recs = list(c.paged(path, uid, since_ms=since, limit=1000))
        except SensorBioError:
            # a failed pull must never erase what is cached: keep the stream as it was, say so
            counts.setdefault("failed", []).append(name)
            continue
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
    if pseud == config.WEARER_PSEUDONYM:
        from . import export
        if not export.available():
            # the wearer's nights also use the raw export (skin temperature, raw PPG), which lives
            # only on the team laptop; scoring without it would quietly change his nights
            print(json.dumps({"ok": False, "error": "R-01 syncs only on the team laptop (raw export)"}))
            return 2
    ps = Pseudonyms()
    if pseud not in ps.map.values():
        print(json.dumps({"ok": False, "error": f"{pseud} is not a known band"}))
        return 2
    with SensorBioClient() as c:
        # one call first: if the band has not uploaded since the last pull, there is nothing new to fetch
        before = _read(pseud, "device_info", "latest")
        try:
            dev = ps.scrub(c.device_info(ps.user_id(pseud)))
        except SensorBioError:
            dev = None
        unchanged = (dev is not None and before is not None and _read(pseud, "biometrics", "all") is not None
                     and _last_upload(dev) is not None and _last_upload(dev) == _last_upload(before))
        if unchanged:
            counts = {"skipped": "no upload since the last pull"}
        else:
            counts = pull_recent(c, ps, pseud)
        # the upload marker is saved only after a complete pull: a partial one is retried next time,
        # not skipped as "no upload since"
        if dev is not None and not counts.get("failed"):
            _write(pseud, "device_info", "latest", dev)
        elif dev is None:
            dev = before
        calls = len(c.calls)
        api = api_summary(c.calls)

    is_wearer = pseud == config.WEARER_PSEUDONYM
    nights = prepare_real_nights(pseud, load_pulse_by_date() if is_wearer else {})
    if len(nights) < 1:
        print(json.dumps({"ok": False, "error": "no nights yet", "api_calls": calls}))
        return 1
    # the same ingest endpoint the simulator uses: the engine scores on ingest
    res = post(pseud, [{k: v for k, v in n.items() if k != "sensorbio_scores"} for n in nights], device_summary(dev))
    print(json.dumps({
        "ok": True, "patient": pseud, "nights": res.get("nights"), "new_nights": res.get("added", []),
        "last": res.get("last"), "api_calls": calls, "pulled": counts, "partial": counts.get("failed") or None, "api": api, "seconds": round(time.time() - t0, 1),
    }))
    return 0


def api_summary(calls: list[dict[str, Any]]) -> dict[str, Any] | None:
    """What this pull cost the Sensor Bio API: latency percentiles, protocol, status codes, calls per endpoint."""
    if not calls:
        return None
    ms = sorted(int(x["ms"]) for x in calls)
    pick = lambda q: ms[min(len(ms) - 1, int(q * (len(ms) - 1) + 0.5))]  # noqa: E731
    by: dict[str, int] = {}
    codes: dict[str, int] = {}
    for x in calls:
        by[x["path"]] = by.get(x["path"], 0) + 1
        codes[str(x["status"])] = codes.get(str(x["status"]), 0) + 1
    return {"p50_ms": pick(0.5), "p95_ms": pick(0.95), "http": sorted({x.get("http") or "?" for x in calls}),
            "bytes": sum(int(x.get("bytes") or 0) for x in calls), "status": codes, "endpoints": by}


def _last_upload(dev: dict | None) -> int | None:
    d = ((dev or {}).get("devices") or [None])[0]
    return (d or {}).get("last_data_uploaded_at_ts")


def device_summary(dev: dict | None) -> dict | None:
    """The band's status from /v1/device-info: battery and when it last uploaded."""
    d = ((dev or {}).get("devices") or [None])[0]
    if not d:
        return None
    return {"type": d.get("type"), "battery_pct": d.get("battery_percentage"),
            "battery_at_ms": d.get("last_battery_info_updated_at_ts"), "last_upload_ms": d.get("last_data_uploaded_at_ts")}


def post(pseud: str, nights: list[dict], device: dict | None = None) -> dict:
    url = os.environ.get("HB_INGEST_URL", "http://localhost:3000/api/ingest")
    body = json.dumps({"patient": pseud, "source": "sensorbio", "nights": nights, **({"device": device} if device else {})}, default=float).encode()
    req = urllib.request.Request(url, data=body, method="POST", headers={
        "Content-Type": "application/json", "Authorization": f"Bearer {os.environ.get('HB_INGEST_TOKEN', '')}"})
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.loads(r.read())


if __name__ == "__main__":
    sys.exit(main())
