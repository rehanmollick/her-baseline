"""The demo stories, end to end, against the built artifacts: signals -> levels -> responses -> routing."""
import datetime as dt
import json
from pathlib import Path

import pytest

from herbaseline.state import state_at

ART = Path(__file__).resolve().parents[2] / "web" / "public" / "artifacts"
TZ = dt.timezone(dt.timedelta(hours=-6))


def T(s: str) -> int:
    return int(dt.datetime.fromisoformat(s).replace(tzinfo=TZ).timestamp() * 1000)


def patient(pid: str) -> dict:
    return json.loads((ART / "patients" / f"{pid}.json").read_text())


def moment(p: dict, label_part: str) -> int:
    return next(m["t"] for m in p["key_moments"] if label_part.lower() in m["label"].lower())


def test_s01_watch_then_checkin_then_routed_same_day():
    p = patient("S-01")
    assert state_at(p, T("2026-11-28T09:00"))["level"] == 0
    s = state_at(p, T("2026-11-29T08:00"))
    assert (s["level"], s["status"], s["prompt"]) == (1, "watch", None)       # clinician only: no prompt for her
    s = state_at(p, T("2026-11-30T07:30"))
    assert (s["level"], s["status"]) == (2, "checkin") and s["prompt"]["kind"] == "infection"
    s = state_at(p, T("2026-11-30T08:10"))
    assert (s["level"], s["status"], s["urgency"]) == (3, "routed", "same_day")
    assert "breast" in s["route"] and "same-day" in s["route"]
    assert state_at(p, T("2026-12-04T12:00"))["status"] == "under_care"


def test_s01_live_answers_replace_the_script():
    p = patient("S-01")
    live = [{"t": T("2026-11-30T07:25"), "type": "checkin", "kind": "infection", "answers": {}}]
    s = state_at(p, T("2026-11-30T09:00"), live)
    assert (s["level"], s["status"]) == (1, "reassured")
    live = [{"t": T("2026-11-30T07:25"), "type": "checkin", "kind": "infection", "answers": {"uterine": True}}]
    assert "uterine" in state_at(p, T("2026-11-30T09:00"), live)["route"]


def test_s02_pulse_screen_then_cuff_then_call_now():
    p = patient("S-02")
    s = state_at(p, T("2026-11-30T08:00"))
    assert (s["level"], s["prompt"]) == (1, None)                              # one positive night: watch only
    s = state_at(p, T("2026-12-01T07:30"))
    assert s["level"] == 2 and s["prompt"]["kind"] == "hypertensive"
    s = state_at(p, T("2026-12-01T07:55"))                                      # she reported a headache: already same-day
    assert (s["level"], s["urgency"]) == (3, "same_day")
    s = state_at(p, T("2026-12-01T08:04"))                                      # 152/96 in: headache plus a raised reading is call-now
    assert (s["level"], s["urgency"]) == (3, "now") and len(s["cuff"]) == 1
    assert "140/90" in s["criterion"]
    s = state_at(p, T("2026-12-01T08:10"))                                      # 164/108
    assert (s["level"], s["urgency"]) == (3, "now")
    assert "160" in s["criterion"]


def test_s02_in_range_cuff_readings_reassure():
    p = patient("S-02")
    live = [{"t": T("2026-12-01T07:25"), "type": "checkin", "kind": "hypertensive", "answers": {}},
            {"t": T("2026-12-01T07:27"), "type": "cuff", "systolic": 118, "diastolic": 76},
            {"t": T("2026-12-01T07:33"), "type": "cuff", "systolic": 121, "diastolic": 78}]
    s = state_at(p, T("2026-12-01T07:40"), live)
    assert (s["level"], s["status"]) == (1, "reassured")


def test_s02_symptoms_route_even_with_an_in_range_cuff():
    p = patient("S-02")
    live = [{"t": T("2026-12-01T07:25"), "type": "checkin", "kind": "hypertensive", "answers": {"headache": True, "vision": True}},
            {"t": T("2026-12-01T07:27"), "type": "cuff", "systolic": 118, "diastolic": 76},
            {"t": T("2026-12-01T07:33"), "type": "cuff", "systolic": 120, "diastolic": 78}]
    s = state_at(p, T("2026-12-01T07:40"), live)
    assert (s["level"], s["urgency"]) == (3, "same_day")


def test_live_acknowledgement_from_the_clinician_view():
    p = patient("S-01")
    live = [{"t": T("2026-11-30T07:25"), "type": "checkin", "kind": "infection", "answers": {"breast_red": True}},
            {"t": T("2026-11-30T07:31"), "type": "care_ack", "text": "Acknowledged in the clinician view"}]
    s = state_at(p, T("2026-11-30T07:35"), live)
    assert s["status"] == "routed" and s["acknowledged_t"] == T("2026-11-30T07:31")
    assert state_at(p, T("2026-11-30T07:28"), live)["acknowledged_t"] is None


