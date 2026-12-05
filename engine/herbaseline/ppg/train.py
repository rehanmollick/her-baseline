"""Train the pulse-shape screen on PPG-BP and write the model plus the model-card data.

    python -m herbaseline.ppg.train

Downloads PPG-BP from Figshare if it is not already under data/proxy/ppg_bp, extracts 50 Hz beat
features, runs subject-wise cross-validation, fits the shipped model on all subjects and writes

    engine/herbaseline/ppg/model.json            coefficients, scaler, threshold, OOD guard
    web/public/artifacts/pulse_model.json        model card (CV section; band section kept if still valid)

Every number in those files is computed here. Nothing is hard-coded.
"""
from __future__ import annotations

import hashlib
import json
import sys
import time
import urllib.request
import zipfile
from datetime import datetime, timezone
from pathlib import Path

import numpy as np

from .. import config
from . import MODEL_PATH
from . import beats as B

DATA_DIR = config.DATA_DIR / "proxy" / "ppg_bp"
CARD_PATH = config.ARTIFACTS_DIR / "pulse_model.json"
FIGSHARE_API = "https://api.figshare.com/v2/articles/5459299"
FALLBACK_URLS = {
    "PPG-BP Database.zip": "https://ndownloader.figshare.com/files/9441097",
    "Table 1.xlsx": "https://ndownloader.figshare.com/files/10395579",
}
DOI = "10.6084/m9.figshare.5459299"
CITATION = ("Liang Y, Chen Z, Liu G, Elgendi M. A new, short-recorded photoplethysmogram dataset for "
            "blood pressure monitoring in China. Scientific Data 5, 180020 (2018). "
            "Data: PPG-BP Database, Figshare, doi:10.6084/m9.figshare.5459299")
VERSION = "1.0"
SEED = 0
N_SPLITS, N_REPEATS = 5, 10
THRESHOLD = 0.5            # fixed in advance; the model is fit with balanced class weights
SEGMENTS_PER_SUBJECT = 2   # the two best segments by the dataset's skewness quality index
DEMOGRAPHICS = ["age", "sex_male", "bmi", "heart_rate_recorded"]

FEATURE_TEXT = {
    "hr_bpm": "Heart rate from the beat-to-beat interval of the pulse itself",
    "rise_time_s": "Rise time: foot of the pulse to its systolic peak, in seconds",
    "rise_frac": "Rise time as a fraction of the beat (heart-rate normalised)",
    "pw50_s": "Pulse width at 50 percent of the pulse amplitude, in seconds",
    "pw50_frac": "Pulse width at 50 percent as a fraction of the beat (heart-rate normalised)",
    "area_ratio": "Area under the pulse before the peak divided by the area after it (systolic over diastolic, split at the peak because the notch is not reliable at 50 Hz)",
    "refl_index": "Reflection index: height of the reflected (diastolic) wave relative to the systolic peak",
    "dia_delay_s": "Time from the systolic peak to the reflected wave, in seconds",
    "apg_b_a": "Second-derivative b/a ratio (early systolic deceleration over initial acceleration)",
    "apg_d_a": "Second-derivative d/a ratio, where the c and d waves are separable at 50 Hz",
}

PREPROCESSING = [
    "Resample to 50 Hz (PPG-BP is recorded at 1 kHz; the band records at 50 Hz), polyphase with anti-alias filtering",
    "Zero-phase Butterworth band-pass, 0.5 to 8 Hz, order 3",
    "Orient the pulse upright (the steep edge is the upstroke)",
    "Find systolic upstrokes as prominent maxima of the first derivative; foot = last minimum before, peak = first maximum after",
    "Keep foot-to-foot beats of 0.33 to 1.6 s; remove the line between the two feet; scale the peak to 1",
    "Cubic-spline oversampling (10x) inside each beat for sub-sample timing",
    "Per-beat features, then the median over beats",
    f"PPG-BP: each segment is 2.1 s (1 to 3 beats); use the {SEGMENTS_PER_SUBJECT} segments per subject with the best skewness signal quality index that shipped with the dataset, pool their beats",
    "Missing features (not recoverable in a beat) are filled with the training median; features are standardised with the training mean and standard deviation",
]

