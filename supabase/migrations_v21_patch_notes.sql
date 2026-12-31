-- Aplikasi ML Plus — v2.1 Dynamic Patch Notes untuk Gameplan
-- Kolom opsional agar update catatan makro & Retribution tiap patch baru
-- tidak lagi membutuhkan deploy ulang frontend.

alter table public.patches
  add column if not exists gameplan_notes jsonb default null;

comment on column public.patches.gameplan_notes is
  'Daftar string catatan makro patch aktif (array JSON). Jika null/kosong, frontend memakai fallback lokal.';
