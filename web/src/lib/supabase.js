import { createClient } from '@supabase/supabase-js'

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim()
const publishableKey = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || '').trim()

// Guard keamanan: cegah secret key tidak sengaja terpasang di bundle frontend.
export const isSecretKeyMisconfigured = publishableKey.startsWith('sb_secret_')
export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
  publishableKey &&
  !isSecretKeyMisconfigured
)

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, publishableKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    })
  : null

export function getSupabaseConfigError() {
  if (isSecretKeyMisconfigured) {
    return 'Konfigurasi tidak aman: VITE_SUPABASE_PUBLISHABLE_KEY tidak boleh memakai Secret Key (sb_secret_...). Ganti dengan Publishable Key (sb_publishable_...).'
  }
  if (!supabaseUrl || !publishableKey) {
    return 'VITE_SUPABASE_URL atau VITE_SUPABASE_PUBLISHABLE_KEY belum diisi di file web/.env.'
  }
  return null
}
