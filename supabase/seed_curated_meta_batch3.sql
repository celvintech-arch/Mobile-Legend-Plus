-- =====================================================================
-- Aplikasi ML Plus — Curated Meta Seed Batch 3 (v0.2 Quick Wins)
-- Target file  : supabase/seed_curated_meta_batch3.sql
-- Cakupan      : 1) power_spike (early/mid/late) untuk 122 hero tersisa
--                2) aliases pencarian populer pemain Indonesia
--                3) 36 kombo synergy meta manual (hero_matchups)
--                4) 12 item/sepatu/battle_spell adaptif tambahan
-- Aman dijalankan ulang (idempotent) dan tidak menimpa data sync harian.
-- =====================================================================

BEGIN;

-- ---------------------------------------------------------------------
-- 1. HEROES.POWER_SPIKE (early / mid / late)
-- Hanya mengisi hero yang masih default 'balanced' agar kurasi manual
-- sebelumnya tetap utuh.
-- ---------------------------------------------------------------------
UPDATE public.heroes AS h
SET power_spike = v.power_spike
FROM (VALUES
  -- Early-game bullies / tempo
  ('akai', 'early'), ('aamon', 'early'), ('baxia', 'early'), ('dyrroth', 'early'), ('franco', 'early'),
  ('grock', 'early'), ('harley', 'early'), ('helcurt', 'early'), ('hilda', 'early'),
  ('hirara', 'early'), ('hylos', 'early'), ('jawhead', 'early'), ('kaja', 'early'),
  ('khaleed', 'early'), ('lancelot', 'early'), ('martis', 'early'), ('mathilda', 'early'),
  ('natalia', 'early'), ('nolan', 'early'), ('popol-and-kupa', 'early'), ('saber', 'early'),
  ('selena', 'early'), ('valir', 'early'), ('bruno', 'early'), ('granger', 'early'),
  ('gusion', 'early'), ('freya', 'early'), ('joy', 'early'), ('julian', 'early'),
  ('thamuz', 'early'), ('diggie', 'early'),

  -- Mid-game spikes
  ('alpha', 'mid'), ('arlott', 'mid'), ('atlas', 'mid'), ('badang', 'mid'),
  ('balmond', 'mid'), ('bane', 'mid'), ('barats', 'mid'), ('beatrix', 'mid'),
  ('belerick', 'mid'), ('benedetta', 'mid'), ('carmilla', 'mid'), ('change', 'mid'),
  ('chip', 'mid'), ('chou', 'mid'), ('cici', 'mid'), ('clint', 'mid'),
  ('cyclops', 'mid'), ('dori', 'mid'), ('edith', 'mid'), ('esmeralda', 'mid'),
  ('eudora', 'mid'), ('faramis', 'mid'), ('floryn', 'mid'), ('fredrinn', 'mid'),
  ('gatotkaca', 'mid'), ('gloo', 'mid'), ('gord', 'mid'), ('guinevere', 'mid'),
  ('hanzo', 'mid'), ('harith', 'mid'), ('hayabusa', 'mid'), ('johnson', 'mid'), ('kadita', 'mid'),
  ('kagura', 'mid'), ('kalea', 'mid'), ('karina', 'mid'), ('kimmy', 'mid'),
  ('lapu-lapu', 'mid'), ('leomord', 'mid'), ('lolita', 'mid'), ('lukas', 'mid'),
  ('luo-yi', 'mid'), ('lylia', 'mid'), ('marcel', 'mid'), ('masha', 'mid'),
  ('melissa', 'mid'), ('minotaur', 'mid'), ('nana', 'mid'), ('novaria', 'mid'),
  ('odette', 'mid'), ('paquito', 'mid'), ('pharsa', 'mid'), ('phoveus', 'mid'),
  ('rafaela', 'mid'), ('roger', 'mid'), ('ruby', 'mid'), ('silvanna', 'mid'),
  ('sora', 'mid'), ('suyou', 'mid'), ('terizla', 'mid'), ('uranus', 'mid'),
  ('vale', 'mid'), ('valentina', 'mid'), ('vexana', 'mid'), ('xborg', 'mid'),
  ('yin', 'mid'), ('yve', 'mid'), ('zetian', 'mid'), ('zhuxin', 'mid'),
  ('aurora', 'mid'), ('alucard', 'mid'),

  -- Late-game scalers
  ('aldous', 'late'), ('alice', 'late'), ('argus', 'late'), ('aulus', 'late'),
  ('cecilion', 'late'), ('claude', 'late'), ('hanabi', 'late'), ('irithel', 'late'),
  ('ixia', 'late'), ('layla', 'late'), ('lesley', 'late'), ('miya', 'late'),
  ('moskov', 'late'), ('natan', 'late'), ('obsidia', 'late'), ('sun', 'late'),
  ('wanwan', 'late'), ('yi-sun-shin', 'late'), ('zhask', 'late'), ('zilong', 'late')
) AS v(slug, power_spike)
WHERE h.slug = v.slug
  AND h.power_spike = 'balanced';

