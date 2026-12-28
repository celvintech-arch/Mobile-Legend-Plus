import { useEffect, useMemo, useRef, useState } from 'react'
import { Search, Zap } from 'lucide-react'
import { HeroAvatar } from './HeroAvatar'
import { computeTierPower } from './TierBadge'

const MANUAL_TARGETS = [
  { id: 'enemyPicks', label: 'Pick Musuh', short: 'Musuh', activeClass: 'border-[#E05263] bg-[#E05263]/20 text-[#F4A6AF]' },
  { id: 'allyPicks', label: 'Pick Tim', short: 'Tim', activeClass: 'border-[#4D93F6] bg-[#4D93F6]/20 text-[#9CC0F8]' },
  { id: 'enemyBans', label: 'Ban Musuh', short: 'B.Musuh', activeClass: 'border-[#E2B455] bg-[#E2B455]/18 text-[#F1D28A]' },
  { id: 'allyBans', label: 'Ban Tim', short: 'B.Tim', activeClass: 'border-[#E2B455] bg-[#E2B455]/18 text-[#F1D28A]' },
]

const FLIP_SIDE = {
  enemyPicks: 'allyPicks',
  allyPicks: 'enemyPicks',
  enemyBans: 'allyBans',
  allyBans: 'enemyBans',
}

