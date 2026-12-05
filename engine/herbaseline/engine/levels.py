"""Staged escalation.

Level 0  quiet.
Level 1  watch: clinician only, the mother is not alerted. One deviating night.
Level 2  check-in: the mother's app asks targeted questions or a cuff reading. Deviation sustained
         or rising across 2 consecutive nights, a positive pulse-shape pattern, or a fast intraday pattern.
Level 3  contact care team: only ever from check-in answers, cuff readings or hard thresholds
         (see rules.py; applied by apply_responses below and mirrored in the web app).

assign_levels works from signals alone and so never goes above 2.
"""
from __future__ import annotations

from typing import Any

from .core import GRADE_MILD, GRADE_STRONG
from .signals import Z_STRONG
from .patterns import match_pattern
from . import rules as R

DEVIATING = (GRADE_MILD, GRADE_STRONG)
TWO_NIGHT_SCORE = 110   # combined score of two consecutive deviating nights needed for a check-in
LEVEL_NAMES = {0: "Quiet", 1: "Watch", 2: "Check-in", 3: "Contact care team"}


def assign_levels(results: list[dict[str, Any]], nights: list[dict[str, Any]] | None = None,
                  extras_by_index: dict[int, dict[str, Any]] | None = None) -> list[dict[str, Any]]:
    """Add level, level_reason, pattern and streak to each scored night (returns new dicts)."""
    nights = nights or [{} for _ in results]
    extras_by_index = extras_by_index or {}
    out: list[dict[str, Any]] = []
    streak = 0
    prev_level = 0
    single_streak: dict[str, int] = {}
    for i, r in enumerate(results):
        r = dict(r)
        dev = r["grade"] in DEVIATING
        streak = streak + 1 if dev else 0
        pat = match_pattern(results[max(0, i - 9): i + 1], nights[max(0, i - 20): i + 1], extras_by_index.get(i))
        level, reason = 0, "Within her usual range."
        if dev:
            level = 1
            reason = "One night away from baseline. Watching quietly; she is not alerted."
            prev = results[i - 1] if i else None
            if streak >= 2 and prev is not None:
                rising = r["score"] >= prev["score"] + 10
                # an illness keeps pushing the same signals; noise picks different ones each night
                shared = sorted(set(r.get("moved") or []) & set(prev.get("moved") or []))
                # sustained is not enough on its own: the two nights together must be substantial
                substantial = r["score"] + prev["score"] >= TWO_NIGHT_SCORE
                if shared and substantial and (r["grade"] == GRADE_STRONG or rising):
                    level = 2
                    reason = (f"Away from baseline {streak} nights in a row"
                              + (" and rising." if rising else ".") + " Time to ask her how she feels.")
                elif not shared:
                    reason = f"Off baseline {streak} nights, but different signals each night. Still watching quietly."
                elif not substantial:
                    reason = f"Off baseline {streak} nights, but the change is small. Still watching quietly."
                else:
                    reason = f"Mild change for {streak} nights, not rising. Still watching quietly."
        # patterns that escalate on their own evidence
        if level == 0 and nights[i].get("pulse_screen_positive") and pat["pattern"] != "hypertensive":
            level = 1
            reason = "Her pulse shape drifted on one night. Watching quietly; a second night would prompt a cuff reading."
            pat = {"pattern": "pulse_watch", "evidence": ["pulse-shape drift past the threshold on 1 night"],
                   "text": "Her pulse shape drifted from her own baseline on one night. One night alone is not acted on."}
        if pat["pattern"] == "hypertensive":
            level = max(level, 2)
            reason = "Her pulse shape has drifted on 2 or more nights. A cuff reading is the next step."
        if pat["pattern"] == "hemorrhage":
            level = max(level, 2)
            reason = "Heart rate rising fast with a weakening pulse. A quick bleeding check and cuff reading are the next step."
        if pat["pattern"] == "heart_failure":
            level = max(level, 2)
            reason = "Slow upward trend over more than a week. Time to ask about breathing and swelling."
        # absolute limits on one night, whatever her baseline
        lim = R.rules()["band_limits"]
        n_i = nights[i]
        over = []
        if (n_i.get("hr") or 0) >= lim["sleeping_hr_bpm"]:
            over.append(f"sleeping heart rate {n_i['hr']:.0f} bpm (limit {lim['sleeping_hr_bpm']})")
        if (n_i.get("resp") or 0) >= lim["sleeping_resp_brpm"]:
            over.append(f"sleeping breathing rate {n_i['resp']:.0f} breaths/min (limit {lim['sleeping_resp_brpm']})")
        if over and level < 2:
            level = 2
            reason = "Above an absolute limit on one night: " + "; ".join(over) + ". Time to ask her how she feels."
            r["headline"] = "Above an absolute limit"
            r["hard_limit"] = over
        # the same single signal clearly off, alone, three nights running: worth a quiet watch
        strong_now = {s["key"] for s in r.get("signals", []) if s["z"] >= Z_STRONG}
        single_streak = {k: single_streak.get(k, 0) + 1 for k in strong_now}
        persistent = sorted(k for k, v in single_streak.items() if v >= 3)
        if level == 0 and persistent and not r.get("downgraded_from"):
            level = 1
            label = next(s["label"] for s in r["signals"] if s["key"] == persistent[0])
            reason = f"One signal ({label}) has been clearly off her baseline for {single_streak[persistent[0]]} nights running. Watching quietly; she is not alerted."
            r["headline"] = "One signal, off for several nights"
            r["persistent_single"] = persistent
            pat = {"pattern": "persistent_single", "evidence": [f"{label} clearly off for {single_streak[persistent[0]]} nights running"],
                   "text": "One signal has stayed off her baseline on its own for several nights. Nothing else has moved with it, so she is not asked anything yet."}
        if level == 0 and prev_level >= 1:
            reason = ("Back within her usual range." if r["grade"] == "none"
                      else "No longer enough to watch: " + r["rule"].split(";")[0] + ".")
        elif level == 0 and r["grade"] == "single":
            reason = r["rule"][0].upper() + r["rule"][1:] + "."
        if r.get("downgraded_from") and level <= 1:
            reason = ("Low-confidence night (" + ", ".join(r["confidence"]["reasons"]) + "), so it is stepped down one grade. "
                      + ("Watching quietly; she is not alerted." if level == 1 else "No action."))
        # when a pattern (not the nightly deviation) raised the level, lead with the pattern
        if level >= 1 and not dev:
            r["headline"] = {"hypertensive": "Pulse shape changed on 2 or more nights",
                             "pulse_watch": "Pulse shape changed on one night",
                             "hemorrhage": "Fast change over the last few hours",
                             "heart_failure": "Slow upward trend over more than a week"}.get(pat["pattern"], r["headline"])
            r["detail"] = "; ".join(pat["evidence"]).capitalize() + "." if pat["evidence"] else r["detail"]
        r.update({"level": level, "level_name": LEVEL_NAMES[level], "level_reason": reason, "streak": streak,
                  "pattern": pat["pattern"] if level >= 1 else None,
                  "pattern_evidence": pat["evidence"] if level >= 1 else [],
                  "pattern_text": pat["text"] if level >= 1 else None,
                  "checkin_kind": pat["pattern"] if level >= 2 else None,
                  "hard_limit": r.get("hard_limit"), "persistent_single": r.get("persistent_single"),
                  "resolved": level == 0 and prev_level >= 1})
        prev_level = level
        out.append(r)
    return out


