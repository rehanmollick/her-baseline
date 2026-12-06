"""The API layer is checked against Sensor Bio's published OpenAPI document. No network needed."""
import json
from pathlib import Path

import pytest

from herbaseline.sensorbio import generated
from herbaseline.sensorbio.client import READ_ENDPOINTS, SensorBioClient
from herbaseline.sensorbio.pseudonym import Pseudonyms

SPEC = json.loads((Path(generated.__file__).parent / "openapi.json").read_text())


def test_every_allowed_endpoint_is_a_get_in_the_published_spec():
    for path in READ_ENDPOINTS:
        assert path in SPEC["paths"], path
        assert "get" in SPEC["paths"][path], path


def test_generated_layer_matches_the_spec_parameters():
    for path, meta in generated.ENDPOINTS.items():
        params = [p for p in SPEC["paths"][path]["get"].get("parameters", []) if p.get("in") == "query"]
        assert meta["required"] == [p["name"] for p in params if p.get("required")]
    assert set(generated.ENDPOINTS) == READ_ENDPOINTS


def test_client_refuses_write_and_unknown_endpoints():
    c = SensorBioClient(api_key="not-a-real-key", base_url="https://example.invalid")
    for path in ("/v1/organizations/invite-user", "/v1/organizations/user-device-lock",
                 "/v1/organizations/data-download/raw/send-request", "/v1/anything-else"):
        with pytest.raises(ValueError):
            c.get(path)
    assert not hasattr(c, "post") and not hasattr(c, "put") and not hasattr(c, "delete")
    c.close()


def test_scrub_drops_identity_fields_and_replaces_ids(tmp_path, monkeypatch):
    from herbaseline import config
    monkeypatch.setattr(config, "PRIVATE_DIR", tmp_path)
    monkeypatch.setattr(config, "wearer_user_id", lambda: "user-aaa")
    ps = Pseudonyms()
    ps.assign(["user-bbb", "user-ccc"])
    assert ps.pseudonym("user-aaa") == "R-01"
    raw = {"id": "user-bbb", "name": "Someone Real", "email": "someone@example.com", "birthday": "1990-01-01",
           "goals": {"steps": 8000}, "nested": [{"user_id": "user-ccc", "note": "contact someone@example.com"}]}
    out = ps.scrub(raw)
    text = json.dumps(out)
    assert "Someone" not in text and "@" not in text and "1990" not in text
    assert "user-bbb" not in text and "user-ccc" not in text
    assert out["id"] == "R-02" and out["goals"] == {"steps": 8000}


def test_rate_limit_waits_as_long_as_the_api_asks(monkeypatch):
    import httpx
    from herbaseline.sensorbio import client as mod
    seen = {"n": 0}

    def handler(req: httpx.Request) -> httpx.Response:
        seen["n"] += 1
        if seen["n"] == 1:
            return httpx.Response(429, headers={"Retry-After": "7"}, text="slow down")
        return httpx.Response(200, json={"data": []})

    slept: list[float] = []
    monkeypatch.setattr(mod.time, "sleep", lambda s: slept.append(s))
    c = SensorBioClient(api_key="k", base_url="https://example.invalid")
    c._http = httpx.Client(transport=httpx.MockTransport(handler), base_url="https://example.invalid")
    assert c.get("/v1/sleep", user_id="u", date="2026-12-01") == {"data": []}
    assert slept == [7.0]
    assert [x["status"] for x in c.calls] == [429, 200]
    c.close()


def test_retry_after_is_capped_and_falls_back_to_backoff():
    import httpx
    from herbaseline.sensorbio.client import _retry_after
    assert _retry_after(httpx.Response(429, headers={"Retry-After": "600"})) == 30.0
    assert _retry_after(httpx.Response(429)) is None
    # the HTTP-date form: a date already past means retry now; junk falls back to backoff
    assert _retry_after(httpx.Response(503, headers={"Retry-After": "Wed, 21 Oct 2015 07:28:00 GMT"})) == 0.0
    assert _retry_after(httpx.Response(503, headers={"Retry-After": "soon"})) is None