export function QuickDraftBar({
  draft,
  heroes,
  statsByHeroId,
  usedSlugs,
  nextTurn = null,
  banLimit = 5,
  onQuickFillSlot,
  focusTrigger = 0,
}) {
  // Default 'flow' = otomatis ikuti alur resmi MLBB sesuai rank (Epic 6 / Legend 8 / Mythic+ 10 ban)
  const [targetMode, setTargetMode] = useState('flow')
  const [query, setQuery] = useState('')
  const inputRef = useRef(null)

  useEffect(() => {
    if (focusTrigger > 0) {
      inputRef.current?.focus()
    }
  }, [focusTrigger])

  const limits = useMemo(
    () => ({
      enemyPicks: 5,
      allyPicks: 5,
      enemyBans: banLimit,
      allyBans: banLimit,
    }),
    [banLimit]
  )

  const counts = useMemo(
    () => ({
      enemyPicks: draft.enemyPicks.slice(0, 5).filter(Boolean).length,
      allyPicks: draft.allyPicks.slice(0, 5).filter(Boolean).length,
      enemyBans: draft.enemyBans.slice(0, banLimit).filter(Boolean).length,
      allyBans: draft.allyBans.slice(0, banLimit).filter(Boolean).length,
    }),
    [draft, banLimit]
  )

  const effectiveGroup = targetMode === 'flow' ? nextTurn?.group || null : targetMode
  const isEffectiveBan = effectiveGroup === 'allyBans' || effectiveGroup === 'enemyBans'

  // Jika target manual sudah penuh, pindah kembali ke 'flow' (atau grup kosong pertama)
  useEffect(() => {
    if (targetMode === 'flow') return
    if (counts[targetMode] < limits[targetMode]) return
    if (nextTurn) setTargetMode('flow')
    else {
      const nextOpen = MANUAL_TARGETS.find((opt) => counts[opt.id] < limits[opt.id])
      if (nextOpen) setTargetMode(nextOpen.id)
    }
  }, [counts, limits, targetMode, nextTurn])

  const allFull = !nextTurn && MANUAL_TARGETS.every((t) => counts[t.id] >= limits[t.id])

  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase()
    return heroes
      .filter((hero) => {
        if (usedSlugs.has(hero.slug)) return false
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
        } else if (isEffectiveBan) {
          const aBan = Number(statsByHeroId?.get(a.id)?.ban_rate || 0)
          const bBan = Number(statsByHeroId?.get(b.id)?.ban_rate || 0)
          if (bBan !== aBan) return bBan - aBan
        }
        const aPower = computeTierPower(statsByHeroId?.get(a.id) || null)
        const bPower = computeTierPower(statsByHeroId?.get(b.id) || null)
        if (bPower !== aPower) return bPower - aPower
        return a.name.localeCompare(b.name)
      })
      .slice(0, 8)
  }, [heroes, statsByHeroId, usedSlugs, query, isEffectiveBan])

  function commitPick(slug) {
    if (!slug || !effectiveGroup) return
    if (targetMode === 'flow' && nextTurn) {
      onQuickFillSlot(nextTurn.group, slug, nextTurn.index)
    } else if (counts[effectiveGroup] < limits[effectiveGroup]) {
      onQuickFillSlot(effectiveGroup, slug, null)
    }
    setQuery('')
    inputRef.current?.focus()
  }

  const activeLabel =
    targetMode === 'flow'
      ? nextTurn
        ? `${nextTurn.label} (${nextTurn.stepNumber}/${nextTurn.totalSteps})`
        : 'Draft Selesai'
      : MANUAL_TARGETS.find((t) => t.id === targetMode)?.label || 'Pick'

  const flowBadgeClass =
    nextTurn?.tone === 'enemy'
      ? 'border-[#E05263] bg-[#E05263]/20 text-[#F4A6AF]'
      : nextTurn?.tone === 'ally'
        ? 'border-[#4D93F6] bg-[#4D93F6]/20 text-[#9CC0F8]'
        : 'border-[#E2B455] bg-[#E2B455]/20 text-[#F1D28A]'

  return (
    <section
      aria-label="Input Draft Cepat"
      className="space-y-2 rounded-md border border-[#2C3341] bg-[#14171D] p-2.5"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#E2B455]">
          <Zap className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Cepat</span>
        </span>

        {/* Alur ML (otomatis) + 4 override manual */}
        <div className="flex gap-1 overflow-x-auto" role="radiogroup" aria-label="Target slot cepat">
          <button
            type="button"
            role="radio"
            aria-checked={targetMode === 'flow'}
            disabled={!nextTurn}
            onClick={() => {
              setTargetMode('flow')
              inputRef.current?.focus()
            }}
            className={`press-tactile inline-flex min-h-8 shrink-0 items-center gap-1 rounded border px-2 text-[11px] font-bold tabular-nums disabled:cursor-not-allowed disabled:opacity-35 ${
              targetMode === 'flow'
                ? flowBadgeClass
                : 'border-[#272C37] bg-[#0E1013] text-[#9A9FA9] hover:text-white'
            }`}
          >
            <span>Alur ML</span>
            {nextTurn && (
              <span className="text-[10px] opacity-85">
                {nextTurn.stepNumber}/{nextTurn.totalSteps}
              </span>
            )}
          </button>

          {MANUAL_TARGETS.map((opt) => {
            const active = targetMode === opt.id
            const full = counts[opt.id] >= limits[opt.id]
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={full}
                onClick={() => {
                  setTargetMode(opt.id)
                  inputRef.current?.focus()
                }}
                className={`press-tactile inline-flex min-h-8 shrink-0 items-center gap-1 rounded border px-2 text-[11px] font-semibold tabular-nums disabled:cursor-not-allowed disabled:opacity-35 ${
                  active
                    ? opt.activeClass
                    : 'border-[#272C37] bg-[#0E1013] text-[#9A9FA9] hover:text-white'
                }`}
              >
                <span className="sm:hidden">{opt.short}</span>
                <span className="hidden sm:inline">{opt.label}</span>
                <span className="text-[10px] opacity-80">
                  {counts[opt.id]}/{limits[opt.id]}
                </span>
              </button>
            )
          })}
        </div>

        {/* Always-ready quick search input */}
        <div className="relative min-w-[180px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#676E7D]" aria-hidden="true" />
          <label htmlFor="quick-draft-input" className="sr-only">
            Ketik hero untuk {activeLabel}
          </label>
          <input
            id="quick-draft-input"
            ref={inputRef}
            type="search"
            disabled={allFull || !effectiveGroup}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Tab' && targetMode !== 'flow') {
                const flipped = FLIP_SIDE[targetMode]
                if (flipped && counts[flipped] < limits[flipped]) {
                  e.preventDefault()
                  setTargetMode(flipped)
                }
                return
              }
              if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
              e.preventDefault()
              if (suggestions[0]) commitPick(suggestions[0].slug)
            }}
            placeholder={
              allFull
                ? 'Semua slot draft sudah penuh'
                : `${activeLabel}: ketik nama/alias + Enter`
            }
            autoComplete="off"
            className="min-h-9 w-full rounded border border-[#2F3644] bg-[#0E1013] pl-8 pr-2.5 text-xs text-[#ECEEF2] placeholder:text-[#676E7D] focus:border-[#E2B455] focus:outline-none disabled:opacity-50"
          />
        </div>
      </div>

      {/* 1-row quick tap suggestion strip (ban rate saat fase ban, tier saat pick) */}
      {!allFull && effectiveGroup && suggestions.length > 0 && (
        <div className="flex gap-1.5 overflow-x-auto pb-0.5">
          {suggestions.map((hero, idx) => (
            <button
              key={hero.slug}
              type="button"
              onClick={() => commitPick(hero.slug)}
              className={`press-tactile inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded border py-0.5 pl-1 pr-2 text-[11px] font-semibold ${
                idx === 0 && query.trim()
                  ? 'border-[#E2B455] bg-[#E2B455]/18 text-[#F1D28A]'
                  : isEffectiveBan
                    ? 'border-[#4A262D] bg-[#161113] text-[#ECEEF2] hover:border-[#E05263]'
                    : 'border-[#272C37] bg-[#0E1013] text-[#ECEEF2] hover:border-[#4D93F6]'
              }`}
            >
              <HeroAvatar hero={hero} size="xs" className="h-6 w-6 rounded-sm border-0" />
              <span className="max-w-[92px] truncate">{hero.name}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  )
}
