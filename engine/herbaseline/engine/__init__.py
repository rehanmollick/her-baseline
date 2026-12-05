"""The Her Baseline engine: personal baseline, multi-signal deviation, staged escalation."""
from .core import score_history, score_night, baseline_for  # noqa: F401
from .levels import assign_levels, apply_responses  # noqa: F401
from .patterns import match_pattern  # noqa: F401


def run(nights, mode="auto", extras_by_index=None):
    """Score a person's nights and assign levels. Returns one result dict per night."""
    return assign_levels(score_history(nights, mode), nights, extras_by_index)
