"""
Aplikasi ML Plus — Daily Data Sync Worker (Fase 2)
Target path di repo : sync/sync_data.py

Tujuan:
- Menarik data hero, statistik win/pick/ban rate, matchup (counter/synergy),
  item, dan info patch dari API eksternal secara sopan (rate limited).
- Memvalidasi data sebelum menulis ke Supabase (menjaga last_known_good).
- Tidak pernah menimpa kurasi manual di tabel hero_tags atau baris
  hero_matchups dengan source = 'manual'.
- Menjaga database free tier Supabase tetap aktif lewat aktivitas harian.

Keamanan:
- HANYA gunakan SUPABASE_SECRET_KEY (sb_secret_...) di server / GitHub Secrets.
- Jangan pernah menaruh secret key di frontend (web/) atau meng-commit file .env.

Cara uji lokal (tanpa perlu API / secret key):
  python sync/sync_data.py --source mock --dry-run

Cara uji live (lihat hasil normalisasi tanpa menulis ke DB):
  python sync/sync_data.py --source live --dry-run

Cara jalan penuh (dipakai GitHub Actions harian):
  python sync/sync_data.py --source live
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import logging
import os
import re
import sys
import time
from dataclasses import dataclass, field
from typing import Any, Optional

import requests

try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass


# ---------------------------------------------------------------------------
# KONFIGURASI UTAMA (Sesuaikan endpoint & field mapping di bagian ini saja)
# ---------------------------------------------------------------------------

def _env_str(name: str, default: str) -> str:
    """Ambil env var; perlakukan nilai kosong ('') atau spasi sebagai tidak diisi."""
    val = os.getenv(name)
    if val is None or not val.strip():
        return default
    return val.strip()


def _env_int(name: str, default: int) -> int:
    val = _env_str(name, "")
    return int(val) if val else default


def _env_float(name: str, default: float) -> float:
    val = _env_str(name, "")
    return float(val) if val else default


PRIMARY_API_BASE = _env_str("API_BASE_URL", "https://arena.rone.dev/api").rstrip("/")
FALLBACK_API_BASE = _env_str("API_FALLBACK_URL", "https://arena.fastapicloud.dev/api").rstrip("/")

# Endpoint terverifikasi dari OpenAPI Rone Arena API v1.16.1 (/api/openapi.json).
# Semua path digabung dengan base URL di atas.
API_ENDPOINTS: dict[str, str] = {
    "patch": "/patches",                                 # list patch notes resmi (version, date ms)
    "heroes": "/heroes/positions",                       # daftar hero lengkap + roles, lanes, icon
    "hero_stats": "/heroes/rank",                        # win/pick/ban rate (0..1) + sub_hero counter delta
    "hero_counters": "/heroes/{hero_identifier}/counters",            # detail counter per hero (opsional)
    "hero_compatibility": "/heroes/{hero_identifier}/compatibility",  # detail synergy per hero (opsional)
    "hero_timeline": "/academy/heroes/{hero_identifier}/win-rate/timeline",  # kurva WR vs durasi
    "items": "/academy/equipment",                       # daftar equipment (tanpa harga/kategori)
    "spells": "/academy/spells",                         # daftar battle spells
    "emblems": "/academy/emblems",                       # daftar emblems/talents
}

# Rank tier yang didukung oleh Rone Arena API (/api/heroes/rank).
# Catatan: 'immortal' valid di schema.sql, tetapi belum tersedia di API ini.
RONE_API_RANK_TIERS = {"all", "epic", "legend", "mythic", "honor", "glory"}
API_PAGE_SIZE = _env_int("API_PAGE_SIZE", 200)
SYNC_COMPATIBILITY = _env_str("SYNC_COMPATIBILITY", "false").lower() in ("1", "true", "yes")
SYNC_COMPATIBILITY_RANKS = [
    t.strip().lower()
    for t in _env_str("SYNC_COMPATIBILITY_RANKS", "all,mythic").split(",")
    if t.strip()
]
SYNC_15D_MIN_PATCH_AGE_DAYS = _env_int("SYNC_15D_MIN_PATCH_AGE_DAYS", 12)
SYNC_15D_RANKS = [
    t.strip().lower()
    for t in _env_str("SYNC_15D_RANKS", "all,mythic").split(",")
    if t.strip()
]
SYNC_15D_STATS_MODE = _env_str("SYNC_15D_STATS", "auto").lower()
SYNC_TIMELINE = _env_str("SYNC_TIMELINE", "true").lower() in ("1", "true", "yes")
SYNC_TIMELINE_RANKS = [
    t.strip().lower()
    for t in _env_str("SYNC_TIMELINE_RANKS", "all,mythic").split(",")
    if t.strip()
]
TIMELINE_COOLDOWN_HOURS = _env_float("TIMELINE_COOLDOWN_HOURS", 24.0)
TIMELINE_REFRESH_UTC_CUTOFF_HOUR = _env_int("TIMELINE_REFRESH_UTC_CUTOFF_HOUR", 12)

LANE_TO_TIMELINE_PARAM = {
    "exp lane": "exp",
    "mid lane": "mid",
    "gold lane": "gold",
    "jungle": "jungle",
    "roam": "roam",
}

# Batas sopan: arena.rone.dev membatasi 50 request / 10 detik per IP.
# Default 2 request/detik (~20 req / 10 detik max) agar aman dari 429 di IP runner bersama.
MAX_REQUESTS_PER_SECOND = _env_float("RATE_LIMIT_RPS", 2.0)
HTTP_TIMEOUT_SECONDS = _env_int("HTTP_TIMEOUT_SECONDS", 20)
HTTP_MAX_RETRIES = _env_int("HTTP_MAX_RETRIES", 3)

# Ambang validasi last_known_good (cegah penimpaan jika API mengembalikan data kosong/rusak)
MIN_HERO_COUNT = _env_int("MIN_HERO_COUNT", 100)
MAX_HERO_DROP_RATIO = _env_float("MAX_HERO_DROP_RATIO", 0.15)  # tolak jika turun >15%
MIN_ITEM_COUNT = _env_int("MIN_ITEM_COUNT", 20)

# Default tier rank yang disinkronkan (harus cocok dengan CHECK constraint di schema.sql)
DEFAULT_RANK_TIERS = [
    t.strip().lower()
    for t in _env_str("SYNC_RANK_TIERS", "all,epic,legend,mythic,honor,glory,immortal").split(",")
    if t.strip()
]

# Ambang penyeimbang untuk sample_confidence (alpha = n / (n + k))
CONFIDENCE_K_MATCHES = _env_float("CONFIDENCE_K_MATCHES", 500.0)
CONFIDENCE_K_PICK_RATE = _env_float("CONFIDENCE_K_PICK_RATE", 0.8)

# Daftar enum valid (wajib sinkron dengan supabase/schema.sql)
VALID_WINDOWS = {"1d", "3d", "7d", "15d", "30d"}
VALID_RANK_TIERS = {"all", "epic", "legend", "mythic", "honor", "glory", "immortal"}
VALID_DAMAGE_TYPES = {"physical", "magic", "mixed"}
VALID_POWER_SPIKES = {"early", "mid", "late", "balanced"}
VALID_DATA_STATUS = {"live", "early_patch", "fallback"}
VALID_RELATION_TYPES = {"counter", "synergy"}
VALID_ITEM_CATEGORIES = {
    "attack", "magic", "defense", "movement",
    "jungling", "roaming", "emblem", "battle_spell",
}

# 15 item legacy/removed/discarded — wajib sinkron dengan web/src/lib/itemFilters.js
# Baris item tetap dipertahankan di DB (FK/riwayat aman), hanya is_active dipaksa False.
LEGACY_ITEM_SLUGS = frozenset({
    # 7 slug removed / discarded / non-equipment dari API
    "allow-throw",
    "ares-crown-removed",
    "evil-hunter-removed",
    "goldshine-hammer-removed",
    "greedy-crusher-removed",
    "throw-forbidden",
    "twilight-armor-discarded",
    # 8 item jungle / roam mask lama
    "beast-killer",
    "raptor-machete",
    "pillager-axe",
    "star-shard",
    "wooden-mask",
    "courage-mask",
    "shadow-mask",
    "awe-mask",
})

DEFAULT_PATCH_FALLBACK = _env_str("FALLBACK_PATCH_ID", "2.2.38")
DATA_SOURCE_NAME = _env_str("DATA_SOURCE_NAME", "rone_arena")
USER_AGENT = "AplikasiMLPlus-SyncWorker/0.1 (non-commercial fan project)"


# ---------------------------------------------------------------------------
# LOGGING
# ---------------------------------------------------------------------------

logging.basicConfig(
    level=_env_str("LOG_LEVEL", "INFO").upper(),
    format="%(asctime)s [%(levelname)s] %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
)
logger = logging.getLogger("mlbb_sync")


# ---------------------------------------------------------------------------
# HELPER UMUM
# ---------------------------------------------------------------------------

def slugify(value: str) -> str:
    """Ubah nama hero/item menjadi slug stabil (contoh: 'Yu Zhong' -> 'yu-zhong')."""
    text = value.strip().lower()
    text = text.replace("'", "").replace(".", "").replace("&", "and")
    text = re.sub(r"[^a-z0-9]+", "-", text)
    return text.strip("-")


def to_float(value: Any, default: Optional[float] = None) -> Optional[float]:
    if value is None or value == "":
        return default
    if isinstance(value, str):
        cleaned = value.strip().replace("%", "").replace(",", ".")
        try:
            return float(cleaned)
        except ValueError:
            return default
    try:
        return float(value)
    except (TypeError, ValueError):
        return default


def to_int(value: Any, default: Optional[int] = None) -> Optional[int]:
    if value is None or value == "":
        return default
    try:
        return int(float(value))
    except (TypeError, ValueError):
        return default


def to_str_list(value: Any) -> list[str]:
    if not value:
        return []
    if isinstance(value, str):
        parts = [p.strip() for p in re.split(r"[,/|]", value) if p.strip()]
        return parts
    if isinstance(value, list):
        return [str(v).strip() for v in value if str(v).strip()]
    return []


def parse_iso_date(value: Any) -> Optional[dt.date]:
    if value is None or value == "":
        return None
    if isinstance(value, dt.date) and not isinstance(value, dt.datetime):
        return value
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        ts = float(value)
        if ts > 1e11:  # Unix timestamp dalam milidetik (contoh: 1797408000000)
            ts /= 1000.0
        try:
            return dt.datetime.fromtimestamp(ts, tz=dt.timezone.utc).date()
        except (OverflowError, OSError, ValueError):
            return None
    text = str(value).strip()[:10]
    if text.isdigit() and len(text) >= 10:
        return parse_iso_date(int(str(value).strip()))
    try:
        return dt.date.fromisoformat(text)
    except ValueError:
        return None


def compute_adaptive_window(
    release_date: Optional[dt.date],
    today: Optional[dt.date] = None,
) -> tuple[str, str]:
    """
    Pilih jendela statistik adaptif berdasarkan umur patch:
    - Hari 0-1  : ('1d', 'early_patch')
    - Hari 2-4  : ('3d', 'early_patch')
    - Hari >= 5 : ('7d', 'live')
    Jika release_date tidak diketahui, default aman ke ('7d', 'early_patch').
    """
    if release_date is None:
        return ("7d", "early_patch")
    ref_date = today or dt.datetime.now(dt.timezone.utc).date()
    age_days = (ref_date - release_date).days
    if age_days <= 1:
        return ("1d", "early_patch")
    if age_days <= 4:
        return ("3d", "early_patch")
    return ("7d", "live")


def compute_sample_confidence(
    sample_count: Optional[float] = None,
    pick_rate: Optional[float] = None,
) -> float:
    """
    Hitung bobot kepercayaan alpha = n / (n + k) dalam rentang [0.0, 1.0].
    Jika API belum menyediakan jumlah match (n), gunakan pendekatan pick_rate.
    """
    if sample_count is not None and sample_count >= 0:
        alpha = sample_count / (sample_count + CONFIDENCE_K_MATCHES)
    elif pick_rate is not None and pick_rate >= 0:
        alpha = pick_rate / (pick_rate + CONFIDENCE_K_PICK_RATE)
    else:
        alpha = 0.0
    return round(max(0.0, min(1.0, alpha)), 3)


def normalize_rate(value: Any, is_ratio: bool = False) -> Optional[float]:
    """
    Normalisasi nilai persentase ke skala 0..100.
    Set is_ratio=True jika sumber API mengirim rasio 0..1 (seperti Rone Arena API:
    main_hero_win_rate = 0.581238 -> 58.12).
    """
    num = to_float(value)
    if num is None:
        return None
    if is_ratio:
        num *= 100.0
    return round(num, 2)


def compute_trend_delta(
    new_value: Optional[float],
    prev_value: Optional[float],
    prev_synced_at: Optional[str],
    now_utc: dt.datetime,
    min_hours_gap: float = 12.0,
) -> Optional[float]:
    """
    Hitung selisih tren (baru - lama) hanya jika jeda sync sebelumnya >= min_hours_gap
    agar tidak meng-nol-kan tren saat workflow dijalankan ulang di hari yang sama.
    """
    if new_value is None or prev_value is None or not prev_synced_at:
        return None
    try:
        prev_dt = dt.datetime.fromisoformat(prev_synced_at.replace("Z", "+00:00"))
        if prev_dt.tzinfo is None:
            prev_dt = prev_dt.replace(tzinfo=dt.timezone.utc)
    except ValueError:
        return None
    gap_hours = (now_utc - prev_dt).total_seconds() / 3600.0
    if gap_hours < min_hours_gap:
        return None
    return round(new_value - prev_value, 2)


def chunked(items: list[dict[str, Any]], size: int = 200) -> list[list[dict[str, Any]]]:
    return [items[i : i + size] for i in range(0, len(items), size)]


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
        if isinstance(data, dict) and data.get("total") is not None:
            return to_int(data.get("total"))
        if payload.get("total") is not None:
            return to_int(payload.get("total"))
    return None


# ---------------------------------------------------------------------------
# HTTP CLIENT DENGAN RATE LIMIT, RETRY & FALLBACK MIRROR
# ---------------------------------------------------------------------------

class RateLimiter:
    def __init__(self, rps: float) -> None:
        self.min_interval = 1.0 / max(rps, 0.1)
        self._last_ts = 0.0

    def wait(self) -> None:
        now = time.monotonic()
        elapsed = now - self._last_ts
        if elapsed < self.min_interval:
            time.sleep(self.min_interval - elapsed)
        self._last_ts = time.monotonic()


class UpstreamAPIClient:
    def __init__(
        self,
        primary_base: str = PRIMARY_API_BASE,
        fallback_base: str = FALLBACK_API_BASE,
        rps: float = MAX_REQUESTS_PER_SECOND,
    ) -> None:
        self.base_urls = [u for u in dict.fromkeys([primary_base, fallback_base]) if u]
        self.limiter = RateLimiter(rps)
        self.session = requests.Session()
        self.session.headers.update({"User-Agent": USER_AGENT, "Accept": "application/json"})

    def get_json(self, path: str, params: Optional[dict[str, Any]] = None) -> Any:
        last_error: Optional[Exception] = None
        rel_path = path if path.startswith("/") else f"/{path}"

        for base_url in self.base_urls:
            url = f"{base_url}{rel_path}"
            for attempt in range(1, HTTP_MAX_RETRIES + 1):
                self.limiter.wait()
                try:
                    resp = self.session.get(url, params=params, timeout=HTTP_TIMEOUT_SECONDS)
                    if resp.status_code == 429 or 500 <= resp.status_code < 600:
                        retry_after_raw = (resp.headers.get("Retry-After") or "").strip()
                        if retry_after_raw.isdigit():
                            wait_s = max(2, min(int(retry_after_raw), 60))
                        elif resp.status_code == 429:
                            wait_s = min(5 * (2 ** attempt), 45)
                        else:
                            wait_s = min(2 ** attempt, 10)
                        logger.warning(
                            "HTTP %s dari %s (percobaan %d/%d), tunggu %ds...",
                            resp.status_code, url, attempt, HTTP_MAX_RETRIES, wait_s,
                        )
                        if attempt < HTTP_MAX_RETRIES:
                            time.sleep(wait_s)
                        last_error = RuntimeError(f"HTTP {resp.status_code} from {url}")
                        continue
                    resp.raise_for_status()
                    return resp.json()
                except (requests.RequestException, ValueError) as exc:
                    last_error = exc
                    wait_s = min(2 ** attempt, 10)
                    logger.warning(
                        "Gagal akses %s (percobaan %d/%d): %s",
                        url, attempt, HTTP_MAX_RETRIES, exc,
                    )
                    if attempt < HTTP_MAX_RETRIES:
                        time.sleep(wait_s)
            logger.warning("Beralih ke mirror berikutnya setelah gagal di %s", base_url)

        raise RuntimeError(f"Semua endpoint API gagal untuk path '{rel_path}': {last_error}")

    def get_paginated_records(
        self,
        path: str,
        params: Optional[dict[str, Any]] = None,
        page_size: int = API_PAGE_SIZE,
        max_pages: int = 20,
    ) -> list[dict[str, Any]]:
        """Ambil seluruh halaman endpoint berpagination (size/index 1-based)."""
        records: list[dict[str, Any]] = []
        base_params = dict(params or {})
        total: Optional[int] = None

        for page_idx in range(1, max_pages + 1):
            req_params = {**base_params, "size": page_size, "index": page_idx}
            payload = self.get_json(path, params=req_params)
            batch = extract_list_payload(payload)
            if total is None:
                total = extract_total_count(payload)
            if not batch:
                break
            records.extend(batch)
            if total is not None and len(records) >= total:
                break
            if total is None and len(batch) < page_size:
                break
        return records


# ---------------------------------------------------------------------------
# STRUKTUR DATA BERSIH (SETELAH NORMALISASI)
# ---------------------------------------------------------------------------

@dataclass
class SyncPayload:
    patch: dict[str, Any]
    heroes: list[dict[str, Any]]
    hero_stats: list[dict[str, Any]]
    hero_matchups: list[dict[str, Any]]
    items: list[dict[str, Any]]
    warnings: list[str] = field(default_factory=list)


# ---------------------------------------------------------------------------
# ADAPTER & NORMALISASI DATA (LIVE API vs MOCK)
# ---------------------------------------------------------------------------

def normalize_patch(raw: Any, fallback_id: str = DEFAULT_PATCH_FALLBACK) -> dict[str, Any]:
    """
    Normalisasi info patch dari Rone Arena API (/api/patches):
      {"data": {"total": 12, "records": [{"version": "2.2.38", "title": "...", "date": 1797408000000}]}}
    Juga tetap kompatibel dengan format flat untuk mode --source mock.
    """
    records = extract_list_payload(raw)
    if records:
        obj = records[0]
    else:
        obj = raw.get("data", raw) if isinstance(raw, dict) else {}
        if not isinstance(obj, dict):
            obj = {}
    patch_id = str(
        obj.get("version") or obj.get("id") or obj.get("patch") or fallback_id
    ).strip()
    release_date = parse_iso_date(obj.get("date") or obj.get("release_date") or obj.get("released_at"))
    active_window, data_status = compute_adaptive_window(release_date)
    notes = obj.get("title") or obj.get("notes") or obj.get("summary")
    return {
        "id": patch_id,
        "release_date": release_date.isoformat() if release_date else None,
        "active_window": active_window,
        "is_active": True,
        "data_status": data_status,
        "notes": str(notes) if notes else None,
    }


CANONICAL_LANES = {
    "exp lane": "EXP Lane",
    "gold lane": "Gold Lane",
    "mid lane": "Mid Lane",
    "jungle": "Jungle",
    "roam": "Roam",
}


def normalize_lane_name(raw_lane: str) -> str:
    cleaned = str(raw_lane or "").strip()
    return CANONICAL_LANES.get(cleaned.lower(), cleaned)


def _extract_rone_titles(entries: Any, title_key: str, title_case: bool = False) -> list[str]:
    """Ambil daftar nama role/lane dari struktur nested sortid/roadsort (abaikan string kosong '')."""
    if not isinstance(entries, list):
        return []
    result: list[str] = []
    seen: set[str] = set()
    for entry in entries:
        if not isinstance(entry, dict):
            continue
        inner = entry.get("data")
        if not isinstance(inner, dict):
            continue
        val = str(inner.get(title_key) or "").strip()
        if not val:
            continue
        if title_case:
            val = val.title()
        elif title_key == "road_sort_title":
            val = normalize_lane_name(val)
        norm = val.lower()
        if norm not in seen:
            seen.add(norm)
            result.append(val)
    return result


def normalize_heroes(raw: Any) -> list[dict[str, Any]]:
    """
    Normalisasi daftar hero dari Rone Arena API (/api/heroes/positions):
      record.data = {"hero_id": 134, "hero": {"data": {"name": "Dori", "sortid": [...], "roadsort": [...], "smallmap": "..."}}}
    Juga tetap kompatibel dengan format flat untuk mode --source mock.
    """
    rows: list[dict[str, Any]] = []
    seen_slugs: set[str] = set()
    seen_external_ids: set[int] = set()

    for record in extract_list_payload(raw):
        rec_data = record.get("data") if isinstance(record.get("data"), dict) else record
        hero_nested = rec_data.get("hero") if isinstance(rec_data.get("hero"), dict) else None
        hero_info = hero_nested.get("data") if (hero_nested and isinstance(hero_nested.get("data"), dict)) else rec_data

        name = str(hero_info.get("name") or rec_data.get("hero_name") or "").strip()
        if not name:
            continue
        slug = str(hero_info.get("slug") or rec_data.get("slug") or slugify(name)).strip().lower()
        if not slug or slug in seen_slugs:
            continue
        seen_slugs.add(slug)

        ext_id = to_int(rec_data.get("hero_id") or rec_data.get("id") or rec_data.get("external_id"))
        if ext_id is not None:
            if ext_id in seen_external_ids:
                logger.warning("Duplikat external_id=%s pada hero '%s' — dikosongkan agar aman.", ext_id, name)
                ext_id = None
            else:
                seen_external_ids.add(ext_id)

        if "sortid" in hero_info:
            roles = _extract_rone_titles(hero_info.get("sortid"), "sort_title", title_case=True)
        else:
            roles = to_str_list(hero_info.get("roles") or hero_info.get("role"))

        if "roadsort" in hero_info:
            lanes = _extract_rone_titles(hero_info.get("roadsort"), "road_sort_title", title_case=False)
        else:
            lanes = [normalize_lane_name(l) for l in to_str_list(hero_info.get("lanes") or hero_info.get("lane"))]

        damage_type = str(hero_info.get("damage_type") or "").strip().lower() or None
        if damage_type not in VALID_DAMAGE_TYPES:
            damage_type = None

        power_spike = str(hero_info.get("power_spike") or "").strip().lower() or None
        if power_spike not in VALID_POWER_SPIKES:
            power_spike = None

        icon_raw = hero_info.get("head") or hero_info.get("smallmap") or hero_info.get("icon_url")
        icon_url = str(icon_raw).strip() if icon_raw else None

        rows.append({
            "external_id": ext_id,
            "slug": slug,
            "name": name,
            "roles": roles,
            "lanes": lanes,
            "damage_type": damage_type,
            "power_spike": power_spike,
            "aliases": [a.lower() for a in to_str_list(hero_info.get("aliases"))],
            "icon_url": icon_url,
            "is_active": True,
        })
    return rows


def normalize_hero_stats(
    raw: Any,
    patch_id: str,
    rank_tier: str,
    time_window: str,
    now_iso: str,
) -> list[dict[str, Any]]:
    """
    Normalisasi statistik rank dari Rone Arena API (/api/heroes/rank):
      record.data = {
        "main_heroid": 132,
        "main_hero": {"data": {"name": "Marcel"}},
        "main_hero_win_rate": 0.581238,         # rasio 0..1 -> kali 100
        "main_hero_appearance_rate": 0.002771,  # rasio 0..1 -> kali 100
        "main_hero_ban_rate": 0.397012,         # rasio 0..1 -> kali 100
      }
    Juga tetap kompatibel dengan format flat (skala 0..100) untuk mode --source mock.
    """
    if rank_tier not in VALID_RANK_TIERS:
        raise ValueError(f"rank_tier tidak valid: {rank_tier}")
    if time_window not in VALID_WINDOWS:
        raise ValueError(f"time_window tidak valid: {time_window}")

    rows_by_key: dict[str, dict[str, Any]] = {}
    for record in extract_list_payload(raw):
        item = record.get("data") if isinstance(record.get("data"), dict) else record
        is_rone_ratio = (
            "main_hero_win_rate" in item
            or "main_hero_appearance_rate" in item
            or "main_hero_ban_rate" in item
        )

        main_hero = item.get("main_hero") if isinstance(item.get("main_hero"), dict) else None
        main_hero_data = main_hero.get("data") if (main_hero and isinstance(main_hero.get("data"), dict)) else {}
        hero_name = str(main_hero_data.get("name") or item.get("hero_name") or item.get("name") or "").strip()
        hero_slug = str(
            item.get("hero_slug") or item.get("slug") or (slugify(hero_name) if hero_name else "")
        ).strip().lower()
        hero_ext_id = to_int(item.get("main_heroid") or item.get("hero_external_id"))

        if not hero_slug and hero_ext_id is None:
            continue

        if is_rone_ratio:
            win_rate = normalize_rate(item.get("main_hero_win_rate"), is_ratio=True)
            pick_rate = normalize_rate(item.get("main_hero_appearance_rate"), is_ratio=True)
            ban_rate = normalize_rate(item.get("main_hero_ban_rate"), is_ratio=True)
        else:
            win_rate = normalize_rate(item.get("win_rate"), is_ratio=False)
            pick_rate = normalize_rate(item.get("pick_rate"), is_ratio=False)
            ban_rate = normalize_rate(item.get("ban_rate"), is_ratio=False)

        sample_count = to_float(item.get("match_count") or item.get("sample_count") or item.get("games"))
        dedup_key = f"ext:{hero_ext_id}" if hero_ext_id is not None else f"slug:{hero_slug}"

        rows_by_key[dedup_key] = {
            "patch_id": patch_id,
            "hero_external_id": hero_ext_id,
            "hero_slug": hero_slug,
            "rank_tier": rank_tier,
            "time_window": time_window,
            "win_rate": win_rate,
            "pick_rate": pick_rate,
            "ban_rate": ban_rate,
            "sample_confidence": compute_sample_confidence(sample_count, pick_rate),
            "data_source": DATA_SOURCE_NAME,
            "synced_at": now_iso,
        }
    return list(rows_by_key.values())


def _compute_patch_age_days(release_date_str: Optional[str], now_utc: dt.datetime) -> Optional[int]:
    if not release_date_str:
        return None
    try:
        rel_date = dt.date.fromisoformat(str(release_date_str)[:10])
    except ValueError:
        return None
    return max(0, (now_utc.date() - rel_date).days)


def _should_fetch_15d_stats(patch: dict[str, Any], now_utc: dt.datetime) -> bool:
    if SYNC_15D_STATS_MODE in ("0", "false", "no"):
        return False
    if SYNC_15D_STATS_MODE in ("1", "true", "yes"):
        return True
    age_days = _compute_patch_age_days(patch.get("release_date"), now_utc)
    if age_days is None:
        return False
    return age_days >= SYNC_15D_MIN_PATCH_AGE_DAYS


def normalize_matchups(
    raw: Any,
    patch_id: str,
    default_relation_type: str = "counter",
    rank_tier: str = "all",
) -> list[dict[str, Any]]:
    """
    Normalisasi relasi counter/synergy.
    Mendukung dua format:
    1. Rone Arena API (/api/heroes/rank, /counters, /compatibility):
       record.data = {"main_heroid": 78, "camp_type": "0"|"1", "sub_hero": [{"heroid": 110, "increase_win_rate": 0.028297}]}
       - camp_type "0" (atau default_relation_type='counter') -> 'counter' (main_hero kuat melawan sub_hero)
       - camp_type "1" (atau default_relation_type='synergy') -> 'synergy' (main_hero cocok setim dengan sub_hero)
       - increase_win_rate berupa rasio 0..1 -> dikali 100 menjadi delta_score persentase.
    2. Format flat untuk mode --source mock.
    """
    dedup: dict[tuple[str, str, str], dict[str, Any]] = {}
    for record in extract_list_payload(raw):
        item = record.get("data") if isinstance(record.get("data"), dict) else record

        if isinstance(item.get("sub_hero"), list) and item.get("main_heroid") is not None:
            main_ext_id = to_int(item.get("main_heroid"))
            camp_type = str(item.get("camp_type") or "").strip()
            if camp_type == "1":
                rel_type = "synergy"
            elif camp_type == "0":
                rel_type = "counter"
            else:
                rel_type = default_relation_type

            if main_ext_id is None or rel_type not in VALID_RELATION_TYPES:
                continue

            main_hero = item.get("main_hero") if isinstance(item.get("main_hero"), dict) else {}
            main_hero_data = main_hero.get("data") if isinstance(main_hero.get("data"), dict) else {}
            main_slug = slugify(str(main_hero_data.get("name") or ""))

            for sub in item["sub_hero"]:
                if not isinstance(sub, dict):
                    continue
                target_ext_id = to_int(sub.get("heroid"))
                inc_wr = to_float(sub.get("increase_win_rate"))
                if target_ext_id is None or target_ext_id == main_ext_id or inc_wr is None:
                    continue
                delta_pct = round(inc_wr * 100.0, 2)
                reason = (
                    f"Kelebihan WR {delta_pct:+.2f}% dari statistik rank (Rone Arena API)"
                    if rel_type == "counter"
                    else f"Sinergi WR {delta_pct:+.2f}% dari statistik rank (Rone Arena API)"
                )
                key = (f"ext:{main_ext_id}", f"ext:{target_ext_id}", rel_type)
                dedup[key] = {
                    "patch_id": patch_id,
                    "hero_external_id": main_ext_id,
                    "target_external_id": target_ext_id,
                    "hero_slug": main_slug,
                    "target_slug": "",
                    "relation_type": rel_type,
                    "delta_score": delta_pct,
                    "source": "stats",  # JANGAN pernah menulis source='manual' dari skrip sync!
                    "rank_tier": rank_tier,
                    "reason": reason,
                }
            continue

        # Format flat (mock)
        hero_slug = str(item.get("hero_slug") or slugify(str(item.get("hero_name") or ""))).strip().lower()
        target_slug = str(item.get("target_slug") or slugify(str(item.get("target_name") or ""))).strip().lower()
        rel_type = str(item.get("relation_type") or item.get("type") or "").strip().lower()
        delta_score = to_float(item.get("delta_score") or item.get("delta"))
        reason = item.get("reason")

        if not hero_slug or not target_slug or hero_slug == target_slug:
            continue
        if rel_type not in VALID_RELATION_TYPES or delta_score is None:
            continue

        dedup[(hero_slug, target_slug, rel_type)] = {
            "patch_id": patch_id,
            "hero_external_id": None,
            "target_external_id": None,
            "hero_slug": hero_slug,
            "target_slug": target_slug,
            "relation_type": rel_type,
            "delta_score": round(delta_score, 2),
            "source": "stats",  # JANGAN pernah menulis source='manual' dari skrip sync!
            "rank_tier": rank_tier,
            "reason": str(reason).strip() if reason else None,
        }
    return list(dedup.values())


def normalize_items(
    raw: Any,
    default_category: str = "defense",
    has_explicit_category: bool = False,
) -> list[dict[str, Any]]:
    """
    Normalisasi daftar item/spell/emblem dari Rone Arena API:
    - /api/academy/equipment : record.data = {"equipid": 10002, "equipname": "Bud of Hope", "equipicon": "..."}
    - /api/academy/spells    : record.data = {"battleskillid": 20160, "__data": {"skillname": "Arrival", "skillicon": "..."}}
    - /api/academy/emblems   : record.data = {"emblemskill": {"skillid": 61010, "skillname": "Weapons Master", "skillicon": "..."}}
    Juga tetap kompatibel dengan format flat untuk mode --source mock.
    """
    rows: list[dict[str, Any]] = []
    seen_slugs: set[str] = set()
    seen_external_ids: set[int] = set()

    for record in extract_list_payload(raw):
        item = record.get("data") if isinstance(record.get("data"), dict) else record
        explicit_cat = False
        icon_raw = None

        if "equipname" in item or "equipid" in item:
            name = str(item.get("equipname") or "").strip()
            ext_id = to_int(item.get("equipid"))
            icon_raw = item.get("equipicon")
            category = default_category
        elif isinstance(item.get("__data"), dict) and "battleskillid" in item:
            inner = item["__data"]
            name = str(inner.get("skillname") or "").strip()
            ext_id = to_int(item.get("battleskillid") or inner.get("skillid"))
            icon_raw = inner.get("skillicon")
            category = "battle_spell"
            explicit_cat = True
        elif isinstance(item.get("emblemskill"), dict):
            inner = item["emblemskill"]
            name = str(inner.get("skillname") or "").strip()
            ext_id = to_int(inner.get("skillid") or item.get("giftid"))
            icon_raw = inner.get("skillicon")
            category = "emblem"
            explicit_cat = True
        else:
            name = str(item.get("name") or "").strip()
            ext_id = to_int(item.get("id") or item.get("item_id") or item.get("external_id"))
            icon_raw = item.get("icon_url")
            raw_cat = str(item.get("category") or "").strip().lower()
            if raw_cat in VALID_ITEM_CATEGORIES:
                category = raw_cat
                explicit_cat = True
            else:
                category = default_category
                explicit_cat = has_explicit_category

        if not name:
            continue
        slug = str(item.get("slug") or slugify(name)).strip().lower()
        if not slug or slug in seen_slugs:
            continue
        seen_slugs.add(slug)

        if ext_id is not None:
            if ext_id in seen_external_ids:
                logger.warning("Duplikat external_id=%s pada item '%s' — dikosongkan agar aman.", ext_id, name)
                ext_id = None
            else:
                seen_external_ids.add(ext_id)

        if category not in VALID_ITEM_CATEGORIES:
            category = "defense"

        cost = to_int(item.get("cost"))
        if cost is not None and cost < 0:
            cost = None

        icon_url = str(icon_raw).strip() if icon_raw and str(icon_raw).strip().startswith("http") else None

        rows.append({
            "external_id": ext_id,
            "slug": slug,
            "name": name,
            "category": category,
            "has_explicit_category": explicit_cat,
            "cost": cost,
            "icon_url": icon_url,
            "is_active": True,
        })
    return rows


def resolve_timeline_lane(lanes: list[str]) -> Optional[str]:
    """Petakan lane utama hero ke enum query API win-rate/timeline."""
    if not lanes:
        return None
    for lane in lanes:
        mapped = LANE_TO_TIMELINE_PARAM.get(str(lane or "").strip().lower())
        if mapped:
            return mapped
    return None


def normalize_timeline_response(raw: Any, api_lane: str) -> Optional[dict[str, Any]]:
    """
    Normalisasi respons /academy/heroes/{id}/win-rate/timeline.
    Konversi rasio 0..1 -> 0..100 dan validasi 0 <= wr <= 100.
    """
    records = extract_list_payload(raw)
    if not records:
        return None
    rec = records[0]
    data = rec.get("data") if isinstance(rec.get("data"), dict) else rec
    raw_points = data.get("time_win_rate")
    if not isinstance(raw_points, list) or not raw_points:
        return None

    points: list[dict[str, Any]] = []
    for pt in raw_points:
        if not isinstance(pt, dict):
            continue
        t_min = to_int(pt.get("time_min"))
        t_max = to_int(pt.get("time_max")) if pt.get("time_max") is not None else None
        raw_wr = to_float(pt.get("win_rate"))
        if t_min is None or raw_wr is None:
            continue
        wr_pct = raw_wr * 100.0 if 0.0 <= raw_wr <= 1.0 else raw_wr
        if wr_pct < 0.0 or wr_pct > 100.0:
            continue
        points.append({
            "min": t_min,
            "max": t_max,
            "wr": round(wr_pct, 2),
        })

    if not points:
        return None
    points.sort(key=lambda p: p["min"])

    total_wr_raw = to_float(data.get("total_win_rate"))
    total_wr: Optional[float] = None
    if total_wr_raw is not None:
        conv = total_wr_raw * 100.0 if 0.0 <= total_wr_raw <= 1.0 else total_wr_raw
        if 0.0 <= conv <= 100.0:
            total_wr = round(conv, 2)

    return {
        "timeline_wr": points,
        "timeline_lane": api_lane,
        "timeline_total_wr": total_wr,
    }


def fetch_live_payload(
    client: UpstreamAPIClient,
    now_utc: dt.datetime,
    skip_timeline_keys: Optional[set[tuple[str, str, str]]] = None,
    timeline_cooldown_active: bool = False,
) -> SyncPayload:
    """Ambil data live dari Rone Arena API v1.16.1 sesuai mapping API_ENDPOINTS."""
    warnings: list[str] = []
    now_iso = now_utc.isoformat()
    skip_tl = skip_timeline_keys or set()

    try:
        patch_raw = client.get_json(API_ENDPOINTS["patch"])
        patch = normalize_patch(patch_raw)
    except Exception as exc:
        warnings.append(f"Gagal ambil info patch, pakai fallback '{DEFAULT_PATCH_FALLBACK}': {exc}")
        patch = normalize_patch({}, fallback_id=DEFAULT_PATCH_FALLBACK)

    heroes_raw = client.get_paginated_records(API_ENDPOINTS["heroes"], page_size=API_PAGE_SIZE)
    heroes = normalize_heroes(heroes_raw)

    active_window = patch["active_window"]
    days_param = active_window.rstrip("d")
    hero_stats: list[dict[str, Any]] = []
    hero_matchups: list[dict[str, Any]] = []
    all_rank_raw: list[dict[str, Any]] = []
    mythic_rank_raw: list[dict[str, Any]] = []

    for tier in DEFAULT_RANK_TIERS:
        if tier not in VALID_RANK_TIERS:
            warnings.append(f"Lewati rank_tier tidak dikenal: {tier}")
            continue
        if tier not in RONE_API_RANK_TIERS:
            warnings.append(f"Rone Arena API belum menyediakan rank_tier '{tier}' — dilewati.")
            continue
        try:
            stats_raw = client.get_paginated_records(
                API_ENDPOINTS["hero_stats"],
                params={"rank": tier, "days": days_param},
                page_size=API_PAGE_SIZE,
            )
            hero_stats.extend(
                normalize_hero_stats(stats_raw, patch["id"], tier, active_window, now_iso)
            )
            if tier == "all":
                all_rank_raw = stats_raw
            elif tier == "mythic":
                mythic_rank_raw = stats_raw
        except Exception as exc:
            warnings.append(f"Gagal ambil hero_stats untuk tier '{tier}': {exc}")

    # Patch-age aware 15d stats (default all + mythic bila umur patch >= 12 hari) untuk stabilisasi low-pick
    if _should_fetch_15d_stats(patch, now_utc) and active_window != "15d":
        target_15d_ranks = [r for r in SYNC_15D_RANKS if r in RONE_API_RANK_TIERS]
        for tier in target_15d_ranks:
            try:
                stats_15d_raw = client.get_paginated_records(
                    API_ENDPOINTS["hero_stats"],
                    params={"rank": tier, "days": "15"},
                    page_size=API_PAGE_SIZE,
                )
                hero_stats.extend(
                    normalize_hero_stats(stats_15d_raw, patch["id"], tier, "15d", now_iso)
                )
            except Exception as exc:
                warnings.append(f"Gagal ambil hero_stats 15d untuk tier '{tier}': {exc}")
        logger.info("Statistik stabilisasi 15d selesai untuk ranks=%s.", target_15d_ranks)

    # Ekstrak counter matchup (source='stats') dari /heroes/rank untuk 'all' & 'mythic' (+0 request ekstra!)
    if all_rank_raw:
        hero_matchups.extend(
            normalize_matchups(all_rank_raw, patch["id"], default_relation_type="counter", rank_tier="all")
        )
    else:
        warnings.append("Counter matchups rank 'all' dilewati karena data tidak tersedia.")
    if mythic_rank_raw:
        hero_matchups.extend(
            normalize_matchups(mythic_rank_raw, patch["id"], default_relation_type="counter", rank_tier="mythic")
        )

    # Synergy (/compatibility) bersifat per-hero (~134 request ekstra/rank), default dilewati agar sopan
    if SYNC_COMPATIBILITY and heroes:
        compat_ranks = [r for r in SYNC_COMPATIBILITY_RANKS if r in RONE_API_RANK_TIERS]
        for c_rank in compat_ranks:
            synergy_ok = 0
            for h in heroes:
                ident = h["external_id"] if h["external_id"] is not None else h["slug"]
                try:
                    compat_raw = client.get_json(
                        API_ENDPOINTS["hero_compatibility"].format(hero_identifier=ident),
                        params={"rank": c_rank, "days": days_param, "size": 5, "index": 1},
                    )
                    hero_matchups.extend(
                        normalize_matchups(
                            compat_raw,
                            patch["id"],
                            default_relation_type="synergy",
                            rank_tier=c_rank,
                        )
                    )
                    synergy_ok += 1
                except Exception as exc:
                    warnings.append(f"Compatibility ({c_rank}) dilewati untuk '{h['name']}': {exc}")
            logger.info("Compatibility (synergy/%s) selesai untuk %d/%d hero.", c_rank, synergy_ok, len(heroes))
    else:
        warnings.append(
            "Synergy matchups (/compatibility) dilewati default untuk menghemat request API "
            "(aktifkan via SYNC_COMPATIBILITY=true)."
        )

    # Win-rate timeline per durasi pertandingan (default hanya all & mythic di active_window, hormati cooldown 24 jam)
    if SYNC_TIMELINE and heroes and hero_stats:
        target_ranks = [r for r in SYNC_TIMELINE_RANKS if r in RONE_API_RANK_TIERS]
        stats_lookup: dict[tuple[str, str], dict[str, Any]] = {}
        for row in hero_stats:
            if row.get("hero_slug") and row.get("time_window") == active_window:
                stats_lookup[(row["hero_slug"], row["rank_tier"])] = row
        tl_ok = 0
        tl_skipped = 0
        tl_failed = 0
        for rank_tier in target_ranks:
            for h in heroes:
                stat_row = stats_lookup.get((h["slug"], rank_tier))
                if not stat_row:
                    continue
                if timeline_cooldown_active and (h["slug"], rank_tier, active_window) in skip_tl:
                    tl_skipped += 1
                    continue
                api_lane = resolve_timeline_lane(h.get("lanes") or [])
                if not api_lane:
                    tl_skipped += 1
                    continue
                ident = h["external_id"] if h["external_id"] is not None else h["slug"]
                try:
                    tl_raw = client.get_json(
                        API_ENDPOINTS["hero_timeline"].format(hero_identifier=ident),
                        params={"lane": api_lane, "rank": rank_tier},
                    )
                    normalized_tl = normalize_timeline_response(tl_raw, api_lane)
                    if normalized_tl:
                        stat_row["timeline_wr"] = normalized_tl["timeline_wr"]
                        stat_row["timeline_lane"] = normalized_tl["timeline_lane"]
                        stat_row["timeline_total_wr"] = normalized_tl["timeline_total_wr"]
                        by_lane = dict(stat_row.get("timeline_wr_by_lane") or {})
                        by_lane[api_lane] = {
                            "total_wr": normalized_tl["timeline_total_wr"],
                            "buckets": normalized_tl["timeline_wr"],
                        }
                        stat_row["timeline_wr_by_lane"] = by_lane
                        tl_ok += 1
                    else:
                        tl_failed += 1
                except Exception as exc:
                    tl_failed += 1
                    logger.debug("Timeline gagal untuk %s (%s/%s): %s", h["name"], rank_tier, api_lane, exc)

                # Multi-lane timeline (v1.8a): tarik lane ke-2 untuk 30 hero flex di refresh pagi
                extra_lanes: list[str] = []
                for raw_l in (h.get("lanes") or [])[1:]:
                    mapped = LANE_TO_TIMELINE_PARAM.get(str(raw_l or "").strip().lower())
                    if mapped and mapped != api_lane and mapped not in extra_lanes:
                        extra_lanes.append(mapped)
                for sec_lane in extra_lanes[:1]:
                    try:
                        sec_raw = client.get_json(
                            API_ENDPOINTS["hero_timeline"].format(hero_identifier=ident),
                            params={"lane": sec_lane, "rank": rank_tier},
                        )
                        sec_tl = normalize_timeline_response(sec_raw, sec_lane)
                        if sec_tl:
                            by_lane = dict(stat_row.get("timeline_wr_by_lane") or {})
                            by_lane[sec_lane] = {
                                "total_wr": sec_tl["timeline_total_wr"],
                                "buckets": sec_tl["timeline_wr"],
                            }
                            stat_row["timeline_wr_by_lane"] = by_lane
                            tl_ok += 1
                    except Exception as exc:
                        logger.debug("Timeline lane-2 gagal untuk %s (%s/%s): %s", h["name"], rank_tier, sec_lane, exc)
        logger.info(
            "Timeline win-rate selesai untuk ranks=%s (ok=%d, skip/cooldown=%d, gagal=%d).",
            target_ranks, tl_ok, tl_skipped, tl_failed,
        )
        if tl_failed > 0:
            warnings.append(f"Timeline gagal untuk {tl_failed} pasangan hero/rank (data lama dipertahankan).")
    elif not SYNC_TIMELINE:
        warnings.append("Timeline win-rate dilewati (SYNC_TIMELINE=false).")

    # Gabungkan equipment, battle spells, dan emblems dengan deduplikasi slug & external_id
    items: list[dict[str, Any]] = []
    seen_item_slugs: set[str] = set()
    seen_item_ext_ids: set[int] = set()
    item_sources = [
        ("items", "defense", False),
        ("spells", "battle_spell", True),
        ("emblems", "emblem", True),
    ]
    for ep_key, default_cat, explicit_cat in item_sources:
        try:
            raw_records = client.get_paginated_records(API_ENDPOINTS[ep_key], page_size=API_PAGE_SIZE)
            normalized = normalize_items(
                raw_records,
                default_category=default_cat,
                has_explicit_category=explicit_cat,
            )
            for it in normalized:
                if it["slug"] in seen_item_slugs:
                    # Cegah hilangnya item valid lintas kategori (mis. emblem talent 'Inspire' vs battle spell 'Inspire')
                    if default_cat in ("emblem", "battle_spell"):
                        prefixed = f"{default_cat.replace('_', '-')}-{it['slug']}"
                        if prefixed not in seen_item_slugs:
                            logger.info(
                                "Resolusi bentrok slug '%s' (%s) -> '%s' agar tidak ada data valid yang hilang.",
                                it["slug"], it["name"], prefixed,
                            )
                            it["slug"] = prefixed
                        else:
                            continue
                    else:
                        continue
                seen_item_slugs.add(it["slug"])
                ext_id = it["external_id"]
                if ext_id is not None:
                    if ext_id in seen_item_ext_ids:
                        logger.warning(
                            "Duplikat external_id=%s antar sumber item pada '%s' — dikosongkan agar aman.",
                            ext_id, it["name"],
                        )
                        it["external_id"] = None
                    else:
                        seen_item_ext_ids.add(ext_id)
                items.append(it)
        except Exception as exc:
            warnings.append(f"Sumber '{ep_key}' dilewati: {exc}")

    return SyncPayload(
        patch=patch,
        heroes=heroes,
        hero_stats=hero_stats,
        hero_matchups=hero_matchups,
        items=items,
        warnings=warnings,
    )


def build_mock_payload(now_utc: dt.datetime) -> SyncPayload:
    """Data simulasi kecil (cocok dengan 12 hero seed di schema.sql) untuk uji lokal."""
    now_iso = now_utc.isoformat()
    patch = normalize_patch(
        {
            "id": "2.2.38",
            "release_date": (now_utc.date() - dt.timedelta(days=7)).isoformat(),
            "notes": "Mock payload untuk pengujian lokal Fase 2",
        }
    )
    heroes = normalize_heroes([
        {"slug": "khufra", "name": "Khufra", "roles": ["Tank"], "lanes": ["Roam"], "damage_type": "physical", "power_spike": "mid"},
        {"slug": "tigreal", "name": "Tigreal", "roles": ["Tank"], "lanes": ["Roam"], "damage_type": "physical", "power_spike": "mid"},
        {"slug": "estes", "name": "Estes", "roles": ["Support"], "lanes": ["Roam"], "damage_type": "magic", "power_spike": "mid"},
        {"slug": "angela", "name": "Angela", "roles": ["Support"], "lanes": ["Roam", "Mid Lane"], "damage_type": "magic", "power_spike": "mid"},
        {"slug": "ling", "name": "Ling", "roles": ["Assassin"], "lanes": ["Jungle"], "damage_type": "physical", "power_spike": "late"},
        {"slug": "fanny", "name": "Fanny", "roles": ["Assassin"], "lanes": ["Jungle"], "damage_type": "physical", "power_spike": "early"},
        {"slug": "yu-zhong", "name": "Yu Zhong", "roles": ["Fighter"], "lanes": ["EXP Lane"], "damage_type": "physical", "power_spike": "mid"},
        {"slug": "minsitthar", "name": "Minsitthar", "roles": ["Fighter"], "lanes": ["EXP Lane", "Roam"], "damage_type": "physical", "power_spike": "mid"},
        {"slug": "lunox", "name": "Lunox", "roles": ["Mage"], "lanes": ["Mid Lane"], "damage_type": "magic", "power_spike": "mid"},
        {"slug": "xavier", "name": "Xavier", "roles": ["Mage"], "lanes": ["Mid Lane"], "damage_type": "magic", "power_spike": "late"},
        {"slug": "karrie", "name": "Karrie", "roles": ["Marksman"], "lanes": ["Gold Lane"], "damage_type": "mixed", "power_spike": "late"},
        {"slug": "brody", "name": "Brody", "roles": ["Marksman"], "lanes": ["Gold Lane"], "damage_type": "physical", "power_spike": "early"},
    ])
    hero_stats = normalize_hero_stats(
        [
            {"slug": "khufra", "win_rate": 51.2, "pick_rate": 1.85, "ban_rate": 12.4},
            {"slug": "tigreal", "win_rate": 50.6, "pick_rate": 2.35, "ban_rate": 8.1},
            {"slug": "estes", "win_rate": 50.9, "pick_rate": 1.92, "ban_rate": 26.5},
            {"slug": "angela", "win_rate": 51.3, "pick_rate": 2.18, "ban_rate": 18.2},
            {"slug": "ling", "win_rate": 49.9, "pick_rate": 1.54, "ban_rate": 31.0},
            {"slug": "fanny", "win_rate": 48.7, "pick_rate": 1.25, "ban_rate": 46.2},
            {"slug": "yu-zhong", "win_rate": 51.5, "pick_rate": 2.02, "ban_rate": 10.3},
            {"slug": "minsitthar", "win_rate": 52.1, "pick_rate": 1.32, "ban_rate": 9.4},
            {"slug": "lunox", "win_rate": 51.0, "pick_rate": 1.72, "ban_rate": 14.1},
            {"slug": "xavier", "win_rate": 51.2, "pick_rate": 2.08, "ban_rate": 7.2},
            {"slug": "karrie", "win_rate": 50.3, "pick_rate": 1.61, "ban_rate": 5.3},
            {"slug": "brody", "win_rate": 50.7, "pick_rate": 1.82, "ban_rate": 4.2},
        ],
        patch_id=patch["id"],
        rank_tier="all",
        time_window=patch["active_window"],
        now_iso=now_iso,
    )
    sample_tl = normalize_timeline_response(
        {
            "data": {
                "records": [
                    {
                        "data": {
                            "total_win_rate": 0.512,
                            "time_win_rate": [
                                {"time_min": 10, "time_max": 12, "win_rate": 0.531},
                                {"time_min": 12, "time_max": 14, "win_rate": 0.524},
                                {"time_min": 14, "time_max": 16, "win_rate": 0.515},
                                {"time_min": 16, "time_max": 18, "win_rate": 0.509},
                                {"time_min": 18, "time_max": 20, "win_rate": 0.501},
                                {"time_min": 20, "win_rate": 0.494},
                            ],
                        }
                    }
                ]
            }
        },
        api_lane="roam",
    )
    if sample_tl and hero_stats:
        hero_stats[0].update(sample_tl)
    hero_matchups = normalize_matchups(
        [
            {"hero_slug": "khufra", "target_slug": "fanny", "relation_type": "counter", "delta_score": 4.2, "reason": "Delta WR relatif menekan mobilitas Fanny"},
            {"hero_slug": "angela", "target_slug": "ling", "relation_type": "synergy", "delta_score": 3.5, "reason": "Kombo global shield & dive"},
        ],
        patch_id=patch["id"],
    )
    items = normalize_items([
        {"slug": "dominance-ice", "name": "Dominance Ice", "category": "defense", "cost": 2010},
        {"slug": "glowing-wand", "name": "Glowing Wand", "category": "magic", "cost": 2150},
    ])
    return SyncPayload(
        patch=patch,
        heroes=heroes,
        hero_stats=hero_stats,
        hero_matchups=hero_matchups,
        items=items,
        warnings=["Berjalan dalam mode MOCK (data uji coba, bukan data API live)."],
    )


# ---------------------------------------------------------------------------
# VALIDASI DATA (PENJAGA last_known_good)
# ---------------------------------------------------------------------------

def validate_payload(
    payload: SyncPayload,
    source_mode: str,
    existing_hero_count: int = 0,
) -> list[str]:
    errors: list[str] = []

    if not payload.patch.get("id"):
        errors.append("patch.id kosong.")

    hero_count = len(payload.heroes)
    if source_mode == "live":
        if hero_count < MIN_HERO_COUNT:
            errors.append(f"Jumlah hero terlalu sedikit ({hero_count} < MIN_HERO_COUNT={MIN_HERO_COUNT}).")
        if existing_hero_count >= MIN_HERO_COUNT:
            drop_ratio = (existing_hero_count - hero_count) / existing_hero_count
            if drop_ratio > MAX_HERO_DROP_RATIO:
                errors.append(
                    f"Jumlah hero anjlok {drop_ratio:.1%} ({existing_hero_count} -> {hero_count}), "
                    f"melebihi batas {MAX_HERO_DROP_RATIO:.0%}."
                )
    elif hero_count == 0:
        errors.append("Daftar hero mock kosong.")

    if not payload.hero_stats:
        errors.append("hero_stats kosong — proses dibatalkan untuk melindungi data lama.")

    for row in payload.hero_stats:
        for field_name in ("win_rate", "pick_rate", "ban_rate"):
            val = row.get(field_name)
            if val is not None and not (0.0 <= val <= 100.0):
                errors.append(f"{row['hero_slug']}.{field_name} di luar rentang 0..100: {val}")
        conf = row.get("sample_confidence")
        if conf is not None and not (0.0 <= conf <= 1.0):
            errors.append(f"{row['hero_slug']}.sample_confidence di luar rentang 0..1: {conf}")

    if source_mode == "live" and payload.items and len(payload.items) < MIN_ITEM_COUNT:
        errors.append(f"Jumlah item terlalu sedikit ({len(payload.items)} < MIN_ITEM_COUNT={MIN_ITEM_COUNT}).")

    return errors


# ---------------------------------------------------------------------------
# SUPABASE WRITER (PAKAI SECRET KEY DI SERVER / GITHUB ACTIONS)
# ---------------------------------------------------------------------------

def fetch_all_rows(query_factory, page_size: int = 1000) -> list[dict[str, Any]]:
    """Ambil seluruh baris dengan pagination .range() agar tidak terpotong batas default 1000 baris."""
    all_rows: list[dict[str, Any]] = []
    offset = 0
    while True:
        resp = query_factory().range(offset, offset + page_size - 1).execute()
        batch = resp.data or []
        all_rows.extend(batch)
        if len(batch) < page_size:
            break
        offset += page_size
    return all_rows


def create_supabase_client():
    from supabase import create_client

    url = os.getenv("SUPABASE_URL", "").strip()
    secret_key = os.getenv("SUPABASE_SECRET_KEY", "").strip()
    if not url or not secret_key:
        raise RuntimeError(
            "SUPABASE_URL dan SUPABASE_SECRET_KEY wajib diisi (cek GitHub Secrets / file .env)."
        )
    if secret_key.startswith("sb_publishable_"):
        raise RuntimeError(
            "Jangan pakai publishable key untuk skrip sync! Gunakan SUPABASE_SECRET_KEY (sb_secret_...)."
        )
    if not secret_key.startswith("sb_secret_"):
        raise RuntimeError(
            "Format SUPABASE_SECRET_KEY tidak valid. Gunakan Secret Key baru berawalan 'sb_secret_...' "
            "(jangan pakai kunci Supabase lama anon/service_role)."
        )
    return create_client(url, secret_key)


DRIFT_WR_THRESHOLD = _env_float("DRIFT_WR_THRESHOLD", 3.0)
DRIFT_BR_THRESHOLD = _env_float("DRIFT_BR_THRESHOLD", 8.0)
DRIFT_PR_THRESHOLD = _env_float("DRIFT_PR_THRESHOLD", 3.0)
DRIFT_TRACKED_RANKS = ("mythic", "all")


def _norm_seq(values: Any) -> list[str]:
    if not isinstance(values, list):
        return []
    return [str(v).strip() for v in values if str(v).strip()]


def build_patch_drift_report(
    prev_patch: Any = None,
    new_patch: Optional[dict[str, Any]] = None,
    prev_heroes_rows: Optional[list[dict[str, Any]]] = None,
    new_heroes: Optional[list[dict[str, Any]]] = None,
    prev_stats_rows: Optional[list[dict[str, Any]]] = None,
    new_stats: Optional[list[dict[str, Any]]] = None,
    hero_tags: Optional[list[dict[str, Any]]] = None,
) -> dict[str, Any]:
    """
    Pure helper pembanding snapshot DB sebelumnya vs payload sync baru.
    Tahan terhadap data None/kosong agar tidak pernah menggagalkan sync utama.
    """
    prev_patch_id = (
        prev_patch.get("id")
        if isinstance(prev_patch, dict)
        else (str(prev_patch).strip() if isinstance(prev_patch, str) and prev_patch.strip() else None)
    )
    new_patch_obj = new_patch if isinstance(new_patch, dict) else {}
    new_patch_id = new_patch_obj.get("id")
    data_status = new_patch_obj.get("data_status") or "live"
    patch_changed = bool(prev_patch_id is not None and new_patch_id and new_patch_id != prev_patch_id)

    prev_heroes = [r for r in (prev_heroes_rows or []) if isinstance(r, dict)]
    curr_heroes = [r for r in (new_heroes or []) if isinstance(r, dict)]
    prev_by_slug = {r["slug"]: r for r in prev_heroes if r.get("slug")}

    new_heroes_added: list[str] = []
    hero_metadata_changes: list[dict[str, Any]] = []
    for h in curr_heroes:
        slug = h.get("slug")
        if not slug:
            continue
        prev = prev_by_slug.get(slug)
        if prev is None:
            if prev_heroes:
                new_heroes_added.append(h.get("name") or slug)
            continue
        old_roles = _norm_seq(prev.get("roles"))
        new_roles = _norm_seq(h.get("roles"))
        old_lanes = _norm_seq(prev.get("lanes"))
        new_lanes = _norm_seq(h.get("lanes"))
        changed_fields: list[str] = []
        if old_roles and new_roles and {r.lower() for r in old_roles} != {r.lower() for r in new_roles}:
            changed_fields.append(f"roles: {old_roles} -> {new_roles}")
        old_primary_lane = old_lanes[0].lower() if old_lanes else ""
        new_primary_lane = new_lanes[0].lower() if new_lanes else ""
        if old_lanes and new_lanes and (
            old_primary_lane != new_primary_lane
            or {l.lower() for l in old_lanes} != {l.lower() for l in new_lanes}
        ):
            changed_fields.append(f"lanes: {old_lanes} -> {new_lanes}")
        if changed_fields:
            hero_metadata_changes.append({
                "slug": slug,
                "name": h.get("name") or prev.get("name") or slug,
                "changes": changed_fields,
            })

    # Peta id <-> slug/name dari gabungan snapshot
    id_to_slug: dict[Any, str] = {}
    slug_to_name: dict[str, str] = {}
    for r in prev_heroes:
        slug = r.get("slug")
        if r.get("id") is not None and slug:
            id_to_slug[r["id"]] = slug
        if slug:
            slug_to_name[slug] = r.get("name") or slug
    for h in curr_heroes:
        slug = h.get("slug")
        if h.get("id") is not None and slug:
            id_to_slug[h["id"]] = slug
        if slug:
            slug_to_name[slug] = h.get("name") or slug_to_name.get(slug) or slug

    # Pergeseran meta ekstrem (hanya 'mythic' & 'all', WAJIB time_window identik!)
    prev_stats_map: dict[tuple[str, str, str], dict[str, Any]] = {}
    for s in (prev_stats_rows or []):
        if not isinstance(s, dict):
            continue
        tier = str(s.get("rank_tier") or "").lower()
        window = str(s.get("time_window") or "")
        slug = s.get("hero_slug") or id_to_slug.get(s.get("hero_id"))
        if slug and tier and window:
            prev_stats_map[(slug, tier, window)] = s

    active_win_filter = str((new_patch or {}).get("active_window") or "").strip()
    shifts_by_slug: dict[str, dict[str, Any]] = {}
    for s in (new_stats or []):
        if not isinstance(s, dict):
            continue
        tier = str(s.get("rank_tier") or "").lower()
        if tier not in DRIFT_TRACKED_RANKS:
            continue
        window = str(s.get("time_window") or "")
        if active_win_filter and window != active_win_filter:
            # Jangan memicu false alarm drift dari window stabilisasi 15d
            continue
        slug = s.get("hero_slug") or id_to_slug.get(s.get("hero_id"))
        if not slug or not window:
            continue
        prev = prev_stats_map.get((slug, tier, window))
        if not prev:
            # Berbeda time_window (mis. 3d -> 7d) atau data baru -> jangan hitung delta palsu
            continue

        # Guard sampel sangat kecil agar noise tidak memicu false alarm
        curr_pr = to_float(s.get("pick_rate"))
        curr_conf = to_float(s.get("sample_confidence"))
        if (curr_pr is not None and curr_pr < 0.2) or (curr_conf is not None and curr_conf < 0.25):
            continue

        d_wr = round(to_float(s.get("win_rate")) - to_float(prev.get("win_rate")), 2) if (
            to_float(s.get("win_rate")) is not None and to_float(prev.get("win_rate")) is not None
        ) else 0.0
        d_br = round(to_float(s.get("ban_rate")) - to_float(prev.get("ban_rate")), 2) if (
            to_float(s.get("ban_rate")) is not None and to_float(prev.get("ban_rate")) is not None
        ) else 0.0
        d_pr = round(to_float(s.get("pick_rate")) - to_float(prev.get("pick_rate")), 2) if (
            to_float(s.get("pick_rate")) is not None and to_float(prev.get("pick_rate")) is not None
        ) else 0.0

        if abs(d_wr) >= DRIFT_WR_THRESHOLD or abs(d_br) >= DRIFT_BR_THRESHOLD or abs(d_pr) >= DRIFT_PR_THRESHOLD:
            mag = round(abs(d_wr) * 2.0 + abs(d_br) * 0.8 + abs(d_pr) * 2.0, 2)
            existing = shifts_by_slug.get(slug)
            if not existing or mag > existing["magnitude"]:
                shifts_by_slug[slug] = {
                    "slug": slug,
                    "name": slug_to_name.get(slug, slug),
                    "rank_tier": tier,
                    "time_window": window,
                    "delta_wr": d_wr,
                    "delta_br": d_br,
                    "delta_pr": d_pr,
                    "magnitude": mag,
                }

    meta_shifts = sorted(shifts_by_slug.values(), key=lambda x: x["magnitude"], reverse=True)[:10]

    # Health audit
    effective_heroes = curr_heroes if curr_heroes else prev_heroes
    tagged_hero_ids = {
        t.get("hero_id") for t in (hero_tags or []) if isinstance(t, dict) and t.get("hero_id") is not None
    }
    tagged_slugs = {
        id_to_slug[hid] for hid in tagged_hero_ids if hid in id_to_slug
    }
    for t in (hero_tags or []):
        if isinstance(t, dict) and t.get("hero_slug"):
            tagged_slugs.add(t["hero_slug"])

    heroes_without_tags: list[str] = []
    non_canonical_exp_lane = 0
    for h in effective_heroes:
        slug = h.get("slug")
        hid = h.get("id")
        if (hid is None or hid not in tagged_hero_ids) and (not slug or slug not in tagged_slugs):
            heroes_without_tags.append(h.get("name") or slug or "unknown")
        for lane in _norm_seq(h.get("lanes")):
            if "exp" in lane.lower() and lane != "EXP Lane":
                non_canonical_exp_lane += 1

    timeline_coverage: dict[str, dict[str, int]] = {}
    for tier in ("all", "mythic"):
        # Hitung dari baris final pasca-merge last_known_good (prev_stats_rows + new_stats)
        merged_tl: dict[str, bool] = {}
        for src in ((prev_stats_rows or []), (new_stats or [])):
            for s in src:
                if not isinstance(s, dict) or str(s.get("rank_tier") or "").lower() != tier:
                    continue
                slug = s.get("hero_slug") or id_to_slug.get(s.get("hero_id"))
                if not slug:
                    continue
                has_tl = s.get("timeline_wr") is not None
                merged_tl[slug] = bool(merged_tl.get(slug, False) or has_tl)
        timeline_coverage[tier] = {
            "covered": sum(1 for v in merged_tl.values() if v),
            "total": len(merged_tl),
        }

    return {
        "patch_changed": patch_changed,
        "prev_patch_id": prev_patch_id,
        "new_patch_id": new_patch_id,
        "data_status": data_status,
        "new_heroes_added": sorted(set(new_heroes_added)),
        "hero_metadata_changes": hero_metadata_changes,
        "meta_shifts": meta_shifts,
        "health": {
            "heroes_total": len(effective_heroes),
            "heroes_without_tags": sorted(set(heroes_without_tags)),
            "heroes_without_tags_count": len(set(heroes_without_tags)),
            "non_canonical_exp_lane": non_canonical_exp_lane,
            "timeline_coverage": timeline_coverage,
        },
    }


def format_drift_summary_md(report: Optional[dict[str, Any]]) -> str:
    """Format laporan drift & health audit menjadi Markdown ringkas untuk GitHub Summary."""
    r = report if isinstance(report, dict) else {}
    health = r.get("health") if isinstance(r.get("health"), dict) else {}
    lines: list[str] = []

    if r.get("patch_changed"):
        lines.append(
            f"> **PATCH BARU TERDETEKSI:** `{r.get('prev_patch_id')}` -> `{r.get('new_patch_id')}`"
        )
        lines.append("")

    added = r.get("new_heroes_added") or []
    if added:
        lines.append(f"- **Hero baru terdeteksi ({len(added)}):** {', '.join(added[:15])}")

    meta_changes = r.get("hero_metadata_changes") or []
    if meta_changes:
        preview = "; ".join(f"{c['name']} ({', '.join(c['changes'])})" for c in meta_changes[:10])
        lines.append(f"- **Perubahan roles/lanes ({len(meta_changes)}):** {preview}")

    shifts = r.get("meta_shifts") or []
    if shifts:
        lines.append("")
        lines.append("#### Hero Perlu Review Tag (Top Meta Shift)")
        lines.append("| Hero | Rank | ΔWR | ΔBR | ΔPR |")
        lines.append("|---|---|---:|---:|---:|")
        for s in shifts[:10]:
            lines.append(
                f"| {s.get('name', '-')} | `{s.get('rank_tier', '-')}` | "
                f"{s.get('delta_wr', 0):+.2f}% | {s.get('delta_br', 0):+.2f}% | {s.get('delta_pr', 0):+.2f}% |"
            )

    tl_cov = health.get("timeline_coverage") if isinstance(health.get("timeline_coverage"), dict) else {}
    tl_all = tl_cov.get("all") or {"covered": 0, "total": 0}
    tl_mythic = tl_cov.get("mythic") or {"covered": 0, "total": 0}
    untagged_cnt = health.get("heroes_without_tags_count", 0)
    non_canon_exp = health.get("non_canonical_exp_lane", 0)
    lines.append("")
    lines.append(
        f"**Health Audit:** Heroes `{health.get('heroes_total', 0)}` · "
        f"Tanpa tag `{untagged_cnt}` · "
        f"Exp Lane non-kanonik `{non_canon_exp}` · "
        f"Timeline `all {tl_all.get('covered', 0)}/{tl_all.get('total', 0)}` | "
        f"`mythic {tl_mythic.get('covered', 0)}/{tl_mythic.get('total', 0)}`"
    )
    return "\n".join(lines)


def should_send_drift_discord_alert(report: Optional[dict[str, Any]]) -> bool:
    """Kirim alert Discord hanya saat ada kejadian bermakna agar tidak spam harian."""
    r = report if isinstance(report, dict) else {}
    health = r.get("health") if isinstance(r.get("health"), dict) else {}
    return bool(
        r.get("patch_changed")
        or r.get("data_status") == "fallback"
        or health.get("heroes_without_tags_count", 0) > 0
        or health.get("non_canonical_exp_lane", 0) > 0
        or len(r.get("new_heroes_added") or []) >= 1
        or len(r.get("hero_metadata_changes") or []) >= 1
        or len(r.get("meta_shifts") or []) >= 1
    )


def sync_to_supabase(
    client: Any,
    payload: SyncPayload,
    now_utc: dt.datetime,
) -> dict[str, Any]:
    report: dict[str, Any] = {
        "patch_id": payload.patch["id"],
        "patch_changed": False,
        "heroes_upserted": 0,
        "stats_upserted": 0,
        "matchups_upserted": 0,
        "items_upserted": 0,
        "new_heroes_without_tags": [],
        "skipped_matchups": 0,
        "skipped_stats": 0,
    }
    now_iso = now_utc.isoformat()

    # 1. Cek patch aktif sebelumnya & aktifkan patch saat ini (patuh pada uq_patches_single_active)
    prev_patches_resp = client.table("patches").select("id, is_active").eq("is_active", True).execute()
    prev_active_ids = [r["id"] for r in (prev_patches_resp.data or [])]
    patch_id = payload.patch["id"]

    if prev_active_ids and patch_id not in prev_active_ids:
        report["patch_changed"] = True
        for old_id in prev_active_ids:
            client.table("patches").update({"is_active": False}).eq("id", old_id).execute()
        logger.info("Patch aktif berganti: %s -> %s", prev_active_ids, patch_id)

    existing_target_resp = (
        client.table("patches")
        .select("release_date, notes")
        .eq("id", patch_id)
        .execute()
    )
    existing_target = (existing_target_resp.data or [{}])[0]
    resolved_release_date = parse_iso_date(payload.patch["release_date"] or existing_target.get("release_date"))
    active_window, data_status = compute_adaptive_window(resolved_release_date, now_utc.date())
    payload.patch["active_window"] = active_window
    payload.patch["data_status"] = data_status
    patch_row = {
        "id": patch_id,
        "release_date": resolved_release_date.isoformat() if resolved_release_date else None,
        "active_window": active_window,
        "is_active": True,
        "data_status": data_status,
        "notes": payload.patch["notes"] or existing_target.get("notes"),
        "last_synced_at": now_iso,
    }
    client.table("patches").upsert(patch_row, on_conflict="id").execute()

    # 2. Upsert heroes (jaga damage_type, power_spike, aliases & icon_url kurasi manual)
    existing_heroes_rows = fetch_all_rows(
        lambda: client.table("heroes")
        .select("id, slug, name, roles, lanes, damage_type, power_spike, aliases, icon_url, external_id")
    )
    existing_heroes = {r["slug"]: r for r in existing_heroes_rows}
    ext_owner_hero = {
        r["external_id"]: r["slug"]
        for r in existing_heroes_rows
        if r.get("external_id") is not None
    }
    claimed_hero_ext_ids: set[int] = set()

    hero_rows_to_upsert: list[dict[str, Any]] = []
    for h in payload.heroes:
        prev = existing_heroes.get(h["slug"])
        ext_id = h["external_id"] if h["external_id"] is not None else (prev or {}).get("external_id")
        if ext_id is not None:
            owner_slug = ext_owner_hero.get(ext_id)
            if (owner_slug is not None and owner_slug != h["slug"]) or ext_id in claimed_hero_ext_ids:
                logger.warning(
                    "external_id=%s pada hero '%s' bentrok dengan '%s' — dikosongkan agar aman.",
                    ext_id, h["slug"], owner_slug,
                )
                ext_id = None
            else:
                claimed_hero_ext_ids.add(ext_id)
        hero_rows_to_upsert.append({
            "external_id": ext_id,
            "slug": h["slug"],
            "name": h["name"],
            "roles": h["roles"],
            "lanes": h["lanes"],
            "damage_type": h["damage_type"] or (prev or {}).get("damage_type") or "physical",
            "power_spike": h["power_spike"] or (prev or {}).get("power_spike") or "balanced",
            "aliases": (prev or {}).get("aliases") or h["aliases"] or [],
            "icon_url": h["icon_url"] or (prev or {}).get("icon_url"),
            "is_active": h["is_active"],
        })

    for batch in chunked(hero_rows_to_upsert, size=100):
        client.table("heroes").upsert(batch, on_conflict="slug").execute()
    report["heroes_upserted"] = len(hero_rows_to_upsert)

    # Refresh peta slug/external_id -> id setelah upsert
    hero_map_rows = fetch_all_rows(lambda: client.table("heroes").select("id, slug, name, external_id"))
    slug_to_id = {r["slug"]: r["id"] for r in hero_map_rows}
    ext_to_id = {r["external_id"]: r["id"] for r in hero_map_rows if r.get("external_id") is not None}
    id_to_name = {r["id"]: r["name"] for r in hero_map_rows}

    # Deteksi hero yang belum memiliki tag mekanik manual (hero_tags hanya dibaca, TIDAK ditimpa)
    tagged_rows = fetch_all_rows(lambda: client.table("hero_tags").select("hero_id"))
    tagged_ids = {r["hero_id"] for r in tagged_rows}
    report["new_heroes_without_tags"] = sorted(
        id_to_name[hid] for hid in slug_to_id.values() if hid not in tagged_ids
    )

    # 3. Ambil snapshot hero_stats sebelumnya untuk menghitung trend_delta_ban & trend_delta_pick
    #    (ambil semua window pada patch_id agar tetap cocok jika active_window berubah dari release_date DB)
    prev_stats_rows = fetch_all_rows(
        lambda: client.table("hero_stats")
        .select("hero_id, rank_tier, time_window, win_rate, pick_rate, ban_rate, trend_delta_ban, trend_delta_pick, timeline_wr, timeline_lane, timeline_total_wr, timeline_wr_by_lane, synced_at")
        .eq("patch_id", patch_id)
    )
    prev_stats_map = {
        (r["hero_id"], r["rank_tier"], r["time_window"]): r
        for r in prev_stats_rows
    }

    stats_rows_to_upsert: list[dict[str, Any]] = []
    for s in payload.hero_stats:
        hid = ext_to_id.get(s.get("hero_external_id")) or slug_to_id.get(s.get("hero_slug"))
        if hid is None:
            report["skipped_stats"] += 1
            continue
        prev = prev_stats_map.get((hid, s["rank_tier"], s["time_window"]))
        # Pertahankan timeline_wr & timeline_wr_by_lane lama (last_known_good) bila skip/gagal/kosong
        tl_wr = s.get("timeline_wr") if s.get("timeline_wr") is not None else (prev or {}).get("timeline_wr")
        tl_lane = s.get("timeline_lane") if s.get("timeline_lane") is not None else (prev or {}).get("timeline_lane")
        tl_total = s.get("timeline_total_wr") if s.get("timeline_total_wr") is not None else (prev or {}).get("timeline_total_wr")
        prev_by_lane = (prev or {}).get("timeline_wr_by_lane")
        new_by_lane = s.get("timeline_wr_by_lane")
        if isinstance(prev_by_lane, dict) and isinstance(new_by_lane, dict):
            tl_by_lane = {**prev_by_lane, **new_by_lane}
        else:
            tl_by_lane = new_by_lane if new_by_lane is not None else prev_by_lane
        # Pertahankan trend_delta lama bila jeda sync < 12 jam (compute_trend_delta mengembalikan None)
        computed_delta_ban = compute_trend_delta(
            s["ban_rate"],
            to_float(prev.get("ban_rate")) if prev else None,
            prev.get("synced_at") if prev else None,
            now_utc,
        )
        computed_delta_pick = compute_trend_delta(
            s["pick_rate"],
            to_float(prev.get("pick_rate")) if prev else None,
            prev.get("synced_at") if prev else None,
            now_utc,
        )
        stats_rows_to_upsert.append({
            "patch_id": s["patch_id"],
            "hero_id": hid,
            "rank_tier": s["rank_tier"],
            "time_window": s["time_window"],
            "win_rate": s["win_rate"],
            "pick_rate": s["pick_rate"],
            "ban_rate": s["ban_rate"],
            "trend_delta_ban": computed_delta_ban if computed_delta_ban is not None else (prev or {}).get("trend_delta_ban"),
            "trend_delta_pick": computed_delta_pick if computed_delta_pick is not None else (prev or {}).get("trend_delta_pick"),
            "sample_confidence": s["sample_confidence"],
            "timeline_wr": tl_wr,
            "timeline_lane": tl_lane,
            "timeline_total_wr": tl_total,
            "timeline_wr_by_lane": tl_by_lane,
            "data_source": s["data_source"],
            "synced_at": s["synced_at"],
        })

    for batch in chunked(stats_rows_to_upsert, size=200):
        client.table("hero_stats").upsert(
            batch,
            on_conflict="patch_id,hero_id,rank_tier,time_window",
        ).execute()
    report["stats_upserted"] = len(stats_rows_to_upsert)

    # 4. Upsert hero_matchups (HANYA source='stats', kurasi 'manual' tetap utuh)
    if payload.hero_matchups:
        dedup_matchups: dict[tuple[str, int, int, str, str, str], dict[str, Any]] = {}
        for m in payload.hero_matchups:
            hid = ext_to_id.get(m.get("hero_external_id")) or slug_to_id.get(m.get("hero_slug"))
            tid = ext_to_id.get(m.get("target_external_id")) or slug_to_id.get(m.get("target_slug"))
            if hid is None or tid is None or hid == tid:
                report["skipped_matchups"] += 1
                continue
            rank_tier = str(m.get("rank_tier") or "all").strip().lower()
            if rank_tier not in VALID_RANK_TIERS or rank_tier == "immortal":
                rank_tier = "all"
            key = (m["patch_id"], hid, tid, m["relation_type"], "stats", rank_tier)
            dedup_matchups[key] = {
                "patch_id": m["patch_id"],
                "hero_id": hid,
                "target_hero_id": tid,
                "relation_type": m["relation_type"],
                "delta_score": m["delta_score"],
                "source": "stats",
                "rank_tier": rank_tier,
                "reason": m["reason"],
            }

        matchup_rows = list(dedup_matchups.values())
        for batch in chunked(matchup_rows, size=200):
            client.table("hero_matchups").upsert(
                batch,
                on_conflict="patch_id,hero_id,target_hero_id,relation_type,source,rank_tier",
            ).execute()
        report["matchups_upserted"] = len(matchup_rows)

    # 5. Upsert items (jaga category/cost/tags/triggers/reason_template kurasi manual)
    if payload.items:
        existing_items_rows = fetch_all_rows(
            lambda: client.table("items")
            .select("slug, category, cost, tags, triggers, reason_template, external_id, icon_url")
        )
        existing_items = {r["slug"]: r for r in existing_items_rows}
        ext_owner_item = {
            r["external_id"]: r["slug"]
            for r in existing_items_rows
            if r.get("external_id") is not None
        }
        claimed_item_ext_ids: set[int] = set()

        item_rows: list[dict[str, Any]] = []
        for it in payload.items:
            prev = existing_items.get(it["slug"])
            ext_id = it["external_id"] if it["external_id"] is not None else (prev or {}).get("external_id")
            if ext_id is not None:
                owner_slug = ext_owner_item.get(ext_id)
                if (owner_slug is not None and owner_slug != it["slug"]) or ext_id in claimed_item_ext_ids:
                    logger.warning(
                        "external_id=%s pada item '%s' bentrok dengan '%s' — dikosongkan agar aman.",
                        ext_id, it["slug"], owner_slug,
                    )
                    ext_id = None
                else:
                    claimed_item_ext_ids.add(ext_id)

            resolved_category = (
                it["category"]
                if it.get("has_explicit_category")
                else ((prev or {}).get("category") or it["category"])
            )
            item_rows.append({
                "external_id": ext_id,
                "slug": it["slug"],
                "name": it["name"],
                "category": resolved_category,
                "cost": it["cost"] if it["cost"] is not None else (prev or {}).get("cost"),
                "tags": (prev or {}).get("tags") or [],
                "triggers": (prev or {}).get("triggers") or [],
                "reason_template": (prev or {}).get("reason_template"),
                "icon_url": it.get("icon_url") or (prev or {}).get("icon_url"),
                "is_active": False if it["slug"] in LEGACY_ITEM_SLUGS else it["is_active"],
            })

        for batch in chunked(item_rows, size=100):
            client.table("items").upsert(batch, on_conflict="slug").execute()
        report["items_upserted"] = len(item_rows)

    # 6. Hitung drift & health audit secara defensif (tidak pernah menggagalkan sync utama)
    try:
        drift_heroes = []
        for h in hero_rows_to_upsert:
            hid = ext_to_id.get(h.get("external_id")) or slug_to_id.get(h["slug"])
            drift_heroes.append({**h, "id": hid})
        report["drift"] = build_patch_drift_report(
            prev_patch={"id": prev_active_ids[0]} if prev_active_ids else None,
            new_patch=patch_row,
            prev_heroes_rows=existing_heroes_rows,
            new_heroes=drift_heroes,
            prev_stats_rows=prev_stats_rows,
            new_stats=stats_rows_to_upsert,
            hero_tags=tagged_rows,
        )
    except Exception as exc:
        logger.warning("Gagal menyusun laporan drift (sync tetap sukses): %s", exc)
        report["drift"] = None

    return report


def mark_patch_fallback(client: Any) -> None:
    """Tandai patch aktif sebagai 'fallback' tanpa menyentuh last_synced_at maupun tabel lain."""
    try:
        client.table("patches").update({"data_status": "fallback"}).eq("is_active", True).execute()
        logger.warning("Status patch aktif ditandai 'fallback' (data lama last_known_good dipertahankan).")
    except Exception as exc:
        logger.warning("Tidak dapat menandai status fallback: %s", exc)


# ---------------------------------------------------------------------------
# NOTIFIKASI & RINGKASAN GITHUB ACTIONS (OPSIONAL)
# ---------------------------------------------------------------------------

def send_discord_alert(message: str) -> None:
    webhook_url = os.getenv("DISCORD_WEBHOOK_URL", "").strip()
    if not webhook_url:
        return
    try:
        requests.post(webhook_url, json={"content": message[:1900]}, timeout=10)
    except requests.RequestException as exc:
        logger.warning("Gagal mengirim notifikasi Discord: %s", exc)


def write_github_summary(markdown_lines: list[str]) -> None:
    summary_path = os.getenv("GITHUB_STEP_SUMMARY", "").strip()
    if not summary_path:
        return
    try:
        with open(summary_path, "a", encoding="utf-8") as f:
            f.write("\n".join(markdown_lines) + "\n")
    except OSError as exc:
        logger.warning("Gagal menulis GITHUB_STEP_SUMMARY: %s", exc)


# ---------------------------------------------------------------------------
# MAIN ENTRYPOINT
# ---------------------------------------------------------------------------

def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Aplikasi ML Plus — Daily Supabase Sync Worker")
    parser.add_argument(
        "--source",
        choices=("live", "mock"),
        default=_env_str("SYNC_SOURCE", "live"),
        help="Pilih 'live' untuk API eksternal atau 'mock' untuk uji coba lokal.",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Jalankan fetch & validasi tanpa menulis perubahan ke Supabase.",
    )
    parser.add_argument(
        "--force-timeline",
        action="store_true",
        help="Abaikan cooldown 24 jam dan tarik ulang data win-rate/timeline.",
    )
    return parser.parse_args()


def _should_skip_timeline_by_schedule(now_utc: dt.datetime, force_timeline: bool = False) -> bool:
    """
    Hindari cooldown deadlock akibat jadwal daily-sync 2x/hari (02:00 & 14:00 UTC):
    - TIDAK bergantung pada `patches.last_synced_at` yang selalu ter-update tiap 12 jam.
    - Run pagi UTC (< TIMELINE_REFRESH_UTC_CUTOFF_HOUR, default 12) selalu refresh penuh.
    - Run sore UTC (>= 12) melewati pasangan (hero, rank, window) yang sudah punya timeline_wr,
      namun tetap menarik hero baru atau window baru yang timeline_wr-nya masih NULL.
    - Flag --force-timeline atau TIMELINE_COOLDOWN_HOURS <= 0 selalu refresh penuh.
    """
    if force_timeline or TIMELINE_COOLDOWN_HOURS <= 0:
        return False
    return now_utc.hour >= TIMELINE_REFRESH_UTC_CUTOFF_HOUR


def _load_timeline_skip_keys(client: Any, now_utc: dt.datetime) -> tuple[bool, set[tuple[str, str, str]]]:
    """Muat daftar (slug, rank_tier, time_window) yang sudah memiliki timeline_wr."""
    if not _should_skip_timeline_by_schedule(now_utc, force_timeline=False):
        return False, set()
    try:
        patch_resp = (
            client.table("patches")
            .select("id")
            .eq("is_active", True)
            .limit(1)
            .execute()
        )
        active = (patch_resp.data or [None])[0]
        if not active:
            return False, set()

        hero_rows = fetch_all_rows(lambda: client.table("heroes").select("id, slug"))
        id_to_slug = {r["id"]: r["slug"] for r in hero_rows}
        stat_rows = fetch_all_rows(
            lambda: client.table("hero_stats")
            .select("hero_id, rank_tier, time_window, timeline_wr")
            .eq("patch_id", active["id"])
        )
        existing_keys = {
            (id_to_slug[r["hero_id"]], r["rank_tier"], r["time_window"])
            for r in stat_rows
            if r.get("timeline_wr") is not None and r.get("hero_id") in id_to_slug
        }
        return bool(existing_keys), existing_keys
    except Exception as exc:
        logger.warning("Gagal memuat daftar skip timeline (lanjut fetch normal): %s", exc)
        return False, set()


def main() -> int:
    args = parse_args()
    now_utc = dt.datetime.now(dt.timezone.utc)
    logger.info("Memulai sync (source=%s, dry_run=%s)...", args.source, args.dry_run)

    supabase_client = None
    existing_hero_count = 0
    cooldown_active = False
    skip_timeline_keys: set[tuple[str, str]] = set()

    if not args.dry_run:
        supabase_client = create_supabase_client()
        try:
            cnt_resp = supabase_client.table("heroes").select("id", count="exact").limit(1).execute()
            existing_hero_count = cnt_resp.count or len(cnt_resp.data or [])
        except Exception as exc:
            logger.warning("Gagal membaca jumlah hero saat ini: %s", exc)
        if args.source == "live" and SYNC_TIMELINE and not args.force_timeline:
            cooldown_active, skip_timeline_keys = _load_timeline_skip_keys(supabase_client, now_utc)
            if cooldown_active:
                logger.info(
                    "Jadwal sore UTC (>=%02d:00) — melewati %d baris timeline_wr yang sudah terisi (hero/window baru tetap ditarik).",
                    TIMELINE_REFRESH_UTC_CUTOFF_HOUR, len(skip_timeline_keys),
                )

    try:
        if args.source == "mock":
            payload = build_mock_payload(now_utc)
        else:
            api_client = UpstreamAPIClient()
            payload = fetch_live_payload(
                api_client,
                now_utc,
                skip_timeline_keys=skip_timeline_keys,
                timeline_cooldown_active=cooldown_active,
            )
    except Exception as exc:
        msg = f"[MLBB Sync GAGAL] Error mengambil data upstream ({args.source}): {exc}"
        logger.error(msg)
        if supabase_client is not None:
            mark_patch_fallback(supabase_client)
        send_discord_alert(msg)
        write_github_summary(["### Sync Gagal (Fetch Error)", f"- {exc}", "- Data `last_known_good` dipertahankan."])
        return 1

    for warn in payload.warnings:
        logger.warning(warn)

    validation_errors = validate_payload(payload, args.source, existing_hero_count)
    if validation_errors:
        logger.error("Validasi GAGAL — data lama di Supabase TIDAK ditimpa:")
        for err in validation_errors:
            logger.error("  - %s", err)
        if supabase_client is not None:
            mark_patch_fallback(supabase_client)
        err_text = "\n".join(f"- {e}" for e in validation_errors)
        send_discord_alert(f"[MLBB Sync DITOLAK] Validasi gagal, last_known_good dipertahankan:\n{err_text}")
        write_github_summary(["### Sync Ditolak (Validasi Gagal)", err_text])
        return 1

    summary_preview = {
        "patch": payload.patch,
        "heroes_count": len(payload.heroes),
        "hero_stats_count": len(payload.hero_stats),
        "hero_matchups_count": len(payload.hero_matchups),
        "items_count": len(payload.items),
        "samples": {
            "hero": payload.heroes[0] if payload.heroes else None,
            "hero_stat": payload.hero_stats[0] if payload.hero_stats else None,
            "hero_matchup": payload.hero_matchups[0] if payload.hero_matchups else None,
            "item": payload.items[0] if payload.items else None,
        },
        "warnings": payload.warnings,
    }

    if args.dry_run:
        logger.info("DRY-RUN sukses! Tidak ada data yang ditulis ke Supabase.")
        print(json.dumps(summary_preview, indent=2, ensure_ascii=False))
        return 0

    try:
        report = sync_to_supabase(supabase_client, payload, now_utc)
    except Exception as exc:
        msg = f"[MLBB Sync GAGAL] Error saat menulis ke Supabase: {exc}"
        logger.error(msg)
        send_discord_alert(msg)
        write_github_summary(["### Sync Gagal (Database Write Error)", f"- {exc}"])
        return 1

    logger.info("Sync BERHASIL: %s", json.dumps(report, ensure_ascii=False))

    md_lines = [
        "### Sync Harian Berhasil",
        f"- **Patch aktif:** `{report['patch_id']}` (berubah: `{report['patch_changed']}`)",
        f"- **Window / Status:** `{payload.patch['active_window']}` / `{payload.patch['data_status']}`",
        f"- **Heroes upserted:** {report['heroes_upserted']}",
        f"- **Hero stats upserted:** {report['stats_upserted']} (dilewati: {report['skipped_stats']})",
        f"- **Matchups upserted (`source=stats`):** {report['matchups_upserted']} (dilewati: {report['skipped_matchups']})",
        f"- **Items upserted:** {report['items_upserted']}",
    ]
    if report["new_heroes_without_tags"]:
        untagged = ", ".join(report["new_heroes_without_tags"][:20])
        md_lines.append(f"- **Perlu review `hero_tags` manual:** {untagged}")
    if payload.warnings:
        md_lines.append("- **Catatan:** " + " | ".join(payload.warnings))

    drift_report = report.get("drift")
    drift_md = format_drift_summary_md(drift_report) if drift_report else ""
    if drift_md:
        md_lines.append("")
        md_lines.append(drift_md)
        print("\n" + drift_md)

    write_github_summary(md_lines)

    if should_send_drift_discord_alert(drift_report):
        health = (drift_report or {}).get("health") or {}
        shifts = (drift_report or {}).get("meta_shifts") or []
        parts = [
            f"[MLBB Sync Alert] Patch `{report['patch_id']}` (berubah: {report['patch_changed']}, status: {payload.patch['data_status']})",
            f"Tanpa tag: {health.get('heroes_without_tags_count', 0)} | Exp Lane non-kanonik: {health.get('non_canonical_exp_lane', 0)}",
        ]
        if shifts:
            top_names = ", ".join(f"{s['name']} ({s['delta_wr']:+.1f}% WR)" for s in shifts[:5])
            parts.append(f"Meta shift ({len(shifts)}): {top_names}")
        send_discord_alert("\n".join(parts))
    return 0


if __name__ == "__main__":
    sys.exit(main())
