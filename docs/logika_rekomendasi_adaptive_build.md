# Logika Mesin Skor Draft Pick & Adaptive Build

Mesin rekomendasi v0.1 dirancang memakai **sistem skoring berbasis bobot** (bukan Deep Learning) agar hasilnya **cepat dijalankan di browser**, mudah di-*tuning*, dan bisa memberikan **alasan singkat** kepada pemain.

---

## 1. Rumus Skor Rekomendasi Hero

Untuk setiap kandidat hero $h$ yang belum di-*pick* maupun di-*ban*, skor total dihitung dengan:

$$S(h) = w_1 C(h, E) + w_2 Y(h, A) + w_3 B(h, A) + w_4 M(h) + w_5 P(h)$$

### Penjelasan Komponen
- **$C(h, E)$ — Counter Score:** Mengukur seberapa efektif hero $h$ melawan hero musuh $E$ yang sudah terpilih. Menggunakan **selisih *win rate* relatif (*delta*)** ditambah kecocokan tag mekanik (contoh: tag `anti_dash` mendapat bonus melawan musuh `dash`).
- **$Y(h, A)$ — Synergy Score:** Mengukur kecocokan kombo hero $h$ dengan hero sekutu $A$ (misalnya kombo *CC + burst*, *setup + follow-up*, atau *support + hyper*).
- **$B(h, A)$ — Team Composition Balance:** Menilai apakah hero $h$ menutup kekurangan tim saat ini:
  - Keseimbangan *Physical vs Magic Damage*.
  - Keberadaan *Frontliner / Initiator*.
  - Jumlah *Crowd Control (CC)*.
  - Kemampuan *Wave Clear* & *Tower Push*.
  - Kurva kekuatan (*Early / Mid / Late Game*).
- **$M(h)$ — Meta Strength:** Skor kekuatan dasar hero di *patch* dan *tier rank* pilihan pengguna (kombinasi *win/pick/ban rate* yang sudah dinormalisasi).
- **$P(h)$ — Player Comfort:** Bonus prioritas jika hero $h$ ada di daftar **`localStorage` Hero Pool** pengguna sesuai *role* yang sedang dicari.

---

## 2. Pembobotan Dinamis Berdasarkan Giliran Pick

Nilai bobot ($w_1 \dots w_5$) menyesuaikan urutan *pick*:

| Fase Draft | Fokus Utama | Karakteristik Bobot |
| :--- | :--- | :--- |
| **First Pick (Pick 1–2)** | Aman, fleksibel, kuat di meta | $w_4$ (Meta) & $w_5$ (Comfort) tinggi; $w_1$ (Counter) rendah karena musuh belum banyak memilih. |
| **Mid Pick (Pick 3–4)** | Menutup kekurangan & mulai merespons musuh | Semua bobot seimbang antara Counter, Synergy, dan Balance. |
| **Last Pick (Pick 5)** | Hukuman tajam ke komposisi musuh | $w_1$ (Counter) & $w_3$ (Balance) paling dominan. |

---

## 3. Format Output Kartu Rekomendasi
Agar terbaca dalam hitungan detik, setiap kartu rekomendasi hanya menampilkan:
1. **Nama & Ikon Hero + Role**
2. **Skor & Lencana Status** (contoh: `Strong Counter`, `Hero Andalan`, `Tren Naik`, atau `Data Patch Awal`)
3. **1–2 Alasan Singkat** (contoh: *"Menekan mobilitas Ling • Menambah magic damage tim"*)

---

## 4. Logika Smart Ban
Menyarankan daftar *ban* prioritas berdasarkan gabungan:
1. Hero dengan *ban rate* dan *trend velocity* tertinggi di *tier rank* pilihan.
2. Hero yang tercatat sebagai **hard counter** terhadap *hero pool* utama yang disimpan pengguna.

---

## 5. Aturan Rekomendasi Item, Emblem & Battle Spell Adaptif
Berjalan otomatis berdasarkan komposisi 5 hero musuh:

| Kondisi Komposisi Musuh | Rekomendasi Adaptif Otomatis |
| :--- | :--- |
| **≥ 2 hero dengan tag `regen` / `heal` / `shield`** | Tampilkan *flag* prioritas item **Anti-Heal** (*Sea Halberd / Glowing Wand / Dominance Ice*). |
| **≥ 3 hero dengan tag `hard_cc` / `burst_cc`** | Sarankan Battle Spell **Purify** (untuk *core/marksman/mage*) dan *flag* sepatu *Tough Boots*. |
| **Dominasi `magic_damage` (≥ 60% sumber damage)** | Sarankan prioritas **Magic Defense** (*Athena's Shield / Radiant Armor*). |
| **Dominasi `physical_damage` / `dps`** | Sarankan prioritas **Physical Defense** (*Antique Cuirass / Blade Armor / Dominance Ice*). |
| **Dominasi `dash` / `assassin`** | Beri catatan *item survivability* (*Winter Crown / Wind of Nature / Immortality*). |