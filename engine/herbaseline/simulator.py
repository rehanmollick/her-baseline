"""The simulator service: simulated mothers whose nights arrive the way a real band's do.

    python -m herbaseline.simulator reset              # fresh history up to last night, for every simulated patient
    python -m herbaseline.simulator advance [S-02]     # the next night, for everyone (or one patient)
    python -m herbaseline.simulator inject S-02 preeclampsia

It never scores anything and never writes to the database. It generates night records with the same
generator the shipped simulations use and POSTs them to the web app's ingest endpoint, exactly like
the Sensor Bio sync does. The engine runs on ingest, so simulated and real patients share one path.

A scenario adds a condition whose onset is just before the next night. Effect sizes and time courses
are the ones the shipped simulations use (patients.py); onsets move to now, nothing else changes.
Each patient keeps its own seed, so injecting a scenario changes only the condition, not the noise.
"""
from __future__ import annotations

import datetime as dt
import json
import os
import sys
import urllib.request
from pathlib import Path
from typing import Any

from . import config
from .build import pulse_threshold
from .sim.generator import TZ, Condition, SimPatient, at, logistic_ramp
from .sim.patients import _infection_severity

STATE = Path(os.environ.get("HB_SIM_STATE") or config.DATA_DIR / "sim" / "state.json")
HISTORY_NIGHTS = 21
# a reset leaves this many nights before today unposted, so "advance" plays them out in real time
# order and never posts a night later than last night
HEADROOM_NIGHTS = 4
WINDOW_DAYS = 70

# the simulated mothers: their usual (base) physiology and seeds, from the shipped simulations.
# S-01 uses 112, not the shipped 101: 101's noise left her on a watch at every reset, and a demo
# mother must start on her baseline (tests/test_simulator_state.py checks both demo mothers).
PATIENTS: dict[str, dict[str, Any]] = {
    "S-01": {"seed": 112, "delivered_days_ago": 8, "base": {"hr": 67, "hrv": 42, "resp": 15.8, "temp": 34.7, "spo2": 96.5, "steps": 3200}},
    "S-02": {"seed": 202, "delivered_days_ago": 4, "base": {"hr": 70, "hrv": 38, "resp": 16.2, "temp": 34.8, "spo2": 96.2, "steps": 2400}},
    "S-03": {"seed": 303, "delivered_days_ago": 10, "base": {"hr": 64, "hrv": 48, "resp": 15.2, "temp": 34.6, "spo2": 97.0, "steps": 4000}},
    "S-04": {"seed": 404, "delivered_days_ago": 24, "base": {"hr": 68, "hrv": 40, "resp": 16.0, "temp": 34.7, "spo2": 96.6, "steps": 3800}},
}


def scenario(name: str, onset: dt.datetime) -> Condition:
    """The four conditions, with the effect sizes and time courses of the shipped simulations."""
    if name == "mastitis":
        sev, src = _infection_severity()
        return Condition("infection", onset, {"hr": 12, "temp": 1.15, "resp": 2.4, "hrv_frac": -0.38, "spo2": -0.6, "steps_frac": -0.3}, sev, shape_source=src)
    if name == "preeclampsia":
        return Condition("hypertensive", onset, {"pulse_drift": 3.6, "hrv_frac": -0.1, "hr": -1.0}, lambda h, s: logistic_ramp(h, 30, 9))
    if name == "hemorrhage":
        return Condition("hemorrhage", onset, {"hr": 30, "amp_frac": -0.48, "hrv_frac": -0.3, "resp": 2.0, "steps_frac": -0.6}, lambda h, s: min(1.0, (h / 5.5)) ** 1.2)
    if name == "heart_failure":
        # the shipped run ramps over 12 days; here over 5, so a presenter sees it within a week of nights
        return Condition("heart_failure", onset, {"hr": 9, "resp": 2.4, "spo2": -2.2, "hrv_frac": -0.25, "steps_frac": -0.5}, lambda h, s: min(1.0, h / (5 * 24)))
    raise SystemExit(f"unknown scenario {name!r}: mastitis, preeclampsia, hemorrhage, heart_failure")


