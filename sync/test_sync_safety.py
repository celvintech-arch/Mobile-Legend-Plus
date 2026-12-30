import datetime as dt
import pathlib
import sys

SYNC_DIR = str(pathlib.Path(__file__).resolve().parent)
if SYNC_DIR not in sys.path:
    sys.path.insert(0, SYNC_DIR)

import sync_data


class FakeResponse:
    def __init__(self, data):
        self.data = data
        self.count = len(data)


class FakeTable:
    def __init__(self, db, name):
        self.db = db
        self.name = name
        self._op = "select"
        self._filters = {}
        self._payload = None

    def select(self, *args, **kwargs):
        self._op = "select"
        return self

    def eq(self, col, val):
        self._filters[col] = val
        return self

    def limit(self, n):
        return self

    def range(self, start, end):
        self._range = (start, end)
        return self

    def update(self, payload):
        self._op = "update"
        self._payload = payload
        return self

    def insert(self, payload):
        self._op = "insert"
        self._payload = payload
        return self

    def upsert(self, payload, on_conflict=None):
        self._op = "upsert"
        self._payload = payload if isinstance(payload, list) else [payload]
        self._on_conflict = on_conflict
        return self

    def execute(self):
        rows = self.db[self.name]
        if self._op == "select":
            res = [
                r for r in rows
                if all(r.get(k) == v for k, v in self._filters.items())
            ]
            if hasattr(self, "_range"):
                s, e = self._range
                res = res[s:e + 1]
            return FakeResponse(res)
        if self._op == "upsert":
            self.db["upserts"].append((self.name, self._payload))
            if self.name == "hero_stats":
                by_key = {
                    (r["patch_id"], r["hero_id"], r["rank_tier"], r["time_window"]): r
                    for r in rows
                }
                for p in self._payload:
                    key = (p["patch_id"], p["hero_id"], p["rank_tier"], p["time_window"])
                    by_key[key] = dict(p)
                self.db["hero_stats"] = list(by_key.values())
            return FakeResponse(self._payload)
        if self._op in ("update", "insert"):
            return FakeResponse([self._payload] if self._payload else [])
        return FakeResponse([])


class FakeClient:
    def __init__(self, db):
        self.db = db

    def table(self, name):
        return FakeTable(self.db, name)


def make_db():
    old_khufra_tl = [{"min": 10, "max": 12, "wr": 57.7}, {"min": 20, "max": None, "wr": 54.3}]
    old_brody_tl = [{"min": 10, "max": 12, "wr": 59.6}, {"min": 20, "max": None, "wr": 44.6}]
    return {
        "patches": [{"id": "2.2.38", "is_active": True, "last_synced_at": "2026-12-30T13:55:00+00:00"}],
        "heroes": [
            {"id": 1, "slug": "khufra", "name": "Khufra", "external_id": 78, "lanes": ["Roam"], "roles": ["Tank"], "damage_type": "physical", "power_spike": "mid", "aliases": [], "icon_url": None, "is_active": True},
            {"id": 12, "slug": "brody", "name": "Brody", "external_id": 100, "lanes": ["Gold Lane"], "roles": ["Marksman"], "damage_type": "physical", "power_spike": "early", "aliases": [], "icon_url": None, "is_active": True},
        ],
        "hero_tags": [],
        "hero_stats": [
            {"patch_id": "2.2.38", "hero_id": 1, "rank_tier": "all", "time_window": "7d", "pick_rate": 1.5, "ban_rate": 10.0, "timeline_wr": old_khufra_tl, "timeline_lane": "roam", "timeline_total_wr": 56.51, "synced_at": "2026-12-29T02:00:00+00:00"},
            {"patch_id": "2.2.38", "hero_id": 12, "rank_tier": "all", "time_window": "7d", "pick_rate": 1.8, "ban_rate": 5.0, "timeline_wr": old_brody_tl, "timeline_lane": "gold", "timeline_total_wr": 50.34, "synced_at": "2026-12-29T02:00:00+00:00"},
        ],
        "hero_matchups": [],
        "items": [],
        "upserts": [],
    }, old_khufra_tl, old_brody_tl


