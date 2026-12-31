-- ============================================================================
-- Aplikasi ML Plus — Migrasi Opsional v2.0: Cloud Sync Pribadi (Supabase Auth)
-- File   : supabase/migrations_v20_cloud_sync.sql
-- Tujuan : Menyimpan data pribadi opsional (heroPool, draftHistory,
--          squadMembers, prefs) lintas perangkat untuk pengguna yang login.
--
-- KEAMANAN (FAIL-CLOSED):
-- - TIDAK menyentuh 6 tabel publik read-only (`patches`, `heroes`, `hero_tags`,
--   `hero_stats`, `hero_matchups`, `items`).
-- - RLS ketat: setiap baris HANYA dapat dibaca/ditulis oleh pemiliknya sendiri
--   (`auth.uid() = user_id`). Pengguna anonim tidak memiliki akses sama sekali.
-- - Aman dijalankan ulang (idempotent).
--
-- Cara pakai:
-- 1. Dashboard Supabase -> Authentication -> Providers -> pastikan Email (Magic Link) aktif.
-- 2. SQL Editor -> New query -> tempel seluruh isi file ini -> Run.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.user_profiles (
  user_id       UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name  TEXT NOT NULL DEFAULT 'Saya',
  hero_pool     JSONB NOT NULL DEFAULT '{}'::jsonb,
  draft_history JSONB NOT NULL DEFAULT '[]'::jsonb,
  squad_members JSONB NOT NULL DEFAULT '[]'::jsonb,
  prefs         JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.user_profiles IS
  'Snapshot opsional data pribadi pengguna (Hero Pool, Riwayat, Squad, Preferensi) untuk sinkronisasi lintas perangkat.';

-- Reuse fungsi public.set_updated_at() dari schema.sql bila tersedia
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.proname = 'set_updated_at'
  ) THEN
    DROP TRIGGER IF EXISTS trg_user_profiles_updated_at ON public.user_profiles;
    CREATE TRIGGER trg_user_profiles_updated_at
      BEFORE UPDATE ON public.user_profiles
      FOR EACH ROW
      EXECUTE FUNCTION public.set_updated_at();
  END IF;
END $$;

ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_profiles FORCE ROW LEVEL SECURITY;

-- Hapus akses publik / anonim sepenuhnya & batasi hak authenticated hanya DML yang dipakai RLS
REVOKE ALL ON TABLE public.user_profiles FROM anon;
REVOKE ALL ON TABLE public.user_profiles FROM public;
REVOKE ALL ON TABLE public.user_profiles FROM authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.user_profiles TO authenticated;

-- Policy fail-closed: hanya pemilik baris (`(select auth.uid()) = user_id`)
DROP POLICY IF EXISTS user_profiles_select_own ON public.user_profiles;
CREATE POLICY user_profiles_select_own
  ON public.user_profiles
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS user_profiles_insert_own ON public.user_profiles;
CREATE POLICY user_profiles_insert_own
  ON public.user_profiles
  FOR INSERT
  TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS user_profiles_update_own ON public.user_profiles;
CREATE POLICY user_profiles_update_own
  ON public.user_profiles
  FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS user_profiles_delete_own ON public.user_profiles;
CREATE POLICY user_profiles_delete_own
  ON public.user_profiles
  FOR DELETE
  TO authenticated
  USING ((select auth.uid()) = user_id);