-- ---------------------------------------------------------------------
-- 2. HEROES.ALIASES (singkatan pencarian populer pemain Indonesia)
-- Hanya mengisi hero yang aliases-nya masih kosong agar tidak menimpa.
-- ---------------------------------------------------------------------
UPDATE public.heroes AS h
SET aliases = v.aliases
FROM (VALUES
  ('aamon',          ARRAY['aam']::text[]),
  ('alucard',        ARRAY['alu']::text[]),
  ('aurora',         ARRAY['auro']::text[]),
  ('balmond',        ARRAY['bal']::text[]),
  ('belerick',       ARRAY['bele']::text[]),
  ('benedetta',      ARRAY['bene']::text[]),
  ('beatrix',        ARRAY['bea']::text[]),
  ('carmilla',       ARRAY['carm']::text[]),
  ('cecilion',       ARRAY['ceci', 'cecil']::text[]),
  ('change',         ARRAY['chang e', 'ce']::text[]),
  ('claude',         ARRAY['clau']::text[]),
  ('cyclops',        ARRAY['cy']::text[]),
  ('diggie',         ARRAY['dig', 'burung']::text[]),
  ('dyrroth',        ARRAY['dyr']::text[]),
  ('esmeralda',      ARRAY['esme']::text[]),
  ('eudora',         ARRAY['eudo']::text[]),
  ('faramis',        ARRAY['fara']::text[]),
  ('floryn',         ARRAY['flo']::text[]),
  ('franco',         ARRAY['hook']::text[]),
  ('fredrinn',       ARRAY['fred']::text[]),
  ('gatotkaca',      ARRAY['gatot']::text[]),
  ('granger',        ARRAY['grang']::text[]),
  ('guinevere',      ARRAY['guin']::text[]),
  ('gusion',         ARRAY['gus', 'gs']::text[]),
  ('hanabi',         ARRAY['hana']::text[]),
  ('hayabusa',       ARRAY['haya']::text[]),
  ('helcurt',        ARRAY['hc']::text[]),
  ('irithel',        ARRAY['iri']::text[]),
  ('jawhead',        ARRAY['jh']::text[]),
  ('johnson',        ARRAY['js', 'mobil']::text[]),
  ('kagura',         ARRAY['kag']::text[]),
  ('khaleed',        ARRAY['khal']::text[]),
  ('lancelot',       ARRAY['lance']::text[]),
  ('lapu-lapu',      ARRAY['lapu']::text[]),
  ('leomord',        ARRAY['leo', 'kuda']::text[]),
  ('lesley',         ARRAY['les']::text[]),
  ('lolita',         ARRAY['loli']::text[]),
  ('luo-yi',         ARRAY['ly', 'luoyi']::text[]),
  ('mathilda',       ARRAY['mathi']::text[]),
  ('melissa',        ARRAY['meli']::text[]),
  ('minotaur',       ARRAY['mino']::text[]),
  ('moskov',         ARRAY['mosk', 'moscov']::text[]),
  ('natalia',        ARRAY['nata']::text[]),
  ('novaria',        ARRAY['nova']::text[]),
  ('odette',         ARRAY['ode']::text[]),
  ('paquito',        ARRAY['paq']::text[]),
  ('pharsa',         ARRAY['phar']::text[]),
  ('phoveus',        ARRAY['phov']::text[]),
  ('popol-and-kupa', ARRAY['popol', 'pnk', 'kupa']::text[]),
  ('rafaela',        ARRAY['rafa']::text[]),
  ('silvanna',       ARRAY['silva']::text[]),
  ('terizla',        ARRAY['teri']::text[]),
  ('valentina',      ARRAY['valen']::text[]),
  ('vexana',         ARRAY['vex']::text[]),
  ('wanwan',         ARRAY['ww']::text[]),
  ('xborg',          ARRAY['xb', 'x-borg', 'x borg']::text[]),
  ('yi-sun-shin',    ARRAY['yss']::text[]),
  ('zilong',         ARRAY['zi']::text[])
) AS v(slug, aliases)
WHERE h.slug = v.slug
  AND COALESCE(cardinality(h.aliases), 0) = 0;

