"""Personal baseline, deviation scoring and plain-language explanation.

Pure functions over plain dicts. No I/O, no UI, no clocks.

A "night" is a dict:
    {"date": "2026-11-29", "start_ms": ..., "end_ms": ..., "hours": 7.7,
     "hr": 50.0, "hrv": 53.0, "resp": 15.6, "temp": 34.18, "spo2": None,
     "late_workout": False}
Missing signals are None and are simply not scored.
"""
from __future__ import annotations

import math
from statistics import median
from typing import Any, Iterable

from .signals import (BASELINE_NIGHTS, MIN_BASELINE_NIGHTS, SHORT_SLEEP_HOURS, SIGNALS, SYSTEM, Z_CAP,
                      Z_MILD, Z_STRONG, Signal)

MAD_TO_SIGMA = 1.4826

GRADE_NONE = "none"        # nothing moved
GRADE_SINGLE = "single"    # one signal moved alone: ignored on purpose ("quiet by design")
GRADE_MILD = "mild"        # two signals moved, only one clearly: watch, labeled mild
GRADE_STRONG = "strong"    # clear multi-signal deviation
GRADE_UNSCORED = "unscored"  # not enough baseline yet


def _val(night: dict[str, Any], key: str) -> float | None:
    v = night.get(key)
    if v is None or (isinstance(v, float) and math.isnan(v)):
        return None
    return float(v)


def robust_stats(values: Iterable[float], sig: Signal) -> dict[str, float] | None:
    """Median and MAD-based sigma, with a per-signal noise floor. Log space for skewed signals."""
    vals = [v for v in values if v is not None and v > 0]
    if len(vals) < MIN_BASELINE_NIGHTS:
        return None
    x = [math.log(v) for v in vals] if sig.log else vals
    med = median(x)
    mad = median(abs(v - med) for v in x)
    sigma = max(mad * MAD_TO_SIGMA, sig.floor)
    # "Usual" is the same band the scoring uses: one robust sigma either side of the median.
    # A value printed outside "usually A to B" is therefore exactly a value that counts as moved.
    lo, hi = med - sigma, med + sigma
    if sig.log:
        lo, hi = math.exp(lo), math.exp(hi)
    return {"median": math.exp(med) if sig.log else med, "center": med, "sigma": sigma,
            "low": lo, "high": hi, "n": len(vals)}


def baseline_for(nights: list[dict[str, Any]], i: int, mode: str = "loo",
                 exclude: set[int] | None = None) -> dict[str, dict[str, float]]:
    """Baseline for night i from up to BASELINE_NIGHTS other nights.

    mode "causal": only nights before i (what a live system has).
    mode "loo": leave-one-out over the nearest nights on both sides (for scoring history).
    exclude: indexes kept out of the baseline (nights already flagged, low-confidence nights),
             so an illness that is building does not drag the baseline along with it.
    """
    exclude = exclude or set()
    if mode == "causal":
        pool = [j for j in range(i) if j not in exclude][-BASELINE_NIGHTS:]
    else:
        others = [j for j in range(len(nights)) if j != i and j not in exclude]
        pool = sorted(sorted(others, key=lambda j: (abs(j - i), j))[:BASELINE_NIGHTS])
    out: dict[str, dict[str, float]] = {}
    for key, sig in SIGNALS.items():
        st = robust_stats((_val(nights[j], key) for j in pool), sig)
        if st:
            out[key] = st
    return out


def z_score(value: float, stats: dict[str, float], sig: Signal) -> float:
    """Robust z, signed so that positive always means 'worse'."""
    x = math.log(value) if sig.log else value
    return sig.adverse * (x - stats["center"]) / stats["sigma"]


def confidence(night: dict[str, Any], n_signals: int, baseline_n: int) -> dict[str, Any]:
    reasons: list[str] = []
    c = 1.0
    hours = night.get("asleep_hours") or night.get("hours")
    if hours is not None and hours < SHORT_SLEEP_HOURS:
        c *= 0.5
        reasons.append(f"short sleep ({hours:.1f} h)")
    if night.get("late_workout"):
        c *= 0.75
        reasons.append("hard workout late the evening before")
    if n_signals < 3:
        c *= 0.7
        reasons.append("few signals available")
    if baseline_n < 7:
        c *= 0.85
        reasons.append(f"baseline still forming ({baseline_n} nights)")
    label = "high" if c >= 0.8 else "medium" if c >= 0.55 else "low"
    return {"value": round(c, 2), "label": label, "reasons": reasons}


