-- ============================================================================
-- Aplikasi ML Plus — Batch 10 Data Completion & DB Hygiene
-- Bersifat idempotent & dibungkus transaksi BEGIN ... COMMIT.
--
-- Cakupan:
--   1. Tutup sisa 21/134 hero aktif yang sebelumnya memiliki 0 matchup manual
--      (baik sebagai hero_id maupun target_hero_id) -> target 134/134.
--      Total 85 baris baru (64 counter + 21 synergy), 0 kontradiksi manual
--      dan 0 bentrok counter terbalik terhadap data stats aktif.
--      Skala delta_score: counter 2.80–4.60, synergy 3.00–3.60.
--   2. Nonaktifkan 15 item legacy (is_active = false) persis sama dengan
--      LEGACY_ITEM_SLUGS di web/src/lib/itemFilters.js & sync/sync_data.py,
--      TANPA menghapus baris item agar FK/riwayat tetap aman.
--   3. Perbarui patches.last_synced_at = now() agar cache IndexedDB refresh.
-- ============================================================================

BEGIN;

-- 1. Kurasi manual hero_matchups untuk 21 hero terakhir (0-manual -> 134/134)
WITH active_patch AS (
  SELECT id
  FROM public.patches
  ORDER BY is_active DESC, release_date DESC NULLS LAST
  LIMIT 1
),
v(hero_slug, target_slug, relation_type, delta_score, reason) AS (
  VALUES
    -- akai
    ('akai', 'fredrinn', 'counter', 3.20, 'Heavy Spin menjepit & menjauhkan tank jungler dari objektif Turtle/Lord.'),
    ('akai', 'harith', 'counter', 3.00, 'Heavy Spin memutus ritme dash Harith di dalam Zaman Force.'),
    ('akai', 'alucard', 'counter', 3.00, 'Lock & knockback Heavy Spin menghentikan combo lifesteal Alucard.'),
    ('akai', 'natalia', 'synergy', 3.60, 'Setup pin dinding Akai memudahkan eksekusi burst & silence Natalia.'),

    -- alucard
    ('alucard', 'sun', 'counter', 3.40, 'AoE lifesteal Alucard memanen HP dari klon Sun di duel maupun teamfight.'),
    ('alucard', 'yve', 'counter', 3.00, 'Pasif chase sticky mudah menempel backline Yve tanpa dash kabur.'),
    ('alucard', 'harith', 'counter', 2.80, 'Chase mid-game menekan Harith sebelum full item shield/CDR.'),
    ('alucard', 'floryn', 'synergy', 3.20, 'Dew & anti-heal immune heal Floryn menjaga dive Alucard tetap hidup.'),

    -- balmond
    ('balmond', 'saber', 'counter', 3.40, 'HP tebal bertahan dari full combo Saber lalu membalas dengan spin & execute.'),
    ('balmond', 'barats', 'counter', 3.00, 'True damage Lethal Counter mengeksekusi Dino ber-HP besar & mengamankan objektif.'),
    ('balmond', 'fredrinn', 'counter', 2.90, 'Execute true damage menembus sustain abu-abu Fredrinn di kontes Lord.'),
    ('balmond', 'johnson', 'synergy', 3.00, 'Tabrakan Johnson langsung membuka jalan Cyclone Sweep & Lethal Counter.'),

    -- bane
    ('bane', 'odette', 'counter', 3.30, 'Deadly Catch dari jarak aman langsung membatalkan channel Swan Song.'),
    ('bane', 'phoveus', 'counter', 3.10, 'Poke jarak jauh & knockup Ult menghukum Phoveus tanpa memicu dash.'),
    ('bane', 'khufra', 'counter', 2.80, 'Clear wave & poke meriam Bane menembus tekanan Bouncing Ball Khufra.'),
    ('bane', 'arlott', 'synergy', 3.10, 'Knockup hiu Deadly Catch langsung memicu reset Final Slash Arlott.'),

    -- change
    ('change', 'balmond', 'counter', 3.00, 'Poke & slow jarak jauh mengikis bruiser lambat sebelum menyentuh backline.'),
    ('change', 'gatotkaca', 'counter', 2.90, 'Meteor Shower terus-menerus mencicil tank mobilitas rendah.'),
    ('change', 'diggie', 'counter', 3.00, 'Clear wave cepat & jarak aman membuat Chang''e minim terdampak Time Journey.'),
    ('change', 'tigreal', 'synergy', 3.30, 'Implosion mengumpulkan musuh tepat di jalur penuh Meteor Shower.'),

    -- cici
    ('cici', 'thamuz', 'counter', 4.20, 'Damage %Max HP & kite Yo-Yo Blitz mengikis fighter HP tinggi tanpa duel statis.'),
    ('cici', 'fredrinn', 'counter', 3.60, 'Mobilitas tinggi terus memutus jangkauan Fredrinn sambil mencicil %Max HP.'),
    ('cici', 'baxia', 'counter', 3.20, 'Kite lincah & %Max HP unggul melawan tank chase jarak dekat.'),
    ('cici', 'xborg', 'synergy', 3.20, 'Duo frontline shredding menekan tank & memaksa musuh mundur dari zona.'),

    -- edith
    ('edith', 'alice', 'counter', 3.40, 'Chain CC Earth Shatter & Onward memutus dive serta Primal Wrath meledakkan regen.'),
    ('edith', 'esmeralda', 'counter', 3.00, 'Chain CC & konversi defense -> Magic Power Primal Wrath mengungguli duel Esmeralda.'),
    ('edith', 'harith', 'counter', 3.20, 'Lock instan & knockup menghukum dash lincah Harith sebelum stack shield.'),
    ('edith', 'estes', 'synergy', 3.30, 'Heal berkelanjutan Estes memperpanjang fase mengamuk Primal Wrath Edith.'),

    -- gord
    ('gord', 'barats', 'counter', 3.60, 'True damage pasif terus-menerus melelehkan Barats ber-HP tebal dari jarak aman.'),
    ('gord', 'fredrinn', 'counter', 3.20, 'Laser Mystic Gush & true damage pasif menghukum frontline lambat.'),
    ('gord', 'lolita', 'counter', 3.20, 'Beam Mystic Gush menembus penuh perisai Guardian''s Bulwark Lolita.'),
    ('gord', 'baxia', 'synergy', 3.20, 'Peel & anti-heal Baxia membuka jalur lurus untuk full combo Mystic Gush.'),

    -- grock
    ('grock', 'johnson', 'counter', 3.30, 'Guardian''s Barrier Grock langsung menghentikan jalur tabrak Rapid Touchdown.'),
    ('grock', 'odette', 'counter', 3.00, 'Wild Charge kebal CC di dekat dinding langsung memutus Swan Song Odette.'),
    ('grock', 'akai', 'counter', 2.80, 'Imunitas CC dekat tembok meredam dorongan Heavy Spin Akai.'),
    ('grock', 'natalia', 'synergy', 3.30, 'Tekanan early roam & wall-pin Grock mempercepat pick-off Natalia.'),

    -- irithel
    ('irithel', 'wanwan', 'counter', 3.40, 'Kite sambil menembak & burst Heavy Crossbow menekan Wanwan di mid-late.'),
    ('irithel', 'xborg', 'counter', 3.00, 'Mobilitas menembak sambil bergerak mudah mengikis Firaga Armor X.Borg.'),
    ('irithel', 'sun', 'counter', 2.90, 'Splash Heavy Crossbow cepat membersihkan klon Sun saat teamfight.'),
    ('irithel', 'angela', 'synergy', 3.40, 'Shield & speed boost Heartguard menjadikan Irithel carry late-game sulit disentuh.'),

    -- jawhead
    ('jawhead', 'helcurt', 'counter', 3.00, 'Early bully keras & targeted Ejector menangkap assassin tipis.'),
    ('jawhead', 'zilong', 'counter', 2.90, 'Ejector & Unstoppable Force memutus inisiasi melee Zilong.'),
    ('jawhead', 'nolan', 'counter', 2.80, 'Lock-on Ult & lemparan Ejector menghukum masuknya assassin mobilitas tinggi.'),
    ('jawhead', 'rafaela', 'synergy', 3.20, 'Movement speed Holy Healing memudahkan Jawhead masuk & melempar target kunci.'),

    -- khaleed
    ('khaleed', 'miya', 'counter', 3.00, 'Tekanan rotasi early & Raging Sandstorm melibas MM sebelum late game.'),
    ('khaleed', 'hanabi', 'counter', 3.00, 'Dive jarak jauh & burst pasir menembus MM tanpa dash kabur.'),
    ('khaleed', 'harley', 'counter', 2.80, 'Sustain & reduksi damage Quicksand Guard meredam burst Deadly Magic.'),
    ('khaleed', 'minsitthar', 'synergy', 3.30, 'Dive pasir cepat langsung disusul King''s Calling untuk mengunci tim musuh.'),

    -- leomord
    ('leomord', 'saber', 'counter', 3.10, 'Bonus defense Barbiel membantu bertahan dari burst Saber lalu membalikkan fight.'),
    ('leomord', 'eudora', 'counter', 2.90, 'Ketahanan mode berkuda menahan combo tunggal & mengejar mage tipis.'),
    ('leomord', 'masha', 'counter', 3.10, 'Mid-game crit berkuda unggul atas Masha pasca-nerf Patch 2.2.38 (tanpa Resilience Feral, stun 0.5s).'),
    ('leomord', 'diggie', 'synergy', 3.30, 'Time Journey membersihkan CC musuh agar amukan Barbiel tak terhenti.'),

    -- lolita
    ('lolita', 'cyclops', 'counter', 4.60, 'Guardian''s Bulwark memantulkan seluruh Starlit Hourglass & Planets Attack.'),
    ('lolita', 'change', 'counter', 4.50, 'Guardian''s Bulwark memantulkan hampir seluruh rentetan Meteor Shower.'),
    ('lolita', 'bane', 'counter', 4.20, 'Guardian''s Bulwark memantulkan meriam & hiu Deadly Catch kembali ke musuh.'),
    ('lolita', 'edith', 'counter', 3.80, 'Guardian''s Bulwark memblokir & memantulkan tembakan proyektil Primal Wrath.'),
    ('lolita', 'kalea', 'synergy', 3.20, 'Lapisan shield & CC beruntun menjaga backline sekaligus membuka counter-engage.'),

    -- natalia
    ('natalia', 'ling', 'counter', 4.20, 'Silence & smoke kebal basic attack mengacaukan kombo & retri Ling.'),
    ('natalia', 'hanzo', 'counter', 4.00, 'Stealth berburu tubuh asli Hanzo dengan mudah saat Kinjutsu aktif.'),
    ('natalia', 'xavier', 'counter', 3.60, 'Flank tak terlihat dengan silence instan mengeksekusi mage artileri.'),
    ('natalia', 'khufra', 'synergy', 3.40, 'Lockdown semak Khufra menggandakan efektivitas pick-off awal Natalia.'),

    -- popol-and-kupa
    ('popol-and-kupa', 'lesley', 'counter', 3.10, 'Trap & Kupa membuka kamuflase Lesley sekaligus menekan turret lebih awal.'),
    ('popol-and-kupa', 'baxia', 'counter', 2.90, 'Trap slow & stun Kupa memutus rotasi tank sekaligus unggul kontrol objektif early.'),
    ('popol-and-kupa', 'jawhead', 'counter', 2.80, 'Kupa dapat menahan target Ejector & trap membuka gank semak.'),
    ('popol-and-kupa', 'brody', 'synergy', 3.20, 'Duo early pressure mempercepat snowball turret gold & objektif Turtle.'),

    -- roger
    ('roger', 'harley', 'counter', 3.00, 'I-frame Lycan Pounce mampu menghindari ledakan akhir Deadly Magic.'),
    ('roger', 'gusion', 'counter', 2.90, 'Bonus defense mode serigala & i-frame meredam combo dagger Gusion.'),
    ('roger', 'balmond', 'counter', 2.80, 'Poke human + execute chase wolf efektif menghabisi bruiser HP rendah.'),
    ('roger', 'vexana', 'synergy', 3.10, 'CC & burst area Vexana menciptakan target sekarat bagi eksekusi mode serigala.'),

    -- valentina
    ('valentina', 'atlas', 'counter', 4.00, 'Mencuri Fatal Links membalikkan setiap inisiasi teamfight menjadi counter-set.'),
    ('valentina', 'carmilla', 'counter', 4.20, 'Mencuri Curse of Blood menciptakan efek chain-CC tim yang jauh lebih mematikan.'),
    ('valentina', 'xborg', 'counter', 3.10, 'Mencuri Last Insanity & mobilitas dash ganda mengungguli duel zona X.Borg.'),
    ('valentina', 'granger', 'synergy', 3.00, 'Tekanan skirmish mid-early kuat sambil meniru ult utilitas tim musuh.'),

    -- yve
    ('yve', 'barats', 'counter', 3.80, 'Real World Manipulation & slow area luas mengunci pergerakan Dino.'),
    ('yve', 'lolita', 'counter', 4.00, 'Skill area grid & slow Yve sepenuhnya menembus Guardian''s Bulwark.'),
    ('yve', 'terizla', 'counter', 3.20, 'Slow terus-menerus membatasi bruiser mobilitas rendah dari jarak aman.'),
    ('yve', 'freya', 'synergy', 3.20, 'Frontline agresif Freya menghajar musuh yang terperangkap slow chessboard.'),

    -- zhask
    ('zhask', 'diggie', 'counter', 3.40, 'DPS Nightmaric Spawn menghancurkan telur & memancing Time Journey lebih awal.'),
    ('zhask', 'lolita', 'counter', 3.20, 'Laser Spawn sepenuhnya mengabaikan perisai proyektil Guardian''s Bulwark.'),
    ('zhask', 'kaja', 'counter', 3.00, 'Jangkauan Spawn mengganggu ruang tarik & zona inisiasi Kaja.'),
    ('zhask', 'johnson', 'synergy', 3.20, 'Drop tabrakan Johnson disusul Ult Spawn mengunci area siege secara instan.'),

    -- zhuxin
    ('zhuxin', 'lolita', 'counter', 4.40, 'Tether Lantern Flare sepenuhnya menembus perisai Guardian''s Bulwark.'),
    ('zhuxin', 'khufra', 'counter', 3.60, 'Lemparan airborne Lantern Flare mengacaukan posisi engage Khufra.'),
    ('zhuxin', 'gloo', 'counter', 3.20, 'Poke berkelanjutan & lemparan mengganggu kombo menempel Gloo.'),
    ('zhuxin', 'freya', 'synergy', 3.20, 'Lemparan cluster Zhuxin memberi umpan sempurna bagi burst area Freya.')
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

-- 2. Nonaktifkan 15 item legacy (sinkron dengan LEGACY_ITEM_SLUGS; tanpa DELETE)
UPDATE public.items
SET is_active = false
WHERE slug IN (
  'allow-throw',
  'ares-crown-removed',
  'evil-hunter-removed',
  'goldshine-hammer-removed',
  'greedy-crusher-removed',
  'throw-forbidden',
  'twilight-armor-discarded',
  'beast-killer',
  'raptor-machete',
  'pillager-axe',
  'star-shard',
  'wooden-mask',
  'courage-mask',
  'shadow-mask',
  'awe-mask'
);

-- 3. Segarkan timestamp patch aktif agar IndexedDB cache frontend otomatis refresh
UPDATE public.patches
SET last_synced_at = now()
WHERE id = (
  SELECT id
  FROM public.patches
  ORDER BY is_active DESC, release_date DESC NULLS LAST
  LIMIT 1
);

COMMIT;
