"""Parser for the local Sensor Bio raw export of the team wearer. Read in place, never copied.

Layout:
  week{1,2}Raw/YYYYMMDD/{ppg,imu,bbi,skin_temperature}.csv
  Week{1,2}ComputerMetrics/<user_id>/{sleep,biometrics,daily_scores,activity,workout,...}/YYYYMMDD.csv
"""
from __future__ import annotations

import csv
import datetime as dt
from functools import lru_cache
from pathlib import Path
from typing import Any, Iterator

import numpy as np
import pandas as pd

from . import config

SLEEP_FIELDS = [
    "date", "tz_offset_mins", "start_time", "end_time", "sleep_onset_time", "wakeup_time",
    "time_in_bed_min", "awake_min", "light_min", "deep_min", "arousal_count", "latency_min",
    "sleep_score", "recovery_score", "efficiency_pct", "resting_hr", "avg_hr", "min_hr", "max_hr",
    "resting_hrv", "avg_hrv", "min_hrv", "max_hrv", "survey_quality", "survey_energy",
]


def available(export_dir: Path | None = None) -> bool:
    d = export_dir or config.EXPORT_DIR
    return d.exists() and any(d.glob("week*Raw"))


def _metric_dirs(kind: str, export_dir: Path | None = None) -> list[Path]:
    d = export_dir or config.EXPORT_DIR
    return sorted(d.glob(f"Week*ComputerMetrics/*/{kind}"))


def _num(v: str) -> float | None:
    v = v.strip()
    if v in ("", "--"):
        return None
    try:
        return float(v)
    except ValueError:
        return None


def _iso_ms(s: str) -> int:
    return int(dt.datetime.fromisoformat(s).timestamp() * 1000)


def sleep_sessions(export_dir: Path | None = None) -> list[dict[str, Any]]:
    """All sleep sessions, deduplicated by start time.

    The header declares 29 columns but the stage lists contain unquoted commas, so each line is
    split on commas and only the first 25 fields are used.
    """
    seen: dict[int, dict[str, Any]] = {}
    for d in _metric_dirs("sleep", export_dir):
        for f in sorted(d.glob("*.csv")):
            lines = f.read_text().splitlines()[1:]
            for line in lines:
                parts = line.split(",")[:25]
                if len(parts) < 25:
                    continue
                row: dict[str, Any] = {}
                for k, v in zip(SLEEP_FIELDS, parts):
                    row[k] = v if k in ("date", "start_time", "end_time", "sleep_onset_time", "wakeup_time") else _num(v)
                row["start_ms"] = _iso_ms(row["start_time"])
                row["end_ms"] = _iso_ms(row["end_time"])
                row["onset_ms"] = _iso_ms(row["sleep_onset_time"])
                row["wake_ms"] = _iso_ms(row["wakeup_time"])
                row["rem_min"] = _num(line.rsplit(",", 1)[-1])
                seen[row["start_ms"]] = row
    return [seen[k] for k in sorted(seen)]


@lru_cache(maxsize=4)
def biometrics(export_dir: Path | None = None) -> pd.DataFrame:
    """5-minute-ish HR, breathing rate and HRV samples: columns ts_ms, hr, resp, hrv."""
    frames = []
    for d in _metric_dirs("biometrics", export_dir):
        for f in sorted(d.glob("*.csv")):
            frames.append(pd.read_csv(f, na_values=["--"]))
    if not frames:
        return pd.DataFrame(columns=["ts_ms", "hr", "resp", "hrv"])
    df = pd.concat(frames, ignore_index=True)
    df.columns = ["date", "ts_ms", "hr", "resp", "hrv"]
    return df.drop(columns="date").drop_duplicates("ts_ms").sort_values("ts_ms").reset_index(drop=True)


@lru_cache(maxsize=4)
def activity(export_dir: Path | None = None) -> pd.DataFrame:
    """Per-minute steps: columns date (YYYYMMDD int), minute_of_day, steps, active_seconds."""
    frames = []
    for d in _metric_dirs("activity", export_dir):
        for f in sorted(d.glob("*.csv")):
            frames.append(pd.read_csv(f, na_values=["--"]))
    if not frames:
        return pd.DataFrame(columns=["date", "minute_of_day", "steps", "active_seconds"])
    df = pd.concat(frames, ignore_index=True)
    return df.drop_duplicates(["date", "minute_of_day"])[["date", "minute_of_day", "steps", "active_seconds"]]