def _fmt(v: float, sig: Signal) -> str:
    return f"{v:.{sig.decimals}f}"


def _usual(stats: dict[str, float], sig: Signal) -> str:
    lo, hi = _fmt(stats["low"], sig), _fmt(stats["high"], sig)
    return f"about {lo}" if lo == hi else f"{lo} to {hi}"


def _sentence(v: float, st: dict[str, float], sig: Signal) -> str:
    """'<signal> <value> <unit>, usually <low> to <high>', with enough decimals that a value outside
    the range never prints as equal to its edge."""
    for extra in (0, 1):
        d = sig.decimals + extra
        val, lo, hi = f"{v:.{d}f}", f"{st['low']:.{d}f}", f"{st['high']:.{d}f}"
        outside = v < st["low"] or v > st["high"]
        if not outside or (float(val) < float(lo) or float(val) > float(hi)):
            break
    usual = f"about {lo}" if lo == hi else f"{lo} to {hi}"
    return f"{sig.label} {val} {sig.unit}, usually {usual}"


def score_night(night: dict[str, Any], baseline: dict[str, dict[str, float]]) -> dict[str, Any]:
    """Score one night against a baseline. Returns grade, 0 to 100 score and the explanation object."""
    signals: list[dict[str, Any]] = []
    for key, sig in SIGNALS.items():
        v = _val(night, key)
        st = baseline.get(key)
        if v is None or st is None:
            continue
        z = z_score(v, st, sig)
        # dead zone: the band has no more precision than the sensor, so a value within one display
        # unit of the edge of her usual range does not count as moved
        lo_b, hi_b = st["center"] - Z_MILD * st["sigma"], st["center"] + Z_MILD * st["sigma"]
        if sig.log:
            lo_b, hi_b = math.exp(lo_b), math.exp(hi_b)
        if abs(z) >= Z_MILD and (lo_b - sig.edge) <= v <= (hi_b + sig.edge):
            z = math.copysign(Z_MILD - 0.01, z)
        direction = "worse" if z >= Z_MILD else "better" if z <= -Z_MILD else "usual"
        moved_up = (v > st["median"])
        signals.append({
            "key": key, "label": sig.label, "unit": sig.unit, "value": round(v, 2),
            "usual_low": round(st["low"], 2), "usual_high": round(st["high"], 2),
            "baseline_median": round(st["median"], 2), "z": round(z, 2), "direction": direction,
            "delta": round(v - st["median"], 2),
            "text": _sentence(v, st, sig),
            "word": sig.up_word if moved_up else sig.down_word,
        })
    if not signals:
        return {"grade": GRADE_UNSCORED, "score": 0, "signals": [], "moved": [], "headline": "Baseline still forming",
                "detail": "Not enough nights yet to know what is usual for this person.",
                "confidence": confidence(night, 0, 0), "rule": "no baseline"}

    adverse = sorted((s for s in signals if s["z"] >= Z_MILD), key=lambda s: -s["z"])
    # count body systems, not readings: heart rate and HRV together are one
    systems: dict[str, float] = {}
    for s in adverse:
        g = SYSTEM.get(s["key"], s["key"])
        systems[g] = max(systems.get(g, 0.0), s["z"])
    n_strong = sum(z >= Z_STRONG for z in systems.values())
    n_mild = len(systems)
    heart_only = n_mild == 1 and len(adverse) == 2
    baseline_n = min(st["n"] for st in baseline.values())
    conf = confidence(night, len(signals), int(baseline_n))

    if n_strong >= 2:
        grade = GRADE_STRONG
        rule = "2 or more signals clearly off baseline"
    elif n_mild >= 3 or (n_mild >= 2 and n_strong >= 1):
        grade = GRADE_MILD
        rule = "3 signals slightly off baseline" if n_strong == 0 or n_mild >= 3 else "2 signals off baseline, only 1 clearly"
    elif heart_only and n_strong >= 1:
        # the drink or late-workout signature: worth a quiet look, never more than mild on its own
        grade = GRADE_MILD
        rule = "heart rate and HRV off together (one system), one clearly"
    elif n_mild >= 1:
        grade = GRADE_SINGLE
        rule = ("heart rate and HRV slightly off together, one system: ignored by design" if heart_only
                else "1 signal moved alone: ignored by design" if n_mild == 1
                else "2 signals slightly off, neither clearly: ignored by design")
    else:
        grade = GRADE_NONE
        rule = "within personal baseline"

    # Low-confidence nights (short sleep, sparse data) are stepped down one grade, not silenced:
    # a new mother's worst night is often her shortest, so a strong short night is still a watch.
    downgraded = None
    if conf["label"] == "low" and grade in (GRADE_MILD, GRADE_STRONG):
        downgraded = grade
        grade = GRADE_MILD if grade == GRADE_STRONG else GRADE_SINGLE
        rule += f"; stepped down one grade for low confidence ({', '.join(conf['reasons'])})"

    raw = sum(min(z, Z_CAP) for z in systems.values())
    score = 100 * min(1.0, raw / 8.0)
    if grade in (GRADE_NONE, GRADE_SINGLE):
        score = min(score, 24.0)      # a lone signal never produces an alarming number
    elif grade == GRADE_MILD:
        score = min(max(score, 25.0), 49.0)
    else:
        score = max(score, 50.0)
    score = int(round(score * (0.6 + 0.4 * conf["value"]))) if grade != GRADE_NONE else int(round(score))

    moved = [s["key"] for s in adverse]
    parts = [s["text"] for s in adverse]
    if downgraded == GRADE_STRONG:
        headline = "Several signals moved, on a low-confidence night"
    elif downgraded == GRADE_MILD:
        headline = "Mild change on a low-confidence night. No action."
    elif grade == GRADE_STRONG:
        headline = "Several signals moved away from her baseline together"
    elif grade == GRADE_MILD:
        headline = "Mild change from baseline"
    elif grade == GRADE_SINGLE:
        headline = ("Small changes, not enough to act on. No action." if heart_only
                    else "One signal moved on its own. No action." if n_mild == 1
                    else "Small changes, not enough to act on. No action.")
    else:
        headline = "Within her usual range"
    detail = "; ".join(parts) if parts else "All signals were within the usual range for this person."
    if detail:
        detail = detail[0].upper() + detail[1:]
        if not detail.endswith("."):
            detail += "."
    return {"grade": grade, "score": score, "signals": signals, "moved": moved, "headline": headline,
            "detail": detail, "confidence": conf, "rule": rule, "downgraded_from": downgraded}


