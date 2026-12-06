"""Live sync never loses cached data to a failed API call."""
from herbaseline import live_sync
from herbaseline.sensorbio.client import SensorBioError


class FakeClient:
    def __init__(self):
        self.calls = []

    def sleep(self, uid, d):
        return {"data": []}

    def scores(self, uid, d):
        return None

    def sleep_details_day(self, uid, d):
        return None

    def paged(self, path, uid, since_ms=None, limit=None):
        if path == "/v1/biometrics":
            raise SensorBioError(503, path, "down")
        return iter([])


class FakePs:
    def user_id(self, p):
        return "u"

    def scrub(self, x):
        return x


def test_a_failed_stream_keeps_its_cache_and_is_reported(monkeypatch):
    store = {("R-05", "biometrics", "all"): {"data": [{"timestamp": 10**13, "hr": 60}]}, ("R-05", "steps", "all"): {"data": []}}
    monkeypatch.setattr(live_sync, "_read", lambda p, n, k: store.get((p, n, k)))
    monkeypatch.setattr(live_sync, "_write", lambda p, n, k, v: store.__setitem__((p, n, k), v))
    counts = live_sync.pull_recent(FakeClient(), FakePs(), "R-05")
    assert counts["failed"] == ["biometrics"]
    assert store[("R-05", "biometrics", "all")]["data"] == [{"timestamp": 10**13, "hr": 60}]
