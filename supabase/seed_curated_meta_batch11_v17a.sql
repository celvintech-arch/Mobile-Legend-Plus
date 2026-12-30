-- ============================================================================
-- Aplikasi ML Plus — Batch 11 Data Precision (v1.7a)
-- Bersifat idempotent & dibungkus transaksi BEGIN ... COMMIT.
--
-- Cakupan:
--   1. Selesaikan 5 konflik lintas-batch (manual counter vs reverse stats):
--      - Hapus manual: belerick->lesley, khufra->martis, diggie->helcurt,
--        diggie->yin, belerick->beatrix (khusus source='manual').
--      - Tambahkan lesley->belerick (manual counter, 3.00) sesuai true damage crit.
--   2. Tambah 63 matchup manual OUTGOING (60 counter + 3 synergy) untuk
--      Top 20 hero meta yang sebelumnya 0 manual keluar (Patch 2.2.38,
--      termasuk nerf Masha: Resilience Feral dihapus & stun Ult 1s->0.5s).
--      0 kontradiksi manual vs manual & 0 konflik manual vs reverse stats.
--   3. Perkaya hero_tags secara konservatif (tanpa menghapus tag lama):
--      - anti_tank untuk hero true damage: balmond, martis, thamuz
--      - angela: sustain:1.10, nolan: early_bully:1.20
--   4. Kurasi 12 item Tier-3 aktif dengan category yang benar (tahan 26 emblem).
--   5. Perbarui patches.last_synced_at = now() untuk auto-refresh IndexedDB cache.
-- ============================================================================

BEGIN;

-- 1. Hapus 5 baris manual lama yang bentrok terbalik dengan stats counter
DELETE FROM public.hero_matchups m
USING public.patches p, public.heroes sh, public.heroes th
WHERE m.patch_id = p.id
  AND p.id = (SELECT id FROM public.patches ORDER BY is_active DESC, release_date DESC NULLS LAST LIMIT 1)
  AND m.hero_id = sh.id
  AND m.target_hero_id = th.id
  AND m.source = 'manual'
  AND m.relation_type = 'counter'
  AND (sh.slug, th.slug) IN (
    ('belerick', 'lesley'),
    ('khufra', 'martis'),
    ('diggie', 'helcurt'),
    ('diggie', 'yin'),
    ('belerick', 'beatrix')
  );

