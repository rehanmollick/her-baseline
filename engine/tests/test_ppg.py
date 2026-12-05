"""Pulse-shape pipeline on synthetic pulses. Needs neither PPG-BP nor the band export."""
import math

import numpy as np
import pytest

from herbaseline import ppg
from herbaseline.ppg import band, train
from herbaseline.ppg import beats as B


@pytest.mark.parametrize("hr", [48, 60, 75, 100])
def test_beat_detection_count_and_rate(hr):
    x = B.synthetic_pulse(duration_s=30, hr_bpm=hr, noise=0.01, seed=1)
    res = B.segment_features(x, B.FS)
    expected = 30 * hr / 60
    assert abs(res["n_beats"] - expected) <= 3
    assert res["features"]["hr_bpm"] == pytest.approx(hr, rel=0.03)
    assert res["sign"] == 1


def test_inverted_pulse_is_flipped_and_gives_same_features():
    x = B.synthetic_pulse(duration_s=20, hr_bpm=66)
    up, down = B.segment_features(x, B.FS), B.segment_features(2000 - x, B.FS)
    assert down["sign"] == -1
    assert down["n_beats"] == up["n_beats"]
    for k in B.FEATURES:
        assert down["features"][k] == pytest.approx(up["features"][k], rel=1e-6)


def test_features_finite_and_plausible():
    f = B.segment_features(B.synthetic_pulse(duration_s=20, hr_bpm=70), B.FS)["features"]
    assert set(f) == set(B.FEATURES)
    assert all(math.isfinite(v) for v in f.values())
    assert 0.05 < f["rise_time_s"] < 0.4
    assert 0 < f["rise_frac"] < 0.5
    assert 0 < f["pw50_frac"] < 1
    assert f["area_ratio"] > 0
    assert f["apg_b_a"] < 0


def test_reflection_index_tracks_the_reflected_wave():
    lo = B.segment_features(B.synthetic_pulse(hr_bpm=60, reflection=0.2), B.FS)["features"]
    hi = B.segment_features(B.synthetic_pulse(hr_bpm=60, reflection=0.6), B.FS)["features"]
    assert hi["refl_index"] > lo["refl_index"]
    assert hi["pw50_s"] >= lo["pw50_s"]


def test_one_khz_input_matches_50_hz_input():
    """PPG-BP path: a 1 kHz recording resampled to 50 Hz gives the same features as native 50 Hz."""
    a = B.segment_features(B.synthetic_pulse(duration_s=20, fs=1000.0, hr_bpm=72), 1000.0)
    b = B.segment_features(B.synthetic_pulse(duration_s=20, fs=50.0, hr_bpm=72), 50.0)
    assert a["signal"].size == b["signal"].size
    assert a["features"]["hr_bpm"] == pytest.approx(b["features"]["hr_bpm"], rel=0.01)
    assert a["features"]["rise_time_s"] == pytest.approx(b["features"]["rise_time_s"], abs=0.02)
    assert a["features"]["pw50_s"] == pytest.approx(b["features"]["pw50_s"], abs=0.02)


def test_short_segment_like_ppg_bp():
    """2.1 s at 1 kHz holds one to three beats; the pipeline must still return features."""
    x = B.synthetic_pulse(duration_s=2.1, fs=1000.0, hr_bpm=80)
    res = B.segment_features(x, 1000.0)
    assert 1 <= res["n_beats"] <= 3
    assert math.isfinite(res["features"]["rise_time_s"])


def test_flat_or_tiny_input_gives_no_beats():
    assert B.segment_features(np.full(500, 1000.0), B.FS)["n_beats"] == 0
    assert B.segment_features(np.arange(10, dtype=float), B.FS)["n_beats"] == 0
    assert all(math.isnan(v) for v in B.aggregate([]).values())


def test_pipeline_is_deterministic():
    x = B.synthetic_pulse(duration_s=25, hr_bpm=58, noise=0.02, seed=7)
    a, b = B.segment_features(x, B.FS), B.segment_features(x.copy(), B.FS)
    assert a["features"] == b["features"]
    assert a["beat_feet"] == b["beat_feet"]
    assert np.array_equal(a["signal"], b["signal"])


def test_template_shape():
    res = B.segment_features(B.synthetic_pulse(hr_bpm=60), B.FS)
    t = res["templates"][0]
    assert t.shape == (50,)
    assert t.max() == pytest.approx(1.0, abs=0.05)
    assert abs(t[0]) < 1e-9 and abs(t[-1]) < 1e-9


def test_band_cleaning_and_bursts():
    x = B.synthetic_pulse(duration_s=58, hr_bpm=50, noise=0.01, seed=3)
    cb = band.clean_beats(1e6 - 100 * x)          # inverted, like raw reflectance counts
    assert cb["sign"] == -1
    assert len(cb["beats"]) >= 0.7 * cb["n_upstrokes"] > 30
    assert band.clean_beats(np.full(1000, np.nan)) is None
    ts = np.r_[np.arange(0, 58_000, 20), np.arange(120_000, 130_000, 20), np.arange(200_000, 330_000, 20)]
    got = band.bursts(ts)
    assert [b - a for a, b in got] == [2900, 3000, 3000]   # the 10 s run is too short, the long run is cut


def _toy_model():
    k = len(B.FEATURES)
    return {
        "feature_order": B.FEATURES, "impute_median": [1.0] * k, "scaler_mean": [1.0] * k,
        "scaler_scale": [0.5] * k, "coefficients": [1.0] + [0.0] * (k - 1), "intercept": 0.0, "threshold": 0.5,
        "ood": {"precision": np.eye(k).tolist(), "mahalanobis_sq_limit": 23.2, "max_abs_z_limit": 4.0, "max_missing": 2},
    }


def test_screen_logic_positive_negative_and_abstain():
    m = _toy_model()
    base = {k: 1.0 for k in B.FEATURES}
    assert ppg.screen(base, m)["probability"] == pytest.approx(0.5)
    hi = ppg.screen({**base, B.FEATURES[0]: 2.0}, m)       # z = +2 on the only weighted feature
    assert hi["positive"] and not hi["ood"] and hi["probability"] > 0.8
    lo = ppg.screen({**base, B.FEATURES[0]: 0.0}, m)
    assert not lo["positive"] and not lo["ood"]
    far = ppg.screen({**base, B.FEATURES[0]: 9.0}, m)      # far outside training: abstain, never flag
    assert far["ood"] and far["abstained"] and not far["positive"]
    gaps = ppg.screen({B.FEATURES[0]: 1.0}, m)             # most features missing: abstain
    assert gaps["ood"] and not gaps["positive"]


def test_shipped_model_loads_and_runs():
    if not ppg.MODEL_PATH.exists():
        pytest.skip("model.json not trained yet")
    m = ppg.load_model()
    assert m["feature_order"] == B.FEATURES
    assert len(m["coefficients"]) == len(m["scaler_mean"]) == len(B.FEATURES)
    out = ppg.screen(dict(zip(m["feature_order"], m["scaler_mean"])))
    assert set(out) >= {"probability", "positive", "ood"}
    assert 0.0 <= out["probability"] <= 1.0 and out["ood"] is False


def test_cli_exits_cleanly_without_data(monkeypatch, capsys):
    monkeypatch.setattr(train, "ensure_dataset", lambda: False)
    assert train.train() == 0
    monkeypatch.setattr(band.export, "available", lambda *a, **k: False)
    assert band.run() == 0
    out = capsys.readouterr().out
    assert "not available" in out or "not present" in out
