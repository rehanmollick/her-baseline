"""Nightly features per person, per main sleep.

Sources:
- Sensor Bio API cache (every pseudonymized member): sleep window, sleeping HR, resting HR, HRV,
  breathing rate, SpO2, sleep stages.
- Local raw export (team wearer only): skin temperature, per-night breathing rate from the
  biometrics stream, workouts, and the raw PPG / IMU used elsewhere.
"""
from __future__ import annotations

import datetime as dt
import json
from typing import Any

from . import config, export

MAIN_SLEEP_MIN_HOURS = 3.0


def _local(ms: int, tz_min: int) -> dt.datetime:
    return dt.datetime.fromtimestamp(ms / 1000, dt.timezone(dt.timedelta(minutes=tz_min)))


def _pos(v: Any) -> float | None:
    try:
        v = float(v)
    except (TypeError, ValueError):
        return None
    return v if v > 0 else None


def api_sessions(pseud: str) -> list[dict[str, Any]]:
    """All sleep sessions for one member from the cache, deduplicated by start."""
    d = config.CACHE_DIR / pseud / "sleep"
    seen: dict[int, dict[str, Any]] = {}
    for f in sorted(d.glob("*.json")) if d.exists() else []:
        for s in (json.loads(f.read_text()) or {}).get("data") or []:
            b = s.get("biometrics") or {}
            tz = int(s.get("tz_offset") or 0)
            start, end = int(s["start_timestamp"]), int(s["end_timestamp"])
            seen[start] = {
                "start_ms": start, "end_ms": end, "tz_offset_min": tz,
                "onset_ms": int(s.get("sleep_onset") or start), "wake_ms": int(s.get("wakeup_time") or end),
                "hours": round((end - start) / 3.6e6, 2),
                "hr": _pos(b.get("bpm")), "resting_hr": _pos(b.get("resting_bpm")),
                "hrv": _pos(b.get("resting_hrv")), "hrv_avg": _pos(b.get("hrv")),
                "resp": _pos(b.get("brpm")), "spo2": _pos(b.get("spo2")),
                "light_min": s.get("light_sleep_mins"), "deep_min": s.get("deep_sleep_mins"),
                "rem_min": s.get("rem_sleep_mins"), "awake_min": s.get("awake_time_mins"),
                "arousals": s.get("arousal_count"),
                "sleep_score": _pos((s.get("score") or {}).get("value")),
            }
    return [seen[k] for k in sorted(seen)]


def export_sessions() -> list[dict[str, Any]]:
    """The wearer's sessions from the local export, in the same shape (fallback when no API cache)."""
    out = []
    for s in export.sleep_sessions():
        out.append({
            "start_ms": s["start_ms"], "end_ms": s["end_ms"], "tz_offset_min": int(s["tz_offset_mins"] or 0),
            "onset_ms": s["onset_ms"], "wake_ms": s["wake_ms"], "hours": round((s["end_ms"] - s["start_ms"]) / 3.6e6, 2),
            "hr": s["avg_hr"], "resting_hr": s["resting_hr"], "hrv": s["resting_hrv"], "hrv_avg": s["avg_hrv"],
            "resp": None, "spo2": None, "light_min": s["light_min"], "deep_min": s["deep_min"],
            "rem_min": s["rem_min"], "awake_min": s["awake_min"], "arousals": s["arousal_count"],
            "sleep_score": s["sleep_score"],
        })
    return out


POOL_MIN_HOURS = 0.5


def _asleep_hours(s: dict[str, Any]) -> float:
    asleep = (s.get("light_min") or 0) + (s.get("deep_min") or 0) + (s.get("rem_min") or 0)
    return asleep / 60 if asleep else s["hours"]


