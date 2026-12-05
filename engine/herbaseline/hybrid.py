"""Semi-synthetic detection test: a known change injected onto real nights.

    python -m herbaseline.hybrid

Simulated patients have simulated noise. Here the noise is real: for every real band and every
possible run of three consecutive nights, the infection pattern's changes (heart rate up, breathing up,
HRV down, oxygen slightly down, skin temperature up where the band has it) are added to that band's
own real nights at a chosen size, and the unchanged engine is run. The second injected night is
where S-01 reaches her check-in, so the question is: at this size, on real noise, how often does the
engine get there? Sweeping the size gives the smallest change it reliably catches.

Trials where the real nights already raised a check-in are left out, so nothing pre-existing is
counted as a catch. Writes web/public/artifacts/hybrid_detection.json.
"""
from __future__ import annotations

import copy
import datetime as dt
import json
from typing import Any

from . import config
from .build import prepare_real_nights
from .engine import run
from .sim.generator import load_shape, shape_value

# full-size changes: the same ones the simulated infection patient reaches at full severity
FULL = {"hr": 12.0, "resp": 2.4, "hrv_frac": -0.38, "spo2": -0.6, "temp": 1.15}
SCALES = [0.0, 0.15, 0.25, 0.35, 0.5, 0.75, 1.0]
NIGHT_HOURS = (21.0, 45.0, 69.0)      # hours since onset at the three injected nights (as for S-01)
MIN_HISTORY = 6


def _severity() -> dict[str, tuple[float, ...]]:
    shp = load_shape("sepsis_shape")
    out = {}
    for sig in ("hr", "resp", "temp"):
        if shp and sig in shp.get("signals", {}):
            out[sig] = tuple(shape_value(shp["signals"][sig], h, shp.get("span_hours", 48)) for h in NIGHT_HOURS)
        else:
            out[sig] = (0.4, 0.9, 1.0)
    out["hrv_frac"] = out["hr"]
    out["spo2"] = out["hr"]
    return out


def inject(nights: list[dict[str, Any]], k: int, scale: float, sev: dict[str, tuple[float, ...]]) -> list[dict[str, Any]]:
    out = copy.deepcopy(nights)
    for j, n in enumerate(out[k: k + 3]):
        if n.get("hr") is not None:
            n["hr"] += scale * FULL["hr"] * sev["hr"][j]
        if n.get("resp") is not None:
            n["resp"] += scale * FULL["resp"] * sev["resp"][j]
        if n.get("hrv") is not None:
            n["hrv"] *= 1 + scale * FULL["hrv_frac"] * sev["hrv_frac"][j]
        if n.get("spo2") is not None:
            n["spo2"] += scale * FULL["spo2"] * sev["spo2"][j]
        if n.get("temp") is not None:
            n["temp"] += scale * FULL["temp"] * sev["temp"][j]
    return out


def wilson(k: int, n: int) -> list[float] | None:
    """95% Wilson interval for k of n, as percentages."""
    if not n:
        return None
    z = 1.96
    ph = k / n
    den = 1 + z * z / n
    mid = (ph + z * z / (2 * n)) / den
    half = z * ((ph * (1 - ph) / n + z * z / (4 * n * n)) ** 0.5) / den
    return [round(100 * max(0.0, mid - half)), round(100 * min(1.0, mid + half))]


