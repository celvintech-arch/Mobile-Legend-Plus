# Aplikasi ML Plus — Draft Helper MLBB (v2.2)

Aplikasi pendamping (*second-screen* Web/PWA) non-komersial dan *fan-made* untuk membantu keputusan cepat saat **draft pick rank** Mobile Legends: Bang Bang (20–30 detik per giliran), sekaligus evaluasi pasca-pertandingan dan perencanaan squad mabar.

> **Versi saat ini:** `v2.2` (Dynamic Patch Notes, Lineup Presets + Cloud Sync, Unified Lane Overrides, OCR Hero Detection & Strict Lint/CI) • **Patch aktif:** `2.2.38`
>
> **Prinsip Keamanan Akun:** 100% pasif dan input manual di perangkat terpisah (HP kedua/laptop). Aplikasi ini **tidak** membaca memori game, tidak memodifikasi klien game, dan tidak melakukan otomatisasi input.

---

## Ringkasan Evolusi (`v1.1` → `v2.2`)
- **v1.1 & v1.1.1 (UI/UX Clarity & Mobile `360–400px`):** tombol **`Undo`** (stack 30 langkah, termasuk membatalkan Reset), tombol **`Contoh 5v5`** / **`Auto-Isi`**, kalibrasi jujur **`Est. Keunggulan Draft`** + `timingVerdict` absolut di **`Kurva Durasi`**, alasan & penjelasan **`SKOR`** pada Pick & Smart Ban, 3 sub-tab **`Pool`** (`Hero Saya` | `Riwayat & Scan` | `Mabar / Squad`), **`Glosarium Singkat`** di `Info & Meta`, serta penyesuaian kepadatan & truncating di layar `360–400px`.
- **v1.2–v1.3 (UX Breakthrough & Scoring Engine v2):** **`HeroCompareModal`** (`VS` 2 hero), **`tagLabels.js`** ramah pemain, peningkatan **`HeroDetailModal`** (kurva `timeline_wr`, navigasi matchup, aksi cepat `+Pool / Pick / Ban`), filter Lane & compare di **`TierListPage`**, editor multi-lane flex di **`HeroPoolPage`**, serta **`Scoring Engine v2`** (`tanh` soft-cap, penalti duplikasi lane, `Smart Ban v2`, `Langsung Pick`, `Bagikan Draft`, persistensi `localStorage`).
- **v1.4–v1.8a & Batch 8–11 (Curated Data, Rank-Stratified, Multi-Lane & `logit_v3`):** SQL Batch 8–11 menghasilkan **`402` matchup manual** (`275` counter, `127` synergy, **`0` konflik `manual vs manual` & `0` konflik `manual vs reverse stats`**, **`134/134` hero** ter-cover manual / `57/134` tersisa `0` manual keluar), **`58` items terkurasi aktif** (+ `15` item legacy nonaktif di DB & `sync/sync_data.py`), **rank-stratified `hero_matchups` (`all` + `mythic`)** dengan **`UNIQUE` 6 kolom**, ***tier-matched* EB shrinkage (`k=0.30`)**, anti *double-counting* `TAG_MATCHUP_MULTIPLIER`, **Blind-Pick Exposure Penalty**, ***patch-age aware* `7d + 15d` low-pick stabilization** (`Stabilisasi 15d`), **multi-lane `timeline_wr_by_lane` JSONB** untuk **30 hero flex** dengan pembobotan fase per lane di `powerCurve.js`, **model aditif Log-Odds (`logit_v3`)** di `computeDraftPrediction`, serta metrik kalibrasi **`brierScore`, `logLoss`, & `calibrationGap`** di `draftAnalytics.js`.
- **v1.9–v2.0 (Cloud Sync Opsional, PNG Export, Mobile & Weekly Synergy):** Magic Link **Cloud Sync** (`user_profiles` + RLS), export kartu **Draft 5v5 PNG** (`draftCardExport.js`), mode **Mini Floating Window** & **Screen Wake Lock**, serta workflow mingguan **`weekly-synergy-sync.yml`**.
- **v2.1–v2.2 (Dynamic Patch Notes, Lineup Presets, Unified Lane Overrides, OCR Hero Detection & Audit Hardening):** kolom **`patches.gameplan_notes`** dari Supabase (+ pengingat otomatis di `sync/drift.py`), **Preset Kombo Favorit** yang ikut tersinkron di Cloud Sync (`user_profiles.lineup_presets`), **Manual Lane Override terpadu** (menyelaraskan `DuelTab`, `TeamPowerMeter`, `powerCurve.js`, & `computeDraftPrediction`), **cakupan Kurva & Sinergi** (`all`/`mythic`) di `InfoMetaPage`, **saran kalibrasi `LOGIT_TEMP`** di `PersonalStatsPanel` (`lib/calibration.js`), **auto-deteksi hero OCR** (`detectHeroFromText`), modularisasi (`sync/http_client.py`, `sync/drift.py`, `statsUtils.js`, `adaptiveBuildData.js`, `RoleFilterBar.jsx`, `DraftSlots.jsx`, `curveGeometry.js`, `matchupUtils.js`, `storageKeys.js`), `React.lazy` code splitting (~**199 KB gzip** initial load), serta **ESLint strict (`0 errors, 0 warnings`) + Ruff + `testHelpers.mjs` (11 skenario) + `unittest` Python (`[A]–[M]`)**.

