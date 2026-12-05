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


AMP_FLOOR_SHARE = 0.4      # a burst's IR pulse must be at least this share of the person's own median pulse size
TRUST_MIN_SHARE = 0.5      # a night is trusted when at least half of its still bursts are trusted


def _channel(x: np.ndarray) -> tuple[float | None, float | None]:
    """Heart rate and pulse size (AC/DC, percent) for one wavelength of one burst, or (None, None)."""
    if not np.isfinite(x).all() or np.ptp(x) == 0:
        return None, None
    cb = BD.clean_beats(x)
    if not cb or len(cb["beats"]) < MIN_BEATS:
        return None, None
    dc = float(np.mean(x))
    amp = 100.0 * float(np.median(cb["amps"])) / dc if cb["amps"] and dc > 0 else None
    return float(np.median([b["hr_bpm"] for b in cb["beats"]])), amp


def _pick(items: list, k: int) -> list:
    if len(items) <= k:
        return items
    idx = np.unique(np.round(np.linspace(0, len(items) - 1, k)).astype(int))
    return [items[i] for i in idx]


def night_bursts(night: dict) -> dict | None:
    """Every checked burst of one night with per-wavelength heart rate, the IR pulse size and its time."""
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
    out: dict = {"date": night["date"], "available": {g: len(v) for g, v in groups.items()}, "bursts": []}
    for g, items in groups.items():
        for a, b in _pick(items, MAX_PER_GROUP):
            w = ppg.iloc[a:b]
            hrs, amps = {}, {}
            for name, col in COLS.items():
                hrs[name], amps[name] = _channel(w[col].to_numpy(dtype=float))
            found = [n for n in COLS if hrs[n] is not None]
            status, odd = "agree", None
            if len(found) < 3:
                status = "no_beats"
                odd = [n for n in COLS if hrs[n] is None]
            else:
                vals = [hrs[n] for n in COLS]
                if max(vals) - min(vals) > AGREE_BPM:
                    status = "differ"
                    med = float(np.median(vals))
                    odd = [max(COLS, key=lambda n: abs(hrs[n] - med))]
            out["bursts"].append({"group": g, "t": int((ts[a] + ts[b - 1]) // 2), "status": status, "odd": odd,
                                  "hr_ir": hrs["ir"], "amp_ir": amps["ir"],
                                  "spread": (max(hrs[n] for n in found) - min(hrs[n] for n in found)) if len(found) == 3 else None})
    return out


def _api_hr_series() -> list[tuple[int, float]]:
    f = config.CACHE_DIR / config.WEARER_PSEUDONYM / "biometrics" / "all.json"
    if not f.exists():
        return []
    return sorted((int(r["timestamp"]), float(r["bpm"])) for r in json.loads(f.read_text()).get("data", []) if r.get("bpm"))


def _nearest(series: list[tuple[int, float]], t: int, within_ms: int = 150_000) -> float | None:
    if not series:
        return None
    import bisect
    i = bisect.bisect_left(series, (t, 0.0))
    best = None
    for j in (i - 1, i):
        if 0 <= j < len(series) and abs(series[j][0] - t) <= within_ms:
            if best is None or abs(series[j][0] - t) < abs(best[0] - t):
                best = series[j]
    return best[1] if best else None


def _group(bs: list[dict]) -> dict:
    n = len(bs)
    agree = sum(b["status"] == "agree" for b in bs)
    odd: dict[str, int] = {}
    for b in bs:
        for o in b["odd"] or []:
            key = ("missing_" if b["status"] == "no_beats" else "outlier_") + o
            odd[key] = odd.get(key, 0) + 1
    spreads = [b["spread"] for b in bs if b["spread"] is not None]
    return {"bursts_checked": n, "all_three_found_beats": sum(b["status"] != "no_beats" for b in bs),
            "all_three_agree": agree, "rates_differ": sum(b["status"] == "differ" for b in bs),
            "a_wavelength_found_no_beats": sum(b["status"] == "no_beats" for b in bs),
            "agree_share": round(agree / n, 3) if n else None,
            "median_spread_bpm": round(float(np.median(spreads)), 2) if spreads else None, "odd_one_out": odd}


def run() -> int:
    if not export.available():
        print("raw export not found: keeping the committed wavelength_agreement.json")
        return 0
    nights = [n for n in features.nights_for(config.WEARER_PSEUDONYM) if n["date"] <= "2026-12-01"]
    per_night = []
    t0 = time.time()
    for n in nights:
        r = night_bursts(n)
        if r:
            r["api_hr"] = n.get("hr")
            per_night.append(r)
            print(f"  {r['date']}: {len(r['bursts'])} bursts checked ({time.time() - t0:.0f}s)", flush=True)
    # the person's own usual pulse size: median IR pulse over all still bursts that found beats
    amps = [b["amp_ir"] for r in per_night for b in r["bursts"] if b["group"] == "still" and b["amp_ir"]]
    amp_median = float(np.median(amps))
    floor = AMP_FLOOR_SHARE * amp_median
    api = _api_hr_series()
    rows, err_agree, err_other = [], [], []
    still_all = [b for r in per_night for b in r["bursts"] if b["group"] == "still"]
    for r in per_night:
        still = [b for b in r["bursts"] if b["group"] == "still"]
        moving = [b for b in r["bursts"] if b["group"] == "moving"]
        for b in still:
            b["trusted"] = b["status"] == "agree" and (b["amp_ir"] or 0) >= floor
            ref = _nearest(api, b["t"])
            if ref is not None and b["hr_ir"] is not None:
                (err_agree if b["status"] == "agree" else err_other).append(abs(b["hr_ir"] - ref))
        trusted = [b for b in still if b["trusted"]]
        hr_all = [b["hr_ir"] for b in still if b["hr_ir"] is not None]
        hr_tr = [b["hr_ir"] for b in trusted]
        amp_n = [b["amp_ir"] for b in still if b["amp_ir"]]
        share = len(trusted) / len(still) if still else 0.0
        row = {"date": r["date"], "still": _group(still), "moving": _group(moving),
               "median_pulse_pct": round(float(np.median(amp_n)), 3) if amp_n else None,
               "weak_pulse_bursts": sum(b["status"] == "agree" and (b["amp_ir"] or 0) < floor for b in still),
               "trusted_bursts": len(trusted), "trusted_share": round(share, 3),
               "trusted_night": share >= TRUST_MIN_SHARE,
               "weak_pulse_night": bool(amp_n) and float(np.median(amp_n)) < floor,
               "hr_all_bursts": round(float(np.median(hr_all)), 2) if hr_all else None,
               "hr_trusted_bursts": round(float(np.median(hr_tr)), 2) if hr_tr else None,
               "api_sleeping_hr": round(r["api_hr"], 2) if r.get("api_hr") else None}
        rows.append(row)
    def total(g: str) -> dict:
        return _group([b for r in per_night for b in r["bursts"] if b["group"] == g])
    untrusted = [r["date"] for r in rows if not r["trusted_night"]]
    out = {
        "generated_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "person": config.WEARER_PSEUDONYM, "agree_within_bpm": AGREE_BPM, "min_clean_beats": MIN_BEATS,
        "max_bursts_per_group_per_night": MAX_PER_GROUP,
        "method": ["Overnight bursts of raw PPG where green, red and infrared are all recording",
                   "Each wavelength goes through the same band-pass, beat segmentation and beat-shape step on its own",
                   f"A wavelength counts if it finds at least {MIN_BEATS} clean beats; its heart rate is the median over those beats",
                   f"The burst agrees when all three wavelengths found beats and their heart rates are within {AGREE_BPM:.0f} bpm",
                   "Still: every 5 s accelerometer bin in the burst is still. Moving: at most half of them are",
                   f"Trusted burst: the three wavelengths agree AND the infrared pulse is at least {int(AMP_FLOOR_SHARE * 100)}% of this person's own median pulse size",
                   f"Trusted night: at least {int(TRUST_MIN_SHARE * 100)}% of its still bursts are trusted"],
        "summary": {"still": total("still"), "moving": total("moving")},
        "trust_rule": {"amp_floor_share_of_own_median": AMP_FLOOR_SHARE, "own_median_pulse_pct": round(amp_median, 3),
                       "amp_floor_pct": round(floor, 3), "night_min_trusted_share": TRUST_MIN_SHARE,
                       "untrusted_nights": untrusted,
                       "agreement_alone_would_flag": [r["date"] for r in rows if (r["still"]["agree_share"] or 0) < TRUST_MIN_SHARE]},
        "against_api_same_minute": {
            "agreeing_bursts": {"n": len(err_agree), "median_abs_diff_bpm": round(float(np.median(err_agree)), 2) if err_agree else None},
            "other_bursts_with_an_ir_rate": {"n": len(err_other), "median_abs_diff_bpm": round(float(np.median(err_other)), 2) if err_other else None},
            "bursts_with_no_infrared_rate_or_no_api_sample": len(still_all) - len(err_agree) - len(err_other),
            "note": "Burst heart rate (infrared) against the nearest /v1/biometrics heart rate within 2.5 minutes. Still bursts only. Bursts where infrared found no beats, or with no API sample nearby, are in neither group, so the second figure flatters the failures. Agreement is necessary, not sufficient: wavelengths can agree on a wrong rate."},
        "nights": rows,
        "note": "Real band data from the team wearer, one person. Agreement and pulse size are checks on signal quality, not on the wearer's health.",
    }
    OUT.write_text(json.dumps(out, indent=1))
    # per-burst record of each night, for replaying a night as it arrived
    replay = {"generated_at": out["generated_at"], "person": config.WEARER_PSEUDONYM,
              "pulse_floor_pct": round(floor, 3), "own_median_pulse_pct": round(amp_median, 3),
              "note": "Every checked burst of raw PPG for each night: when it was recorded, whether the wrist was still, whether the three wavelengths agreed, its infrared pulse size and heart rate, and the nearest /v1/biometrics heart rate.",
              "nights": {}}
    night_by_date = {n["date"]: n for n in nights}
    for r in per_night:
        n = night_by_date[r["date"]]
        bs = []
        for b in sorted(r["bursts"], key=lambda b: b["t"]):
            ref = _nearest(api, b["t"])
            bs.append({"t": b["t"], "still": b["group"] == "still", "status": b["status"], "odd": b["odd"],
                       "trusted": bool(b.get("trusted")), "hr": round(b["hr_ir"], 1) if b["hr_ir"] is not None else None,
                       "pulse_pct": round(b["amp_ir"], 3) if b["amp_ir"] else None,
                       "api_hr": round(ref, 1) if ref is not None else None})
        replay["nights"][r["date"]] = {"onset_ms": int(n["onset_ms"]), "wake_ms": int(n["wake_ms"]), "bursts": bs}
    (config.ARTIFACTS_DIR / "night_replay.json").write_text(json.dumps(replay, separators=(",", ":")))
    for r in rows:
        print(f"  {r['date']} agree {r['still']['all_three_agree']}/{r['still']['bursts_checked']} pulse {r['median_pulse_pct']}% trusted {r['trusted_bursts']} "
              f"{'TRUSTED' if r['trusted_night'] else 'UNTRUSTED'}  hr all {r['hr_all_bursts']} trusted {r['hr_trusted_bursts']} api {r['api_sleeping_hr']}")
    print("still:", out["summary"]["still"])
    print("moving:", out["summary"]["moving"])
    print("trust:", out["trust_rule"], out["against_api_same_minute"])
    return 0


if __name__ == "__main__":
    raise SystemExit(run())
