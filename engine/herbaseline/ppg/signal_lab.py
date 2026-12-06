"""The console's Signal tab: our raw-PPG pipeline run for real on the team wearer's Sensor Bio export.

    python -m herbaseline.ppg.signal_lab     ->  web/public/artifacts/signal_lab.json

Nothing new is invented here. Each night goes through band.process_night, the same code that feeds
the pulse-shape drift the engine scores: accelerometer stillness gating, gap-free PPG bursts, beat
detection on green, red and infrared, a beat kept only if it matches its burst's median shape. This
job records what that pipeline did, night by night, plus one 30-second window of raw signal
crossing from movement into stillness, so the gating, the detected beats and the kept beats can be
drawn exactly as computed.

Output (one person, R-01, pseudonymized):
  totals                    samples read, beats detected, beats kept, nights analyzed
  nights[]                  per night: samples, still fraction, bursts, beats per channel, kept
                            fraction, pulse amplitude, red/IR ratio, the IR average beat, shape features,
                            and the same for her other nights (leave-one-out baseline)
  window                    30 s of raw green/red/IR at 50 Hz, accelerometer magnitude, the 5 s
                            motion mask, detected beats per channel and which were kept
"""
from __future__ import annotations

import json
import time

import numpy as np

from .. import config, export
from .. import features as nightly
from . import beats as B
from . import band

OUT = config.ARTIFACTS_DIR / "signal_lab.json"
WINDOW_S = 30
FEATURE_LABELS = {
    "hr_bpm": ("Heart rate", "bpm"), "rise_time_s": ("Rise time", "s"), "rise_frac": ("Rise, share of beat", ""),
    "pw50_s": ("Width at half height", "s"), "pw50_frac": ("Width, share of beat", ""), "area_ratio": ("Diastolic / systolic area", ""),
    "refl_index": ("Reflection index", ""), "dia_delay_s": ("Peak to reflected wave", "s"), "apg_b_a": ("APG b/a", ""), "apg_d_a": ("APG d/a", ""),
}


def _r(v, n=4):
    return None if v is None or not np.isfinite(v) else round(float(v), n)


def _say(m: str) -> None:
    print(f"[signal_lab] {m}", flush=True)


def night_row(res: dict) -> dict:
    n = res["night"]
    per = res["per"]
    row = {"date": n["date"], "start_local": n.get("start_local"), "samples": int(len(res["ppg"])) * 3,
           "still_fraction": _r(res["still_fraction"], 3), "still_bursts": res["n_still_bursts"], "bursts_used": res["n_bursts_used"],
           "channels": {}}
    for c in band.CHANNELS:
        d = per[c]
        row["channels"][c] = {"detected": int(d["n_upstrokes"]), "kept": len(d["beats"]),
                              "kept_fraction": _r(len(d["beats"]) / d["n_upstrokes"], 3) if d["n_upstrokes"] else None,
                              "pulse_pct": _r(float(np.median(d["perf"])), 3) if d["perf"] else None}
    ir = per["ir"]
    row["template"] = [round(float(v), 4) for v in np.mean(ir["templates"], axis=0)] if ir["templates"] else None
    row["features"] = {k: _r(v) for k, v in B.aggregate(ir["beats"]).items()} if ir["beats"] else None
    r = float(np.median(res["r_vals"])) if res["r_vals"] else None
    row["red_ir_ratio"] = _r(r)
    row["relative_oxygen_index"] = _r(band.R_INDEX_A - band.R_INDEX_B * r, 2) if r is not None else None
    return row