def main() -> int:
    morning = dt.datetime(2026, 12, 30, 2, 0, tzinfo=dt.timezone.utc)
    evening = dt.datetime(2026, 12, 30, 14, 0, tzinfo=dt.timezone.utc)
    assert sync_data._should_skip_timeline_by_schedule(morning, force_timeline=False) is False
    assert sync_data._should_skip_timeline_by_schedule(evening, force_timeline=False) is True
    assert sync_data._should_skip_timeline_by_schedule(evening, force_timeline=True) is False
    print("PASS [A] Anti-deadlock schedule: 02:00 UTC refresh penuh, 14:00 UTC skip terisi, --force-timeline override")

    db_evening, _, _ = make_db()
    skip_active, skip_keys = sync_data._load_timeline_skip_keys(FakeClient(db_evening), evening)
    assert skip_active is True
    assert ("khufra", "all", "7d") in skip_keys
    assert ("khufra", "all", "15d") not in skip_keys
    print("PASS [B] _load_timeline_skip_keys keyed by (slug, rank_tier, time_window)")

    db1, old_khufra_tl, old_brody_tl = make_db()
    payload1 = sync_data.SyncPayload(
        patch={"id": "2.2.38", "release_date": "2026-12-16", "active_window": "7d", "is_active": True, "data_status": "live", "notes": ""},
        heroes=db1["heroes"],
        hero_stats=[
            {"patch_id": "2.2.38", "hero_external_id": 78, "hero_slug": "khufra", "rank_tier": "all", "time_window": "7d", "win_rate": 56.6, "pick_rate": 1.6, "ban_rate": 11.0, "sample_confidence": 0.7, "data_source": "rone_arena", "synced_at": evening.isoformat()},
            {"patch_id": "2.2.38", "hero_external_id": 100, "hero_slug": "brody", "rank_tier": "all", "time_window": "7d", "win_rate": 50.5, "pick_rate": 1.9, "ban_rate": 4.5, "sample_confidence": 0.7, "data_source": "rone_arena", "synced_at": evening.isoformat()},
        ],
        hero_matchups=[],
        items=[],
    )
    sync_data.sync_to_supabase(FakeClient(db1), payload1, evening)
    by_hid1 = {r["hero_id"]: r for r in db1["hero_stats"]}
    assert by_hid1[1]["timeline_wr"] == old_khufra_tl
    assert by_hid1[1]["timeline_lane"] == "roam"
    assert by_hid1[1]["timeline_total_wr"] == 56.51
    assert by_hid1[12]["timeline_wr"] == old_brody_tl
    assert by_hid1[12]["timeline_lane"] == "gold"
    assert by_hid1[12]["timeline_total_wr"] == 50.34
    print("PASS [C] Case 1 (cooldown skip / SYNC_TIMELINE=false): old timeline_wr utuh 100%")

    fresh_khufra_tl = [{"min": 10, "max": 12, "wr": 58.5}, {"min": 20, "max": None, "wr": 55.1}]
    db2, _, old_brody_tl = make_db()
    payload2 = sync_data.SyncPayload(
        patch={"id": "2.2.38", "release_date": "2026-12-16", "active_window": "7d", "is_active": True, "data_status": "live", "notes": ""},
        heroes=db2["heroes"],
        hero_stats=[
            {"patch_id": "2.2.38", "hero_external_id": 78, "hero_slug": "khufra", "rank_tier": "all", "time_window": "7d", "win_rate": 57.0, "pick_rate": 1.6, "ban_rate": 11.0, "sample_confidence": 0.7, "timeline_wr": fresh_khufra_tl, "timeline_lane": "roam", "timeline_total_wr": 57.0, "data_source": "rone_arena", "synced_at": morning.isoformat()},
            {"patch_id": "2.2.38", "hero_external_id": 100, "hero_slug": "brody", "rank_tier": "all", "time_window": "7d", "win_rate": 50.5, "pick_rate": 1.9, "ban_rate": 4.5, "sample_confidence": 0.7, "data_source": "rone_arena", "synced_at": morning.isoformat()},
        ],
        hero_matchups=[],
        items=[],
    )
    sync_data.sync_to_supabase(FakeClient(db2), payload2, morning)
    by_hid2 = {r["hero_id"]: r for r in db2["hero_stats"]}
    assert by_hid2[1]["timeline_wr"] == fresh_khufra_tl and by_hid2[1]["timeline_total_wr"] == 57.0
    assert by_hid2[12]["timeline_wr"] == old_brody_tl and by_hid2[12]["timeline_lane"] == "gold" and by_hid2[12]["timeline_total_wr"] == 50.34
    print("PASS [D] Case 2 (partial timeout 1 hero): khufra update baru, brody tetap last_known_good 100%")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
