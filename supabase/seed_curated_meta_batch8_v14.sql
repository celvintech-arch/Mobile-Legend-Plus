-- ============================================================================
-- Aplikasi ML Plus — Batch 8 Curated Meta & Per-Hero Intelligence (v1.4)
-- Bersifat idempotent (aman dijalankan ulang).
--
-- Cakupan:
--   1. Kurasi 5 base boots yang masih category='defense' & tags kosong:
--      arcane-boots, swift-boots, rapid-boots, magic-boots, demon-boots
--      (tanpa menimpa tough-boots & warrior-boots yang sudah terkurasi).
--   2. Lengkapi tag Kaja pasca-revamp (tanpa suppression): anti_dash, initiator, burst.
--   3. Tambah kurasi manual hero_matchups (counter & synergy) untuk top meta
--      belum terkurasi (Hirara, Marcel, Belerick, Sun, Obsidia, Dori, Lukas,
--      Gloo, Kalea, Guinevere, Freya, Lesley, Bruno, Suyou, Zetian, Sora).
--   4. Perbarui patches.last_synced_at agar smart cache IndexedDB otomatis refresh.
-- ============================================================================

-- 1. Kurasi 5 base boots -> category='movement'
UPDATE public.items
SET category = 'movement',
    tags = ARRAY['anti_tank'],
    triggers = ARRAY['frontliner'],
    reason_template = 'Magic Penetration early untuk memperbesar burst skill mage.'
WHERE slug = 'arcane-boots';

UPDATE public.items
SET category = 'movement',
    tags = ARRAY['sustain'],
    triggers = ARRAY['dps'],
    reason_template = 'Tambahan Attack Speed untuk farming & DPS basic attack lebih cepat.'
WHERE slug = 'swift-boots';

UPDATE public.items
SET category = 'movement',
    tags = ARRAY['sustain'],
    triggers = ARRAY['poke'],
    reason_template = 'Kecepatan gerak & ketahanan slow untuk rotasi cepat antar-lane.'
WHERE slug = 'rapid-boots';

UPDATE public.items
SET category = 'movement',
    tags = ARRAY['ult_cdr'],
    triggers = ARRAY[]::text[],
    reason_template = 'Cooldown Reduction untuk rotasi skill & ultimate lebih sering.'
WHERE slug = 'magic-boots';

UPDATE public.items
SET category = 'movement',
    tags = ARRAY['sustain'],
    triggers = ARRAY['poke'],
    reason_template = 'Regen Mana berkelanjutan untuk hero spam skill di lane.'
WHERE slug = 'demon-boots';

-- 2. Lengkapi tag Kaja pasca-revamp (tetap tanpa suppression)
INSERT INTO public.hero_tags (hero_id, tag, weight)
SELECT h.id, v.tag, v.weight
FROM (VALUES
  ('kaja', 'anti_dash', 1.10),
  ('kaja', 'initiator', 1.10),
  ('kaja', 'burst', 0.90)
) AS v(slug, tag, weight)
JOIN public.heroes h ON h.slug = v.slug
ON CONFLICT (hero_id, tag) DO UPDATE
SET weight = EXCLUDED.weight;

