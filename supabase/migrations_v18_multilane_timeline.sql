-- ============================================================================
-- Aplikasi ML Plus — Migrasi DDL v1.8a: Multi-Lane timeline_wr_by_lane
-- Bersifat idempotent & dibungkus transaksi BEGIN ... COMMIT.
--
-- Dampak:
--   1. Tambah kolom nullable timeline_wr_by_lane JSONB pada public.hero_stats
--      (Opsi B: 0 tabel baru, 0 policy RLS baru, otomatis ikut weekly-backup.yml).
--      Format:
--        {
--          "jungle": {"total_wr": 49.89, "buckets": [{"min":10,"max":12,"wr":53.46}, ...]},
--          "exp":    {"total_wr": 47.01, "buckets": [{"min":10,"max":12,"wr":46.90}, ...]}
--        }
--      Kolom lama timeline_wr, timeline_lane, timeline_total_wr tetap utuh
--      sebagai fallback lane utama (lanes[0]).
--   2. Segarkan patches.last_synced_at agar IndexedDB cache frontend refresh.
-- ============================================================================

BEGIN;

ALTER TABLE public.hero_stats
  ADD COLUMN IF NOT EXISTS timeline_wr_by_lane JSONB;

UPDATE public.patches
SET last_synced_at = now()
WHERE id = (
  SELECT id FROM public.patches
  ORDER BY is_active DESC, release_date DESC NULLS LAST
  LIMIT 1
);

COMMIT;
