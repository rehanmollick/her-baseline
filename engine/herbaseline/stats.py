"""Measured operating characteristics, computed by the code (no hand-entered numbers).

    python -m herbaseline.stats

- Healthy simulated patients: how often does the engine raise a watch or a check-in when nothing is wrong?
- Simulated conditions over many seeds: how often and how early is each pattern caught?
- Real bands: how many nights were scored, ignored (one signal alone), watched, checked in.
Writes web/public/artifacts/engine_stats.json.
"""
from __future__ import annotations

import datetime as dt
import json
from typing import Any

from . import config
from .build import _simulate, pulse_threshold
from .sim.generator import TZ, SimPatient
from .sim.patients import build_sim_patients

N_SEEDS = 200


def healthy_rates(variability: dict[str, float], thr: float) -> dict[str, Any]:
    nights = watch = checkin = single = 0
    patients_with_checkin = 0
    for seed in range(N_SEEDS):
        sim = SimPatient(id="H", seed=5000 + seed, start="2026-11-08", end="2026-12-05",
                         base={"hr": 67, "hrv": 42, "resp": 15.8, "temp": 34.7, "spo2": 96.5, "steps": 3200, "pulse_prob": 0.18})
        sim.variability = {**sim.variability, **variability}
        _, ns, res, flags = _simulate(sim, thr)
        scored = [r for r in res if r["grade"] != "unscored"]
        nights += len(scored)
        watch += sum(r["level"] == 1 for r in scored)
        checkin += sum(r["level"] == 2 for r in scored) + len(flags)
        single += sum(r["grade"] == "single" for r in scored)
        patients_with_checkin += any(r["level"] == 2 for r in scored) or bool(flags)
    return {"simulated_healthy_patients": N_SEEDS, "nights_scored": nights,
            "single_signal_nights_ignored": single, "watch_nights": watch, "checkin_nights": checkin,
            "watch_rate_per_night": round(watch / nights, 4), "checkin_rate_per_night": round(checkin / nights, 4),
            "patients_with_any_false_checkin": patients_with_checkin,
            "note": "Healthy simulated patients with the night-to-night variability measured on our wearer. Real life has more correlated noise (illness-free bad nights, alcohol, travel), so real rates will be higher."}


def detection(variability: dict[str, float], thr: float) -> list[dict[str, Any]]:
    out = []
    for spec in build_sim_patients():
        sim = spec["sim"]
        sim.variability = {**sim.variability, **variability}
        cond = sim.conditions[0]
        onset = cond.onset
        caught = named = named_any = 0
        hours: list[float] = []
        hours_named: list[float] = []
        for seed in range(N_SEEDS):
            sim.seed = 9000 + seed
            _, ns, res, flags = _simulate(sim, thr)
            events = [(n["end_ms"], r["checkin_kind"]) for n, r in zip(ns, res)
                      if r["level"] == 2 and n["end_ms"] > onset.timestamp() * 1000]
            events += [(f["t"], "hemorrhage") for f in flags if f["t"] > onset.timestamp() * 1000]
            if not events:
                continue
            t, kind = min(events)
            caught += 1
            named += kind == cond.name
            hours.append((t / 1000 - onset.timestamp()) / 3600)
            specific = [tt for tt, k in events if k == cond.name]
            if specific:
                named_any += 1
                hours_named.append((min(specific) / 1000 - onset.timestamp()) / 3600)
        hours.sort()
        hours_named.sort()
        out.append({"patient": sim.id, "condition": cond.name, "runs": N_SEEDS, "reached_checkin": caught,
                    "first_checkin_named_the_pattern": named,
                    "a_checkin_named_the_pattern": named_any,
                    "median_hours_from_onset_to_named_checkin": round(hours_named[len(hours_named) // 2], 1) if hours_named else None,
                    "median_hours_from_onset_to_checkin": round(hours[len(hours) // 2], 1) if hours else None,
                    "note": "Same injected trajectory, different random seeds. This measures the engine against our own simulation, not against real patients."})
    return out


def real_counts() -> dict[str, Any]:
    d = config.ARTIFACTS_DIR / "patients"
    tot = {"people": 0, "nights_scored": 0, "quiet": 0, "single_signal_ignored": 0, "held_back_low_confidence": 0,
           "watch": 0, "checkin": 0}
    for f in sorted(d.glob("R-*.json")):
        p = json.loads(f.read_text())
        tot["people"] += 1
        for n in p["nights"]:
            r = n["result"]
            if r["grade"] == "unscored":
                continue
            tot["nights_scored"] += 1
            tot["watch"] += r["level"] == 1
            tot["checkin"] += r["level"] == 2
            tot["held_back_low_confidence"] += bool(r.get("downgraded_from")) and r["level"] == 0
            tot["single_signal_ignored"] += r["grade"] == "single" and not r.get("downgraded_from") and r["level"] == 0
            tot["quiet"] += r["grade"] == "none" and r["level"] == 0
    tot["note"] = ("Real Sensor Bio bands worn by hackathon participants during a hackathon fortnight: short nights, "
                   "late nights and stress are common, so watches here are expected and are not errors.")
    return tot


def main() -> int:
    idx = json.loads((config.ARTIFACTS_DIR / "index.json").read_text())
    variability = {k: v for k, v in (idx.get("simulation_variability") or {}).items() if v > 0}
    thr = pulse_threshold()
    out = {"generated_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
           "healthy_simulated": healthy_rates(variability, thr),
           "simulated_conditions": detection(variability, thr),
           "real_bands": real_counts()}
    (config.ARTIFACTS_DIR / "engine_stats.json").write_text(json.dumps(out, indent=1))
    print(json.dumps(out, indent=1))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
