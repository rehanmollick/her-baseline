"""Check that the headline numbers written into the docs, the guided demo and the video script
still match the built artifacts and the current engine. Run after every data rebuild:  .venv/bin/python scripts/check_numbers.py
Exits 1 and lists each stale place if anything disagrees."""
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
A = ROOT / "web/public/artifacts"
# real-band counts come from the real nights themselves, scored by the current engine (the
# engine_stats.json artifact is a snapshot and goes stale as bands sync new nights)
sys.path.insert(0, str(ROOT / "engine"))
from herbaseline.engine import run  # noqa: E402

stats = {"nights_scored": 0, "watch": 0, "checkin": 0}
for _nights in json.loads((ROOT / "engine/seed/real_nights.json").read_text()).values():
    for _r in run(_nights, "auto"):
        if _r["grade"] == "unscored":
            continue
        stats["nights_scored"] += 1
        stats["watch"] += _r["level"] == 1
        stats["checkin"] += _r["level"] == 2
usage = json.loads((A / "sensorbio_usage.json").read_text())
wave = json.loads((A / "wavelength_agreement.json").read_text())["summary"]
index = json.loads((A / "index.json").read_text())

# nights a fixed oxygen limit would alarm on, counted the way the Quiet page counts them
rules = json.loads((A / "clinical_rules.json").read_text())
spo2_low = rules["maternal_early_warning"]["spo2_low"]
fixed_spo2 = 0
for f in sorted((A / "patients").glob("R-*.json")):
    pt = json.loads(f.read_text())
    scored = {e["date"] for e in pt["timeline"] if e["kind"] == "night" and e["grade"] != "unscored"}
    fixed_spo2 += sum(1 for n in pt["nights"] if n["date"] in scored and n.get("spo2") is not None and n["spo2"] < spo2_low)

calls = sum(v["calls"] if isinstance(v, dict) else v for v in usage["endpoints"].values())
gaps = [g["days_before_next_contact"] for g in index.get("ward_gaps", [])]
facts = {
    "real nights": stats["nights_scored"],
    "real check-ins": stats["checkin"],
    "real watches": stats["watch"],
    "still agree": wave["still"]["all_three_agree"],
    "still checked": wave["still"]["bursts_checked"],
    "moving agree": wave["moving"]["all_three_agree"],
    "moving checked": wave["moving"]["bursts_checked"],
    "api calls": calls,
    "endpoints": len(usage["endpoints"]),
    "fixed spo2 alarms": fixed_spo2,
    "gap low": round(min(gaps)) if gaps else None,
    "gap high": round(max(gaps)) if gaps else None,
}

# (pattern with one or more groups, the facts those groups must equal)
RULES = [
    (r"(\d+) real nights", ["real nights"]),
    (r"(\d+) check-ins? and (\d+) watches", ["real check-ins", "real watches"]),
    (r"(\d+) check-ins?,? (\d+) watches in (\d+)", ["real check-ins", "real watches", "real nights"]),
    (r"(\d+) check-ins in (\d+) real nights", ["real check-ins", "real nights"]),
    (r"On (\d+) real nights,? (?:from real bands, )?the phone asked (\d+) times", ["real nights", "real check-ins"]),
    (r"(\d+) of (\d+) still", ["still agree", "still checked"]),
    (r"(\d+) of (\d+) moving", ["moving agree", "moving checked"]),
    (r"([\d,]+) (?:REST API )?calls (?:on|,|across) (\d+) endpoints", ["api calls", "endpoints"]),
    (r"(\d+) to (\d+) days before", ["gap low", "gap high"]),
    (r"alarmed on (\d+) of (\d+) real nights", ["fixed spo2 alarms", "real nights"]),
]
FILES = [
    "README.md", "docs/pitch.md", "docs/devpost.md", "docs/video-narration.md",
]

bad = []
for f in FILES:
    text = (ROOT / f).read_text()
    for n, line in enumerate(text.split("\n"), 1):
        for pat, keys in RULES:
            for m in re.finditer(pat, line):
                got = [int(g.replace(",", "")) for g in m.groups()]
                want = [facts[k] for k in keys]
                if got != want:
                    bad.append(f"{f}:{n}: \"{m.group(0)}\" should be {want} ({', '.join(keys)})")

print("facts:", facts)
if bad:
    print(f"\n{len(bad)} stale number(s):")
    print("\n".join(bad))
    sys.exit(1)
print("all hard-coded headline numbers match the artifacts")
