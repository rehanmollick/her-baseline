"""The simulator's state survives a failed post and is written atomically."""
import json

from herbaseline import simulator


def test_one_failed_post_keeps_the_others_progress(tmp_path, monkeypatch):
    monkeypatch.setattr(simulator, "STATE", tmp_path / "state.json")
    monkeypatch.setattr(simulator, "post", lambda *a, **k: {"ok": True})
    simulator.reset()
    before = {p: s["posted_through"] for p, s in simulator._load()["patients"].items()}
    first = sorted(before)[0]

    def flaky(pid, *a, **k):
        if pid == first:
            raise ConnectionError("server down")
        return {"ok": True}

    monkeypatch.setattr(simulator, "post", flaky)
    out = simulator.advance()
    after = {p: s["posted_through"] for p, s in simulator._load()["patients"].items()}
    assert out["advanced"][first]["ok"] is False
    assert after[first] == before[first]
    moved = [p for p in before if p != first and after[p] != before[p]]
    assert moved, "the other patients advanced and that was saved"
    assert not (tmp_path / "state.tmp").exists()
    json.loads((tmp_path / "state.json").read_text())


def test_the_trace_steps_in_real_time_across_a_daylight_saving_switch():
    """No instant repeats in spring and none goes missing in autumn: every step is 15 real minutes."""
    for start in ("2027-03-10", "2026-10-28"):  # windows across the March and November switches
        g = simulator._generate("S-02", {"start": start, "scenarios": [], "posted_through": None})
        ts = [x["t"] for x in g["trace"]]
        steps = {b - a for a, b in zip(ts, ts[1:])}
        assert steps == {15 * 60_000}, (start, sorted(steps)[:5])


def test_demo_mothers_start_on_their_baseline_at_any_reset():
    """After a reset, Priya (S-01) and Maya (S-02) are quiet: no watch on the nights a reset posts or the
    4 nights "+1 night" plays out, and at most one watch in their whole history."""
    import datetime as dt

    from herbaseline import simulator as S
    from herbaseline.engine import run

    for pid in ("S-01", "S-02"):
        for off in range(0, 7):
            today = dt.date(2026, 12, 6) + dt.timedelta(days=off)
            start = today - dt.timedelta(days=S.HISTORY_NIGHTS + S.HEADROOM_NIGHTS + 1)
            nights = [n for n in S._nights(pid, {"start": start.isoformat(), "scenarios": []}) if n["date"] <= today.isoformat()]
            levels = [r["level"] for r in run(nights, "auto")]
            assert max(levels[-8:]) == 0, (pid, today, levels)
            assert sum(lv >= 1 for lv in levels) <= 1, (pid, today, levels)
