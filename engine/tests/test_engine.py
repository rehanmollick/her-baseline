"""Property tests for the engine on synthetic nights."""
import random

from herbaseline.engine import apply_responses, run
from herbaseline.engine import rules as R
from herbaseline.engine.core import score_history


def healthy(n=20, seed=1):
    rng = random.Random(seed)
    return [{"date": f"d{i:02d}", "hours": 7.5, "asleep_hours": 7.0,
             "hr": 66 + rng.gauss(0, 1.2), "hrv": 45 * (1 + rng.gauss(0, 0.1)), "resp": 15.5 + rng.gauss(0, 0.3),
             "temp": 34.6 + rng.gauss(0, 0.15), "spo2": 96 + rng.gauss(0, 0.6)} for i in range(n)]


def test_healthy_baseline_stays_quiet():
    """Healthy noise: never a check-in, and a quiet watch on fewer than 1 night in 20."""
    watch = total = 0
    for seed in range(40):
        res = run(healthy(seed=seed))
        assert max(r["level"] for r in res) <= 1
        watch += sum(r["level"] == 1 for r in res)
        total += len(res)
    assert watch / total < 0.05


def test_single_signal_never_raises_level():
    for key, delta in [("hr", 15), ("temp", 2.0), ("resp", 5), ("hrv", -30), ("spo2", -8)]:
        nights = healthy(seed=3)
        nights[-1].update(hr=66, hrv=45, resp=15.5, temp=34.6, spo2=96)  # exactly typical, then move one
        nights[-1][key] += delta
        res = run(nights)
        assert res[-1]["level"] == 0, key
        assert res[-1]["grade"] == "single", key
        assert res[-1]["score"] < 25


def test_two_strong_signals_flag_and_persist_to_level_2():
    nights = healthy(seed=4)
    for i, k in ((-2, 1.0), (-1, 1.6)):
        nights[i]["hr"] += 6 * k
        nights[i]["temp"] += 0.8 * k
    res = run(nights)
    assert res[-2]["level"] == 1 and res[-2]["grade"] == "strong"
    assert res[-1]["level"] == 2
    assert res[-1]["checkin_kind"] is not None


def test_signals_only_never_reach_level_3():
    nights = healthy(seed=5)
    for i in range(-4, 0):
        nights[i].update(hr=110, temp=38.5, resp=28, hrv=10, spo2=88)
    assert max(r["level"] for r in run(nights)) == 2


def test_infection_pattern_named_when_temp_and_hr_rise():
    nights = healthy(seed=6)
    for i, k in ((-3, 0.6), (-2, 1.0), (-1, 1.5)):
        nights[i]["temp"] += 0.9 * k
        nights[i]["hr"] += 7 * k
        nights[i]["resp"] += 1.5 * k
        nights[i]["hrv"] *= 1 - 0.25 * k
    res = run(nights)
    assert res[-1]["level"] == 2
    assert res[-1]["pattern"] == "infection"


def test_missing_signals_are_skipped():
    nights = healthy(seed=7)
    for n in nights:
        n["temp"] = None
        n["spo2"] = None
    res = score_history(nights)
    assert all({s["key"] for s in r["signals"]} <= {"hr", "hrv", "resp"} for r in res)


def test_short_sleep_downweights():
    nights = healthy(seed=8)
    nights[-1].update(asleep_hours=3.5, hr=nights[-1]["hr"] + 6, temp=nights[-1]["temp"] + 0.8)
    r = run(nights)[-1]
    assert r["confidence"]["label"] == "low"
    assert r["downgraded_from"] == "strong" and r["grade"] == "mild"   # stepped down one grade, not silenced
    assert r["level"] == 1


def test_flagged_nights_do_not_drag_the_baseline():
    nights = healthy(n=24, seed=9)
    for i in range(-5, 0):
        nights[i]["hr"] += 8
        nights[i]["temp"] += 1.0
    res = run(nights, "causal")
    assert all(r["grade"] == "strong" for r in res[-5:])
    assert abs(res[-1]["baseline"]["hr"]["median"] - 66) < 2


def test_blood_pressure_thresholds():
    assert R.evaluate_bp([{"systolic": 152, "diastolic": 96}])["level"] == 2          # needs a second reading
    two = R.evaluate_bp([{"systolic": 152, "diastolic": 96}, {"systolic": 148, "diastolic": 94}])
    assert (two["level"], two["urgency"]) == (3, "same_day")
    sev = R.evaluate_bp([{"systolic": 152, "diastolic": 96}, {"systolic": 164, "diastolic": 108}])
    assert (sev["level"], sev["urgency"]) == (3, "now")
    assert R.evaluate_bp([{"systolic": 139, "diastolic": 89}, {"systolic": 138, "diastolic": 88}])["level"] == 1
    assert R.evaluate_bp([{"systolic": 118, "diastolic": 112}])["urgency"] == "now"   # diastolic alone
    assert R.evaluate_bp([{"systolic": 140, "diastolic": 80}, {"systolic": 141, "diastolic": 79}])["urgency"] == "same_day"


