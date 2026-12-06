"""Read-only Sensor Bio REST client.

- HTTP/2 only (the API answers 464 to HTTP/1.x).
- Only GET requests to an allowlist of read endpoints. The organization key can also invite
  users, lock devices and email raw exports; this client cannot reach any of that.
- The key never leaves this process and is never logged.
"""
from __future__ import annotations

import time
import email.utils
import random
from typing import Any, Iterator

import httpx

from .. import config

READ_ENDPOINTS = {
    "/v1/user",
    "/v1/organizations/users",
    "/v1/organizations/users/ids",
    "/v1/sleep",
    "/v1/sleep/details/day",
    "/v1/sleep/details/granular",
    "/v1/biometrics",
    "/v1/scores",
    "/v1/scores/recovery/details",
    "/v1/steps",
    "/v1/step/details",
    "/v1/calorie/details",
    "/v1/activities",
    "/v1/device-info",
    "/v1/insights",
    "/v1/timeseries/biometrics/cm",
    "/v1/timeseries/activity-normalized",
}


class SensorBioError(RuntimeError):
    def __init__(self, status: int, path: str, body: str = ""):
        super().__init__(f"Sensor Bio API {status} on {path}: {body[:200]}")
        self.status = status
        self.path = path


def _retry_after(r: httpx.Response) -> float | None:
    """The wait the API asks for (Retry-After, in seconds), capped at 30 s. None if absent or not a number."""
    raw = r.headers.get("retry-after", "")
    try:
        v = float(raw)
    except ValueError:
        # the HTTP-date form
        try:
            when = email.utils.parsedate_to_datetime(raw)
            v = when.timestamp() - time.time()
        except (TypeError, ValueError):
            return None
    return max(0.0, min(v, 30.0))


class SensorBioClient:
    def __init__(self, api_key: str | None = None, base_url: str | None = None, timeout: float = 30.0):
        self._http = httpx.Client(
            http2=True,
            base_url=(base_url or config.BASE_URL).rstrip("/"),
            headers={"Authorization": f"APIKey {api_key or config.api_key()}", "Accept": "application/json"},
            timeout=timeout,
        )
        self.calls: list[dict[str, Any]] = []  # endpoint usage log (no ids, no params values)

    def close(self) -> None:
        self._http.close()

    def __enter__(self) -> "SensorBioClient":
        return self

    def __exit__(self, *exc: Any) -> None:
        self.close()

    def get(self, path: str, **params: Any) -> Any:
        """GET a read endpoint. Returns parsed JSON, or None for 'no data' (204 or empty 200)."""
        if path not in READ_ENDPOINTS:
            raise ValueError(f"{path} is not an allowed read endpoint")
        params = {k: v for k, v in params.items() if v is not None}
        last: Exception | None = None
        for attempt in range(4):
            try:
                t0 = time.time()
                r = self._http.get(path, params=params)
            except httpx.HTTPError as e:  # network hiccup: retry
                last = e
                if attempt < 3:
                    time.sleep(1.5 * (attempt + 1) + random.uniform(0, 0.5))
                continue
            self.calls.append({"path": path, "status": r.status_code, "ms": int((time.time() - t0) * 1000),
                               "http": r.http_version, "bytes": len(r.content)})
            if r.status_code == 204 or (r.status_code == 200 and not r.content.strip()):
                return None
            if r.status_code == 200:
                return r.json()
            if r.status_code in (429, 500, 502, 503, 504):
                last = SensorBioError(r.status_code, path, r.text)
                if attempt < 3:  # never sleep after the last try
                    time.sleep(_retry_after(r) or 2.0 * (attempt + 1) + random.uniform(0, 0.5))
                continue
            raise SensorBioError(r.status_code, path, r.text)
        raise last if last else SensorBioError(0, path)

    # ---- organization ----
    def org_user_ids(self) -> Any:
        return self.get("/v1/organizations/users/ids")

    def org_users(self, items_per_page: int = 100) -> list[dict[str, Any]]:
        out: list[dict[str, Any]] = []
        page = 1
        while True:
            d = self.get("/v1/organizations/users", page=page, items_per_page=items_per_page)
            if not d:
                break
            items = _first_list(d)
            out.extend(items)
            pg = d.get("pagination") or {}
            if not items or page >= int(pg.get("available_pages") or 1):
                break
            page += 1
        return out

    # ---- per user, per date (date = local calendar date YYYY-MM-DD) ----
    def sleep(self, user_id: str, date: str) -> Any:
        return self.get("/v1/sleep", user_id=user_id, date=date)

    def sleep_details_day(self, user_id: str, date: str) -> Any:
        return self.get("/v1/sleep/details/day", user_id=user_id, date=date)

    def scores(self, user_id: str, date: str) -> Any:
        return self.get("/v1/scores", user_id=user_id, date=date)

    def device_info(self, user_id: str) -> Any:
        return self.get("/v1/device-info", user_id=user_id)

    # ---- watermark-paginated streams ----
    def paged(self, path: str, user_id: str, since_ms: int = 0, limit: int = 1000,
              max_pages: int = 1000) -> Iterator[dict[str, Any]]:
        """Yield records from /v1/biometrics, /v1/steps or /v1/activities, oldest first."""
        last_ts = since_ms
        for _ in range(max_pages):
            d = self.get(path, user_id=user_id, limit=limit, **{"last-timestamp": last_ts})
            items = _first_list(d) if d else []
            if not items:
                return
            yield from items
            newest = max(int(_ts(x) or 0) for x in items)
            # the API serves 50 records a page whatever limit asks for (checked Dec 6): follow its next link
            if newest <= last_ts or len(items) < limit and not ((d.get("links") or {}).get("next")):
                return
            last_ts = newest
        # never stop silently: the newest records would be lost without anyone knowing
        raise SensorBioError(0, path, f"page cap of {max_pages} reached")

    def biometrics(self, user_id: str, since_ms: int = 0, **kw: Any) -> Iterator[dict[str, Any]]:
        return self.paged("/v1/biometrics", user_id, since_ms, **kw)

    def steps(self, user_id: str, since_ms: int = 0, **kw: Any) -> Iterator[dict[str, Any]]:
        return self.paged("/v1/steps", user_id, since_ms, **kw)

    def timeseries_cm(self, user_id: str, start_ms: int, end_ms: int, metric: str | None = None) -> Any:
        return self.get("/v1/timeseries/biometrics/cm", user_id=user_id, start_timestamp_ms=start_ms,
                        end_timestamp_ms=end_ms, metric_filter=metric)


def _first_list(d: Any) -> list[dict[str, Any]]:
    if isinstance(d, list):
        return d
    if isinstance(d, dict):
        for k in ("data", "users", "items", "results"):
            if isinstance(d.get(k), list):
                return d[k]
        for v in d.values():
            if isinstance(v, list):
                return v
    return []


def _ts(x: dict[str, Any]) -> Any:
    for k in ("timestamp", "timestamp_ms", "start_timestamp", "start_time", "ts"):
        if k in x:
            return x[k]
    return None
