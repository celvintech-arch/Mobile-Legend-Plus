import { useMemo, useState } from 'react'
import { ArrowUpDown, Gem, Scale, Search, SlidersHorizontal, Star, TrendingDown, TrendingUp, TriangleAlert, X } from 'lucide-react'
import { ACTIVE_RANK_TIERS, STANDARD_LANES, STANDARD_ROLES, UNAVAILABLE_RANK_TIERS } from '../lib/dataCache'
import { computeMetaShifts } from '../lib/metaShifts'
import { classifyMetaSignal, computeTierContext } from '../lib/scoring'
import { HeroAvatar } from '../components/HeroAvatar'
import { HeroCompareModal } from '../components/HeroCompareModal'
import { LaneIcon } from '../components/LaneIcon'
import { ROLE_META } from '../components/RoleMeta'
import { computeTierPower, TierBadge } from '../components/TierBadge'

const SORT_OPTIONS = [
  { id: 'tier', label: 'Tier (S+ → C)' },
  { id: 'win_rate', label: 'Win Rate' },
  { id: 'ban_rate', label: 'Ban Rate' },
  { id: 'pick_rate', label: 'Pick Rate' },
  { id: 'trend_delta_ban', label: 'Tren Ban' },
]

export function TierListPage({
  heroes,
  heroesById = null,
  heroStats = [],
  heroTags = [],
  heroMatchups = [],
  items = [],
  statsByHeroId,
  heroPoolSlugs,
  rankTier,
  activeWindow = null,
  onRankTierChange,
  onSelectHeroDetail,
  onTogglePoolHero = null,
}) {
  const [roleFilter, setRoleFilter] = useState('ALL')
  const [laneFilter, setLaneFilter] = useState('ALL')
  const [signalFilter, setSignalFilter] = useState('ALL')
  const [sortBy, setSortBy] = useState('tier')
  const [query, setQuery] = useState('')
  const [compareMode, setCompareMode] = useState(false)
  const [compareSlugs, setCompareSlugs] = useState([])
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false)
  const activeFilterCount =
    (roleFilter !== 'ALL' ? 1 : 0) +
    (laneFilter !== 'ALL' ? 1 : 0) +
    (signalFilter !== 'ALL' ? 1 : 0)

  const tierContext = useMemo(
    () => computeTierContext([...statsByHeroId.values()]),
    [statsByHeroId]
  )

  const metaShifts = useMemo(
    () => computeMetaShifts(heroes, statsByHeroId, { limit: 4 }),
    [heroes, statsByHeroId]
  )

  const signalCounts = useMemo(() => {
    let gem = 0
    let trap = 0
    for (const hero of heroes) {
      const sig = classifyMetaSignal(statsByHeroId.get(hero.id) || null, tierContext)
      if (sig?.id === 'hidden_gem') gem += 1
      if (sig?.id === 'trap_pick') trap += 1
    }
    return { gem, trap }
  }, [heroes, statsByHeroId, tierContext])

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return heroes
      .map((hero) => {
        const stat = statsByHeroId.get(hero.id) || null
        const tierPower = computeTierPower(stat)
        const wr = stat?.win_rate != null ? Number(stat.win_rate) : -1
        const pr = stat?.pick_rate != null ? Number(stat.pick_rate) : -1
        const br = stat?.ban_rate != null ? Number(stat.ban_rate) : -1
        const trendBan = stat?.trend_delta_ban != null ? Number(stat.trend_delta_ban) : -999
        const metaSignal = classifyMetaSignal(stat, tierContext)

        return { hero, stat, tierPower, wr, pr, br, trendBan, metaSignal }
      })
      .filter(({ hero, metaSignal }) => {
        if (roleFilter !== 'ALL') {
          const roles = Array.isArray(hero.roles) ? hero.roles : []
          if (!roles.some((r) => r.toLowerCase() === roleFilter.toLowerCase())) return false
        }
        if (laneFilter !== 'ALL') {
          const lanes = Array.isArray(hero.lanes) ? hero.lanes : []
          if (!lanes.some((l) => l.toLowerCase() === laneFilter.toLowerCase())) return false
        }
        if (signalFilter !== 'ALL' && metaSignal?.id !== signalFilter) return false
        if (!q) return true
        return (
          hero.name.toLowerCase().includes(q) ||
          hero.slug.toLowerCase().includes(q) ||
          (Array.isArray(hero.aliases) && hero.aliases.some((a) => a.toLowerCase().includes(q)))
        )
      })
      .sort((a, b) => {
        const field =
          sortBy === 'tier'
            ? 'tierPower'
            : sortBy === 'ban_rate'
              ? 'br'
              : sortBy === 'pick_rate'
                ? 'pr'
                : sortBy === 'trend_delta_ban'
                  ? 'trendBan'
                  : 'wr'
        if (b[field] !== a[field]) return b[field] - a[field]
        return a.hero.name.localeCompare(b.hero.name)
      })
  }, [heroes, statsByHeroId, tierContext, roleFilter, laneFilter, signalFilter, sortBy, query])

  const compareHeroA = compareSlugs[0] ? heroes.find((h) => h.slug === compareSlugs[0]) : null
  const compareHeroB = compareSlugs[1] ? heroes.find((h) => h.slug === compareSlugs[1]) : null

  function handleHeroRowClick(hero) {
    if (!compareMode) {
      onSelectHeroDetail(hero)
      return
    }
    setCompareSlugs((prev) => {
      if (prev.includes(hero.slug)) return prev.filter((s) => s !== hero.slug)
      if (prev.length >= 2) return [prev[1], hero.slug]
      return [...prev, hero.slug]
    })
  }

  return (
    <div className="anim-tab space-y-3">
      <div className="space-y-2.5 border-b border-[#262B36] pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="font-display text-2xl font-bold uppercase tracking-wide text-white">
              Tier List Meta
            </h1>
            <p className="text-xs text-[#9A9FA9]">
              Tier otomatis dihitung dari Win, Pick, dan Ban Rate aktif. Ketuk hero untuk detail.
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-pressed={compareMode}
              onClick={() => {
                setCompareMode((v) => !v)
                setCompareSlugs([])
              }}
              className={`press-tactile inline-flex min-h-10 items-center gap-1.5 rounded border px-2.5 text-xs font-semibold ${
                compareMode
                  ? 'border-[#4D93F6] bg-[#4D93F6]/20 text-[#9CC0F8]'
                  : 'border-[#2F3644] bg-[#15181E] text-[#ECEEF2] hover:border-[#4D93F6]'
              }`}
            >
              <Scale className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{compareMode ? `Pilih (${compareSlugs.length}/2)` : 'Bandingkan'}</span>
              <span className="sm:hidden">{compareMode ? `${compareSlugs.length}/2` : 'VS'}</span>
            </button>
            <select
              aria-label="Pilih Rank Tier"
              value={rankTier}
              onChange={(e) => onRankTierChange(e.target.value)}
              className="min-h-10 rounded border border-[#2F3644] bg-[#15181E] px-2.5 text-xs font-semibold text-[#ECEEF2]"
            >
              {ACTIVE_RANK_TIERS.map((tier) => (
                <option key={tier.id} value={tier.id}>{tier.label}</option>
              ))}
              {UNAVAILABLE_RANK_TIERS.map((tier) => (
                <option key={tier.id} value={tier.id} disabled>{tier.label} (Segera hadir)</option>
              ))}
            </select>
          </div>
        </div>

        {/* Baris ringkas selalu tampil: Search + Sort + Filter toggle (mobile) */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[160px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8F96A3]" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nama atau alias..."
              aria-label="Cari hero di Tier List"
              className="min-h-10 w-full rounded border border-[#2F3644] bg-[#15181E] pl-9 pr-3 text-xs text-[#ECEEF2] placeholder:text-[#8F96A3] focus:border-[#E2B455] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1 rounded border border-[#2F3644] bg-[#15181E] px-2">
            <ArrowUpDown className="h-3.5 w-3.5 text-[#9A9FA9]" aria-hidden="true" />
            <select
              aria-label="Urutkan berdasarkan"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="min-h-10 bg-transparent text-xs font-semibold text-[#ECEEF2] focus:outline-none"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id} className="bg-[#15181E]">{opt.label}</option>
              ))}
            </select>
          </div>

          <button
            type="button"
            aria-expanded={mobileFiltersOpen}
            onClick={() => setMobileFiltersOpen((v) => !v)}
            className={`press-tactile inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded border px-2.5 text-xs font-semibold sm:hidden ${
              mobileFiltersOpen || activeFilterCount > 0
                ? 'border-[#E2B455] bg-[#E2B455]/18 text-[#F1D28A]'
                : 'border-[#2F3644] bg-[#15181E] text-[#ECEEF2]'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Filter</span>
            {activeFilterCount > 0 && (
              <span className="rounded bg-[#E2B455] px-1 text-[10px] font-bold leading-4 text-[#0E1013] tabular-nums">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>

        {/* Panel filter Role + Lane + Sinyal Meta (terbuka di desktop sm+, collapsible di mobile) */}
        <div className={`${mobileFiltersOpen ? 'space-y-2' : 'hidden'} sm:block sm:space-y-2`}>
          <div className="flex gap-1 overflow-x-auto pb-0.5" role="tablist" aria-label="Filter role tier list">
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
                  onClick={() => setRoleFilter(role)}
                  className={`press-tactile inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded border px-2.5 text-xs font-semibold ${
                    active
                      ? 'border-[#E2B455] bg-[#E2B455]/18 text-[#F1D28A]'
                      : 'border-[#262B36] bg-[#15181E] text-[#9A9FA9] hover:text-white'
                  }`}
                >
                  <Icon className={`h-3.5 w-3.5 ${active ? 'text-[#E2B455]' : meta.color}`} aria-hidden="true" />
                  <span>{role === 'ALL' ? 'Semua' : role}</span>
                </button>
              )
            })}
          </div>

          {/* Filter Lane (selaras dengan Draft & Squad) */}
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5" role="tablist" aria-label="Filter lane tier list">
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
                  className={`press-tactile inline-flex min-h-8 flex-auto shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded border px-2 text-[10px] font-semibold sm:flex-initial sm:text-[11px] ${
                    active
                      ? 'border-[#4D93F6] bg-[#4D93F6]/18 text-[#9CC0F8]'
                      : 'border-[#262B36] bg-[#15181E] text-[#9A9FA9] hover:text-white'
                  }`}
                >
                  <LaneIcon lane={lane} className="hidden h-3 w-3 sm:block" />
                  <span className="sm:hidden">{mobileLabel}</span>
                  <span className="hidden sm:inline">{shortLabel}</span>
                </button>
              )
            })}
          </div>

          {/* Filter sinyal meta kompak (rata-rata WR tier aktif sebagai acuan) */}
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter sinyal meta">
          <button
            type="button"
            aria-pressed={signalFilter === 'ALL'}
            onClick={() => setSignalFilter('ALL')}
            className={`press-tactile inline-flex min-h-7 items-center rounded border px-2 text-[11px] font-semibold ${
              signalFilter === 'ALL'
                ? 'border-[#E2B455] bg-[#E2B455]/18 text-[#F1D28A]'
                : 'border-[#262B36] bg-[#15181E] text-[#9A9FA9] hover:text-white'
            }`}
          >
            Semua
          </button>
          <button
            type="button"
            aria-pressed={signalFilter === 'hidden_gem'}
            onClick={() => setSignalFilter((v) => (v === 'hidden_gem' ? 'ALL' : 'hidden_gem'))}
            className={`press-tactile inline-flex min-h-7 items-center gap-1 rounded border px-2 text-[11px] font-semibold ${
              signalFilter === 'hidden_gem'
                ? 'border-[#4CC38A] bg-[#4CC38A]/18 text-[#8CD5B2]'
                : 'border-[#262B36] bg-[#15181E] text-[#9A9FA9] hover:text-[#8CD5B2]'
            }`}
          >
            <Gem className="h-3 w-3 text-[#4CC38A]" aria-hidden="true" />
            <span>Hidden Gem</span>
            <span className="tabular-nums opacity-75">{signalCounts.gem}</span>
          </button>
          <button
            type="button"
            aria-pressed={signalFilter === 'trap_pick'}
            onClick={() => setSignalFilter((v) => (v === 'trap_pick' ? 'ALL' : 'trap_pick'))}
            className={`press-tactile inline-flex min-h-7 items-center gap-1 rounded border px-2 text-[11px] font-semibold ${
              signalFilter === 'trap_pick'
                ? 'border-[#E05263] bg-[#E05263]/18 text-[#F4A6AF]'
                : 'border-[#262B36] bg-[#15181E] text-[#9A9FA9] hover:text-[#F4A6AF]'
            }`}
          >
            <TriangleAlert className="h-3 w-3 text-[#E05263]" aria-hidden="true" />
            <span>Trap Pick</span>
            <span className="tabular-nums opacity-75">{signalCounts.trap}</span>
          </button>
          <span className="ml-auto hidden text-[10px] font-medium text-[#A5ACB8] tabular-nums sm:inline">
            Acuan WR rata-rata tier: {tierContext.avgWr.toFixed(1)}%
          </span>
        </div>
        <p className="text-[10px] text-[#9A9FA9]">
          <strong className="text-[#8CD5B2]">Gem:</strong> jarang dipilih, WR tinggi ·{' '}
          <strong className="text-[#F4A6AF]">Trap:</strong> populer, WR di bawah rata-rata tier ·{' '}
          <span className="sm:hidden tabular-nums">Acuan WR: {tierContext.avgWr.toFixed(1)}%</span>
        </p>
        </div>

        {/* Banner panduan saat mode Bandingkan aktif */}
        {compareMode && (
          <div className="flex items-center justify-between gap-2 rounded border border-[#4D93F6]/50 bg-[#131C2B] px-3 py-1.5 text-xs text-[#9CC0F8]">
            <span>
              Ketuk <strong>2 hero</strong> untuk membandingkan statistik &amp; kurva durasi ({compareSlugs.length}/2 dipilih).
            </span>
            <button
              type="button"
              onClick={() => {
                setCompareMode(false)
                setCompareSlugs([])
              }}
              aria-label="Batalkan perbandingan"
              className="flex h-6 w-6 items-center justify-center rounded hover:bg-white/10"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {/* Pergeseran Meta (Rising & Falling) — tersembunyi saat sedang mencari nama hero */}
      {!query.trim() && (metaShifts.rising.length > 0 || metaShifts.falling.length > 0) && (
        <section
          aria-label="Pergeseran Meta Terbesar"
          className="grid grid-cols-1 gap-2 sm:grid-cols-2"
        >
          {metaShifts.rising.length > 0 && (
            <div className="space-y-1.5 rounded-md border border-[#284D3D]/80 bg-[#101A16] px-3 py-2">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#8CD5B2]">
                <TrendingUp className="h-3.5 w-3.5 text-[#4CC38A]" aria-hidden="true" />
                <span>Naik Pesat</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {metaShifts.rising.map(({ hero, trendBan, trendPick }) => (
                  <button
                    key={`up-${hero.slug}`}
                    type="button"
                    onClick={() => handleHeroRowClick(hero)}
                    className="press-tactile inline-flex items-center gap-1.5 rounded border border-[#284D3D] bg-[#14231C] py-0.5 pl-0.5 pr-2 text-[11px] font-semibold text-[#ECEEF2] hover:border-[#4CC38A]"
                  >
                    <HeroAvatar hero={hero} size="xs" className="h-5 w-5 rounded-sm border-0" />
                    <span className="max-w-[78px] truncate">{hero.name}</span>
                    <span className="text-[10px] font-bold text-[#4CC38A] tabular-nums">
                      {trendBan >= 0.5 ? `+${trendBan.toFixed(1)}%B` : `+${trendPick.toFixed(2)}%P`}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {metaShifts.falling.length > 0 && (
            <div className="space-y-1.5 rounded-md border border-[#562A32]/80 bg-[#191114] px-3 py-2">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#F4A6AF]">
                <TrendingDown className="h-3.5 w-3.5 text-[#E05263]" aria-hidden="true" />
                <span>Turun</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {metaShifts.falling.map(({ hero, trendBan, trendPick }) => (
                  <button
                    key={`dn-${hero.slug}`}
                    type="button"
                    onClick={() => handleHeroRowClick(hero)}
                    className="press-tactile inline-flex items-center gap-1.5 rounded border border-[#562A32] bg-[#241316] py-0.5 pl-0.5 pr-2 text-[11px] font-semibold text-[#ECEEF2] hover:border-[#E05263]"
                  >
                    <HeroAvatar hero={hero} size="xs" className="h-5 w-5 rounded-sm border-0" />
                    <span className="max-w-[78px] truncate">{hero.name}</span>
                    <span className="text-[10px] font-bold text-[#F4A6AF] tabular-nums">
                      {trendBan <= -0.5 ? `${trendBan.toFixed(1)}%B` : `${trendPick.toFixed(2)}%P`}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Broadcast Table */}
      <div className="overflow-hidden rounded-md border border-[#262B36] bg-[#15181E]">
        <div className="grid grid-cols-[1fr_auto] items-center border-b border-[#262B36] bg-[#111318] px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-[#9A9FA9] md:grid-cols-[1fr_140px_100px_auto] md:gap-4">
          <span>Hero ({rows.length})</span>
          <span className="hidden md:block">Role / Damage</span>
          <span className="hidden md:block">Spike</span>
          <div className="grid grid-cols-3 gap-3 text-right tabular-nums md:gap-6">
            <span className="w-16" title="Persentase kemenangan hero pada rank tier aktif">Win Rate</span>
            <span
              className="w-12 cursor-help underline decoration-[#4E5564] decoration-dotted underline-offset-2"
              title={`Dihitung terhadap seluruh ${heroes.length || 134} hero sehingga angkanya tampak lebih kecil daripada tampilan in-game`}
            >
              Pick
            </span>
            <span
              className="w-12 cursor-help underline decoration-[#4E5564] decoration-dotted underline-offset-2"
              title="Persentase pertandingan di rank tier aktif saat hero ini di-ban"
            >
              Ban
            </span>
          </div>
        </div>

        {rows.length === 0 ? (
          <p className="px-4 py-10 text-center text-xs text-[#9A9FA9]">Hero tidak ditemukan.</p>
        ) : (
          <ul className="divide-y divide-[#232732]">
            {rows.map(({ hero, stat, wr, pr, br, trendBan, metaSignal }, idx) => {
              const wrBar = wr >= 0 ? Math.max(8, Math.min(100, (wr - 40) * 5)) : 0
              const isCompareSelected = compareMode && compareSlugs.includes(hero.slug)
              const inPool = heroPoolSlugs.has(hero.slug)
              return (
                <li
                  key={hero.slug}
                  style={idx < 10 ? { '--stagger-i': idx } : undefined}
                  className={`${idx < 10 ? 'anim-row-in ' : ''}flex items-center ${isCompareSelected ? 'bg-[#17253B]' : ''}`}
                >
                  <button
                    type="button"
                    onClick={() => handleHeroRowClick(hero)}
                    className="grid min-h-15 flex-1 grid-cols-[1fr_auto] items-center gap-2 px-3 py-2 text-left transition-colors hover:bg-[#1B1F28] md:grid-cols-[1fr_140px_100px_auto] md:gap-4"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="font-display w-5 shrink-0 text-center text-sm font-bold text-[#676E7D] tabular-nums">
                        {idx + 1}
                      </span>
                      <TierBadge stat={stat} className="shrink-0" />
                      <HeroAvatar hero={hero} size="md" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-display truncate text-base font-bold uppercase tracking-wide text-white">
                            {hero.name}
                          </span>
                          {heroPoolSlugs.has(hero.slug) && (
                            <Star className="h-3 w-3 shrink-0 fill-[#E2B455] text-[#E2B455]" aria-label="Hero andalan" />
                          )}
                          {metaSignal?.id === 'hidden_gem' && (
                            <span
                              title={metaSignal.reason}
                              className="inline-flex shrink-0 items-center gap-0.5 rounded bg-[#4CC38A]/18 px-1.5 py-px text-[9px] font-bold uppercase tracking-wide text-[#8CD5B2]"
                            >
                              <Gem className="h-2.5 w-2.5" aria-hidden="true" />
                              <span>Gem</span>
                            </span>
                          )}
                          {metaSignal?.id === 'trap_pick' && (
                            <span
                              title={metaSignal.reason}
                              className="inline-flex shrink-0 items-center gap-0.5 rounded bg-[#E05263]/18 px-1.5 py-px text-[9px] font-bold uppercase tracking-wide text-[#F4A6AF]"
                            >
                              <TriangleAlert className="h-2.5 w-2.5" aria-hidden="true" />
                              <span>Trap</span>
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] text-[#9A9FA9]">
                          {hero.lanes?.[0] && <LaneIcon lane={hero.lanes[0]} className="h-3 w-3" />}
                          <span className="truncate">{hero.lanes?.map((l) => l.replace(' Lane', '')).join(' / ') || '-'}</span>
                        </div>
                      </div>
                    </div>

                    <div className="hidden min-w-0 md:block">
                      <p className="truncate text-xs text-[#ECEEF2]">{hero.roles?.join(' / ') || '-'}</p>
                      <p className="truncate text-[11px] capitalize text-[#9A9FA9]">{hero.damage_type || '-'}</p>
                    </div>

                    <div className="hidden md:block">
                      <span className={`font-display text-sm font-bold uppercase tracking-wide ${
                        hero.power_spike === 'early'
                          ? 'text-[#E2B455]'
                          : hero.power_spike === 'late'
                            ? 'text-[#4D93F6]'
                            : 'text-[#ECEEF2]'
                      }`}>
                        {hero.power_spike || 'mid'}
                      </span>
                    </div>

                    <div className="grid shrink-0 grid-cols-3 items-center gap-3 text-right text-xs tabular-nums md:gap-6">
                      <div className="w-16">
                        <span className={`font-bold ${wr >= 52 ? 'text-[#4CC38A]' : wr >= 49 ? 'text-[#ECEEF2]' : 'text-[#E05263]'}`}>
                          {wr >= 0 ? `${wr.toFixed(1)}%` : '-'}
                        </span>
                        <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-[#242934]">
                          <div
                            className={`h-full ${wr >= 52 ? 'bg-[#4CC38A]' : wr >= 49 ? 'bg-[#4D93F6]' : 'bg-[#E05263]'}`}
                            style={{ width: `${wrBar}%` }}
                          />
                        </div>
                      </div>
                      <span className="w-12 text-[#9A9FA9]">{pr >= 0 ? `${pr.toFixed(2)}%` : '-'}</span>
                      <span className="w-12 font-semibold text-[#E2B455]">
                        {br >= 0 ? `${br.toFixed(1)}%` : '-'}
                        {sortBy === 'trend_delta_ban' && trendBan > -900 && stat?.trend_delta_ban != null && (
                          <span className={`block text-[9px] ${trendBan >= 0 ? 'text-[#4CC38A]' : 'text-[#E05263]'}`}>
                            {trendBan >= 0 ? `+${trendBan.toFixed(1)}` : trendBan.toFixed(1)}
                          </span>
                        )}
                      </span>
                    </div>
                  </button>
                  {onTogglePoolHero && !compareMode && (
                    <button
                      type="button"
                      aria-pressed={inPool}
                      aria-label={inPool ? `Hapus ${hero.name} dari Hero Pool` : `Tambahkan ${hero.name} ke Hero Pool`}
                      title={inPool ? 'Hapus dari Hero Pool' : 'Tandai sebagai Hero Andalan'}
                      onClick={() => onTogglePoolHero(hero, hero.roles?.[0])}
                      className="press-tactile mr-2 flex h-8 w-8 shrink-0 items-center justify-center rounded border border-transparent text-[#8F96A3] hover:border-[#2F3644] hover:text-[#E2B455]"
                    >
                      <Star className={`h-3.5 w-3.5 ${inPool ? 'fill-[#E2B455] text-[#E2B455]' : ''}`} aria-hidden="true" />
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <HeroCompareModal
        heroA={compareHeroA}
        heroB={compareHeroB}
        heroes={heroes}
        heroesById={heroesById}
        heroStats={heroStats}
        heroTags={heroTags}
        heroMatchups={heroMatchups}
        items={items}
        statsByHeroId={statsByHeroId}
        rankTier={rankTier}
        activeWindow={activeWindow}
        onClose={() => setCompareSlugs([])}
      />
    </div>
  )
}
