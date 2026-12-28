# Aplikasi ML Plus — Draft Helper MLBB (v0.1)

Aplikasi pendamping (*second-screen* Web/PWA) non-komersial dan *fan-made* untuk membantu keputusan cepat saat **draft pick rank** Mobile Legends: Bang Bang (20–30 detik per giliran).

> **Prinsip Keamanan Akun:** 100% pasif dan input manual di perangkat terpisah (HP kedua/laptop). Aplikasi ini **tidak** membaca memori game, tidak memodifikasi klien game, dan tidak melakukan otomatisasi input.

---

## Ringkasan Arsitektur (Fase 1–5)

```text
Rone Arena API v1.16.1 (https://arena.rone.dev/api)
        │
        ▼  (otomatis 2x/hari via GitHub Actions: .github/workflows/daily-sync.yml)
sync/sync_data.py  [SUPABASE_SECRET_KEY hanya di GitHub Secrets]
        │  [Validasi last_known_good · hero_tags read-only · matchups source='stats']
        ▼
Supabase PostgreSQL (6 tabel · RLS aktif · publik HANYA SELECT)
        │
        ▼  (Web React + Vite + Tailwind v4 memakai Publishable Key + smart cache)
Browser / PWA (Hero Pool pribadi disimpan di localStorage perangkat)
```

- **Fase 1:** Skema 6 tabel *config-driven* + RLS *read-only* + GRANT `service_role` di `supabase/schema.sql`.
- **Fase 2:** Pipeline sync harian Python (`sync/sync_data.py`) + workflow `.github/workflows/daily-sync.yml` (134 hero, 6 rank tier aktif: `all`, `epic`, `legend`, `mythic`, `honor`, `glory`; 215 item/spell/emblem).
- **Fase 3:** Frontend React 19 + Vite 6 + Tailwind CSS v4 (`web/`) dengan 3 halaman: **Draft 5v5**, **Hero Pool Pribadi**, dan **Info & Meta**, lengkap dengan smart cache hemat egress & fallback offline.
- **Fase 4:** Mesin skor pure JS (`web/src/lib/scoring.js`), **Smart Ban**, **Adaptive Build Advisor** (`web/src/lib/adaptiveBuild.js` berbasis `tags`/`triggers`, bukan default `category='defense'`), serta 5 skenario uji otomatis.
- **Fase 5:** PWA dasar (`manifest.webmanifest`, ikon SVG + PNG 180/192/512, Service Worker produksi di `web/public/sw.js`), code splitting (`manualChunks`), SPA fallback config, audit keamanan, dan panduan deploy.

---

## Menjalankan Secara Lokal

Prasyarat: **Node.js LTS** (20+) dan **Python 3.10+**.

### Frontend (`web/`)
1. Salin file environment contoh:
   ```powershell
   Copy-Item web/.env.example web/.env
   ```
2. Isi `web/.env` dengan kredensial dari Dashboard Supabase (**Project Settings → API Keys**):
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
4. Jalankan uji otomatis mesin skor (5 skenario + bonus Smart Ban):
   ```powershell
   npm run test:scoring
   ```
5. Build produksi:
   ```powershell
   npm run build
   ```

### Worker Sync (`sync/`)
```powershell
pip install -r sync/requirements.txt
python sync/sync_data.py --source mock --dry-run
python sync/sync_data.py --source live --dry-run
```

---

## Panduan Deploy Publik (Gratis)

Folder yang di-deploy adalah **`web/`**. Sudah disertakan SPA fallback config (`web/vercel.json` untuk Vercel dan `web/public/_redirects` untuk Cloudflare Pages).

### Environment Variables Wajib (Vercel & Cloudflare Pages)
Tambahkan 2 variabel ini di pengaturan proyek hosting:
| Nama Variabel | Nilai | Catatan |
| :--- | :--- | :--- |
| `VITE_SUPABASE_URL` | `https://<PROJECT_REF>.supabase.co` | URL proyek Supabase |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_...` | **WAJIB Publishable Key** — JANGAN pakai `sb_secret_...` atau kunci lama `service_role` |

### Opsi A — Deploy ke Vercel
1. Login ke [vercel.com](https://vercel.com) → **Add New → Project** → pilih repo GitHub ini.
2. Atur konfigurasi build:
   - **Root Directory:** `web`
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Isi **Environment Variables** (`VITE_SUPABASE_URL` dan `VITE_SUPABASE_PUBLISHABLE_KEY`), lalu klik **Deploy**.

### Opsi B — Deploy ke Cloudflare Pages
1. Login ke [dash.cloudflare.com](https://dash.cloudflare.com) → **Workers & Pages → Create → Pages → Connect to Git**.
2. Pilih repo GitHub ini dan atur:
   - **Root directory:** `web`
   - **Framework preset:** `Vite`
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
   - **Node version:** LTS (mis. `NODE_VERSION=20` atau `22` bila perlu)
3. Isi **Environment Variables** (`VITE_SUPABASE_URL` dan `VITE_SUPABASE_PUBLISHABLE_KEY`), lalu klik **Save and Deploy**.

> Setelah deploy selesai, buka URL di HP → menu browser → **Add to Home Screen / Instal Aplikasi** agar bisa dipakai seperti aplikasi native saat push rank.

---

## Catatan Keterbatasan Data v0.1
- **Rank Tier `immortal`** belum tersedia dari Rone Arena API v1.16.1 (saat ini aktif 6 tier: `all`, `epic`, `legend`, `mythic`, `honor`, `glory`).
- **Data `synergy` otomatis** dimatikan default agar hemat kuota request API (`SYNC_COMPATIBILITY=false`); sementara mengandalkan kurasi manual & bonus komplementer tag.
- **Kategori `items` default `'defense'`:** equipment baru dari `/academy/equipment` tidak membawa kategori/harga. Filter Adaptive Build selalu memakai kolom kurasi `tags` dan `triggers`.

---

## Checklist Uji Coba Mabar (10–15 Match Ranked)

Gunakan daftar ini saat menguji langsung sebagai *second-screen* di samping game:
- [ ] **Akurasi Rekomendasi:** Catat hero yang sarannya terasa aneh / belum masuk akal (kemungkinan belum punya `hero_tags` manual atau perlu review `hero_matchups` manual).
- [ ] **Kecepatan Tap (≤ 20 detik):** Catat tombol atau alur mana yang terasa lambat / rawan *misclick* di layar HP saat memilih ban & 5 pick musuh.
- [ ] **Adaptive Build:** Pastikan flag *Anti-Heal*, *Purify*, dan prioritas *Defense* terasa membantu & relevan.
- [ ] **Hero Pool & Export:** Pastikan centang Hero Pool tidak hilang setelah tab ditutup/refresh, dan file Export JSON bekerja.
- [ ] **Workflow Sync Harian:** Cek tab **GitHub Actions → Daily MLBB Data Sync** selama 7 hari berturut-turut untuk memastikan status selalu hijau dan `last_synced_at` di halaman **Info & Meta** terbarui.
- [ ] **Kesiapan Offline/PWA:** Coba buka aplikasi dari ikon Home Screen saat sinyal lemah untuk memastikan app shell & data cache tetap tampil rapi.

---

## Disclaimer & Kredit
Aplikasi ML Plus adalah proyek **fan-made, gratis, dan non-komersial**, serta tidak berafiliasi dengan Moonton.

**Data from Rone Arena API. Game data © Moonton.**