def test_shock_index_rule_of_ones():
    assert R.shock_index(80, 120)["level"] is None
    assert R.shock_index(108, 118)["urgency"] == "same_day"   # 0.92
    assert R.shock_index(118, 104)["urgency"] == "now"        # 1.13


def test_checkin_routing_separates_sources():
    r = R.evaluate_checkin("infection", {"breast_pain": True, "fever_chills": True})
    assert r["level"] == 3 and "breast" in r["route"]
    r = R.evaluate_checkin("infection", {"uterine": True})
    assert "uterine" in r["route"]
    r = R.evaluate_checkin("infection", {"wound": True})
    assert "wound" in r["route"]
    r = R.evaluate_checkin("infection", {})
    assert r["level"] == 1


def test_level_3_only_from_responses():
    assert apply_responses(2, "infection")["level"] == 2
    assert apply_responses(2, "infection", answers={"breast_red": True})["level"] == 3
    assert apply_responses(2, "infection", answers={})["level"] == 1
    assert apply_responses(1, None, answers={"breast_red": True})["level"] == 1
    out = apply_responses(2, "hypertensive", answers={})
    assert out["level"] == 2 and out["status"] == "waiting"      # no symptoms: still needs the cuff
    out = apply_responses(2, "hypertensive", answers={"swelling": True})
    assert (out["level"], out["urgency"]) == (3, "same_day")     # new face or hand swelling routes on its own
    out = apply_responses(2, "hypertensive", answers={"headache": True},
                          cuff=[{"systolic": 118, "diastolic": 76}, {"systolic": 120, "diastolic": 78}])
    assert (out["level"], out["urgency"]) == (3, "same_day")     # symptoms route even when the cuff is in range
    out = apply_responses(2, "hypertensive", answers={}, cuff=[{"systolic": 152, "diastolic": 96}, {"systolic": 164, "diastolic": 108}])
    assert (out["level"], out["urgency"]) == (3, "now")
    out = apply_responses(2, "hemorrhage", answers={}, cuff=[{"systolic": 104, "diastolic": 60}, {"systolic": 102, "diastolic": 60}], heart_rate=112)
    assert out["level"] == 3 and out["urgency"] == "now"


def test_pulse_screen_one_night_watches_two_nights_ask_for_cuff():
    nights = healthy(seed=11)
    nights[-2]["pulse_screen_positive"] = True
    res = run(nights)
    assert res[-2]["level"] == 1 and res[-2]["pattern"] == "pulse_watch"
    nights[-1]["pulse_screen_positive"] = True
    res = run(nights)
    assert res[-1]["level"] == 2 and res[-1]["checkin_kind"] == "hypertensive"


def test_slow_creep_is_named_heart_failure_trend_not_acute():
    import random
    rng = random.Random(2)
    nights = healthy(n=30, seed=12)
    for i, n in enumerate(nights):
        n["steps"] = 3800 + rng.gauss(0, 300)
        k = max(0, i - 16) / 12
        n["hr"] += 9 * k
        n["resp"] += 2.4 * k
        n["steps"] *= 1 - 0.5 * k
    res = run(nights, "causal")
    first = next(r for r in res if r["level"] == 2)
    assert first["pattern"] == "heart_failure"
    # an acute two-night change with the same size is not called a slow trend
    acute = healthy(n=30, seed=12)
    for n in acute:
        n["steps"] = 3800
    for n in acute[-2:]:
        n["hr"] += 9
        n["resp"] += 2.4
        n["steps"] = 1500
    assert run(acute, "causal")[-1]["pattern"] != "heart_failure"


def test_intraday_fast_pattern_flags_once():
    from herbaseline.engine.intraday import detect_fast_pattern
    rng = random.Random(3)
    step, day = 15 * 60000, 86400000
    samples = []
    for i in range(10 * 96):
        t = i * step
        hod = (t % day) / 3600000
        if hod < 7 or hod > 22:
            continue
        sev = max(0.0, min(1.0, (t - (9 * day + 9 * 3600000)) / (5 * 3600000)))
        samples.append({"t": t, "hr": 78 + rng.gauss(0, 3) + 30 * sev, "amp": (1 + rng.gauss(0, 0.05)) * (1 - 0.45 * sev), "temp": 33.8})
    flags = detect_fast_pattern(samples)
    assert len(flags) == 1
    assert 9 * day + 10 * 3600000 < flags[0]["t"] < 9 * day + 15 * 3600000
    # a rise in heart rate alone (exercise, a fever) is not this pattern
    for s in samples:
        s["amp"] = 1.0
    assert detect_fast_pattern(samples) == []


def test_red_flag_answers_route_now():
    r = R.evaluate_checkin("infection", {"breast_pain": True, "very_unwell": True})
    assert (r["level"], r["urgency"]) == (3, "now")
    r = R.evaluate_checkin("heart_failure", {"chest_pain_rest": True})
    assert (r["urgency"], r["emergency_first"]) == ("now", True)
    r = R.evaluate_checkin("hemorrhage", {"bleeding_heavy": True})
    assert (r["urgency"], r["emergency_first"]) == ("now", True)


