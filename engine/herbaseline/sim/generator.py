"""Seedable simulation of postpartum patients.

Every simulated patient starts from a healthy baseline whose night-to-night variability and
day/night structure are derived from our wearer's real band data, shifted to plausible postpartum
values. A condition is then injected as a severity curve over time (onset, slope, noise are
parameters). Minute-level traces are generated first; nightly features are computed from the traces
the same way the real pipeline computes them, so charts and engine inputs always agree.

Everything produced here is labeled Simulated in the app.
"""
from __future__ import annotations

import datetime as dt
from zoneinfo import ZoneInfo
import json
import math
import random
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Callable

TZ = ZoneInfo("America/Chicago")  # Central, with daylight saving
STEP_MIN = 15
SHAPES_DIR = Path(__file__).with_name("shapes")


def ms(d: dt.datetime) -> int:
    return int(d.timestamp() * 1000)


def at(date: str, hhmm: str = "00:00") -> dt.datetime:
    return dt.datetime.fromisoformat(f"{date}T{hhmm}").replace(tzinfo=TZ)


# ---------- variability from real band data ----------

def variability_from_real(nights: list[dict[str, Any]]) -> dict[str, float]:
    """Robust night-to-night spread per signal from real nights (MAD based). HRV in log space."""
    def mad_sigma(vals: list[float]) -> float:
        vals = sorted(vals)
        med = vals[len(vals) // 2]
        dev = sorted(abs(v - med) for v in vals)
        return 1.4826 * dev[len(dev) // 2]
    out = {}
    for k in ("hr", "resp", "temp", "spo2"):
        v = [n[k] for n in nights if n.get(k) is not None]
        out[k] = mad_sigma(v) if len(v) >= 5 else 0.0
    v = [math.log(n["hrv"]) for n in nights if n.get("hrv")]
    out["hrv_log"] = mad_sigma(v) if len(v) >= 5 else 0.0
    return out


DEFAULT_VARIABILITY = {"hr": 1.5, "resp": 0.45, "temp": 0.2, "spo2": 1.1, "hrv_log": 0.25}


# ---------- condition shapes ----------

def logistic_ramp(hours: float, mid: float, width: float) -> float:
    return 1 / (1 + math.exp(-(hours - mid) / width))


def load_shape(name: str) -> dict[str, Any] | None:
    p = SHAPES_DIR / f"{name}.json"
    return json.loads(p.read_text()) if p.exists() else None


def shape_value(shape: list[float], hours: float, span_h: float) -> float:
    """Sample a normalized 0..1 trajectory (evenly spaced over span_h hours) at a time since onset."""
    if hours <= 0:
        return 0.0
    x = min(1.0, hours / span_h) * (len(shape) - 1)
    i = int(x)
    j = min(len(shape) - 1, i + 1)
    return shape[i] + (shape[j] - shape[i]) * (x - i)


@dataclass
class Condition:
    """Additive effects at severity 1.0, driven by per-signal severity curves of time."""
    name: str
    onset: dt.datetime
    effects: dict[str, float]                                  # hr bpm, temp degC, resp, hrv_frac, spo2, amp_frac, pulse_drift, steps_frac
    severity: Callable[[float, str], float]                    # (hours since onset, signal) -> 0..1+
    treated_at: dt.datetime | None = None
    recovery_half_life_h: float = 30.0
    shape_source: str = "parametric"

    def sev(self, t: dt.datetime, signal: str) -> float:
        h = (t - self.onset).total_seconds() / 3600
        if h <= 0:
            return 0.0
        if self.treated_at and t > self.treated_at:
            h_t = (self.treated_at - self.onset).total_seconds() / 3600
            peak = self.severity(h_t, signal)
            return peak * 0.5 ** ((t - self.treated_at).total_seconds() / 3600 / self.recovery_half_life_h)
        return self.severity(h, signal)

    def delta(self, t: dt.datetime, signal: str) -> float:
        return self.effects.get(signal, 0.0) * self.sev(t, signal)


@dataclass
class SimPatient:
    id: str
    seed: int
    start: str                    # first simulated date
    end: str                      # last simulated date (inclusive)
    base: dict[str, float]        # sleeping hr, hrv, resp, temp, spo2, steps
    conditions: list[Condition] = field(default_factory=list)
    bedtime: float = 22.3         # local hours
    waketime: float = 6.5
    feeds_per_night: int = 3      # a newborn: sleep comes in 3 to 4 stretches
    variability: dict[str, float] = field(default_factory=lambda: dict(DEFAULT_VARIABILITY))


def _ar1(rng: random.Random, n: int, sd: float, phi: float = 0.35) -> list[float]:
    out, x = [], 0.0
    innov = sd * math.sqrt(1 - phi * phi)
    for _ in range(n):
        x = phi * x + rng.gauss(0, innov)
        out.append(x)
    return out


def generate(p: SimPatient) -> dict[str, Any]:
    """Returns {"nights": [...feature dicts...], "trace": [{"t", "hr", "temp", "resp", "amp", "asleep"}], "sleep_windows": [...]}"""
    rng = random.Random(p.seed)
    d0, d1 = dt.date.fromisoformat(p.start), dt.date.fromisoformat(p.end)
    n_days = (d1 - d0).days + 1
    v = p.variability
    day_off = {k: _ar1(rng, n_days + 1, v[k]) for k in ("hr", "resp", "temp", "spo2")}
    day_off["hrv_log"] = _ar1(rng, n_days + 1, v["hrv_log"], phi=0.2)

    # sleep windows: night i ends on the morning of day i (so there is one per date from day 1)
    windows = []
    for i in range(1, n_days):
        date = d0 + dt.timedelta(days=i)
        bed = at((date - dt.timedelta(days=1)).isoformat()) + dt.timedelta(hours=p.bedtime + rng.gauss(0, 0.5))
        wake = at(date.isoformat()) + dt.timedelta(hours=p.waketime + rng.gauss(0, 0.45))
        feeds = []
        span = (ms(wake) - ms(bed)) / 3_600_000  # real hours, not wall-clock
        for f in range(p.feeds_per_night):
            mid = bed + dt.timedelta(hours=span * (f + 1) / (p.feeds_per_night + 1) + rng.gauss(0, 0.4))
            feeds.append((mid, mid + dt.timedelta(minutes=rng.uniform(35, 60))))
        windows.append({"date": date.isoformat(), "bed": bed, "wake": wake, "feeds": feeds, "day_index": i})

    def sleep_state(t: dt.datetime) -> tuple[bool, dict[str, Any] | None]:
        for w in windows:
            if w["bed"] <= t <= w["wake"]:
                return (not any(a <= t <= b for a, b in w["feeds"])), w
        return False, None

    trace = []
    t = at(p.start)
    end_t = at(p.end, "23:45")
    act = 0.0
    while t <= end_t:
        di = (t.date() - d0).days
        asleep, w = sleep_state(t)
        # a night belongs to the day it ends on, so its day-level offset is that day's
        oi = w["day_index"] if w else di
        hod = t.hour + t.minute / 60
        cond = lambda s: sum(c.delta(t, s) for c in p.conditions)
        steps_frac = 1 + cond("steps_frac")
        if asleep:
            hr = p.base["hr"] + day_off["hr"][oi] + rng.gauss(0, 1.6)
            temp = p.base["temp"] + day_off["temp"][oi] + rng.gauss(0, 0.07)
            resp = p.base["resp"] + day_off["resp"][oi] + rng.gauss(0, 0.35)
            steps = 0
        else:
            act = 0.6 * act + rng.gauss(0, 3.0)
            diurnal = 3.5 * math.sin((hod - 9) / 24 * 2 * math.pi)
            in_bed = w is not None  # awake during a feed
            hr = p.base["hr"] + day_off["hr"][di] + (7 if in_bed else 13 + diurnal + act)
            temp = p.base["temp"] + day_off["temp"][di] - (0.3 if in_bed else 0.95) + rng.gauss(0, 0.22)
            resp = p.base["resp"] + day_off["resp"][di] + (0.8 if in_bed else 1.6) + rng.gauss(0, 0.5)
            steps = 0 if in_bed else max(0, int(rng.gauss(p.base["steps"] / 62, p.base["steps"] / 110) * steps_frac))
        amp = (1.0 + rng.gauss(0, 0.06)) * (1 + cond("amp_frac"))
        hr += cond("hr")
        temp += cond("temp")
        resp += cond("resp")
        trace.append({"t": ms(t), "hr": round(hr, 1), "temp": round(temp, 2), "resp": round(resp, 1),
                      "amp": round(max(0.2, amp), 3), "asleep": asleep, "steps": steps})
        # step in real time, not wall-clock time: across a daylight-saving switch no instant repeats or goes missing
        t = (t.astimezone(dt.timezone.utc) + dt.timedelta(minutes=STEP_MIN)).astimezone(TZ)

    nights = []
    for w in windows:
        a, b = ms(w["bed"]), ms(w["wake"])
        pts = [x for x in trace if a <= x["t"] <= b and x["asleep"]]
        if not pts:
            continue
        mid = w["bed"] + (w["wake"] - w["bed"]) / 2
        oi = w["day_index"]
        cond = lambda s: sum(c.delta(mid, s) for c in p.conditions)
        hrv = p.base["hrv"] * math.exp(day_off["hrv_log"][oi]) * (1 + cond("hrv_frac"))
        spo2 = min(99.0, p.base["spo2"] + day_off["spo2"][oi] * 0.6 + cond("spo2"))
        # personal pulse-shape drift behaves like a z-score when nothing is wrong
        pulse_drift = rng.gauss(0, 0.9) + cond("pulse_drift")
        awake_min = sum((y - x).total_seconds() for x, y in w["feeds"]) / 60
        asleep_h = len(pts) * STEP_MIN / 60
        # stretches of unbroken sleep, from the trace
        stretches, run_len = [], 0
        for x in [x for x in trace if a <= x["t"] <= b]:
            if x["asleep"]:
                run_len += 1
            elif run_len:
                stretches.append(run_len * STEP_MIN / 60)
                run_len = 0
        if run_len:
            stretches.append(run_len * STEP_MIN / 60)
        day_a = ms(at((dt.date.fromisoformat(w["date"]) - dt.timedelta(days=1)).isoformat()))
        steps_prev = sum(x["steps"] for x in trace if day_a <= x["t"] < day_a + 86400000)
        hrs = [x["hr"] for x in pts]
        nights.append({
            "date": w["date"], "start_ms": a, "end_ms": b, "onset_ms": a, "wake_ms": b,
            "start_local": w["bed"].strftime("%Y-%m-%dT%H:%M"), "end_local": w["wake"].strftime("%Y-%m-%dT%H:%M"),
            "hours": round((b - a) / 3.6e6, 2), "asleep_hours": round(asleep_h, 2),
            "fragmentation": round(awake_min / ((b - a) / 60000), 3), "awake_min": round(awake_min),
            "sleep_stretches": len(stretches), "longest_stretch_hours": round(max(stretches), 2) if stretches else None,
            "hr": round(sum(hrs) / len(hrs), 1), "resting_hr": round(sorted(hrs)[len(hrs) // 10], 1),
            "hrv": round(hrv, 1), "resp": round(sum(x["resp"] for x in pts) / len(pts), 2),
            "temp": round(sum(x["temp"] for x in pts) / len(pts), 2), "spo2": round(spo2, 1),
            "pulse_amp": round(sum(x["amp"] for x in pts) / len(pts), 3),
            "pulse_drift": round(pulse_drift, 2), "steps": steps_prev, "late_workout": False,
        })
    return {"nights": nights, "trace": trace,
            "sleep_windows": [(ms(w["bed"]), ms(w["wake"])) for w in windows]}
