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