def apply_responses(engine_level: int, checkin_kind: str | None, answers: dict[str, bool] | None = None,
                    cuff: list[dict[str, float]] | None = None, heart_rate: float | None = None,
                    temperature_c: float | None = None) -> dict[str, Any]:
    """Combine the signal-based level with what the mother reported. This is the only path to Level 3."""
    if engine_level < 2 or not checkin_kind:
        return {"level": engine_level, "urgency": None, "route": None, "criterion": None, "status": "none"}
    spec = R.rules()["checkins"][checkin_kind]
    needs_cuff = bool(spec.get("needs_cuff"))
    got_answers = answers is not None
    outcomes = []
    if got_answers:
        outcomes.append(R.evaluate_checkin(checkin_kind, answers))
        outcomes.append(R.evaluate_temperature(temperature_c))
    bp = None
    if cuff:
        bp = R.evaluate_bp(cuff)
        outcomes.append(bp)
        # symptoms and readings together can be more urgent than either alone
        outcomes.append(R.evaluate_combination(checkin_kind, answers, cuff))
        # the postpartum shock index applies whatever prompted the cuff reading
        if heart_rate:
            si = R.shock_index(heart_rate, cuff[-1]["systolic"])
            if si["level"]:
                outcomes.append({**si, "route": f"shock index {si['value']}: " + ("call now" if si["urgency"] == "now" else "same-day call recommended")})
    waiting = (not got_answers) or (needs_cuff and (not cuff or len(cuff) < R.rules()["blood_pressure"]["readings_required"]))
    best = R.worst(*outcomes)
    if best and best["level"] >= 3:
        return {**best, "status": "routed"}
    if waiting or (bp and bp["level"] == 2):
        return {"level": 2, "urgency": None, "route": (bp or {}).get("route") or "waiting for her answers",
                "criterion": None, "status": "waiting"}
    return {"level": 1, "urgency": None, "route": (best or {}).get("route") or spec["none"]["route"],
            "criterion": None, "status": "reassured"}
