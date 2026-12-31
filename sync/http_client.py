"""HTTP client thread-safe dengan rate limiter, retry backoff, dan mirror fallback."""

from __future__ import annotations

import logging
import threading
import time
from typing import Any, Optional

import requests

logger = logging.getLogger("mlplus.sync.http")


def extract_list_payload(payload: Any) -> list[dict[str, Any]]:
    """Ambil list record dari berbagai bentuk pembungkus JSON API umum."""
    if isinstance(payload, list):
        return [r for r in payload if isinstance(r, dict)]
    if isinstance(payload, dict):
        for key in ("records", "data", "items", "results", "heroes", "matchups"):
            candidate = payload.get(key)
            if isinstance(candidate, list):
                return [r for r in candidate if isinstance(r, dict)]
            if isinstance(candidate, dict):
                nested = extract_list_payload(candidate)
                if nested:
                    return nested
    return []


def extract_total_count(payload: Any) -> Optional[int]:
    """Ambil nilai total record dari pembungkus respons Rone Arena API (data.total)."""
    if isinstance(payload, dict):
        data = payload.get("data")
        raw = data.get("total") if isinstance(data, dict) and data.get("total") is not None else payload.get("total")
        if raw is not None and not isinstance(raw, bool):
            try:
                return int(float(raw))
            except (TypeError, ValueError):
                return None
    return None


class RateLimiter:
    """Rate limiter thread-safe berbasis interval minimum antar request."""

    def __init__(self, rps: float) -> None:
        self.min_interval = 1.0 / max(rps, 0.1)
        self._last_ts = 0.0
        self._lock = threading.Lock()

    def wait(self) -> None:
        with self._lock:
            now = time.monotonic()
            elapsed = now - self._last_ts
            sleep_for = self.min_interval - elapsed if elapsed < self.min_interval else 0.0
            self._last_ts = now + sleep_for
        if sleep_for > 0:
            time.sleep(sleep_for)


class UpstreamAPIClient:
    """Client HTTP read-only dengan session per thread, Retry-After, dan mirror fallback."""

    def __init__(
        self,
        primary_base: str,
        fallback_base: str = "",
        rps: float = 2.0,
        timeout_seconds: int = 20,
        max_retries: int = 3,
        page_size: int = 200,
        user_agent: str = "AplikasiMLPlus-Sync/1.0",
    ) -> None:
        self.base_urls = [u for u in dict.fromkeys([primary_base, fallback_base]) if u]
        self.limiter = RateLimiter(rps)
        self.timeout_seconds = max(1, timeout_seconds)
        self.max_retries = max(1, max_retries)
        self.page_size = max(1, page_size)
        self.user_agent = user_agent
        self._local = threading.local()
        self._sessions: list[requests.Session] = []
        self._sessions_lock = threading.Lock()

    def _get_session(self) -> requests.Session:
        sess = getattr(self._local, "session", None)
        if sess is None:
            sess = requests.Session()
            sess.headers.update({"User-Agent": self.user_agent, "Accept": "application/json"})
            self._local.session = sess
            with self._sessions_lock:
                self._sessions.append(sess)
        return sess

    def close(self) -> None:
        with self._sessions_lock:
            for sess in self._sessions:
                sess.close()
            self._sessions.clear()

    def get_json(self, path: str, params: Optional[dict[str, Any]] = None) -> Any:
        last_error: Optional[Exception] = None
        rel_path = path if path.startswith("/") else f"/{path}"

        for base_url in self.base_urls:
            url = f"{base_url}{rel_path}"
            for attempt in range(1, self.max_retries + 1):
                self.limiter.wait()
                try:
                    resp = self._get_session().get(url, params=params, timeout=self.timeout_seconds)
                    if resp.status_code == 429 or 500 <= resp.status_code < 600:
                        retry_after_raw = (resp.headers.get("Retry-After") or "").strip()
                        if retry_after_raw.isdigit():
                            wait_s = max(2, min(int(retry_after_raw), 60))
                        elif resp.status_code == 429:
                            wait_s = min(5 * (2 ** attempt), 45)
                        else:
                            wait_s = min(2 ** attempt, 10)
                        if attempt < self.max_retries:
                            logger.warning(
                                "HTTP %s dari %s (percobaan %d/%d), tunggu %ds...",
                                resp.status_code, url, attempt, self.max_retries, wait_s,
                            )
                            time.sleep(wait_s)
                        else:
                            logger.warning(
                                "HTTP %s dari %s (percobaan %d/%d), gagal final.",
                                resp.status_code, url, attempt, self.max_retries,
                            )
                        last_error = RuntimeError(f"HTTP {resp.status_code} from {url}")
                        continue
                    if 400 <= resp.status_code < 500 and resp.status_code != 408:
                        raise RuntimeError(f"HTTP {resp.status_code} (non-retryable) from {url}")
                    resp.raise_for_status()
                    return resp.json()
                except RuntimeError:
                    raise
                except (requests.RequestException, ValueError) as exc:
                    last_error = exc
                    wait_s = min(2 ** attempt, 10)
                    logger.warning(
                        "Gagal akses %s (percobaan %d/%d): %s",
                        url, attempt, self.max_retries, exc,
                    )
                    if attempt < self.max_retries:
                        time.sleep(wait_s)
            logger.warning("Beralih ke mirror berikutnya setelah gagal di %s", base_url)

        raise RuntimeError(f"Semua endpoint API gagal untuk path '{rel_path}': {last_error}")

    def get_paginated_records(
        self,
        path: str,
        params: Optional[dict[str, Any]] = None,
        page_size: Optional[int] = None,
        max_pages: int = 20,
    ) -> list[dict[str, Any]]:
        """Ambil seluruh halaman endpoint berpagination (size/index 1-based)."""
        records: list[dict[str, Any]] = []
        base_params = dict(params or {})
        eff_page_size = page_size or self.page_size
        total: Optional[int] = None

        for page_idx in range(1, max_pages + 1):
            req_params = {**base_params, "size": eff_page_size, "index": page_idx}
            payload = self.get_json(path, params=req_params)
            batch = extract_list_payload(payload)
            if total is None:
                total = extract_total_count(payload)
            if not batch:
                break
            records.extend(batch)
            if total is not None and len(records) >= total:
                break
            if total is None and len(batch) < eff_page_size:
                break
        return records
