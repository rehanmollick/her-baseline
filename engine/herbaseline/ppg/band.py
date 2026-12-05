"""Apply the pulse-shape screen to the band's overnight PPG (Sensor Bio raw export, 50 Hz).

    python -m herbaseline.ppg.band

For every night with raw data: find periods where the wrist was still (accelerometer), take a spread
of PPG bursts from those periods, run exactly the same beat feature extraction used for training,
run the shipped model, and write

    web/public/artifacts/pulse_model.json   -> "band_application"
    web/public/artifacts/ppg_snippets.json  -> raw snippets and beat templates for the viewer

Also per night: red/IR ratio of ratios (an uncalibrated relative oxygen index, not SpO2) and the
pulse amplitude (AC/DC). Nothing here is tuned on the wearer: the model, threshold and
out-of-distribution guard all come from training.
"""
from __future__ import annotations

import json
import sys
import time
from datetime import datetime, timedelta, timezone

import numpy as np

from .. import config, export
from . import MODEL_PATH, load_model, screen
from . import beats as B

CARD_PATH = config.ARTIFACTS_DIR / "pulse_model.json"
SNIPPETS_PATH = config.ARTIFACTS_DIR / "ppg_snippets.json"
PSEUDONYM = config.WEARER_PSEUDONYM

IMU_BIN_MS = 5_000
STILL_STD_G = 0.006        # largest per-axis accelerometer SD in a 5 s bin that still counts as "still"
GAP_MS = 100               # a gap longer than this splits the PPG into separate bursts
BURST_MAX_S, BURST_MIN_S = 60.0, 20.0
MAX_BURSTS = 30            # per night, spread evenly across the sleep window
EDGE_S = 1.0               # ignore beats this close to a burst edge (filter settling)
TEMPLATE_CORR = 0.9        # a clean beat matches the burst's median beat shape at least this well
PERIOD_TOL = 0.25          # and its duration is within this fraction of the burst's median
CHANNELS = {"green": "ppg_green", "ir": "ppg_ir"}
SNIPPET_DATES = {"2026-11-26": "a few drinks the evening before", "2026-11-29": "hard day, late workout",
                 "2026-11-27": "typical night",
                 "2026-12-01": "weak pulse: band probably loose"}
SNIPPET_S = 12.0
R_INDEX_A, R_INDEX_B = 110.0, 25.0   # textbook linear form; NOT calibrated for this sensor


def _say(msg: str) -> None:
    print(f"[ppg.band] {msg}", flush=True)


def _r(v, n: int = 3):
    return None if v is None or not np.isfinite(v) else round(float(v), n)


