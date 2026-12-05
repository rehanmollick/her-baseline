"""Derive the infection trajectory shape from the PhysioNet/CinC Challenge 2019 sepsis cohort.

    python -m herbaseline.sim.sepsis_shape [--patients 6000]

Downloads hourly ICU records (training set A) into data/proxy/sepsis2019/ (gitignored), takes the
patients who develop sepsis with at least 30 hours of data before onset, and averages how heart rate,
temperature and breathing rate drift from each patient's own earlier level in the 48 hours before
onset. Only the normalized average shape (0 to 1) is saved, to herbaseline/sim/shapes/sepsis_shape.json.

The shape is used to time the simulated infection's rise. The sizes of the changes in the simulated
patient are set separately; nothing here is patient-level data.

Reyna MA et al. Early Prediction of Sepsis from Clinical Data: the PhysioNet/Computing in Cardiology
Challenge 2019. Crit Care Med 2020. https://physionet.org/content/challenge-2019/1.0.0/
"""
from __future__ import annotations

import argparse
import asyncio
import json
import math
from pathlib import Path

import httpx

from .. import config

BASE = "https://physionet.org/files/challenge-2019/1.0.0/training/training_setA/"
OUT = Path(__file__).with_name("shapes") / "sepsis_shape.json"
PRE_HOURS = 48
MIN_PRE = 30
COLS = {"hr": "HR", "temp": "Temp", "resp": "Resp"}


async def _download(n: int, dest: Path) -> None:
    dest.mkdir(parents=True, exist_ok=True)
    sem = asyncio.Semaphore(24)
    async with httpx.AsyncClient(timeout=30, follow_redirects=True) as c:
        async def one(i: int) -> None:
            f = dest / f"p{i:06d}.psv"
            if f.exists():
                return
            async with sem:
                for _ in range(3):
                    try:
                        r = await c.get(f"{BASE}p{i:06d}.psv")
                        if r.status_code == 200:
                            f.write_bytes(r.content)
                        return
                    except httpx.HTTPError:
                        await asyncio.sleep(1)
        await asyncio.gather(*(one(i) for i in range(1, n + 1)))


def _parse(f: Path) -> tuple[list[str], list[list[str]]]:
    lines = f.read_text().strip().splitlines()
    return lines[0].split("|"), [ln.split("|") for ln in lines[1:]]


def _num(v: str) -> float:
    try:
        return float(v)
    except ValueError:
        return math.nan


def derive(dest: Path) -> dict:
    sums = {k: [0.0] * (PRE_HOURS + 1) for k in COLS}
    cnts = {k: [0] * (PRE_HOURS + 1) for k in COLS}
    n_sepsis = n_used = n_files = 0
    for f in sorted(dest.glob("p*.psv")):
        n_files += 1
        head, rows = _parse(f)
        li = head.index("SepsisLabel")
        labels = [r[li] == "1" for r in rows]
        if not any(labels):
            continue
        n_sepsis += 1
        # the label turns positive 6 hours before clinical onset
        onset = min(len(rows) - 1, labels.index(True) + 6)
        if onset < MIN_PRE:
            continue
        n_used += 1
        for k, col in COLS.items():
            ci = head.index(col)
            series = [_num(r[ci]) for r in rows[: onset + 1]]
            start = max(0, onset - PRE_HOURS)
            ref = [v for v in series[start: start + 12] if not math.isnan(v)]
            if len(ref) < 2:
                continue
            ref_v = sorted(ref)[len(ref) // 2]
            for h in range(start, onset + 1):
                v = series[h]
                if math.isnan(v):
                    continue
                idx = PRE_HOURS - (onset - h)
                sums[k][idx] += v - ref_v
                cnts[k][idx] += 1
    shapes, raw = {}, {}
    for k in COLS:
        mean = [sums[k][i] / cnts[k][i] if cnts[k][i] else math.nan for i in range(PRE_HOURS + 1)]
        # fill gaps, smooth with a 7 hour moving average
        last = 0.0
        filled = []
        for v in mean:
            last = last if math.isnan(v) else v
            filled.append(last)
        sm = []
        for i in range(len(filled)):
            w = filled[max(0, i - 3): i + 4]
            sm.append(sum(w) / len(w))
        raw[k] = [round(v, 3) for v in sm]
        lo, hi = sm[0], max(sm)
        span = (hi - lo) or 1.0
        norm = [max(0.0, (v - lo) / span) for v in sm]
        # the simulated illness keeps building: make the shape non-decreasing
        mono, m = [], 0.0
        for v in norm:
            m = max(m, v)
            mono.append(round(m, 3))
        shapes[k] = mono
    return {
        "source": "PhysioNet/CinC Challenge 2019 (training set A)",
        "citation": "Reyna MA, Josef CS, Jeter R, et al. Early Prediction of Sepsis from Clinical Data: the PhysioNet/Computing in Cardiology Challenge 2019. Crit Care Med. 2020;48(2):210-217.",
        "url": "https://physionet.org/content/challenge-2019/1.0.0/",
        "method": f"Mean change from each patient's own level {PRE_HOURS} to {PRE_HOURS - 12} hours before onset, hourly, over the {PRE_HOURS} hours before sepsis onset; 7 hour moving average; normalized 0 to 1 and made non-decreasing. Only patients with at least {MIN_PRE} hours of data before onset.",
        "files_read": n_files, "sepsis_patients": n_sepsis, "patients_used": n_used,
        "span_hours": PRE_HOURS,
        "mean_change_at_onset": {k: raw[k][-1] for k in COLS},
        "mean_change_units": {"hr": "bpm", "temp": "degC", "resp": "breaths/min"},
        "signals": shapes,
    }


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--patients", type=int, default=6000)
    a = ap.parse_args()
    dest = config.DATA_DIR / "proxy" / "sepsis2019"
    try:
        asyncio.run(_download(a.patients, dest))
    except Exception as e:  # blocked or offline: keep whatever is already there
        print(f"download stopped: {type(e).__name__}")
    if not any(dest.glob("p*.psv")):
        print("no sepsis files available; the simulator falls back to a parametric ramp")
        return 0
    shape = derive(dest)
    if shape["patients_used"] < 30:
        print(f"only {shape['patients_used']} usable patients; not writing a shape")
        return 0
    OUT.write_text(json.dumps(shape, indent=1))
    print(f"files {shape['files_read']}, sepsis {shape['sepsis_patients']}, used {shape['patients_used']}")
    print("mean change at onset:", shape["mean_change_at_onset"])
    for k, v in shape["signals"].items():
        print(k, v[::6])
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