-- ---------------------------------------------------------------------
-- 3. HERO_MATCHUPS — SYNERGY META MANUAL (36 kombo populer)
-- Menggunakan source='manual' sehingga tidak akan ditimpa sync harian.
-- ---------------------------------------------------------------------
INSERT INTO public.hero_matchups (
  patch_id, hero_id, target_hero_id, relation_type, delta_score, source, reason
)
SELECT p.id, h1.id, h2.id, 'synergy', v.score, 'manual', v.reason
FROM (VALUES
  ('tigreal',   'pharsa',    3.60, 'Pull AoE Tigreal memudahkan Feathered Air Strike'),
  ('tigreal',   'odette',    3.80, 'Set-up stun area mengunci musuh di dalam ulti Odette'),
  ('tigreal',   'luo-yi',    3.20, 'Kumpul target membuka reaksi Yin-Yang Luo Yi'),
  ('atlas',     'odette',    4.00, 'Fatal Links langsung menyatu dengan Swan Song Odette'),
  ('atlas',     'pharsa',    3.70, 'Lempar 3+ hero ke area burst Pharsa'),
  ('atlas',     'vale',      3.60, 'Set-up AoE mengunci musuh dalam kombo burst Vale'),
  ('atlas',     'xavier',    3.50, 'Kombo Fatal Links + Dawning Light sangat mematikan'),
  ('atlas',     'ixia',      3.50, 'Tarik musuh tepat ke dalam area Full Barrage Ixia'),
  ('carmilla',  'cecilion',  3.50, 'Kombo Moonlit Waltz & Curse of Blood'),
  ('carmilla',  'odette',    3.40, 'Link damage Curse of Blood menggandakan AoE burst'),
  ('carmilla',  'pharsa',    3.20, 'Link AoE memperkuat poke & burst jarak jauh'),
  ('johnson',   'odette',    4.00, 'Tabrak Rapid Touchdown langsung combo Swan Song'),
  ('johnson',   'kadita',    3.60, 'Inisiasi instan membuka burst Rough Waves Kadita'),
  ('johnson',   'badang',    3.30, 'Stun tabrakan mempermudah wall lock Fist Crack'),
  ('angela',    'joy',       3.80, 'Shield & speed Angela membuat dive Joy sangat aman'),
  ('angela',    'fredrinn',  3.50, 'Shield & slow memperpanjang sustain frontliner'),
  ('angela',    'lancelot',  3.40, 'Perlindungan global saat assassin menyelam backline'),
  ('angela',    'fanny',     3.50, 'Shield & slow bantu eksekusi agresif Fanny'),
  ('mathilda',  'fredrinn',  3.50, 'Mobilitas dash bebas membantu Fredrinn masuk-keluar'),
  ('mathilda',  'nolan',     3.20, 'Rotasi cepat & pick-off instan bersama Guiding Wind'),
  ('mathilda',  'karrie',    3.10, 'Escape darurat untuk marksman jarak menengah'),
  ('diggie',    'claude',    3.60, 'Time Journey melindungi Blazing Duet dari CC musuh'),
  ('diggie',    'karrie',    3.30, 'Kebal CC membantu DPS Karrie di teamfight'),
  ('floryn',    'fredrinn',  3.50, 'Heal global menjaga HP tebal Fredrinn di objective'),
  ('floryn',    'alpha',     3.30, 'Sustain berlapis memperpanjang duel Alpha'),
  ('floryn',    'barats',    3.40, 'Dukungan heal global untuk frontliner besar'),
  ('estes',     'barats',    3.80, 'Kombo deathball sustain tinggi saat teamfight'),
  ('estes',     'alpha',     3.40, 'Heal beruntun sulit ditembus tanpa anti-heal ganda'),
  ('estes',     'fredrinn',  3.60, 'Sustain tim sangat kuat untuk kontes Lord/Turtle'),
  ('kaja',      'hayabusa',  3.30, 'Suppression membuka eksekusi Shadow Kill bebas purify'),
  ('kaja',      'saber',     3.20, 'Pick-off satu target penting sebelum Lord'),
  ('franco',    'eudora',    3.40, 'Hook/suppression menjamin one-shot combo Eudora'),
  ('franco',    'kagura',    3.10, 'Lock target tunggal untuk follow-up payung Kagura'),
  ('chip',      'terizla',   3.50, 'Portal Chip membuat rotasi Terizla tak terduga'),
  ('chip',      'fredrinn',  3.40, 'Gank cepat lintas lane untuk mengamankan snowball'),
  ('ruby',      'xavier',    3.10, 'Crowd control berulang menjaga posisi aman Xavier')
) AS v(hero_slug, target_slug, score, reason)
CROSS JOIN (SELECT id FROM public.patches WHERE is_active = true LIMIT 1) p
JOIN public.heroes h1 ON h1.slug = v.hero_slug
JOIN public.heroes h2 ON h2.slug = v.target_slug
ON CONFLICT (patch_id, hero_id, target_hero_id, relation_type, source) DO NOTHING;

