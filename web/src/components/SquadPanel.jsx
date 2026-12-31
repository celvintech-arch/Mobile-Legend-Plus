import { useEffect, useMemo, useRef, useState } from 'react'
import { BookmarkPlus, Check, ChevronDown, ChevronUp, Copy, Link2, Swords, Trash2, UserPlus, Users } from 'lucide-react'
import { addLineupPreset, loadLineupPresets, removeLineupPreset, saveLineupPresets } from '../lib/lineupPresets'
import {
  buildSquadInviteUrl,
  decodeSquadInvite,
  encodeSquadInvite,
  loadSquadMembers,
  optimizeSquadAssignments,
  saveSquadMembers,
} from '../lib/squadPlanner'
import { copyTextSafe, shareOrCopyLink } from '../lib/shareUtils'
import { SQUAD_ME_NAME_KEY } from '../lib/storageKeys'
import { HeroAvatar } from './HeroAvatar'
import { LaneIcon } from './LaneIcon'

function loadMySquadName() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 'Saya'
    const saved = window.localStorage.getItem(SQUAD_ME_NAME_KEY)
    return saved && saved.trim() ? saved.trim().slice(0, 24) : 'Saya'
  } catch {
    return 'Saya'
  }
}

export function SquadPanel({
  heroes,
  heroPool,
  heroStats = [],
  heroTags = [],
  heroMatchups = [],
  rankTier = 'all',
  alwaysOpen = false,
  onLoadSquadToDraft,
  pendingSquadInvite = null,
  onConsumeSquadInvite = null,
}) {
  const [sectionOpen, setSectionOpen] = useState(alwaysOpen)
  const [presets, setPresets] = useState(() => loadLineupPresets())
  const [presetName, setPresetName] = useState('')
  const copiedTimerRef = useRef(null)
  useEffect(() => {
    saveLineupPresets(presets)
  }, [presets])
  useEffect(() => () => {
    if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current)
  }, [])
  const isBodyOpen = alwaysOpen || sectionOpen
  const [myName, setMyName] = useState(() => loadMySquadName())
  const [friends, setFriends] = useState(() => loadSquadMembers())
  const [inviteInput, setInviteInput] = useState('')
  const [manualCopyText, setManualCopyText] = useState(null)
  const [feedback, setFeedback] = useState(null)
  const [copiedType, setCopiedType] = useState(null)

  useEffect(() => {
    saveSquadMembers(friends)
  }, [friends])

  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(SQUAD_ME_NAME_KEY, (myName || 'Saya').slice(0, 24))
      }
    } catch {
      // Abaikan bila localStorage dibatasi
    }
  }, [myName])

  const heroesBySlug = useMemo(() => new Map(heroes.map((h) => [h.slug, h])), [heroes])
  const validSlugs = useMemo(() => new Set(heroes.map((h) => h.slug)), [heroes])

  const myMember = useMemo(
    () => ({ id: 'me', name: myName.trim() || 'Saya', pool: heroPool, preferredLanes: [] }),
    [myName, heroPool]
  )

  const squadMembers = useMemo(() => [myMember, ...friends].slice(0, 5), [myMember, friends])

  function mergeIncomingFriend(decoded) {
    const myCode = encodeSquadInvite(myMember)
    const incomingCode = encodeSquadInvite(decoded)
    if (incomingCode === myCode) {
      setFeedback({ type: 'error', text: 'Ini kode pool kamu sendiri — tempel kode teman mabar.' })
      return false
    }

    let outcome = 'added'
    setFriends((prev) => {
      const existingIdx = prev.findIndex(
        (f) => f.id === decoded.id || f.name.trim().toLowerCase() === decoded.name.trim().toLowerCase()
      )
      if (existingIdx !== -1) {
        outcome = 'updated'
        return prev.map((f, idx) =>
          idx === existingIdx ? { ...f, name: decoded.name, pool: decoded.pool, preferredLanes: decoded.preferredLanes } : f
        )
      }
      if (prev.length >= 4) {
        outcome = 'full'
        return prev
      }
      outcome = 'added'
      return [...prev, decoded]
    })

    setSectionOpen(true)
    if (outcome === 'updated') {
      setFeedback({ type: 'success', text: `Pool ${decoded.name} diperbarui (tanpa duplikat).` })
      return true
    }
    if (outcome === 'full') {
      setFeedback({ type: 'error', text: 'Room sudah penuh (5/5 pemain). Hapus salah satu teman dulu.' })
      return false
    }
    setFeedback({ type: 'success', text: `${decoded.name} ditambahkan ke squad.` })
    return true
  }

  // Auto-proses undangan dari query param ?sq=... (dari App.jsx)
  useEffect(() => {
    const member = pendingSquadInvite?.member
    if (!member) return undefined
    let cancelled = false
    queueMicrotask(() => {
      if (cancelled) return
      mergeIncomingFriend(member)
      onConsumeSquadInvite?.()
    })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingSquadInvite?.nonce])

  const plan = useMemo(
    () =>
      optimizeSquadAssignments(squadMembers, {
        heroesBySlug,
        heroStats,
        heroTags,
        matchups: heroMatchups,
        rankTier,
      }),
    [squadMembers, heroesBySlug, heroStats, heroTags, heroMatchups, rankTier]
  )

  async function copyText(text, type, label) {
    const res =
      type === 'link'
        ? await shareOrCopyLink({ title: 'Undangan Squad Mobile Legends Plus', text: 'Gabung room mabar MLBB:', url: text })
        : { status: (await copyTextSafe(text)) ? 'copied' : 'manual', url: text }

    if (res.status === 'shared' || res.status === 'copied') {
      setCopiedType(type)
      setManualCopyText(null)
      setFeedback({ type: 'success', text: res.status === 'shared' ? `${label} dibagikan.` : `${label} disalin ke clipboard.` })
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current)
      copiedTimerRef.current = setTimeout(() => setCopiedType(null), 1800)
    } else if (res.status === 'manual') {
      setSectionOpen(true)
      setManualCopyText({ label, text })
      setFeedback({ type: 'error', text: 'Clipboard dibatasi browser — salin manual dari kotak di bawah.' })
    }
  }

  function handleAddFriend(e) {
    e.preventDefault()
    const decoded = decodeSquadInvite(inviteInput, validSlugs)
    if (!decoded) {
      setFeedback({ type: 'error', text: 'Kode/tautan squad tidak valid atau rusak.' })
      return
    }
    if (mergeIncomingFriend(decoded)) {
      setInviteInput('')
    }
  }

  function handleRenameFriend(id, nextName) {
    setFriends((prev) => prev.map((f) => (f.id === id ? { ...f, name: nextName } : f)))
  }

  function handleRemoveFriend(id) {
    setFriends((prev) => prev.filter((f) => f.id !== id))
  }

  function countMemberHeroes(member) {
    const set = new Set()
    for (const list of Object.values(member.pool || {})) {
      if (Array.isArray(list)) for (const s of list) set.add(s)
    }
    return set.size
  }

  return (
    <section
      aria-label="Squad / Mabar Mode"
      className="overflow-hidden rounded-md border border-[#262B36] bg-[#15181E]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#222731] bg-[#12151B] px-3 py-2.5">
        {alwaysOpen ? (
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <Users className="h-4 w-4 shrink-0 text-[#4D93F6]" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold uppercase tracking-wide text-white">
              Squad / Mabar
            </h2>
            <span className="rounded bg-[#1B2332] px-1.5 py-0.5 text-[10px] font-bold text-[#9CC0F8] tabular-nums">
              {squadMembers.length}/5 pemain
            </span>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setSectionOpen((v) => !v)}
            aria-expanded={sectionOpen}
            className="flex min-w-0 flex-1 items-center gap-2 text-left"
          >
            <Users className="h-4 w-4 shrink-0 text-[#4D93F6]" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold uppercase tracking-wide text-white">
              Squad / Mabar
            </h2>
            <span className="rounded bg-[#1B2332] px-1.5 py-0.5 text-[10px] font-bold text-[#9CC0F8] tabular-nums">
              {squadMembers.length}/5 pemain
            </span>
            {sectionOpen ? (
              <ChevronUp className="ml-auto h-4 w-4 text-[#9A9FA9]" aria-hidden="true" />
            ) : (
              <ChevronDown className="ml-auto h-4 w-4 text-[#9A9FA9]" aria-hidden="true" />
            )}
          </button>
        )}

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => copyText(encodeSquadInvite(myMember), 'code', 'Kode Pool Saya')}
            className="press-tactile inline-flex min-h-8 items-center gap-1 rounded border border-[#2F3644] bg-[#15181E] px-2.5 text-[11px] font-semibold text-[#ECEEF2] hover:border-[#4D93F6]"
          >
            {copiedType === 'code' ? <Check className="h-3 w-3 text-[#4CC38A]" aria-hidden="true" /> : <Copy className="h-3 w-3" aria-hidden="true" />}
            <span>Salin Kode</span>
          </button>
          <button
            type="button"
            onClick={() => copyText(buildSquadInviteUrl(myMember), 'link', 'Tautan Pool Saya')}
            className="press-tactile inline-flex min-h-8 items-center gap-1 rounded border border-[#2F3644] bg-[#15181E] px-2.5 text-[11px] font-semibold text-[#ECEEF2] hover:border-[#4D93F6]"
          >
            {copiedType === 'link' ? <Check className="h-3 w-3 text-[#4CC38A]" aria-hidden="true" /> : <Link2 className="h-3 w-3" aria-hidden="true" />}
            <span>Link</span>
          </button>
        </div>
      </div>

      {feedback && (
        <p
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`border-b border-[#222731] px-3 py-1.5 text-[11px] ${
            feedback.type === 'error'
              ? 'bg-[#1D1316] text-[#F08A95]'
              : 'bg-[#121D18] text-[#8CD5B2]'
          }`}
        >
          {feedback.text}
        </p>
      )}

      {isBodyOpen && (
        <div className="space-y-3 p-3">
          {manualCopyText && (
            <div className="space-y-1 rounded border border-[#5B4922] bg-[#1F190D] p-2">
              <div className="flex items-center justify-between text-[10px] font-semibold text-[#F1D28A]">
                <span>{manualCopyText.label} — tekan lama / Ctrl+C untuk menyalin</span>
                <button
                  type="button"
                  onClick={() => setManualCopyText(null)}
                  className="text-[#9A9FA9] hover:text-white"
                >
                  Tutup
                </button>
              </div>
              <input
                type="text"
                readOnly
                value={manualCopyText.text}
                onFocus={(e) => e.target.select()}
                aria-label={`Salin manual ${manualCopyText.label}`}
                className="w-full rounded border border-[#2F3644] bg-[#0E1013] px-2 py-1.5 font-mono text-[10px] text-[#ECEEF2]"
              />
            </div>
          )}

          {/* Tambah Teman dari Kode / Tautan */}
          <form onSubmit={handleAddFriend} className="flex flex-wrap items-center gap-1.5">
            <input
              type="text"
              value={myName}
              onChange={(e) => setMyName(e.target.value.slice(0, 24))}
              placeholder="Nama saya"
              aria-label="Nama pemain saya"
              className="min-h-9 w-28 rounded border border-[#2F3644] bg-[#12151B] px-2.5 text-xs text-[#ECEEF2] placeholder:text-[#676E7D] focus:border-[#4D93F6] focus:outline-none"
            />
            <input
              type="text"
              value={inviteInput}
              onChange={(e) => setInviteInput(e.target.value)}
              placeholder="Tempel kode mlp1... atau link pool teman..."
              aria-label="Kode atau tautan pool teman"
              className="min-h-9 min-w-[200px] flex-1 rounded border border-[#2F3644] bg-[#12151B] px-2.5 text-xs text-[#ECEEF2] placeholder:text-[#676E7D] focus:border-[#4D93F6] focus:outline-none"
            />
            <button
              type="submit"
              className="press-tactile inline-flex min-h-9 shrink-0 items-center gap-1 rounded border border-[#4D93F6] bg-[#4D93F6]/18 px-3 text-xs font-semibold text-[#9CC0F8] hover:bg-[#4D93F6] hover:text-[#0B111B]"
            >
              <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Tambah</span>
            </button>
          </form>

          {/* Daftar Pemain */}
          <div className="flex flex-wrap gap-1.5">
            {squadMembers.map((m, idx) => {
              const isMe = idx === 0
              return (
                <div
                  key={m.id}
                  className={`inline-flex items-center gap-1.5 rounded border px-2 py-1 text-[11px] ${
                    isMe
                      ? 'border-[#E2B455]/60 bg-[#1F190D] text-[#F1D28A]'
                      : 'border-[#2F3644] bg-[#12151B] text-[#ECEEF2]'
                  }`}
                >
                  {isMe ? (
                    <span className="font-semibold">{m.name}</span>
                  ) : (
                    <input
                      type="text"
                      value={m.name}
                      onChange={(e) => handleRenameFriend(m.id, e.target.value.slice(0, 24))}
                      aria-label={`Ubah nama ${m.name}`}
                      className="w-20 bg-transparent font-semibold text-[#ECEEF2] focus:outline-none"
                    />
                  )}
                  <span className="text-[10px] opacity-70 tabular-nums">({countMemberHeroes(m)})</span>
                  {!isMe && (
                    <button
                      type="button"
                      aria-label={`Hapus ${m.name}`}
                      onClick={() => handleRemoveFriend(m.id)}
                      className="text-[#676E7D] hover:text-[#F4A6AF]"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                    </button>
                  )}
                </div>
              )
            })}
          </div>

          {/* Hasil Rencana Squad (5 Baris Lane) */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#9A9FA9]">
                Pembagian Lane &amp; Kombo Sinergi
                {plan.openLanes.length > 0 && (
                  <span className="ml-2 font-semibold text-[#E2B455]">
                    · Kosong: {plan.openLanes.map((l) => l.shortLabel).join(', ')}
                  </span>
                )}
              </span>
              {onLoadSquadToDraft && (
                <button
                  type="button"
                  onClick={() => onLoadSquadToDraft(plan.allyPickSlugs)}
                  className="press-tactile inline-flex min-h-8 items-center gap-1 rounded border border-[#E2B455] bg-[#E2B455]/18 px-2.5 text-[11px] font-bold uppercase tracking-wide text-[#F1D28A] hover:bg-[#E2B455] hover:text-[#0E1013]"
                >
                  <Swords className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Muat ke Draft 5v5</span>
                </button>
              )}
            </div>

            <ul className="divide-y divide-[#232732] overflow-hidden rounded border border-[#262B36] bg-[#12151B]">
              {plan.assignments.map((row) => (
                <li
                  key={row.lane}
                  className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="inline-flex w-14 shrink-0 items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#C4CAD4]">
                      <LaneIcon lane={row.lane} className="h-3.5 w-3.5 text-[#E2B455]" />
                      <span>{row.shortLabel}</span>
                    </span>
                    {row.openSlot ? (
                      <span className="text-[11px] text-[#676E7D]">Belum ada pemain</span>
                    ) : (
                      <span className="truncate font-semibold text-white">{row.member.name}</span>
                    )}
                  </div>

                  {!row.openSlot && row.hero && (
                    <div className="flex items-center gap-2">
                      <div className="flex flex-wrap items-center justify-end gap-1">
                        {row.reasons.map((r) => (
                          <span
                            key={r}
                            className={`rounded px-1.5 py-px text-[9px] font-semibold ${
                              r === 'Luar Pool'
                                ? 'bg-[#211A0E] text-[#E6C77A]'
                                : r.startsWith('Sinergi')
                                  ? 'bg-[#131E2E] text-[#9CC0F8]'
                                  : 'bg-[#111D18] text-[#8CD5B2]'
                            }`}
                          >
                            {r}
                          </span>
                        ))}
                      </div>
                      <HeroAvatar hero={row.hero} size="sm" className="border-[#3360A8]" />
                      <span className="font-display w-20 truncate text-sm font-bold uppercase tracking-wide text-white">
                        {row.hero.name}
                      </span>
                    </div>
                  )}
                </li>
              ))}
            </ul>

            {/* Preset Kombo Favorit */}
            <div className="space-y-2 rounded border border-[#262B36] bg-[#12151B] p-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#F1D28A]">
                  Preset Kombo Favorit ({presets.length}/12)
                </span>
                <div className="flex items-center gap-1">
                  <input
                    type="text"
                    value={presetName}
                    onChange={(e) => setPresetName(e.target.value)}
                    placeholder="Nama kombo..."
                    maxLength={32}
                    aria-label="Nama preset kombo"
                    className="h-7 w-32 rounded border border-[#2F3644] bg-[#0E1013] px-2 text-[11px] text-[#ECEEF2] placeholder:text-[#676E7D]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const label = presetName.trim() || `Kombo ${presets.length + 1}`
                      setPresets((prev) => addLineupPreset(prev, label, plan.allyPickSlugs))
                      setPresetName('')
                      setFeedback({ type: 'success', text: `Preset "${label}" tersimpan.` })
                    }}
                    disabled={!plan.allyPickSlugs?.some(Boolean)}
                    className="press-tactile inline-flex h-7 items-center gap-1 rounded bg-[#E2B455] px-2 text-[10px] font-bold text-[#0E1013] disabled:opacity-40"
                  >
                    <BookmarkPlus className="h-3 w-3" aria-hidden="true" />
                    <span>Simpan</span>
                  </button>
                </div>
              </div>
              {presets.length === 0 ? (
                <p className="text-[10px] text-[#676E7D]">
                  Simpan susunan hero squad di atas untuk dimuat ke Draft 5v5 sekali tap.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {presets.map((p) => (
                    <div
                      key={p.id}
                      className="inline-flex items-center gap-1 rounded border border-[#2F3644] bg-[#15181E] pl-2 pr-1 py-0.5 text-[10px]"
                    >
                      <button
                        type="button"
                        onClick={() => onLoadSquadToDraft?.(p.allyPicks)}
                        className="font-semibold text-[#ECEEF2] hover:text-[#F1D28A]"
                        title={`Muat kombo ${p.name}`}
                      >
                        {p.name}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPresets((prev) => removeLineupPreset(prev, p.id))}
                        aria-label={`Hapus preset ${p.name}`}
                        className="flex h-6 w-6 items-center justify-center rounded text-[#676E7D] hover:text-[#F4A6AF]"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
