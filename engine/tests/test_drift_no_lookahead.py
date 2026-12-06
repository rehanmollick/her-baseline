"""Pulse-shape drift is scored against earlier nights only: changing any later night never changes tonight."""
import random

import pytest

from herbaseline.ppg.drift import MIN_NIGHTS, STABLE_FEATURES, drift_for, drift_series


def _nights(n, seed=1):
    rng = random.Random(seed)
    return [{f: 1.0 + rng.gauss(0, 0.05) for f in STABLE_FEATURES} for _ in range(n)]


def test_later_nights_never_change_an_earlier_score():
    nights = _nights(14)
    before = drift_series(nights)
    assert sum(d is not None for d in before) >= 8
    for i in range(len(nights)):
        # wreck every later night (huge values, missing nights): tonight's score must not move
        future = [dict(f) for f in nights]
        for j in range(i + 1, len(future)):
            future[j] = None if j % 3 == 0 else {k: v * 50 for k, v in future[j].items()}
        assert drift_for(future, i) == before[i], f"night {i} changed when later nights changed"


def test_baseline_is_exactly_the_earlier_nights():
    nights = _nights(12)
    nights[4] = None  # a missing night is skipped, not counted
    for i, d in enumerate(drift_series(nights)):
        earlier = sum(1 for f in nights[:i] if f)
        if earlier < MIN_NIGHTS or nights[i] is None:
            assert d is None, i
        else:
            assert d["n_baseline_nights"] == earlier, i


def test_first_nights_are_not_scored_in_hindsight():
    # fewer than MIN_NIGHTS earlier nights: no score, however many later nights exist
    nights = _nights(20)
    assert all(d is None for d in drift_series(nights)[:MIN_NIGHTS])


def test_the_real_wearers_drift_uses_no_later_night():
    from herbaseline.build import load_pulse_by_date, prepare_real_nights

    pulse = load_pulse_by_date()
    if not pulse:
        pytest.skip("no raw-PPG cache on this machine")
    nights = prepare_real_nights("R-01", pulse)
    with_ppg = [n for n in nights if pulse.get(n["date"], {}).get("features")]
    scored = [n for n in nights if n.get("pulse_drift_detail")]
    if not scored:
        pytest.skip("no raw-PPG features on this machine")
    for n in scored:
        earlier = sum(1 for m in with_ppg if m["date"] < n["date"] and not m.get("pulse_untrusted"))
        assert n["pulse_drift_detail"]["n_baseline_nights"] <= earlier, n["date"]
        assert "earlier" in n["pulse_drift_detail"]["baseline"]


def test_the_shipped_seed_was_scored_without_look_ahead():
    """The committed real nights (what the apps ingest) carry drift built from earlier nights only."""
    import json
    from pathlib import Path

    nights = json.loads((Path(__file__).resolve().parents[1] / "seed" / "real_nights.json").read_text())["R-01"]
    scored = [(i, n) for i, n in enumerate(nights) if n.get("pulse_drift_detail")]
    assert scored, "the wearer's seed should carry pulse-shape drift"
    counts = [n["pulse_drift_detail"]["n_baseline_nights"] for _, n in scored]
    assert counts == sorted(counts) and len(set(counts)) == len(counts)  # the baseline only grows, night by night
    for i, n in scored:
        assert n["pulse_drift_detail"]["n_baseline_nights"] <= i  # never more baseline nights than nights before it
        assert "earlier" in n["pulse_drift_detail"]["baseline"]
