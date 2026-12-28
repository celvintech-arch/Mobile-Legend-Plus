# Aplikasi ML Plus — Perencanaan Proyek (v0.1)

Dokumen ini adalah panduan utama pengembangan **Aplikasi ML Plus**, sebuah aplikasi pendamping (*companion app*) ala Dota Plus untuk Mobile Legends: Bang Bang (MLBB) yang berfokus membantu pemain mengambil keputusan cepat dan tepat saat **draft pick rank** (jendela waktu 20–30 detik per giliran).

---

## 1. Visi & Tujuan Produk
- **Masalah:** Keputusan saat *draft pick* menentukan separuh jalannya pertandingan, tetapi pemain biasanya hanya mengandalkan hafalan atau insting di tengah waktu yang sempit.
- **Solusi:** Menyediakan alat bantu *second-screen* (Web/PWA) yang cepat, ringan, aman dari aturan *anti-cheat*, dan dapat disesuaikan dengan **hero pool** pribadi pemain.
- **Prinsip Utama:**
  - *Cepat & Minimalis:* Dapat dioperasikan dalam 1–2 ketukan.
  - *Aman:* 100% pasif dan manual (tidak membaca memori, memodifikasi game, atau melakukan otomatisasi input).
  - *Config-Driven:* Data hero, tag mekanik, dan bobot rumus disimpan terpisah dari kode antarmuka agar mudah mengikuti perubahan *patch*.

---

## 2. Ruang Lingkup v0.1 (Scope Terkunci)

