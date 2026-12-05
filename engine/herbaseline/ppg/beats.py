"""PPG filtering, beat segmentation and per-beat pulse-shape features.

One code path for both data sources: PPG-BP fingertip segments (1 kHz, resampled to 50 Hz) and the
band's wrist PPG (50 Hz native). Everything downstream of `preprocess` runs at 50 Hz.

Feature definitions (all per beat, on a foot-to-foot beat with the line between the two feet removed
and the systolic peak scaled to 1):

  hr_bpm        60 / beat duration
  rise_time_s   foot to systolic peak
  rise_frac     rise_time_s / beat duration                       (heart-rate normalised)
  pw50_s        width of the pulse at 50 percent of its amplitude
  pw50_frac     pw50_s / beat duration                            (heart-rate normalised)
  area_ratio    area under the pulse before the peak / area after the peak. The usual split point is
                the dicrotic notch, which is not reliably present at 50 Hz, so the peak is used.
  refl_index    height of the diastolic (reflected) wave relative to the systolic peak, read at the
                local maximum of the first derivative after the peak. NaN when no such point exists.
  dia_delay_s   time from the systolic peak to that diastolic point. NaN when not recoverable.
  apg_b_a       second-derivative (APG) b wave / a wave
  apg_d_a       second-derivative d wave / a wave. NaN when c and d are not separable at 50 Hz.
"""
from __future__ import annotations

from math import gcd

import numpy as np
from scipy.interpolate import CubicSpline
from scipy.signal import butter, find_peaks, resample_poly, sosfiltfilt

FS = 50.0                 # working sample rate (the band's rate)
BAND_HZ = (0.5, 8.0)      # zero-phase Butterworth pass band
FILTER_ORDER = 3
UPSAMPLE = 10             # cubic-spline oversampling inside a beat for sub-sample timing
MIN_BEAT_S, MAX_BEAT_S = 0.33, 1.6   # 37.5 to 180 beats per minute

FEATURES = [
    "hr_bpm", "rise_time_s", "rise_frac", "pw50_s", "pw50_frac",
    "area_ratio", "refl_index", "dia_delay_s", "apg_b_a", "apg_d_a",
]


