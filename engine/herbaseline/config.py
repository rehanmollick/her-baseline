"""Paths and settings. Everything that touches secrets or identifiers lives under data/ (gitignored)."""
from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv

PRODUCT_NAME = "Her Baseline"

ROOT = Path(__file__).resolve().parents[2]
load_dotenv(ROOT / ".env")

DATA_DIR = ROOT / "data"                      # gitignored
CACHE_DIR = DATA_DIR / "cache" / "sensorbio"  # pseudonymized API responses
PRIVATE_DIR = DATA_DIR / "private"            # the only place real ids are stored
FEATURES_DIR = DATA_DIR / "features"          # derived features from the raw export
ARTIFACTS_DIR = ROOT / "web" / "public" / "artifacts"  # committed, pseudonymized JSON the app reads

EXPORT_DIR = Path(os.environ.get("EXPORT_DIR") or Path.home() / "Downloads" / "SHP hackathon data")

BASE_URL = os.environ.get("SENSORBIO_BASE_URL") or "https://api.sensorbio.com"
WEARER_PSEUDONYM = "R-01"


def api_key() -> str:
    key = os.environ.get("SENSORBIO_API_KEY", "")
    if not key:
        raise RuntimeError("SENSORBIO_API_KEY is not set (see .env.example)")
    return key


def wearer_user_id() -> str:
    return os.environ.get("SENSORBIO_WEARER_USER_ID", "")