---

## Fitur Aktif (`v2.2`)

### 1. Draft 5v5, Scoring Engine `logit_v3`, Smart Ban & Simulasi
- **Scoring Engine Rank-Stratified + Log-Odds `logit_v3` (`web/src/lib/scoring.js`):** bobot C-Y-B-M-P dinamis per fase draft, kurva *soft-cap* `tanh`, penalti duplikasi lane saat `targetLane='ALL'`, **rank-stratified `buildMatchupIndex`** (`manual > hybrid > exact > mythic > all`), ***tier-matched* Empirical Bayes shrinkage (`k=0.30`)**, **anti *double-counting* `TAG_MATCHUP_MULTIPLIER`**, **Blind-Pick Exposure Penalty**, ***low-pick stabilization* `7d + 15d`** (`pr < 0.35%`, umur patch `>= 12` hari), **`Smart Ban v2`**, serta prediksi 5v5 berbasis **model aditif Log-Odds (`logit_v3`)** yang simetris (`50%/50%`), selaras tanda dengan skor komponen, dan bebas *double-counting* `ΔL_lane`.
- **Alur Cepat Mobile-First (`QuickDraftBar` + `DraftPage`):** tombol **`Undo`** (stack 30 langkah, termasuk batal Reset), mode **`Langsung Pick / Lewati Ban`**, **`Contoh 5v5`** instan (10 hero unik seimbang 5 lane) terpisah dari **`Latihan Bot`** (timer 30 detik mendukung `Epic 6 Ban`, `Legend 8 Ban`, `Ranked 10-Ban`, dan `MPL`), **auto-simpan draft aktif** di `localStorage` (`mlplus_active_draft_v1`), kartu sambutan singkat 1× untuk pengguna baru, menu aksi sekunder `⋯` rapi di HP, serta tombol **`Bagikan Draft`** (`buildDraftShareUrl` + kotak salin manual fallback bila clipboard dibatasi).
- **Team Power Meter & Multi-Lane Power Curve `timeline_wr_by_lane` (`web/src/lib/powerCurve.js`):** header jujur **`Est. Keunggulan Draft`** (`logit_v3`) lengkap dengan breakdown `Komposisi · Counter · Sinergi · Meta`, label `Magic % • Phys %`, grafik mini inline SVG 6 titik (`10–12m` s.d. `20+m`) yang **memilih kurva sesuai lane hasil `assignOptimalLanes(...)`** untuk **30 hero flex** (fallback `timeline_wr`), pembobotan fase per lane (*Early:* Roam/Jungle/Mid; *Late:* Gold/Jungle), *timing verdict* berbasis selisih absolut `p.diff`, serta catatan transparansi bias *snowball / end-duration*.
- **5 Kartu Duel Lane + Manual Lane Override (`web/src/lib/laneDuels.js` & `laneAssignment.js`):** tab `Duel` saat 5v5 penuh yang memetakan 5 lane unik (`EXP`, `Jungle`, `Mid`, `Gold`, `Roam`), status (`Unggul` / `Seimbang` / `Waspada`), chip **`timelineEdge`**, `activeWindow` eksplisit, normalisasi tunggal `normalizeMatchupDelta`, 1 kalimat taktik cepat, serta **dropdown tukar lane manual** (`applyLaneOverrides`) yang ikut menyelaraskan **Kurva Power (`powerCurve.js`)** dan **Prediksi Draft (`computeDraftPrediction`)**.
- **Gameplan Dinamis (`web/src/lib/gameplan.js`):** membaca **`patches.gameplan_notes`** dari Supabase (dengan fallback aman ke catatan Patch `2.2.38` + flag `isNotesStale` bila patch baru belum diisi), panduan objektif/tempo kontekstual, variasi target sustain (`Putus Heal` / `Pecah Shield`) dengan warna prioritas berbeda, serta micro-reference **Retribution dinamis** (`1000 + 200 × menit`).
- **`HeroDetailModal` & `HeroPickerModal`:** badge `Hidden Gem`/`Trap Pick`, chip **`Stabilisasi 15d`** (tooltip `WR 7d` vs `15d` saat `pr < 0.35%` & umur patch `>= 12` hari), tren Ban/Pick, **`Setup Dasar`** (`Sepatu`, `Spell`, `Emblem`, `overrideNote`), ringkasan **`Puncak / Lemah`** + mini SVG `timeline_wr` per hero, label tag ramah pemain (`web/src/lib/tagLabels.js`), daftar `Kuat Melawan` / `Waspada Melawan` / `Sinergi Populer` yang ter-dedup rank-aware & bisa diketuk untuk loncat antar-hero, tombol aksi cepat (`+ Hero Pool` / `Pick Tim` / `Ban`), serta filter **Lane** di `HeroPickerModal`.

