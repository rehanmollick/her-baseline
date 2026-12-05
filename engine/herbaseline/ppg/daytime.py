"""Daytime pulse amplitude and heart rate from the band's green PPG bursts.

    python -m herbaseline.ppg.daytime

During the day the band records green PPG in short bursts. For each awake burst where the
accelerometer says the wrist is still, beats are segmented with the same pipeline as overnight,
and the median beat amplitude over the DC light level (AC/DC, in percent) and the heart rate are kept.

This is the real-data version of the two signals the fast (bleeding) pattern uses: resting heart
rate against the same time of day, and pulse amplitude. Writes web/public/artifacts/daytime_ppg.json.
"""
from __future__ import annotations

import datetime as dt
import json
import time

import numpy as np

from .. import config, export, features
from ..engine.intraday import detect_fast_pattern
from . import band as BD
from . import beats as B

OUT = config.ARTIFACTS_DIR / "daytime_ppg.json"
TZ = dt.timezone(dt.timedelta(hours=-6))
STILL_FRACTION = 0.7
DAY_STILL_STD_G = 0.02     # awake wrists are never as still as asleep ones; the beat-shape step does the rest
MIN_BEATS = 8


def process_day(day_start_ms: int, day_end_ms: int, sleep: list[tuple[int, int]]) -> list[dict]:
    night_limit = BD.STILL_STD_G
    BD.STILL_STD_G = DAY_STILL_STD_G
    try:
        still, _ = BD.still_bins(day_start_ms, day_end_ms)
    finally:
        BD.STILL_STD_G = night_limit
    df = BD.load_ppg(day_start_ms, day_end_ms)
    if df is None or df.empty:
        return []
    df = df[np.isfinite(df["ppg_green"].to_numpy(dtype=float))]
    ts = df["ts_ms"].to_numpy()
    g = df["ppg_green"].to_numpy(dtype=float)
    out = []
    for a, b in BD.bursts(ts):
        t0, t1 = int(ts[a]), int(ts[b - 1])
        if any(s <= t0 <= e or s <= t1 <= e for s, e in sleep):
            continue
        bins = still[max(0, (t0 - day_start_ms) // BD.IMU_BIN_MS): (t1 - day_start_ms) // BD.IMU_BIN_MS + 1]
        if bins.size == 0 or bins.mean() < STILL_FRACTION:
            continue
        x = g[a:b]
        res = BD.clean_beats(x)
        if not res or len(res["beats"]) < MIN_BEATS:
            continue
        dc = float(np.median(np.abs(x)))
        amp = float(np.median(res["amps"]))
        hr = float(np.median([bt["hr_bpm"] for bt in res["beats"]]))
        out.append({"t": (t0 + t1) // 2, "hr": round(hr, 1), "amp_pct": round(100 * amp / dc, 3) if dc else None,
                    "n_beats": len(res["beats"])})
    return out


def run() -> int:
    if not export.available():
        print("raw export not found: keeping the committed daytime_ppg.json")
        return 0
    nights = features.nights_for(config.WEARER_PSEUDONYM)
    sleep = [(n["start_ms"], n["end_ms"]) for n in nights]
    pts: list[dict] = []
    days = []
    t_start = time.time()
    for d in export.raw_day_dirs():
        date = dt.datetime.strptime(d.name, "%Y%m%d").replace(tzinfo=TZ)
        a = int(date.timestamp() * 1000)
        if any(x["date"] == date.date().isoformat() for x in days):
            continue   # the same day appears in both export weeks
        day_pts = process_day(a, a + 86400000 - 1, sleep)
        days.append({"date": date.date().isoformat(), "still_awake_bursts": len(day_pts)})
        pts += day_pts
        print(f"  {d.name}: {len(day_pts)} still awake bursts ({time.time() - t_start:.0f}s)", flush=True)
    pts.sort(key=lambda p: p["t"])
    # the same rule the simulated bleeding patient is judged by, on real awake data
    med_amp = float(np.median([p["amp_pct"] for p in pts if p["amp_pct"]])) if pts else None
    samples = [{"t": p["t"], "hr": p["hr"], "amp": p["amp_pct"] / med_amp if med_amp and p["amp_pct"] else None} for p in pts]
    flags = detect_fast_pattern(samples, sleep)
    amps = sorted(p["amp_pct"] for p in pts if p["amp_pct"])
    q = lambda f: amps[int(f * (len(amps) - 1))] if amps else None
    out = {
        "generated_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "person": config.WEARER_PSEUDONYM, "channel": "green",
        "method": ["Green PPG bursts recorded while awake (outside the sleep windows from /v1/sleep)",
                   f"Kept when at least {int(STILL_FRACTION * 100)}% of the burst's 5 s accelerometer bins are still (per-axis SD under {DAY_STILL_STD_G} g)",
                   "Same band-pass, beat segmentation and beat-shape quality step as the overnight pipeline",
                   f"Bursts with at least {MIN_BEATS} clean beats: median beat amplitude over the DC light level (percent) and median heart rate"],
        "days": days, "n_points": len(pts),
        "amp_pct_quartiles": {"p10": q(0.1), "p25": q(0.25), "median": q(0.5), "p75": q(0.75), "p90": q(0.9)},
        "fast_pattern_flags": flags,
        "fast_pattern_note": ("The fast-pattern rule (resting heart rate up 15 bpm or more against the same time of day, with pulse "
                              "amplitude down 25% or more and no rise in temperature) was run on these real awake readings. "
                              f"It raised {len(flags)} flag(s) in {len(days)} days of a healthy wearer."),
        "points": pts,
        "note": "Real band data from the team wearer. Pulse amplitude is relative and sensor-specific; only change within one person means anything.",
    }
    OUT.write_text(json.dumps(out, separators=(",", ":")))
    print(f"wrote {len(pts)} points over {len(days)} days; fast-pattern flags: {len(flags)}; amplitude quartiles {out['amp_pct_quartiles']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(run())
