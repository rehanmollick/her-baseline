"""Sync Sensor Bio API data into the local pseudonymized cache.

    python -m herbaseline.sensorbio.sync coverage     # list members, measure coverage per member
    python -m herbaseline.sensorbio.sync pull         # full pull for the wearer and best-covered members
    python -m herbaseline.sensorbio.sync pull --all   # full pull for everyone with any data

Cache layout (gitignored): data/cache/sensorbio/<pseudonym>/<endpoint>/<key>.json
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from typing import Any

from .. import config
from .client import SensorBioClient, SensorBioError, _first_list
from .pseudonym import Pseudonyms

FIRST_DATE = dt.date(2026, 11, 18)


def dates(until: dt.date | None = None) -> list[str]:
    until = until or dt.date.today()
    n = (until - FIRST_DATE).days + 1
    return [(FIRST_DATE + dt.timedelta(days=i)).isoformat() for i in range(n)]


def _write(pseud: str, endpoint: str, key: str, payload: Any) -> None:
    p = config.CACHE_DIR / pseud / endpoint / f"{key}.json"
    p.parent.mkdir(parents=True, exist_ok=True)
    # atomic: two pulls of the same band never leave half a file behind
    tmp = p.with_suffix(f".{os.getpid()}.tmp")
    tmp.write_text(json.dumps(payload))
    os.replace(tmp, p)


def _read(pseud: str, endpoint: str, key: str) -> Any:
    p = config.CACHE_DIR / pseud / endpoint / f"{key}.json"
    return json.loads(p.read_text()) if p.exists() else None


def _sleep_summary(d: Any) -> list[dict[str, Any]]:
    out = []
    for s in _first_list(d) if d else []:
        b = s.get("biometrics") or {}
        out.append({
            "start_ms": s.get("start_timestamp"), "end_ms": s.get("end_timestamp"),
            "hours": round(((s.get("end_timestamp") or 0) - (s.get("start_timestamp") or 0)) / 3.6e6, 2),
            "has_hr": bool(b.get("bpm")), "has_hrv": bool(b.get("resting_hrv") or b.get("hrv")),
            "has_resp": bool(b.get("brpm")), "has_spo2": bool(b.get("spo2")),
        })
    return out


def coverage(client: SensorBioClient, ps: Pseudonyms, workers: int = 8) -> dict[str, Any]:
    """One /v1/organizations/users/ids call, then /v1/sleep per member per date."""
    ids = _first_list(client.org_user_ids())
    ps.assign(sorted(ids))
    ds = dates()

    def one(uid: str) -> dict[str, Any]:
        pseud = ps.pseudonym(uid)
        nights = []
        for d in ds:
            try:
                raw = client.sleep(uid, d)
            except SensorBioError as e:
                if e.status in (400, 404):
                    raw = None
                else:
                    raise
            scrubbed = ps.scrub(raw) if raw else {"data": []}
            _write(pseud, "sleep", d, scrubbed)
            for s in _sleep_summary(scrubbed):
                nights.append({"date": d, **s})
        main = [n for n in nights if n["hours"] >= 3]
        full = [n for n in main if n["has_hr"] and n["has_hrv"] and n["has_resp"]]
        return {
            "patient": pseud, "sleep_sessions": len(nights), "main_nights": len(main),
            "nights_with_hr_hrv_resp": len(full),
            "first_night": min((n["date"] for n in main), default=None),
            "last_night": max((n["date"] for n in main), default=None),
            "median_hours": sorted(n["hours"] for n in main)[len(main) // 2] if main else None,
        }

    with ThreadPoolExecutor(workers) as ex:
        rows = list(ex.map(one, ids))
    rows.sort(key=lambda r: (-r["nights_with_hr_hrv_resp"], r["patient"]))
    report = {
        "generated_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "members": len(ids), "date_range": [ds[0], ds[-1]],
        "members_with_5_plus_nights": sum(r["nights_with_hr_hrv_resp"] >= 5 for r in rows),
        "rows": rows,
    }
    (config.CACHE_DIR / "coverage.json").parent.mkdir(parents=True, exist_ok=True)
    (config.CACHE_DIR / "coverage.json").write_text(json.dumps(report, indent=1))
    return report


def pull_user(client: SensorBioClient, ps: Pseudonyms, pseud: str) -> dict[str, int]:
    """Scores per date, sleep stage details per night, device info, and the full biometrics and steps streams."""
    uid = ps.user_id(pseud)
    counts = {"scores": 0, "sleep_details": 0, "biometrics": 0, "steps": 0}
    for d in dates():
        sl = _read(pseud, "sleep", d)
        if sl is None:
            sl = ps.scrub(client.sleep(uid, d)) or {"data": []}
            _write(pseud, "sleep", d, sl)
        try:
            sc = client.scores(uid, d)
        except SensorBioError:
            sc = None
        if sc:
            _write(pseud, "scores", d, ps.scrub(sc)); counts["scores"] += 1
        if _first_list(sl):
            try:
                det = client.sleep_details_day(uid, d)
            except SensorBioError:
                det = None
            if det:
                _write(pseud, "sleep_details_day", d, ps.scrub(det)); counts["sleep_details"] += 1
    try:
        _write(pseud, "device_info", "latest", ps.scrub(client.device_info(uid)))
    except SensorBioError:
        pass
    since = int(dt.datetime(FIRST_DATE.year, FIRST_DATE.month, FIRST_DATE.day, tzinfo=dt.timezone.utc).timestamp() * 1000)
    for name, path in (("biometrics", "/v1/biometrics"), ("steps", "/v1/steps")):
        try:
            recs = list(client.paged(path, uid, since_ms=since, limit=1000))
        except SensorBioError:
            recs = []
        _write(pseud, name, "all", ps.scrub({"data": recs})); counts[name] = len(recs)
    return counts


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["coverage", "pull"])
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--top", type=int, default=10)
    a = ap.parse_args(argv)
    ps = Pseudonyms()
    t0 = time.time()
    with SensorBioClient() as c:
        if a.cmd == "coverage":
            rep = coverage(c, ps)
            print(f"members: {rep['members']}  with 5+ complete nights: {rep['members_with_5_plus_nights']}")
            for r in rows_with_data(rep):
                print(f"  {r['patient']}  nights={r['nights_with_hr_hrv_resp']:2d}  {r['first_night']} .. {r['last_night']}  median {r['median_hours']} h")
        else:
            covp = config.CACHE_DIR / "coverage.json"
            rep = json.loads(covp.read_text()) if covp.exists() else coverage(c, ps)
            rows = rows_with_data(rep)
            chosen = [r["patient"] for r in rows] if a.all else [r["patient"] for r in rows if r["nights_with_hr_hrv_resp"] >= 5][: a.top]
            if config.WEARER_PSEUDONYM not in chosen:
                chosen.insert(0, config.WEARER_PSEUDONYM)
            for p in chosen:
                print(f"  {p}: {pull_user(c, ps, p)}")
        usage = {}
        for call in c.calls:
            u = usage.setdefault(call["path"], {"calls": 0, "bytes": 0})
            u["calls"] += 1; u["bytes"] += call["bytes"]
        prev_p = config.CACHE_DIR / "api_usage.json"
        prev = json.loads(prev_p.read_text()) if prev_p.exists() else {"endpoints": {}}
        for k, v in usage.items():
            e = prev["endpoints"].setdefault(k, {"calls": 0, "bytes": 0})
            e["calls"] += v["calls"]; e["bytes"] += v["bytes"]
        prev["last_sync"] = dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")
        prev["http_version"] = c.calls[-1]["http"] if c.calls else None
        prev_p.write_text(json.dumps(prev, indent=1))
    print(f"done in {time.time() - t0:.0f}s, {len(c.calls)} API calls")
    return 0


def rows_with_data(rep: dict[str, Any]) -> list[dict[str, Any]]:
    return [r for r in rep["rows"] if r["main_nights"] > 0]


if __name__ == "__main__":
    sys.exit(main())
