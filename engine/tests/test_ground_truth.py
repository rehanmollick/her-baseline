"""Regression tests on the three ground-truth nights of the team wearer (real band data).

| Sleep start   | Context                                    | Expected                               |
| typical       | normal                                     | Level 0                                |
| Nov 26 01:16  | a few drinks the evening before            | Level 1 at most, labeled mild          |
| Nov 29 01:09  | long drive, hard late workout, poor food   | clear multi-signal flag (Level 1, strong) |
| Nov 30 02:42  | short late sleep                           | low confidence, stepped down one grade, never a check-in |
"""
import pytest

from herbaseline.engine import run

MODES = ["auto", "loo", "causal"]
TYPICAL = ["2026-11-23T23:04", "2026-11-27T01:02", "2026-11-28T01:18"]


def by_start(nights, results, start):
    for n, r in zip(nights, results):
        if n["start_local"] == start:
            return n, r
    raise KeyError(start)


@pytest.mark.parametrize("mode", ["auto", "loo"])
def test_typical_nights_are_level_0(r01_nights, mode):
    res = run(r01_nights, mode)
    for start in TYPICAL:
        _, r = by_start(r01_nights, res, start)
        assert r["level"] == 0, (start, r["grade"], r["detail"])
        assert r["grade"] in ("none", "single")


# scored the way the product scores her: earlier nights only. In hindsight (loo) her big Nov 29
# night widens the baseline and Nov 26 reads as one signal at the 1.25 sigma threshold.
@pytest.mark.parametrize("mode", ["auto", "causal"])
def test_nov26_drinks_is_mild_watch(r01_nights, mode):
    _, r = by_start(r01_nights, run(r01_nights, mode), "2026-11-26T01:16")
    assert r["grade"] == "mild"
    assert r["level"] == 1          # watch: clinician only, she is not alerted
    assert r["score"] < 50
    assert "hr" in r["moved"]       # sleeping heart rate was the highest of the period
    assert "Mild" in r["headline"]


@pytest.mark.parametrize("mode", ["auto", "loo"])
def test_nov29_hard_day_is_clear_multi_signal_flag(r01_nights, mode):
    _, r = by_start(r01_nights, run(r01_nights, mode), "2026-11-29T01:09")
    assert r["grade"] == "strong"
    assert r["level"] == 1          # one night only: strong watch, not yet a check-in
    assert r["score"] >= 70
    assert {"hrv", "resp"} <= set(r["moved"])
    assert len(r["moved"]) >= 3


def test_nov29_explanation_reads_in_plain_english(r01_nights):
    _, r = by_start(r01_nights, run(r01_nights, "auto"), "2026-11-29T01:09")
    d = r["detail"]
    assert "Breathing rate 15.8 breaths/min, usually" in d
    assert "heart rate variability 53 ms, usually" in d
    assert "sleeping heart rate 50 bpm, usually" in d
    assert d.endswith(".")


@pytest.mark.parametrize("mode", ["auto", "loo"])
def test_nov30_short_sleep_is_low_confidence_and_down_weighted(r01_nights, mode):
    n, r = by_start(r01_nights, run(r01_nights, mode), "2026-11-30T02:42")
    assert n["asleep_hours"] < 4.5
    assert r["confidence"]["label"] == "low"
    assert any("short sleep" in x for x in r["confidence"]["reasons"])
    assert r["level"] <= 1                      # never a check-in from a short night
    assert r["grade"] in ("single", "mild")     # stepped down from whatever it would have scored
    assert r["score"] < 50


# scored the way the product scores her: earlier nights only. In hindsight (loo) her big Nov 29
# night widens the baseline and Nov 26 reads as one signal at the 1.25 sigma threshold.
@pytest.mark.parametrize("mode", ["auto", "causal"])
def test_rough_nights_clear_on_their_own(r01_nights, mode):
    res = run(r01_nights, mode)
    _, after26 = by_start(r01_nights, res, "2026-11-27T01:02")
    assert after26["level"] == 0 and after26["resolved"]


def test_nov29_ranks_above_nov26(r01_nights):
    res = run(r01_nights, "auto")
    assert by_start(r01_nights, res, "2026-11-29T01:09")[1]["score"] > by_start(r01_nights, res, "2026-11-26T01:16")[1]["score"]
