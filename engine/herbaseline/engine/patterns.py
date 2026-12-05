"""Pattern matching: which follow-up to ask. Rules, not a trained classifier.

Looks at the most recent scored nights (and optional extra trend inputs) and names the pattern
the deviation resembles. The name only chooses the check-in; it is never shown as a diagnosis.
"""
from __future__ import annotations

from typing import Any

from .signals import Z_MILD, Z_STRONG

PATTERN_TEXT = {
    "infection": "This pattern (warmer, faster heart rate, faster breathing, building over days) can be associated with an infection. Her care team should check.",
    "hypertensive": "The pulse-shape screen suggests a blood pressure check. Postpartum high blood pressure can appear days to weeks after birth, often without a raised heart rate.",
    "hemorrhage": "Heart rate rising quickly with a weakening pulse and no rise in temperature. This flags a pattern that can be associated with blood loss.",
    "heart_failure": "Resting heart rate and night breathing rate creeping up over a week or more while activity falls. This trend can be associated with heart strain.",
    "general": "Several signals have moved away from her baseline without matching a specific pattern.",
}


def _z(result: dict[str, Any], key: str) -> float:
    for s in result.get("signals", []):
        if s["key"] == key:
            return s["z"]
    return 0.0


def _slope(vals: list[float]) -> float:
    n = len(vals)
    if n < 2:
        return 0.0
    mx = (n - 1) / 2
    my = sum(vals) / n
    den = sum((i - mx) ** 2 for i in range(n))
    return sum((i - mx) * (v - my) for i, v in enumerate(vals)) / den if den else 0.0


def match_pattern(recent: list[dict[str, Any]], nights: list[dict[str, Any]] | None = None,
                  extras: dict[str, Any] | None = None) -> dict[str, Any]:
    """recent: scored results, oldest first, ending at the night being judged (use the last 3 to 10).
    nights: the matching feature dicts (for pulse-shape flags, pulse amplitude, activity).
    extras: optional {"intraday": {...}} trend inputs for fast patterns."""
    extras = extras or {}
    nights = nights or [{} for _ in recent]
    cur = recent[-1]
    last3 = recent[-3:]
    evidence: list[str] = []

    # hemorrhage: fast (hours) HR rise with falling pulse amplitude and no temperature rise
    intr = extras.get("intraday") or {}
    if intr.get("hr_rise_bpm", 0) >= 15 and intr.get("amp_drop_pct", 0) >= 25 and _z(cur, "temp") < Z_MILD:
        evidence = [f"resting heart rate up {intr['hr_rise_bpm']:.0f} bpm in {intr.get('hours', 6):.0f} hours",
                    f"pulse amplitude down {intr['amp_drop_pct']:.0f}%", "skin temperature not raised"]
        return {"pattern": "hemorrhage", "evidence": evidence, "text": PATTERN_TEXT["hemorrhage"]}

    # infection: temp up + HR up, with HRV down and/or breathing up, rising over 24 to 72 h
    temp_up = _z(cur, "temp") >= Z_MILD
    hr_up = _z(cur, "hr") >= Z_MILD
    third = _z(cur, "hrv") >= Z_MILD or _z(cur, "resp") >= Z_MILD
    rising = len(last3) >= 2 and (_slope([_z(r, "temp") for r in last3]) > 0.15 or _slope([_z(r, "hr") for r in last3]) > 0.15)
    if temp_up and hr_up and third and (rising or _z(cur, "temp") >= Z_STRONG):
        evidence = ["skin temperature up", "sleeping heart rate up"]
        if _z(cur, "hrv") >= Z_MILD:
            evidence.append("heart rate variability down")
        if _z(cur, "resp") >= Z_MILD:
            evidence.append("breathing rate up")
        if rising:
            evidence.append(f"rising over the last {len(last3)} nights")
        return {"pattern": "infection", "evidence": evidence, "text": PATTERN_TEXT["infection"]}

    # hypertensive: pulse-shape screen positive on 2 or more of the recent nights; HR need not be raised
    pos = [n for n in nights[-4:] if n.get("pulse_screen_positive")]
    if len(pos) >= 2:
        evidence = [f"pulse-shape screen positive on {len(pos)} of the last {len(nights[-4:])} nights"]
        if _z(cur, "hr") < Z_MILD:
            evidence.append("heart rate not raised")
        return {"pattern": "hypertensive", "evidence": evidence, "text": PATTERN_TEXT["hypertensive"]}

    # heart failure trend: slow creep over a week or more
    if len(recent) >= 7:
        hr_tr = _slope([_z(r, "hr") for r in recent[-10:]])
        resp_tr = _slope([_z(r, "resp") for r in recent[-10:]])
        steps = [n.get("steps") for n in nights[-10:] if n.get("steps") is not None]
        act_down = len(steps) >= 6 and _slope(steps) < 0 and steps[-1] < 0.75 * (sum(steps[:3]) / 3)
        if hr_tr > 0.1 and resp_tr > 0.1 and _z(cur, "hr") >= Z_MILD and _z(cur, "resp") >= Z_MILD and _z(cur, "temp") < Z_STRONG and act_down:
            evidence = ["resting heart rate creeping up over a week or more", "night breathing rate up", "daily activity falling"]
            if _z(cur, "spo2") >= Z_MILD:
                evidence.append("oxygen estimate dipping")
            return {"pattern": "heart_failure", "evidence": evidence, "text": PATTERN_TEXT["heart_failure"]}

    moved = cur.get("moved") or []
    return {"pattern": "general", "evidence": [f"{len(moved)} signals off baseline"] if moved else [],
            "text": PATTERN_TEXT["general"]}
