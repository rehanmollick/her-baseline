"""Export the real bands' nights, full precision, as the seed the web app ingests on first start.

    python -m herbaseline.seed

Reads the pseudonymized Sensor Bio cache (data/, never committed) and writes engine/seed/real_nights.json:
the exact night records the engine scores, per pseudonym. Same fields and coarsening as the shipped
artifacts (other volunteers' times rounded to 30 minutes), without the artifacts' display rounding, so
ingesting the seed reproduces the engine's results exactly. A deployed server without the cache seeds
from this file, through the same ingest path a live sync uses.
"""
from __future__ import annotations

import json
from pathlib import Path

from . import config
from .build import load_pulse_by_date, prepare_real_nights
from .live_sync import device_summary
from .sensorbio.sync import _read

OUT = Path(__file__).resolve().parents[1] / "seed" / "real_nights.json"
DROP = {"sensorbio_scores"}  # vendor scores are not engine inputs


def main() -> int:
    ids = sorted(p.stem for p in (config.ARTIFACTS_DIR / "patients").glob("R-*.json"))
    out: dict[str, list] = {}
    for pid in ids:
        nights = prepare_real_nights(pid, load_pulse_by_date() if pid == config.WEARER_PSEUDONYM else {})
        out[pid] = [{k: v for k, v in n.items() if k not in DROP} for n in nights]
        print(f"{pid}: {len(nights)} nights")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, separators=(",", ":"), default=float))
    devices = {pid: device_summary(_read(pid, "device_info", "latest")) for pid in ids}
    (OUT.parent / "devices.json").write_text(json.dumps(devices, indent=1))
    print(f"wrote {OUT}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
