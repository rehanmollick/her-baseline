"""The false-alarm trade-off, measured: what happens if the multi-signal threshold moves.

    python -m herbaseline.sensitivity

For each threshold setting the whole engine is re-run on the real bands, on healthy simulated
patients and on the four simulated conditions. Writes web/public/artifacts/sensitivity.json, which
the Quiet by design page turns into a dial. Nothing here is hand-entered.
"""
from __future__ import annotations

import datetime as dt
import json
from typing import Any

from . import config, features
from .build import _simulate, prepare_real_nights, pulse_threshold
from .engine import core, levels, patterns, run
from .sim.generator import SimPatient
from .sim.patients import build_sim_patients

GRID = [1.0, 1.25, 1.5, 1.75, 2.0, 2.5]     # "clearly off" threshold in robust sigmas; the app ships 1.5
HEALTHY_SEEDS = 200      # the same 200 healthy simulated patients as stats.py, so the two pages agree
CONDITION_SEEDS = 40


def _set(z_strong: float) -> None:
    z_mild = round(z_strong * (1.0 / 1.5), 3)   # keep the shipped ratio between "slightly" and "clearly"
    for mod in (core, patterns):
        mod.Z_STRONG = z_strong
        mod.Z_MILD = z_mild
    levels.Z_STRONG = z_strong


def _real(ids: list[str]) -> dict[str, int]:
    out = {"nights": 0, "watch": 0, "checkin": 0}
    for pid in ids:
        nights = prepare_real_nights(pid)
        for r in run(nights, "auto"):
            if r["grade"] == "unscored":
                continue
            out["nights"] += 1
            out["watch"] += r["level"] == 1
            out["checkin"] += r["level"] == 2
    return out


def main() -> int:
    idx = json.loads((config.ARTIFACTS_DIR / "index.json").read_text())
    variability = {k: v for k, v in (idx.get("simulation_variability") or {}).items() if v > 0}
    real_ids = [p["id"] for p in idx["patients"] if p["source"] == "real"]
    have_cache = (config.CACHE_DIR / config.WEARER_PSEUDONYM).exists()
    if not have_cache:
        print("no API cache on this machine: keeping the committed sensitivity.json")
        return 0
    thr = pulse_threshold()
    rows: list[dict[str, Any]] = []
    try:
        for z in GRID:
            _set(z)
            row: dict[str, Any] = {"z_clear": z, "shipped": z == 1.5, "real": _real(real_ids)}
            nights = watch = checkin = 0
            for seed in range(HEALTHY_SEEDS):
                sim = SimPatient(id="H", seed=5000 + seed, start="2026-11-08", end="2026-12-05",
                                 base={"hr": 67, "hrv": 42, "resp": 15.8, "temp": 34.7, "spo2": 96.5, "steps": 3200})
                sim.variability = {**sim.variability, **variability}
                _, ns, res, flags = _simulate(sim, thr)
                scored = [r for r in res if r["grade"] != "unscored"]
                nights += len(scored)
                watch += sum(r["level"] == 1 for r in scored)
                checkin += sum(r["level"] == 2 for r in scored) + len(flags)
            row["healthy_simulated"] = {"nights": nights, "watch": watch, "checkin": checkin,
                                        "checkin_rate_per_night": round(checkin / nights, 4)}
            conds = []
            for spec in build_sim_patients():
                sim = spec["sim"]
                sim.variability = {**sim.variability, **variability}
                cond = sim.conditions[0]
                onset_ms = cond.onset.timestamp() * 1000
                hours = []
                for seed in range(CONDITION_SEEDS):
                    sim.seed = 9000 + seed
                    _, ns, res, flags = _simulate(sim, thr)
                    ev = [n["end_ms"] for n, r in zip(ns, res) if r["level"] == 2 and n["end_ms"] > onset_ms]
                    ev += [f["t"] for f in flags if f["t"] > onset_ms]
                    if ev:
                        hours.append((min(ev) - onset_ms) / 3.6e6)
                hours.sort()
                conds.append({"condition": cond.name, "runs": CONDITION_SEEDS, "reached_checkin": len(hours),
                              "median_hours_to_checkin": round(hours[len(hours) // 2], 1) if hours else None})
            row["conditions"] = conds
            rows.append(row)
            print(z, row["real"], row["healthy_simulated"]["checkin_rate_per_night"],
                  [(c["condition"][:4], c["reached_checkin"], c["median_hours_to_checkin"]) for c in conds], flush=True)
    finally:
        _set(1.5)
    out = {"generated_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
           "what": "The 'clearly off' threshold, in robust sigmas of her own baseline. 'Slightly off' scales with it. Everything else is unchanged.",
           "note": "Real nights are hackathon participants. Healthy and condition runs are simulations judged by our own rules: they show the direction of the trade-off, not clinical performance. Pulse-shape and fast intraday triggers do not depend on this threshold.",
           "rows": rows}
    (config.ARTIFACTS_DIR / "sensitivity.json").write_text(json.dumps(out, indent=1))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