-- ---------------------------------------------------------------------
-- 4. ITEMS & BATTLE SPELLS ADAPTIF BATCH 2 (12 item valid di DB)
-- ---------------------------------------------------------------------
UPDATE public.items AS i
SET
  category        = v.category,
  tags            = v.tags,
  triggers        = v.triggers,
  reason_template = v.reason_template
FROM (VALUES
  ('tough-boots', 'movement',
    ARRAY['anti_cc', 'magic_def']::text[],
    ARRAY['cc', 'hard_cc', 'magic']::text[],
    'Kurangi durasi crowd control 30% dan tambah magic defense.'),
  ('warrior-boots', 'movement',
    ARRAY['phys_def']::text[],
    ARRAY['physical']::text[],
    'Tambah physical defense awal melawan lane physical/MM.'),
  ('aegis', 'battle_spell',
    ARRAY['anti_burst', 'shield']::text[],
    ARRAY['burst']::text[],
    'Shield instan untuk meredam burst assassin/mage.'),
  ('sprint', 'battle_spell',
    ARRAY['mobility', 'anti_cc']::text[],
    ARRAY['cc']::text[],
    'Kebal slow & lari cepat untuk reposition atau escape.'),
  ('petrify', 'battle_spell',
    ARRAY['cc']::text[],
    ARRAY['dash']::text[],
    'Stun instan area dekat untuk menghentikan hero dash/combo.'),
  ('thunder-belt', 'defense',
    ARRAY['phys_def', 'magic_def', 'sustain']::text[],
    ARRAY['physical', 'magic']::text[],
    'Stack hybrid defense (physical & magic) untuk frontliner/fighter.'),
  ('guardian-helmet', 'defense',
    ARRAY['sustain', 'regen']::text[],
    ARRAY['poke']::text[],
    'Regen HP tinggi di luar kombat untuk menghadapi poke jarak jauh.'),
  ('cursed-helmet', 'defense',
    ARRAY['magic_def']::text[],
    ARRAY['magic']::text[],
    'HP besar + magic defense sekaligus bantu wave clear frontliner.'),
  ('clock-of-destiny', 'magic',
    ARRAY['magic_def', 'phys_def', 'sustain']::text[],
    ARRAY['burst']::text[],
    'Stack hybrid defense & regen saat HP turun untuk mage/fighter.'),
  ('blood-wings', 'magic',
    ARRAY['shield', 'anti_burst']::text[],
    ARRAY['burst']::text[],
    'Shield tebal & movement speed untuk mage bertahan dari burst.'),
  ('genius-wand', 'magic',
    ARRAY['anti_tank']::text[],
    ARRAY['frontliner']::text[],
    'Mengurangi magic defense musuh untuk tim magic.'),
  ('malefic-gun', 'attack',
    ARRAY['anti_tank']::text[],
    ARRAY['frontliner']::text[],
    'Penetrasi physical + jangkauan tambahan melawan tank.')
) AS v(slug, category, tags, triggers, reason_template)
WHERE i.slug = v.slug
  AND COALESCE(cardinality(i.tags), 0) = 0;

UPDATE public.patches
SET last_synced_at = now()
WHERE is_active = true;

COMMIT;

-- Verifikasi akhir
SELECT json_build_object(
  'power_spike_counts', (SELECT json_object_agg(power_spike, cnt) FROM (SELECT power_spike, count(*) AS cnt FROM public.heroes GROUP BY power_spike) t),
  'heroes_with_aliases', (SELECT count(*) FROM public.heroes WHERE COALESCE(cardinality(aliases), 0) > 0),
  'synergy_total', (SELECT count(*) FROM public.hero_matchups WHERE relation_type = 'synergy'),
  'counter_total', (SELECT count(*) FROM public.hero_matchups WHERE relation_type = 'counter'),
  'items_tagged', (SELECT count(*) FROM public.items WHERE COALESCE(cardinality(tags), 0) > 0),
  'last_synced_at', (SELECT last_synced_at FROM public.patches WHERE is_active = true)
) AS verification;
