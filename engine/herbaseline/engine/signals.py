"""Signal definitions: direction of 'worse', units, plain-language names and noise floors."""
from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class Signal:
    key: str
    label: str            # plain language, used in explanations
    unit: str
    adverse: int          # +1 if higher is worse, -1 if lower is worse
    floor: float          # minimum robust sigma, so tiny natural variation never looks like a big z
    log: bool = False     # score in log space (HRV is right-skewed)
    edge: float = 0.0     # dead zone: a value this close to the edge of her usual range does not count as moved
    decimals: int = 0
    up_word: str = "higher"
    down_word: str = "lower"


SIGNALS: dict[str, Signal] = {
    "hr": Signal("hr", "sleeping heart rate", "bpm", +1, floor=1.5, decimals=0, edge=0.5),
    "hrv": Signal("hrv", "heart rate variability", "ms", -1, floor=0.2, log=True, decimals=0, edge=1.0),
    "resp": Signal("resp", "breathing rate", "breaths/min", +1, floor=0.4, decimals=1, up_word="faster", down_word="slower", edge=0.1),
    "temp": Signal("temp", "skin temperature", "°C", +1, floor=0.2, decimals=1, up_word="warmer", down_word="cooler", edge=0.05),
    "spo2": Signal("spo2", "blood oxygen estimate", "%", -1, floor=1.5, decimals=0, edge=0.5),
}

# Heart rate and HRV are two readings of one system (the autonomic nervous system). A drink, a late
# workout or a stressful day moves both together, so on their own they are one signal, not two.
# "Several signals" in the multi-signal rule means more than one body system.
SYSTEM = {"hr": "heart", "hrv": "heart"}

# thresholds for the multi-signal rule
Z_STRONG = 1.5
# 1.25, not 1.0: at 1.0, 31 of 112 healthy volunteers' real nights reached Watch or above (15 at 1.25), and a
# null simulation marked 12-13% of perfectly steady nights. 1.25 keeps all three ground-truth nights.
Z_MILD = 1.25
Z_CAP = 4.0

# baseline window
BASELINE_NIGHTS = 14
MIN_BASELINE_NIGHTS = 5

# confidence
SHORT_SLEEP_HOURS = 4.5
