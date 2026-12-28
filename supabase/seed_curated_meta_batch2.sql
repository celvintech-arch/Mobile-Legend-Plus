-- =====================================================================
-- Aplikasi ML Plus — Curated Meta Seed Batch 2 (Melengkapi 134/134 Hero)
-- Target file  : supabase/seed_curated_meta_batch2.sql
-- Cakupan      : 77 hero tersisa (57 sebelumnya + 77 = 134/134 hero)
-- Catatan      : Semua tag diselaraskan dengan schema.sql & scoring.js
--                (tanpa tag non-standar seperti 'push').
--                Aman dijalankan ulang (idempotent).
-- =====================================================================

BEGIN;

INSERT INTO public.hero_tags (hero_id, tag, weight, source)
SELECT h.id, v.tag, v.weight, 'manual'
FROM (
  VALUES
    -- ---------------------------------------------------------------
    -- ROAM & SUPPORT/TANK (12)
    -- ---------------------------------------------------------------
    ('akai',     'frontliner',    1.30), ('akai',     'cc',            1.30), ('akai',     'hard_cc',       1.30), ('akai',     'initiator',     1.20),
    ('belerick', 'frontliner',    1.40), ('belerick', 'cc',            1.20), ('belerick', 'aoe_cc',        1.20), ('belerick', 'regen',         1.10), ('belerick', 'sustain',       1.10),
    ('carmilla', 'frontliner',    1.20), ('carmilla', 'cc',            1.30), ('carmilla', 'aoe_cc',        1.30), ('carmilla', 'sustain',       1.10), ('carmilla', 'initiator',     1.20),
    ('chip',     'frontliner',    1.20), ('chip',     'initiator',     1.30), ('chip',     'cc',            1.10), ('chip',     'high_mobility', 1.30), ('chip',     'sustain',       1.00),
    ('gloo',     'frontliner',    1.40), ('gloo',     'sustain',       1.30), ('gloo',     'regen',         1.20), ('gloo',     'cc',            1.20), ('gloo',     'initiator',     1.10),
    ('grock',    'frontliner',    1.30), ('grock',    'cc',            1.20), ('grock',    'aoe_cc',        1.10), ('grock',    'initiator',     1.20), ('grock',    'early_bully',   1.20),
    ('hilda',    'frontliner',    1.20), ('hilda',    'sustain',       1.30), ('hilda',    'regen',         1.30), ('hilda',    'early_bully',   1.40), ('hilda',    'burst',         1.00), ('hilda',    'flex',          1.00),
    ('johnson',  'frontliner',    1.30), ('johnson',  'initiator',     1.40), ('johnson',  'cc',            1.30), ('johnson',  'aoe_cc',        1.20), ('johnson',  'high_mobility', 1.30),
    ('kalea',    'frontliner',    1.10), ('kalea',    'cc',            1.30), ('kalea',    'hard_cc',       1.20), ('kalea',    'initiator',     1.20), ('kalea',    'regen',         1.10), ('kalea',    'dash',          1.10),
    ('lolita',   'frontliner',    1.20), ('lolita',   'cc',            1.30), ('lolita',   'aoe_cc',        1.30), ('lolita',   'shield',        1.30), ('lolita',   'initiator',     1.20),
    ('marcel',   'cc',            1.30), ('marcel',   'aoe_cc',        1.30), ('marcel',   'hard_cc',       1.20), ('marcel',   'initiator',     1.10),
    ('rafaela',  'regen',         1.40), ('rafaela',  'sustain',       1.30), ('rafaela',  'cc',            1.00), ('rafaela',  'poke',          0.90),

    -- ---------------------------------------------------------------
    -- JUNGLE & ASSASSIN/FLEX (20)
    -- ---------------------------------------------------------------
    ('aamon',          'burst',         1.40), ('aamon',          'high_mobility', 1.20), ('aamon',          'dash',          1.10), ('aamon',          'regen',         0.90),
    ('alucard',        'dash',          1.30), ('alucard',        'sustain',       1.30), ('alucard',        'regen',         1.20), ('alucard',        'burst',         1.20),
    ('aulus',          'dps',           1.30), ('aulus',          'sustain',       1.10), ('aulus',          'late_scaler',   1.30), ('aulus',          'frontliner',    1.00),
    ('balmond',        'frontliner',    1.20), ('balmond',        'sustain',       1.30), ('balmond',        'regen',         1.10), ('balmond',        'wave_clear',    1.20), ('balmond',        'early_bully',   1.10),
    ('bane',           'burst',         1.20), ('bane',           'poke',          1.20), ('bane',           'wave_clear',    1.30), ('bane',           'regen',         1.10), ('bane',           'cc',            1.00), ('bane',           'flex',          1.10),
    ('dyrroth',        'early_bully',   1.40), ('dyrroth',        'anti_tank',     1.40), ('dyrroth',        'burst',         1.20), ('dyrroth',        'dash',          1.10), ('dyrroth',        'sustain',       1.00),
    ('gusion',         'burst',         1.50), ('gusion',         'dash',          1.40), ('gusion',         'high_mobility', 1.30), ('gusion',         'early_bully',   1.10),
    ('hanzo',          'burst',         1.20), ('hanzo',          'poke',          1.20), ('hanzo',          'high_mobility', 1.30), ('hanzo',          'split_push',    1.10),
    ('harley',         'burst',         1.40), ('harley',         'dash',          1.30), ('harley',         'high_mobility', 1.20), ('harley',         'early_bully',   1.20),
    ('helcurt',        'burst',         1.40), ('helcurt',        'dash',          1.20), ('helcurt',        'high_mobility', 1.30), ('helcurt',        'cc',            1.00), ('helcurt',        'flex',          1.00),
    ('hirara',         'dash',          1.40), ('hirara',         'high_mobility', 1.30), ('hirara',         'burst',         1.30), ('hirara',         'early_bully',   1.10),
    ('karina',         'burst',         1.40), ('karina',         'dash',          1.10), ('karina',         'anti_tank',     1.10), ('karina',         'high_mobility', 1.10),
    ('leomord',        'frontliner',    1.10), ('leomord',        'dash',          1.20), ('leomord',        'burst',         1.20), ('leomord',        'sustain',       1.10), ('leomord',        'cc',            0.90),
    ('martis',         'frontliner',    1.10), ('martis',         'cc',            1.20), ('martis',         'early_bully',   1.40), ('martis',         'dash',          1.00), ('martis',         'burst',         1.10),
    ('natalia',        'burst',         1.30), ('natalia',        'dash',          1.20), ('natalia',        'high_mobility', 1.30), ('natalia',        'early_bully',   1.20), ('natalia',        'flex',          1.00),
    ('popol-and-kupa', 'cc',            1.20), ('popol-and-kupa', 'dps',           1.20), ('popol-and-kupa', 'split_push',    1.20), ('popol-and-kupa', 'early_bully',   1.20), ('popol-and-kupa', 'flex',          1.10),
    ('roger',          'burst',         1.20), ('roger',          'dps',           1.20), ('roger',          'dash',          1.10), ('roger',          'high_mobility', 1.10), ('roger',          'sustain',       1.00),
    ('suyou',          'dash',          1.30), ('suyou',          'burst',         1.30), ('suyou',          'high_mobility', 1.20), ('suyou',          'cc',            1.10), ('suyou',          'frontliner',    1.00),
    ('yi-sun-shin',    'dash',          1.20), ('yi-sun-shin',    'dps',           1.20), ('yi-sun-shin',    'burst',         1.10), ('yi-sun-shin',    'late_scaler',   1.20),
    ('yin',            'burst',         1.30), ('yin',            'dash',          1.20), ('yin',            'hard_cc',       1.20), ('yin',            'cc',            1.20),

    -- ---------------------------------------------------------------
    -- MID LANE & MAGE (17)
    -- ---------------------------------------------------------------
    ('aurora',   'cc',            1.40), ('aurora',   'aoe_cc',        1.40), ('aurora',   'hard_cc',       1.30), ('aurora',   'burst',         1.20), ('aurora',   'wave_clear',    1.20),
    ('cecilion', 'burst',         1.30), ('cecilion', 'poke',          1.40), ('cecilion', 'wave_clear',    1.40), ('cecilion', 'late_scaler',   1.50), ('cecilion', 'cc',            1.00),
    ('change',   'poke',          1.30), ('change',   'wave_clear',    1.40), ('change',   'dps',           1.20), ('change',   'high_mobility', 1.10), ('change',   'split_push',    1.10),
    ('cyclops',  'dps',           1.30), ('cyclops',  'cc',            1.10), ('cyclops',  'sustain',       1.10), ('cyclops',  'wave_clear',    1.10),
    ('dori',     'poke',          1.30), ('dori',     'shield',        1.20), ('dori',     'cc',            1.20), ('dori',     'aoe_cc',        1.20), ('dori',     'wave_clear',    1.10), ('dori',     'burst',         1.10),
    ('eudora',   'burst',         1.50), ('eudora',   'hard_cc',       1.20), ('eudora',   'cc',            1.20), ('eudora',   'wave_clear',    1.00),
    ('faramis',  'shield',        1.30), ('faramis',  'sustain',       1.20), ('faramis',  'cc',            1.00), ('faramis',  'wave_clear',    1.10), ('faramis',  'flex',          1.10),
    ('gord',     'poke',          1.30), ('gord',     'wave_clear',    1.40), ('gord',     'cc',            1.10), ('gord',     'anti_tank',     1.10), ('gord',     'dps',           1.20),
    ('kagura',   'burst',         1.40), ('kagura',   'dash',          1.20), ('kagura',   'cc',            1.10), ('kagura',   'wave_clear',    1.10), ('kagura',   'poke',          1.10),
    ('kimmy',    'poke',          1.30), ('kimmy',    'dps',           1.30), ('kimmy',    'wave_clear',    1.20), ('kimmy',    'high_mobility', 1.10), ('kimmy',    'flex',          1.10),
    ('nana',     'cc',            1.30), ('nana',     'aoe_cc',        1.20), ('nana',     'poke',          1.20), ('nana',     'burst',         1.20), ('nana',     'wave_clear',    1.20),
    ('odette',   'aoe_burst',     1.50), ('odette',   'burst',         1.40), ('odette',   'cc',            1.10), ('odette',   'shield',        1.00), ('odette',   'wave_clear',    1.10),
    ('selena',   'burst',         1.30), ('selena',   'hard_cc',       1.40), ('selena',   'cc',            1.40), ('selena',   'poke',          1.20), ('selena',   'early_bully',   1.30), ('selena',   'dash',          1.10),
    ('vale',     'burst',         1.40), ('vale',     'aoe_burst',     1.40), ('vale',     'aoe_cc',        1.20), ('vale',     'cc',            1.20), ('vale',     'wave_clear',    1.20),
    ('yve',      'poke',          1.30), ('yve',      'wave_clear',    1.40), ('yve',      'aoe_cc',        1.20), ('yve',      'cc',            1.20), ('yve',      'dps',           1.20),
    ('zetian',   'poke',          1.30), ('zetian',   'wave_clear',    1.20), ('zetian',   'cc',            1.20), ('zetian',   'aoe_cc',        1.20), ('zetian',   'sustain',       1.00), ('zetian',   'burst',         1.10),
    ('zhask',    'dps',           1.30), ('zhask',    'wave_clear',    1.20), ('zhask',    'split_push',    1.20), ('zhask',    'cc',            1.00), ('zhask',    'late_scaler',   1.20),

    -- ---------------------------------------------------------------
    -- GOLD LANE & MARKSMAN (8)
    -- ---------------------------------------------------------------
    ('bruno',   'dps',           1.30), ('bruno',   'burst',         1.20), ('bruno',   'dash',          1.10), ('bruno',   'early_bully',   1.20),
    ('granger', 'burst',         1.40), ('granger', 'poke',          1.20), ('granger', 'dash',          1.10), ('granger', 'wave_clear',    1.10), ('granger', 'early_bully',   1.10),
    ('hanabi',  'dps',           1.20), ('hanabi',  'shield',        1.20), ('hanabi',  'wave_clear',    1.30), ('hanabi',  'cc',            1.10), ('hanabi',  'late_scaler',   1.30),
    ('ixia',    'aoe_burst',     1.30), ('ixia',    'dps',           1.30), ('ixia',    'wave_clear',    1.20), ('ixia',    'late_scaler',   1.30), ('ixia',    'sustain',       1.00),
    ('layla',   'dps',           1.40), ('layla',   'poke',          1.20), ('layla',   'late_scaler',   1.60), ('layla',   'wave_clear',    1.10),
    ('lesley',  'burst',         1.40), ('lesley',  'poke',          1.30), ('lesley',  'anti_tank',     1.30), ('lesley',  'late_scaler',   1.40),
    ('miya',    'dps',           1.40), ('miya',    'late_scaler',   1.50), ('miya',    'wave_clear',    1.10), ('miya',    'split_push',    1.10),
    ('obsidia', 'dps',           1.30), ('obsidia', 'burst',         1.30), ('obsidia', 'late_scaler',   1.20), ('obsidia', 'high_mobility', 1.10),

    -- ---------------------------------------------------------------
    -- EXP LANE & FIGHTER/TANK (20)
    -- ---------------------------------------------------------------
    ('aldous',    'burst',         1.40), ('aldous',    'late_scaler',   1.50), ('aldous',    'split_push',    1.20), ('aldous',    'shield',        1.10), ('aldous',    'high_mobility', 1.10),
    ('alice',     'frontliner',    1.20), ('alice',     'sustain',       1.40), ('alice',     'regen',         1.40), ('alice',     'dash',          1.20), ('alice',     'late_scaler',   1.20), ('alice',     'wave_clear',    1.10),
    ('argus',     'split_push',    1.40), ('argus',     'dps',           1.30), ('argus',     'dash',          1.20), ('argus',     'late_scaler',   1.30),
    ('badang',    'cc',            1.30), ('badang',    'hard_cc',       1.30), ('badang',    'aoe_cc',        1.20), ('badang',    'shield',        1.00), ('badang',    'flex',          1.10),
    ('barats',    'frontliner',    1.40), ('barats',    'sustain',       1.20), ('barats',    'suppression',   1.30), ('barats',    'cc',            1.20), ('barats',    'wave_clear',    1.10),
    ('benedetta', 'dash',          1.60), ('benedetta', 'high_mobility', 1.50), ('benedetta', 'wave_clear',    1.30), ('benedetta', 'split_push',    1.20), ('benedetta', 'burst',         1.20),
    ('chou',      'dash',          1.40), ('chou',      'hard_cc',       1.30), ('chou',      'cc',            1.30), ('chou',      'initiator',     1.20), ('chou',      'flex',          1.20),
    ('cici',      'sustain',       1.30), ('cici',      'regen',         1.20), ('cici',      'anti_tank',     1.30), ('cici',      'high_mobility', 1.20), ('cici',      'dash',          1.00),
    ('freya',     'frontliner',    1.10), ('freya',     'dps',           1.30), ('freya',     'shield',        1.30), ('freya',     'early_bully',   1.30), ('freya',     'dash',          1.00), ('freya',     'cc',            1.00),
    ('guinevere', 'dash',          1.20), ('guinevere', 'burst',         1.30), ('guinevere', 'cc',            1.30), ('guinevere', 'hard_cc',       1.20), ('guinevere', 'initiator',     1.10),
    ('jawhead',   'initiator',     1.30), ('jawhead',   'cc',            1.30), ('jawhead',   'hard_cc',       1.20), ('jawhead',   'early_bully',   1.30), ('jawhead',   'burst',         1.10), ('jawhead',   'flex',          1.10),
    ('khaleed',   'early_bully',   1.40), ('khaleed',   'sustain',       1.30), ('khaleed',   'regen',         1.30), ('khaleed',   'high_mobility', 1.30), ('khaleed',   'initiator',     1.20), ('khaleed',   'cc',            1.20), ('khaleed',   'flex',          1.10),
    ('lukas',     'frontliner',    1.20), ('lukas',     'sustain',       1.20), ('lukas',     'burst',         1.20), ('lukas',     'cc',            1.10), ('lukas',     'dash',          1.10),
    ('masha',     'split_push',    1.40), ('masha',     'frontliner',    1.10), ('masha',     'high_mobility', 1.30), ('masha',     'burst',         1.20), ('masha',     'sustain',       1.10),
    ('silvanna',  'cc',            1.30), ('silvanna',  'hard_cc',       1.20), ('silvanna',  'dash',          1.10), ('silvanna',  'sustain',       1.10), ('silvanna',  'burst',         1.10),
    ('sora',      'dash',          1.30), ('sora',      'burst',         1.30), ('sora',      'high_mobility', 1.20), ('sora',      'initiator',     1.10), ('sora',      'cc',            1.00),
    ('sun',       'split_push',    1.50), ('sun',       'dps',           1.30), ('sun',       'anti_tank',     1.10), ('sun',       'late_scaler',   1.30),
    ('thamuz',    'frontliner',    1.20), ('thamuz',    'sustain',       1.40), ('thamuz',    'regen',         1.40), ('thamuz',    'early_bully',   1.20), ('thamuz',    'dps',           1.10),
    ('xborg',     'frontliner',    1.10), ('xborg',     'sustain',       1.20), ('xborg',     'shield',        1.20), ('xborg',     'anti_tank',     1.30), ('xborg',     'wave_clear',    1.20),
    ('zilong',    'split_push',    1.40), ('zilong',    'burst',         1.20), ('zilong',    'high_mobility', 1.20), ('zilong',    'dps',           1.20), ('zilong',    'late_scaler',   1.20)
) AS v(hero_slug, tag, weight)
JOIN public.heroes AS h ON h.slug = v.hero_slug
ON CONFLICT (hero_id, tag) DO NOTHING;

-- Bump penanda sinkronisasi agar cache lokal browser langsung memuat 134/134 hero_tags
UPDATE public.patches
SET last_synced_at = now()
WHERE is_active = true;

COMMIT;

-- Verifikasi akhir
SELECT json_build_object(
  'total_heroes', (SELECT count(*) FROM public.heroes),
  'tagged_heroes', (SELECT count(DISTINCT hero_id) FROM public.hero_tags),
  'untagged_heroes', (
    SELECT count(*) FROM public.heroes h
    LEFT JOIN public.hero_tags t ON t.hero_id = h.id
    WHERE t.hero_id IS NULL
  ),
  'total_hero_tags_rows', (SELECT count(*) FROM public.hero_tags),
  'last_synced_at', (SELECT last_synced_at FROM public.patches WHERE is_active = true)
) AS verification;
