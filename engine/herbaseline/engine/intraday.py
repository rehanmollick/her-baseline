"""Fast (hours) pattern detection on awake resting samples.

Used for the delayed-hemorrhage pattern: heart rate climbing over hours while pulse amplitude
falls and temperature does not rise. Rules only. It flags the pattern; it does not predict.
"""
from __future__ import annotations

from statistics import median
from typing import Any

HR_RISE_BPM = 15.0
AMP_DROP_PCT = 25.0
WINDOW_MS = 60 * 60 * 1000          # judge on the last hour
BASELINE_DAYS = 7
MIN_BASELINE_SAMPLES = 12


def detect_fast_pattern(samples: list[dict[str, Any]], asleep: list[tuple[int, int]] | None = None) -> list[dict[str, Any]]:
    """samples: [{"t": ms, "hr": bpm, "amp": relative pulse amplitude, "temp": degC}], oldest first.
    asleep: sleep windows to exclude. Returns flags [{"t", "hr_rise_bpm", "amp_drop_pct", "hours", ...}]
    at the first time the rule holds on two consecutive samples (one flag per episode)."""
    asleep = asleep or []

    def awake(t: int) -> bool:
        return not any(a <= t <= b for a, b in asleep)

    s = [x for x in samples if awake(x["t"]) and x.get("hr") is not None]
    flags: list[dict[str, Any]] = []
    run = 0
    in_episode = False
    day = 24 * 3600 * 1000
    for i, x in enumerate(s):
        t = x["t"]
        recent = [y for y in s[max(0, i - 8): i + 1] if t - y["t"] <= WINDOW_MS]
        base = [y for y in s[:i] if day <= t - y["t"] <= BASELINE_DAYS * day
                and abs(((t - y["t"]) % day + day / 2) % day - day / 2) <= 2 * 3600 * 1000]
        if len(recent) < 2 or len(base) < MIN_BASELINE_SAMPLES:
            run = 0
            continue
        hr_rise = median(y["hr"] for y in recent) - median(y["hr"] for y in base)
        amps_b = [y["amp"] for y in base if y.get("amp")]
        amps_r = [y["amp"] for y in recent if y.get("amp")]
        amp_drop = 100 * (1 - median(amps_r) / median(amps_b)) if amps_b and amps_r else 0.0
        temps_b = [y["temp"] for y in base if y.get("temp") is not None]
        temps_r = [y["temp"] for y in recent if y.get("temp") is not None]
        temp_rise = median(temps_r) - median(temps_b) if temps_b and temps_r else 0.0
        hit = hr_rise >= HR_RISE_BPM and amp_drop >= AMP_DROP_PCT and temp_rise < 0.5
        run = run + 1 if hit else 0
        if run >= 2 and not in_episode:
            in_episode = True
            # how long has it been climbing: first recent sample 5 bpm over baseline
            start = t
            for y in reversed(s[: i + 1]):
                if t - y["t"] > 12 * 3600 * 1000 or y["hr"] - median(z["hr"] for z in base) < 5:
                    break
                start = y["t"]
            flags.append({"t": t, "hr_rise_bpm": round(hr_rise, 1), "amp_drop_pct": round(amp_drop, 0),
                          "temp_rise": round(temp_rise, 2), "hours": round(max(1.0, (t - start) / 3.6e6), 1),
                          "hr_now": round(median(y["hr"] for y in recent)), "hr_usual": round(median(y["hr"] for y in base))})
        if not hit and run == 0 and in_episode and hr_rise < HR_RISE_BPM / 2:
            in_episode = False
    return flags
