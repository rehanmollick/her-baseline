"""Pulse-shape screen: PPG beat morphology in, "suggests a blood pressure check" out.

Flag and route only. This is not a blood pressure measurement and not a diagnosis.
"""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

import numpy as np

MODEL_PATH = Path(__file__).with_name("model.json")


@lru_cache(maxsize=1)
def load_model() -> dict:
    return json.loads(MODEL_PATH.read_text())


def screen(features: dict, model: dict | None = None) -> dict:
    """Run the shipped pulse-shape screen on one set of median beat features.

    Returns {"probability", "positive", "ood", ...}. Missing features are filled with the training
    median. When the features sit outside what the model saw in training ("ood"), the screen
    abstains: it reports the raw probability but does not raise a flag.
    """
    m = model or load_model()
    order = m["feature_order"]
    med = np.array(m["impute_median"], dtype=float)
    x = np.array([features.get(k, np.nan) if features.get(k) is not None else np.nan for k in order], dtype=float)
    missing = [k for k, v in zip(order, x) if not np.isfinite(v)]
    x = np.where(np.isfinite(x), x, med)
    z = (x - np.array(m["scaler_mean"])) / np.array(m["scaler_scale"])
    logit = float(z @ np.array(m["coefficients"]) + m["intercept"])
    prob = float(1.0 / (1.0 + np.exp(-logit)))

    g = m["ood"]
    d2 = float(z @ np.array(g["precision"]) @ z)
    max_z = float(np.max(np.abs(z)))
    worst = order[int(np.argmax(np.abs(z)))]
    ood = bool(d2 > g["mahalanobis_sq_limit"] or max_z > g["max_abs_z_limit"] or len(missing) > g["max_missing"])
    return {
        "probability": round(prob, 4),
        "positive": bool(prob >= m["threshold"] and not ood),
        "ood": ood,
        "abstained": ood,
        "mahalanobis_sq": round(d2, 2),
        "max_abs_z": round(max_z, 2),
        "furthest_feature": worst,
        "missing": missing,
    }


__all__ = ["screen", "load_model", "MODEL_PATH"]
