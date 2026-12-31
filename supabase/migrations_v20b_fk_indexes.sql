-- ============================================================================
-- Aplikasi ML Plus — Migrasi v2.0b: Covering Index untuk 3 Foreign Key
-- File   : supabase/migrations_v20b_fk_indexes.sql
-- Tujuan : Menutup 3 temuan INFO `unindexed_foreign_keys` dari Supabase
--          performance advisor. Aman dijalankan ulang (idempotent).
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_hero_matchups_hero_id
  ON public.hero_matchups (hero_id);

CREATE INDEX IF NOT EXISTS idx_hero_matchups_target_hero_id
  ON public.hero_matchups (target_hero_id);

CREATE INDEX IF NOT EXISTS idx_heroes_release_patch_id
  ON public.heroes (release_patch_id);