-- 2. Tambah matchup manual outgoing untuk Top 20 hero meta (termasuk lesley -> belerick)
WITH active_patch AS (
  SELECT id
  FROM public.patches
  ORDER BY is_active DESC, release_date DESC NULLS LAST
  LIMIT 1
),
v(hero_slug, target_slug, relation_type, delta_score, reason) AS (
  VALUES
    -- alice
    ('alice', 'gloo', 'counter', 3.40, 'Blood Ode menyerap HP dari tiap pecahan klon Gloo secara terus-menerus.'),
    ('alice', 'barats', 'counter', 3.30, 'Mobilitas blink & sustain AoE mengikis Dino yang lambat di teamfight panjang.'),
    ('alice', 'tigreal', 'counter', 3.20, 'Tahan inisiasi tank & memanen regen dari garis depan rapat.'),

    -- argus
    ('argus', 'karrie', 'counter', 3.10, 'Eternal Evil kebal mati mematahkan burst DPS %HP & mengejar MM tipis.'),
    ('argus', 'lunox', 'counter', 2.90, 'Imunitas kematian meniadakan burst Chaos & memaksa Lunox mundur.'),
    ('argus', 'guinevere', 'counter', 2.90, 'Ult membersihkan CC knockup Guinevere lalu membalas duel.'),

    -- badang
    ('badang', 'fanny', 'counter', 3.20, 'Fist Break & tembok langsung menghentikan kabel & melumpuhkan Fanny.'),
    ('badang', 'sun', 'counter', 3.00, 'Chain stun area & Ult melumat seluruh klon Sun sekaligus.'),
    ('badang', 'joy', 'counter', 2.90, 'Stun dinding & shield memutus ritme dash Joy sebelum stack penuh.'),

    -- bruno
    ('bruno', 'ling', 'counter', 3.20, 'Burst crit early & knockback Slide menyulitkan Ling di skirmish awal.'),
    ('bruno', 'wanwan', 'counter', 3.10, 'Tekanan bola crit early mendominasi lane sebelum Wanwan scaling.'),
    ('bruno', 'masha', 'counter', 3.10, 'Crit burst menumbangkan bar HP Masha pasca-nerf Resilience Patch 2.2.38.'),

    -- eudora
    ('eudora', 'zilong', 'counter', 3.00, 'Target stun & burst instan mengeksekusi Zilong yang masuk garis belakang.'),
    ('eudora', 'helcurt', 'counter', 2.90, 'Lock-on stun cepat menghukum assassin tipis saat keluar dari darkness.'),
    ('eudora', 'natalia', 'counter', 2.90, 'Stun & burst instan menghabisi Natalia begitu terdeteksi di dekat core.'),

    -- freya
    ('freya', 'masha', 'counter', 3.80, 'DPS shield terus-menerus unggul atas Masha pasca-nerf stun & Resilience 2.2.38.'),
    ('freya', 'yve', 'counter', 3.10, 'Loncatan cepat menembus zona backline & menghajar mage tanpa dash.'),
    ('freya', 'ling', 'counter', 3.00, 'Shield tebal & duel jarak dekat menekan burst Ling saat kontes objektif.'),

    -- gloo
    ('gloo', 'aamon', 'counter', 3.60, 'Tether & Split menempel kuat sehingga kamuflase Aamon gagal kabur.'),
    ('gloo', 'johnson', 'counter', 3.30, 'Sticky zone & CC memutus lanjutan kombo tabrak Johnson.'),
    ('gloo', 'lesley', 'counter', 3.00, 'Menempel langsung lewat Ult memaksa Lesley keluar dari jarak tembak aman.'),

    -- guinevere
    ('guinevere', 'esmeralda', 'counter', 3.00, 'Burst magic knockup mengunci & menguras HP sebelum shield bertumpuk.'),
    ('guinevere', 'alpha', 'counter', 2.90, 'Combo knockup cepat & dash keluar menghukum skill arah lurus Alpha.'),
    ('guinevere', 'hilda', 'counter', 2.90, 'I-frame & burst magic melampaui duel awal bila knockup tepat.'),

    -- hirara
    ('hirara', 'yin', 'counter', 3.20, 'Mobilitas tinggi & burst cepat menyulitkan Yin mengunci target di domain.'),
    ('hirara', 'karina', 'counter', 3.10, 'Tekanan rotasi & outplay dash unggul di skirmish jungle awal-mid.'),
    ('hirara', 'sun', 'counter', 3.00, 'Burst & mobilitas area mengeliminasi Sun asli sebelum late game.'),
    ('hirara', 'angela', 'synergy', 3.40, 'Shield & speed Heartguard menggandakan keselamatan dive snowball Hirara.'),

    -- karina
    ('karina', 'natalia', 'counter', 3.80, 'Dance of Blades memblokir basic attack Natalia & membalikkan burst.'),
    ('karina', 'kimmy', 'counter', 3.20, 'Imunitas basic attack meredam tembakan Kimmy sambil mengejar dengan true damage.'),
    ('karina', 'ling', 'counter', 3.00, 'Dance of Blades menahan serangan dasar & pasif true damage mengeksekusi Ling.'),

    -- lesley (termasuk koreksi balik #4: lesley -> belerick)
    ('lesley', 'belerick', 'counter', 3.00, 'True damage crit jarak jauh menembus armor & jarang memicu pantulan pasif Belerick.'),
    ('lesley', 'claude', 'counter', 3.20, 'Poke crit jarak jauh & kamuflase menekan lane Claude sebelum DHS jadi.'),
    ('lesley', 'gatotkaca', 'counter', 3.10, 'True damage pasif mengabaikan tumpukan Physical Defense pasif Gatotkaca.'),

    -- lukas
    ('lukas', 'ling', 'counter', 3.10, 'Sustain & CC area mode Sacred Beast mengunci ruang gerak Ling.'),
    ('lukas', 'natalia', 'counter', 2.90, 'Badan tebal & AoE mengganggu eksekusi pick-off Natalia.'),
    ('lukas', 'arlott', 'counter', 2.90, 'Burst & daya tahan mid-game unggul saat beradu teamfight.'),

    -- masha (sesuai identitas Patch 2.2.38 pasca-nerf Resilience & stun Ult 0.5s)
    ('masha', 'cici', 'counter', 3.30, 'Burst 3-bar HP mengejar & menumbangkan Cici dalam trade cepat (tetap waspada stun 0.5s 2.2.38).'),
    ('masha', 'guinevere', 'counter', 3.00, 'HP berlapis bertahan dari combo knockup tunggal lalu membalas dengan burst.'),
    ('masha', 'eudora', 'counter', 2.90, 'Banyak bar HP memaksa Eudora membuang full combo tanpa langsung mengeliminasi.'),

    -- minotaur
    ('minotaur', 'cyclops', 'counter', 3.10, 'Heal tim & knockdown Minoan Fury menahan DPS berkelanjutan Cyclops.'),
    ('minotaur', 'odette', 'counter', 3.10, 'Jump knockdown & Minoan Fury memutus langsung channel Swan Song.'),
    ('minotaur', 'silvanna', 'counter', 3.00, 'Knockup area & heal tim menyelamatkan rekan yang terjebak Spiral Strangling.'),
    ('minotaur', 'natalia', 'synergy', 3.20, 'Setup knockdown AoE & sustain membantu pick-off lanjutan Natalia.'),

    -- nolan
    ('nolan', 'estes', 'counter', 3.40, 'Clear cepat & burst rift mengeksekusi backline healer sebelum heal berputar.'),
    ('nolan', 'xborg', 'counter', 2.90, 'Dash beruntun & burst tinggi cepat memecahkan Firaga Armor X.Borg.'),
    ('nolan', 'bane', 'counter', 2.90, 'Mobilitas tinggi menghindari poke meriam & menghukum posisi Bane.'),

    -- paquito
    ('paquito', 'natalia', 'counter', 3.50, 'Shield & AoE combo cepat menghabisi Natalia sekaligus menahan basic attack.'),
    ('paquito', 'xborg', 'counter', 3.10, 'Burst & shield terus-menerus mematahkan Firaga Armor di lane.'),
    ('paquito', 'karina', 'counter', 3.00, 'Skill damage penuh menembus blokir basic attack Dance of Blades.'),

    -- sun
    ('sun', 'jawhead', 'counter', 3.50, 'Klon mengecoh lemparan Ejector & DPS tinggi melelehkan bruiser mid-late.'),
    ('sun', 'saber', 'counter', 3.30, 'Klon menyerap lock Ult Saber lalu Sun menghajar balik dengan DPS.'),
    ('sun', 'layla', 'counter', 3.20, 'Tiga klon gap-close cepat menyudutkan MM tanpa dash kabur.'),

    -- suyou
    ('suyou', 'sun', 'counter', 3.10, 'Tap/Hold AoE burst membersihkan klon Sun & menekan early game.'),
    ('suyou', 'yin', 'counter', 3.00, 'Reduksi damage & burst cepat unggul saat berduel di dalam domain.'),
    ('suyou', 'natalia', 'counter', 2.90, 'Reduksi damage mode Immortal menahan combo silence lalu membalas AoE.'),

    -- xavier
    ('xavier', 'belerick', 'counter', 3.10, 'Poke & immobilize jarak sangat jauh mengikis tank lambat tanpa memicu pasif.'),
    ('xavier', 'uranus', 'counter', 3.00, 'Artillery damage & root area memperlambat rotasi regen Uranus.'),
    ('xavier', 'barats', 'counter', 2.90, 'Jangkauan penuh Mystic Field menjaga jarak aman dari Big Guy.'),
    ('xavier', 'zhuxin', 'synergy', 3.40, 'Tarikan & lemparan Lantern Flare menggumpalkan musuh untuk Dawning Light.'),

    -- yi-sun-shin
    ('yi-sun-shin', 'thamuz', 'counter', 3.00, 'Kite jarak jauh & Mountain Shocker membuka posisi Thamuz di mid-late.'),
    ('yi-sun-shin', 'yin', 'counter', 2.90, 'Imunitas CC Traceless mematahkan tarikan masuk domain Yin.'),
    ('yi-sun-shin', 'wanwan', 'counter', 2.90, 'Vision global & burst pasif menekan HP Wanwan sebelum Ult aktif.')
)
INSERT INTO public.hero_matchups (patch_id, hero_id, target_hero_id, relation_type, delta_score, source, reason)
SELECT ap.id, h.id, th.id, v.relation_type, v.delta_score, 'manual', v.reason
FROM v
CROSS JOIN active_patch ap
JOIN public.heroes h ON h.slug = v.hero_slug
JOIN public.heroes th ON th.slug = v.target_slug
ON CONFLICT (patch_id, hero_id, target_hero_id, relation_type, source) DO UPDATE
SET delta_score = EXCLUDED.delta_score,
    reason = EXCLUDED.reason;

-- 3. Perkaya hero_tags konservatif (tanpa menghapus tag lama)
INSERT INTO public.hero_tags (hero_id, tag, weight)
SELECT h.id, v.tag, v.weight
FROM (VALUES
  ('balmond', 'anti_tank', 1.20),
  ('martis', 'anti_tank', 1.15),
  ('thamuz', 'anti_tank', 1.20),
  ('angela', 'sustain', 1.10),
  ('nolan', 'early_bully', 1.20)
) AS v(slug, tag, weight)
JOIN public.heroes h ON h.slug = v.slug
ON CONFLICT (hero_id, tag) DO UPDATE
SET weight = EXCLUDED.weight;

-- 4. Kurasi 12 item Tier-3 aktif dengan category akurat (tahan 26 emblem)
UPDATE public.items
SET category = 'defense',
    tags = ARRAY['anti_burst', 'sustain'],
    triggers = ARRAY['burst'],
    reason_template = 'Memberi shield besar ke rekan sekarat saat di-heal untuk meredam burst instan.'
WHERE slug = 'flask-of-the-oasis';

UPDATE public.items
SET category = 'attack',
    tags = ARRAY['sustain', 'anti_tank'],
    triggers = ARRAY['frontliner'],
    reason_template = 'Stack Attack, spell vamp & true damage di stack penuh untuk duel panjang lawan tank/fighter.'
WHERE slug = 'war-axe';

UPDATE public.items
SET category = 'attack',
    tags = ARRAY['sustain', 'anti_tank'],
    triggers = ARRAY['frontliner'],
    reason_template = 'True damage pasif + lifesteal + CDR untuk fighter/assassin skill-weaving.'
WHERE slug = 'endless-battle';

UPDATE public.items
SET category = 'attack',
    tags = ARRAY['dps', 'anti_dash'],
    triggers = ARRAY['dps', 'dash'],
    reason_template = 'Efek slow tiap basic attack & boost attack speed untuk mengejar atau kite musuh.'
WHERE slug = 'corrosion-scythe';

UPDATE public.items
SET category = 'attack',
    tags = ARRAY['dps', 'anti_tank'],
    triggers = ARRAY['frontliner', 'dps'],
    reason_template = 'Mengubah crit menjadi attack speed & melipatgandakan efek on-hit (%HP DHS).'
WHERE slug = 'golden-staff';

UPDATE public.items
SET category = 'attack',
    tags = ARRAY['sustain', 'dps'],
    triggers = ARRAY['dps'],
    reason_template = 'Lifesteal & crit rate tinggi untuk sustain Marksman/Fighter DPS.'
WHERE slug = 'haas-claws';

UPDATE public.items
SET category = 'attack',
    tags = ARRAY['burst'],
    triggers = ARRAY[]::text[],
    reason_template = 'Lonjakan Physical Attack besar & bonus damage terhadap target di bawah 50% HP.'
WHERE slug = 'blade-of-despair';

UPDATE public.items
SET category = 'attack',
    tags = ARRAY['burst'],
    triggers = ARRAY['sustain'],
    reason_template = 'Eksekusi instan target sekarat untuk snowball pick-off awal-mid game.'
WHERE slug = 'sky-piercer';

UPDATE public.items
SET category = 'magic',
    tags = ARRAY['anti_dash', 'sustain'],
    triggers = ARRAY['dash'],
    reason_template = 'Slow bertumpuk dari skill magic + spell vamp untuk menahan pengejar jarak dekat.'
WHERE slug = 'ice-queen-wand';

UPDATE public.items
SET category = 'magic',
    tags = ARRAY['ult_cdr', 'sustain'],
    triggers = ARRAY[]::text[],
    reason_template = 'Regen mana & 20% CDR tinggi agar spam skill dan ultimate selalu siap.'
WHERE slug = 'enchanted-talisman';

UPDATE public.items
SET category = 'magic',
    tags = ARRAY['sustain'],
    triggers = ARRAY[]::text[],
    reason_template = 'Spell vamp magic & tambahan Max HP untuk mage/fighter jarak dekat.'
WHERE slug = 'concentrated-energy';

UPDATE public.items
SET category = 'magic',
    tags = ARRAY['burst'],
    triggers = ARRAY[]::text[],
    reason_template = 'Amplifikasi Magic Power persentase tinggi untuk memaksimalkan burst late game.'
WHERE slug = 'holy-crystal';

-- 5. Segarkan timestamp patch aktif agar IndexedDB cache frontend otomatis refresh
UPDATE public.patches
SET last_synced_at = now()
WHERE id = (
  SELECT id
  FROM public.patches
  ORDER BY is_active DESC, release_date DESC NULLS LAST
  LIMIT 1
);

COMMIT;
