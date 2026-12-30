-- ============================================================================
-- Aplikasi ML Plus — Batch 9 Comprehensive Data Integrity & Meta Curation (v1.5)
-- Bersifat idempotent & dibungkus transaksi BEGIN ... COMMIT.
--
-- Cakupan:
--   1. Perbaikan tag mekanik wajib (tanpa menghapus tag lama):
--      - moskov & melissa: tambahkan dps (1.40)
--      - Perkaya hero tipis (3 tag) secara konservatif sesuai kit nyata
--        (brody: poke, diggie: early_bully, zhuxin: poke — TANPA anti_dash diggie
--         dan TANPA sustain zhuxin; lunox sudah punya anti_tank).
--   2. Kurasi 6 Battle Spell aktif (mempertahankan category='battle_spell' sesuai
--      skema DB & filter adaptiveBuild.js; execute tanpa triggers=['regen']).
--   3. Tambah kurasi manual hero_matchups untuk 35 hero populer yang sebelumnya
--      memiliki 0 manual matchup (memperhitungkan nerf Masha Patch 2.2.38:
--      Resilience saat Feral dihapus, stun Ult turun 1s -> 0.5s).
--   4. Perbarui patches.last_synced_at = now() untuk auto-refresh IndexedDB cache.
-- ============================================================================

BEGIN;

-- 1. Tag mekanik wajib & pengayaan hero tipis (idempotent ON CONFLICT)
INSERT INTO public.hero_tags (hero_id, tag, weight)
SELECT h.id, v.tag, v.weight
FROM (VALUES
  -- Marksman wajib dps
  ('moskov', 'dps', 1.40),
  ('melissa', 'dps', 1.40),
  -- Pengayaan konservatif sesuai kit nyata (tanpa mengubah/menghapus tag eksisting)
  ('fanny', 'high_mobility', 1.60),
  ('hayabusa', 'split_push', 1.10),
  ('karrie', 'late_scaler', 1.20),
  ('brody', 'poke', 1.00),
  ('clint', 'poke', 1.20),
  ('clint', 'early_bully', 1.10),
  ('natan', 'dps', 1.40),
  ('natan', 'late_scaler', 1.20),
  ('irithel', 'dps', 1.40),
  ('irithel', 'late_scaler', 1.20),
  ('beatrix', 'dps', 1.20),
  ('beatrix', 'late_scaler', 1.00),
  ('novaria', 'poke', 1.40),
  ('lylia', 'poke', 1.10),
  ('lylia', 'early_bully', 1.00),
  ('zhuxin', 'poke', 1.10),
  ('yu-zhong', 'sustain', 1.30),
  ('yu-zhong', 'early_bully', 1.00),
  ('tigreal', 'hard_cc', 1.30),
  ('tigreal', 'aoe_cc', 1.30),
  ('valir', 'poke', 1.20),
  ('valir', 'anti_tank', 1.20),
  ('lunox', 'sustain', 0.90),
  ('diggie', 'early_bully', 0.90)
) AS v(slug, tag, weight)
JOIN public.heroes h ON h.slug = v.slug
ON CONFLICT (hero_id, tag) DO UPDATE
SET weight = EXCLUDED.weight;

-- 2. Kurasi 6 Battle Spell aktif (category='battle_spell' — sesuai DB live & filter kode)
UPDATE public.items
SET category = 'battle_spell',
    tags = ARRAY['sustain'],
    triggers = ARRAY['dps'],
    reason_template = 'Lonjakan Attack Speed & lifesteal singkat untuk marksman/fighter DPS.'
WHERE slug = 'inspire';

UPDATE public.items
SET category = 'battle_spell',
    tags = ARRAY['sustain'],
    triggers = ARRAY[]::text[],
    reason_template = 'Wajib Jungler untuk clear cepat & mengamankan Turtle/Lord.'
WHERE slug = 'retribution';

UPDATE public.items
SET category = 'battle_spell',
    tags = ARRAY['burst'],
    triggers = ARRAY[]::text[],
    reason_template = 'True damage eksekusi untuk pick-off target sekarat/shield.'