def showcase(res: dict) -> dict | None:
    """30 s of raw signal around the first move-to-still transition of the night."""
    n = res["night"]
    onset, wake = int(n["onset_ms"]), int(n["wake_ms"])
    still, _ = band.still_bins(onset, wake)
    bins_per_w = WINDOW_S * 1000 // band.IMU_BIN_MS
    ppg = res["ppg"]
    ts = ppg["ts_ms"].to_numpy()
    for i in range(2, still.size - bins_per_w):
        if not still[i - 1] and still[i : i + 4].all():
            t0 = onset + (i - 2) * band.IMU_BIN_MS
            t1 = t0 + WINDOW_S * 1000
            m = (ts >= t0) & (ts < t1)
            w = ppg[m]
            if len(w) < WINDOW_S * B.FS * 0.95 or np.any(np.diff(w["ts_ms"].to_numpy()) > band.GAP_MS):
                continue
            out = {"t0": int(t0), "fs": B.FS, "channels": {}, "motion": [], "bin_ms": band.IMU_BIN_MS}
            for c, col in (("green", "ppg_green"), ("red", "ppg_red"), ("ir", "ppg_ir")):
                x = w[col].to_numpy(dtype=float)
                y, _sign = B.preprocess(x, B.FS)
                ex = B.extract(y)
                kept = band.clean_beats(x)
                kept_peaks = set(kept["peaks"]) if kept else set()
                out["channels"][c] = {
                    "y": [round(float(v), 4) for v in (y - np.median(y)) / (np.percentile(np.abs(y), 98) or 1)],
                    "peaks": [int(p) for p in ex["peaks"]],
                    "kept": [int(p) for p in ex["peaks"] if any(abs(int(p) - k) <= 2 for k in kept_peaks)],
                }
            for b in range(i - 2, i - 2 + bins_per_w):
                out["motion"].append(0 if still[b] else 1)
            acc = []
            for chunk in export.stream_raw("imu", t0, t1):
                a = chunk[["accX", "accY", "accZ"]].to_numpy(dtype=float)
                mag = np.sqrt((a * a).sum(axis=1))
                tt = chunk["ts_ms"].to_numpy()
                acc += list(zip(((tt - t0) / 1000.0).round(2).tolist(), (mag - np.median(mag)).round(4).tolist()))
            out["accel"] = acc[:: max(1, len(acc) // 600)]
            out["date"] = n["date"]
            return out
    return None


def main() -> int:
    if not export.available():
        _say("the raw export is not on this machine; signal_lab.json left as committed")
        return 0
    t_start = time.time()
    results = []
    for night in nightly.nights_for(config.WEARER_PSEUDONYM):
        t0 = time.time()
        res = band.process_night(night)
        if res is None:
            continue
        results.append(res)
        _say(f"{night['date']}: {len(res['ppg'])} rows, ir kept {len(res['per']['ir']['beats'])}/{res['per']['ir']['n_upstrokes']} ({time.time() - t0:.1f}s)")
    rows = [night_row(r) for r in results]
    # her usual, per night: the average of her other nights (leave-one-out), template and features
    for i, row in enumerate(rows):
        others = [r for j, r in enumerate(rows) if j != i]
        temps = [r["template"] for r in others if r["template"]]
        row["baseline_template"] = [round(float(v), 4) for v in np.mean(temps, axis=0)] if temps else None
        feats = [r["features"] for r in others if r["features"]]
        row["baseline_features"] = {k: _r(float(np.median([f[k] for f in feats if f.get(k) is not None]))) for k in B.FEATURES} if feats else None
    window = None
    for res in results:
        window = showcase(res)
        if window:
            break
    det = sum(r["channels"][c]["detected"] for r in rows for c in r["channels"])
    kept = sum(r["channels"][c]["kept"] for r in rows for c in r["channels"])
    out = {
        "person": config.WEARER_PSEUDONYM,
        "source": "Sensor Bio raw export: PPG green, red, infrared at 50 Hz; accelerometer",
        "totals": {"nights_analyzed": len(rows), "samples": int(sum(r["samples"] for r in rows)), "beats_detected": int(det), "beats_kept": int(kept),
                   "seconds": round(time.time() - t_start, 1)},
        "gating": {"accelerometer_bin_s": band.IMU_BIN_MS / 1000, "still_sd_g": band.STILL_STD_G, "template_corr": band.TEMPLATE_CORR,
                   "period_tolerance": band.PERIOD_TOL, "burst_s": [band.BURST_MIN_S, band.BURST_MAX_S]},
        "feature_labels": FEATURE_LABELS,
        "oxygen_index_note": f"Relative only: {band.R_INDEX_A} - {band.R_INDEX_B} x R, a textbook line not calibrated for this sensor. Not SpO2.",
        "nights": rows,
        "window": window,
    }
    OUT.write_text(json.dumps(out, separators=(",", ":")))
    _say(f"wrote {OUT} ({len(rows)} nights, {out['totals']['samples']:,} samples, {time.time() - t_start:.0f}s)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
