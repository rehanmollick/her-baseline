"""The engine as a long-lived worker: one JSON request per line on stdin, one JSON reply per line.

    {"id": 7, "op": "score", "nights": [...], "mode": "auto"}  ->  {"id": 7, "ok": true, "results": [...]}

The web server keeps one of these running and calls it on every ingest, so scoring a patient costs
milliseconds instead of a Python start-up. The engine itself is unchanged: this only wraps run().
"""
from __future__ import annotations

import json
import math
import sys
from typing import Any

from .engine import apply_responses, run
from .engine.intraday import detect_fast_pattern


def _clean(o: Any) -> Any:
    """JSON-safe: numpy scalars to Python numbers, NaN to null."""
    if isinstance(o, dict):
        return {k: _clean(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)):
        return [_clean(v) for v in o]
    if hasattr(o, "item") and not isinstance(o, (str, bytes)):
        o = o.item()
    if isinstance(o, float) and (math.isnan(o) or math.isinf(o)):
        return None
    return o


def handle(req: dict[str, Any]) -> dict[str, Any]:
    if req.get("op") == "ping":
        return {"ok": True}
    if req.get("op") == "score":
        nights = req.get("nights") or []
        return {"ok": True, "results": _clean(run(nights, req.get("mode", "auto")))}
    if req.get("op") == "intraday":
        # awake resting samples, oldest first: the fast pattern (heart rate climbing over hours while
        # pulse amplitude falls and temperature does not rise), judged against her last 7 days
        return {"ok": True, "flags": _clean(detect_fast_pattern(req.get("samples") or []))}
    if req.get("op") == "rules":
        # the clinical rules over a batch of cases, for the parity test against the TypeScript port
        out = [apply_responses(2, c["kind"], c.get("answers"), c.get("cuff"), c.get("heart_rate"), c.get("temperature_c"))
               for c in req.get("cases") or []]
        return {"ok": True, "results": _clean(out)}
    return {"ok": False, "error": f"unknown op {req.get('op')!r}"}


def main() -> int:
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        rid = None
        try:
            req = json.loads(line)
            rid = req.get("id")
            out = handle(req)
        except Exception as e:  # one bad request never takes the worker down
            out = {"ok": False, "error": f"{type(e).__name__}: {e}"}
        out["id"] = rid
        sys.stdout.write(json.dumps(out, separators=(",", ":")) + "\n")
        sys.stdout.flush()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
