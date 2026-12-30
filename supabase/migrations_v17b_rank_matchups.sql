-- ============================================================================
-- Aplikasi ML Plus — Migrasi DDL v1.7b: Rank-Stratified hero_matchups
-- Bersifat idempotent & dibungkus transaksi BEGIN ... COMMIT.
--
-- Dampak:
--   1. Tambah kolom rank_tier (DEFAULT 'all') pada public.hero_matchups.
--      Seluruh 1.831 baris eksisting (402 manual + 1.429 stats) otomatis
--      menjadi rank_tier = 'all' tanpa kehilangan data.
--   2. Perbarui UNIQUE constraint uq_hero_matchup_key ke 6 kolom:
--      (patch_id, hero_id, target_hero_id, relation_type, source, rank_tier).
--      CATATAN: Script seed Batch 1-11 lama memakai ON CONFLICT 5 kolom dan
--      tidak boleh dijalankan ulang tanpa menambahkan rank_tier.
--   3. Tambah index lookup rank-stratified. RLS SELECT publik tetap utuh.
--   4. Segarkan patches.last_synced_at agar cache IndexedDB frontend refresh.
-- ============================================================================

BEGIN;

ALTER TABLE public.hero_matchups
  ADD COLUMN IF NOT EXISTS rank_tier TEXT NOT NULL DEFAULT 'all';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'hero_matchups_rank_tier_check'
      AND conrelid = 'public.hero_matchups'::regclass
  ) THEN
    ALTER TABLE public.hero_matchups
      ADD CONSTRAINT hero_matchups_rank_tier_check
      CHECK (rank_tier IN ('all', 'epic', 'legend', 'mythic', 'honor', 'glory'));
  END IF;
END $$;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'uq_hero_matchup_key'
      AND conrelid = 'public.hero_matchups'::regclass
      AND pg_get_constraintdef(oid) NOT LIKE '%rank_tier%'
  ) THEN
    ALTER TABLE public.hero_matchups DROP CONSTRAINT uq_hero_matchup_key;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'uq_hero_matchup_key'
      AND conrelid = 'public.hero_matchups'::regclass
  ) THEN
    ALTER TABLE public.hero_matchups
      ADD CONSTRAINT uq_hero_matchup_key
      UNIQUE (patch_id, hero_id, target_hero_id, relation_type, source, rank_tier);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_matchups_patch_rank_hero
  ON public.hero_matchups (patch_id, rank_tier, hero_id, relation_type);
CREATE INDEX IF NOT EXISTS idx_matchups_patch_rank_target
  ON public.hero_matchups (patch_id, rank_tier, target_hero_id, relation_type);

UPDATE public.patches
SET last_synced_at = now()
WHERE id = (
  SELECT id FROM public.patches
  ORDER BY is_active DESC, release_date DESC NULLS LAST
  LIMIT 1
);

COMMIT;
