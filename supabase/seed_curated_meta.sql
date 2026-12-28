-- =====================================================================
-- Aplikasi ML Plus — Curated Meta Seed (Post-v0.1 Batch 1)
-- Target file  : supabase/seed_curated_meta.sql
-- Cakupan      : 45 hero tambahan (9/lane, di luar 12 hero seed awal)
--                + 17 item/battle_spell adaptif aktif (catatan: twilight-armor
--                  di patch 2.2.38 bertanda discarded di API)
--                + koreksi heroes.damage_type untuk hero Mage/magic/mixed
-- Aman dijalankan ulang (idempotent) dan tidak menimpa kurasi lama.
-- =====================================================================

BEGIN;

-- ---------------------------------------------------------------------
-- A. HERO_TAGS (45 hero meta lintas 5 lane)
-- Catatan: Tag diselaraskan dengan schema.sql & scoring.js.
-- ---------------------------------------------------------------------
INSERT INTO public.hero_tags (hero_id, tag)
SELECT h.id, v.tag
FROM (
  VALUES
    -- ROAM (9)
    ('atlas', 'frontliner'), ('atlas', 'aoe_cc'), ('atlas', 'hard_cc'), ('atlas', 'cc'),
    ('franco', 'frontliner'), ('franco', 'suppression'), ('franco', 'hard_cc'), ('franco', 'cc'),
    ('kaja', 'suppression'), ('kaja', 'hard_cc'), ('kaja', 'cc'),
    ('floryn', 'regen'), ('floryn', 'sustain'), ('floryn', 'cc'),
    ('mathilda', 'shield'), ('mathilda', 'high_mobility'), ('mathilda', 'dash'), ('mathilda', 'cc'),
    ('diggie', 'shield'), ('diggie', 'cc'),
    ('hylos', 'frontliner'), ('hylos', 'sustain'), ('hylos', 'regen'), ('hylos', 'cc'),
    ('gatotkaca', 'frontliner'), ('gatotkaca', 'aoe_cc'), ('gatotkaca', 'hard_cc'), ('gatotkaca', 'cc'), ('gatotkaca', 'sustain'),
    ('minotaur', 'frontliner'), ('minotaur', 'aoe_cc'), ('minotaur', 'hard_cc'), ('minotaur', 'cc'), ('minotaur', 'regen'), ('minotaur', 'sustain'),

    -- JUNGLE (9)
    ('hayabusa', 'dash'), ('hayabusa', 'high_mobility'), ('hayabusa', 'burst'),
    ('lancelot', 'dash'), ('lancelot', 'high_mobility'), ('lancelot', 'burst'),
    ('nolan', 'dash'), ('nolan', 'high_mobility'), ('nolan', 'burst'),
    ('joy', 'dash'), ('joy', 'high_mobility'), ('joy', 'burst'),
    ('julian', 'dash'), ('julian', 'burst'), ('julian', 'cc'), ('julian', 'sustain'),
    ('alpha', 'sustain'), ('alpha', 'regen'), ('alpha', 'cc'), ('alpha', 'anti_tank'), ('alpha', 'frontliner'),
    ('fredrinn', 'frontliner'), ('fredrinn', 'sustain'), ('fredrinn', 'hard_cc'), ('fredrinn', 'cc'),
    ('baxia', 'anti_heal'), ('baxia', 'frontliner'), ('baxia', 'high_mobility'), ('baxia', 'cc'),
    ('saber', 'burst'), ('saber', 'hard_cc'), ('saber', 'cc'), ('saber', 'dash'),

    -- MID LANE (9)
    ('valentina', 'dash'), ('valentina', 'burst'), ('valentina', 'cc'), ('valentina', 'wave_clear'),
    ('pharsa', 'burst'), ('pharsa', 'wave_clear'), ('pharsa', 'high_mobility'), ('pharsa', 'cc'),
    ('vexana', 'aoe_cc'), ('vexana', 'cc'), ('vexana', 'burst'), ('vexana', 'wave_clear'),
    ('zhuxin', 'aoe_cc'), ('zhuxin', 'cc'), ('zhuxin', 'wave_clear'),
    ('valir', 'cc'), ('valir', 'anti_dash'), ('valir', 'wave_clear'),
    ('kadita', 'burst'), ('kadita', 'dash'), ('kadita', 'high_mobility'), ('kadita', 'cc'),
    ('novaria', 'wave_clear'), ('novaria', 'high_mobility'), ('novaria', 'burst'),
    ('lylia', 'wave_clear'), ('lylia', 'burst'), ('lylia', 'sustain'),
    ('luo-yi', 'aoe_cc'), ('luo-yi', 'cc'), ('luo-yi', 'burst'), ('luo-yi', 'wave_clear'),

    -- GOLD LANE (9)
    ('claude', 'dash'), ('claude', 'high_mobility'), ('claude', 'burst'), ('claude', 'anti_tank'), ('claude', 'wave_clear'),
    ('melissa', 'dash'), ('melissa', 'anti_dash'), ('melissa', 'wave_clear'),
    ('beatrix', 'burst'), ('beatrix', 'wave_clear'), ('beatrix', 'dash'),
    ('harith', 'dash'), ('harith', 'shield'), ('harith', 'sustain'), ('harith', 'high_mobility'), ('harith', 'burst'),
    ('moskov', 'dash'), ('moskov', 'cc'), ('moskov', 'split_push'), ('moskov', 'wave_clear'),
    ('wanwan', 'dash'), ('wanwan', 'high_mobility'), ('wanwan', 'burst'), ('wanwan', 'anti_tank'),
    ('clint', 'dash'), ('clint', 'burst'), ('clint', 'wave_clear'),
    ('natan', 'burst'), ('natan', 'wave_clear'), ('natan', 'high_mobility'),
    ('irithel', 'high_mobility'), ('irithel', 'wave_clear'), ('irithel', 'burst'),

    -- EXP LANE (9)
    ('terizla', 'frontliner'), ('terizla', 'aoe_cc'), ('terizla', 'hard_cc'), ('terizla', 'cc'), ('terizla', 'sustain'), ('terizla', 'wave_clear'),
    ('phoveus', 'anti_dash'), ('phoveus', 'frontliner'), ('phoveus', 'sustain'), ('phoveus', 'shield'), ('phoveus', 'cc'),
    ('arlott', 'dash'), ('arlott', 'burst'), ('arlott', 'cc'), ('arlott', 'sustain'),
    ('paquito', 'dash'), ('paquito', 'burst'), ('paquito', 'shield'), ('paquito', 'cc'), ('paquito', 'wave_clear'),
    ('lapu-lapu', 'dash'), ('lapu-lapu', 'frontliner'), ('lapu-lapu', 'burst'), ('lapu-lapu', 'cc'), ('lapu-lapu', 'shield'),
    ('edith', 'frontliner'), ('edith', 'hard_cc'), ('edith', 'cc'), ('edith', 'shield'), ('edith', 'burst'),
    ('ruby', 'frontliner'), ('ruby', 'sustain'), ('ruby', 'cc'), ('ruby', 'hard_cc'), ('ruby', 'regen'),
    ('esmeralda', 'shield'), ('esmeralda', 'sustain'), ('esmeralda', 'high_mobility'), ('esmeralda', 'frontliner'), ('esmeralda', 'wave_clear'),
    ('uranus', 'frontliner'), ('uranus', 'regen'), ('uranus', 'sustain'), ('uranus', 'shield'), ('uranus', 'wave_clear')
) AS v(hero_slug, tag)
JOIN public.heroes AS h ON h.slug = v.hero_slug
ON CONFLICT (hero_id, tag) DO NOTHING;

