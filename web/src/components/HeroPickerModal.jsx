import { useEffect, useMemo, useRef, useState } from 'react'
import { Search, X } from 'lucide-react'
import { STANDARD_LANES, STANDARD_ROLES } from '../lib/dataCache'
import { useModalFocusTrap } from '../lib/useModalFocusTrap'
import { HeroPortraitTile } from './HeroPortraitTile'
import { ROLE_META } from './RoleMeta'
import { computeTierPower } from './TierBadge'

export function HeroPickerModal({
  isOpen,
  slotLabel,
  slotTone = 'ally',
  heroes,
  statsByHeroId = null,
  usedSlugs,
  heroPoolSlugs,
  currentHeroSlug,
  onSelect,
  onClearSlot,
  onClose,
}) {
  const [query, setQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState('ALL')
  const [laneFilter, setLaneFilter] = useState('ALL')
  const [damageFilter, setDamageFilter] = useState('ALL')
  const searchInputRef = useRef(null)
  const modalRef = useRef(null)

  useModalFocusTrap(isOpen, modalRef)

  useEffect(() => {
    if (isOpen) {
      setQuery('')
      setRoleFilter('ALL')
      setLaneFilter('ALL')
      setDamageFilter('ALL')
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
        if (roleFilter !== 'ALL') {
          const roles = Array.isArray(hero.roles) ? hero.roles : []
          if (!roles.some((r) => r.toLowerCase() === roleFilter.toLowerCase())) return false
        }
        if (laneFilter !== 'ALL') {
          const lanes = Array.isArray(hero.lanes) ? hero.lanes : []
          if (!lanes.some((l) => l.toLowerCase() === laneFilter.toLowerCase())) return false
        }
        if (damageFilter !== 'ALL') {
          const dt = (hero.damage_type || '').toLowerCase()
          const roles = (hero.roles || []).map((r) => r.toLowerCase())
          const isMagic = dt === 'magic' || roles.includes('mage')
          if (damageFilter === 'magic' && !isMagic) return false
          if (damageFilter === 'physical' && dt !== 'physical') return false
          if (damageFilter === 'mixed' && dt !== 'mixed') return false
        }
        if (!q) return true
        return (
          hero.name.toLowerCase().includes(q) ||
          hero.slug.toLowerCase().includes(q) ||
          (Array.isArray(hero.aliases) && hero.aliases.some((a) => a.toLowerCase().includes(q)))
        )
      })
      .sort((a, b) => {
        const aPower = computeTierPower(statsByHeroId?.get(a.id) || null)
        const bPower = computeTierPower(statsByHeroId?.get(b.id) || null)
        if (bPower !== aPower) return bPower - aPower
        const aInPool = heroPoolSlugs.has(a.slug) ? 0 : 1
        const bInPool = heroPoolSlugs.has(b.slug) ? 0 : 1
        if (aInPool !== bInPool) return aInPool - bInPool
        return a.name.localeCompare(b.name)
      })
  }, [heroes, statsByHeroId, query, roleFilter, laneFilter, damageFilter, heroPoolSlugs])

  if (!isOpen) return null

  const accentText =
    slotTone === 'enemy' ? 'text-[#E05263]' : slotTone === 'ban' ? 'text-[#E2B455]' : 'text-[#4D93F6]'

  return (
    <div
      className="anim-overlay fixed inset-0 z-50 flex items-end justify-center bg-black/80 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="hero-picker-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        ref={modalRef}
        className="anim-sheet flex max-h-[90dvh] w-full flex-col rounded-t-lg border border-[#323846] bg-[#15181E] shadow-2xl sm:max-w-2xl sm:rounded-lg"
      >
        <div className="flex items-center justify-between gap-3 border-b border-[#262B36] bg-[#111318] px-3.5 py-2.5">
          <h2 id="hero-picker-title" className={`font-display truncate text-xl font-bold uppercase tracking-wide ${accentText}`}>
            {slotLabel}
          </h2>
          <div className="flex items-center gap-2">
            {currentHeroSlug && (
              <button
                type="button"
                onClick={onClearSlot}
                className="press-tactile min-h-9 rounded border border-[#E05263]/60 bg-[#E05263]/12 px-3 text-xs font-semibold text-[#F08A95]"
              >
                Kosongkan
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pemilih hero"
              className="press-tactile flex h-9 w-9 items-center justify-center rounded border border-[#2F3644] bg-[#1D212A] text-[#ECEEF2]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-b border-[#262B36] bg-[#12151B] px-3 py-2.5">
          <div className="relative min-w-[180px] flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#676E7D]" aria-hidden="true" />
            <label htmlFor="hero-search-input" className="sr-only">Cari hero</label>
            <input
              id="hero-search-input"
              ref={searchInputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
                e.preventDefault()
                const firstSelectable = filteredHeroes.find(
                  (h) => !usedSlugs.has(h.slug) || h.slug === currentHeroSlug
                )
                if (firstSelectable) onSelect(firstSelectable.slug)
              }}
              placeholder="Cari nama atau alias..."
              autoComplete="off"
              className="min-h-10 w-full rounded border border-[#2F3644] bg-[#0E1013] pl-9 pr-8 text-xs text-[#ECEEF2] placeholder:text-[#8F96A3] focus:border-[#E2B455] focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Hapus pencarian"
                className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center text-[#9A9FA9]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex gap-1 overflow-x-auto pb-0.5" role="tablist" aria-label="Filter role hero">
            {['ALL', ...STANDARD_ROLES].map((role) => {
              const active = roleFilter === role
              const meta = ROLE_META[role] || ROLE_META.ALL
              const Icon = meta.icon
              return (
                <button
                  key={role}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  title={role === 'ALL' ? 'Semua Role' : role}
                  onClick={() => setRoleFilter(role)}
                  className={`press-tactile inline-flex h-10 shrink-0 items-center gap-1 rounded border px-2.5 text-[11px] font-semibold ${
                    active
                      ? 'border-[#E2B455] bg-[#E2B455]/18 text-[#F1D28A]'
                      : 'border-[#272C37] bg-[#0E1013] text-[#9A9FA9] hover:text-white'
                  }`}
                >
                  <Icon className={`h-3.5 w-3.5 ${active ? 'text-[#E2B455]' : meta.color}`} aria-hidden="true" />
                  <span>{role === 'ALL' ? 'All' : role}</span>
                </button>
              )
            })}
          </div>

          <div className="flex w-full gap-1 overflow-x-auto pb-0.5" role="tablist" aria-label="Filter lane hero">
            {['ALL', ...STANDARD_LANES].map((lane) => {
              const active = laneFilter === lane
              const shortLabel = lane === 'ALL' ? 'Semua Lane' : lane.replace(' Lane', '')
              const mobileLabel = lane === 'ALL' ? 'Semua' : shortLabel
              return (
                <button
                  key={lane}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setLaneFilter(lane)}
                  className={`press-tactile h-8 flex-auto shrink-0 whitespace-nowrap rounded border px-2 text-[10px] font-semibold sm:flex-initial sm:text-[11px] ${
                    active
                      ? 'border-[#4D93F6] bg-[#4D93F6]/20 text-[#9CC0F8]'
                      : 'border-[#272C37] bg-[#0E1013] text-[#9A9FA9] hover:text-white'
                  }`}
                >
                  <span className="sm:hidden">{mobileLabel}</span>
                  <span className="hidden sm:inline">{shortLabel}</span>
                </button>
              )
            })}
          </div>

          <div className="flex gap-1">
            {[
              { id: 'ALL', label: 'Semua' },
              { id: 'magic', label: 'Magic' },
              { id: 'physical', label: 'Physical' },
              { id: 'mixed', label: 'Mixed' },
            ].map((dm) => {
              const active = damageFilter === dm.id
              return (
                <button
                  key={dm.id}
                  type="button"
                  onClick={() => setDamageFilter(dm.id)}
                  className={`press-tactile h-8 rounded border px-2.5 text-[11px] font-semibold ${
                    active
                      ? dm.id === 'magic'
                        ? 'border-[#8F70D6] bg-[#8F70D6]/20 text-[#D0C1F7]'
                        : dm.id === 'physical'
                          ? 'border-[#E2B455] bg-[#E2B455]/20 text-[#F1D28A]'
                          : dm.id === 'mixed'
                            ? 'border-[#4CC38A] bg-[#4CC38A]/20 text-[#A8E3C6]'
                            : 'border-[#E2B455] bg-[#E2B455]/15 text-[#F1D28A]'
                      : 'border-[#272C37] bg-[#0E1013] text-[#9A9FA9] hover:text-white'
                  }`}
                >
                  {dm.label}
                </button>
              )
            })}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2.5 pb-safe">
          {filteredHeroes.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
              <p className="text-sm text-[#9A9FA9]">Hero tidak ditemukan.</p>
              <button
                type="button"
                onClick={() => {
                  setQuery('')
                  setRoleFilter('ALL')
                  setLaneFilter('ALL')
                  setDamageFilter('ALL')
                }}
                className="press-tactile min-h-10 rounded border border-[#2F3644] bg-[#1D212A] px-4 text-xs font-semibold text-[#ECEEF2]"
              >
                Reset Pencarian
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
              {filteredHeroes.map((hero) => {
                const isCurrent = hero.slug === currentHeroSlug
                const isDisabled = usedSlugs.has(hero.slug) && !isCurrent
                return (
                  <HeroPortraitTile
                    key={hero.slug}
                    hero={hero}
                    selected={isCurrent}
                    disabled={isDisabled}
                    inPool={heroPoolSlugs.has(hero.slug)}
                    tierStat={statsByHeroId ? statsByHeroId.get(hero.id) || null : undefined}
                    onClick={() => onSelect(hero.slug)}
                  />
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
