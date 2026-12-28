# Arsitektur Data, Supabase & Pipeline Sync

Dokumen ini menjelaskan alur data *decoupled* agar aplikasi **tetap cepat (milidetik)**, **aman tanpa login**, dan **tahan gangguan API pihak ketiga**.

---

## 1. Diagram Alur Sistem

```text
Rone Arena API / MLBBStats / Liquipedia (Sumber Eksternal)
        │
        ▼  (berjalan otomatis 1–2x/hari via GitHub Actions)
Skrip Sync Python (memakai Secret Key HANYA di GitHub Secrets)
        │  [Validasi data → jika gagal, pertahankan last_known_good]
        ▼
Supabase PostgreSQL (RLS aktif: publik HANYA bisa SELECT)
        │
        ▼  (Web React/Vite memakai Publishable Key + cache versi patch)
Browser / HP Pemain (Hero Pool pribadi tersimpan di localStorage)
```

*Catatan:* Browser pengguna **tidak pernah** memanggil API statistik eksternal secara langsung saat *draft pick*.

---

## 2. Skema Tabel Supabase (6 Tabel *Config-Driven*)

Pemisahan antara data statistik otomatis dan tag mekanik kurasi manual bertujuan agar pembaruan harian tidak menimpa aturan mekanik buatanmu.

| Nama Tabel | Kolom Utama | Sumber Data | Keterangan |
| :--- | :--- | :--- | :--- |
| **`patches`** | `id`, `version`, `release_date`, `active_window` (`1d`/`3d`/`7d`), `is_active`, `updated_at` | Sync + Review Admin | Mengatur versi *patch* aktif dan jadi penanda *cache* browser. |
| **`heroes`** | `id`, `name`, `slug`, `roles`, `lanes`, `aliases`, `icon_url` | Sync + Manual (hero baru) | Data master sekitar 134 hero MLBB. |
| **`hero_tags`** | `hero_id`, `tags` (`anti_heal`, `dash`, `anti_dash`, `burst`, `cc`, `shield`, `frontliner`, `wave_clear`, `magic`, `physical`) | **Kurasi Manual** | Tidak boleh ditimpa skrip *sync* harian. |
| **`hero_stats`** | `hero_id`, `patch_id`, `rank_tier`, `time_window`, `win_rate`, `pick_rate`, `ban_rate`, `updated_at` | **Sync Otomatis** | Menyimpan statistik meta harian per *tier* dan jendela waktu. |
| **`hero_matchups`** | `hero_id`, `target_hero_id`, `type` (`counter` / `synergy`), `delta_score`, `reason` | Sync + Override Manual | Memakai *relative win rate* (*delta*), bukan *win rate* mentah. |
| **`items`** | `id`, `name`, `category` (`item`/`emblem`/`spell`), `tags`, `note` | Sync + Kurasi Manual | Digunakan untuk mesin rekomendasi *build* adaptif. |

---

## 3. Aturan Keamanan Supabase (Wajib Sejak Hari Pertama)

1. **Format Kunci API Terbaru:**
   - **`publishable key` (`sb_publishable_...`)**: Aman ditaruh di kode frontend (`web/.env`).
   - **`secret key` (`sb_secret_...`)**: **Hanya** disimpan di *GitHub Actions Secrets* untuk skrip `sync/`. Jangan pernah ditaruh di kode frontend atau di-*commit* ke repositori.
2. **Aktifkan RLS (*Row Level Security*) di Semua 6 Tabel:**
   - Cabut akses tulis dari publik (`REVOKE ALL` dari `anon` dan `authenticated`).
   - Berikan izin baca saja (`GRANT SELECT`) dengan kebijakan:
     ```sql
     ALTER TABLE public.heroes ENABLE ROW LEVEL SECURITY;
     REVOKE ALL ON TABLE public.heroes FROM anon, authenticated;
     GRANT SELECT ON TABLE public.heroes TO anon, authenticated;

     CREATE POLICY "Publik hanya boleh baca data hero"
       ON public.heroes FOR SELECT
       TO anon, authenticated
       USING (true);
     ```
3. **Penghematan Kuota & *Anti-Pause*:**
   - Browser mengecek kolom `version` / `updated_at` pada tabel `patches` terlebih dahulu. Jika sama dengan *cache* lokal, tidak perlu menarik ulang data 134 hero.
   - Aktivitas *cron job* harian GitHub Actions sekaligus mencegah proyek *free tier* Supabase terkena jeda otomatis (*pause* setelah 7 hari tidak ada aktivitas).
   - Lakukan cadangan manual (`pg_dump` atau ekspor CSV) secara berkala.

---

## 4. Strategi Mengikuti Patch Notes & Perubahan Meta Cepat

| Jenis Perubahan | Mekanisme Penanganan |
| :--- | :--- |
| **Statistik Meta Harian** | 100% otomatis via GitHub Actions. Melacak lonjakan *pick/ban rate* (*trend velocity*) untuk mendeteksi hero *hidden OP*. |
| **Hari 1–3 Patch Baru** | Skrip otomatis beralih membaca jendela `Past 1 day` atau `Past 3 days` agar tidak tercampur statistik *patch* lama. Setelah stabil, kembali ke `Past 7 days`. |
| **Revamp / Buff / Nerf Besar** | Semi-otomatis: deteksi entri *patch* baru dari Liquipedia / API, lalu admin melakukan *review* singkat (10–30 menit) untuk menyesuaikan `hero_tags` atau catatan `items`. |
| **Kegagalan API Sumber** | Skrip melakukan pengecekan jumlah hero & kekosongan data. Jika gagal, proses dibatalkan dan data `last_known_good` tetap dipertahankan. |

---

## 5. Penanganan *Noise* Statistik
- **Filter *Pick Rate* Rendah:** Abaikan hero dengan sampel sangat kecil (misalnya `pick_rate < 0.3%`) dari daftar rekomendasi meta umum agar tidak bias oleh pemain *specialist*.
- **Skoring Hibrida (*Cold-Start* Hero Baru/Revamp):**
  $$S_{\text{meta}}(h) = \alpha \cdot S_{\text{stat}}(h) + (1 - \alpha) \cdot S_{\text{mekanik}}(h), \quad \alpha = \frac{n}{n + k}$$
  Saat sampel ($n$) masih kecil, skor otomatis lebih mengandalkan aturan mekanik. Begitu sampel memadai, statistik nyata mengambil alih.