# ---------------------------------------------------------------- state

def _load() -> dict[str, Any]:
    return json.loads(STATE.read_text()) if STATE.exists() else {}


def _save(s: dict[str, Any]) -> None:
    """Atomic: a kill mid-write leaves the old file, never half of a new one."""
    STATE.parent.mkdir(parents=True, exist_ok=True)
    tmp = STATE.with_suffix(".tmp")
    tmp.write_text(json.dumps(s, indent=1))
    os.replace(tmp, STATE)


def _sim(pid: str, st: dict[str, Any]) -> SimPatient:
    p = PATIENTS[pid]
    start = dt.date.fromisoformat(st["start"])
    conds = [scenario(c["name"], dt.datetime.fromisoformat(c["onset"])) for c in st.get("scenarios", [])]
    return SimPatient(id=pid, seed=p["seed"], start=start.isoformat(), end=(start + dt.timedelta(days=WINDOW_DAYS)).isoformat(),
                      base=dict(p["base"]), conditions=conds)


def _generate(pid: str, st: dict[str, Any]) -> dict[str, Any]:
    from .sim.generator import generate
    return generate(_sim(pid, st))


def _awake(g: dict[str, Any], a_ms: int, b_ms: int) -> list[dict[str, Any]]:
    """Awake samples in [a, b): what the band reports between nights (heart rate, pulse amplitude, temperature)."""
    return [{"t": x["t"], "hr": x["hr"], "amp": x["amp"], "temp": x["temp"]} for x in g["trace"] if a_ms <= x["t"] < b_ms and not x["asleep"]]


def _nights(pid: str, st: dict[str, Any], g: dict[str, Any] | None = None) -> list[dict[str, Any]]:
    g = g or _generate(pid, st)
    thr = pulse_threshold()
    for n in g["nights"]:
        n["pulse_screen_positive"] = n["pulse_drift"] >= thr
        n["sources"] = {k: "simulated" for k in ("hr", "hrv", "resp", "temp", "spo2")}
    return g["nights"]


# ---------------------------------------------------------------- ingest