| Komponen | Keputusan v0.1 | Alasan / Catatan |
| :--- | :--- | :--- |
| **Platform** | Web App / PWA (*second-screen*, input *tap* manual) | Dapat dibuka di HP kedua/laptop, tanpa *build* APK & nol risiko *anti-cheat*. |
| **Fitur Inti (4 Saja)** | 1. Simulator Draft 5v5<br>2. Rekomendasi *Pick/Ban* (*Counter + Synergy + Balance*)<br>3. Filter *Comfort Hero Pool*<br>4. Saran Item/Emblem/Spell Adaptif | Fokus pada nilai tambah paling berdampak di 20–30 detik *draft pick*. |
| **Akses & Login** | Tanpa *login* (publik, *read-only*) | Data *hero pool* disimpan di `localStorage` masing-masing perangkat. Lebih aman dan praktis untuk pemula. |
| **Monetisasi** | **Tidak ada** (100% gratis, tanpa iklan) | Menghindari hambatan lisensi API komunitas & beban regulasi di tahap awal. |
| **Frontend Stack** | React + Vite + Tailwind CSS (`@tailwindcss/vite`) | Satu bahasa utama (JavaScript), cepat, dan mudah dijadikan PWA. |
| **Database** | Supabase (PostgreSQL) — *free tier* | Relasional, menyediakan API otomatis, serta siap dikembangkan jika kelak butuh *login*/*squad mode*. |
| **Data & Sync** | Rone Arena API + GitHub Actions (Python) | Otomatisasi harian tanpa server 24/7; cadangan `MLBBStats` / `Liquipedia`. |
| **Hosting** | Vercel atau Cloudflare Pages (*free tier*) | Terhubung langsung ke GitHub dengan *auto-deploy*. |

---

## 3. Batasan Legal, Keamanan & Monetisasi (Jangka Panjang)
Meskipun v0.1 bersifat non-komersial, prinsip ini wajib dijaga sejak awal:
1. **Keamanan Akun (*Anti-Cheat*):** Aplikasi tidak boleh menyentuh proses game, membaca layar secara otomatis di perangkat yang sama, atau melakukan *auto-pick/ban*.
2. **Disclaimer & Kredit:** Wajib menampilkan keterangan jelas bahwa aplikasi bersifat *fan-made*, tidak berafiliasi dengan Moonton, serta mencantumkan kredit sumber data (`Data from Rone Arena API. Game data © Moonton.`).
3. **Jika Kelak Dimonetisasi (v1.0+):**
   - Wajib mengurus izin tertulis jika masih memakai API komunitas (atau membangun *adapter* data mandiri).
   - Gunakan format iklan non-intrusif (misalnya *Rewarded Ad / Session Pass* di lobi) — **hindari *interstitial* dan *App Open Ad*** di sekitar momen *draft pick*.
   - Kunci fitur berbayar hanya pada nilai tambah personalisasi (profil *hero pool* tak terbatas, mode *squad*, OCR analitik), bukan data mentah publik.

---

## 4. Roadmap Pengerjaan (Estimasi 5–6 Minggu)

### Fase 0 — Persiapan Lingkungan & Akun (Hari 1–2)
- Instal VS Code, Node.js (LTS), Python, dan Git.
- Buat akun gratis GitHub, Supabase, dan Vercel/Cloudflare Pages.
- Inisialisasi repositori `mlbb-draft-plus` dengan struktur folder modular.

### Fase 1 — Database Supabase & Keamanan (Hari 3–6)
- Buat proyek Supabase dan catat **Project URL**, **`publishable key`**, serta **`secret key`**.
- Buat 6 tabel *config-driven* (`patches`, `heroes`, `hero_tags`, `hero_stats`, `hero_matchups`, `items`).
- Aktifkan **Row Level Security (RLS)** dengan akses publik **`SELECT` saja** (`read-only`).
- Isi *seed* manual awal untuk tag mekanik hero/item inti.

### Fase 2 — Pipeline Data & Otomatisasi Patch (Minggu 2)
- Buat skrip Python di folder `sync/` untuk menarik data statistik, *matchup*, item, dan info *patch*.
- Tambahkan validasi data (*fallback* ke `last_known_good`), jeda sopan (*rate limit*), dan deteksi perubahan *patch*.
- Simpan `secret key` di **GitHub Actions Secrets** dan jadwalkan *workflow* harian 1–2 kali sehari.

### Fase 3 — Frontend & Layar Draft Cepat (Minggu 3–4)
- Inisialisasi proyek React + Vite + Tailwind CSS di folder `web/`.
- Hubungkan `@supabase/supabase-js` memakai **`publishable key`** + mekanisme *cache* lokal berbasis versi *patch*.
- Bangun 3 halaman utama:
  1. **Draft 5v5:** Slot Ban, Pick Tim/Musuh, pencari hero cepat, dan panel rekomendasi instan.
  2. **Hero Pool Pribadi:** Centang hero andalan per *role* (disimpan di `localStorage` + *Export/Import JSON*).
  3. **Info & Meta:** Patch aktif, tanggal pembaruan data, *disclaimer*, dan kredit sumber.

### Fase 4 — Mesin Skor & Item Adaptif (Minggu 4–5)
- Implementasikan rumus skor berbobot di `web/src/lib/scoring.js`.
- Tambahkan alasan singkat pada setiap rekomendasi, fitur **Smart Ban**, dan **Adaptive Build** (anti-heal, Purify, defense).
- Uji dengan 5 skenario komposisi draft berbeda.

### Fase 5 — PWA, Uji Coba & Deploy (Minggu 5–6)
- Tambahkan konfigurasi PWA (*manifest* + *service worker*).
- *Deploy* folder `web/` ke Vercel atau Cloudflare Pages.
- Uji coba dalam **10–15 match ranked asli** untuk evaluasi kecepatan UI dan akurasi rekomendasi.

---

## 5. Backlog Pasca-v0.1 (Ditunda Sementara)
- **v0.2 (Analitik & Ops):** Tombol *Export/Import* *hero pool*, catatan *laning matchup* 2–3 poin, dan notifikasi webhook Discord/Telegram jika *sync* harian gagal.
- **v0.3 (Multi-Perangkat & Mabar):** Aktifkan Supabase Auth (*login*) untuk sinkronisasi lintas HP dan mode **Squad/Mabar** 2–5 pemain.
- **v0.4 (Otomasi & OCR):** Fitur unggah *screenshot* hasil pertandingan (OCR) untuk mengumpulkan data *crowdsourced* 5v5 pribadi.
- **v1.0 (Rilis Komersial Opsional):** Penyelesaian izin data/aset dan integrasi monetisasi non-intrusif.

---

## 6. Dokumen Pendamping
- `ARCHITECTURE_DATA.md` — Skema database Supabase, keamanan RLS, dan alur *sync* otomatis.
- `SCORING_LOGIC.md` — Rumus rekomendasi *draft pick*, *smart ban*, dan aturan item adaptif.
- `MVP_CHECKLIST.md` — Struktur folder dan *checklist* langkah awal untuk mulai *coding*.