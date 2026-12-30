-- ============================================================================
-- Aplikasi ML Plus — Curated Meta Batch 6: Audit Fix & Tag Patch 2.2.38
-- File : supabase/seed_curated_meta_batch6_audit_fix.sql
-- Tujuan:
--   1. Normalisasi 'Exp Lane' -> 'EXP Lane' pada public.heroes.lanes
--   2. Hapus tag 'suppression' dari Kaja (pasca-revamp menjadi restrain/hard_cc)
--   3. Tambahkan tag 'anti_dash' pada Obsidia
--   4. Lengkapi tag 'aoe_burst' pada mage AoE burst inti (Aurora, Kadita,
--      Luo Yi, Pharsa, Vexana, Xavier; Yve dibiarkan poke/dps/aoe_cc)
--   5. Refresh patches.last_synced_at agar cache web langsung menyegarkan data
--
-- Catatan: Kurasi item baru (chastise-pauldron, fleeting-time) DITUNDA
-- menunggu konfirmasi sebelum ditambahkan. (thunder-belt sudah terkurasi.)
-- Aman dijalankan ulang (idempotent).
-- ============================================================================

-- 1. Normalisasi kapitalisasi lane 'Exp Lane' -> 'EXP Lane'
UPDATE public.heroes
SET lanes = array_replace(lanes, 'Exp Lane', 'EXP Lane'),
    updated_at = now()
WHERE 'Exp Lane' = ANY(lanes);

-- 2. Hapus tag 'suppression' dari Kaja (diganti efek restrain pasca-revamp)
DELETE FROM public.hero_tags ht
USING public.heroes h
WHERE ht.hero_id = h.id
  AND h.slug = 'kaja'
  AND ht.tag = 'suppression';

-- 3. Tambahkan tag 'anti_dash' pada Obsidia
INSERT INTO public.hero_tags (hero_id, tag, weight, source, note)
SELECT h.id, 'anti_dash', 1.20::numeric(3,2), 'patch_review', 'Ultimate menahan mobilitas & mengunci target dash'
FROM public.heroes h
WHERE h.slug = 'obsidia'
ON CONFLICT (hero_id, tag) DO UPDATE
  SET weight     = EXCLUDED.weight,
      source     = EXCLUDED.source,
      note       = EXCLUDED.note,
      updated_at = now();

-- 4. Lengkapi tag 'aoe_burst' pada mage AoE burst inti
--    (Yve sengaja dibiarkan sebagai sustained AoE poke/dps/aoe_cc)
INSERT INTO public.hero_tags (hero_id, tag, weight, source, note)
SELECT h.id, 'aoe_burst', v.weight::numeric(3,2), 'patch_review', v.note
FROM (VALUES
  ('aurora', 1.30, 'Kombo freeze & ultimate area burst besar dalam teamfight'),
  ('kadita', 1.30, 'Kombo dive & Rough Waves menghasilkan burst area tinggi'),
  ('luo-yi', 1.30, 'Reaksi Yin-Yang menarik & meledakkan banyak musuh sekaligus'),
  ('pharsa', 1.40, 'Feathered Air Strike memberi AoE burst jarak jauh saat objektif'),
  ('vexana', 1.30, 'Ledakan pasif & kombo Eternal Guard memberi burst area tinggi'),
  ('xavier', 1.30, 'Dawning Light & kombo area memberi burst global/teamfight')
) AS v(slug, weight, note)
JOIN public.heroes h ON h.slug = v.slug
ON CONFLICT (hero_id, tag) DO UPDATE
  SET weight     = EXCLUDED.weight,
      source     = EXCLUDED.source,
      note       = EXCLUDED.note,
      updated_at = now();

-- 5. Perbarui timestamp sinkronisasi agar cache frontend menyegarkan data
UPDATE public.patches
SET last_synced_at = now()
WHERE is_active = true;