def still_bins(onset_ms: int, wake_ms: int) -> tuple[np.ndarray, int]:
    """Boolean per 5 s bin: accelerometer SD on every axis below the limit. Streams the IMU file."""
    n_bins = int((wake_ms - onset_ms) // IMU_BIN_MS) + 1
    cnt = np.zeros(n_bins)
    s1 = np.zeros((n_bins, 3))
    s2 = np.zeros((n_bins, 3))
    rows = 0
    for chunk in export.stream_raw("imu", onset_ms, wake_ms):
        b = ((chunk["ts_ms"].to_numpy() - onset_ms) // IMU_BIN_MS).astype(int)
        a = chunk[["accX", "accY", "accZ"]].to_numpy(dtype=float)
        ok = np.isfinite(a).all(axis=1) & (b >= 0) & (b < n_bins)
        b, a = b[ok], a[ok]
        rows += int(ok.sum())
        np.add.at(cnt, b, 1)
        np.add.at(s1, b, a)
        np.add.at(s2, b, a * a)
    with np.errstate(invalid="ignore", divide="ignore"):
        var = s2 / cnt[:, None] - (s1 / cnt[:, None]) ** 2
    sd = np.sqrt(np.clip(var, 0, None)).max(axis=1)
    enough = cnt >= 0.8 * IMU_BIN_MS / 20.0
    return enough & (sd < STILL_STD_G), rows


def load_ppg(onset_ms: int, wake_ms: int):
    import pandas as pd
    parts = list(export.stream_raw("ppg", onset_ms, wake_ms))
    return pd.concat(parts, ignore_index=True) if parts else None


def bursts(ts: np.ndarray) -> list[tuple[int, int]]:
    """Index ranges [i0, i1) of gap-free PPG, cut into pieces of at most BURST_MAX_S."""
    if ts.size == 0:
        return []
    brk = np.nonzero(np.diff(ts) > GAP_MS)[0] + 1
    starts, ends = np.r_[0, brk], np.r_[brk, ts.size]
    step = int(BURST_MAX_S * B.FS)
    out = []
    for s, e in zip(starts, ends):
        for a in range(int(s), int(e), step):
            b = min(a + step, int(e))
            if (b - a) >= BURST_MIN_S * B.FS:
                out.append((a, b))
    return out


def clean_beats(x: np.ndarray) -> dict | None:
    """Same extraction as training, then keep only beats that match the burst's own median shape."""
    if not np.isfinite(x).all() or np.ptp(x) == 0:
        return None
    y, sign = B.preprocess(x, B.FS)
    res = B.extract(y)
    n_up = len(res["feet"])
    edge = int(EDGE_S * B.FS)
    idx = [i for i, (f, t) in enumerate(zip(res["beat_feet"], res["templates"]))
           if t is not None and f >= edge and f <= y.size - edge - int(B.MAX_BEAT_S * B.FS) // 2]
    out = {"y": y, "sign": sign, "n_upstrokes": n_up, "beats": [], "templates": [], "feet": [], "peaks": [], "amps": []}
    if len(idx) < 5:
        return out
    T = np.array([res["templates"][i] for i in idx])
    med = np.median(T, axis=0)
    dur = np.array([60.0 / res["beats"][i]["hr_bpm"] for i in idx])
    med_dur = np.median(dur)
    for j, i in enumerate(idx):
        c = np.corrcoef(T[j], med)[0, 1]
        if c >= TEMPLATE_CORR and abs(dur[j] - med_dur) <= PERIOD_TOL * med_dur:
            f, p = res["beat_feet"][i], res["beat_peaks"][i]
            out["beats"].append(res["beats"][i])
            out["templates"].append(T[j])
            out["feet"].append(f)
            out["peaks"].append(p)
            out["amps"].append(float(y[p] - y[f]))
    return out


def process_night(night: dict) -> dict | None:
    onset, wake = int(night["onset_ms"]), int(night["wake_ms"])
    ppg = load_ppg(onset, wake)
    if ppg is None or len(ppg) < BURST_MIN_S * B.FS:
        return None
    still, imu_rows = still_bins(onset, wake)
    if imu_rows == 0:
        return None
    ts = ppg["ts_ms"].to_numpy()
    cand = []
    for a, b in bursts(ts):
        b0, b1 = int((ts[a] - onset) // IMU_BIN_MS), int((ts[b - 1] - onset) // IMU_BIN_MS)
        if b0 >= 0 and b1 < still.size and still[b0:b1 + 1].all():
            cand.append((a, b))
    n_still = len(cand)
    if n_still > MAX_BURSTS:
        pick = np.unique(np.round(np.linspace(0, n_still - 1, MAX_BURSTS)).astype(int))
        cand = [cand[i] for i in pick]

    per = {c: {"beats": [], "templates": [], "n_upstrokes": 0, "perf": [], "bursts": []} for c in CHANNELS}
    r_vals = []
    for a, b in cand:
        w = ppg.iloc[a:b]
        got = {}
        for c, col in CHANNELS.items():
            x = w[col].to_numpy(dtype=float)
            cb = clean_beats(x)
            if cb is None:
                continue
            got[c] = cb
            d = per[c]
            d["n_upstrokes"] += cb["n_upstrokes"]
            d["beats"] += cb["beats"]
            d["templates"] += cb["templates"]
            dc = float(np.mean(x))
            if cb["amps"] and dc > 0:
                d["perf"].append(100.0 * float(np.median(cb["amps"])) / dc)
            d["bursts"].append({"a": a, "b": b, "n_clean": len(cb["beats"]),
                                "frac": len(cb["beats"]) / max(1, cb["n_upstrokes"]), "cb": cb})
        # ratio of ratios, only where the IR pulse is clean
        ir = got.get("ir")
        red = w["ppg_red"].to_numpy(dtype=float)
        irx = w["ppg_ir"].to_numpy(dtype=float)
        if ir and len(ir["beats"]) >= 10 and len(ir["beats"]) >= 0.8 * ir["n_upstrokes"] and np.isfinite(red).all():
            e = int(EDGE_S * B.FS)
            ac_red = float(np.std(B.bandpass(red)[e:-e]))
            ac_ir = float(np.std(ir["y"][e:-e]))
            if ac_ir > 0 and red.mean() > 0 and irx.mean() > 0:
                r_vals.append((ac_red / red.mean()) / (ac_ir / irx.mean()))
    out = {"night": night, "ppg": ppg, "n_still_bursts": n_still, "n_bursts_used": len(cand),
           "still_fraction": float(still.mean()), "per": per, "r_vals": r_vals}
    return out


def _local(ms: int, tz_min: int) -> str:
    return (datetime.fromtimestamp(ms / 1000, tz=timezone.utc) + timedelta(minutes=tz_min)).strftime("%Y-%m-%dT%H:%M:%S")


def _snippet(res: dict, channel: str) -> dict | None:
    """About 12 s from a burst whose pulse size is typical for that night (the one closest to the
    night's median), with beat marks, for the waveform viewer. Typical, not the cleanest: a weak-pulse
    night should look weak."""
    bl = [b for b in res["per"][channel]["bursts"] if b["n_clean"] >= 8 and (b["b"] - b["a"]) >= (SNIPPET_S + 6) * B.FS]
    if not bl:
        return None
    def perf(b: dict) -> float:
        x = res["ppg"].iloc[b["a"]:b["b"]][CHANNELS[channel]].to_numpy(dtype=float)
        dc = float(np.mean(x))
        return 100.0 * float(np.median(b["cb"]["amps"])) / dc if b["cb"]["amps"] and dc > 0 else 0.0
    perfs = [perf(b) for b in bl]
    med = float(np.median(perfs))
    best = min(zip(bl, perfs), key=lambda bp: (abs(bp[1] - med), bp[0]["a"]))[0]
    n = int(SNIPPET_S * B.FS)
    off = int(3 * B.FS)
    w = res["ppg"].iloc[best["a"] + off: best["a"] + off + n]
    cb = best["cb"]
    y = cb["y"][off:off + n]
    feet = [f - off for f in cb["feet"] if off <= f < off + n]
    peaks = [p - off for p in cb["peaks"] if off <= p < off + n]
    hr = [b["hr_bpm"] for b, f in zip(cb["beats"], cb["feet"]) if off <= f < off + n]
    night = res["night"]
    snip = {
        "date": night["date"], "note": SNIPPET_DATES.get(night["date"]),
        "start_local": _local(int(w["ts_ms"].iloc[0]), int(night.get("tz_offset_min") or 0)),
        "fs": int(B.FS), "channel": channel,
        "raw": [int(round(v)) for v in w[CHANNELS[channel]].to_numpy()],
        "filtered": [int(round(v)) for v in y],
        "filtered_note": "band-passed 0.5 to 8 Hz and flipped so the pulse is upright (raw reflectance falls when blood volume rises)",
        "beat_peaks": [int(p) for p in peaks], "beat_feet": [int(f) for f in feet],
        "hr_bpm": _r(np.median(hr), 1) if hr else None,
    }
    for c in ("red", "ir", "green"):
        v = w[f"ppg_{c}"].to_numpy(dtype=float)
        if np.isfinite(v).all():
            snip[c] = [int(round(q)) for q in v]
    return snip


def run() -> int:
    t_start = time.time()
    if not MODEL_PATH.exists():
        _say("no trained model (engine/herbaseline/ppg/model.json). Run `python -m herbaseline.ppg.train` first.")
        return 0
    if not export.available() or not export.raw_day_dirs():
        _say("the raw band export is not present on this machine, so nothing was recomputed. "
             "The app keeps working from the committed pulse_model.json and ppg_snippets.json.")
        return 0
    from .. import features as nightly
    model = load_model()
    nights = nightly.nights_for(PSEUDONYM)
    results = []
    for night in nights:
        t0 = time.time()
        res = process_night(night)
        if res is None:
            _say(f"{night['date']}: no raw PPG/IMU for this night, skipped")
            continue
        results.append(res)
        _say(f"{night['date']}: {res['n_bursts_used']} still bursts of {res['n_still_bursts']}, clean beats "
             + ", ".join(f"{c} {len(res['per'][c]['beats'])}/{res['per'][c]['n_upstrokes']}" for c in CHANNELS)
             + f" ({time.time() - t0:.1f} s)")
    if not results:
        _say("no night had raw data; artifacts left unchanged")
        return 0

    # channel choice: the one whose detected beats pass the cleanliness check most often, over all nights
    quality = {}
    for c in CHANNELS:
        up = sum(r["per"][c]["n_upstrokes"] for r in results)
        ok = sum(len(r["per"][c]["beats"]) for r in results)
        quality[c] = {"clean_beats": ok, "detected_upstrokes": up, "clean_fraction": _r(ok / up if up else 0.0)}
    channel = max(CHANNELS, key=lambda c: (quality[c]["clean_fraction"], c == "green"))
    other = [c for c in CHANNELS if c != channel][0]

    night_rows, templates, snippets = [], {}, []
    for res in results:
        night = res["night"]
        row = {"date": night["date"], "start_local": night.get("start_local"),
               "n_still_bursts": res["n_still_bursts"], "n_bursts_used": res["n_bursts_used"],
               "still_fraction": _r(res["still_fraction"])}
        for c, primary in ((channel, True), (other, False)):
            d = res["per"][c]
            feats = B.aggregate(d["beats"])
            s = screen(feats, model) if d["beats"] else None
            block = {
                "n_clean_beats": len(d["beats"]),
                "probability": s["probability"] if s else None,
                "positive": s["positive"] if s else False,
                "ood_flag": s["ood"] if s else None,
                "abstained": s["abstained"] if s else True,
                "mahalanobis_sq": s["mahalanobis_sq"] if s else None,
                "furthest_feature": s["furthest_feature"] if s else None,
                "max_abs_z": s["max_abs_z"] if s else None,
            }
            if primary:
                row.update(block)
                row["features"] = {k: _r(v, 4) for k, v in feats.items()}
                if d["templates"]:
                    templates[night["date"]] = {"channel": c, "n_beats": len(d["templates"]),
                                                "points": [round(float(v), 3) for v in np.mean(d["templates"], axis=0)]}
            else:
                row["other_channel"] = {"channel": c, **block}
        r_med = float(np.median(res["r_vals"])) if res["r_vals"] else None
        row["r_ratio"] = _r(r_med, 4)
        row["relative_oxygen_index"] = _r(R_INDEX_A - R_INDEX_B * r_med, 2) if r_med is not None else None
        row["r_ratio_n_bursts"] = len(res["r_vals"])
        pa = {c: (float(np.median(res["per"][c]["perf"])) if res["per"][c]["perf"] else None) for c in CHANNELS}
        row["pulse_amplitude"] = _r(pa[channel], 4)
        row["pulse_amplitude_green"] = _r(pa["green"], 4)
        row["pulse_amplitude_ir"] = _r(pa["ir"], 4)
        night_rows.append(row)
        if night["date"] in SNIPPET_DATES:
            sn = _snippet(res, channel)
            if sn:
                snippets.append(sn)

    scored = [r for r in night_rows if r["probability"] is not None]
    n_pos = sum(1 for r in scored if r["positive"])
    n_ood = sum(1 for r in scored if r["ood_flag"])
    n_raw_over = sum(1 for r in scored if r["probability"] >= model["threshold"])
    probs = [r["probability"] for r in scored]
    furthest = sorted({r["furthest_feature"] for r in scored if r["ood_flag"]})
    summary = (
        f"The pipeline ran on {len(scored)} nights of raw band PPG ({channel} channel, still periods only). "
        f"{n_pos} of {len(scored)} nights raised a 'suggests a blood pressure check' flag. "
        f"{n_ood} of {len(scored)} nights were outside the training distribution, so the screen abstained on those "
        f"and gave no result"
        + (f" (furthest feature: {', '.join(furthest)})" if furthest else "") + ". "
        f"Raw model probability ranged {min(probs):.2f} to {max(probs):.2f} against a threshold of {model['threshold']}; "
        f"it was at or above the threshold on {n_raw_over} nights, which on out-of-distribution input carries no meaning. "
        "Wrist pulses during sleep at a slow heart rate are a different shape from seated fingertip pulses in clinic, "
        "so this shows the method runs end to end on Sensor Bio raw data; it is not evidence about this wearer's blood pressure."
    )
    band = {
        "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "person": PSEUDONYM,
        "channel": channel,
        "channel_choice": {"rule": "the channel whose detected beats most often pass the cleanliness check, over all nights",
                           "quality": quality},
        "method": [
            f"Still periods: every 5 s accelerometer bin has SD below {STILL_STD_G} g on all three axes",
            f"Overnight PPG arrives in bursts of about a minute; up to {MAX_BURSTS} still bursts per night, spread evenly across sleep",
            "Same resampling-free 50 Hz pipeline as training: band-pass, upright, beat detection, per-beat features",
            f"Band-only quality step: keep beats whose shape correlates at least {TEMPLATE_CORR} with the burst's median beat and whose duration is within {int(PERIOD_TOL * 100)} percent of the burst median",
            "Night features = median over all clean beats; then the shipped model, threshold and out-of-distribution guard, unchanged",
            "A positive night = probability at or above the threshold and inside the training distribution",
        ],
        "threshold": model["threshold"],
        "positive_night_rule": "probability >= threshold and not out of distribution; out of distribution means the screen abstains",
        "relative_oxygen_index_note": (
            f"Uncalibrated. R = (AC/DC of red) / (AC/DC of IR) in still bursts with a clean IR pulse. The index is "
            f"{R_INDEX_A:.0f} - {R_INDEX_B:.0f} x R, a textbook linear form with no calibration for this sensor. It is not an "
            "SpO2 percentage; only night-to-night change in the same person means anything."),
        "pulse_amplitude_note": "Median beat amplitude divided by the DC light level, in percent (AC/DC, perfusion-style index). Relative, sensor-specific.",
        "nights": night_rows,
        "n_nights": len(scored), "n_positive_nights": n_pos, "n_ood_nights": n_ood,
        "n_nights_raw_probability_over_threshold": n_raw_over,
        "summary": summary,
    }

    card = json.loads(CARD_PATH.read_text()) if CARD_PATH.exists() else {}
    if card.get("model_hash") not in (None, model["model_hash"]):
        _say("pulse_model.json was written by a different model; run `python -m herbaseline.ppg.train` to refresh it")
    card["band_application"] = band
    CARD_PATH.parent.mkdir(parents=True, exist_ok=True)
    CARD_PATH.write_text(json.dumps(card, indent=1) + "\n")

    snip_doc = {
        "generated_at": band["generated_at"],
        "note": "Short raw PPG snippets from still periods overnight, for display. Sample values are raw sensor counts.",
        PSEUDONYM: snippets,
        "templates": {
            "note": "Average beat shapes, foot to foot, 50 points, feet at 0 and peak at 1. Time is normalised to the beat, so heart rate differences are removed.",
            "band_nights": templates,
            **model.get("reference_templates", {}),
        },
    }
    SNIPPETS_PATH.write_text(json.dumps(snip_doc, separators=(",", ":")) + "\n")
    _say(f"channel {channel} ({quality}); {n_pos} positive nights, {n_ood} abstained of {len(scored)}")
    _say(f"wrote band_application to {CARD_PATH.name} and {SNIPPETS_PATH.name} "
         f"({SNIPPETS_PATH.stat().st_size / 1024:.0f} KB) in {time.time() - t_start:.1f} s")
    return 0


if __name__ == "__main__":
    sys.exit(run())