def test_low_blood_pressure_is_confirmed_before_it_routes():
    assert R.evaluate_bp([{"systolic": 84, "diastolic": 50}])["level"] == 2
    assert R.evaluate_bp([{"systolic": 84, "diastolic": 50}, {"systolic": 112, "diastolic": 70}])["level"] == 2
    out = R.evaluate_bp([{"systolic": 84, "diastolic": 50}, {"systolic": 86, "diastolic": 52}])
    assert (out["level"], out["urgency"]) == (3, "now")


def test_printed_usual_range_never_contradicts_the_flag():
    for seed in range(30):
        for r in run(healthy(seed=seed)):
            for s in r["signals"]:
                outside = s["value"] < s["usual_low"] + 0.011 or s["value"] > s["usual_high"] - 0.011
                if s["direction"] != "usual":
                    assert outside, s


def test_shock_index_applies_to_any_cuff_reading_with_a_pulse():
    out = apply_responses(2, "hypertensive", answers={}, heart_rate=110,
                          cuff=[{"systolic": 95, "diastolic": 60}, {"systolic": 96, "diastolic": 60}])
    assert (out["level"], out["urgency"]) == (3, "now") and "shock index" in out["route"]
    out = apply_responses(2, "hypertensive", answers={}, heart_rate=72,
                          cuff=[{"systolic": 118, "diastolic": 76}, {"systolic": 120, "diastolic": 78}])
    assert out["level"] == 1


def test_thermometer_tiers():
    assert R.evaluate_temperature(37.4) is None
    assert R.evaluate_temperature(38.0)["urgency"] == "same_day"
    assert R.evaluate_temperature(39.2)["urgency"] == "now"
    assert R.evaluate_temperature(35.4)["urgency"] == "now"          # a low reading with a changed pattern is a sepsis warning sign
    assert R.evaluate_temperature(None) is None


def test_absolute_limit_sends_a_checkin_on_one_night():
    nights = healthy(seed=13)
    nights[-1].update(hr=66, hrv=45, resp=15.5, temp=34.6, spo2=96)
    nights[-1]["resp"] = 27.0                      # one signal alone, but above the absolute limit
    r = run(nights)[-1]
    assert r["level"] == 2 and r["hard_limit"]
    assert "absolute limit" in r["level_reason"].lower()


def test_same_single_signal_three_nights_running_becomes_a_watch():
    nights = healthy(seed=14)
    for n in nights[-3:]:
        n.update(hr=66 + 6, hrv=45, resp=15.5, temp=34.6, spo2=96)   # heart rate alone, clearly off
    res = run(nights)
    assert [r["level"] for r in res[-3:]] == [0, 0, 1]
    assert res[-1]["persistent_single"] == ["hr"]


def test_value_at_the_edge_of_the_band_does_not_count_as_moved():
    for seed in range(30):
        for r in run(healthy(seed=seed)):
            for s in r["signals"]:
                if s["direction"] != "usual":
                    gap = min(abs(s["value"] - s["usual_low"]), abs(s["value"] - s["usual_high"]))
                    assert gap >= {"hr": 0.5, "hrv": 1.0, "resp": 0.1, "temp": 0.05, "spo2": 0.5}[s["key"]] - 0.011, s


def test_symptoms_and_readings_together_are_more_urgent_than_either_alone():
    """From the clinical review: headache with 150/98 must not read 'today'."""
    headache = {"headache": True, "vision": False, "upper_pain": False, "swelling": False}
    none = {"headache": False, "vision": False, "upper_pain": False, "swelling": False}
    raised = [{"systolic": 150, "diastolic": 98}, {"systolic": 152, "diastolic": 100}]
    normal = [{"systolic": 118, "diastolic": 76}, {"systolic": 121, "diastolic": 78}]
    assert apply_responses(2, "hypertensive", answers=headache, cuff=raised)["urgency"] == "now"
    assert apply_responses(2, "hypertensive", answers=headache, cuff=raised[:1])["urgency"] == "now"   # already on the first reading
    assert apply_responses(2, "hypertensive", answers=none, cuff=raised)["urgency"] == "same_day"      # readings alone
    assert apply_responses(2, "hypertensive", answers=headache, cuff=normal)["urgency"] == "same_day"  # symptoms alone
    swelling = dict(none, swelling=True)
    assert apply_responses(2, "hypertensive", answers=swelling, cuff=raised)["urgency"] == "same_day"  # swelling is not a severe feature


def test_bleeding_check_dizziness_routes_now_and_breathlessness_goes_to_emergency_first():
    o = R.evaluate_checkin("hemorrhage", {"bleeding_heavy": False, "dizzy": True, "racing": False})
    assert (o["level"], o["urgency"], o["emergency_first"]) == (3, "now", False)
    o = R.evaluate_checkin("infection", {"breathless": True})
    assert (o["urgency"], o["emergency_first"]) == ("now", True)
    o = R.evaluate_checkin("infection", {"very_unwell": True})
    assert (o["urgency"], o["emergency_first"]) == ("now", False)
