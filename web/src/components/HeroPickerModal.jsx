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
      const timer = setTimeout(() => searchInputRef.current?.focus(), 40)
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
          if (!lanes.some((l) => l.toLowerCase() === laneFilter.toLowerCase())) return false
        }
        if (!q) return true
        return (
          hero.name.toLowerCase().includes(q) ||
          hero.slug.toLowerCase().includes(q) ||
          (Array.isArray(hero.aliases) && hero.aliases.some((a) => a.toLowerCase().includes(q)))
        )
      })
      .sort((a, b) => {
        const aInPool = heroPoolSlugs.has(a.slug) ? 0 : 1
        const bInPool = heroPoolSlugs.has(b.slug) ? 0 : 1
        if (aInPool !== bInPool) return aInPool - bInPool
        return a.name.localeCompare(b.name)
      })
  }, [heroes, query, laneFilter, heroPoolSlugs])

  if (!isOpen) return null

  const accentText =
    slotTone === 'enemy' ? 'text-[#E05263]' : slotTone === 'ban' ? 'text-[#E2B455]' : 'text-[#4D93F6]'

  return (
    <div
      className="anim-overlay fixed inset-0 z-50 flex items-end justify-center bg-black/75 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="hero-picker-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="anim-sheet flex max-h-[88dvh] w-full flex-col rounded-t-lg border border-[#323846] bg-[#15181E] shadow-2xl sm:max-w-xl sm:rounded-lg">
        <div className="flex items-center justify-between gap-3 border-b border-[#262B36] bg-[#111318] px-4 py-3">
          <div className="min-w-0">
            <h2 id="hero-picker-title" className={`font-display truncate text-lg font-bold uppercase tracking-wide ${accentText}`}>
              {slotLabel}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {currentHeroSlug && (
              <button
                type="button"
                onClick={onClearSlot}
                className="press-tactile min-h-10 rounded border border-[#E05263]/50 bg-[#E05263]/10 px-3 text-xs font-semibold text-[#F08A95]"
              >
                Kosongkan
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pemilih hero"
              className="press-tactile flex h-10 w-10 items-center justify-center rounded border border-[#2F3644] bg-[#1D212A] text-[#ECEEF2]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="space-y-2.5 border-b border-[#262B36] px-4 py-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#676E7D]" aria-hidden="true" />
            <label htmlFor="hero-search-input" className="sr-only">
              Cari nama atau alias hero
            </label>
            <input
              id="hero-search-input"
              ref={searchInputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ketik nama atau alias (mis. haya, lance, yz)..."
              autoComplete="off"
              className="min-h-11 w-full rounded border border-[#2F3644] bg-[#0E1013] pl-10 pr-10 text-sm text-[#ECEEF2] placeholder:text-[#676E7D] focus:border-[#E2B455] focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Hapus pencarian"
                className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded text-[#9A9FA9]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex gap-1.5 overflow-x-auto pb-0.5">
            {['ALL', ...STANDARD_LANES].map((lane) => {
              const active = laneFilter === lane
              return (
                <button
                  key={lane}
                  type="button"
                  onClick={() => setLaneFilter(lane)}
                  className={`press-tactile min-h-10 shrink-0 rounded border px-3 text-xs font-semibold ${
                    active
                      ? 'border-[#E2B455] bg-[#E2B455]/15 text-[#F1D28A]'
                      : 'border-[#262B36] bg-[#0E1013] text-[#9A9FA9]'
                  }`}
                >
                  {lane === 'ALL' ? 'Semua' : lane.replace(' Lane', '')}
                </button>
              )
            })}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2 pb-safe">
          {filteredHeroes.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
              <p className="text-sm text-[#9A9FA9]">Hero tidak ditemukan.</p>
              <button
                type="button"
                onClick={() => {
                  setQuery('')
                  setLaneFilter('ALL')
                }}
                className="press-tactile min-h-10 rounded border border-[#2F3644] bg-[#1D212A] px-4 text-xs font-semibold text-[#ECEEF2]"
              >
                Reset Pencarian
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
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
                    className={`press-tactile flex min-h-13 items-center gap-2 rounded border px-2 py-1.5 text-left ${
                      isCurrent
                        ? 'border-[#E2B455] bg-[#E2B455]/15 text-white'
                        : isDisabled
                          ? 'cursor-not-allowed border-[#1F232C] bg-[#101217] opacity-35'
                          : 'border-[#262B36] bg-[#111318] text-[#ECEEF2] hover:border-[#4A5263] hover:bg-[#1D212A]'
                    }`}
                  >
                    <HeroAvatar hero={hero} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1">
                        <span className="truncate text-xs font-semibold">{hero.name}</span>
                        {isPool && (
                          <Star className="h-3 w-3 shrink-0 fill-[#E2B455] text-[#E2B455]" aria-label="Hero andalan" />
                        )}
                      </div>
                      <p className="truncate text-[10px] text-[#9A9FA9]">
                        {hero.lanes?.map((l) => l.replace(' Lane', '')).join(' · ') || hero.roles?.[0] || 'Flex'}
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