def post(pid: str, nights: list[dict[str, Any]], backfill: bool = False, profile: dict[str, Any] | None = None,
         samples: list[dict[str, Any]] | None = None) -> dict[str, Any]:
    url = os.environ.get("HB_INGEST_URL", "http://localhost:3000/api/ingest")
    last = nights[-1] if nights else None
    device = {"type": "simulated", "battery_pct": 72, "battery_at_ms": last["end_ms"] if last else None, "last_upload_ms": last["end_ms"] if last else None}
    body = json.dumps({"patient": pid, "source": "simulator", "backfill": backfill, "nights": nights, "device": device,
                       **({"profile": profile} if profile else {}), **({"samples": samples} if samples else {})}).encode()
    req = urllib.request.Request(url, data=body, method="POST", headers={
        "Content-Type": "application/json", "Authorization": f"Bearer {os.environ.get('HB_INGEST_TOKEN', '')}"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read())


def reset() -> dict[str, Any]:
    today = dt.date.today()
    start = today - dt.timedelta(days=HISTORY_NIGHTS + HEADROOM_NIGHTS + 1)
    state: dict[str, Any] = {"patients": {}}
    out = {}
    for pid in PATIENTS:
        st = {"start": start.isoformat(), "scenarios": [], "posted_through": None}
        upto = (today - dt.timedelta(days=HEADROOM_NIGHTS)).isoformat()
        g = _generate(pid, st)
        nights = [n for n in _nights(pid, st, g) if n["date"] <= upto]
        # the last 8 days of awake samples: the baseline the fast daytime pattern is judged against
        end_ms = int(dt.datetime.combine(dt.date.fromisoformat(upto), dt.time(), TZ).timestamp() * 1000)
        samples = _awake(g, end_ms - 8 * 86400_000, end_ms)
        st["posted_through"] = nights[-1]["date"]
        st["delivered"] = (today - dt.timedelta(days=PATIENTS[pid]["delivered_days_ago"])).isoformat()
        state["patients"][pid] = st
        out[pid] = post(pid, nights, backfill=True, profile={"delivered": st["delivered"]}, samples=samples)
    _save(state)
    return {"ok": True, "reset": out}


def advance(only: str | None = None) -> dict[str, Any]:
    state = _load()
    out = {}
    for pid, st in state.get("patients", {}).items():
        if only and pid != only:
            continue
        nxt = (dt.date.fromisoformat(st["posted_through"]) + dt.timedelta(days=1)).isoformat()
        if nxt > dt.date.today().isoformat():
            out[pid] = {"ok": False, "error": "caught up to last night: reset to play again"}
            continue
        g = _generate(pid, st)
        night = next((n for n in _nights(pid, st, g) if n["date"] == nxt), None)
        if not night:
            out[pid] = {"ok": False, "error": "end of the simulated window: reset"}
            continue
        # the day before this night arrives with it: her awake samples since the last morning
        day0 = int(dt.datetime.combine(dt.date.fromisoformat(st["posted_through"]), dt.time(), TZ).timestamp() * 1000)
        try:
            out[pid] = post(pid, [night], samples=_awake(g, day0, int(night["start_ms"])))
        except Exception as e:  # noqa: BLE001 - one patient's failed post must not lose the others' progress
            out[pid] = {"ok": False, "error": f"post failed ({type(e).__name__})"}
            continue
        st["posted_through"] = nxt
        _save(state)  # after each patient: what was posted is recorded even if a later one fails
    return {"ok": True, "advanced": out}


def inject(pid: str, name: str) -> dict[str, Any]:
    state = _load()
    st = state["patients"][pid]
    nxt = dt.date.fromisoformat(st["posted_through"]) + dt.timedelta(days=1)
    if name == "hemorrhage":
        # a daytime event: it starts the morning after her last posted night, so the next advance carries it
        onset = at((nxt - dt.timedelta(days=1)).isoformat(), "10:00")
    else:
        lead = {"mastitis": 26, "preeclampsia": 20, "heart_failure": 30}[name]
        # onset so the first changed night is the next one (or the one after, for slow conditions)
        onset = at((nxt - dt.timedelta(days=1)).isoformat(), "22:00") - dt.timedelta(hours=lead)
    scenario(name, onset)  # validate the name
    st.setdefault("scenarios", []).append({"name": name, "onset": onset.isoformat()})
    _save(state)
    return {"ok": True, "patient": pid, "scenario": name, "onset": onset.isoformat()}


def status() -> dict[str, Any]:
    return {"ok": True, **_load()}


def main(argv: list[str] | None = None) -> int:
    a = argv if argv is not None else sys.argv[1:]
    cmd = a[0] if a else "status"
    if cmd == "reset":
        r = reset()
    elif cmd == "advance":
        r = advance(a[1] if len(a) > 1 else None)
    elif cmd == "inject" and len(a) == 3:
        r = inject(a[1], a[2])
    elif cmd == "status":
        r = status()
    else:
        print(json.dumps({"ok": False, "error": "usage: reset | advance [id] | inject <id> <scenario> | status"}))
        return 2
    print(json.dumps(r, default=str))
    return 0


def _main_safe() -> int:
    try:
        return main()
    except Exception as e:  # noqa: BLE001 - the server reads the last JSON line; say what failed, no paths
        print(json.dumps({"ok": False, "error": f"simulator error ({type(e).__name__})"}))
        return 1


if __name__ == "__main__":
    raise SystemExit(_main_safe())
