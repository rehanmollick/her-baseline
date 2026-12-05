"""Wavelength agreement: do green, red and infrared tell the same heart rate?

    python -m herbaseline.ppg.agreement

The band records three wavelengths overnight. Each burst of raw PPG is run through the same beat
pipeline three times, once per wavelength, giving three independent heart rates. When all three
agree to within 2 bpm the pulse is real; when they split, or one wavelength finds no clean beats,
it is motion or a loose band. A single-wavelength wearable cannot make this check.

To show the check means something, it is computed separately for bursts where the accelerometer
says the wrist is still and for bursts where it is moving. Writes web/public/artifacts/wavelength_agreement.json.
"""
from __future__ import annotations

import datetime as dt
import json
import time

import numpy as np

from .. import config, export, features
from . import band as BD
from . import beats as B

OUT = config.ARTIFACTS_DIR / "wavelength_agreement.json"
COLS = {"green": "ppg_green", "red": "ppg_red", "ir": "ppg_ir"}
AGREE_BPM = 2.0
MIN_BEATS = 5
MAX_PER_GROUP = 40


def _hr(x: np.ndarray) -> float | None:
    if not np.isfinite(x).all() or np.ptp(x) == 0:
        return None
    cb = BD.clean_beats(x)
    if not cb or len(cb["beats"]) < MIN_BEATS:
        return None
    return float(np.median([b["hr_bpm"] for b in cb["beats"]]))


def _pick(items: list, k: int) -> list:
    if len(items) <= k:
        return items
    idx = np.unique(np.round(np.linspace(0, len(items) - 1, k)).astype(int))
    return [items[i] for i in idx]


def night_agreement(night: dict) -> dict | None:
    onset, wake = int(night["onset_ms"]), int(night["wake_ms"])
    ppg = BD.load_ppg(onset, wake)
    if ppg is None or len(ppg) < BD.BURST_MIN_S * B.FS:
        return None
    still, rows = BD.still_bins(onset, wake)
    if rows == 0:
        return None
    ts = ppg["ts_ms"].to_numpy()
    groups: dict[str, list] = {"still": [], "moving": []}
    for a, b in BD.bursts(ts):
        w = ppg.iloc[a:b]
        if not all(np.isfinite(w[c].to_numpy(dtype=float)).all() for c in COLS.values()):
            continue   # all three wavelengths must be on
        b0, b1 = int((ts[a] - onset) // BD.IMU_BIN_MS), int((ts[b - 1] - onset) // BD.IMU_BIN_MS)
        if b0 < 0 or b1 >= still.size:
            continue
        frac = float(still[b0:b1 + 1].mean())
        if frac == 1.0:
            groups["still"].append((a, b))
        elif frac <= 0.5:
            groups["moving"].append((a, b))
    out: dict = {"date": night["date"]}
    for g, items in groups.items():
        total = usable = agree = 0
        spreads = []
        for a, b in _pick(items, MAX_PER_GROUP):
            w = ppg.iloc[a:b]
            hrs = [_hr(w[c].to_numpy(dtype=float)) for c in COLS.values()]
            total += 1
            if any(h is None for h in hrs):
                continue
            usable += 1
            spread = max(hrs) - min(hrs)
            spreads.append(spread)
            agree += spread <= AGREE_BPM
        out[g] = {"bursts_available": len(items), "bursts_checked": total, "all_three_found_beats": usable,
                  "all_three_agree": agree, "agree_share": round(agree / total, 3) if total else None,
                  "median_spread_bpm": round(float(np.median(spreads)), 2) if spreads else None}
    return out


def run() -> int:
    if not export.available():
        print("raw export not found: keeping the committed wavelength_agreement.json")
        return 0
    nights = [n for n in features.nights_for(config.WEARER_PSEUDONYM) if n["date"] <= "2026-12-01"]
    rows = []
    t0 = time.time()
    for n in nights:
        r = night_agreement(n)
        if r:
            rows.append(r)
            print(f"  {r['date']}: still {r['still']['all_three_agree']}/{r['still']['bursts_checked']}  "
                  f"moving {r['moving']['all_three_agree']}/{r['moving']['bursts_checked']}  ({time.time() - t0:.0f}s)", flush=True)
    def tot(g: str, k: str) -> int:
        return sum(r[g][k] for r in rows)
    summary = {g: {"bursts_checked": tot(g, "bursts_checked"), "all_three_found_beats": tot(g, "all_three_found_beats"),
                   "all_three_agree": tot(g, "all_three_agree"),
                   "agree_share": round(tot(g, "all_three_agree") / tot(g, "bursts_checked"), 3) if tot(g, "bursts_checked") else None}
               for g in ("still", "moving")}
    out = {
        "generated_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "person": config.WEARER_PSEUDONYM, "agree_within_bpm": AGREE_BPM, "min_clean_beats": MIN_BEATS,
        "method": ["Overnight bursts of raw PPG where green, red and infrared are all recording",
                   "Each wavelength goes through the same band-pass, beat segmentation and beat-shape step on its own",
                   f"A wavelength counts if it finds at least {MIN_BEATS} clean beats; its heart rate is the median over those beats",
                   f"The burst agrees when all three wavelengths found beats and their heart rates are within {AGREE_BPM:.0f} bpm",
                   "Still: every 5 s accelerometer bin in the burst is still. Moving: at most half of them are"],
        "summary": summary, "nights": rows,
        "note": "Real band data from the team wearer, one person. Agreement is a check on signal quality, not on the wearer's health.",
    }
    OUT.write_text(json.dumps(out, indent=1))
    print("summary:", summary)
    return 0


if __name__ == "__main__":
    raise SystemExit(run())