LIMITS = [
    "This flags and routes. It suggests a blood pressure check with a cuff. It is not a blood pressure measurement and not a diagnosis.",
    "Trained on fingertip clinical PPG recorded at 1 kHz from seated adults in a hospital, downsampled to 50 Hz. Applied here to wrist reflectance PPG from a band during sleep. Site, sensor, posture and heart rate all differ.",
    "Small dataset: 219 subjects, about 54 with hypertension. The cross-validated AUC has a wide spread between folds.",
    "The training cohort is hospital patients in China, mostly middle-aged and older. It contains no pregnant or postpartum women.",
    "Pulse shape changes with age. Part of what the model picks up is vascular ageing, not blood pressure itself; the demographics-only baseline shows how much age alone explains.",
    "Each training segment is 2.1 seconds, so features come from one to three beats per segment.",
    "When the band's features fall outside the range the model saw in training, the screen abstains and says so, instead of giving a result.",
    "A demonstration of method. Not validated for clinical use.",
]


def _say(msg: str) -> None:
    print(f"[ppg.train] {msg}", flush=True)


# ---------------------------------------------------------------- dataset

def dataset_present() -> bool:
    return (DATA_DIR / "Data File" / "PPG-BP dataset.xlsx").exists() and (DATA_DIR / "Table1.xlsx").exists()


def _fetch(url: str, dest: Path) -> None:
    req = urllib.request.Request(url, headers={"User-Agent": "ppg-screen-research-client"})
    with urllib.request.urlopen(req, timeout=120) as r:
        dest.write_bytes(r.read())


def ensure_dataset() -> bool:
    """Download PPG-BP if missing. Returns False (with a message) when it cannot be fetched."""
    if dataset_present():
        return True
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    urls = dict(FALLBACK_URLS)
    try:
        req = urllib.request.Request(FIGSHARE_API, headers={"User-Agent": "ppg-screen-research-client"})
        with urllib.request.urlopen(req, timeout=30) as r:
            for f in json.loads(r.read()).get("files", []):
                if f["name"] in urls:
                    urls[f["name"]] = f["download_url"]
    except Exception as e:  # the API is a convenience; the direct URLs still work without it
        _say(f"Figshare API not reachable ({type(e).__name__}); trying direct file URLs")
    try:
        zpath = DATA_DIR / "PPG-BP_Database.zip"
        if not zpath.exists():
            _say("downloading PPG-BP Database.zip")
            _fetch(urls["PPG-BP Database.zip"], zpath)
        if not (DATA_DIR / "Table1.xlsx").exists():
            _say("downloading Table 1.xlsx (signal quality index)")
            _fetch(urls["Table 1.xlsx"], DATA_DIR / "Table1.xlsx")
        with zipfile.ZipFile(zpath) as z:
            z.extractall(DATA_DIR)
    except Exception as e:
        _say(f"could not download PPG-BP: {type(e).__name__}: {e}")
        return False
    return dataset_present()


def load_subjects():
    import pandas as pd
    df = pd.read_excel(DATA_DIR / "Data File" / "PPG-BP dataset.xlsx", header=1)
    df = df.rename(columns={
        "subject_ID": "subject", "Sex(M/F)": "sex", "Age(year)": "age",
        "Systolic Blood Pressure(mmHg)": "sbp", "Diastolic Blood Pressure(mmHg)": "dbp",
        "Heart Rate(b/m)": "heart_rate_recorded", "BMI(kg/m^2)": "bmi", "Hypertension": "stage",
    })
    df = df[["subject", "sex", "age", "sbp", "dbp", "heart_rate_recorded", "bmi", "stage"]].dropna(subset=["subject"])
    df["subject"] = df["subject"].astype(int)
    df["stage"] = df["stage"].astype(str).str.strip().str.lower()
    df["sex_male"] = df["sex"].astype(str).str.lower().str.startswith("m").astype(float)
    return df.reset_index(drop=True)


