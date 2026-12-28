-- ============================================================================
-- Aplikasi ML Plus — Curated Meta Batch 5: Polish Tags, Counter Manual & Item
-- File : supabase/seed_curated_meta_batch5_polish.sql
-- Aman dijalankan ulang (idempotent).
-- ============================================================================

-- 1. Lengkapi tag untuk Estes (1 -> 3 tag) dan Diggie (2 -> 3 tag)
INSERT INTO public.hero_tags (hero_id, tag, weight, source, note)
SELECT h.id, v.tag, v.weight::numeric(3,2), 'manual', v.note
FROM (VALUES
  ('estes',  'sustain', 1.40, 'Healing berkelanjutan teamfight untuk tim'),
  ('estes',  'cc',      0.60, 'Slow & immobilize area dari Domain of Moon Goddess'),
  ('diggie', 'poke',    1.00, 'Bomb zoning & vision semak untuk kontrol area')
) AS v(slug, tag, weight, note)
JOIN public.heroes h ON h.slug = v.slug
ON CONFLICT (hero_id, tag) DO UPDATE
  SET weight = EXCLUDED.weight,
      note   = EXCLUDED.note,
      updated_at = now();

-- 2. Tambah counter mekanik ikonik (source='manual', tidak menimpa stats API)
INSERT INTO public.hero_matchups (patch_id, hero_id, target_hero_id, relation_type, delta_score, source, reason)
SELECT p.id, h1.id, h2.id, 'counter', v.delta::numeric(5,2), 'manual', v.reason
FROM (VALUES
  ('diggie',     'atlas',     4.80, 'Time Journey membatalkan seluruh kombo CC Atlas'),
  ('diggie',     'tigreal',   4.50, 'Time Journey membersihkan stun & pull Tigreal'),
  ('diggie',     'khufra',    3.50, 'Ultimate anti-CC mematahkan inisiasi Khufra'),
  ('diggie',     'minotaur',  3.80, 'Time Journey menggagalkan knock-up rage Minotaur'),
  ('esmeralda',  'harith',    3.80, 'Pasif menyerap & mengabaikan shield tebal Harith'),
  ('esmeralda',  'angela',    3.50, 'Mengabaikan shield Heartguard Angela saat dive'),
  ('esmeralda',  'mathilda',  3.00, 'Menembus shield & memberi tekanan berkelanjutan'),
  ('esmeralda',  'hanabi',    3.20, 'Menyerap shield pasif Hanabi sekaligus membatalkan CC immunity'),
  ('minsitthar', 'arlott',    3.80, 'King''s Calling melumpuhkan reset dash Arlott'),
  ('minsitthar', 'joy',       3.80, 'Area ultimate menghentikan seluruh dash ritme Joy'),
  ('minsitthar', 'benedetta', 3.80, 'Ultimate memutus mobilitas dash pasif Benedetta'),
  ('minsitthar', 'lancelot',  3.50, 'Ultimate melarang dash & membatasi mobilitas Lancelot'),
  ('baxia',      'estes',     4.00, 'Pasif Baxia Mark memangkas drastis heal tim Estes'),
  ('baxia',      'yu-zhong',  3.20, 'Anti-heal bawaan menekan regen pasif Yu Zhong'),
  ('baxia',      'uranus',    3.20, 'Mengurangi regenerasi HP konstan Uranus di laning & war'),
  ('baxia',      'esmeralda', 3.00, 'Mengurangi efisiensi shield/regen Esmeralda sepanjang fight'),
  ('khufra',     'lancelot',  3.40, 'Bouncing Ball memutus dash Puncture Lancelot'),
  ('khufra',     'benedetta', 3.40, 'Bouncing Ball menggagalkan dash pasif Benedetta'),
  ('khufra',     'joy',       3.20, 'Bouncing Ball mematahkan rantai dash Joy'),
  ('franco',     'fanny',     3.80, 'Suppression Bloody Hunt mengunci penuh kabel Fanny'),
  ('franco',     'ling',      3.40, 'Suppression instan menghentikan mobilitas Ling'),
  ('franco',     'joy',       3.20, 'Suppression menembus CC immunity ritme Joy'),
  ('franco',     'hayabusa',  3.20, 'Suppression menghentikan Hayabusa sebelum kembali ke bayangan'),
  ('kaja',       'fanny',     3.80, 'Divine Judgment menembus mobilitas & mengunci Fanny'),
  ('kaja',       'ling',      3.40, 'Suppression Divine Judgment menghentikan eksekusi Ling'),
  ('kaja',       'hayabusa',  3.20, 'Suppression instan menangkap Hayabusa keluar dari ult'),
  ('valir',      'tigreal',   3.50, 'Knockback & purify bawaan mematahkan inisiasi Tigreal'),
  ('valir',      'atlas',     3.20, 'Purify ultimate & pushback menjaga jarak dari Atlas'),
  ('valir',      'hylos',     3.00, 'Slow & knockback terus-menerus menyulitkan Hylos masuk'),
  ('valir',      'barats',    3.00, 'Pushback & anti-CC menahan upaya Telan Barats'),
  ('phoveus',    'wanwan',    3.50, 'Setiap hop Wanwan memicu lompatan pasif Phoveus'),
  ('phoveus',    'arlott',    3.40, 'Frekuensi dash Arlott mempercepat cooldown Phoveus'),
  ('phoveus',    'benedetta', 3.40, 'Dash pasif Benedetta terus memicu kejaran Phoveus'),
  ('phoveus',    'joy',       3.20, 'Rantai dash Joy terus mengaktifkan serangan Phoveus')
) AS v(hero_slug, target_slug, delta, reason)
CROSS JOIN public.patches p
JOIN public.heroes h1 ON h1.slug = v.hero_slug
JOIN public.heroes h2 ON h2.slug = v.target_slug
WHERE p.is_active = true
  AND h1.id <> h2.id
ON CONFLICT (patch_id, hero_id, target_hero_id, relation_type, source)
DO UPDATE SET delta_score = EXCLUDED.delta_score,
              reason      = EXCLUDED.reason,
              updated_at  = now();

-- 3. Nonaktifkan 3 item lama yang sudah dihapus Moonton (tanpa icon_url)
UPDATE public.items
SET is_active = false, updated_at = now()
WHERE slug IN ('ares-crown-removed', 'goldshine-hammer-removed', 'greedy-crusher-removed');

-- 4. Perbarui timestamp sinkronisasi agar cache frontend langsung menyegarkan data
UPDATE public.patches
SET last_synced_at = now()
WHERE is_active = true;