def score_history(nights: list[dict[str, Any]], mode: str = "auto") -> list[dict[str, Any]]:
    """Score every night in order.

    mode "causal": each night is scored only against earlier nights.
    mode "loo": leave-one-out (retrospective), for short real histories.
    mode "auto": causal once MIN_BASELINE_NIGHTS clean earlier nights exist, leave-one-out before that.
    Nights already graded mild/strong, and low-confidence nights, are kept out of later baselines.
    """
    results: list[dict[str, Any]] = []
    flagged: set[int] = set()
    weak: set[int] = {i for i, n in enumerate(nights)
                      if (n.get("asleep_hours") or n.get("hours")) is not None
                      and (n.get("asleep_hours") or n.get("hours")) < SHORT_SLEEP_HOURS}
    if mode in ("loo", "auto"):
        # first pass: find nights that deviate retrospectively so they do not pollute other baselines
        for i, n in enumerate(nights):
            r = score_night(n, baseline_for(nights, i, "loo", exclude=weak - {i}))
            if r["grade"] in (GRADE_MILD, GRADE_STRONG) or r.get("downgraded_from"):
                flagged.add(i)
    causal_flagged: set[int] = set()
    for i, n in enumerate(nights):
        use = mode
        if mode == "auto":
            clean_before = [j for j in range(i) if j not in causal_flagged and j not in weak]
            use = "causal" if len(clean_before) >= MIN_BASELINE_NIGHTS else "loo"
        excl = (causal_flagged if use == "causal" else flagged) | weak
        base = baseline_for(nights, i, use, exclude=excl - {i})
        r = score_night(n, base)
        r["baseline_mode"] = use
        r["baseline"] = {k: {"median": round(v["median"], 2), "low": round(v["low"], 2),
                             "high": round(v["high"], 2), "n": v["n"]} for k, v in base.items()}
        r["date"] = n.get("date")
        if r["grade"] in (GRADE_MILD, GRADE_STRONG) or r.get("downgraded_from"):
            causal_flagged.add(i)
        results.append(r)
    return results