def load_sqi() -> dict[tuple[int, int], float]:
    """Skewness signal quality index per (subject, segment) from the dataset's Table 1."""
    import pandas as pd
    t = pd.read_excel(DATA_DIR / "Table1.xlsx", header=None)
    out: dict[tuple[int, int], float] = {}
    for c0 in range(0, t.shape[1], 5):
        for _, row in t.iloc[1:, c0:c0 + 5].iterrows():
            try:
                sid = int(row.iloc[1])
            except (TypeError, ValueError):
                continue
            for k in range(3):
                try:
                    out[(sid, k + 1)] = float(row.iloc[2 + k])
                except (TypeError, ValueError):
                    pass
    return out


def subject_features(subjects, sqi) -> tuple[list[dict], dict]:
    """Per subject: beats pooled from the best-quality segments, median features, mean beat template."""
    seg_dir = DATA_DIR / "Data File" / "0_subject"
    rows, stats = [], {"segments_found": 0, "segments_with_beats": 0, "segments_used": 0, "beats_used": 0,
                       "subjects_without_beats": 0}
    for sid in subjects["subject"]:
        segs = []
        for k in (1, 2, 3):
            p = seg_dir / f"{sid}_{k}.txt"
            if not p.exists():
                continue
            stats["segments_found"] += 1
            x = np.array(p.read_text().split(), dtype=float)
            r = B.segment_features(x, 1000.0)
            if r["n_beats"]:
                stats["segments_with_beats"] += 1
                segs.append((sqi.get((sid, k), float("-inf")), k, r))
        segs.sort(key=lambda s: (-s[0], s[1]))
        used = segs[:SEGMENTS_PER_SUBJECT]
        pooled = [b for _, _, r in used for b in r["beats"]]
        tmpl = [t for _, _, r in used for t in r["templates"] if t is not None]
        if not pooled:
            stats["subjects_without_beats"] += 1
            continue
        stats["segments_used"] += len(used)
        stats["beats_used"] += len(pooled)
        rows.append({"subject": int(sid), "n_beats": len(pooled), **B.aggregate(pooled),
                     "template": np.mean(tmpl, axis=0) if tmpl else None})
    return rows, stats


# ---------------------------------------------------------------- models

def _logit():
    from sklearn.impute import SimpleImputer
    from sklearn.linear_model import LogisticRegressionCV
    from sklearn.pipeline import make_pipeline
    from sklearn.preprocessing import StandardScaler
    return make_pipeline(
        SimpleImputer(strategy="median"), StandardScaler(),
        LogisticRegressionCV(Cs=np.logspace(-3, 1, 9), cv=5, scoring="roc_auc", class_weight="balanced",
                             max_iter=2000, l1_ratios=(0.0,), use_legacy_attributes=True),
    )


def _gbm():
    from sklearn.ensemble import HistGradientBoostingClassifier
    return HistGradientBoostingClassifier(max_depth=2, max_iter=80, learning_rate=0.05, l2_regularization=1.0,
                                          class_weight="balanced", random_state=SEED)


