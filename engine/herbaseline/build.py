"""Build the JSON artifacts the web app reads.

    python -m herbaseline.build

Reads the pseudonymized API cache and the local export when present, runs the engine, generates the
simulated patients and writes web/public/artifacts/. Real members that are not our own wearer are
published with coarse times and nightly aggregates only.
"""
from __future__ import annotations

import datetime as dt
import json
import shutil
from pathlib import Path
from typing import Any

from . import config, export, features
from .engine import run
from .engine.intraday import detect_fast_pattern
from .engine.rules import RULES_PATH
from .ppg.drift import DRIFT_THRESHOLD, drift_series
from .sim.generator import TZ, generate, ms, variability_from_real
from .sim.patients import build_sim_patients
from .state import state_at

ARTIFACT_VERSION = 1
SYNC_DELAY_MS = 20 * 60 * 1000
DEMO = {"start": "2026-11-23T00:00", "end": "2026-12-05T12:00", "default": "2026-11-28T09:00"}
BACKGROUND_MAX = 7
HALF_HOUR = 30 * 60 * 1000

NIGHT_KEYS = ["date", "start_ms", "end_ms", "start_local", "end_local", "hours", "asleep_hours", "fragmentation",
              "sleep_stretches", "longest_stretch_hours", "pooled_sessions", "pooled_asleep_hours",
              "hr", "resting_hr", "hrv", "resp", "temp", "spo2", "pulse_amp", "pulse_drift", "pulse_drift_detail", "pulse_screen_positive", "pulse_ood", "raw_ppg",
              "wavelength_agreement", "raw_trust", "pulse_untrusted",
              "steps", "late_workout", "late_workout_note", "sensorbio_scores", "sources"]


def _local_ms(s: str) -> int:
    return int(dt.datetime.fromisoformat(s).replace(tzinfo=TZ).timestamp() * 1000)


def pulse_threshold() -> float:
    """Threshold on personal pulse-shape drift (a z-like score) for a positive night."""
    return DRIFT_THRESHOLD


def _round(v: Any, nd: int = 2) -> Any:
    return round(v, nd) if isinstance(v, float) else v


def timeline_from(nights: list[dict[str, Any]], results: list[dict[str, Any]]) -> list[dict[str, Any]]:
    out = []
    for n, r in zip(nights, results):
        out.append({
            "t": n["end_ms"] + SYNC_DELAY_MS, "kind": "night", "date": n["date"], "level": r["level"],
            "score": r["score"], "grade": r["grade"], "checkin_kind": r["checkin_kind"],
            "reason": r["level_reason"], "headline": r["headline"], "detail": r["detail"],
            "pattern": r["pattern"], "resolved": r["resolved"], "streak": r.get("streak", 0),
        })
    return out


def night_records(nights: list[dict[str, Any]], results: list[dict[str, Any]]) -> list[dict[str, Any]]:
    recs = []
    for n, r in zip(nights, results):
        rec = {k: _round(n.get(k)) for k in NIGHT_KEYS if n.get(k) is not None}
        rec["t"] = n["end_ms"] + SYNC_DELAY_MS
        rec["result"] = {k: r.get(k) for k in ("grade", "score", "level", "level_name", "level_reason", "headline", "detail",
                                               "signals", "moved", "confidence", "rule", "pattern", "pattern_text",
                                               "pattern_evidence", "checkin_kind", "baseline", "baseline_mode", "streak",
                                               "resolved", "downgraded_from", "hard_limit", "persistent_single")}
        recs.append(rec)
    return recs


def daily_steps_api(pseud: str) -> dict[str, int]:
    f = config.CACHE_DIR / pseud / "steps" / "all.json"
    if not f.exists():
        return {}
    out: dict[str, int] = {}
    for r in json.loads(f.read_text()).get("data", []):
        d = dt.datetime.fromtimestamp(r["timestamp"] / 1000, TZ).date().isoformat()
        out[d] = out.get(d, 0) + int(r.get("steps") or 0)
    return out


