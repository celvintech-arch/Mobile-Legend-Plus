-- ============================================================================
-- Aplikasi ML Plus — Curated Meta Batch 7: Item Chastise Pauldron & Fleeting Time
-- File : supabase/seed_curated_meta_batch7_items.sql
-- Tujuan:
--   1. Kurasi 'chastise-pauldron' (anti-attack speed & sustain frontliner)
--   2. Kurasi 'fleeting-time' dengan tag khusus 'ult_cdr' dan triggers kosong
--      (hanya dibaca oleh adaptiveBuild.js untuk 11 hero ult-reliant, sehingga
--      tidak pernah spam ke hero non-ult)
--   3. TIDAK menimpa 'thunder-belt' atau item lain yang sudah terkurasi
--   4. Perbarui patches.last_synced_at agar cache frontend menyegarkan data
-- Aman dijalankan ulang (idempotent).
-- ============================================================================

UPDATE public.items
SET category        = 'defense',
    tags            = ARRAY['phys_def', 'anti_burst', 'sustain'],
    triggers        = ARRAY['physical', 'dps', 'burst'],
    reason_template = 'Menekan Attack Speed & cap penyerang ke 75% (2 dtk) serta memulihkan 20% Max HP saat HP < 30%.',
    updated_at      = now()
WHERE slug = 'chastise-pauldron';

UPDATE public.items
SET tags            = ARRAY['ult_cdr'],
    triggers        = ARRAY[]::text[],
    reason_template = 'Pangkas cooldown ultimate setelah kill/assist untuk hero yang bergantung pada ulti teamfight.',
    updated_at      = now()
WHERE slug = 'fleeting-time';

UPDATE public.patches
SET last_synced_at = now()
WHERE is_active = true;