WHERE slug = 'execute';

UPDATE public.items
SET category = 'battle_spell',
    tags = ARRAY['anti_dash'],
    triggers = ARRAY['dash'],
    reason_template = 'Dorong mundur dive jarak dekat & eksekusi target sekarat jarak jauh.'
WHERE slug = 'flameshot';

UPDATE public.items
SET category = 'battle_spell',
    tags = ARRAY['sustain'],
    triggers = ARRAY['poke'],
    reason_template = 'Area regen tim untuk menahan poke & teamfight rapat.'
WHERE slug = 'revitalize';

UPDATE public.items
SET category = 'battle_spell',
    tags = ARRAY['sustain'],
    triggers = ARRAY[]::text[],
    reason_template = 'Teleportasi cepat untuk split-push & pertahanan turret.'
WHERE slug = 'arrival';

-- 3. Batch 9 Manual Counter Matchups (35 hero populer eks-0-manual, source='manual')
WITH active_patch AS (
  SELECT id FROM public.patches ORDER BY is_active DESC, release_date DESC NULLS LAST LIMIT 1
)
INSERT INTO public.hero_matchups (patch_id, hero_id, target_hero_id, relation_type, delta_score, reason, source)
SELECT ap.id, h1.id, h2.id, 'counter', v.delta_score, v.reason, 'manual'
FROM (VALUES
  -- Argus (WR tinggi 58% -> counter anti-heal/kite/CC saat Ult)
  ('valir', 'argus', 3.6, 'Pushback & slow menjaga jarak selama ultimate Immortal Argus aktif'),
  ('diggie', 'argus', 3.0, 'Sustain & pelepas CC membantu tim kabur sampai Immortality habis'),
  ('baxia', 'argus', 3.1, 'Anti-heal pasif memperkecil pemulihan HP Argus di akhir ultimate'),
  ('khufra', 'argus', 3.1, 'CC berlapis membuang durasi 4 detik Immortality Argus'),
  -- Alice (counter anti-heal & true damage/anti-dash)
  ('baxia', 'alice', 3.8, 'Anti-heal bawaan memotong drastis regen darah ultimate Alice'),
  ('karrie', 'alice', 3.4, 'True damage %HP menembus durabilitas Alice di late game'),
  ('lunox', 'alice', 3.2, 'Burst Chaos %HP memaksa Alice keluar dari kerumunan war'),
  -- Masha (Patch 2.2.38 nerf: Resilience saat Feral dihapus, stun Ult 1s -> 0.5s)
  ('valir', 'masha', 3.7, 'Tanpa Resilience Feral (2.2.38), Masha mudah dikite & di-pushback Valir'),
  ('khufra', 'masha', 3.5, 'Stun Ult singkat (0.5s) & tanpa Resilience membuat Masha rentan rantai CC'),
  ('baxia', 'masha', 3.2, 'Anti-heal menekan pemulihan bar HP Masha saat duel panjang'),
  ('karrie', 'masha', 3.6, 'True damage %HP cepat menguras seluruh bar HP Masha'),
  -- Lesley / Granger / Brody / Beatrix / Clint / Natan / Layla / Kimmy (Gold Lane)
  ('belerick', 'lesley', 2.9, 'Ketebalan HP menahan poke crit & memaksa Lesley reposisi'),
  ('saber', 'lesley', 3.5, 'Burst lock cepat mengeksekusi Lesley sebelum sempat kamuflase jauh'),
  ('fanny', 'lesley', 3.4, 'Mobilitas kabel tinggi langsung menembus posisi belakang Lesley'),
  ('ling', 'lesley', 3.4, 'Masuk dari tembok untuk mengunci Lesley tanpa memberi ruang poke'),
  ('khufra', 'granger', 3.2, 'Memutus ritme dash Rhapsody & menekan rotasi early Granger'),
  ('franco', 'granger', 3.2, 'Suppression menghentikan total burst Rhapsody & ultimate Granger'),
  ('fanny', 'granger', 3.4, 'Tekanan jungle cepat menghukum Granger sebelum scaling item'),
  ('belerick', 'natan', 3.5, 'Attack speed tinggi Natan memicu rentetan pantulan duri Belerick'),
  ('minsitthar', 'clint', 3.1, 'Menutup dash Trapping Recoil Clint di zona teamfight'),
  ('phoveus', 'clint', 3.0, 'Memanfaatkan dash mundur Clint untuk memicu lompatan pasif'),
  ('khufra', 'brody', 3.0, 'Mengganggu mobilitas & wind-up basic attack berat Brody'),
  ('fanny', 'layla', 4.0, 'Layla tanpa escape instan sangat empuk oleh dive cepat Fanny'),
  ('ling', 'layla', 3.8, 'Akses mudah ke backline melumpuhkan Layla di mid–late game'),
  ('khufra', 'beatrix', 3.0, 'Memutus dash reload Beatrix saat war jarak dekat'),
  ('belerick', 'beatrix', 3.0, 'Menahan output DPS SMG/Nibiru dengan pantulan pasif'),
  ('belerick', 'kimmy', 3.4, 'Tembakan berkelanjutan Kimmy memicu pasif duri terus-menerus'),
  -- Karina / Yi Sun-Shin / Aulus / Helcurt / Hanzo / Aamon / Harley / Yin / Julian / Gusion (Jungle)
  ('valir', 'karina', 3.3, 'Pushback & anti-dive memutus reset kombo Karina'),
  ('baxia', 'karina', 3.1, 'Ketebalan magic & anti-heal menahan tempo burst Karina'),
  ('khufra', 'karina', 3.0, 'CC menghentikan Karina sebelum mengeliminasi target rendah'),
  ('fanny', 'yi-sun-shin', 3.4, 'Tempo invasi & burst early menekan farm Yi Sun-Shin'),
  ('khufra', 'gusion', 3.6, 'Bouncing Ball memutus dash balik Shadowblade Gusion'),
  ('minsitthar', 'gusion', 3.7, 'Grounded area mengunci total kombo dagger dash Gusion'),
  ('franco', 'gusion', 3.3, 'Suppression menghentikan Gusion di tengah eksekusi kombo'),
  ('khufra', 'harley', 3.3, 'Memutus escape topi Space Escape Harley saat gank'),
  ('franco', 'harley', 3.2, 'Lock suppression mengakhiri Harley sebelum sempat kembali ke topi'),
  ('ling', 'hanzo', 3.8, 'Cepat menyusup ke tubuh asli Hanzo yang rentan di belakang'),
  ('fanny', 'hanzo', 3.9, 'Mobilitas kabel langsung memburu tubuh asli Hanzo'),
  ('diggie', 'helcurt', 3.3, 'Purify tim & vision membantu menahan burst silence Helcurt'),
  ('baxia', 'julian', 3.3, 'Anti-heal menekan sustain enhanced skill Julian'),
  ('minsitthar', 'julian', 3.3, 'Menghambat dash kombo enhanced Julian saat teamfight'),
  ('khufra', 'aamon', 3.0, 'Mengganggu mobilitas & burst jarak dekat Aamon'),
  ('valir', 'aulus', 3.4, 'Menjaga jarak & membakar HP Aulus sebelum sempat mengayun penuh'),
  ('diggie', 'yin', 3.2, 'Purify cepat mempersulit Yin menarik target ke domain'),
  ('valir', 'yin', 3.2, 'Pushback & purify bawaan mematahkan inisiasi My Turn Yin'),
  -- EXP Lane: Lapu-Lapu, Dyrroth, Hilda, Silvanna, Aldous, Zilong, Martis
  ('esmeralda', 'lapu-lapu', 3.2, 'Menyerap shield pasif & ultimate Lapu-Lapu saat duel'),
  ('baxia', 'lapu-lapu', 3.0, 'Menekan spell vamp Lapu-Lapu di teamfight mid–late'),
  ('baxia', 'dyrroth', 3.2, 'Memotong sustain pasif Dyrroth agar kalah duel panjang'),
  ('valir', 'dyrroth', 3.2, 'Slow & pushback menahan penetrasi armor jarak dekat Dyrroth'),
  ('baxia', 'hilda', 3.4, 'Anti-heal membatasi regen rumput Hilda secara drastis'),
  ('valir', 'hilda', 3.2, 'Mengganggu tekanan lari early Hilda ke jungle sendiri'),
  ('diggie', 'silvanna', 3.6, 'Time Journey memutus kunci ultimate Imperial Justice Silvanna'),
  ('franco', 'aldous', 3.6, 'Suppression menghentikan dive & burst stack Aldous'),
  ('minsitthar', 'aldous', 3.3, 'Mengunci pergerakan Aldous setelah mendarat dengan ultimate'),
  ('belerick', 'zilong', 3.6, 'Basic attack cepat Zilong langsung terpental pasif duri'),
  ('khufra', 'martis', 3.1, 'Menahan momentum reset Martis setelah Mortal Coil selesai'),
  -- Mid Lane & Roam: Selena, Novaria, Nana, Aurora, Cyclops, Lylia, Rafaela
  ('diggie', 'selena', 3.8, 'Time Journey membatalkan stun jarak jauh panah Selena'),
  ('diggie', 'aurora', 3.6, 'Melepas freeze area Aurora agar carry tetap bebas bergerak'),
  ('fanny', 'novaria', 3.4, 'Menembus jarak tembak jauh Novaria dengan cepat'),
  ('ling', 'novaria', 3.3, 'Melompati tembok untuk mengeliminasi Novaria di backline'),
  ('fanny', 'nana', 3.3, 'Cepat memicu pasif Molina lalu mengejar sebelum kembali aman'),
  ('baxia', 'rafaela', 3.2, 'Anti-heal bawaan memperkecil efek heal & speed Rafaela'),
  ('minsitthar', 'cyclops', 3.0, 'Menahan kite cepat Cyclops di jarak dekat'),
  ('valir', 'lylia', 3.0, 'Mengganggu tekanan lane awal & memaksa Black Shoes keluar lebih cepat')
) AS v(h1_slug, h2_slug, delta_score, reason)
CROSS JOIN active_patch ap
JOIN public.heroes h1 ON h1.slug = v.h1_slug
JOIN public.heroes h2 ON h2.slug = v.h2_slug
ON CONFLICT (patch_id, hero_id, target_hero_id, relation_type, source) DO UPDATE
SET delta_score = EXCLUDED.delta_score,
    reason = EXCLUDED.reason;

