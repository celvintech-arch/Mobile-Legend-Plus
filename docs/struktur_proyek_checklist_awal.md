# Struktur Repositori & Checklist Eksekusi Pemula

Panduan praktis untuk langsung memulai **Aplikasi ML Plus** dari nol hingga siap tayang sebagai v0.1.

---

## 1. Struktur Folder Proyek

```text
mlbb-draft-plus/
├── .github/
│   └── workflows/
│       └── daily-sync.yml     # Jadwal otomatis GitHub Actions (1–2x/hari)
├── supabase/
│   ├── schema.sql             # Pembuatan 6 tabel + aturan RLS read-only
│   └── seed_tags.sql          # Data awal tag mekanik & item adaptif (manual)
├── sync/
│   ├── requirements.txt       # Library Python (requests, supabase, dll.)
│   └── sync_data.py           # Skrip penarik API + validasi last_known_good
├── web/
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js         # Plugin React & @tailwindcss/vite
│   └── src/
│       ├── lib/
│       │   ├── supabase.js    # Koneksi Supabase pakai publishable key
│       │   └── scoring.js     # Mesin rumus skor & adaptive build
│       ├── components/        # Slot Draft, Hero Picker, Kartu Rekomendasi
│       ├── pages/             # DraftPage, HeroPoolPage, InfoMetaPage
│       ├── App.jsx
│       └── main.jsx
└── README.md
```

---

## 2. Checklist Langkah Pertama (Minggu 1)

- [ ] Instal **VS Code**, **Node.js (LTS)**, **Python**, dan **Git**.
- [ ] Buat akun gratis di **GitHub**, **Supabase**, dan **Vercel** (atau **Cloudflare Pages**).
- [ ] Buat repositori GitHub bernama `mlbb-draft-plus` dan siapkan struktur folder di atas.
- [ ] Buat 1 proyek Supabase baru, lalu simpan di catatan aman:
  - `SUPABASE_URL`
  - `SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_...`)
  - `SUPABASE_SECRET_KEY` (`sb_secret_...`)
- [ ] Jalankan `supabase/schema.sql` di *SQL Editor* Supabase dan pastikan RLS aktif di seluruh 6 tabel.
- [ ] Pastikan minimal 10 hero contoh dapat dibaca dari browser/frontend memakai `publishable key`.

---

## 3. Checklist Pengujian Sebelum Dipakai Rank (Fase 4–5)

- [ ] Uji 5 skenario draft berbeda di `scoring.js`:
  1. Musuh penuh hero *dash* / mobilitas tinggi.
  2. Musuh penuh *heal / shield / sustain*.
  3. Tim sendiri kekurangan *magic damage*.
  4. Tim sendiri tidak punya *frontliner / initiator*.
  5. Pengguna sudah mengisi *hero pool* pribadi (memastikan hero andalan naik ke atas).
- [ ] Uji kecepatan UI di layar HP: memilih 10 hero (*pick/ban*) terasa lancar dan nyaman tanpa *misclick*.
- [ ] Pastikan `localStorage` tetap menyimpan *hero pool* setelah halaman di-*refresh*.
- [ ] Pastikan tombol/teks kredit sumber data & *disclaimer fan-made* tampil jelas di halaman Info.
- [ ] Uji *workflow* GitHub Actions berjalan sukses (*hijau*) dan memperbarui `hero_stats`.