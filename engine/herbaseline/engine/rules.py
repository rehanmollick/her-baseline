"""Clinical threshold rules: cuff readings, shock index and check-in routing.

Thresholds live in clinical_rules.json, which the web app reads too, so both sides route identically.
Flag and route only. Nothing here is a diagnosis.
"""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Any

RULES_PATH = Path(__file__).with_name("clinical_rules.json")


@lru_cache(maxsize=1)
def rules() -> dict[str, Any]:
    return json.loads(RULES_PATH.read_text())


def evaluate_bp(readings: list[dict[str, float]]) -> dict[str, Any]:
    """Route on cuff readings (each {"systolic", "diastolic"}). Uses the lower of the last two
    readings for the same-day threshold (a confirmed elevation) and any single severe reading for urgent."""
    bp = rules()["blood_pressure"]
    if not readings:
        return {"level": 2, "urgency": None, "route": "waiting for a cuff reading", "criterion": None}
    sev, same, low = bp["urgent"], bp["same_day"], bp["low"]
    if any(r["systolic"] >= sev["systolic"] or r["diastolic"] >= sev["diastolic"] for r in readings):
        return {"level": 3, "urgency": "now", "route": "severe-range blood pressure: call now", "criterion": sev["criterion"]}
    if len(readings) < bp["readings_required"]:
        r = readings[-1]
        if r["systolic"] >= same["systolic"] or r["diastolic"] >= same["diastolic"]:
            return {"level": 2, "urgency": None, "route": "first reading is high: second reading needed", "criterion": None}
        return {"level": 2, "urgency": None, "route": "second reading needed", "criterion": None}
    last2 = readings[-2:]
    # a low reading is confirmed by a second one before it routes (a single odd reading is repeated)
    if all(r["systolic"] < low["systolic"] for r in last2):
        return {"level": 3, "urgency": "now", "route": "low blood pressure on two readings: call now", "criterion": low["criterion"]}
    if any(r["systolic"] < low["systolic"] for r in last2):
        return {"level": 2, "urgency": None, "route": "one of two readings was low: repeat in 15 minutes", "criterion": None}
    if all(r["systolic"] >= same["systolic"] or r["diastolic"] >= same["diastolic"] for r in last2):
        return {"level": 3, "urgency": "same_day", "route": "blood pressure above range on two readings, same-day call recommended",
                "criterion": same["criterion"]}
    if any(r["systolic"] >= same["systolic"] or r["diastolic"] >= same["diastolic"] for r in last2):
        return {"level": 2, "urgency": None, "route": "one of two readings was high: repeat in 15 minutes", "criterion": None}
    return {"level": 1, "urgency": None, "route": "blood pressure in range; care team keeps watching", "criterion": None}


def shock_index(heart_rate: float, systolic: float) -> dict[str, Any]:
    si = rules()["shock_index"]
    v = round(heart_rate / systolic, 2)
    if v >= si["urgent"]["value"]:
        return {"value": v, "level": 3, "urgency": "now", "criterion": si["urgent"]["criterion"]}
    if v >= si["flag"]["value"]:
        return {"value": v, "level": 3, "urgency": "same_day", "criterion": si["flag"]["criterion"]}
    return {"value": v, "level": None, "urgency": None, "criterion": None}


def evaluate_checkin(kind: str, answers: dict[str, bool]) -> dict[str, Any]:
    """Route on check-in answers ({question_id: True/False}). First matching routing rule wins."""
    spec = rules()["checkins"][kind]
    groups = {q["group"] for q in spec["questions"] if answers.get(q["id"])}
    for r in spec["routing"]:
        if groups & set(r["when_any_group"]):
            return {"level": r["level"], "urgency": r["urgency"], "route": r["route"], "criterion": r["criterion"],
                    "emergency_first": bool(r.get("emergency_first")),
                    "positive": sorted(k for k, v in answers.items() if v)}
    none = spec["none"]
    return {"level": none["level"], "urgency": None, "route": none["route"], "criterion": None,
            "positive": sorted(k for k, v in answers.items() if v)}


def evaluate_combination(kind: str, answers: dict[str, bool] | None, readings: list[dict[str, float]] | None) -> dict[str, Any] | None:
    """Symptoms and readings judged together (for example headache plus a raised cuff reading)."""
    if not answers or not readings:
        return None
    spec = rules()["checkins"][kind]
    groups = {q["group"] for q in spec["questions"] if answers.get(q["id"])}
    for c in rules().get("combinations", []):
        if c["kind"] != kind or not (groups & set(c["when_any_group"])):
            continue
        th = c["any_reading_at_or_above"]
        if any(x["systolic"] >= th["systolic"] or x["diastolic"] >= th["diastolic"] for x in readings):
            return {"level": c["level"], "urgency": c["urgency"], "route": c["route"], "criterion": c["criterion"],
                    "positive": sorted(k for k, v in answers.items() if v)}
    return None


def evaluate_temperature(temperature_c: float | None) -> dict[str, Any] | None:
    """A thermometer reading she typed in. 38.0 C or more routes the same day on its own, 39.0 C or
    more routes now, and a low reading (under 36.0 C) routes now too."""
    if temperature_c is None:
        return None
    tr = rules()["temperature"]
    tier = None
    if temperature_c >= tr["now_c"]:
        tier = tr["now"]
    elif temperature_c >= tr["same_day_c"]:
        tier = tr["same_day"]
    elif temperature_c < tr["low_c"]:
        tier = tr["low"]
    if tier is None:
        return None
    return {"level": tr["level"], "urgency": tier["urgency"], "route": tier["route"], "criterion": tier["criterion"]}


URGENCY_RANK = {None: 0, "same_day": 1, "now": 2}


def worst(*outcomes: dict[str, Any] | None) -> dict[str, Any] | None:
    best = None
    for o in outcomes:
        if not o or o.get("level") is None:
            continue
        key = (o["level"], URGENCY_RANK.get(o.get("urgency"), 0))
        if best is None or key > (best["level"], URGENCY_RANK.get(best.get("urgency"), 0)):
            best = o
    return best