def resample_to_fs(x: np.ndarray, fs_in: float, fs_out: float = FS) -> np.ndarray:
    """Polyphase resampling with anti-alias filtering (1 kHz to 50 Hz for PPG-BP)."""
    x = np.asarray(x, dtype=float)
    if abs(fs_in - fs_out) < 1e-9:
        return x
    a, b = int(round(fs_out)), int(round(fs_in))
    g = gcd(a, b)
    # pad with the edge value so the anti-alias filter does not ring against zero at the ends
    return resample_poly(x, a // g, b // g, padtype="line")


def bandpass(x: np.ndarray, fs: float = FS, band: tuple[float, float] = BAND_HZ) -> np.ndarray:
    x = np.asarray(x, dtype=float)
    sos = butter(FILTER_ORDER, band, btype="bandpass", fs=fs, output="sos")
    padlen = min(3 * (2 * sos.shape[0] + 1), x.size - 1)
    return sosfiltfilt(sos, x - x.mean(), padlen=padlen)


def orientation(filtered: np.ndarray) -> int:
    """+1 if the pulse is upright (fast upstroke, slow decay), -1 if inverted.

    Reflectance sensors report light intensity, which falls when blood volume rises, so the band's
    raw pulse is upside down. The upstroke is always steeper than the decay, so the first
    derivative is skewed towards the upstroke direction.
    """
    d = np.diff(filtered)
    return 1 if float(np.mean(d ** 3)) >= 0 else -1


def preprocess(x: np.ndarray, fs_in: float, auto_orient: bool = True) -> tuple[np.ndarray, int]:
    """Resample to 50 Hz, bandpass 0.5 to 8 Hz, make the pulse upright. Returns (signal, sign)."""
    y = bandpass(resample_to_fs(x, fs_in))
    sign = orientation(y) if auto_orient else 1
    return sign * y, sign


def detect_beats(y: np.ndarray, fs: float = FS) -> tuple[np.ndarray, np.ndarray]:
    """Find systolic upstrokes; return (feet, peaks) sample indexes, one pair per upstroke.

    The systolic upstroke is the steepest part of the pulse, far steeper than the small rise of a
    diastolic wave, so upstrokes are found as prominent maxima of the first derivative. The foot is
    the last local minimum before the upstroke and the peak the first local maximum after it.
    """
    y = np.asarray(y, dtype=float)
    n = y.size
    if n < int(0.6 * fs):
        return np.array([], dtype=int), np.array([], dtype=int)
    d = np.gradient(y)
    ref = np.percentile(d, 98)
    if ref <= 0:
        return np.array([], dtype=int), np.array([], dtype=int)
    ups, _ = find_peaks(d, height=0.4 * ref, distance=max(1, int(MIN_BEAT_S * fs)))
    back, fwd = int(0.35 * fs), int(0.45 * fs)
    feet, peaks = [], []
    for u in ups:
        f = u
        while f > 0 and u - f < back and y[f - 1] < y[f]:
            f -= 1
        p = u
        while p < n - 1 and p - u < fwd and y[p + 1] > y[p]:
            p += 1
        # both must be real turning points, not the edge of the data or of the search window
        if f == 0 or p == n - 1 or u - f >= back or p - u >= fwd:
            continue
        if feet and f <= peaks[-1]:
            continue
        feet.append(f)
        peaks.append(p)
    return np.asarray(feet, dtype=int), np.asarray(peaks, dtype=int)


def _nan_features() -> dict[str, float]:
    return {k: float("nan") for k in FEATURES}


def beat_features(y: np.ndarray, f0: int, f1: int, fs: float = FS) -> dict[str, float] | None:
    """Features of one beat running from foot f0 to the next foot f1. None if the beat is not usable."""
    n = y.size
    dur = (f1 - f0) / fs
    if not (MIN_BEAT_S <= dur <= MAX_BEAT_S):
        return None
    lo, hi = max(0, f0 - 3), min(n - 1, f1 + 3)
    if hi - lo < 6:
        return None
    t_idx = np.arange(lo, hi + 1)
    cs = CubicSpline(t_idx / fs, y[lo:hi + 1])
    step = 1.0 / (fs * UPSAMPLE)

    def refine_min(i: int) -> float:
        tt = np.arange(max(lo, i - 1), min(hi, i + 1) * 1.0 + 1e-9, 1.0 / UPSAMPLE) / fs
        return float(tt[np.argmin(cs(tt))])

    t0, t1 = refine_min(f0), refine_min(f1)
    T = t1 - t0
    if not (MIN_BEAT_S <= T <= MAX_BEAT_S):
        return None
    t = np.arange(t0, t1 + step / 2, step)
    v = cs(t)
    base = v[0] + (v[-1] - v[0]) * (t - t0) / T
    w = v - base
    # systolic peak: the highest point in the first 60 percent of the beat
    k_end = max(3, int(0.6 * t.size))
    kp = int(np.argmax(w[:k_end]))
    amp = float(w[kp])
    if amp <= 0 or kp < 2 or kp >= t.size - 3:
        return None
    w = w / amp
    if w.min() < -0.25 or w.max() > 1.25:   # deeper trough than the feet or a taller late bump: not one clean beat
        return None
    rise = float(t[kp] - t0)
    out = _nan_features()
    out["hr_bpm"] = 60.0 / T
    out["rise_time_s"] = rise
    out["rise_frac"] = rise / T

    up = np.nonzero(w[:kp + 1] >= 0.5)[0]
    down = np.nonzero(w[kp:] < 0.5)[0]
    if up.size and down.size:
        pw = float(t[kp + down[0]] - t[up[0]])
        out["pw50_s"] = pw
        out["pw50_frac"] = pw / T

    a_sys = float(np.trapezoid(w[:kp + 1], t[:kp + 1]))
    a_dia = float(np.trapezoid(w[kp:], t[kp:]))
    if a_dia > 1e-6:
        out["area_ratio"] = a_sys / a_dia

    # diastolic (reflected) wave: local maximum of the first derivative after the peak
    d1 = cs(t, 1) - (v[-1] - v[0]) / T
    s0 = kp + int(0.06 / step)
    s1 = min(t.size - 2, kp + int(0.45 / step), int(0.9 * t.size))
    if s1 - s0 > 3:
        seg = d1[s0:s1]
        loc, _ = find_peaks(seg)
        if loc.size:
            j = s0 + int(loc[np.argmax(seg[loc])])
            if d1[j] > 0:   # a true diastolic peak follows: read the height there
                nxt = np.nonzero(d1[j:s1 + 1] <= 0)[0]
                if nxt.size:
                    j = j + int(nxt[0])
            out["refl_index"] = float(w[j])
            out["dia_delay_s"] = float(t[j] - t[kp])

    # second derivative (acceleration plethysmogram): a, b and where separable c, d
    ta = np.arange(max(t_idx[0] / fs, t0 - 0.04), t1, step)
    d2 = cs(ta, 2)
    ka_end = int(np.searchsorted(ta, t[kp]))
    if ka_end > 2:
        ia = int(np.argmax(d2[:ka_end]))
        a = float(d2[ia])
        ib_end = min(d2.size, int(np.searchsorted(ta, t[kp] + 0.1)))
        if a > 0 and ib_end - ia > 2:
            ib = ia + int(np.argmin(d2[ia:ib_end]))
            b = float(d2[ib])
            if b < 0:
                out["apg_b_a"] = b / a
                win_end = min(d2.size, ia + int(0.4 / step))
                rest = d2[ib:win_end]
                cmax, _ = find_peaks(rest)
                if cmax.size:
                    ic = int(cmax[0])
                    dmin, _ = find_peaks(-rest[ic:])
                    if dmin.size:
                        out["apg_d_a"] = float(rest[ic + int(dmin[0])]) / a
    return out


def beat_template(y: np.ndarray, f0: int, f1: int, n_points: int = 50) -> np.ndarray | None:
    """One beat resampled to n_points across its duration, feet at 0 and peak at 1."""
    if f1 - f0 < 6:
        return None
    seg = np.asarray(y[f0:f1 + 1], dtype=float)
    x = np.linspace(0, 1, seg.size)
    w = seg - (seg[0] + (seg[-1] - seg[0]) * x)
    m = w.max()
    if m <= 0:
        return None
    return np.interp(np.linspace(0, 1, n_points), x, w / m)


def extract(y: np.ndarray, fs: float = FS) -> dict:
    """Beats and per-beat features from a preprocessed (upright, band-passed, 50 Hz) signal."""
    feet, peaks = detect_beats(y, fs)
    beats, used_feet, used_peaks, templates = [], [], [], []
    for i in range(len(feet) - 1):
        f0, f1 = int(feet[i]), int(feet[i + 1])
        if not (f0 < peaks[i] < f1):
            continue
        bf = beat_features(y, f0, f1, fs)
        if bf is None:
            continue
        beats.append(bf)
        used_feet.append(f0)
        used_peaks.append(int(peaks[i]))
        templates.append(beat_template(y, f0, f1))
    return {"feet": feet, "peaks": peaks, "beats": beats, "beat_feet": used_feet,
            "beat_peaks": used_peaks, "templates": templates}


def aggregate(beats: list[dict[str, float]]) -> dict[str, float]:
    """Median over beats, ignoring NaN, feature by feature."""
    out = _nan_features()
    if not beats:
        return out
    for k in FEATURES:
        vals = np.array([b[k] for b in beats], dtype=float)
        vals = vals[np.isfinite(vals)]
        if vals.size:
            out[k] = float(np.median(vals))
    return out


def segment_features(x: np.ndarray, fs_in: float) -> dict:
    """Raw segment in, median beat features out. The whole pipeline in one call."""
    y, sign = preprocess(x, fs_in)
    res = extract(y)
    res["features"] = aggregate(res["beats"])
    res["n_beats"] = len(res["beats"])
    res["sign"] = sign
    res["signal"] = y
    return res


def synthetic_pulse(duration_s: float = 20.0, fs: float = FS, hr_bpm: float = 60.0,
                    reflection: float = 0.35, delay_s: float = 0.28, noise: float = 0.0,
                    seed: int = 0) -> np.ndarray:
    """A simple two-Gaussian pulse train (forward wave plus a delayed reflected wave). Tests only."""
    rng = np.random.default_rng(seed)
    t = np.arange(int(duration_s * fs)) / fs
    period = 60.0 / hr_bpm
    x = np.zeros_like(t)
    for k in range(-1, int(duration_s / period) + 2):
        c = k * period + 0.18
        x += np.exp(-0.5 * ((t - c) / 0.06) ** 2)
        x += reflection * np.exp(-0.5 * ((t - c - delay_s) / 0.11) ** 2)
    if noise:
        x = x + noise * rng.standard_normal(t.size)
    return 1000.0 + 50.0 * x
