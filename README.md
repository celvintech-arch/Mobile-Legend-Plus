# Aplikasi ML Plus — Draft Helper MLBB (v1.0a)

Aplikasi pendamping (*second-screen* Web/PWA) non-komersial dan *fan-made* untuk membantu keputusan cepat saat **draft pick rank** Mobile Legends: Bang Bang (20–30 detik per giliran), sekaligus evaluasi pasca-pertandingan dan perencanaan squad mabar.

> **Versi saat ini:** `v1.0a` (commit `063d72d`) • **Patch aktif:** `2.2.38`
>
> **Prinsip Keamanan Akun:** 100% pasif dan input manual di perangkat terpisah (HP kedua/laptop). Aplikasi ini **tidak** membaca memori game, tidak memodifikasi klien game, dan tidak melakukan otomatisasi input.

---

## Fitur Aktif (`v1.0a`)

### 1. Draft 5v5, Smart Ban & Simulasi
- Rekomendasi pick 5v5 berbasis mesin skor pure JS (`web/src/lib/scoring.js`) dengan bobot C-Y-B-M-P, kesesuaian `targetLane` aktif, prioritas Hero Pool spesifik-lane, evaluasi celah komposisi (termasuk arah rekomendasi item *Anti-Heal*), serta tab **Smart Ban**.
- **Team Power Meter & Power Curve `timeline_wr` (`web/src/lib/powerCurve.js`):** grafik mini inline SVG 6 titik (`10–12m` s.d. `20+m`) berbasis data `timeline_wr` dari Rone Arena API untuk tier `all` & `mythic` (fallback otomatis `tier → mythic → all`) lengkap dengan *timing verdict*.
- **5 Kartu Duel Lane (`web/src/lib/laneDuels.js`):** tab `Duel` saat 5v5 penuh yang memetakan 5 lane unik (`EXP`, `Jungle`, `Mid`, `Gold`, `Roam`), status (`Unggul` / `Seimbang` / `Waspada`), sumber keunggulan, dan 1 kalimat taktik cepat.
- **Gameplan Patch `2.2.38` (`web/src/lib/gameplan.js`):** panduan objektif/tempo kontekstual (EXP scaling, risiko early invade +20% damage jungle sendiri, Golden Turret Hybrid Defense, respawn 18 menit pertama) ditambah micro-reference **Retribution dinamis** (`1000 + 200 × menit`).
- Dilengkapi `DraftSimulatorBar`, `QuickDraftBar`, tombol `Simpan` draft (guard anti-duplikat), serta berbagi tautan draft (`web/src/lib/draftShare.js`).

### 2. Tier List & Sinyal Meta
- Halaman **Tier List** (`web/src/pages/TierListPage.jsx`) dengan 6 rank tier aktif (`all`, `epic`, `legend`, `mythic`, `honor`, `glory`).
- Lencana otomatis **`Trap Pick`** dan **`Hidden Gem`** dari `classifyMetaSignal(...)` yang memperhitungkan `win_rate`, `pick_rate`, `ban_rate`, serta guard minimum `sample_confidence` per tier.

### 3. Adaptive Build v2 (Role/Hero-Aware)
- Ditenagai `web/src/lib/adaptiveBuild.js` berbasis `tags`/`triggers` kurasi (35 item terkurasi, termasuk **`chastise-pauldron`** untuk anti-attack speed/burst dan **`fleeting-time`** `ult_cdr` khusus hero ult-reliant).
- **Role/Hero-Aware:** saran item menyesuaikan penerima (Tank/Roam vs Fighter vs Marksman vs Mage/Assassin), membedakan ancaman *Magic Burst vs Magic DPS* dan *Phys Skill Burst vs Basic Attack/Crit*, mengaktifkan tag **`anti_burst`**, serta memberi rekomendasi dasar Battle Spell/Emblem.
- **Dukungan Hero Khusus & `mixed`:**
  - **Bane (`bane`):** toggle mini **`Magic | Physical`** (`buildVariant`) langsung di header kartu Build.
  - **Edith (`edith`):** `overrideNote` konversi defense → `3.5 Magic Power` saat *Primal Wrath* (prioritas `thunder-belt` & `oracle`, tanpa item flat magic power).
  - **Marcel (`marcel`):** override defense = damage (tanpa item damage fisik biasa).

### 4. Outcome Loop (`W`/`L`), `Statistik Saya` & Anti-Tilt
- Riwayat draft (`web/src/lib/draftHistory.js`, backward-compatible) menyimpan `predictedWinPct`, tombol 1-ketuk **`W` / `L`**, detail opsional (`Hero Saya`, `Lane`, `Musuh Tersulit`), serta **Export/Import JSON** tervalidasi.
- Panel **`Statistik Saya`** (`web/src/components/PersonalStatsPanel.jsx` + `web/src/lib/draftAnalytics.js`): ringkasan WR & streak, **kalibrasi prediksi `TeamPowerMeter`** (guard `< 5` sampel), performa Hero & 5 Lane, **Personal Nemesis**, saran tambah/tinjau Hero Pool, dan banner lembut **anti-tilt** saat `loseStreak >= 3`.