-- Bersihkan tag non-standar 'push' jika sempat masuk pada eksekusi sebelumnya
DELETE FROM public.hero_tags WHERE tag = 'push';

-- ---------------------------------------------------------------------
-- B. ITEMS & BATTLE SPELLS ADAPTIF INTI (memakai magic_def & phys_def)
-- Guard cardinality(tags) = 0 memastikan item yang sudah dikurasi manual
-- tidak ikut tertimpa.
-- ---------------------------------------------------------------------
UPDATE public.items AS i
SET
  category        = v.category,
  tags            = v.tags,
  triggers        = v.triggers,
  reason_template = v.reason_template
FROM (
  VALUES
    -- Defense (Magic / Physical / Anti-Burst / Anti-CC)
    ('athenas-shield', 'defense',
      ARRAY['magic_def', 'anti_burst']::text[],
      ARRAY['magic', 'burst']::text[],
      'Menahan burst magic damage tinggi dari combo mage musuh.'),
    ('radiant-armor', 'defense',
      ARRAY['magic_def']::text[],
      ARRAY['magic', 'sustain']::text[],
      'Mengurangi magic damage berkelanjutan (DPS/poke magic musuh).'),
    ('oracle', 'defense',
      ARRAY['magic_def', 'sustain']::text[],
      ARRAY['magic', 'regen', 'shield']::text[],
      'Perkuat efek regen/shield sendiri sekaligus menambah magic defense.'),
    ('antique-cuirass', 'defense',
      ARRAY['phys_def', 'anti_burst']::text[],
      ARRAY['physical', 'burst']::text[],
      'Mengurangi physical attack skill burst dari fighter/assassin musuh.'),
    ('blade-armor', 'defense',
      ARRAY['phys_def']::text[],
      ARRAY['physical']::text[],
      'Prioritas physical defense tinggi untuk melawan basic attack/crit marksman.'),
    ('brute-force-breastplate', 'defense',
      ARRAY['phys_def', 'anti_cc']::text[],
      ARRAY['cc', 'hard_cc', 'physical']::text[],
      'Tambahan ketahanan CC dan mobilitas untuk hero fighter/frontliner.'),
    ('queens-wings', 'defense',
      ARRAY['anti_burst', 'sustain']::text[],
      ARRAY['burst', 'physical', 'magic']::text[],
      'Mengurangi damage saat HP sekarat sekaligus memberi sustain tambahan.'),
    ('immortality', 'defense',
      ARRAY['anti_burst']::text[],
      ARRAY['burst']::text[],
      'Kesempatan hidup kedua di teamfight late game melawan burst musuh.'),

    -- Attack (Penetrasi & Bertahan Hidup)
    ('malefic-roar', 'attack',
      ARRAY['anti_tank']::text[],
      ARRAY['frontliner']::text[],
      'Menembus physical defense tebal milik frontliner/tank musuh.'),
    ('demon-hunter-sword', 'attack',
      ARRAY['anti_tank']::text[],
      ARRAY['frontliner', 'sustain']::text[],
      'Damage berbasis HP untuk mengikis tank/fighter ber-HP tinggi.'),
    ('wind-of-nature', 'attack',
      ARRAY['anti_burst', 'phys_def']::text[],
      ARRAY['physical', 'burst']::text[],
      'Kebal physical damage sesaat untuk marksman menghadapi assassin/MM musuh.'),
    ('rose-gold-meteor', 'attack',
      ARRAY['magic_def', 'shield', 'anti_burst']::text[],
      ARRAY['magic', 'burst']::text[],
      'Perisai darurat dan magic defense untuk damage dealer menghadapi burst magic.'),

    -- Magic (Penetrasi & Bertahan Hidup)
    ('divine-glaive', 'magic',
      ARRAY['anti_tank']::text[],
      ARRAY['frontliner']::text[],
      'Menembus magic defense tebal ketika musuh menumpuk item anti-magic.'),
    ('wishing-lantern', 'magic',
      ARRAY['anti_tank']::text[],
      ARRAY['frontliner', 'sustain']::text[],
      'Efektif menguras HP frontliner dan hero sustain musuh.'),
    ('winter-crown', 'magic',
      ARRAY['anti_burst']::text[],
      ARRAY['burst', 'high_mobility']::text[],
      'Efek freeze sesaat untuk menghindari combo burst atau dive assassin.'),

    -- Battle Spells
    ('vengeance', 'battle_spell',
      ARRAY['anti_burst']::text[],
      ARRAY['burst', 'physical']::text[],
      'Memantulkan damage dan meredam burst untuk EXP/Roam di tengah teamfight.'),
    ('flicker', 'battle_spell',
      ARRAY['mobility']::text[],
      ARRAY['initiator', 'aoe_cc', 'hard_cc']::text[],
      'Membantu keluar dari inisiasi AoE CC atau membuka posisi darurat.')
) AS v(slug, category, tags, triggers, reason_template)
WHERE i.slug = v.slug
  AND COALESCE(cardinality(i.tags), 0) = 0;

