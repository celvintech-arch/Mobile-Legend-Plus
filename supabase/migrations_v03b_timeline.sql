-- ============================================================================
-- Aplikasi ML Plus — Migration v0.3b: Data-Driven Win-Rate Timeline
-- File : supabase/migrations_v03b_timeline.sql
-- Tujuan:
--   Menambahkan 3 kolom nullable pada public.hero_stats untuk menyimpan
--   kurva win rate berdasarkan durasi pertandingan dari Rone Arena API
--   (/api/academy/heroes/{hero_identifier}/win-rate/timeline).
-- Aman dijalankan ulang (idempotent).
-- ============================================================================

ALTER TABLE public.hero_stats
  ADD COLUMN IF NOT EXISTS timeline_wr jsonb,
  ADD COLUMN IF NOT EXISTS timeline_lane text,
  ADD COLUMN IF NOT EXISTS timeline_total_wr numeric(5,2);

COMMENT ON COLUMN public.hero_stats.timeline_wr IS
  'Array terurut 6 titik win rate skala 0..100: [{"min":10,"max":12,"wr":58.21}, ..., {"min":20,"max":null,"wr":54.91}]';
COMMENT ON COLUMN public.hero_stats.timeline_lane IS
  'Lane yang diambil dari API win-rate/timeline (exp/mid/roam/jungle/gold)';
COMMENT ON COLUMN public.hero_stats.timeline_total_wr IS
  'total_win_rate * 100 sebagai baseline delta relatif kurva power spike';