### 2. Tier List, Sinyal Meta & Bandingkan 2 Hero
- Halaman **Tier List** (`web/src/pages/TierListPage.jsx`) dengan 6 rank tier aktif (`all`, `epic`, `legend`, `mythic`, `honor`, `glory`), filter **Role**, **Lane**, dan **Sinyal Meta** (collapsible di balik tombol **`Filter`** pada mobile agar Hero #1 langsung terlihat).
- Lencana otomatis **`Trap Pick`** dan **`Hidden Gem`** dari `classifyMetaSignal(...)` (beserta legenda ringkas & tooltip kolom `Pick`/`Ban`), tombol cepat **`★`** tandai Hero Pool di tiap baris, serta mode **`Bandingkan` (`VS`)** ([`HeroCompareModal.jsx`](web/src/components/HeroCompareModal.jsx)) untuk membandingkan statistik, spike/damage, kurva durasi SVG, dan tag mekanik 2 hero sekaligus.

### 3. Adaptive Build v2 (Role/Hero-Aware & Sepatu)
- Ditenagai `web/src/lib/adaptiveBuild.js` berbasis `tags`/`triggers` kurasi (**`58` item terkurasi aktif** termasuk 12 Tier-3 inti Batch 11, 7 base boots `movement`, 12 Battle Spell `battle_spell`, **`chastise-pauldron`**, **`fleeting-time`** `ult_cdr` khusus hero ult-reliant, dan **`flask-of-the-oasis`** khusus Support healer/shield) dengan guard `LEGACY_ITEM_SLUGS` (**`15`** item legacy nonaktif di DB & `sync/sync_data.py` serta difilter di `web/src/lib/itemFilters.js`) dan isolasi ketat agar Battle Spell / item ofensif tidak pernah bocor lintas role atau tipe damage.
- Menampilkan **`1. Sepatu → 2. Counter & Bertahan`** (rekomendasi `boots` kontekstual seperti `Tough Boots`, `Warrior Boots`, `Arcane Boots`, `Swift Boots`, `Magic Boots`) dengan badge item **tap-to-explain** di HP (`ItemBadge.jsx`).
- **Role/Hero-Aware:** saran item menyesuaikan penerima (Tank/Roam vs Fighter vs Marksman vs Mage/Assassin), membedakan ancaman *Magic Burst vs Magic DPS* dan *Phys Skill Burst vs Basic Attack/Crit*, mengaktifkan tag **`anti_burst`**, serta memberi rekomendasi dasar Battle Spell/Emblem.
- **Dukungan Hero Khusus & `mixed`:**
  - **Bane (`bane`):** toggle mini **`Magic | Physical`** (`buildVariant`) langsung di header kartu Build.
  - **Edith (`edith`):** `overrideNote` konversi defense → `3.5 Magic Power` saat *Primal Wrath* (prioritas `thunder-belt` & `oracle`, tanpa item flat magic power).
  - **Marcel (`marcel`):** override defense = damage (tanpa item damage fisik biasa).

### 4. Halaman `Pool` (3 Sub-Tab): Hero Saya, Riwayat & Scan, Mabar / Squad
- **`Hero Saya` (`web/src/pages/HeroPoolPage.jsx`):** grid centang hero per role, **ringkasan cakupan 5 Lane** (menyorot lane kosong), **editor multi-lane flex** (aman untuk hero yang sudah terpilih dengan tombol eksplisit `Hapus dari Pool`), serta `Export Pool` / `Import Pool`.
- **`Riwayat & Scan` (`web/src/components/PersonalStatsPanel.jsx` + `web/src/lib/draftAnalytics.js` + `web/src/lib/calibration.js`):** langsung terbuka penuh dengan tombol utama **`Scan Screenshot`**, riwayat draft backward-compatible (`predictedWinPct`, `W`/`L`, `Hero Saya`, `Lane`, `Musuh Tersulit`, `Export/Import Riwayat`), kalibrasi prediksi `TeamPowerMeter` (guard `< 5` sampel akurasi; **`brierScore`**, **`logLoss`**, dan **`calibrationGap`** per bucket dengan guard `< 10` sampel; saran **`LOGIT_TEMP`** otomatis saat `>= 20` sampel), performa Hero/Lane, **Personal Nemesis**, saran Hero Pool, dan banner lembut **anti-tilt** saat `loseStreak >= 3`.
- **`Mabar / Squad` (`web/src/components/SquadPanel.jsx` + `web/src/lib/squadPlanner.js` + `web/src/lib/lineupPresets.js`):** 100% client-side untuk 2–5 pemain, bagikan pool lewat kode/tautan **`?sq=...`** (auto-pindah ke sub-tab `Mabar / Squad` + pembersihan URL), guard duplikat/self-invite, fallback clipboard aman, optimizer 5 lane unik + kombo sinergi, tombol **`Muat ke Draft 5v5`** dengan sanitasi konflik, serta **Preset Kombo Favorit** (maks 12 preset, simpan/muat 1-tap/hapus & ikut tersinkron di Cloud Sync).

### 5. Post-Match Screenshot Scanner (Lazy-Loaded OCR)
- Modal **`Scan Screenshot`** (`web/src/components/PostMatchScanModal.jsx`, `web/src/lib/screenshotScanner.js`, `web/src/lib/ocrParser.js`) untuk membaca `VICTORY`/`DEFEAT`, skor tim/musuh, durasi (`MM:SS`), kandidat `K/D/A`, dan **auto-deteksi hero yang dimainkan** (`detectHeroFromText` via pencocokan nama/alias terpanjang).
- Menggunakan **`tesseract.js@7.0.0`** yang **strictly lazy-loaded** (`await import('tesseract.js')` — tidak membebani bundle awal `index-*.js` dan tidak masuk `modulepreload`).
- Dilengkapi preprocessing `<canvas>`, satu **deadline timeout 60 detik bersama** + `errorHandler`, pembersihan `worker.terminate()` & `URL.revokeObjectURL`, serta layar konfirmasi 1-tap dengan peringatan `needsReview` bila confidence `< 80%`.

> **Privasi OCR:** Diproses **100% di HP/browser kamu** — gambar screenshot **tidak pernah diunggah** ke server dan tidak pernah disimpan (`dataURL`/blob) ke `localStorage`. *Scan pertama memerlukan koneksi internet singkat untuk memuat model OCR lokal.*

---

## Ringkasan Arsitektur

```text
Rone Arena API v1.16.1 (https://arena.rone.dev/api)
        │
        ▼  (2x/hari UTC via GitHub Actions: .github/workflows/daily-sync.yml)
sync/sync_data.py  [SUPABASE_SECRET_KEY hanya di GitHub Secrets]
        │  [last_known_good · timeline_wr · patch drift detector · smart Discord alert]
        ▼
Supabase PostgreSQL (6 tabel · RLS aktif · publik HANYA SELECT)
        │  (Backup mingguan JSON 90 hari via .github/workflows/weekly-backup.yml)
        ▼  (React 19 + Vite 6 + Tailwind v4 · Publishable Key)
Browser / PWA
  ├── Snapshot meta Supabase  ──► IndexedDB (web/src/lib/idbCache.js + dataCache.js,
  │                               fallback otomatis localStorage saat Private Browsing)
  ├── Data pribadi lokal      ──► localStorage (activeDraft, heroPool, draftHistory, squadMembers)
  └── Post-Match OCR          ──► Lazy chunk tesseract.js v7 (di luar initial bundle)
```

- **Frontend (`web/`):** 4 halaman utama (**Draft 5v5**, **Tier List**, **Hero Pool Pribadi**, **Info & Meta** dengan indikator **cakupan Kurva & Sinergi** `all`/`mythic`), PWA (`manifest.webmanifest`, `web/public/sw.js`), **code splitting `React.lazy`** untuk tab non-default & modal berat (initial load ~**199 KB gzip** / budget 240 KB), komponen bersama (`RoleFilterBar.jsx`, `DraftSlots.jsx`), serta utilitas terpisah (`statsUtils.js`, `adaptiveBuildData.js`, `calibration.js`, `lineupPresets.js`, `curveGeometry.js`, `matchupUtils.js`, `storageKeys.js`).
- **Database (`supabase/`):** 6 tabel publik read-only (`patches` dengan **`gameplan_notes jsonb`** v2.1, `heroes`, `hero_tags`, `hero_stats`, `hero_matchups`, `items`) + 1 tabel privat **`user_profiles`** (`migrations_v20_cloud_sync.sql` + **`lineup_presets jsonb`** di `migrations_v22_lineup_presets_sync.sql`, RLS per `auth.uid()`). Kolom `timeline_wr`, `timeline_lane`, `timeline_total_wr`, dan **`timeline_wr_by_lane JSONB`** di `hero_stats`, kolom `rank_tier` + **`UNIQUE` 6 kolom** di `hero_matchups`, 23 kamus tag sinkron dengan `scoring.js` (dijaga test anti-drift), **`402` matchup manual** (`275` counter + `127` synergy), **`58` items terkurasi aktif**, **`15` item legacy nonaktif (`is_active = false`)**, dan **`0` Battle Spell aktif tanpa tag**.
- **Sync & Guard (`sync/`):** modular (`sync_data.py`, **`http_client.py`**, **`drift.py`**) dengan `RateLimiter` thread-safe, fetch timeline paralel (`ThreadPoolExecutor`, maks 3 worker), aktivasi patch atomik, deduplikasi conflict-key `hero_stats`, no-retry HTTP 4xx selain `429`/`408`, normalisasi `'EXP Lane'`, perlindungan `last_known_good`, pengingat **`gameplan_notes`** saat patch berganti, dan laporan **Patch Drift Detector & Health Audit** ke `$GITHUB_STEP_SUMMARY`.

---

## Workflow GitHub Actions

| Workflow | Jadwal / Trigger | Ringkasan |
| :--- | :--- | :--- |
| [`.github/workflows/daily-sync.yml`](.github/workflows/daily-sync.yml) | Cron `0 2,14 * * *` (09:00 & 21:00 WIB) + `workflow_dispatch` | Menjalankan `sync/sync_data.py`, `timeline_wr` (`all`/`mythic`), **patch drift detector**, health audit summary (`$GITHUB_STEP_SUMMARY`), pengingat `gameplan_notes` saat patch baru, dan notifikasi Discord pintar. |
| [`.github/workflows/weekly-synergy-sync.yml`](.github/workflows/weekly-synergy-sync.yml) | Cron `0 4 * * 0` (Minggu 11:00 WIB) + `workflow_dispatch` | Menarik data **synergy (`/compatibility`)** 1×/minggu untuk `all,mythic` tanpa menimpa kurasi `source='manual'`. |
| [`.github/workflows/weekly-backup.yml`](.github/workflows/weekly-backup.yml) | Cron `0 3 * * 0` (Minggu 10:00 WIB) + `workflow_dispatch` | Mengekspor 6 tabel Supabase (`patches`, `heroes`, `hero_tags`, `hero_stats`, `hero_matchups`, `items`) menggunakan pagination `.range()` ke artifact JSON (`retention-days: 90`). |
| [`.github/workflows/web-ci.yml`](.github/workflows/web-ci.yml) | Push/PR pada `web/**`, `sync/**`, atau workflow ini | Menjalankan 2 job: `test-and-build` (`npm ci`, **`npm run lint`**, `npm run test:scoring`, **`npm run test:helpers`**, `npm run build`, `npm run check:bundle`) dan `sync-safety` (**`ruff check sync`** + **`python -m unittest discover -s sync -p "test_*.py" -v`**). |

---

## Menjalankan & Menguji Secara Lokal

Prasyarat: **Node.js LTS** (20+/22) dan **Python 3.10+** (CI memakai Python 3.12).

### Frontend (`web/`)
1. Salin file environment contoh:
   ```powershell
   Copy-Item web/.env.example web/.env
   ```
2. Isi `web/.env` dari Dashboard Supabase (**Project Settings → API Keys**):
   ```env
   VITE_SUPABASE_URL=https://<PROJECT_REF>.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_<KEY_KAMU>
   ```
   > **PERINGATAN:** HANYA gunakan **Publishable Key (`sb_publishable_...`)** di frontend. Jangan pernah menaruh `SUPABASE_SECRET_KEY` (`sb_secret_...`) di `web/.env` atau meng-commit file `.env`.
3. Install dependency & jalankan server dev:
   ```powershell
   cd web
   npm install
   npm run dev
   ```
   *(Catatan Windows PowerShell: bila `npm.ps1` diblokir ExecutionPolicy, gunakan `npm.cmd`.)*
4. Jalankan lint & seluruh unit test frontend (**ESLint strict 0 error/warning**, **`test:scoring` 70 skenario + Bonus Smart Ban**, serta **`test:helpers` 11 skenario regresi** untuk `curveGeometry`, `matchupUtils`, `ocrParser`, `detectHeroFromText`, `draftSimulator`, `draftHistory`, `gameplan`, `lineupPresets`, `calibration`, dan `laneOverrides`):
   ```powershell
   npm run lint
   npm run test:scoring
   npm run test:helpers
   ```
5. Build produksi, verifikasi budget bundle, & jalankan backtest kalibrasi demo:
   ```powershell
   npm run build
   npm run check:bundle
   npm run backtest -- --demo
   ```

### Worker Sync, Lint & Safety Tests (`sync/` — `PASS [A]–[M]` + concurrency)
```powershell
pip install -r sync/requirements.txt
ruff check sync
python -m unittest discover -s sync -p "test_*.py" -v
python sync/sync_data.py --source mock --dry-run
```
*(Opsional: `python sync/sync_data.py --source live --dry-run` untuk cek konektivitas API live tanpa menulis ke Supabase.)*

---

## Panduan Deploy Publik (Gratis)

Folder yang di-deploy adalah **`web/`**. Sudah disertakan SPA fallback config (`web/vercel.json` untuk Vercel dan `web/public/_redirects` untuk Cloudflare Pages).

### Environment Variables Wajib (Vercel & Cloudflare Pages)
| Nama Variabel | Nilai | Catatan |
| :--- | :--- | :--- |
| `VITE_SUPABASE_URL` | `https://<PROJECT_REF>.supabase.co` | URL proyek Supabase |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_...` | **WAJIB Publishable Key** — JANGAN pakai `sb_secret_...` atau kunci lama `service_role` |

### Opsi A — Vercel
1. Login ke [vercel.com](https://vercel.com) → **Add New → Project** → pilih repo GitHub ini.
2. Atur **Root Directory:** `web`, **Framework Preset:** `Vite`, **Build Command:** `npm run build`, **Output Directory:** `dist`.
3. Isi `VITE_SUPABASE_URL` dan `VITE_SUPABASE_PUBLISHABLE_KEY`, lalu klik **Deploy**.

### Opsi B — Cloudflare Pages
1. Login ke [dash.cloudflare.com](https://dash.cloudflare.com) → **Workers & Pages → Create → Pages → Connect to Git**.
2. Atur **Root directory:** `web`, **Framework preset:** `Vite`, **Build command:** `npm run build`, **Build output directory:** `dist`, dan Node version LTS (`20` atau `22`).
3. Isi `VITE_SUPABASE_URL` dan `VITE_SUPABASE_PUBLISHABLE_KEY`, lalu klik **Save and Deploy**.

> Buka URL hasil deploy di HP → **Add to Home Screen / Instal Aplikasi** agar bisa dipakai sebagai PWA *second-screen*.

---

## Catatan Keterbatasan Saat Ini
- **Rank Tier `immortal`** belum tersedia dari Rone Arena API v1.16.1 (aktif 6 tier: `all`, `epic`, `legend`, `mythic`, `honor`, `glory`).
- **Kurva `timeline_wr`** disinkronkan untuk tier `all` dan `mythic` (134/134 hero per tier) agar kuota request harian tetap hemat; tier lain otomatis fallback (`mythic` → `all`) dengan label sumber transparan.
- **Data `synergy` otomatis** (`/compatibility`) dimatikan di sync harian (`daily-sync.yml`) agar hemat kuota, namun disinkronkan **1×/minggu** untuk `all,mythic` lewat `weekly-synergy-sync.yml` (data kurasi `source='manual'` tetap prioritas utama).
- **Akurasi OCR** bergantung pada ketajaman screenshot dan tidak menyimpan gambar; tetap periksa layar konfirmasi 1-tap sebelum menyimpan bila muncul peringatan `needsReview`.

---

## Disclaimer & Kredit
Aplikasi ML Plus adalah proyek **fan-made, gratis, dan non-komersial**, serta tidak berafiliasi dengan Moonton.

**Data from Rone Arena API. Game data © Moonton.**
