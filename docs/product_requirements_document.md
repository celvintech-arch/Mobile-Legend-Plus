# Product Requirements Document (PRD) — Aplikasi ML Plus (v0.1)

Dokumen ini mendefinisikan kebutuhan produk dari sudut pandang pengguna, kriteria keberhasilan (*acceptance criteria*), serta penanganan kondisi khusus untuk versi **v0.1**. Dokumen ini melengkapi `PLANNING.md`, `ARCHITECTURE_DATA.md`, `SCORING_LOGIC.md`, dan `MVP_CHECKLIST.md`.

---

## 1. Problem Statement & Target Persona

### Masalah Utama
Pemain Mobile Legends: Bang Bang (MLBB) hanya memiliki waktu **20–30 detik per giliran** saat fase *draft pick* untuk menentukan *ban*, memilih hero yang sesuai komposisi tim, dan meng-*counter* hero musuh. Mengandalkan hafalan semata sering berujung pada kesalahan komposisi (misalnya tidak ada *frontliner*, kurang *magic damage*, atau lupa membawa item *anti-heal*).

### Target Persona (v0.1)
- **Pemain Solo Rank (Epic – Mythic):** Ingin tahu hero apa yang paling aman dan efektif dipilih dari daftar hero yang *memang ia kuasai* tanpa perlu menghafal seluruh perubahan *patch*.
- **Pemain Mabar / Squad Kecil:** Memakai satu HP kedua atau laptop di samping layar game untuk diskusi cepat saat *draft pick* berlangsung.

---

## 2. User Stories & Acceptance Criteria

### A. Halaman Draft 5v5 (Halaman Utama)
| ID | User Story | Acceptance Criteria (Kriteria Lulus) |
| :--- | :--- | :--- |
| **US-01** | Sebagai pemain, saya ingin memilih/memasukkan hero *ban* dan *pick* (5 tim, 5 musuh) dengan cepat. | - Pencarian hero berdasarkan nama/alias merespons instan.<br>- Filter *lane* (`Gold`, `EXP`, `Mid`, `Jungle`, `Roam`) tersedia.<br>- Satu hero tidak bisa dipilih dua kali di slot yang berbeda. |
| **US-02** | Sebagai pemain, saya ingin melihat rekomendasi hero terbaik beserta alasannya. | - Daftar rekomendasi terbarui otomatis setiap kali 1 slot *pick/ban* berubah.<br>- Setiap kartu rekomendasi menampilkan minimal 1 alasan singkat (contoh: *counter*, *synergy*, atau *balance*).<br>- Hero dari *Hero Pool* pribadi pengguna mendapat lencana khusus & prioritas bobot. |
| **US-03** | Sebagai pemain, saya ingin melihat rekomendasi *Smart Ban* sebelum giliran *pick*. | - Menampilkan 3–5 saran *ban* prioritas berdasarkan meta *tier* dan ancaman terhadap *hero pool* tim. |
| **US-04** | Sebagai pemain, saya ingin melihat saran item, emblem, dan *battle spell* adaptif. | - Menampilkan *flag* otomatis jika komposisi musuh memicu aturan (contoh: *Anti-Heal* untuk musuh *sustain*, *Purify* untuk padat CC, atau prioritas *Magic/Physical Defense*). |
| **US-05** | Sebagai pemain, saya ingin mengosongkan (*reset*) layar *draft* untuk pertandingan berikutnya. | - Tersedia 1 tombol **Reset Draft** yang mengembalikan seluruh slot ke kondisi kosong dalam 1 ketukan. |

### B. Halaman Hero Pool Pribadi
| ID | User Story | Acceptance Criteria (Kriteria Lulus) |
| :--- | :--- | :--- |
| **US-06** | Sebagai pemain, saya ingin menandai hero andalan saya per *role* tanpa harus *login*. | - Daftar *hero pool* tersimpan otomatis di `localStorage` dan tetap ada setelah halaman di-*refresh*.<br>- Tersedia fitur **Export / Import JSON** sederhana sebagai cadangan manual. |

