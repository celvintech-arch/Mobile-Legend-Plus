-- Aplikasi ML Plus — v2.2 Cloud Sync untuk Preset Lineup / Kombo Favorit
-- Menambahkan kolom opsional `lineup_presets` pada `public.user_profiles`.

alter table public.user_profiles
  add column if not exists lineup_presets jsonb not null default '[]'::jsonb;

comment on column public.user_profiles.lineup_presets is
  'Daftar preset kombo/lineup favorit pemain (maks 12 preset).';