def workouts(export_dir: Path | None = None) -> list[dict[str, Any]]:
    out: dict[int, dict[str, Any]] = {}
    for d in _metric_dirs("workout", export_dir):
        for f in sorted(d.glob("*.csv")):
            with f.open() as fh:
                for row in csv.DictReader(fh):
                    try:
                        s = int(row["workout_start_timestamp"]); e = int(row["workout_end_timestamp"])
                    except (KeyError, ValueError):
                        continue
                    out[s] = {"start_ms": s, "end_ms": e, "type": row.get("workout_type") or "",
                              "duration_min": round((e - s) / 60000, 1)}
    return [out[k] for k in sorted(out)]


def daily_scores(export_dir: Path | None = None) -> dict[str, dict[str, float | None]]:
    out: dict[str, dict[str, float | None]] = {}
    for d in _metric_dirs("daily_scores", export_dir):
        for f in sorted(d.glob("*.csv")):
            with f.open() as fh:
                for row in csv.DictReader(fh):
                    out[row["date"]] = {k: _num(row.get(k, "")) for k in ("sleep_score", "recovery_score", "activity_score")}
    return out


# ---------- raw streams ----------

def raw_day_dirs(export_dir: Path | None = None) -> list[Path]:
    d = export_dir or config.EXPORT_DIR
    return sorted(p for p in d.glob("week*Raw/*") if p.is_dir())


def _raw_files(name: str, export_dir: Path | None = None) -> list[Path]:
    return [p / f"{name}.csv" for p in raw_day_dirs(export_dir) if (p / f"{name}.csv").exists()]


@lru_cache(maxsize=4)
def skin_temperature(export_dir: Path | None = None) -> pd.DataFrame:
    """One sample per minute: columns ts_ms, temp_c. Duplicate days across weeks are dropped."""
    frames = [pd.read_csv(f) for f in _raw_files("skin_temperature", export_dir)]
    if not frames:
        return pd.DataFrame(columns=["ts_ms", "temp_c"])
    df = pd.concat(frames, ignore_index=True)
    df.columns = ["ts_ns", "temp_c"]
    df["ts_ms"] = df["ts_ns"] // 1_000_000
    return df[["ts_ms", "temp_c"]].drop_duplicates("ts_ms").sort_values("ts_ms").reset_index(drop=True)


@lru_cache(maxsize=4)
def bbi(export_dir: Path | None = None) -> pd.DataFrame:
    """Beat-to-beat intervals (week 1 only): columns ts_ms, bbi_ms."""
    frames = [pd.read_csv(f) for f in _raw_files("bbi", export_dir)]
    if not frames:
        return pd.DataFrame(columns=["ts_ms", "bbi_ms"])
    df = pd.concat(frames, ignore_index=True)
    df.columns = ["ts_ns", "bbi_ms"]
    df["ts_ms"] = df["ts_ns"] // 1_000_000
    return df[["ts_ms", "bbi_ms"]].drop_duplicates("ts_ms").sort_values("ts_ms").reset_index(drop=True)


def file_time_range(f: Path) -> tuple[int, int]:
    """First and last timestamp (ms) of a raw csv without reading it all."""
    with f.open("rb") as fh:
        fh.readline()
        first = fh.readline().split(b",")[0]
        fh.seek(0, 2)
        size = fh.tell()
        fh.seek(max(0, size - 400))
        last = fh.read().strip().splitlines()[-1].split(b",")[0]
    return int(first) // 1_000_000, int(last) // 1_000_000


def stream_raw(name: str, start_ms: int, end_ms: int, export_dir: Path | None = None,
               chunksize: int = 500_000) -> Iterator[pd.DataFrame]:
    """Stream ppg.csv or imu.csv rows in [start_ms, end_ms] in chunks. Never loads a whole file."""
    done_until = -1
    for f in _raw_files(name, export_dir):
        lo, hi = file_time_range(f)
        if hi < start_ms or lo > end_ms:
            continue
        for chunk in pd.read_csv(f, chunksize=chunksize):
            ts = chunk.iloc[:, 0].to_numpy() // 1_000_000
            if ts[-1] < start_ms:
                continue
            if ts[0] > end_ms:
                break
            m = (ts >= start_ms) & (ts <= end_ms) & (ts > done_until)
            if m.any():
                out = chunk.loc[m].copy()
                out.insert(0, "ts_ms", ts[m])
                out = out.drop(columns=chunk.columns[0])
                done_until = int(out["ts_ms"].iloc[-1])
                yield out


def window_mean(df: pd.DataFrame, col: str, start_ms: int, end_ms: int) -> tuple[float | None, int]:
    ts = df["ts_ms"].to_numpy()
    lo, hi = np.searchsorted(ts, [start_ms, end_ms])
    v = df[col].to_numpy()[lo:hi]
    v = v[~np.isnan(v)]
    return (float(v.mean()), int(v.size)) if v.size else (None, 0)
