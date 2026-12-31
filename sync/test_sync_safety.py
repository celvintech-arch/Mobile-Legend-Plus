import datetime as dt
import pathlib
import sys
import unittest

SYNC_DIR = str(pathlib.Path(__file__).resolve().parent)
if SYNC_DIR not in sys.path:
    sys.path.insert(0, SYNC_DIR)

import sync_data  # noqa: E402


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

    def order(self, col, **kwargs):
        self._order_col = col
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
            if hasattr(self, "_order_col") and self._order_col:
                col = self._order_col
                res = sorted(res, key=lambda r: (r.get(col) is None, r.get(col)))
            if hasattr(self, "_range"):
                s, e = self._range
                res = res[s:e + 1]
            return FakeResponse(res)
        if self._op == "upsert":
            self.db["upserts"].append((self.name, self._payload))
            conflict_cols = [c.strip() for c in (self._on_conflict or "").split(",") if c.strip()]
            if conflict_cols:
                by_key = {tuple(r.get(c) for c in conflict_cols): r for r in rows}
                for p in self._payload:
                    key = tuple(p.get(c) for c in conflict_cols)
                    merged = dict(by_key.get(key, {}))
                    merged.update(p)
                    by_key[key] = merged
                self.db[self.name] = list(by_key.values())
            return FakeResponse(self._payload)
        if self._op == "update":
            updated = []
            for r in rows:
                if all(r.get(k) == v for k, v in self._filters.items()):
                    r.update(self._payload or {})
                    updated.append(r)
            return FakeResponse(updated)
        if self._op == "insert":
            items = self._payload if isinstance(self._payload, list) else ([self._payload] if self._payload else [])
            rows.extend(dict(item) for item in items)
            return FakeResponse(items)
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

    # Verifikasi Health Audit timeline_wr pasca-merge pada run sore (14:00 UTC) tetap 2/2, bukan 0/2
    report1 = sync_data.sync_to_supabase(FakeClient(make_db()[0]), payload1, evening)
    tl_all_cov = report1["drift"]["health"]["timeline_coverage"]["all"]
    assert tl_all_cov == {"covered": 2, "total": 2}, f"Cakupan timeline pasca-merge salah: {tl_all_cov}"
    print("PASS [C2] Health Audit run sore (14:00 UTC) tetap melaporkan timeline all 2/2 (pasca-merge)")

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

    # --- TEST E: Deteksi patch_changed=True & perubahan lanes/roles hero ---
    drift_e = sync_data.build_patch_drift_report(
        prev_patch={"id": "2.2.38"},
        new_patch={"id": "2.2.39", "data_status": "live"},
        prev_heroes_rows=[
            {"id": 1, "slug": "khufra", "name": "Khufra", "roles": ["Tank"], "lanes": ["Roam"]},
            {"id": 12, "slug": "brody", "name": "Brody", "roles": ["Marksman"], "lanes": ["Gold Lane"]},
        ],
        new_heroes=[
            {"id": 1, "slug": "khufra", "name": "Khufra", "roles": ["Tank", "Support"], "lanes": ["Roam"]},
            {"id": 12, "slug": "brody", "name": "Brody", "roles": ["Marksman"], "lanes": ["Gold Lane", "Mid Lane"]},
            {"id": 99, "slug": "hero-baru", "name": "Hero Baru", "roles": ["Mage"], "lanes": ["Mid Lane"]},
        ],
        prev_stats_rows=[],
        new_stats=[],
        hero_tags=[{"hero_id": 1}, {"hero_id": 12}, {"hero_id": 99}],
    )
    assert drift_e["patch_changed"] is True
    assert drift_e["new_heroes_added"] == ["Hero Baru"]
    assert len(drift_e["hero_metadata_changes"]) == 2
    assert sync_data.should_send_drift_discord_alert(drift_e) is True
    print("PASS [E] Patch drift detector: patch_changed=True, hero baru & perubahan lanes/roles OK")

    # --- TEST F: Lonjakan meta ekstrem pada window sama & guard window berubah (3d -> 7d) ---
    drift_f = sync_data.build_patch_drift_report(
        prev_patch={"id": "2.2.38"},
        new_patch={"id": "2.2.38", "data_status": "live"},
        prev_heroes_rows=[
            {"id": 1, "slug": "khufra", "name": "Khufra", "roles": ["Tank"], "lanes": ["Roam"]},
            {"id": 12, "slug": "brody", "name": "Brody", "roles": ["Marksman"], "lanes": ["Gold Lane"]},
            {"id": 15, "slug": "marcel", "name": "Marcel", "roles": ["Support"], "lanes": ["Roam"]},
        ],
        new_heroes=[
            {"id": 1, "slug": "khufra", "name": "Khufra", "roles": ["Tank"], "lanes": ["Roam"]},
            {"id": 12, "slug": "brody", "name": "Brody", "roles": ["Marksman"], "lanes": ["Gold Lane"]},
            {"id": 15, "slug": "marcel", "name": "Marcel", "roles": ["Support"], "lanes": ["Roam"]},
        ],
        prev_stats_rows=[
            {"hero_id": 1, "rank_tier": "mythic", "time_window": "7d", "win_rate": 50.0, "ban_rate": 10.0, "pick_rate": 1.0, "timeline_wr": old_khufra_tl},
            {"hero_id": 12, "rank_tier": "all", "time_window": "7d", "win_rate": 49.0, "ban_rate": 5.0, "pick_rate": 1.0, "timeline_wr": old_brody_tl},
            # Marcel sebelumnya di window 3d -> TIDAK boleh memicu false positive di 7d
            {"hero_id": 15, "rank_tier": "mythic", "time_window": "3d", "win_rate": 45.0, "ban_rate": 2.0, "pick_rate": 0.5},
        ],
        new_stats=[
            {"hero_id": 1, "hero_slug": "khufra", "rank_tier": "mythic", "time_window": "7d", "win_rate": 54.0, "ban_rate": 12.0, "pick_rate": 1.2},
            {"hero_id": 12, "hero_slug": "brody", "rank_tier": "all", "time_window": "7d", "win_rate": 49.5, "ban_rate": 15.0, "pick_rate": 1.1},
            {"hero_id": 15, "hero_slug": "marcel", "rank_tier": "mythic", "time_window": "7d", "win_rate": 58.0, "ban_rate": 40.0, "pick_rate": 3.0},
        ],
        hero_tags=[{"hero_id": 1}, {"hero_id": 12}, {"hero_id": 15}],
    )
    shifted_slugs = [s["slug"] for s in drift_f["meta_shifts"]]
    assert "khufra" in shifted_slugs and "brody" in shifted_slugs
    assert "marcel" not in shifted_slugs, "Window berubah (3d -> 7d) tidak boleh memicu false positive!"
    # Pastikan sampel kecil (pick_rate < 0.2 / conf < 0.25) tidak memicu false alarm
    drift_tiny = sync_data.build_patch_drift_report(
        prev_patch={"id": "2.2.38"},
        new_patch={"id": "2.2.38", "data_status": "live"},
        prev_heroes_rows=[{"id": 1, "slug": "khufra", "name": "Khufra", "roles": ["Tank", "Support"], "lanes": ["Roam"]}],
        new_heroes=[{"id": 1, "slug": "khufra", "name": "Khufra", "roles": ["Support", "Tank"], "lanes": ["Roam"]}],
        prev_stats_rows=[{"hero_id": 1, "rank_tier": "mythic", "time_window": "7d", "win_rate": 50.0, "ban_rate": 5.0, "pick_rate": 0.1}],
        new_stats=[{"hero_id": 1, "hero_slug": "khufra", "rank_tier": "mythic", "time_window": "7d", "win_rate": 60.0, "ban_rate": 25.0, "pick_rate": 0.15, "sample_confidence": 0.15}],
        hero_tags=[{"hero_id": 1}],
    )
    assert len(drift_tiny["meta_shifts"]) == 0, "Sampel kecil tidak boleh memicu meta shift"
    assert len(drift_tiny["hero_metadata_changes"]) == 0, "Urutan roles saja tidak boleh memicu metadata change"
    print("PASS [F] Meta shift detector: |dWR|>=3 / |dBR|>=8 terdeteksi, window mismatch & sampel kecil diabaikan")

    # --- TEST G: Health audit (hero tanpa tag & Exp Lane non-kanonik) + formatter tahan data kosong ---
    drift_g = sync_data.build_patch_drift_report(
        prev_patch={"id": "2.2.38"},
        new_patch={"id": "2.2.38", "data_status": "live"},
        prev_heroes_rows=[],
        new_heroes=[
            {"id": 1, "slug": "khufra", "name": "Khufra", "roles": ["Tank"], "lanes": ["Roam"]},
            {"id": 16, "slug": "sora", "name": "Sora", "roles": ["Fighter"], "lanes": ["Exp Lane"]},
        ],
        prev_stats_rows=[],
        new_stats=[],
        hero_tags=[{"hero_id": 1}],
    )
    assert drift_g["health"]["heroes_without_tags"] == ["Sora"]
    assert drift_g["health"]["non_canonical_exp_lane"] == 1
    assert sync_data.should_send_drift_discord_alert(drift_g) is True
    md_empty = sync_data.format_drift_summary_md({})
    assert "Health Audit:" in md_empty
    md_patch = sync_data.format_drift_summary_md(drift_e)
    assert "PATCH BARU TERDETEKSI" in md_patch
    quiet = sync_data.build_patch_drift_report(
        prev_patch={"id": "2.2.38"},
        new_patch={"id": "2.2.38", "data_status": "live"},
        new_heroes=[{"id": 1, "slug": "khufra", "name": "Khufra", "roles": ["Tank"], "lanes": ["Roam"]}],
        hero_tags=[{"hero_id": 1}],
    )
    assert sync_data.should_send_drift_discord_alert(quiet) is False
    print("PASS [G] Health audit (tanpa tag & Exp Lane non-kanonik), quiet alert & empty MD OK")

    # --- TEST H: LEGACY_ITEM_SLUGS selalu dipaksa is_active=False tanpa hapus baris / ubah kurasi ---
    db_items = {
        "patches": [{"id": "2.2.38", "is_active": True, "last_synced_at": "2026-12-30T01:00:00+00:00"}],
        "heroes": [
            {"id": 1, "slug": "khufra", "name": "Khufra", "external_id": 78, "lanes": ["Roam"], "roles": ["Tank"], "damage_type": "physical", "power_spike": "mid", "aliases": [], "icon_url": None, "is_active": True},
        ],
        "hero_tags": [{"hero_id": 1}],
        "hero_stats": [],
        "hero_matchups": [],
        "items": [
            {"slug": "raptor-machete", "category": "defense", "cost": None, "tags": [], "triggers": [], "reason_template": None, "external_id": 901, "icon_url": None},
            {"slug": "dominance-ice", "category": "defense", "cost": 2010, "tags": ["anti_heal"], "triggers": ["regen"], "reason_template": "Anti-heal", "external_id": 902, "icon_url": None},
        ],
        "upserts": [],
    }
    payload_items = sync_data.SyncPayload(
        patch={"id": "2.2.38", "release_date": "2026-12-16", "active_window": "7d", "is_active": True, "data_status": "live", "notes": ""},
        heroes=db_items["heroes"],
        hero_stats=[],
        hero_matchups=[],
        items=[
            # API mengirim item legacy sebagai aktif=True -> wajib dipaksa False
            {"external_id": 901, "slug": "raptor-machete", "name": "Raptor Machete", "category": "defense", "cost": None, "has_explicit_category": False, "icon_url": None, "is_active": True},
            {"external_id": 903, "slug": "ares-crown-removed", "name": "Ares Crown (removed)", "category": "defense", "cost": None, "has_explicit_category": False, "icon_url": None, "is_active": True},
            {"external_id": 902, "slug": "dominance-ice", "name": "Dominance Ice", "category": "defense", "cost": 2010, "has_explicit_category": False, "icon_url": None, "is_active": True},
        ],
    )
    sync_data.sync_to_supabase(FakeClient(db_items), payload_items, evening)
    item_upserts = [rows for name, rows in db_items["upserts"] if name == "items"]
    assert item_upserts, "Upsert items tidak terpanggil"
    by_slug_item = {r["slug"]: r for batch in item_upserts for r in batch}
    assert len(by_slug_item) == 3, "Baris item legacy tidak boleh dihapus"
    assert by_slug_item["raptor-machete"]["is_active"] is False
    assert by_slug_item["ares-crown-removed"]["is_active"] is False
    assert by_slug_item["dominance-ice"]["is_active"] is True
    assert by_slug_item["dominance-ice"]["tags"] == ["anti_heal"]
    assert by_slug_item["dominance-ice"]["triggers"] == ["regen"]
    assert by_slug_item["dominance-ice"]["reason_template"] == "Anti-heal"
    assert len(sync_data.LEGACY_ITEM_SLUGS) == 15
    print(f"PASS [H] LEGACY_ITEM_SLUGS guard OK ({len(sync_data.LEGACY_ITEM_SLUGS)} slug dipaksa is_active=False, baris & kurasi tetap utuh)")

    # --- TEST I: hero_matchups menyimpan rank_tier='all' & 'mythic' berdampingan (on_conflict 6 kolom) ---
    db_mu = {
        "patches": [{"id": "2.2.38", "is_active": True, "last_synced_at": "2026-12-30T01:00:00+00:00"}],
        "heroes": [
            {"id": 1, "slug": "khufra", "name": "Khufra", "external_id": 78, "lanes": ["Roam"], "roles": ["Tank"], "damage_type": "physical", "power_spike": "mid", "aliases": [], "icon_url": None, "is_active": True},
            {"id": 6, "slug": "fanny", "name": "Fanny", "external_id": 17, "lanes": ["Jungle"], "roles": ["Assassin"], "damage_type": "physical", "power_spike": "early", "aliases": [], "icon_url": None, "is_active": True},
        ],
        "hero_tags": [{"hero_id": 1}, {"hero_id": 6}],
        "hero_stats": [],
        "hero_matchups": [
            {"patch_id": "2.2.38", "hero_id": 1, "target_hero_id": 6, "relation_type": "counter", "delta_score": 4.5, "source": "manual", "rank_tier": "all", "reason": "Manual universal"},
        ],
        "items": [],
        "upserts": [],
    }
    payload_mu = sync_data.SyncPayload(
        patch={"id": "2.2.38", "release_date": "2026-12-16", "active_window": "7d", "is_active": True, "data_status": "live", "notes": ""},
        heroes=db_mu["heroes"],
        hero_stats=[],
        hero_matchups=[
            {"patch_id": "2.2.38", "hero_external_id": 78, "target_external_id": 17, "hero_slug": "khufra", "target_slug": "fanny", "relation_type": "counter", "delta_score": 2.86, "source": "stats", "rank_tier": "all", "reason": "all"},
            {"patch_id": "2.2.38", "hero_external_id": 78, "target_external_id": 17, "hero_slug": "khufra", "target_slug": "fanny", "relation_type": "counter", "delta_score": 3.81, "source": "stats", "rank_tier": "mythic", "reason": "mythic"},
        ],
        items=[],
    )
    sync_data.sync_to_supabase(FakeClient(db_mu), payload_mu, evening)
    mu_batches = [rows for name, rows in db_mu["upserts"] if name == "hero_matchups"]
    mu_rows = [r for b in mu_batches for r in b]
    assert len(mu_rows) == 2, f"Harus menyimpan all & mythic berdampingan (dapat {len(mu_rows)})"
    assert {(r["rank_tier"], r["delta_score"], r["source"]) for r in mu_rows} == {
        ("all", 2.86, "stats"),
        ("mythic", 3.81, "stats"),
    }
    assert db_mu["hero_matchups"][0]["source"] == "manual" and db_mu["hero_matchups"][0]["rank_tier"] == "all"
    print("PASS [I] hero_matchups rank_tier='all' & 'mythic' berdampingan tanpa menimpa manual")

    # --- TEST J: patch-age gate untuk 15d & drift.meta_shifts mengabaikan window 15d ---
    assert sync_data._should_fetch_15d_stats({"release_date": "2026-12-25"}, evening) is False  # umur 5 hari
    assert sync_data._should_fetch_15d_stats({"release_date": "2026-12-16"}, evening) is True   # umur 14 hari
    drift_j = sync_data.build_patch_drift_report(
        prev_patch={"id": "2.2.38"},
        new_patch={"id": "2.2.38", "active_window": "7d", "data_status": "live"},
        prev_heroes_rows=[{"id": 1, "slug": "khufra", "name": "Khufra", "roles": ["Tank"], "lanes": ["Roam"]}],
        new_heroes=[{"id": 1, "slug": "khufra", "name": "Khufra", "roles": ["Tank"], "lanes": ["Roam"]}],
        prev_stats_rows=[
            {"hero_id": 1, "rank_tier": "mythic", "time_window": "7d", "win_rate": 55.0, "ban_rate": 10.0, "pick_rate": 1.0},
            {"hero_id": 1, "rank_tier": "mythic", "time_window": "15d", "win_rate": 50.0, "ban_rate": 10.0, "pick_rate": 1.0},
        ],
        new_stats=[
            {"hero_id": 1, "hero_slug": "khufra", "rank_tier": "mythic", "time_window": "7d", "win_rate": 55.2, "ban_rate": 10.1, "pick_rate": 1.0, "sample_confidence": 0.6},
            # Lonjakan ekstrem di 15d tidak boleh memicu false alarm karena active_window='7d'
            {"hero_id": 1, "hero_slug": "khufra", "rank_tier": "mythic", "time_window": "15d", "win_rate": 59.0, "ban_rate": 30.0, "pick_rate": 1.2, "sample_confidence": 0.6},
        ],
        hero_tags=[{"hero_id": 1}],
    )
    assert len(drift_j["meta_shifts"]) == 0, "Window stabilisasi 15d tidak boleh memicu meta_shifts"
    print("PASS [J] Patch-age gate (5d=skip, 14d=fetch) & drift.meta_shifts mengabaikan window 15d OK")

    # --- TEST K: Multi-lane timeline_wr_by_lane merge & last_known_good preservation ---
    old_jg = {"total_wr": 49.89, "buckets": [{"min": 10, "max": 12, "wr": 53.46}]}
    old_exp = {"total_wr": 47.01, "buckets": [{"min": 10, "max": 12, "wr": 46.90}]}
    db_tl = {
        "patches": [{"id": "2.2.38", "is_active": True, "last_synced_at": "2026-12-30T01:00:00+00:00"}],
        "heroes": [
            {"id": 30, "slug": "julian", "name": "Julian", "external_id": 116, "lanes": ["Jungle", "EXP Lane"], "roles": ["Fighter", "Mage"], "damage_type": "magic", "power_spike": "mid", "aliases": [], "icon_url": None, "is_active": True},
        ],
        "hero_tags": [{"hero_id": 30}],
        "hero_stats": [
            {
                "patch_id": "2.2.38", "hero_id": 30, "rank_tier": "mythic", "time_window": "7d",
                "win_rate": 49.89, "pick_rate": 1.2, "ban_rate": 5.0,
                "timeline_wr": old_jg["buckets"], "timeline_lane": "jungle", "timeline_total_wr": 49.89,
                "timeline_wr_by_lane": {"jungle": old_jg, "exp": old_exp},
                "synced_at": "2026-12-29T02:00:00+00:00",
            },
        ],
        "hero_matchups": [],
        "items": [],
        "upserts": [],
    }
    fresh_jg = {"total_wr": 50.5, "buckets": [{"min": 10, "max": 12, "wr": 54.0}]}
    payload_tl = sync_data.SyncPayload(
        patch={"id": "2.2.38", "release_date": "2026-12-16", "active_window": "7d", "is_active": True, "data_status": "live", "notes": ""},
        heroes=db_tl["heroes"],
        hero_stats=[
            {
                "patch_id": "2.2.38", "hero_external_id": 116, "hero_slug": "julian", "rank_tier": "mythic", "time_window": "7d",
                "win_rate": 50.5, "pick_rate": 1.2, "ban_rate": 5.0, "sample_confidence": 0.6,
                "timeline_wr": fresh_jg["buckets"], "timeline_lane": "jungle", "timeline_total_wr": 50.5,
                "timeline_wr_by_lane": {"jungle": fresh_jg},  # lane exp gagal/skip -> harus tetap last_known_good
                "data_source": "rone_arena", "synced_at": morning.isoformat(),
            },
        ],
        hero_matchups=[],
        items=[],
    )
    sync_data.sync_to_supabase(FakeClient(db_tl), payload_tl, morning)
    merged_by_lane = db_tl["hero_stats"][0]["timeline_wr_by_lane"]
    assert merged_by_lane["jungle"] == fresh_jg, "Lane jungle baru harus ter-update"
    assert merged_by_lane["exp"] == old_exp, "Lane exp lama harus tetap last_known_good"
    print("PASS [K] Multi-lane timeline_wr_by_lane merge & last_known_good preservation OK")

    # --- TEST L: preserve trend_delta_ban & trend_delta_pick when gap < 12h ---
    recent_prev_ts = (morning - dt.timedelta(hours=2)).isoformat()
    db_tr = {
        "patches": [{"id": "2.2.38", "is_active": True, "last_synced_at": recent_prev_ts}],
        "heroes": [
            {"id": 40, "slug": "ling", "name": "Ling", "external_id": 84, "lanes": ["Jungle"], "roles": ["Assassin"], "damage_type": "physical", "power_spike": "late", "aliases": [], "icon_url": None, "is_active": True},
        ],
        "hero_tags": [{"hero_id": 40}],
        "hero_stats": [
            {
                "patch_id": "2.2.38", "hero_id": 40, "rank_tier": "all", "time_window": "7d",
                "win_rate": 50.0, "pick_rate": 1.5, "ban_rate": 32.0,
                "trend_delta_ban": 4.5, "trend_delta_pick": 0.25,
                "synced_at": recent_prev_ts,
            },
        ],
        "hero_matchups": [],
        "items": [],
        "upserts": [],
    }
    payload_tr = sync_data.SyncPayload(
        patch={"id": "2.2.38", "release_date": "2026-12-16", "active_window": "7d", "is_active": True, "data_status": "live", "notes": ""},
        heroes=db_tr["heroes"],
        hero_stats=[
            {
                "patch_id": "2.2.38", "hero_external_id": 84, "hero_slug": "ling", "rank_tier": "all", "time_window": "7d",
                "win_rate": 50.2, "pick_rate": 1.52, "ban_rate": 32.2, "sample_confidence": 0.65,
                "data_source": "rone_arena", "synced_at": morning.isoformat(),
            },
        ],
        hero_matchups=[],
        items=[],
    )
    sync_data.sync_to_supabase(FakeClient(db_tr), payload_tr, morning)
    row_tr = db_tr["hero_stats"][0]
    assert row_tr["trend_delta_ban"] == 4.5, f"Harus pertahankan trend_delta_ban=4.5 saat jeda <12j, dapat {row_tr['trend_delta_ban']}"
    assert row_tr["trend_delta_pick"] == 0.25, f"Harus pertahankan trend_delta_pick=0.25 saat jeda <12j, dapat {row_tr['trend_delta_pick']}"
    print("PASS [L] Preserve trend_delta_ban/pick when re-sync gap < 12h OK")

    # Test [M]: Numeric/date guards & hero_stats conflict-key deduplication + atomic patch switch
    assert sync_data.to_float(True) is None, "to_float harus menolak bool"
    assert sync_data.to_int(False) is None, "to_int harus menolak bool"
    assert sync_data.to_float("1,234") == 1234.0, "to_float harus menangani pemisah ribuan"
    assert sync_data.to_float(float("nan")) is None, "to_float harus menolak NaN"
    assert sync_data.parse_iso_date("1797408000.5") == dt.datetime.fromtimestamp(1797408000.5, tz=dt.timezone.utc).date()
    assert sync_data.parse_iso_date("2026-12-30T23:00:00-05:00") == dt.date(2026, 12, 31)
    assert sync_data.normalize_timeline_response(
        {"data": {"win_rate": [{"time_min": 0, "time_max": 10, "win_rate": float("nan")}]}},
        api_lane="gold",
    ) is None, "NaN win_rate harus ditolak"

    db_m = {
        "patches": [{"id": "2.2.38", "is_active": True, "release_date": "2026-12-16"}],
        "heroes": [{
            "id": 50, "slug": "fanny", "name": "Fanny",
            "roles": ["Assassin"], "lanes": ["Jungle"],
            "damage_type": "physical", "power_spike": "early",
            "aliases": [], "icon_url": None, "is_active": True,
            "external_id": 17,
        }],
        "hero_tags": [{"hero_id": 50}],
        "hero_stats": [],
        "hero_matchups": [],
        "items": [],
        "upserts": [],
    }
    payload_m = sync_data.SyncPayload(
        patch={"id": "2.2.39", "release_date": "2026-12-30", "active_window": "1d", "is_active": True, "data_status": "early_patch", "notes": ""},
        heroes=db_m["heroes"],
        hero_stats=[
            {
                "patch_id": "2.2.39", "hero_external_id": 17, "hero_slug": "fanny", "rank_tier": "all", "time_window": "1d",
                "win_rate": 49.0, "pick_rate": 1.0, "ban_rate": 40.0, "sample_confidence": 0.5,
                "data_source": "rone_arena", "synced_at": morning.isoformat(),
            },
            {
                "patch_id": "2.2.39", "hero_external_id": None, "hero_slug": "fanny", "rank_tier": "all", "time_window": "1d",
                "win_rate": 50.5, "pick_rate": 1.2, "ban_rate": 42.0, "sample_confidence": 0.6,
                "data_source": "rone_arena", "synced_at": morning.isoformat(),
            },
        ],
        hero_matchups=[],
        items=[],
    )
    rep_m = sync_data.sync_to_supabase(FakeClient(db_m), payload_m, morning)
    assert rep_m["stats_upserted"] == 1, f"Duplicate hero_stats harus di-dedup menjadi 1, dapat {rep_m['stats_upserted']}"
    active_patches = [p["id"] for p in db_m["patches"] if p.get("is_active")]
    assert active_patches == ["2.2.39"], f"Patch aktif harus berpindah atomik ke 2.2.39, dapat {active_patches}"
    print("PASS [M] Numeric/date guards, NaN timeline guard, hero_stats dedup & atomic patch switch OK")
    return 0


class SyncSafetyTests(unittest.TestCase):
    def test_all_safety_scenarios(self):
        self.assertEqual(main(), 0)

    def test_rate_limiter_thread_safety(self):
        import concurrent.futures
        import time

        limiter = sync_data.RateLimiter(rps=20.0)  # 0.05s interval
        timestamps = []

        def _hit():
            limiter.wait()
            return time.monotonic()

        with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
            timestamps = sorted(pool.map(lambda _: _hit(), range(4)))
        span = timestamps[-1] - timestamps[0]
        self.assertGreaterEqual(span, 0.12)


if __name__ == "__main__":
    if len(sys.argv) > 1:
        unittest.main()
    raise SystemExit(main())