-- 3. Batch 8 Manual Counter Matchups (source='manual')
WITH active_patch AS (
  SELECT id FROM public.patches ORDER BY is_active DESC, release_date DESC NULLS LAST LIMIT 1
)
INSERT INTO public.hero_matchups (patch_id, hero_id, target_hero_id, relation_type, delta_score, reason, source)
SELECT ap.id, h1.id, h2.id, 'counter', v.delta_score, v.reason, 'manual'
FROM (VALUES
  -- Belerick vs basic-attack / attack-speed marksman
  ('belerick', 'miya', 3.8, 'Pasif duri memantulkan damage tinggi tiap kali Miya menembak cepat'),
  ('belerick', 'claude', 3.6, 'Ultimate Claude memicu rentetan duri Belerick'),
  ('belerick', 'moskov', 3.5, 'Basic attack cepat Moskov memakan pantulan pasif Belerick'),
  ('belerick', 'melissa', 3.4, 'Boneka & attack speed Melissa terus memicu pasif Belerick'),
  ('belerick', 'bruno', 2.8, 'Menekan tempo DPS jarak menengah Bruno di teamfight'),
  -- Vexana / Faramis vs clone & Gloo
  ('vexana', 'gloo', 4.0, 'Pasif ledakan Vexana memicu reaksi berantai dari tubuh kecil Gloo'),
  ('faramis', 'gloo', 4.2, 'Skill 2 Faramis memantul keras ke pecahan Gloo untuk burst & stack instan'),
  ('vexana', 'sun', 3.6, 'Ledakan pasif saat klon Sun tumbang merusak Sun asli'),
  -- Cleave / sustain vs Sun clones
  ('xborg', 'sun', 3.3, 'True damage area & spell vamp mudah membersihkan klon Sun'),
  ('yu-zhong', 'sun', 3.2, 'Sha Residue aktif cepat ke klon untuk sustain tinggi di lane'),
  ('alpha', 'sun', 3.0, 'Beta true damage area menyapu klon Sun sekaligus mengembalikan HP'),
  ('baxia', 'sun', 3.0, 'Anti-heal bawaan & rotasi area menekan klon & lifesteal Sun'),
  -- Anti-heal Baxia tambahan
  ('baxia', 'alpha', 3.2, 'Memotong spell vamp true damage Alpha sejak early'),
  ('baxia', 'thamuz', 3.4, 'Menekan regenerasi ultimate Thamuz secara konsisten'),
  ('baxia', 'gatotkaca', 2.8, 'Memperkecil sustain pasif Gatotkaca saat duel panjang'),
  -- Anti-dash vs meta baru & assassin/fighter lincah
  ('khufra', 'guinevere', 3.8, 'Bola Khufra memutus lompatan Skill 2 Guinevere di udara'),
  ('khufra', 'hirara', 3.6, 'Bouncing Ball mengganggu mobilitas & dive cepat Hirara'),
  ('khufra', 'suyou', 3.2, 'Memutus dash masuk Suyou & menahan tempo gank'),
  ('khufra', 'harith', 3.5, 'Menghentikan spam dash Chrono Dash Harith di area war'),
  ('minsitthar', 'guinevere', 3.6, 'Ultimate grounded menutup lompatan & combo knock-up Guinevere'),
  ('minsitthar', 'hirara', 3.8, 'Grounded area mengunci penuh mobilitas dive Hirara'),
  ('minsitthar', 'freya', 3.3, 'Menutup lompatan berulang Freya saat teamfight'),
  ('minsitthar', 'harith', 3.8, 'Menghentikan total dash Chrono Dash Harith'),
  ('minsitthar', 'paquito', 3.2, 'Menghambat rangkaian dash kombo Paquito'),
  ('minsitthar', 'chou', 3.2, 'Mengunci dash Skill 1/2 Chou di zona ultimate'),
  ('phoveus', 'guinevere', 3.3, 'Memanfaatkan dash/knock-up Guinevere untuk reset pasif'),
  ('phoveus', 'harith', 3.5, 'Tiap dash Harith membuka lompatan gratis bagi Phoveus'),
  ('phoveus', 'hirara', 3.2, 'Dash agresif Hirara memicu cooldown reset pasif Phoveus'),
  ('phoveus', 'suyou', 3.0, 'Mobilitas dash Suyou mempercepat aktivasi lompatan Phoveus'),
  ('phoveus', 'obsidia', 2.9, 'Menghukum perpindahan cepat Obsidia di late game'),
  -- Suppression / Anti-dash pick-off
  ('franco', 'hirara', 3.5, 'Suppression mutlak menghentikan dive & burst cepat Hirara'),
  ('franco', 'suyou', 3.2, 'Kunci suppression memutus kombo skill Suyou'),
  ('franco', 'guinevere', 3.2, 'Suppression tidak bisa dihindari saat Guinevere melompat masuk'),
  ('obsidia', 'fanny', 3.2, 'Tether anti-dash membatasi lintasan kabel Fanny'),
  ('obsidia', 'ling', 3.1, 'Menahan mobilitas Ling saat turun dari tembok'),
  ('obsidia', 'hirara', 3.0, 'Mengurangi ruang kabur dive cepat Hirara'),
  -- Anti-tank & pushback vs Tank/Fighter tebal
  ('karrie', 'belerick', 3.8, 'True damage %HP menembus HP tebal Belerick dengan cepat'),
  ('karrie', 'hylos', 4.0, 'HP besar Hylos sangat rentan terhadap pasif %HP Karrie'),
  ('karrie', 'gatotkaca', 3.3, 'Menembus Physical Defense tinggi dari pasif Gatotkaca'),
  ('karrie', 'gloo', 3.5, 'Cepat melelehkan ketebalan Gloo saat split maupun nempel'),
  ('lunox', 'belerick', 3.4, 'Chaos burst berbasis %HP melelehkan Belerick'),
  ('lunox', 'hylos', 3.6, 'Mengubah HP besar Hylos menjadi target empuk Chaos Assault'),
  ('lunox', 'gloo', 3.3, 'Burst magic berkelanjutan efektif memaksa Gloo mundur'),
  ('valir', 'belerick', 3.3, 'Pushback & burn %HP menjauhkan Belerick dari backline'),
  ('valir', 'gloo', 3.4, 'Purify bawaan & pushback merusak inisiasi tempel Gloo'),
  ('valir', 'lukas', 3.1, 'Mendorong mundur transformasi & dive melee Lukas'),
  ('valir', 'gatotkaca', 3.0, 'Burn %HP dan knockback menahan inisiasi jarak dekat'),
  ('valir', 'freya', 3.0, 'Pushback memutus jangkauan serangan dekat Freya'),
  -- Anti-shield & Anti-CC
  ('esmeralda', 'freya', 3.5, 'Menyerap shield Freya sehingga durabilitas duelnya turun drastis'),
  ('esmeralda', 'xborg', 3.2, 'Menghancurkan tempo regen Firaga Armor saat laning'),
  ('diggie', 'guinevere', 4.0, 'Time Journey membatalkan kombo knock-up Guinevere satu tim'),
  ('diggie', 'gloo', 3.2, 'Melepas CC Gloo & melindungi backline dari tarikan')
) AS v(h1_slug, h2_slug, delta_score, reason)
CROSS JOIN active_patch ap
JOIN public.heroes h1 ON h1.slug = v.h1_slug
JOIN public.heroes h2 ON h2.slug = v.h2_slug
ON CONFLICT (patch_id, hero_id, target_hero_id, relation_type, source) DO UPDATE
SET delta_score = EXCLUDED.delta_score,
    reason = EXCLUDED.reason;

