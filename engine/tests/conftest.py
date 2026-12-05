import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


@pytest.fixture(scope="session")
def r01_nights():
    return json.loads((Path(__file__).parent / "fixtures" / "r01_nights.json").read_text())["nights"]