### 5. Squad / Mabar Mode (Tanpa Login)
- Panel **`Squad`** (`web/src/components/SquadPanel.jsx` + `web/src/lib/squadPlanner.js`) 100% client-side untuk 2–5 pemain.
- Bagikan Hero Pool lewat kode/tautan **`?sq=...`** (auto-import saat link dibuka + pembersihan URL via `replaceState`), guard duplikat/self-invite, fallback clipboard aman, optimizer pembagian 5 lane unik + kombo sinergi hero, dan tombol **`Muat ke Draft 5v5`** dengan sanitasi konflik ban/pick.

### 6. Post-Match Screenshot Scanner (Lazy-Loaded OCR)
- Modal **`Scan Screenshot`** (`web/src/components/PostMatchScanModal.jsx`, `web/src/lib/screenshotScanner.js`, `web/src/lib/ocrParser.js`) untuk membaca `VICTORY`/`DEFEAT`, skor tim/musuh, durasi (`MM:SS`), dan kandidat `K/D/A`.
- Menggunakan **`tesseract.js@7.0.0`** yang **strictly lazy-loaded** (`await import('tesseract.js')` — tidak membebani bundle awal `index-*.js` dan tidak masuk `modulepreload`).
- Dilengkapi preprocessing `<canvas>`, timeout guard 60 detik + `errorHandler`, pembersihan `worker.terminate()` & `URL.revokeObjectURL`, serta layar konfirmasi 1-tap dengan peringatan `needsReview` bila confidence `< 80%`.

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
  ├── Data pribadi lokal      ──► localStorage (heroPool, draftHistory, squadMembers)
  └── Post-Match OCR          ──► Lazy chunk tesseract.js v7 (di luar initial bundle)
```

- **Frontend (`web/`):** 4 halaman utama (**Draft 5v5**, **Tier List**, **Hero Pool Pribadi**, **Info & Meta**), PWA (`manifest.webmanifest`, `web/public/sw.js`), serta pemisahan chunk ketat (`vendor-react`, `vendor-supabase`, `vendor-icons`, dan lazy chunk OCR terpisah).
- **Database (`supabase/`):** 6 tabel (`patches`, `heroes`, `hero_tags`, `hero_stats`, `hero_matchups`, `items`), kolom `timeline_wr`, `timeline_lane`, `timeline_total_wr` di `hero_stats`, 23 kamus tag sinkron dengan `scoring.js` (dijaga test anti-drift), serta RLS *read-only* publik.
- **Sync & Guard (`sync/`):** `sync/sync_data.py` menormalisasi `'EXP Lane'`, melindungi data `last_known_good` saat skip/timeout/429, menghindari *cooldown deadlock* pada run 2×/hari (refresh `timeline_wr` di run pagi UTC, skip key terisi di run sore UTC kecuali `--force-timeline`), dan menghasilkan laporan **Patch Drift Detector & Health Audit** ke `$GITHUB_STEP_SUMMARY`.

---

## Workflow GitHub Actions

| Workflow | Jadwal / Trigger | Ringkasan |
| :--- | :--- | :--- |
| [`.github/workflows/daily-sync.yml`](.github/workflows/daily-sync.yml) | Cron `0 2,14 * * *` (09:00 & 21:00 WIB) + `workflow_dispatch` | Menjalankan `sync/sync_data.py`, `timeline_wr` (`all`/`mythic`), **patch drift detector**, health audit summary (`$GITHUB_STEP_SUMMARY`), dan notifikasi Discord pintar bila ada patch baru, fallback, anomali tag/lane, hero baru/berubah, atau pergeseran meta ekstrem. |
| [`.github/workflows/weekly-backup.yml`](.github/workflows/weekly-backup.yml) | Cron `0 3 * * 0` (Minggu 10:00 WIB) + `workflow_dispatch` | Mengekspor 6 tabel Supabase (`patches`, `heroes`, `hero_tags`, `hero_stats`, `hero_matchups`, `items`) menggunakan pagination `.range()` ke artifact JSON (`retention-days: 90`). |
| [`.github/workflows/web-ci.yml`](.github/workflows/web-ci.yml) | Push/PR pada `web/**`, `sync/**`, atau workflow ini | Menjalankan 2 job: `test-and-build` (`npm ci`, `npm run test:scoring`, `npm run build`) dan `sync-safety` (`python sync/test_sync_safety.py`). |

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
4. Jalankan seluruh unit test frontend (34 skenario + Bonus Smart Ban, termasuk Power Curve, Lane Duels, Personal Analytics, Squad Planner, Bane/Edith, anti-drift 23 tag `schema.sql`, `ocrParser`, dan `draftHistory`):
   ```powershell
   npm run test:scoring
   ```
5. Build produksi:
   ```powershell
   npm run build
   ```

### Worker Sync & Safety Tests (`sync/`)
```powershell
pip install -r sync/requirements.txt
python sync/test_sync_safety.py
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
- **Data `synergy` otomatis** (`/compatibility`) default mati (`SYNC_COMPATIBILITY=false`) agar hemat request; tetap mengandalkan kurasi manual & bonus komplementer tag.
- **Akurasi OCR** bergantung pada ketajaman screenshot dan tidak menyimpan gambar; tetap periksa layar konfirmasi 1-tap sebelum menyimpan bila muncul peringatan `needsReview`.

---

## Disclaimer & Kredit
Aplikasi ML Plus adalah proyek **fan-made, gratis, dan non-komersial**, serta tidak berafiliasi dengan Moonton.

**Data from Rone Arena API. Game data © Moonton.**
