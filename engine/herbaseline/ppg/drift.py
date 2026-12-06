"""Personal pulse-shape drift.

The absolute pulse-shape classifier was trained on seated fingertip pulses and abstains on a
sleeping wrist pulse (out of distribution). Drift asks a question that survives the change of
sensor site: how far has tonight's pulse shape moved from this person's own baseline, along the
direction that separated hypertensive from normal subjects in PPG-BP?

    drift = sum_i  w_i * z_i  /  sqrt(sum_i w_i^2)

z_i is the robust personal z-score of feature i (median and MAD over this person's other nights,
with a floor of a quarter of the training spread), and w_i is the trained model's standardized
coefficient for that feature. Only features that are stable on the wrist are used: the 50% pulse
width flips between two values depending on where the diastolic wave sits, so it is left out.

Under ordinary night-to-night variation drift behaves like a z-score. A positive night is
drift >= DRIFT_THRESHOLD. It suggests a blood pressure check; it is not a measurement. The
direction comes from fingertip data and is unvalidated on the wrist.
"""
from __future__ import annotations

import json
import math
from pathlib import Path
from statistics import median
from typing import Any

MODEL_PATH = Path(__file__).with_name("model.json")
STABLE_FEATURES = ["rise_time_s", "rise_frac", "area_ratio", "refl_index", "dia_delay_s", "apg_b_a", "apg_d_a"]
DRIFT_THRESHOLD = 2.0
MIN_NIGHTS = 5
FLOOR_FRACTION = 0.25


def _weights() -> dict[str, tuple[float, float]]:
    m = json.loads(MODEL_PATH.read_text())
    out = {}
    for name, coef, scale in zip(m["feature_order"], m["coefficients"], m["scaler_scale"]):
        if name in STABLE_FEATURES:
            out[name] = (coef, scale)
    return out


def drift_for(features_by_night: list[dict[str, float] | None], i: int) -> dict[str, Any] | None:
    """Drift for night i against this person's EARLIER nights only.

    Never later nights: a live system scoring tonight cannot know tomorrow, and a baseline that
    includes future nights makes the past look better than it was."""
    cur = features_by_night[i]
    if not cur:
        return None
    pool = [f for f in features_by_night[:i] if f]
    if len(pool) < MIN_NIGHTS:
        return None
    w = _weights()
    num = 0.0
    den = 0.0
    parts = []
    for name, (coef, scale) in w.items():
        vals = [f[name] for f in pool if f.get(name) is not None]
        if cur.get(name) is None or len(vals) < MIN_NIGHTS:
            continue
        med = median(vals)
        mad = median(abs(v - med) for v in vals) * 1.4826
        sigma = max(mad, FLOOR_FRACTION * scale)
        z = (cur[name] - med) / sigma
        num += coef * z
        den += coef * coef
        parts.append({"feature": name, "value": round(cur[name], 4), "usual": round(med, 4), "z": round(z, 2),
                      "toward_higher_bp": (coef * z) > 0, "weight": round(coef, 4)})
    if not den:
        return None
    d = num / math.sqrt(den)
    parts.sort(key=lambda p: -abs(p["weight"] * p["z"]))
    return {"drift": round(d, 2), "positive": d >= DRIFT_THRESHOLD, "threshold": DRIFT_THRESHOLD,
            "n_baseline_nights": len(pool), "features": parts}


def drift_series(features_by_night: list[dict[str, float] | None]) -> list[dict[str, Any] | None]:
    return [drift_for(features_by_night, i) for i in range(len(features_by_night))]