def api_scores(pseud: str) -> dict[str, dict[str, float]]:
    """Sensor Bio's own daily scores from /v1/scores, by date."""
    d = config.CACHE_DIR / pseud / "scores"
    out: dict[str, dict[str, float]] = {}
    for f in sorted(d.glob("*.json")) if d.exists() else []:
        s = json.loads(f.read_text()) or {}
        row = {}
        for k in ("recovery", "sleep", "activity"):
            v = (s.get(k) or {}).get("value")
            if isinstance(v, (int, float)) and v > 0:
                row[k] = v
        if row:
            out[f.stem] = row
    return out


def api_trace(pseud: str, step_ms: int, with_detail: bool) -> list[dict[str, Any]]:
    """Downsample /v1/biometrics records to fixed steps (mean per bucket)."""
    f = config.CACHE_DIR / pseud / "biometrics" / "all.json"
    if not f.exists():
        return []
    buckets: dict[int, dict[str, list[float]]] = {}
    for r in json.loads(f.read_text()).get("data", []):
        b = buckets.setdefault(int(r["timestamp"]) // step_ms * step_ms, {"hr": [], "resp": [], "hrv": []})
        if r.get("bpm"):
            b["hr"].append(r["bpm"])
        if with_detail and r.get("brpm"):
            b["resp"].append(r["brpm"])
        if with_detail and r.get("hrv"):
            b["hrv"].append(r["hrv"])
    out = []
    for t in sorted(buckets):
        b = buckets[t]
        if not b["hr"]:
            continue
        row: dict[str, Any] = {"t": t, "hr": round(sum(b["hr"]) / len(b["hr"]), 1)}
        if b["resp"]:
            row["resp"] = round(sum(b["resp"]) / len(b["resp"]), 1)
        if b["hrv"]:
            row["hrv"] = round(sum(b["hrv"]) / len(b["hrv"]))
        out.append(row)
    return out


def add_export_temp(trace: list[dict[str, Any]], step_ms: int) -> list[dict[str, Any]]:
    if not export.available():
        return trace
    df = export.skin_temperature()
    if df.empty:
        return trace
    g = df.groupby(df["ts_ms"] // step_ms * step_ms)["temp_c"].mean()
    by_t = {x["t"]: x for x in trace}
    for t, v in g.items():
        if v < 28:      # band off the wrist
            continue
        by_t.setdefault(int(t), {"t": int(t)})["temp"] = round(float(v), 2)
    return [by_t[k] for k in sorted(by_t)]


WEARER_CONTEXT = {   # what the wearer told us about these days (from the build spec)
    "2026-11-26": "Mild watch: a few drinks the evening before",
    "2026-11-29": "Clear flag: long drive, hard late workout",
    "2026-11-30": "Short sleep: stepped down, low confidence",
}


def wearer_moments(nights: list[dict[str, Any]], results: list[dict[str, Any]]) -> list[dict[str, Any]]:
    out = []
    by = {n["date"]: (n, r) for n, r in zip(nights, results)}
    if "2026-11-25" in by:
        out.append({"label": "A typical night", "t": by["2026-11-25"][0]["end_ms"] + SYNC_DELAY_MS + 3600_000})
    for d, label in WEARER_CONTEXT.items():
        if d in by:
            out.append({"label": label, "t": by[d][0]["end_ms"] + SYNC_DELAY_MS + 3600_000})
    first2 = next(((n, r) for n, r in zip(nights, results) if r["level"] >= 2), None)
    if first2:
        out.append({"label": "Hackathon week: a real check-in", "t": first2[0]["end_ms"] + SYNC_DELAY_MS + 3600_000})
    return sorted(out, key=lambda m: m["t"])


def load_pulse_by_date() -> dict[str, dict[str, Any]]:
    pm = config.ARTIFACTS_DIR / "pulse_model.json"
    out: dict[str, dict[str, Any]] = {}
    if pm.exists():
        try:
            for n in json.loads(pm.read_text()).get("band_application", {}).get("nights", []):
                out[n["date"]] = n
        except Exception:
            pass
    return out


def prepare_real_nights(pseud: str, pulse_by_date: dict[str, dict[str, Any]] | None = None) -> list[dict[str, Any]]:
    """The exact nights the shipped artifacts score for one real band (steps, pulse flags, trust,
    coarse times). stats.py, sensitivity.py and hybrid.py use this too, so every page agrees."""
    is_wearer = pseud == config.WEARER_PSEUDONYM
    if pulse_by_date is None:
        pulse_by_date = load_pulse_by_date() if is_wearer else {}
    nights = features.nights_for(pseud)
    if len(nights) < 5:
        return []
    steps = daily_steps_api(pseud)
    scores = api_scores(pseud)
    for n in nights:
        if n["date"] in scores:
            n["sensorbio_scores"] = scores[n["date"]]
        prev = (dt.date.fromisoformat(n["date"]) - dt.timedelta(days=1)).isoformat()
        if prev in steps:
            n["steps"] = steps[prev]
        if is_wearer and n["date"] in pulse_by_date:
            pb = pulse_by_date[n["date"]]
            # the absolute classifier abstains when the wrist pulse is outside its training distribution
            n["pulse_ood"] = bool(pb.get("ood_flag"))
            if pb.get("pulse_amplitude") is not None:
                n["pulse_amp"] = pb["pulse_amplitude"]
            n["raw_ppg"] = {"channel": "ir", "n_clean_beats": pb.get("n_clean_beats"),
                            "hr_bpm": round(pb["features"]["hr_bpm"], 1) if pb.get("features") else None,
                            "r_ratio": pb.get("r_ratio"), "relative_oxygen_index": pb.get("relative_oxygen_index"),
                            "screen_probability_raw": pb.get("probability"), "abstained": bool(pb.get("abstained"))}
        if not is_wearer:   # coarse times for other real people
            for k in ("start_ms", "end_ms", "onset_ms", "wake_ms"):
                n[k] = int(round(n[k] / HALF_HOUR) * HALF_HOUR)
            n["start_local"] = dt.datetime.fromtimestamp(n["start_ms"] / 1000, TZ).strftime("%Y-%m-%dT%H:%M")
            n["end_local"] = dt.datetime.fromtimestamp(n["end_ms"] / 1000, TZ).strftime("%Y-%m-%dT%H:%M")
            n["hours"] = round(n["hours"] * 2) / 2
    if is_wearer:
        # signal trust from the raw PPG: three wavelengths agree AND the pulse is not weak
        wa = config.ARTIFACTS_DIR / "wavelength_agreement.json"
        untrusted: set[str] = set()
        if wa.exists():
            wj = json.loads(wa.read_text())
            by = {r["date"]: r for r in wj.get("nights", [])}
            rule = wj.get("trust_rule", {})
            for n in nights:
                r = by.get(n["date"])
                if r:
                    s = r["still"]
                    n["wavelength_agreement"] = {"agree": s["all_three_agree"], "checked": s["bursts_checked"],
                                                 "share": s["agree_share"], "median_spread_bpm": s["median_spread_bpm"]}
                    n["raw_trust"] = {"trusted": bool(r.get("trusted_night", True)), "trusted_bursts": r.get("trusted_bursts"),
                                      "bursts_checked": s["bursts_checked"], "weak_pulse": bool(r.get("weak_pulse_night")),
                                      "median_pulse_pct": r.get("median_pulse_pct"),
                                      "own_median_pulse_pct": rule.get("own_median_pulse_pct"),
                                      "pulse_floor_pct": rule.get("amp_floor_pct")}
                    if not n["raw_trust"]["trusted"]:
                        untrusted.add(n["date"])
        if pulse_by_date:
            # personal pulse-shape drift from our own raw-PPG beat features. Untrusted nights neither get a
            # drift value nor enter anyone else's baseline: the trust rule changes what the engine uses.
            feats = [None if n["date"] in untrusted else pulse_by_date.get(n["date"], {}).get("features") for n in nights]
            hindsight = drift_series(feats, "loo")
            prospective = drift_series(feats, "causal")     # earlier nights only: what a live system has
            for n, d, c in zip(nights, hindsight, prospective):
                if n["date"] in untrusted:
                    n["pulse_untrusted"] = True
                    n["pulse_screen_positive"] = False
                    continue
                if d:
                    n["pulse_drift"] = d["drift"]
                    n["pulse_screen_positive"] = d["positive"]
                    n["pulse_drift_detail"] = {"n_baseline_nights": d["n_baseline_nights"], "features": d["features"][:4],
                                               "baseline": "leave-one-out over this person's other trusted nights with raw PPG (hindsight)",
                                               "prospective": ({"drift": c["drift"], "positive": c["positive"],
                                                                "n_baseline_nights": c["n_baseline_nights"]} if c else None)}
    return nights


def build_real(pseud: str, is_wearer: bool, pulse_by_date: dict[str, dict[str, Any]], thr: float) -> dict[str, Any] | None:
    nights = prepare_real_nights(pseud, pulse_by_date)
    if not nights:
        return None
    results = run(nights, "auto")
    trace = api_trace(pseud, 15 * 60 * 1000 if is_wearer else 60 * 60 * 1000, with_detail=is_wearer)
    if is_wearer:
        trace = add_export_temp(trace, 15 * 60 * 1000)
    last_t = max([n["end_ms"] for n in nights] + [x["t"] for x in trace[-1:]])
    return {
        "id": pseud, "display": f"Patient {pseud}", "source": "real", "tag": "Real band data",
        "tag_detail": "Team wearer, real band data" if is_wearer else "Real band data, pseudonymized hackathon volunteer",
        "story": ("Our own wearer, not a postpartum patient. Healthy, with rough nights that the engine watched and let clear, and one real check-in during hackathon week. The app's wording (\"her\", \"she\") is the product's voice, not a description of the wearer."
                  if is_wearer else "Background ward. A real Sensor Bio band worn by a hackathon volunteer, not a postpartum patient. The app's wording (\"her\", \"she\") is the product's voice, not a description of the wearer."),
        "condition": None, "delivered": None, "vignette": None,
        "signals_available": sorted({k for n in nights for k in ("hr", "hrv", "resp", "temp", "spo2") if n.get(k) is not None}),
        "nights": night_records(nights, results), "timeline": timeline_from(nights, results),
        "trace": trace, "trace_step_min": 15 if is_wearer else 60,
        "scripted": [], "care": [], "key_moments": wearer_moments(nights, results) if is_wearer else [], "last_data_t": last_t,
    }


def _simulate(sim, thr: float):
    g = generate(sim)
    nights = g["nights"]
    for n in nights:
        n["pulse_screen_positive"] = n["pulse_drift"] >= thr
        n["sources"] = {k: "simulated" for k in ("hr", "hrv", "resp", "temp", "spo2")}
    results = run(nights, "causal")
    flags = detect_fast_pattern(g["trace"], g["sleep_windows"])
    return g, nights, results, flags


def _accepted(acc: dict[str, Any], nights, results, flags) -> bool:
    by = {n["date"]: r for n, r in zip(nights, results)}
    if "quiet" in acc:
        a, b = acc["quiet"]
        if any(r["level"] >= 1 for d, r in by.items() if a <= d <= b):
            return False
    for d, lv in acc.get("levels", {}).items():
        if by[d]["level"] != lv:
            return False
    for d, pat in acc.get("pattern", {}).items():
        if by[d]["pattern"] != pat:
            return False
    if "intraday_on" in acc:
        days = {dt.datetime.fromtimestamp(f["t"] / 1000, TZ).date().isoformat() for f in flags}
        if days != {acc["intraday_on"]}:
            return False
    for kind, (a, b) in acc.get("kind_by", {}).items():
        first = next((n["date"] for n, r in zip(nights, results) if r["level"] >= 2 and r["checkin_kind"] == kind), None)
        if not first or not (a <= first <= b):
            return False
    if "first_level2_pattern" in acc:
        first = next((r for r in results if r["level"] >= 2), None)
        if not first or first["pattern"] != acc["first_level2_pattern"]:
            return False
    return True


def build_sim(spec: dict[str, Any], variability: dict[str, float], thr: float) -> dict[str, Any]:
    """Generate one simulated patient. The seed is searched (from the configured one upward) for a
    run whose healthy period is quiet and whose scripted moments land on the scripted days, so the
    demo script is stable. The search is disclosed in the artifact."""
    sim = spec["sim"]
    sim.variability = {**sim.variability, **{k: v for k, v in variability.items() if v > 0}}
    seed0 = sim.seed
    tried = 0
    while True:
        g, nights, results, flags = _simulate(sim, thr)
        tried += 1
        if "accept" not in spec or _accepted(spec["accept"], nights, results, flags) or tried >= 300:
            break
        sim.seed += 1
    if tried >= 300:
        print(f"  warning: {sim.id} found no seed meeting the script; using seed {sim.seed}")
    timeline = timeline_from(nights, results)
    meta = spec["meta"]

    scripted = [dict(r, t=ms(r["t"])) for r in spec.get("scripted", [])]
    care = [dict(c, t=ms(c["t"])) for c in spec.get("care", [])]
    moments = [{"label": m["label"], "t": ms(m["t"])} for m in spec.get("key_moments", [])]

    # fast intraday pattern (hemorrhage)
    for f in flags:
        timeline.append({
            "t": f["t"], "kind": "intraday", "date": dt.datetime.fromtimestamp(f["t"] / 1000, TZ).date().isoformat(),
            "level": 2, "score": 85, "grade": "strong", "checkin_kind": "hemorrhage",
            "reason": "Heart rate rising fast with a weakening pulse. A quick bleeding check and cuff reading are the next step.",
            "headline": "Fast change over the last few hours",
            "detail": (f"Resting heart rate {f['hr_now']} bpm, usually about {f['hr_usual']} at this time of day "
                       f"(up {f['hr_rise_bpm']:.0f} over {f['hours']:.0f} hours); pulse amplitude down {f['amp_drop_pct']:.0f}%; "
                       "skin temperature not raised."),
            "pattern": "hemorrhage", "resolved": False, "intraday": f,
        })
    timeline.sort(key=lambda e: e["t"])
    if flags and spec.get("scripted_relative"):
        t0 = flags[0]["t"]
        scripted += [{k: v for k, v in dict(r, t=t0 + r["after_min"] * 60000).items() if k != "after_min"} for r in spec["scripted_relative"]]
        care += [{k: v for k, v in dict(c, t=t0 + c["after_min"] * 60000).items() if k != "after_min"} for c in spec.get("care_relative", [])]
        for m in spec.get("key_moments_relative", []):
            moments.append({"label": m["label"], "t": ms(dt.datetime.fromisoformat(f"{m['at'][0]}T{m['at'][1]}").replace(tzinfo=TZ)) if "at" in m else t0 + m["after_min"] * 60000})
    if spec.get("scripted_by_kind"):
        seen: set[str] = set()
        for e in timeline:
            k = e["checkin_kind"]
            if e["level"] < 2 or k in seen or k not in spec["scripted_by_kind"]:
                continue
            seen.add(k)
            s = spec["scripted_by_kind"][k]
            scripted.append({"t": e["t"] + s["after_min"] * 60000, "type": "checkin", "kind": k, "answers": s["answers"]})
            for c in spec.get("care_after_kind", {}).get(k, []):
                care.append({"t": e["t"] + c["after_min"] * 60000, "type": c["type"], "text": c["text"]})
            if k in spec.get("moments_by_kind", {}):
                moments.append({"label": spec["moments_by_kind"][k], "t": e["t"] + 5 * 60000})
                moments.append({"label": "She answers", "t": e["t"] + (s["after_min"] + 3) * 60000})
        first_watch = next((e for e in timeline if e["level"] == 1 and e["date"] >= "2026-11-20"), None)
        if first_watch:
            moments.append({"label": "Watch: first night off baseline", "t": first_watch["t"] + 600000})
    trace = [{k: v for k, v in x.items() if k not in ("asleep",)} for x in g["trace"]]
    cond = sim.conditions[0] if sim.conditions else None
    return {
        "id": sim.id, "display": f"Patient {sim.id}", "source": "simulated", "tag": "Simulated",
        "tag_detail": "Simulated patient. Baseline variability derived from real band data; condition trajectory injected.",
        "story": meta["story"], "condition": meta["condition"], "delivered": meta["delivered"], "vignette": meta["vignette"],
        "simulation": {"seed": sim.seed, "seeds_tried": tried,
                       "seed_note": f"Seed searched from {seed0} for a run where the healthy period is quiet and scripted moments land on the scripted days.", "baseline": sim.base, "condition": cond.name if cond else None,
                       "onset": cond.onset.isoformat() if cond else None, "effects_at_full_severity": cond.effects if cond else None,
                       "shape_source": cond.shape_source if cond else None,
                       "variability_source": "night-to-night spread measured on the team wearer's real band data"},
        "signals_available": ["hr", "hrv", "resp", "spo2", "temp"],
        "nights": night_records(nights, results), "timeline": timeline,
        "trace": trace, "trace_step_min": 15,
        "scripted": sorted(scripted, key=lambda r: r["t"]), "care": sorted(care, key=lambda r: r["t"]),
        "key_moments": sorted(moments, key=lambda m: m["t"]), "last_data_t": trace[-1]["t"],
    }


def ward_gaps(patients: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """For each simulated patient: when the engine first watched, first asked her, when she was routed
    (with the scripted answers), and when the next scheduled contact would have been. A schedule
    comparison, not an outcome claim."""
    out = []
    for p in patients:
        if p["source"] != "simulated":
            continue
        nxt = (p.get("vignette") or {}).get("next_scheduled_contact")
        if not nxt:
            continue
        story_start = _local_ms("2026-11-23T00:00")
        entries = [e for e in p["timeline"] if e["t"] >= story_start]
        watch = next((e["t"] for e in entries if e["level"] >= 1), None)
        asked = next((e["t"] for e in entries if e["level"] >= 2), None)
        routed = None
        times = sorted({r["t"] for r in p["scripted"]})
        for tt in times:
            if state_at(p, tt + 1000)["status"] == "routed":
                routed = tt
                break
        nxt_t = _local_ms(nxt["date"] + "T09:00")
        delivered = _local_ms(p["delivered"] + "T00:00")
        day = lambda x: None if x is None else int((x - delivered) // 86400000)
        out.append({"id": p["id"], "story": p["story"], "condition": p["condition"],
                    "first_watch_t": watch, "first_asked_t": asked, "routed_t": routed, "next_contact_t": nxt_t,
                    "next_contact": nxt["what"], "day_watch": day(watch), "day_asked": day(asked), "day_routed": day(routed),
                    "day_next_contact": day(nxt_t),
                    "days_before_next_contact": round((nxt_t - routed) / 86400000, 1) if routed else None})
    return out


def demo_range(patients: list[dict[str, Any]]) -> dict[str, int]:
    """The demo clock range. The end stretches to cover the newest real night after a fresh sync."""
    d = {k: _local_ms(v) for k, v in DEMO.items()}
    newest = max((e["t"] for p in patients if p["source"] == "real" for e in p["timeline"]), default=0)
    if newest + 3 * 3600_000 > d["end"]:
        d["end"] = (newest + 3 * 3600_000) // 3600_000 * 3600_000
    return d


def state_vectors(patients: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Reference outputs of state_at for the TypeScript port to be tested against."""
    vec = []
    rng = demo_range(patients)
    a, b = rng["start"], rng["end"]
    for p in patients:
        times = set(range(a, b + 1, 6 * 3600 * 1000))
        for e in p["timeline"] + p["scripted"] + p["care"]:
            if a <= e["t"] <= b:
                times |= {e["t"] - 60000, e["t"] + 60000}
        for t in sorted(times):
            s = state_at(p, t)
            vec.append({"id": p["id"], "t": t, "level": s["level"], "status": s["status"], "urgency": s["urgency"]})
    return vec


def _spearman(a: list[float], b: list[float]) -> float | None:
    if len(a) < 5:
        return None
    def rank(v):
        order = sorted(range(len(v)), key=lambda i: v[i])
        r = [0.0] * len(v)
        for pos, i in enumerate(order):
            r[i] = pos
        return r
    ra, rb = rank(a), rank(b)
    ma, mb = sum(ra) / len(ra), sum(rb) / len(rb)
    num = sum((x - ma) * (y - mb) for x, y in zip(ra, rb))
    den = (sum((x - ma) ** 2 for x in ra) * sum((y - mb) ** 2 for y in rb)) ** 0.5
    return round(num / den, 2) if den else None


def raw_validation(wearer: dict[str, Any] | None) -> dict[str, Any] | None:
    """How our own raw-PPG processing compares with Sensor Bio's nightly numbers on the same nights."""
    if not wearer:
        return None
    rows = [n for n in wearer["nights"] if n.get("raw_ppg") and n["raw_ppg"].get("hr_bpm")]
    if len(rows) < 5:
        return None
    hr_pairs = [(n["raw_ppg"]["hr_bpm"], n["hr"]) for n in rows if n.get("hr")]
    ox_pairs = [(n["raw_ppg"]["relative_oxygen_index"], n["spo2"]) for n in rows
                if n["raw_ppg"].get("relative_oxygen_index") is not None and n.get("spo2")]
    diffs = [a - b for a, b in hr_pairs]
    worst_i = max(range(len(diffs)), key=lambda i: abs(diffs[i]))
    rest = [d for i, d in enumerate(diffs) if i != worst_i]
    worst = rows[worst_i]
    return {
        "n_nights": len(rows),
        "heart_rate": {"n": len(hr_pairs), "mean_abs_diff_bpm": round(sum(abs(d) for d in diffs) / len(diffs), 2),
                       "mean_diff_bpm": round(sum(diffs) / len(diffs), 2),
                       "spearman": _spearman([a for a, _ in hr_pairs], [b for _, b in hr_pairs]),
                       "worst_night": {"date": worst["date"], "diff_bpm": round(diffs[worst_i], 2),
                                       "pulse_amplitude_pct": worst.get("pulse_amp"),
                                       "median_pulse_amplitude_pct": sorted(n.get("pulse_amp") or 0 for n in rows)[len(rows) // 2]},
                       "mean_abs_diff_without_worst_bpm": round(sum(abs(d) for d in rest) / len(rest), 2),
                       "range_without_worst_bpm": [round(min(rest), 2), round(max(rest), 2)],
                       "note": "Heart rate from our own beat detection on raw IR PPG (still bursts) vs Sensor Bio's average sleeping heart rate from /v1/sleep. Ours reads higher on every night; we have not established why (different minutes are averaged). One person, 11 nights: direction only."},
        "oxygen": {"n": len(ox_pairs), "spearman": _spearman([a for a, _ in ox_pairs], [b for _, b in ox_pairs]),
                   "note": "Our uncalibrated red/IR ratio R (lower R goes with higher oxygen) vs Sensor Bio's nightly SpO2 from /v1/sleep. Rank correlation only, 11 nights from one person."},
        "pairs": [{"date": n["date"], "raw_hr": n["raw_ppg"]["hr_bpm"], "api_hr": n.get("hr"),
                   "raw_oxygen_index": n["raw_ppg"].get("relative_oxygen_index"), "raw_r_ratio": n["raw_ppg"].get("r_ratio"),
                   "pulse_amplitude_pct": n.get("pulse_amp"), "api_spo2": n.get("spo2")} for n in rows],
    }


def recovery_agreement(patients: list[dict[str, Any]]) -> dict[str, Any] | None:
    """Our deviation score vs Sensor Bio's recovery score on the same real nights."""
    pairs = []
    for p in patients:
        if p["source"] != "real":
            continue
        for n in p["nights"]:
            rec = (n.get("sensorbio_scores") or {}).get("recovery")
            if rec is not None and n["result"]["grade"] != "unscored":
                pairs.append((n["result"]["score"], rec, n["result"]["level"]))
    if len(pairs) < 10:
        return None
    by_level = {}
    for lv in (0, 1, 2):
        r = sorted(rec for _, rec, l in pairs if l == lv)
        if r:
            by_level[str(lv)] = {"nights": len(r), "median_recovery": r[len(r) // 2]}
    within = []
    for p in patients:
        if p["source"] != "real":
            continue
        pp = [(n["result"]["score"], (n.get("sensorbio_scores") or {}).get("recovery")) for n in p["nights"]
              if (n.get("sensorbio_scores") or {}).get("recovery") is not None and n["result"]["grade"] != "unscored"]
        rho = _spearman([a for a, _ in pp], [b for _, b in pp]) if len(pp) >= 8 else None
        if rho is not None:
            within.append(rho)
    within.sort()
    return {"n_nights": len(pairs), "spearman": _spearman([a for a, _, _ in pairs], [b for _, b, _ in pairs]),
            "within_person_spearman": within,
            "within_person_median": within[len(within) // 2] if within else None,
            "median_recovery_by_level": by_level,
            "note": "A sanity check, not a validation: both scores are computed from the same sleeping heart rate and HRV, and nights from the same person are not independent. It shows the engine is not contradicting Sensor Bio's recovery score. The two answer different questions: recovery says how ready, ours says which signals moved against her own baseline and what to ask."}


def api_usage() -> dict[str, Any]:
    out: dict[str, Any] = {"endpoints": {}, "last_sync": None, "http_version": "HTTP/2"}
    f = config.CACHE_DIR / "api_usage.json"
    if f.exists():
        out.update(json.loads(f.read_text()))
    cov = config.CACHE_DIR / "coverage.json"
    if cov.exists():
        c = json.loads(cov.read_text())
        out["coverage"] = {"members": c["members"], "date_range": c["date_range"],
                           "members_with_5_plus_nights": c["members_with_5_plus_nights"],
                           "rows": [r for r in c["rows"] if r["main_nights"] > 0]}
    return out


def main() -> int:
    out_dir = config.ARTIFACTS_DIR
    (out_dir / "patients").mkdir(parents=True, exist_ok=True)
    thr = pulse_threshold()
    pulse_by_date: dict[str, dict[str, Any]] = {}
    pm = out_dir / "pulse_model.json"
    if pm.exists():
        try:
            for n in json.loads(pm.read_text()).get("band_application", {}).get("nights", []):
                pulse_by_date[n["date"]] = n
        except Exception:
            pass

    patients: list[dict[str, Any]] = []
    have_cache = (config.CACHE_DIR / config.WEARER_PSEUDONYM).exists()
    if have_cache:
        w = build_real(config.WEARER_PSEUDONYM, True, pulse_by_date, thr)
        if w:
            patients.append(w)
        cov = json.loads((config.CACHE_DIR / "coverage.json").read_text())
        n_bg = 0
        for r in cov["rows"]:
            if r["patient"] == config.WEARER_PSEUDONYM or n_bg >= BACKGROUND_MAX:
                continue
            if not (config.CACHE_DIR / r["patient"] / "biometrics").exists():
                continue
            p = build_real(r["patient"], False, {}, thr)
            if p:
                patients.append(p)
                n_bg += 1
    else:
        # no cache on this machine: keep the previously built real patients
        for f in sorted((out_dir / "patients").glob("R-*.json")):
            patients.append(json.loads(f.read_text()))
        print("no API cache found: reusing committed real-patient artifacts")

    wearer = next((p for p in patients if p["id"] == config.WEARER_PSEUDONYM), None)
    variability = variability_from_real([n for n in wearer["nights"]]) if wearer else {}
    for spec in build_sim_patients():
        patients.append(build_sim(spec, variability, thr))

    order = {"S": 0, "R": 1}
    patients.sort(key=lambda p: (order[p["id"][0]], p["id"]))
    for p in patients:
        (out_dir / "patients" / f"{p['id']}.json").write_text(json.dumps(p, separators=(",", ":")))
    index = {
        "version": ARTIFACT_VERSION, "product": config.PRODUCT_NAME,
        "generated_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "tz_offset_min": -360,
        "demo": demo_range(patients),
        "pulse_threshold": thr,
        "simulation_variability": {k: round(v, 3) for k, v in variability.items()},
        "raw_validation": raw_validation(wearer),
        "recovery_agreement": recovery_agreement(patients),
        "ward_gaps": ward_gaps(patients),
        "patients": [{k: p[k] for k in ("id", "display", "source", "tag", "tag_detail", "story", "condition", "delivered",
                                         "vignette", "timeline", "scripted", "care", "key_moments", "last_data_t",
                                         "signals_available")} for p in patients],
    }
    (out_dir / "index.json").write_text(json.dumps(index, separators=(",", ":")))
    shutil.copy(RULES_PATH, out_dir / "clinical_rules.json")
    (out_dir / "state_vectors.json").write_text(json.dumps(state_vectors(patients), separators=(",", ":")))
    (out_dir / "sensorbio_usage.json").write_text(json.dumps(api_usage(), indent=1))
    print(f"wrote {len(patients)} patients to {out_dir}")
    for p in patients:
        lv = [e["level"] for e in p["timeline"]]
        print(f"  {p['id']}  nights={len(p['nights']):2d}  max level={max(lv)}  L1={lv.count(1)} L2={lv.count(2)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
