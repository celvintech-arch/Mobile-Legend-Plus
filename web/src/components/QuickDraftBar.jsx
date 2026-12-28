import { useEffect, useMemo, useRef, useState } from 'react'
import { Search, Zap } from 'lucide-react'
import { HeroAvatar } from './HeroAvatar'
import { computeTierPower } from './TierBadge'

const TARGET_OPTIONS = [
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
  onQuickFillSlot,
  focusTrigger = 0,
}) {
  // Default ke 'Pick Musuh' supaya pemain ranked bisa langsung input tanpa repot ban dulu
  const [targetGroup, setTargetGroup] = useState('enemyPicks')
  const [query, setQuery] = useState('')
  const inputRef = useRef(null)

  useEffect(() => {
    if (focusTrigger > 0) {
      inputRef.current?.focus()
    }
  }, [focusTrigger])

  const counts = useMemo(
    () => ({
      enemyPicks: draft.enemyPicks.filter(Boolean).length,
      allyPicks: draft.allyPicks.filter(Boolean).length,
      enemyBans: draft.enemyBans.filter(Boolean).length,
      allyBans: draft.allyBans.filter(Boolean).length,
    }),
    [draft]
  )

  // Jika slot grup aktif sudah penuh 5/5, pindah otomatis ke grup kosong berikutnya
  useEffect(() => {
    if (counts[targetGroup] < 5) return
    const nextOpen = TARGET_OPTIONS.find((opt) => counts[opt.id] < 5)
    if (nextOpen) setTargetGroup(nextOpen.id)
  }, [counts, targetGroup])

  const allFull = counts.enemyPicks === 5 && counts.allyPicks === 5 && counts.enemyBans === 5 && counts.allyBans === 5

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
          // Prioritaskan kecocokan awalan nama / alias tepat saat mengetik cepat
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
  }, [heroes, statsByHeroId, usedSlugs, query])

  function commitPick(slug) {
    if (!slug || counts[targetGroup] >= 5) return
    onQuickFillSlot(targetGroup, slug)
    setQuery('')
    inputRef.current?.focus()
  }

  const activeMeta = TARGET_OPTIONS.find((t) => t.id === targetGroup) || TARGET_OPTIONS[0]

  return (
    <section
      aria-label="Input Draft Cepat"
      className="space-y-2 rounded-md border border-[#2C3341] bg-[#14171D] p-2.5"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#E2B455]">
          <Zap className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Mode Cepat</span>
        </span>

        {/* 4 Target Pills — bebas klik B1/B2/B3 satu per satu */}
        <div className="flex gap-1 overflow-x-auto" role="radiogroup" aria-label="Target slot cepat">
          {TARGET_OPTIONS.map((opt) => {
            const active = targetGroup === opt.id
            const full = counts[opt.id] >= 5
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={full}
                onClick={() => {
                  setTargetGroup(opt.id)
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
                <span className="text-[10px] opacity-80">{counts[opt.id]}/5</span>
              </button>
            )
          })}
        </div>

        {/* Always-ready quick search input */}
        <div className="relative min-w-[180px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#676E7D]" aria-hidden="true" />
          <label htmlFor="quick-draft-input" className="sr-only">
            Ketik hero untuk {activeMeta.label}
          </label>
          <input
            id="quick-draft-input"
            ref={inputRef}
            type="search"
            disabled={allFull}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Tab') {
                const flipped = FLIP_SIDE[targetGroup]
                if (flipped && counts[flipped] < 5) {
                  e.preventDefault()
                  setTargetGroup(flipped)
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
                : `${activeMeta.label}: ketik nama/alias + Enter (Tab tukar sisi)`
            }
            autoComplete="off"
            className="min-h-9 w-full rounded border border-[#2F3644] bg-[#0E1013] pl-8 pr-2.5 text-xs text-[#ECEEF2] placeholder:text-[#676E7D] focus:border-[#E2B455] focus:outline-none disabled:opacity-50"
          />
        </div>
      </div>

      {/* 1-row quick tap suggestion strip (zero modal!) */}
      {!allFull && suggestions.length > 0 && (
        <div className="flex gap-1.5 overflow-x-auto pb-0.5">
          {suggestions.map((hero, idx) => (
            <button
              key={hero.slug}
              type="button"
              onClick={() => commitPick(hero.slug)}
              className={`press-tactile inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded border py-0.5 pl-1 pr-2 text-[11px] font-semibold ${
                idx === 0 && query.trim()
                  ? 'border-[#E2B455] bg-[#E2B455]/18 text-[#F1D28A]'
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
