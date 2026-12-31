/**
 * Opt-in Cloud Sync Client (Supabase Auth Magic Link + tabel `user_profiles` ber-RLS).
 *
 * Client auth dibuat terpisah dari `supabase.js` (read-only publik) sehingga
 * pengguna tanpa login tetap 100% lokal (zero auth overhead).
 */
import { createClient } from '@supabase/supabase-js'
import { isSupabaseConfigured } from './supabase'

let _authClient = null

export function isCloudSyncAvailable() {
  return isSupabaseConfigured
}

export function getCloudAuthClient() {
  if (!isSupabaseConfigured) return null
  if (_authClient) return _authClient
  const url = (import.meta.env.VITE_SUPABASE_URL || '').trim()
  const key = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || '').trim()
  _authClient = createClient(url, key, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storageKey: 'mlplus_cloud_auth_v1',
    },
  })
  return _authClient
}

export async function getCloudSession() {
  const client = getCloudAuthClient()
  if (!client) return null
  const { data, error } = await client.auth.getSession()
  if (error) return null
  return data?.session || null
}

export async function sendMagicLink(email) {
  const client = getCloudAuthClient()
  if (!client) throw new Error('Supabase belum dikonfigurasi.')
  const cleaned = String(email || '').trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
    throw new Error('Masukkan alamat email yang valid.')
  }
  const redirectTo =
    typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : undefined
  const { error } = await client.auth.signInWithOtp({
    email: cleaned,
    options: { emailRedirectTo: redirectTo },
  })
  if (error) throw new Error(error.message)
  return true
}

export async function signOutCloud() {
  const client = getCloudAuthClient()
  if (!client) return
  const { error } = await client.auth.signOut()
  if (error) throw new Error(error.message)
}

export async function pushCloudProfile({
  heroPool,
  draftHistory,
  squadMembers = [],
  lineupPresets = [],
  prefs = {},
  displayName = 'Saya',
}) {
  const client = getCloudAuthClient()
  if (!client) throw new Error('Supabase belum dikonfigurasi.')
  const session = await getCloudSession()
  if (!session?.user?.id) throw new Error('Silakan masuk terlebih dahulu.')

  const { data, error } = await client
    .from('user_profiles')
    .upsert(
      {
        user_id: session.user.id,
        display_name: String(displayName || 'Saya').slice(0, 24),
        hero_pool: heroPool || {},
        draft_history: Array.isArray(draftHistory) ? draftHistory.slice(0, 50) : [],
        squad_members: Array.isArray(squadMembers) ? squadMembers.slice(0, 4) : [],
        lineup_presets: Array.isArray(lineupPresets) ? lineupPresets.slice(0, 12) : [],
        prefs: prefs || {},
      },
      { onConflict: 'user_id' }
    )
    .select('updated_at')
    .single()

  if (error) {
    if (/relation .*user_profiles.* does not exist/i.test(error.message)) {
      throw new Error('Tabel cloud sync belum dibuat — jalankan supabase/migrations_v20_cloud_sync.sql di SQL Editor Supabase.')
    }
    throw new Error(error.message)
  }
  return data
}

export async function pullCloudProfile() {
  const client = getCloudAuthClient()
  if (!client) throw new Error('Supabase belum dikonfigurasi.')
  const session = await getCloudSession()
  if (!session?.user?.id) throw new Error('Silakan masuk terlebih dahulu.')

  const { data, error } = await client
    .from('user_profiles')
    .select('display_name, hero_pool, draft_history, squad_members, lineup_presets, prefs, updated_at')
    .eq('user_id', session.user.id)
    .maybeSingle()

  if (error) {
    if (/relation .*user_profiles.* does not exist/i.test(error.message)) {
      throw new Error('Tabel cloud sync belum dibuat — jalankan supabase/migrations_v20_cloud_sync.sql di SQL Editor Supabase.')
    }
    throw new Error(error.message)
  }
  return data
}
