"""Patient state at a point on the demo clock.

Combines the signal-based timeline (levels 0 to 2) with what the mother reported (check-in answers,
cuff readings) and care-team events. This is the reference implementation; the web app has the same
logic in TypeScript (web/lib/state.ts) and is tested against vectors generated from this file.
"""
from __future__ import annotations

from typing import Any

from .engine.levels import apply_responses

ANSWER_TTL_MS = 72 * 3600 * 1000
UNDER_CARE_MS = 5 * 24 * 3600 * 1000


def state_at(patient: dict[str, Any], t: int, live: list[dict[str, Any]] | None = None) -> dict[str, Any]:
    """patient: artifact dict with "timeline", "scripted" and "care". live: responses entered in the
    app (same shape as scripted responses); when present for an episode they replace the script."""
    entries = [e for e in patient["timeline"] if e["t"] <= t]
    responses_all = sorted((patient.get("scripted") or []) , key=lambda r: r["t"])
    live = sorted(live or [], key=lambda r: r["t"])
    # care-team events: scripted ones, plus an acknowledgement clicked live in the clinician view
    live_care = [c for c in live if str(c.get("type", "")).startswith("care_") and c["t"] <= t]
    live = [r for r in live if not str(r.get("type", "")).startswith("care_")]
    care = sorted([c for c in (patient.get("care") or []) if c["t"] <= t] + live_care, key=lambda c: c["t"])

    cur = entries[-1] if entries else None
    episode: dict[str, Any] | None = None
    outcome: dict[str, Any] | None = None
    routed: dict[str, Any] | None = None
    resolved_t: int | None = None

    def outcome_for(ep: dict[str, Any], upto: int) -> dict[str, Any]:
        lv = [r for r in live if ep["start_t"] <= r["t"] <= upto]
        src = lv if lv else [r for r in responses_all if ep["start_t"] <= r["t"] <= upto]
        answers_r = [r for r in src if r["type"] == "checkin"]
        cuffs = [r for r in src if r["type"] == "cuff"]
        answers = answers_r[-1]["answers"] if answers_r else None
        hr = next((c.get("heart_rate") for c in reversed(cuffs) if c.get("heart_rate")), None)
        o = apply_responses(2, ep["kind"], answers=answers,
                            cuff=[{"systolic": c["systolic"], "diastolic": c["diastolic"]} for c in cuffs] or None,
                            heart_rate=hr,
                            temperature_c=answers_r[-1].get("temperature_c") if answers_r else None)
        o["temperature_c"] = answers_r[-1].get("temperature_c") if answers_r else None
        # a one-tap answer in her own words ("rough night, I'm fine"): context for the nurse, routes like all-no
        o["quick"] = answers_r[-1].get("quick") if answers_r else None
        if o["quick"] == "rough_night" and o["level"] < 3:
            # she was not asked the symptom questions: say so instead of "no symptoms reported"
            o["route"] = "one-tap answer: rough night, she says she is fine; no symptom questions were answered"
        o["answers"] = answers
        o["cuff"] = cuffs
        o["answered_t"] = max([r["t"] for r in src], default=None)
        o["source"] = "live" if lv else ("scripted" if src else None)
        return o

    for e in entries:
        if routed:
            res = next((c for c in care if c["type"] == "care_resolved" and c["t"] >= routed["t"] and c["t"] <= e["t"]), None)
            if res:
                resolved_t = res["t"]
                routed = None
                episode = None
            else:
                continue
        if episode is None and e["level"] >= 2 and not (resolved_t and e["t"] - resolved_t < UNDER_CARE_MS):
            episode = {"start_t": e["t"], "kind": e["checkin_kind"], "entry": e}
        elif episode is not None and e["level"] == 0:
            episode = None
        elif (episode is not None and e["level"] >= 2 and episode["kind"] == "general"
              and e["checkin_kind"] not in (None, "general")):
            # the pattern became specific: a new, targeted check-in replaces the general one
            episode = {"start_t": e["t"], "kind": e["checkin_kind"], "entry": e}
        if episode is not None:
            o = outcome_for(episode, e["t"])
            if o["level"] >= 3:
                routed = {"t": o["answered_t"], **o}

    if routed:
        res = next((c for c in care if c["type"] == "care_resolved" and c["t"] >= routed["t"]), None)
        if res:
            resolved_t = res["t"]
            routed = None
            episode = None

    level = cur["level"] if cur else 0
    status = "quiet" if level == 0 else "watch"
    urgency = None
    route = None
    criterion = None
    prompt = None
    if episode is not None:
        outcome = outcome_for(episode, t)
        if outcome["level"] < 3 and outcome["answered_t"] and t - outcome["answered_t"] > ANSWER_TTL_MS and level >= 2:
            outcome = {"level": 2, "status": "waiting", "urgency": None, "route": "pattern continues: a new check-in is due",
                       "criterion": None, "answers": None, "cuff": [], "answered_t": None, "source": None}
        level = outcome["level"]
        urgency, route, criterion = outcome.get("urgency"), outcome.get("route"), outcome.get("criterion")
        status = {"waiting": "checkin", "routed": "routed", "reassured": "reassured"}.get(outcome["status"], "watch")
        if status == "checkin":
            prompt = {"kind": episode["kind"], "since_t": episode["start_t"]}
    elif resolved_t and t - resolved_t < UNDER_CARE_MS:
        level = min(level, 1)
        status = "under_care"
    ack = None
    if status == "routed":
        ack = next((c for c in care if c["type"] == "care_ack" and c["t"] >= outcome["answered_t"]), None)
    # the care team reaching out about an unanswered check-in (clicked live in the clinician view)
    outreach = None
    if episode is not None:
        outreach = next((c for c in reversed(care) if c["type"] == "care_outreach" and c["t"] >= episode["start_t"]), None)
    return {
        "outreach": {"t": outreach["t"], "text": outreach.get("text")} if outreach else None,
        "level": level, "status": status, "urgency": urgency, "route": route, "criterion": criterion,
        "entry_t": cur["t"] if cur else None, "score": cur["score"] if cur else 0,
        "episode": {"kind": episode["kind"], "start_t": episode["start_t"]} if episode else None,
        "prompt": prompt, "answers": (outcome or {}).get("answers"), "cuff": (outcome or {}).get("cuff") or [],
        "acknowledged_t": ack["t"] if ack else None,
        "temperature_c": (outcome or {}).get("temperature_c"),
        "quick": (outcome or {}).get("quick"),
        "emergency_first": bool((outcome or {}).get("emergency_first")) if status == "routed" else False,
    }