def test_s03_fast_pattern_flag_and_shock_index():
    p = patient("S-03")
    flag = next(e for e in p["timeline"] if e["kind"] == "intraday")
    assert flag["date"] == "2026-12-01" and flag["checkin_kind"] == "hemorrhage"
    assert state_at(p, flag["t"] - 3600_000)["level"] == 0
    assert state_at(p, flag["t"] + 60_000)["prompt"]["kind"] == "hemorrhage"
    s = state_at(p, flag["t"] + 20 * 60_000)
    assert (s["level"], s["urgency"]) == (3, "now") and s["emergency_first"]
    cuff = s["cuff"][-1]
    assert cuff["heart_rate"] / cuff["systolic"] >= 1.0


def test_s04_general_checkin_reassures_then_targeted_checkin_routes():
    p = patient("S-04")
    first = moment(p, "general questions")
    s = state_at(p, first)
    assert s["prompt"]["kind"] == "general"
    s = state_at(p, first + 2 * 3600_000)
    assert (s["level"], s["status"]) == (1, "reassured")
    second = moment(p, "targeted check-in")
    assert second - first >= 36 * 3600_000
    assert state_at(p, second)["prompt"]["kind"] == "heart_failure"
    # she answers the targeted check-in two and a half hours after it is sent
    assert state_at(p, second + 2 * 3600_000)["status"] == "checkin"
    s = state_at(p, second + 3 * 3600_000)
    assert (s["level"], s["urgency"]) == (3, "same_day")


def test_r01_green_at_default_clock_and_rough_nights_never_prompt_her():
    p = patient("R-01")
    idx = json.loads((ART / "index.json").read_text())
    assert state_at(p, idx["demo"]["default"])["level"] == 0
    for day, hhmm in (("2026-11-26", "12:00"), ("2026-11-29", "12:00")):
        s = state_at(p, T(f"{day}T{hhmm}"))
        assert (s["level"], s["prompt"]) == (1, None)
    assert state_at(p, T("2026-11-27T12:00"))["level"] == 0


@pytest.mark.parametrize("pid", ["S-01", "S-02", "S-03", "S-04"])
def test_every_simulated_patient_is_quiet_before_its_story(pid):
    p = patient(pid)
    assert state_at(p, T("2026-11-22T12:00"))["level"] == 0
    assert p["tag"] == "Simulated"


def test_no_identifiers_in_artifacts():
    import re
    for f in ART.rglob("*.json"):
        text = f.read_text()
        assert not re.search(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", text), f.name
        assert "sbak_" not in text
        for key in ('"name"', '"email"', '"birthday"'):
            if f.name in ("pulse_model.json",):   # model card has feature names
                continue
            assert key not in text, (f.name, key)


def test_thermometer_reading_routes_on_its_own_and_reaches_the_clinician():
    p = patient("S-01")
    live = [{"t": T("2026-11-30T07:25"), "type": "checkin", "kind": "infection", "answers": {}, "temperature_c": 38.6}]
    s = state_at(p, T("2026-11-30T07:30"), live)
    assert (s["level"], s["urgency"]) == (3, "same_day") and "38.0" in s["criterion"]
    assert s["temperature_c"] == 38.6
    live[0]["temperature_c"] = 37.2
    assert state_at(p, T("2026-11-30T07:30"), live)["level"] == 1
    assert state_at(p, T("2026-11-30T09:00"))["temperature_c"] == 38.4      # the scripted answer carries one too


def test_one_tap_rough_night_reassures_and_reaches_the_clinician():
    p = patient("S-04")
    first = moment(p, "general questions")
    live = [{"t": first + 60_000, "type": "checkin", "kind": "general", "answers": {}, "quick": "rough_night"}]
    s = state_at(p, first + 2 * 60_000, live)
    assert (s["level"], s["status"], s["quick"]) == (1, "reassured", "rough_night")


def test_care_team_outreach_on_an_unanswered_checkin_is_recorded():
    p = patient("S-04")
    end = moment(p, "targeted check-in") + 2 * 3600_000     # sent, not yet answered
    assert state_at(p, end)["status"] == "checkin" and state_at(p, end)["outreach"] is None
    live = [{"t": end - 3600_000, "type": "care_outreach", "text": "Left a message"}]
    s = state_at(p, end, live)
    assert s["status"] == "checkin" and s["outreach"]["text"] == "Left a message"


def test_no_moved_signal_is_printed_inside_its_own_range():
    import re
    for f in (ART / "patients").glob("*.json"):
        p = json.loads(f.read_text())
        for n in p["nights"]:
            for s in n["result"]["signals"]:
                if s["direction"] == "usual":
                    continue
                m = re.search(r" ([\d.]+) [^,]*, usually (?:about )?([\d.]+)(?: to ([\d.]+))?", s["text"])
                assert m, s["text"]
                v, lo, hi = float(m.group(1)), float(m.group(2)), float(m.group(3) or m.group(2))
                assert not (lo <= v <= hi), (p["id"], n["date"], s["text"])