-- Normalisasi nama tag lama jika sempat masuk dari versi sebelumnya
UPDATE public.items
SET tags = array_replace(array_replace(tags, 'magic_defense', 'magic_def'), 'physical_defense', 'phys_def')
WHERE 'magic_defense' = ANY(tags) OR 'physical_defense' = ANY(tags);

-- ---------------------------------------------------------------------
-- C. KOREKSI heroes.damage_type (Mage & hero non-mage magic/mixed)
-- Aman dijalankan ulang; sync harian Python mempertahankan nilai manual.
-- ---------------------------------------------------------------------
UPDATE public.heroes AS h
SET damage_type = v.damage_type
FROM (VALUES
  ('aamon',     'magic'),
  ('alice',     'magic'),
  ('aurora',    'magic'),
  ('bane',      'mixed'),
  ('baxia',     'magic'),
  ('belerick',  'magic'),
  ('carmilla',  'magic'),
  ('cecilion',  'magic'),
  ('change',    'magic'),
  ('cyclops',   'magic'),
  ('diggie',    'magic'),
  ('dori',      'magic'),
  ('edith',     'mixed'),
  ('esmeralda', 'magic'),
  ('eudora',    'magic'),
  ('faramis',   'magic'),
  ('floryn',    'magic'),
  ('gatotkaca', 'magic'),
  ('gloo',      'magic'),
  ('gord',      'magic'),
  ('guinevere', 'magic'),
  ('gusion',    'magic'),
  ('harith',    'magic'),
  ('harley',    'magic'),
  ('hylos',     'magic'),
  ('johnson',   'magic'),
  ('joy',       'magic'),
  ('julian',    'magic'),
  ('kadita',    'magic'),
  ('kagura',    'magic'),
  ('kaja',      'magic'),
  ('karina',    'magic'),
  ('kimmy',     'magic'),
  ('luo-yi',    'magic'),
  ('lylia',     'magic'),
  ('mathilda',  'magic'),
  ('nana',      'magic'),
  ('natan',     'magic'),
  ('novaria',   'magic'),
  ('odette',    'magic'),
  ('pharsa',    'magic'),
  ('rafaela',   'magic'),
  ('selena',    'magic'),
  ('silvanna',  'magic'),
  ('uranus',    'magic'),
  ('vale',      'magic'),
  ('valentina', 'magic'),
  ('valir',     'magic'),
  ('vexana',    'magic'),
  ('yve',       'magic'),
  ('zetian',    'magic'),
  ('zhask',     'magic'),
  ('zhuxin',    'magic')
) AS v(slug, damage_type)
WHERE h.slug = v.slug
  AND h.damage_type IS DISTINCT FROM v.damage_type;

COMMIT;

-- ---------------------------------------------------------------------
-- D. VERIFIKASI CEPAT (Read-Only)
-- ---------------------------------------------------------------------
SELECT 'total_hero_tertanda' AS cek, count(DISTINCT hero_id) AS jumlah FROM public.hero_tags
UNION ALL
SELECT 'total_baris_hero_tags', count(*) FROM public.hero_tags
UNION ALL
SELECT 'total_item_bertanda', count(*) FROM public.items WHERE COALESCE(cardinality(tags), 0) > 0
UNION ALL
SELECT 'sisa_tag_defense_lama', count(*) FROM public.items WHERE 'magic_defense' = ANY(tags) OR 'physical_defense' = ANY(tags)
UNION ALL
SELECT 'sisa_tag_push', count(*) FROM public.hero_tags WHERE tag = 'push';
