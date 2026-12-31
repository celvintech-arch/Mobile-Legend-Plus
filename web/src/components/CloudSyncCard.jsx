import { useEffect, useState } from 'react'
import { Cloud, CloudDownload, CloudUpload, LogOut, Mail } from 'lucide-react'
import {
  getCloudAuthClient,
  isCloudSyncAvailable,
  pullCloudProfile,
  pushCloudProfile,
  sendMagicLink,
  signOutCloud,
} from '../lib/cloudSync'
import { loadLineupPresets, saveLineupPresets } from '../lib/lineupPresets'
import { loadSquadMembers, saveSquadMembers } from '../lib/squadPlanner'
import { PREFS_SESSION_KEY, SQUAD_ME_NAME_KEY } from '../lib/storageKeys'

export function CloudSyncCard({
  heroPool,
  draftHistory,
  onReplacePool,
  onReplaceHistory,
}) {
  const [session, setSession] = useState(null)
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState(null)

  const available = isCloudSyncAvailable()

  useEffect(() => {
    if (!available) return undefined
    const client = getCloudAuthClient()
    if (!client) return undefined
    let active = true
    client.auth
      .getSession()
      .then(({ data }) => {
        if (active) setSession(data?.session || null)
      })
      .catch(() => {
        if (active) setStatus({ type: 'error', text: 'Gagal memeriksa sesi Cloud Sync.' })
      })
    const { data: listener } = client.auth.onAuthStateChange((_event, nextSession) => {
      if (active) setSession(nextSession || null)
    })
    return () => {
      active = false
      listener?.subscription?.unsubscribe()
    }
  }, [available])

  if (!available) return null

  async function handleSendLink(e) {
    e.preventDefault()
    setBusy(true)
    setStatus(null)
    try {
      await sendMagicLink(email)
      setStatus({ type: 'success', text: 'Tautan masuk dikirim ke email kamu. Buka dari perangkat mana saja.' })
      setEmail('')
    } catch (err) {
      setStatus({ type: 'error', text: err.message })
    } finally {
      setBusy(false)
    }
  }

  async function handlePush() {
    setBusy(true)
    setStatus(null)
    try {
      const displayName = window.localStorage?.getItem(SQUAD_ME_NAME_KEY) || 'Saya'
      let prefs = {}
      try {
        prefs = JSON.parse(window.localStorage?.getItem(PREFS_SESSION_KEY) || '{}')
      } catch {
        prefs = {}
      }
      await pushCloudProfile({
        heroPool,
        draftHistory,
        squadMembers: loadSquadMembers(),
        lineupPresets: loadLineupPresets(),
        prefs,
        displayName,
      })
      setStatus({ type: 'success', text: 'Hero Pool, Riwayat, Squad & Preset tersimpan ke cloud.' })
    } catch (err) {
      setStatus({ type: 'error', text: err.message })
    } finally {
      setBusy(false)
    }
  }

  async function handlePull() {
    setBusy(true)
    setStatus(null)
    try {
      const remote = await pullCloudProfile()
      if (!remote) {
        setStatus({ type: 'error', text: 'Belum ada data cloud untuk akun ini. Simpan ke cloud dulu.' })
        return
      }
      if (remote.hero_pool && typeof remote.hero_pool === 'object') onReplacePool?.(remote.hero_pool)
      if (Array.isArray(remote.draft_history)) onReplaceHistory?.(remote.draft_history)
      if (Array.isArray(remote.squad_members)) saveSquadMembers(remote.squad_members)
      if (Array.isArray(remote.lineup_presets)) saveLineupPresets(remote.lineup_presets)
      if (remote.display_name) {
        try {
          window.localStorage?.setItem(SQUAD_ME_NAME_KEY, String(remote.display_name).slice(0, 24))
        } catch {
          // Abaikan bila localStorage dibatasi
        }
      }
      setStatus({ type: 'success', text: 'Data cloud berhasil dipulihkan ke perangkat ini.' })
    } catch (err) {
      setStatus({ type: 'error', text: err.message })
    } finally {
      setBusy(false)
    }
  }

  async function handleSignOut() {
    setBusy(true)
    try {
      await signOutCloud()
      setStatus({ type: 'success', text: 'Keluar dari Cloud Sync. Data lokal tetap aman.' })
    } catch (err) {
      setStatus({ type: 'error', text: err?.message || 'Gagal keluar dari Cloud Sync.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="overflow-hidden rounded-lg bg-[#15181E]">
      <div className="flex items-center justify-between gap-2 border-b border-[#222731] bg-[#12151B] px-4 py-2.5">
        <div className="flex items-center gap-2">
          <Cloud className="h-4 w-4 text-[#4D93F6]" aria-hidden="true" />
          <h2 className="font-display text-base font-bold uppercase tracking-wide text-white">
            Cloud Sync (Opsional)
          </h2>
        </div>
        <span className="rounded bg-[#1B2332] px-1.5 py-0.5 text-[9px] font-bold uppercase text-[#9CC0F8]">
          {session ? 'Terhubung' : 'Lokal Saja'}
        </span>
      </div>

      <div className="space-y-2.5 px-4 py-3 text-xs">
        <p className="text-[11px] leading-relaxed text-[#9A9FA9]">
          Tanpa login semua data tetap tersimpan lokal di browser ini. Login Magic Link hanya diperlukan bila ingin menyinkronkan Hero Pool, Riwayat &amp; Squad lintas HP/laptop.
        </p>

        {session ? (
          <div className="space-y-2">
            <p className="text-[11px] text-[#ECEEF2]">
              Akun: <strong className="text-[#F1D28A]">{session.user?.email}</strong>
            </p>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                disabled={busy}
                onClick={handlePush}
                className="press-tactile inline-flex min-h-9 items-center gap-1.5 rounded border border-[#4D93F6] bg-[#4D93F6]/18 px-3 text-[11px] font-semibold text-[#9CC0F8] hover:bg-[#4D93F6] hover:text-[#0B111B] disabled:opacity-50"
              >
                <CloudUpload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Simpan ke Cloud</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handlePull}
                className="press-tactile inline-flex min-h-9 items-center gap-1.5 rounded border border-[#284D3D] bg-[#111D18] px-3 text-[11px] font-semibold text-[#8CD5B2] hover:border-[#4CC38A] disabled:opacity-50"
              >
                <CloudDownload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Muat dari Cloud</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleSignOut}
                className="press-tactile inline-flex min-h-9 items-center gap-1.5 rounded border border-[#2F3644] bg-[#1D212A] px-2.5 text-[11px] font-semibold text-[#C4CAD4] hover:text-[#F4A6AF] disabled:opacity-50"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Keluar</span>
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSendLink} className="flex flex-wrap gap-1.5">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email untuk Magic Link..."
              aria-label="Email untuk Cloud Sync Magic Link"
              className="min-h-9 min-w-[180px] flex-1 rounded border border-[#2F3644] bg-[#0E1013] px-2.5 text-xs text-[#ECEEF2] placeholder:text-[#8F96A3] focus:border-[#4D93F6] focus:outline-none"
            />
            <button
              type="submit"
              disabled={busy}
              className="press-tactile inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded border border-[#E2B455] bg-[#E2B455]/18 px-3 text-[11px] font-semibold text-[#F1D28A] hover:bg-[#E2B455] hover:text-[#0E1013] disabled:opacity-50"
            >
              <Mail className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Kirim Link</span>
            </button>
          </form>
        )}

        {status && (
          <p
            role={status.type === 'error' ? 'alert' : 'status'}
            className={`rounded border px-2.5 py-1.5 text-[11px] ${
              status.type === 'error'
                ? 'border-[#562A32] bg-[#1D1316] text-[#F4A6AF]'
                : 'border-[#284D3D] bg-[#111D18] text-[#8CD5B2]'
            }`}
          >
            {status.text}
          </p>
        )}
      </div>
    </section>
  )
}