-- 4. Batch 9 Manual Synergy Matchups (source='manual')
WITH active_patch AS (
  SELECT id FROM public.patches ORDER BY is_active DESC, release_date DESC NULLS LAST LIMIT 1
)
INSERT INTO public.hero_matchups (patch_id, hero_id, target_hero_id, relation_type, delta_score, reason, source)
SELECT ap.id, h1.id, h2.id, 'synergy', v.delta_score, v.reason, 'manual'
FROM (VALUES
  ('rafaela', 'argus', 3.3, 'Speed & heal memperpanjang tekanan push serta chase Argus'),
  ('rafaela', 'aulus', 3.4, 'Movement speed & slow membantu Aulus mengejar target di late game'),
  ('rafaela', 'masha', 3.2, 'Tambahan speed membantu rotasi objektif & chase pasca-nerf 2.2.38'),
  ('rafaela', 'alice', 3.4, 'Sustain & speed memudahkan Alice menempel di tengah war'),
  ('angela', 'alice', 3.6, 'Shield & slow Heartguard membuat dive sustain Alice sangat tangguh'),
  ('angela', 'martis', 3.5, 'Memperkuat snowball reset ultimate Martis di early–mid'),
  ('angela', 'julian', 3.4, 'Dukungan global memperkuat burst & sustain kombo Julian'),
  ('angela', 'masha', 3.2, 'Shield tambahan menutup hilangnya Resilience Feral di 2.2.38'),
  ('angela', 'aldous', 3.6, 'Kombo global Heartguard + Contract: Chase Force untuk pick-off instan'),
  ('angela', 'helcurt', 3.4, 'Shield & speed global menjamin eksekusi saat Dark Night Falls'),
  ('angela', 'aulus', 3.4, 'Membantu Aulus bertahan saat scaling hingga late game'),
  ('tigreal', 'aurora', 3.5, 'Set-up CC area menjamin freeze & burst ultimate Aurora mendarat penuh'),
  ('tigreal', 'lylia', 3.3, 'Menahan musuh di zona stack Shadow Energy Lylia'),
  ('tigreal', 'nana', 3.2, 'Set-up Implemen memudahkan Molina Blitz & ultimate Nana mengenai banyak hero'),
  ('atlas', 'aurora', 3.6, 'Fatal Links mengumpulkan musuh untuk kombo freeze area Aurora'),
  ('atlas', 'lylia', 3.3, 'Lockdown area memaksimalkan ledakan berantai Gloom Lylia'),
  ('franco', 'selena', 3.5, 'Hook atau suppression memudahkan panah panjang Selena tepat sasaran'),
  ('franco', 'novaria', 3.2, 'Vision & poke Novaria membuka peluang hook akurat Franco'),
  ('diggie', 'layla', 3.4, 'Time Journey melindungi Layla yang minim escape dari combo CC'),
  ('diggie', 'natan', 3.3, 'Menjaga Natan bebas menembak DPS saat teamfight'),
  ('diggie', 'beatrix', 3.2, 'Memberi ruang posisi aman bagi eksekusi senjata Beatrix'),
  ('diggie', 'kimmy', 3.2, 'Melindungi mobilitas & DPS jarak menengah Kimmy'),
  ('diggie', 'yi-sun-shin', 3.2, 'Memastikan rotasi & ultimate Yi Sun-Shin tidak terputus CC'),
  ('marcel', 'granger', 3.3, 'Peel & CC area menjaga Granger aman mengeksekusi Rhapsody'),
  ('marcel', 'brody', 3.4, 'Lockdown area membuka ruang stack Abyss Mark Brody'),
  ('marcel', 'clint', 3.3, 'Menahan dive agar poke pasif Double Draw Clint maksimal'),
  ('marcel', 'lesley', 3.4, 'Perlindungan kuat membantu Lesley scaling hingga item crit jadi'),
  ('estes', 'alice', 3.5, 'Kombinasi heal konstan & drain ultimate Alice sangat sulit dihentikan'),
  ('estes', 'lapu-lapu', 3.4, 'Menjaga durabilitas Lapu-Lapu selama mode Heavy Sword'),
  ('floryn', 'alice', 3.4, 'Heal global memperkuat daya tahan Alice saat dive'),
  ('floryn', 'dyrroth', 3.2, 'Membantu sustain Dyrroth saat skirmish panjang'),
  ('kaja', 'selena', 3.2, 'Pick-off cepat berpadu dengan follow-up stun Selena'),
  ('faramis', 'silvanna', 3.2, 'Asuransi Cult Altar saat Silvanna mengunci target di tengah war'),
  ('faramis', 'yin', 3.0, 'Membantu tim bertahan sebelum Yin keluar dari duel domain')
) AS v(h1_slug, h2_slug, delta_score, reason)
CROSS JOIN active_patch ap
JOIN public.heroes h1 ON h1.slug = v.h1_slug
JOIN public.heroes h2 ON h2.slug = v.h2_slug
ON CONFLICT (patch_id, hero_id, target_hero_id, relation_type, source) DO UPDATE
SET delta_score = EXCLUDED.delta_score,
    reason = EXCLUDED.reason;

-- 5. Refresh patches.last_synced_at agar smart cache IndexedDB otomatis refresh
UPDATE public.patches
SET last_synced_at = now()
WHERE id = (SELECT id FROM public.patches ORDER BY is_active DESC, release_date DESC NULLS LAST LIMIT 1);

COMMIT;