def main() -> int:
    if not (config.CACHE_DIR / config.WEARER_PSEUDONYM).exists():
        print("no API cache on this machine: keeping the committed hybrid_detection.json")
        return 0
    idx = json.loads((config.ARTIFACTS_DIR / "index.json").read_text())
    ids = [p["id"] for p in idx["patients"] if p["source"] == "real"]
    sev = _severity()
    bands = {pid: prepare_real_nights(pid) for pid in ids}
    base = {pid: run(n, "auto") for pid, n in bands.items()}
    rows = []
    miss_example = None
    for scale in SCALES:
        trials = watch1 = checkin2 = checkin3 = 0
        any_trials = any_new = 0
        per_band = {}
        for pid, nights in bands.items():
            b_tr = b_hit = 0
            for k in range(MIN_HISTORY, len(nights) - 2):
                # any three consecutive nights, clean or not: count a catch only when the injection
                # produced a check-in that the real nights did not already have
                had = any(base[pid][j]["level"] >= 2 for j in (k, k + 1, k + 2))
                if not had:
                    res_any = run(inject(nights, k, scale, sev), "auto")
                    any_trials += 1
                    any_new += any(res_any[j]["level"] >= 2 for j in (k, k + 1, k + 2))
                # skip positions where the real nights were already flagged around the injection
                if any(base[pid][j]["level"] >= 1 for j in (k, k + 1, k + 2)) or base[pid][k - 1]["level"] >= 2:
                    continue
                res = run(inject(nights, k, scale, sev), "auto")
                trials += 1
                b_tr += 1
                watch1 += res[k]["level"] >= 1
                if scale == 0.5 and miss_example is None and not any(res[j]["level"] >= 2 for j in (k, k + 1, k + 2)):
                    # one run the engine missed, kept as an example: what it saw on each injected night
                    miss_example = {"band": pid, "scale": scale, "nights": [
                        {"night": j - k + 1, "date": nights[j]["date"], "level": res[j]["level"], "grade": res[j]["grade"],
                         "headline": res[j]["headline"], "detail": res[j]["detail"], "reason": res[j]["level_reason"],
                         "confidence": res[j]["confidence"]["label"]} for j in (k, k + 1, k + 2)]}
                hit2 = res[k + 1]["level"] >= 2
                hit = hit2 or res[k + 2]["level"] >= 2
                checkin2 += hit2
                checkin3 += hit
                b_hit += hit
            per_band[pid] = {"trials": b_tr, "checkin_by_night_3": b_hit}
        s2 = {k: round(scale * FULL[k] * sev[k][2], 2) for k in ("hr", "resp", "temp", "spo2")}
        s2["hrv_pct"] = round(100 * scale * FULL["hrv_frac"] * sev["hrv_frac"][2])
        rows.append({"scale": scale, "trials": trials, "watch_on_night_1": watch1, "checkin_by_night_2": checkin2,
                     "checkin_by_night_3": checkin3,
                     "checkin_rate_by_night_3": round(checkin3 / trials, 3) if trials else None,
                     "interval_95_by_night_3_pct": wilson(checkin3, trials),
                     "any_three_nights": {"trials": any_trials, "checkin_by_night_3": any_new,
                                          "interval_95_pct": wilson(any_new, any_trials)},
                     "change_at_peak": s2, "per_band": per_band})
        print(scale, trials, "watch n1", watch1, "by n2", checkin2, "by n3", checkin3, "| any-3:", any_new, "of", any_trials, flush=True)
    out = {
        "generated_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "what": "The infection pattern's changes added to real nights from the real bands, at different sizes, then scored by the unchanged engine.",
        "bands": len(bands), "full_size": FULL, "night_hours_since_onset": list(NIGHT_HOURS),
        "share_of_peak_on_each_night": {k: [round(x, 2) for x in v] for k, v in sev.items()},
        "rows": rows,
        "missed_example": miss_example,
        "note": ("Real noise, injected change. The 0% row is the same runs with nothing added. 'Clean' runs are three nights with no flag of their own, which is the easiest background and is why the 0% row is empty by construction; runs from the same band overlap, so they are not independent and the intervals are optimistic; 'any three nights' includes nights that were already a watch. Skin temperature is only injected on the band that has it (the team wearer); "
                 "the other bands are caught on heart rate, HRV, breathing and oxygen alone. The wearers are hackathon "
                 "volunteers, not postpartum patients, and the injected change follows our own infection pattern, so this "
                 "measures how big a change the engine needs on real night-to-night noise, not clinical sensitivity."),
    }
    (config.ARTIFACTS_DIR / "hybrid_detection.json").write_text(json.dumps(out, indent=1))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
