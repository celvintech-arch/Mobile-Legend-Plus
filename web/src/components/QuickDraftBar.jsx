import { useEffect, useMemo, useRef, useState } from 'react'
import { Bot, FastForward, Minimize2, MoreHorizontal, RotateCcw, Search, Share2, Sparkles, Sun, Undo2, Zap } from 'lucide-react'
import { ACTIVE_RANK_TIERS, UNAVAILABLE_RANK_TIERS } from '../lib/dataCache'
import { getDraftRecommendations, getSmartBanRecommendations } from '../lib/scoring'
import { HeroAvatar } from './HeroAvatar'
import { computeTierPower } from './TierBadge'

export function QuickDraftBar({
  draft,
  heroes,
  heroTags,
  heroStats,
  heroMatchups,
  heroPool,
  statsByHeroId,
  usedSlugs,
  rankTier,
  activePatch,
  onRankTierChange,
  nextTurn = null,
  isFirstPick = true,
  onToggleFirstPick,
  skipBans = false,
  onToggleSkipBans,
  onQuickFillSlot,
  onToggleSim,
  onLoadSampleDraft,
  onShareDraft,
  onUndoDraft,
  canUndo = false,
  onResetDraft,
  hasAnySelection = false,
  simEnabled = false,
  focusTrigger = 0,
  miniMode = false,
  onToggleMiniMode = null,
  wakeLockSupported = false,
  wakeLockEnabled = false,
  onToggleWakeLock = null,
}) {
  const [query, setQuery] = useState('')
  const [activeIdx, setActiveIdx] = useState(0)
  const [actionsOpen, setActionsOpen] = useState(false)
  const inputRef = useRef(null)

  useEffect(() => {
    if (focusTrigger > 0) {
      inputRef.current?.focus()
    }
  }, [focusTrigger])

  const isEffectiveBan = nextTurn?.type === 'ban'
  const isAllyPickTurn = nextTurn?.type === 'pick' && nextTurn?.side === 'ally'

  // Live scoring recommendations saat giliran Pick Tim atau Ban kosong
  const livePickSlugs = useMemo(() => {
    if (query.trim() || !isAllyPickTurn) return []
    const res = getDraftRecommendations({
      heroes,
      heroTags,
      heroStats,
      heroMatchups,
      draft,
      heroPool,
      rankTier,
      activeWindow: activePatch?.active_window || null,
      releaseDate: activePatch?.release_date || null,
      dataStatus: activePatch?.data_status || 'live',
      limit: 8,
    })
    return (res?.recommendations || []).map((r) => ({ hero: r.hero, tag: `${r.score.toFixed(0)}` }))
  }, [query, isAllyPickTurn, heroes, heroTags, heroStats, heroMatchups, draft, heroPool, rankTier, activePatch])

  const liveBanChips = useMemo(() => {
    if (query.trim() || !isEffectiveBan) return []
    // Saat giliran Ban Musuh, balik perspektif agar hero yg sudah di-ban Tim masih bisa di-ban Musuh (aturan MLBB)
    const banDraft =
      nextTurn?.side === 'enemy'
        ? {
            allyBans: draft.enemyBans,
            enemyBans: draft.allyBans,
            allyPicks: draft.enemyPicks,
            enemyPicks: draft.allyPicks,
          }
        : draft
    const bans = getSmartBanRecommendations({
      heroes,
      heroMatchups,
      heroStats,
      draft: banDraft,
      heroPool: nextTurn?.side === 'enemy' ? {} : heroPool,
      rankTier,
      activeWindow: activePatch?.active_window || null,
      releaseDate: activePatch?.release_date || null,
      allowCrossTeamBan: true,
      limit: 8,
    })
    return bans.map((b) => ({ hero: b.hero, tag: `${b.banRate.toFixed(0)}%` }))
  }, [query, isEffectiveBan, nextTurn?.side, heroes, heroMatchups, heroStats, draft, heroPool, rankTier, activePatch])

  const blockedSlugsForTurn = useMemo(() => {
    if (!isEffectiveBan || !nextTurn?.group) return usedSlugs
    const set = new Set()
    for (const group of [nextTurn.group, 'allyPicks', 'enemyPicks']) {
      for (const slug of draft[group] || []) {
        if (slug) set.add(slug)
      }
    }
    return set
  }, [isEffectiveBan, nextTurn?.group, draft, usedSlugs])

  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q && livePickSlugs.length > 0) return livePickSlugs
    if (!q && liveBanChips.length > 0) return liveBanChips

    return heroes
      .filter((hero) => {
        if (blockedSlugsForTurn.has(hero.slug)) return false
        if (!q) return true
        return (
          hero.name.toLowerCase().includes(q) ||
          hero.slug.toLowerCase().includes(q) ||
          (Array.isArray(hero.aliases) && hero.aliases.some((a) => a.toLowerCase().includes(q)))
        )
      })
      .sort((a, b) => {
        if (q) {
          const aStarts = a.name.toLowerCase().startsWith(q) || a.slug.startsWith(q) ? 0 : 1
          const bStarts = b.name.toLowerCase().startsWith(q) || b.slug.startsWith(q) ? 0 : 1
          if (aStarts !== bStarts) return aStarts - bStarts
        }
        const aPower = computeTierPower(statsByHeroId?.get(a.id) || null)
        const bPower = computeTierPower(statsByHeroId?.get(b.id) || null)
        if (bPower !== aPower) return bPower - aPower
        return a.name.localeCompare(b.name)
      })
      .slice(0, 8)
      .map((hero) => ({ hero, tag: null }))
  }, [query, livePickSlugs, liveBanChips, heroes, statsByHeroId, blockedSlugsForTurn])

  function commitPick(slug) {
    if (!slug || !nextTurn) return
    onQuickFillSlot(nextTurn.group, slug, nextTurn.index)
    setQuery('')
    setActiveIdx(0)
    inputRef.current?.focus()
  }

  // Warna aksen tepi kiri & badge mengikuti pihak aktif (Tim biru, Musuh merah) saat Ban maupun Pick
  const leftAccent = !nextTurn
    ? 'border-l-[#4CC38A]'
    : nextTurn.side === 'enemy'
      ? 'border-l-[#E05263]'
      : 'border-l-[#4D93F6]'

  const flowBadgeClass = !nextTurn
    ? 'bg-[#4CC38A]/18 text-[#8CD5B2]'
    : nextTurn.side === 'enemy'
      ? 'bg-[#E05263]/20 text-[#F4A6AF]'
      : 'bg-[#4D93F6]/20 text-[#9CC0F8]'

  const mobileTurnText = nextTurn
    ? `${nextTurn.phaseStepNumber ?? nextTurn.stepNumber}/${nextTurn.phaseTotalSteps ?? nextTurn.totalSteps} · ${nextTurn.type === 'ban' ? 'Ban' : 'Pick'} ${nextTurn.side === 'enemy' ? 'Musuh' : 'Tim'}`
    : 'OK'

  const chipHintLabel = query.trim()
    ? null
    : livePickSlugs.length > 0
      ? 'Top Pick'
      : liveBanChips.length > 0
        ? 'Top Ban'
        : 'Top Tier'

  return (
    <section
      aria-label="Kontrol dan Input Draft Cepat"
      className={`overflow-hidden rounded-md border-l-[3px] bg-[#15181E] shadow-sm ${leftAccent}`}
    >
      {/* Baris 1 terpadu: Rank + First/Second + Alur ML + Search + Simulasi + Reset */}
      <div className="flex flex-wrap items-center gap-1.5 px-2.5 py-2 sm:gap-2">
        <label htmlFor="rank-tier-select" className="sr-only">Rank Tier</label>
        <select
          id="rank-tier-select"
          value={rankTier}
          onChange={(e) => onRankTierChange(e.target.value)}
          className="min-h-9 rounded bg-[#1D212A] px-2 text-xs font-semibold text-[#ECEEF2] focus:outline-none focus:ring-1 focus:ring-[#E2B455]"
        >
          {ACTIVE_RANK_TIERS.map((tier) => (
            <option key={tier.id} value={tier.id}>{tier.label}</option>
          ))}
          {UNAVAILABLE_RANK_TIERS.map((tier) => (
            <option key={tier.id} value={tier.id} disabled>{tier.label} (Segera)</option>
          ))}
        </select>

        {/* Toggle First Pick / Second Pick */}
        <div
          role="radiogroup"
          aria-label="Urutan giliran tim"
          className="inline-flex shrink-0 overflow-hidden rounded bg-[#0E1013] p-0.5"
        >
          <button
            type="button"
            role="radio"
            aria-checked={isFirstPick}
            onClick={() => {
              if (!isFirstPick) onToggleFirstPick?.(true)
              inputRef.current?.focus()
            }}
            className={`press-tactile min-h-8 rounded-sm px-2 text-[11px] font-semibold ${
              isFirstPick ? 'bg-[#4D93F6]/25 text-[#9CC0F8]' : 'text-[#9A9FA9] hover:text-white'
            }`}
          >
            First
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={!isFirstPick}
            onClick={() => {
              if (isFirstPick) onToggleFirstPick?.(false)
              inputRef.current?.focus()
            }}
            className={`press-tactile min-h-8 rounded-sm px-2 text-[11px] font-semibold ${
              !isFirstPick ? 'bg-[#E05263]/25 text-[#F4A6AF]' : 'text-[#9A9FA9] hover:text-white'
            }`}
          >
            Second
          </button>
        </div>

        {/* Badge giliran aktif (jelas per fase: Ban vs Pick) */}
        <span
          className={`inline-flex min-h-9 shrink-0 items-center gap-1 rounded px-2 text-[11px] font-bold tabular-nums ${flowBadgeClass}`}
        >
          <Zap className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">
            {nextTurn
              ? `${nextTurn.label} (${nextTurn.phaseStepNumber ?? nextTurn.stepNumber}/${nextTurn.phaseTotalSteps ?? nextTurn.totalSteps} ${nextTurn.type === 'ban' ? 'Ban' : 'Pick'})`
              : 'Draft Selesai'}
          </span>
          <span className="sm:hidden">
            {mobileTurnText}
          </span>
        </span>

        {/* Quick Search Input (Enter = auto lock & advance) */}
        {!simEnabled && (
          <div className="relative min-w-[120px] flex-1 sm:min-w-[140px]">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8F96A3]" aria-hidden="true" />
            <label htmlFor="quick-draft-input" className="sr-only">
              {nextTurn ? `Ketik hero untuk ${nextTurn.label}` : 'Semua slot draft sudah penuh'}
            </label>
            <input
              id="quick-draft-input"
              ref={inputRef}
              type="search"
              disabled={!nextTurn}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setActiveIdx(0)
              }}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return
                if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
                  if (suggestions.length === 0) return
                  e.preventDefault()
                  setActiveIdx((i) => (i + 1) % suggestions.length)
                  return
                }
                if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
                  if (suggestions.length === 0) return
                  e.preventDefault()
                  setActiveIdx((i) => (i - 1 + suggestions.length) % suggestions.length)
                  return
                }
                if (e.key === 'Escape') {
                  if (query) {
                    e.preventDefault()
                    setQuery('')
                    setActiveIdx(0)
                  }
                  return
                }
                if (e.key !== 'Enter') return
                e.preventDefault()
                const chosen = suggestions[Math.min(activeIdx, Math.max(0, suggestions.length - 1))]
                if (chosen) commitPick(chosen.hero.slug)
              }}
              placeholder={nextTurn ? `Cari hero ${nextTurn.label}...` : 'Draft lengkap'}
              autoComplete="off"
              className="min-h-9 w-full rounded bg-[#0E1013] pl-8 pr-2.5 text-xs text-[#ECEEF2] placeholder:text-[#8F96A3] focus:outline-none focus:ring-1 focus:ring-[#E2B455] disabled:opacity-50"
            />
          </div>
        )}

        <div className={`flex shrink-0 items-center gap-1 ${simEnabled ? 'ml-auto' : ''}`}>
          {/* Desktop inline secondary actions */}
          <div className="hidden items-center gap-1 md:flex">
            {!simEnabled && onToggleSkipBans && (
              <button
                type="button"
                aria-pressed={skipBans}
                onClick={() => onToggleSkipBans((v) => !v)}
                title="Lewati fase ban dan langsung isi Pick Tim/Musuh"
                className={`press-tactile inline-flex min-h-9 items-center gap-1 rounded px-2 text-[11px] font-semibold ${
                  skipBans
                    ? 'bg-[#4D93F6]/25 text-[#9CC0F8] ring-1 ring-[#4D93F6]/60'
                    : 'bg-[#1D212A] text-[#C4CAD4] hover:text-white'
                }`}
              >
                <FastForward className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{skipBans ? 'Lewati Ban: ON' : 'Langsung Pick'}</span>
              </button>
            )}
            {!simEnabled && !hasAnySelection && onLoadSampleDraft && (
              <button
                type="button"
                onClick={onLoadSampleDraft}
                title="Isi instan contoh draft 5v5 untuk mencoba Gameplan, Build & Duel"
                className="press-tactile inline-flex min-h-9 items-center gap-1 rounded bg-[#E2B455]/18 px-2 text-xs font-semibold text-[#F1D28A] hover:bg-[#E2B455] hover:text-[#0E1013]"
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Contoh 5v5</span>
              </button>
            )}
            {!simEnabled && hasAnySelection && onShareDraft && (
              <button
                type="button"
                onClick={onShareDraft}
                title="Salin tautan draft ini untuk dibagikan"
                aria-label="Bagikan draft"
                className="press-tactile inline-flex min-h-9 items-center gap-1 rounded bg-[#1D212A] px-2 text-xs font-semibold text-[#C4CAD4] hover:text-[#9CC0F8]"
              >
                <Share2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Bagikan</span>
              </button>
            )}
            <button
              type="button"
              onClick={onToggleSim}
              title="Mode latihan simulasi draft vs Bot (dengan timer 30 detik)"
              aria-pressed={simEnabled}
              className={`press-tactile inline-flex min-h-9 items-center gap-1 rounded px-2 text-xs font-semibold ${
                simEnabled
                  ? 'bg-[#E2B455]/22 text-[#F1D28A]'
                  : 'bg-[#1D212A] text-[#C4CAD4] hover:text-[#F1D28A]'
              }`}
            >
              <Bot className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{simEnabled ? 'Stop Latihan' : 'Latihan'}</span>
            </button>
            {onToggleMiniMode && (
              <button
                type="button"
                aria-pressed={miniMode}
                onClick={onToggleMiniMode}
                title="Mode Mini untuk jendela Pop-up / Floating Window / Split-Screen"
                className={`press-tactile inline-flex min-h-9 items-center gap-1 rounded px-2 text-xs font-semibold lg:hidden ${
                  miniMode
                    ? 'bg-[#4CC38A]/22 text-[#8CD5B2] ring-1 ring-[#4CC38A]/60'
                    : 'bg-[#1D212A] text-[#C4CAD4] hover:text-white'
                }`}
              >
                <Minimize2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Mini</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onUndoDraft}
            disabled={!canUndo}
            title="Batalkan 1 langkah terakhir"
            aria-label="Undo langkah terakhir"
            className="press-tactile inline-flex min-h-9 items-center gap-1 rounded bg-[#1D212A] px-2 text-xs font-semibold text-[#C4CAD4] hover:text-[#9CC0F8] disabled:cursor-not-allowed disabled:opacity-35 sm:px-2.5"
          >
            <Undo2 className="h-4 w-4" aria-hidden="true" />
            <span className="hidden md:inline">Undo</span>
          </button>
          <button
            type="button"
            onClick={onResetDraft}
            disabled={!hasAnySelection}
            title="Kosongkan seluruh draft"
            aria-label="Reset draft"
            className="press-tactile inline-flex min-h-9 items-center gap-1 rounded bg-[#1D212A] px-2 text-xs font-semibold text-[#C4CAD4] hover:text-[#F08A95] disabled:cursor-not-allowed disabled:opacity-35 sm:px-2.5"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span className="hidden md:inline">Reset</span>
          </button>

          {/* Mobile compact menu toggle for secondary actions */}
          <button
            type="button"
            aria-expanded={actionsOpen}
            aria-label="Aksi tambahan draft"
            onClick={() => setActionsOpen((v) => !v)}
            className={`press-tactile inline-flex min-h-9 items-center gap-1 rounded px-2 text-xs font-semibold md:hidden ${
              actionsOpen || skipBans || simEnabled
                ? 'bg-[#E2B455]/22 text-[#F1D28A]'
                : 'bg-[#1D212A] text-[#C4CAD4]'
            }`}
          >
            <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Mobile collapsible secondary actions strip */}
      {actionsOpen && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-[#20242E] bg-[#12151B] px-2.5 py-2 md:hidden">
          {!simEnabled && onToggleSkipBans && (
            <button
              type="button"
              aria-pressed={skipBans}
              onClick={() => {
                onToggleSkipBans((v) => !v)
                setActionsOpen(false)
              }}
              className={`press-tactile inline-flex min-h-8 items-center gap-1 rounded px-2.5 text-[11px] font-semibold ${
                skipBans
                  ? 'bg-[#4D93F6]/25 text-[#9CC0F8] ring-1 ring-[#4D93F6]/60'
                  : 'bg-[#1D212A] text-[#ECEEF2]'
              }`}
            >
              <FastForward className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{skipBans ? 'Lewati Ban: ON' : 'Langsung Pick'}</span>
            </button>
          )}
          {!simEnabled && !hasAnySelection && onLoadSampleDraft && (
            <button
              type="button"
              onClick={() => {
                onLoadSampleDraft()
                setActionsOpen(false)
              }}
              className="press-tactile inline-flex min-h-8 items-center gap-1 rounded bg-[#E2B455]/18 px-2.5 text-[11px] font-semibold text-[#F1D28A]"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Contoh 5v5</span>
            </button>
          )}
          {!simEnabled && hasAnySelection && onShareDraft && (
            <button
              type="button"
              onClick={() => {
                onShareDraft()
                setActionsOpen(false)
              }}
              className="press-tactile inline-flex min-h-8 items-center gap-1 rounded bg-[#1D212A] px-2.5 text-[11px] font-semibold text-[#ECEEF2]"
            >
              <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Bagikan Draft</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onToggleSim()
              setActionsOpen(false)
            }}
            className={`press-tactile inline-flex min-h-8 items-center gap-1 rounded px-2.5 text-[11px] font-semibold ${
              simEnabled ? 'bg-[#E2B455]/22 text-[#F1D28A]' : 'bg-[#1D212A] text-[#ECEEF2]'
            }`}
          >
            <Bot className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{simEnabled ? 'Stop Latihan Bot' : 'Latihan Bot'}</span>
          </button>
          {onToggleMiniMode && (
            <button
              type="button"
              aria-pressed={miniMode}
              onClick={() => {
                onToggleMiniMode()
                setActionsOpen(false)
              }}
              className={`press-tactile inline-flex min-h-8 items-center gap-1 rounded px-2.5 text-[11px] font-semibold ${
                miniMode
                  ? 'bg-[#4CC38A]/22 text-[#8CD5B2] ring-1 ring-[#4CC38A]/60'
                  : 'bg-[#1D212A] text-[#ECEEF2]'
              }`}
            >
              <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{miniMode ? 'Mode Mini: ON' : 'Mode Mini (Pop-up)'}</span>
            </button>
          )}
          {wakeLockSupported && onToggleWakeLock && (
            <button
              type="button"
              aria-pressed={wakeLockEnabled}
              onClick={() => {
                onToggleWakeLock()
                setActionsOpen(false)
              }}
              className={`press-tactile inline-flex min-h-8 items-center gap-1 rounded px-2.5 text-[11px] font-semibold ${
                wakeLockEnabled
                  ? 'bg-[#E2B455]/22 text-[#F1D28A] ring-1 ring-[#E2B455]/60'
                  : 'bg-[#1D212A] text-[#ECEEF2]'
              }`}
            >
              <Sun className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{wakeLockEnabled ? 'Layar Aktif: ON' : 'Jaga Layar Aktif'}</span>
            </button>
          )}
        </div>
      )}

      {/* Baris 2: 1-row quick tap suggestion strip (dengan fade tepi kanan sebagai indikator scroll) */}
      {!simEnabled && nextTurn && suggestions.length > 0 && (
        <div className="relative border-t border-[#20242E] bg-[#12151B]">
          <div className="flex items-center gap-1.5 overflow-x-auto py-1.5 pl-2.5 pr-8">
            {chipHintLabel && (
              <span className="shrink-0 pr-0.5 text-[9px] font-bold uppercase tracking-wider text-[#9A9FA9]">
                {chipHintLabel}
              </span>
            )}
            {suggestions.map(({ hero, tag }, idx) => {
              const isHighlighted = idx === Math.min(activeIdx, suggestions.length - 1) && (Boolean(query.trim()) || activeIdx > 0)
              return (
              <button
                key={hero.slug}
                type="button"
                onClick={() => commitPick(hero.slug)}
                className={`press-tactile inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded py-0.5 pl-1 pr-2 text-[11px] font-semibold ${
                  isHighlighted
                    ? 'bg-[#E2B455]/22 text-[#F1D28A] ring-1 ring-[#E2B455]/70'
                    : isEffectiveBan
                      ? 'bg-[#1B1416] text-[#ECEEF2] hover:bg-[#2A191D]'
                      : isAllyPickTurn
                        ? 'bg-[#141D29] text-[#ECEEF2] hover:bg-[#1B2B40]'
                        : 'bg-[#191D25] text-[#ECEEF2] hover:bg-[#232833]'
                }`}
              >
                <HeroAvatar hero={hero} size="xs" className="h-6 w-6 rounded-sm border-0" />
                <span className="max-w-[84px] truncate">{hero.name}</span>
                {tag && (
                  <span className={`font-display text-[10px] font-bold tabular-nums ${isEffectiveBan ? 'text-[#F08A95]' : 'text-[#8DB9FA]'}`}>
                    {tag}
                  </span>
                )}
              </button>
              )
            })}
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 w-9 bg-gradient-to-l from-[#12151B] via-[#12151B]/80 to-transparent"
          />
        </div>
      )}
    </section>
  )
}