### C. Halaman Info & Meta
| ID | User Story | Acceptance Criteria (Kriteria Lulus) |
| :--- | :--- | :--- |
| **US-07** | Sebagai pemain, saya ingin tahu seberapa baru data statistik yang sedang dipakai. | - Menampilkan nomor *patch* aktif, jendela data (`1d`/`3d`/`7d`), dan tanggal pembaruan terakhir.<br>- Menampilkan *disclaimer fan-made* serta kredit sumber data wajib (`Data from Rone Arena API. Game data © Moonton.`). |

---

## 3. Alur Pengguna (*User Flow*) & *Edge Cases*

### Alur Utama Saat *Push Rank*
1. *(Sebelum main)* Pemain membuka halaman **Hero Pool** dan mencentang hero andalannya.
2. *(Saat draft mulai)* Pemain membuka halaman **Draft 5v5**, mengetuk *ban/pick* musuh dan tim.
3. Pemain membaca 3–5 kartu rekomendasi teratas dan *flag* item adaptif.
4. *(Setelah draft selesai)* Pemain menekan **Reset Draft** untuk *match* berikutnya.

### Penanganan Kondisi Khusus (*Edge Cases*)
| Kondisi | Perilaku UI yang Diharapkan |
| :--- | :--- |
| **Hero Pool masih kosong** | Rekomendasi tetap berjalan normal menggunakan bobot Meta, Counter, Synergy, dan Balance; tampilkan banner kecil opsional *"Atur Hero Pool agar rekomendasi sesuai gaya mainmu"*. |
| **Pencarian hero tidak ditemukan** | Tampilkan pesan ramah *"Hero tidak ditemukan"* dengan tombol cepat *Reset Pencarian*. |
| **Koneksi terputus / Offline** | Aplikasi tetap menampilkan data terakhir yang sudah di-*cache* di browser disertai lencana halus *"Mode Offline / Data Cache"*. |
| **Data API sumber sempat gagal** | UI tetap memakai snapshot `last_known_good` dari Supabase tanpa menampilkan layar *error* kosong. |
| **Patch baru (Hari 1–3)** | Hero yang terkena *buff/nerf/revamp* menampilkan lencana **`Data patch awal`** agar pemain tahu sampel statistiknya masih bergerak. |

---

## 4. Non-Functional Requirements (NFR)

- **Kecepatan & Performa:** Perhitungan ulang rumus skor di browser berlangsung instan (< 100 ms) setiap kali pengguna mengetuk hero.
- **Responsivitas UI (*Mobile-First*):** Nyaman dioperasikan dengan satu tangan pada layar smartphone (lebar minimal `360px`), tombol *tap* cukup besar untuk menghindari *misclick*.
- **Efisiensi Data (*Egress*):** Mengecek versi `patches` sebelum menarik ulang daftar 134 hero agar hemat kuota *egress* Supabase.
- **Keamanan & Privasi:** Tidak meminta *login*, tidak mengumpulkan data pribadi/akun MLBB, dan hanya memiliki akses baca publik (`SELECT` via RLS).

---

## 5. Success Metrics (KPI Uji Coba v0.1)

Untuk mengevaluasi keberhasilan versi v0.1 setelah diuji dalam **10–15 match ranked asli**:
1. **Kecepatan Input:** Pengguna dapat memasukkan 5 hero *pick* musuh dan membaca rekomendasi dalam **< 15 detik**.
2. **Relevansi Rekomendasi:** Minimal **70% saran hero** di 3 besar terasa masuk akal secara komposisi/counter oleh penguji.
3. **Stabilitas Otomatisasi:** Skrip *sync* harian GitHub Actions berhasil berjalan tanpa kegagalan selama 7 hari berturut-turut.
4. **Kesiapan Offline:** Aplikasi tetap dapat dibuka di HP kedua saat sinyal melemah berkat *cache* PWA.