def cross_validate(X: np.ndarray, y: np.ndarray, make=_logit) -> dict:
    """Repeated stratified K-fold. One row per subject, so no subject is in both train and test."""
    from sklearn.metrics import roc_auc_score
    from sklearn.model_selection import RepeatedStratifiedKFold
    cv = RepeatedStratifiedKFold(n_splits=N_SPLITS, n_repeats=N_REPEATS, random_state=SEED)
    aucs, oof = [], np.zeros((N_REPEATS, y.size))
    tp = fp = tn = fn = 0
    for i, (tr, te) in enumerate(cv.split(X, y)):
        m = make().fit(X[tr], y[tr])
        p = m.predict_proba(X[te])[:, 1]
        oof[i // N_SPLITS, te] = p
        aucs.append(roc_auc_score(y[te], p))
        pred = p >= THRESHOLD
        tp += int(np.sum(pred & (y[te] == 1))); fn += int(np.sum(~pred & (y[te] == 1)))
        fp += int(np.sum(pred & (y[te] == 0))); tn += int(np.sum(~pred & (y[te] == 0)))
    mean_oof = oof.mean(axis=0)
    return {
        "auc_mean": float(np.mean(aucs)), "auc_sd": float(np.std(aucs, ddof=1)),
        "auc_min": float(np.min(aucs)), "auc_max": float(np.max(aucs)),
        "auc_pooled_oof": float(roc_auc_score(y, mean_oof)),
        "sensitivity": tp / (tp + fn) if tp + fn else float("nan"),
        "specificity": tn / (tn + fp) if tn + fp else float("nan"),
        "oof": mean_oof,
    }


def _roc_points(y: np.ndarray, p: np.ndarray, max_points: int = 60) -> list[dict]:
    from sklearn.metrics import roc_curve
    fpr, tpr, _ = roc_curve(y, p)
    if fpr.size > max_points:
        keep = np.unique(np.round(np.linspace(0, fpr.size - 1, max_points)).astype(int))
        fpr, tpr = fpr[keep], tpr[keep]
    return [{"fpr": round(float(a), 4), "tpr": round(float(b), 4)} for a, b in zip(fpr, tpr)]


def _r(v: float, n: int = 3) -> float | None:
    return None if v is None or not np.isfinite(v) else round(float(v), n)


def _public(res: dict) -> dict:
    return {k: _r(v) for k, v in res.items() if k != "oof"}


def train() -> int:
    t_start = time.time()
    if not ensure_dataset():
        _say("PPG-BP is not available, so nothing was trained. The app keeps working from the committed "
             "model.json and pulse_model.json.")
        return 0
    from scipy.stats import chi2
    from sklearn.covariance import LedoitWolf

    subjects = load_subjects()
    sqi = load_sqi()
    rows, stats = subject_features(subjects, sqi)
    feat = {r["subject"]: r for r in rows}
    subjects = subjects[subjects["subject"].isin(feat)].reset_index(drop=True)
    Xw = np.array([[feat[s][k] for k in B.FEATURES] for s in subjects["subject"]], dtype=float)
    Xd = subjects[DEMOGRAPHICS].to_numpy(dtype=float)
    stage = subjects["stage"].to_numpy()
    is_htn = np.array([s.startswith("stage") for s in stage])
    is_pre = np.array([s.startswith("pre") for s in stage])
    is_norm = stage == "normal"
    counts = {"normal": int(is_norm.sum()), "prehypertension": int(is_pre.sum()),
              "stage_1_hypertension": int(np.sum(stage == "stage 1 hypertension")),
              "stage_2_hypertension": int(np.sum(stage == "stage 2 hypertension"))}
    _say(f"{len(subjects)} subjects with usable beats, {stats['segments_used']} segments used, {counts}")

    y = is_htn.astype(int)   # primary label: stage 1 or 2 hypertension vs normal + prehypertension
    hr_i = B.FEATURES.index("hr_bpm")
    no_hr = [i for i in range(len(B.FEATURES)) if i != hr_i]
    runs = {
        "waveform": cross_validate(Xw, y),
        "waveform_without_heart_rate": cross_validate(Xw[:, no_hr], y),
        "demographics": cross_validate(Xd, y),
        "age_only": cross_validate(Xd[:, [0]], y),
        "waveform_plus_demographics": cross_validate(np.hstack([Xw, Xd]), y),
        "waveform_gradient_boosting": cross_validate(Xw, y, make=_gbm),
    }
    keep = is_htn | is_norm   # secondary label: drop prehypertension
    alt = {
        "waveform": cross_validate(Xw[keep], y[keep]),
        "demographics": cross_validate(Xd[keep], y[keep]),
    }
    for k, v in runs.items():
        _say(f"CV {k:32s} AUC {v['auc_mean']:.3f} +/- {v['auc_sd']:.3f}  sens {v['sensitivity']:.2f} spec {v['specificity']:.2f}")
    for k, v in alt.items():
        _say(f"CV (no prehypertension) {k:14s} AUC {v['auc_mean']:.3f} +/- {v['auc_sd']:.3f}")

    # shipped model: waveform features (heart rate included, no age), fit on all subjects
    final = _logit().fit(Xw, y)
    imp, sc, lr = final.steps[0][1], final.steps[1][1], final.steps[2][1]
    Z = sc.transform(imp.transform(Xw))
    lw = LedoitWolf().fit(Z)
    limit = float(chi2.ppf(0.99, df=len(B.FEATURES)))
    d2 = np.einsum("ij,jk,ik->i", Z, lw.precision_, Z)
    max_z_limit = 4.0
    train_ood_rate = float(np.mean((d2 > limit) | (np.abs(Z).max(axis=1) > max_z_limit)))
    coef = lr.coef_[0]
    p_train = final.predict_proba(Xw)[:, 1]

    def class_template(mask: np.ndarray) -> list[float]:
        t = [feat[s]["template"] for s, m in zip(subjects["subject"], mask) if m and feat[s]["template"] is not None]
        return [round(float(v), 3) for v in np.mean(t, axis=0)]

    templates = {
        "ppg_bp_normal": {"label": "PPG-BP, normal blood pressure (mean of subject templates)",
                          "n_subjects": int(is_norm.sum()), "points": class_template(is_norm)},
        "ppg_bp_hypertension": {"label": "PPG-BP, stage 1 or 2 hypertension (mean of subject templates)",
                                "n_subjects": int(is_htn.sum()), "points": class_template(is_htn)},
    }
    model = {
        "version": VERSION,
        "kind": "L2 logistic regression on standardised pulse-shape features",
        "purpose": "Flag and route: suggests a blood pressure check. Not a blood pressure measurement, not a diagnosis.",
        "training_data": "PPG-BP (real data)",
        "feature_order": B.FEATURES,
        "impute_median": [float(v) for v in imp.statistics_],
        "scaler_mean": [float(v) for v in sc.mean_],
        "scaler_scale": [float(v) for v in sc.scale_],
        "coefficients": [float(v) for v in coef],
        "intercept": float(lr.intercept_[0]),
        "regularisation_C": float(lr.C_[0]),
        "threshold": THRESHOLD,
        "train_feature_min": [float(v) for v in np.nanmin(Xw, axis=0)],
        "train_feature_max": [float(v) for v in np.nanmax(Xw, axis=0)],
        "ood": {
            "rule": "abstain when the squared Mahalanobis distance to the training features exceeds the "
                    "chi-square 99 percent point, or any single standardised feature is beyond the z limit, "
                    "or too many features are missing",
            "precision": [[float(v) for v in row] for row in lw.precision_],
            "mahalanobis_sq_limit": limit,
            "max_abs_z_limit": max_z_limit,
            "max_missing": 2,
            "training_flagged_rate": train_ood_rate,
        },
        "reference_templates": templates,
    }
    model["model_hash"] = hashlib.sha256(json.dumps(
        [[round(v, 6) for v in model[k]] for k in ("coefficients", "scaler_mean", "scaler_scale")]
        + [round(model["intercept"], 6)]).encode()).hexdigest()[:12]
    MODEL_PATH.write_text(json.dumps(model, indent=1) + "\n")

    w = runs["waveform"]
    card = {
        "version": VERSION,
        "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "model_hash": model["model_hash"],
        "purpose": model["purpose"],
        "training_data": {
            "name": "PPG-BP Database", "doi": DOI, "citation": CITATION, "synthetic": False,
            "description": "Fingertip PPG, 2.1 s segments at 1 kHz, with cuff blood pressure and hypertension stage",
            "n_subjects": int(len(subjects)),
            "n_segments_available": stats["segments_found"],
            "n_segments_with_beats": stats["segments_with_beats"],
            "n_segments_used": stats["segments_used"],
            "n_beats_used": stats["beats_used"],
            "class_counts": counts,
            "n_positive": int(y.sum()), "n_negative": int((1 - y).sum()),
            "label_definition": "Positive = stage 1 or stage 2 hypertension as labelled in the dataset. "
                                "Negative = normal or prehypertension. Prehypertension is kept on the negative side "
                                "because the screen is meant to route people with likely hypertension to a cuff check; "
                                "the result with prehypertension dropped is reported alongside.",
        },
        "preprocessing": PREPROCESSING,
        "features": [{"name": k, "description": FEATURE_TEXT[k], "coefficient": _r(c, 4),
                      "train_mean": _r(m, 4), "train_sd": _r(s, 4)}
                     for k, c, m, s in zip(B.FEATURES, coef, sc.mean_, sc.scale_)],
        "model": {"kind": model["kind"], "regularisation_C": _r(model["regularisation_C"], 4),
                  "class_weight": "balanced", "intercept": _r(model["intercept"], 4),
                  "inputs": "waveform features and heart rate only; age, sex and BMI are not used"},
        "cv": {
            "scheme": f"Subject-wise: one row per subject, stratified {N_SPLITS}-fold repeated {N_REPEATS} times "
                      "(regularisation strength chosen inside each training fold)",
            "folds": N_SPLITS, "repeats": N_REPEATS,
            "auc_mean": _r(w["auc_mean"]), "auc_sd": _r(w["auc_sd"]),
            "auc_min": _r(w["auc_min"]), "auc_max": _r(w["auc_max"]),
            "auc_pooled_out_of_fold": _r(w["auc_pooled_oof"]),
            "threshold": THRESHOLD,
            "threshold_rule": "0.5 on a model fit with balanced class weights, fixed before looking at any band data",
            "sensitivity": _r(w["sensitivity"]), "specificity": _r(w["specificity"]),
            "waveform_only_auc": _r(w["auc_mean"]),
            "baseline_demographics_auc": _r(runs["demographics"]["auc_mean"]),
            "baseline_demographics_auc_sd": _r(runs["demographics"]["auc_sd"]),
            "baseline_demographics_features": ["age", "sex", "BMI", "recorded heart rate"],
            "comparisons": {k: _public(v) for k, v in runs.items()},
            "without_prehypertension": {
                "n_positive": int(y[keep].sum()), "n_negative": int((1 - y[keep]).sum()),
                **{k: _public(v) for k, v in alt.items()},
            },
            "probability_range_out_of_fold": [_r(float(w["oof"].min())), _r(float(w["oof"].max()))],
            "shipped_model_probability_range_on_training": [_r(float(p_train.min())), _r(float(p_train.max()))],
            "probability_note": "The regularisation chosen for the shipped model is strong, so its probabilities sit "
                                "close to 0.5. They rank people; they are not calibrated risks.",
            "roc_points": _roc_points(y, w["oof"]),
            "reading": _reading(runs),
        },
        "ood_guard": {"rule": model["ood"]["rule"], "mahalanobis_sq_limit": _r(limit, 2),
                      "max_abs_z_limit": max_z_limit, "training_flagged_rate": _r(train_ood_rate)},
        "templates": templates,
        "band_application": None,
        "limits": LIMITS,
    }
    # keep an earlier band run only if it was made with exactly this model
    if CARD_PATH.exists():
        try:
            old = json.loads(CARD_PATH.read_text())
            if old.get("model_hash") == model["model_hash"] and old.get("band_application"):
                card["band_application"] = old["band_application"]
        except (ValueError, OSError):
            pass
    CARD_PATH.parent.mkdir(parents=True, exist_ok=True)
    CARD_PATH.write_text(json.dumps(card, indent=1) + "\n")
    _say(f"wrote {MODEL_PATH.name} and {CARD_PATH.name} in {time.time() - t_start:.1f} s")
    if card["band_application"] is None:
        _say("band section is empty: run `python -m herbaseline.ppg.band` next")
    return 0


def _reading(runs: dict) -> str:
    """One honest sentence comparing the waveform model with the demographics baseline, from the numbers."""
    w, d, c = runs["waveform"], runs["demographics"], runs["waveform_plus_demographics"]
    diff = w["auc_mean"] - d["auc_mean"]
    add = c["auc_mean"] - d["auc_mean"]
    if diff > 0.03:
        rel = "higher than"
    elif diff < -0.03:
        rel = "lower than"
    else:
        rel = "about the same as"
    extra = ("Adding the waveform to demographics does not improve on demographics alone"
             if add < 0.01 else f"Adding the waveform to demographics moves the AUC by {add:+.2f}")
    return (f"Pulse shape alone gives AUC {w['auc_mean']:.2f} (sd {w['auc_sd']:.2f} across folds), {rel} "
            f"age, sex, BMI and heart rate alone ({d['auc_mean']:.2f}). {extra} "
            f"({c['auc_mean']:.2f}). Fold-to-fold spread is large at this sample size.")


if __name__ == "__main__":
    sys.exit(train())
