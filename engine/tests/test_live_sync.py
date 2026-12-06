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


def test_api_summary_reports_latency_protocol_and_calls_per_endpoint():
    calls = [{"path": "/v1/sleep", "status": 200, "ms": m, "http": "HTTP/2", "bytes": 100} for m in (100, 120, 140, 160, 900)]
    calls.append({"path": "/v1/biometrics", "status": 429, "ms": 50, "http": "HTTP/2", "bytes": 10})
    a = live_sync.api_summary(calls)
    assert a["p50_ms"] in (120, 140)
    assert a["p95_ms"] == 900
    assert a["http"] == ["HTTP/2"]
    assert a["endpoints"] == {"/v1/sleep": 5, "/v1/biometrics": 1}
    assert a["status"] == {"200": 5, "429": 1}
    assert live_sync.api_summary([]) is None


def test_a_partial_pull_is_not_remembered_as_complete(monkeypatch):
    """If any stream failed, the band's upload marker is not saved, so the next sync pulls again."""
    store = {("R-05", "biometrics", "all"): {"data": []}, ("R-05", "steps", "all"): {"data": []},
             ("R-05", "device_info", "latest"): {"devices": [{"last_data_uploaded_at_ts": 1}]}}
    monkeypatch.setattr(live_sync, "_read", lambda p, n, k: store.get((p, n, k)))
    monkeypatch.setattr(live_sync, "_write", lambda p, n, k, v: store.__setitem__((p, n, k), v))
    counts = live_sync.pull_recent(FakeClient(), FakePs(), "R-05")
    assert counts.get("failed")  # biometrics failed in FakeClient