-- 4. Batch 8 Manual Synergy Matchups (source='manual')
WITH active_patch AS (
  SELECT id FROM public.patches ORDER BY is_active DESC, release_date DESC NULLS LAST LIMIT 1
)
INSERT INTO public.hero_matchups (patch_id, hero_id, target_hero_id, relation_type, delta_score, reason, source)
SELECT ap.id, h1.id, h2.id, 'synergy', v.delta_score, v.reason, 'manual'
FROM (VALUES
  -- Marcel synergy (protect & setup AoE CC)
  ('marcel', 'karrie', 3.5, 'CC area & perlindungan Marcel memberi ruang bebas DPS Karrie'),
  ('marcel', 'obsidia', 3.4, 'Menjaga Obsidia aman di early–mid hingga scaling late'),
  ('marcel', 'claude', 3.4, 'Setup AoE CC membuka momentum masuk Blazing Duet'),
  ('marcel', 'bruno', 3.5, 'Peel kuat membuat Bruno agresif menendang di jarak menengah'),
  ('marcel', 'dori', 3.6, 'CC area Marcel memudahkan burst kombo Dori mendarat penuh'),
  ('marcel', 'zetian', 3.5, 'Lockdown area bersinergi dengan follow-up poke/burst Zetian'),
  -- Dori & Zetian synergy (setup -> AoE burst)
  ('dori', 'tigreal', 3.5, 'Implemen CC Tigreal membuka target empuk burst area Dori'),
  ('dori', 'atlas', 3.6, 'Fatal Links Atlas memaksimalkan jangkauan skill area Dori'),
  ('dori', 'khufra', 3.3, 'Tyrant Revenge mengumpulkan musuh untuk kombo Dori'),
  ('zetian', 'tigreal', 3.4, 'Set-up Tigreal memudahkan serangan area Zetian'),
  ('zetian', 'atlas', 3.5, 'Kombo Fatal Links menjamin follow-up maksimal dari Zetian'),
  ('zetian', 'khufra', 3.2, 'CC berlapis membuka celah poke & zone control Zetian'),
  -- Kalea synergy
  ('kalea', 'xavier', 3.4, 'Pick-off & sustain Kalea mengamankan lini depan Xavier'),
  ('kalea', 'dori', 3.3, 'Crowd control Kalea mempermudah eksekusi skill Dori'),
  ('kalea', 'zetian', 3.2, 'Menahan dive musuh sambil menjaga tempo rotasi mid'),
  ('kalea', 'bruno', 3.3, 'Melindungi & menyembuhkan Bruno saat skirmish sungai'),
  -- Angela & Dive meta baru
  ('angela', 'lukas', 3.6, 'Heartguard memperkuat transformasi dive frontline Lukas'),
  ('angela', 'hirara', 3.5, 'Shield & slow Angela membuat dive assassin Hirara makin aman'),
  ('angela', 'suyou', 3.4, 'Dukungan global memperkuat rotasi cepat & skirmish Suyou'),
  ('angela', 'freya', 3.3, 'Membantu Freya bertahan di tengah kerumunan saat lompat masuk'),
  ('angela', 'sora', 3.3, 'Menunjang kombo pick-off & mobilitas Sora'),
  -- Faramis / Floryn / Estes + Frontline
  ('faramis', 'gloo', 3.5, 'Cult Altar membuat inisiasi Gloo sangat sulit dihukum'),
  ('faramis', 'belerick', 3.4, 'Memperpanjang durasi Belerick memantulkan damage di war'),
  ('faramis', 'lukas', 3.5, 'Asuransi revive untuk gaya main all-in Lukas'),
  ('faramis', 'freya', 3.3, 'Memberi kesempatan kedua saat Freya menyelam backline'),
  ('floryn', 'lukas', 3.4, 'Global heal & bunga mempertebal ketahanan Lukas saat war'),
  ('floryn', 'gatotkaca', 3.3, 'Heal global menjaga HP Gatotkaca tetap optimal di zona pasif'),
  ('floryn', 'sun', 3.0, 'Membantu sustain Sun saat objektif & teamfight'),
  ('estes', 'lukas', 3.4, 'Sustain konstan membuat frontline Lukas hampir tak tumbang'),
  ('estes', 'gatotkaca', 3.3, 'Kombinasi heal & defense tinggi cocok untuk war rapat')
) AS v(h1_slug, h2_slug, delta_score, reason)
CROSS JOIN active_patch ap
JOIN public.heroes h1 ON h1.slug = v.h1_slug
JOIN public.heroes h2 ON h2.slug = v.h2_slug
ON CONFLICT (patch_id, hero_id, target_hero_id, relation_type, source) DO UPDATE
SET delta_score = EXCLUDED.delta_score,
    reason = EXCLUDED.reason;

-- 5. Refresh patches.last_synced_at agar frontend cache IndexedDB otomatis menarik data terbaru
UPDATE public.patches
SET last_synced_at = now()
WHERE id = (SELECT id FROM public.patches ORDER BY is_active DESC, release_date DESC NULLS LAST LIMIT 1);
