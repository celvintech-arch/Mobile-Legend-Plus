import { useEffect, useMemo, useRef, useState } from 'react'
import { Search, Star, X } from 'lucide-react'
import { STANDARD_LANES } from '../lib/dataCache'
import { HeroAvatar } from './HeroAvatar'

export function HeroPickerModal({
  isOpen,
  slotLabel,
  slotTone = 'ally',
  heroes,
  usedSlugs,
  heroPoolSlugs,
  currentHeroSlug,
  onSelect,
  onClearSlot,
  onClose,
}) {
  const [query, setQuery] = useState('')
  const [laneFilter, setLaneFilter] = useState('ALL')
  const searchInputRef = useRef(null)

  useEffect(() => {
    if (isOpen) {
      setQuery('')
      setLaneFilter('ALL')
      const timer = setTimeout(() => {
        searchInputRef.current?.focus()
      }, 40)
      return () => clearTimeout(timer)
    }
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return
    function onKeyDown(e) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isOpen, onClose])

  const filteredHeroes = useMemo(() => {
    const q = query.trim().toLowerCase()
    return heroes
      .filter((hero) => {
        if (laneFilter !== 'ALL') {
          const lanes = Array.isArray(hero.lanes) ? hero.lanes : []
          if (!lanes.some((l) => l.toLowerCase() === laneFilter.toLowerCase())) {
            return false
          }
        }
        if (!q) return true
        const matchName = hero.name.toLowerCase().includes(q)
        const matchSlug = hero.slug.toLowerCase().includes(q)
        const matchAlias = Array.isArray(hero.aliases) && hero.aliases.some((a) => a.toLowerCase().includes(q))
        return matchName || matchSlug || matchAlias
      })
      .sort((a, b) => {
        const aInPool = heroPoolSlugs.has(a.slug) ? 0 : 1
        const bInPool = heroPoolSlugs.has(b.slug) ? 0 : 1
        if (aInPool !== bInPool) return aInPool - bInPool
        return a.name.localeCompare(b.name)
      })
  }, [heroes, query, laneFilter, heroPoolSlugs])

  if (!isOpen) return null

  const toneHeader =
    slotTone === 'enemy'
      ? 'text-rose-300 border-rose-500/30'
      : slotTone === 'ban'
        ? 'text-amber-300 border-amber-500/30'
        : 'text-sky-300 border-sky-500/30'

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/75 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="hero-picker-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="flex max-h-[88dvh] w-full flex-col rounded-t-2xl border border-[#24324B] bg-[#111827] shadow-2xl sm:max-w-xl sm:rounded-2xl">
        {/* Header */}
        <div className={`flex items-center justify-between gap-3 border-b px-4 py-3 ${toneHeader}`}>
          <div className="min-w-0">
            <h2 id="hero-picker-title" className="truncate text-base font-semibold">
              Pilih Hero — {slotLabel}
            </h2>
            <p className="text-xs text-[#94A3B8]">
              Hero yang sudah di-pick/ban otomatis dikunci.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {currentHeroSlug && (
              <button
                type="button"
                onClick={onClearSlot}
                className="min-h-11 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 text-xs font-medium text-rose-200 hover:bg-rose-500/20"
              >
                Kosongkan
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pemilih hero"
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-[#24324B] bg-[#182235] text-slate-200 hover:bg-slate-700"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Search + Lane Filter */}
        <div className="space-y-3 border-b border-[#24324B] px-4 py-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <label htmlFor="hero-search-input" className="sr-only">
              Cari nama atau alias hero
            </label>
            <input
              id="hero-search-input"
              ref={searchInputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nama atau alias (mis. yz, khuf)..."
              autoComplete="off"
              className="min-h-12 w-full rounded-xl border border-[#24324B] bg-[#0B1120] pl-10 pr-10 text-sm text-[#F1F5F9] placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Hapus pencarian"
                className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:text-slate-200"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setLaneFilter('ALL')}
              className={`min-h-11 shrink-0 rounded-lg border px-3.5 text-xs font-semibold transition-colors ${
                laneFilter === 'ALL'
                  ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                  : 'border-[#24324B] bg-[#182235] text-slate-300 hover:bg-slate-700/70'
              }`}
            >
              Semua Lane
            </button>
            {STANDARD_LANES.map((lane) => (
              <button
                key={lane}
                type="button"
                onClick={() => setLaneFilter(lane)}
                className={`min-h-11 shrink-0 rounded-lg border px-3.5 text-xs font-semibold transition-colors ${
                  laneFilter === lane
                    ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                    : 'border-[#24324B] bg-[#182235] text-slate-300 hover:bg-slate-700/70'
                }`}
              >
                {lane.replace(' Lane', '')}
              </button>
            ))}
          </div>
        </div>

        {/* Hero Grid */}
        <div className="flex-1 overflow-y-auto p-3 pb-safe">
          {filteredHeroes.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
              <p className="text-sm text-[#94A3B8]">Hero tidak ditemukan.</p>
              <button
                type="button"
                onClick={() => {
                  setQuery('')
                  setLaneFilter('ALL')
                }}
                className="min-h-11 rounded-lg border border-[#24324B] bg-[#182235] px-4 text-xs font-semibold text-slate-200 hover:bg-slate-700"
              >
                Reset Pencarian
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {filteredHeroes.map((hero) => {
                const isCurrent = hero.slug === currentHeroSlug
                const isDisabled = usedSlugs.has(hero.slug) && !isCurrent
                const isPool = heroPoolSlugs.has(hero.slug)

                return (
                  <button
                    key={hero.slug}
                    type="button"
                    disabled={isDisabled}
                    onClick={() => onSelect(hero.slug)}
                    className={`flex min-h-14 items-center gap-2.5 rounded-xl border p-2 text-left transition-colors ${
                      isCurrent
                        ? 'border-sky-400 bg-sky-500/20 text-white'
                        : isDisabled
                          ? 'cursor-not-allowed border-[#1e293b] bg-[#0d1424] opacity-40'
                          : 'border-[#24324B] bg-[#182235] text-[#F1F5F9] hover:border-slate-500 hover:bg-slate-700/80'
                    }`}
                  >
                    <HeroAvatar hero={hero} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1">
                        <span className="truncate text-xs font-semibold">{hero.name}</span>
                        {isPool && (
                          <Star
                            className="h-3 w-3 shrink-0 fill-amber-400 text-amber-400"
                            aria-label="Hero andalan"
                          />
                        )}
                      </div>
                      <p className="truncate text-[11px] text-[#94A3B8]">
                        {hero.lanes?.map((l) => l.replace(' Lane', '')).join(' · ') || hero.roles?.join(' · ') || 'Flex'}
                      </p>
                    </div>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