def main_nights(sessions: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """One scored sleep per local wake date.

    The longest session of at least 3 hours anchors the night (its window is used for raw-signal
    features). New mothers sleep in fragments, so every other session of at least 30 minutes that
    ended on the same local date is pooled into it: heart rate, HRV, breathing and oxygen become
    asleep-time-weighted means, and the total asleep time is what confidence is judged on.
    """
    by_date: dict[str, list[dict[str, Any]]] = {}
    for s in sessions:
        if s["hours"] < POOL_MIN_HOURS:
            continue
        date = _local(s["end_ms"], s["tz_offset_min"]).date().isoformat()
        by_date.setdefault(date, []).append(s)
    nights = []
    for date in sorted(by_date):
        group = by_date[date]
        main = max(group, key=lambda s: s["hours"])
        if main["hours"] < MAIN_SLEEP_MIN_HOURS:
            continue
        n = {**main, "date": date}
        usable = [s for s in group if s.get("hr")]
        if len(usable) > 1:
            w = [max(_asleep_hours(s), 0.01) for s in usable]
            for k in ("hr", "hrv", "resp", "spo2", "resting_hr", "hrv_avg"):
                pairs = [(s[k], wi) for s, wi in zip(usable, w) if s.get(k)]
                if pairs:
                    n[k] = sum(v * wi for v, wi in pairs) / sum(wi for _, wi in pairs)
            n["pooled_sessions"] = len(usable)
            n["pooled_asleep_hours"] = round(sum(_asleep_hours(s) for s in usable), 2)
        nights.append(n)
    for n in nights:
        st = _local(n["start_ms"], n["tz_offset_min"])
        n["start_local"] = st.strftime("%Y-%m-%dT%H:%M")
        n["end_local"] = _local(n["end_ms"], n["tz_offset_min"]).strftime("%Y-%m-%dT%H:%M")
        tib = (n.get("light_min") or 0) + (n.get("deep_min") or 0) + (n.get("rem_min") or 0) + (n.get("awake_min") or 0)
        asleep = (n.get("light_min") or 0) + (n.get("deep_min") or 0) + (n.get("rem_min") or 0)
        n["asleep_hours"] = n.get("pooled_asleep_hours") or (round(asleep / 60, 2) if asleep else None)
        n["fragmentation"] = round((n.get("awake_min") or 0) / tib, 3) if tib else None
        n.setdefault("temp", None)
        n.setdefault("late_workout", False)
        n["sources"] = {k: "Sensor Bio API /v1/sleep" for k in ("hr", "hrv", "resp", "spo2") if n.get(k) is not None}
    return nights


def enrich_from_export(nights: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Add what only the raw export has: skin temperature, breathing rate fallback, late hard workouts."""
    if not export.available():
        return nights
    temp = export.skin_temperature()
    bio = export.biometrics()
    wk = export.workouts()
    for n in nights:
        t, cnt = export.window_mean(temp, "temp_c", n["onset_ms"], n["wake_ms"])
        if t is not None and cnt >= 60:
            n["temp"] = round(t, 3)
            n["sources"]["temp"] = "raw export skin_temperature.csv"
        r, cnt = export.window_mean(bio, "resp", n["onset_ms"], n["wake_ms"])
        if r is not None:
            n["resp_export"] = round(r, 2)
            if n.get("resp") is None:
                n["resp"] = round(r, 2)
                n["sources"]["resp"] = "raw export biometrics"
        # a hard workout that ended within 5 hours of sleep start
        for w in wk:
            if 0 <= n["start_ms"] - w["end_ms"] <= 5 * 3.6e6 and w["duration_min"] >= 30:
                n["late_workout"] = True
                n["late_workout_note"] = f"{w['type'] or 'workout'}, {w['duration_min']:.0f} min"
    return nights


def nights_for(pseud: str) -> list[dict[str, Any]]:
    sessions = api_sessions(pseud)
    if pseud == config.WEARER_PSEUDONYM:
        if not sessions:
            sessions = export_sessions()
        return enrich_from_export(main_nights(sessions))
    return main_nights(sessions)
