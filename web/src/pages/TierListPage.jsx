import { useMemo, useState } from 'react'
import { ArrowUpDown, Search, Star } from 'lucide-react'
import { ACTIVE_RANK_TIERS, STANDARD_LANES, UNAVAILABLE_RANK_TIERS } from '../lib/dataCache'
import { HeroAvatar } from '../components/HeroAvatar'

const SORT_OPTIONS = [
  { id: 'win_rate', label: 'Win Rate' },
  { id: 'ban_rate', label: 'Ban Rate' },
  { id: 'pick_rate', label: 'Pick Rate' },
  { id: 'trend_delta_ban', label: 'Tren Ban' },
]

export function TierListPage({
  heroes,
  statsByHeroId,
  heroPoolSlugs,
  rankTier,
  onRankTierChange,
  onSelectHeroDetail,
}) {
  const [laneFilter, setLaneFilter] = useState('ALL')
  const [sortBy, setSortBy] = useState('win_rate')
  const [query, setQuery] = useState('')

  const rows = useMemo(() => {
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
      .map((hero) => {
        const stat = statsByHeroId.get(hero.id) || null
        const wr = stat?.win_rate != null ? Number(stat.win_rate) : -1
        const pr = stat?.pick_rate != null ? Number(stat.pick_rate) : -1
        const br = stat?.ban_rate != null ? Number(stat.ban_rate) : -1
        const trendBan = stat?.trend_delta_ban != null ? Number(stat.trend_delta_ban) : -999
        const isHiddenOp =
          (trendBan >= 2 && trendBan > -900) ||
          (wr >= 53 && pr >= 0.3 && pr < 2.2)

        return { hero, stat, wr, pr, br, trendBan, isHiddenOp }
      })
      .sort((a, b) => {
        const field =
          sortBy === 'ban_rate'
            ? 'br'
            : sortBy === 'pick_rate'
              ? 'pr'
              : sortBy === 'trend_delta_ban'
                ? 'trendBan'
                : 'wr'
        if (b[field] !== a[field]) return b[field] - a[field]
        return a.hero.name.localeCompare(b.hero.name)
      })
  }, [heroes, statsByHeroId, laneFilter, sortBy, query])

  return (
    <div className="anim-tab space-y-3">
      {/* Header & Controls */}
      <div className="space-y-2.5 border-b border-[#262B36] pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="font-display text-xl font-bold uppercase tracking-wide text-white">
              Tier List Meta
            </h1>
            <p className="text-xs text-[#9A9FA9]">
              Ketuk hero untuk tag mekanik, counter, dan sinergi.
            </p>
          </div>
          <select
            aria-label="Pilih Rank Tier"
            value={rankTier}
            onChange={(e) => onRankTierChange(e.target.value)}
            className="min-h-11 rounded-md border border-[#2F3644] bg-[#15181E] px-2.5 text-xs font-semibold text-[#ECEEF2]"
          >
            {ACTIVE_RANK_TIERS.map((tier) => (
              <option key={tier.id} value={tier.id}>{tier.label}</option>
            ))}
            {UNAVAILABLE_RANK_TIERS.map((tier) => (
              <option key={tier.id} value={tier.id} disabled>{tier.label} (Segera hadir)</option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#676E7D]" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nama atau alias (haya, lance, yss)..."
              aria-label="Cari hero di Tier List"
              className="min-h-11 w-full rounded-md border border-[#2F3644] bg-[#15181E] pl-9 pr-3 text-xs text-[#ECEEF2] placeholder:text-[#676E7D] focus:border-[#E2B455] focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-1 rounded-md border border-[#2F3644] bg-[#15181E] px-2">
            <ArrowUpDown className="h-3.5 w-3.5 text-[#9A9FA9]" aria-hidden="true" />
            <select
              aria-label="Urutkan berdasarkan"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="min-h-11 bg-transparent text-xs font-semibold text-[#ECEEF2] focus:outline-none"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id} className="bg-[#15181E]">
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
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
                    : 'border-[#262B36] bg-[#15181E] text-[#9A9FA9]'
                }`}
              >
                {lane === 'ALL' ? 'Semua' : lane.replace(' Lane', '')}
              </button>
            )
          })}
        </div>
      </div>

      {/* Broadcast Table */}
      <div className="overflow-hidden rounded-lg border border-[#262B36] bg-[#15181E]">
        <div className="grid grid-cols-[1fr_auto] items-center border-b border-[#262B36] bg-[#111318] px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-[#9A9FA9] md:grid-cols-[1fr_140px_110px_auto] md:gap-4">
          <span>Hero ({rows.length})</span>
          <span className="hidden md:block">Role / Damage</span>
          <span className="hidden md:block">Power Spike</span>
          <div className="grid grid-cols-3 gap-4 text-right tabular-nums md:gap-6">
            <span className="w-12">WR</span>
            <span className="w-12">PR</span>
            <span className="w-12">BR</span>
          </div>
        </div>

        {rows.length === 0 ? (
          <p className="px-4 py-10 text-center text-xs text-[#9A9FA9]">Hero tidak ditemukan.</p>
        ) : (
          <ul className="divide-y divide-[#232732]">
            {rows.map(({ hero, stat, wr, pr, br, trendBan, isHiddenOp }, idx) => (
              <li key={hero.slug}>
                <button
                  type="button"
                  onClick={() => onSelectHeroDetail(hero)}
                  className="grid min-h-14 w-full grid-cols-[1fr_auto] items-center gap-2 px-3 py-2 text-left transition-colors hover:bg-[#1D212A] md:grid-cols-[1fr_140px_110px_auto] md:gap-4"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="font-display w-5 shrink-0 text-center text-xs font-bold text-[#676E7D] tabular-nums">
                      {idx + 1}
                    </span>
                    <HeroAvatar hero={hero} size="sm" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-[13px] font-semibold text-[#ECEEF2]">{hero.name}</span>
                        {heroPoolSlugs.has(hero.slug) && (
                          <Star className="h-3 w-3 shrink-0 fill-[#E2B455] text-[#E2B455]" aria-label="Hero andalan" />
                        )}
                        {isHiddenOp && (
                          <span className="shrink-0 text-[10px] font-bold uppercase tracking-wider text-[#4CC38A]">
                            OP
                          </span>
                        )}
                      </div>
                      <p className="truncate text-[11px] text-[#9A9FA9]">
                        {hero.lanes?.map((l) => l.replace(' Lane', '')).join(' / ') || '-'}
                        <span className="md:hidden"> · {hero.power_spike}</span>
                      </p>
                    </div>
                  </div>

                  <div className="hidden min-w-0 md:block">
                    <p className="truncate text-xs text-[#ECEEF2]">{hero.roles?.join(' / ') || '-'}</p>
                    <p className="truncate text-[11px] capitalize text-[#9A9FA9]">{hero.damage_type || '-'}</p>
                  </div>

                  <div className="hidden md:block">
                    <span className={`text-xs font-medium capitalize ${
                      hero.power_spike === 'early'
                        ? 'text-[#E2B455]'
                        : hero.power_spike === 'late'
                          ? 'text-[#4D93F6]'
                          : 'text-[#ECEEF2]'
                    }`}>
                      {hero.power_spike || 'balanced'}
                    </span>
                  </div>

                  <div className="grid shrink-0 grid-cols-3 gap-4 text-right text-xs tabular-nums md:gap-6">
                    <span className={`w-12 font-semibold ${wr >= 52 ? 'text-[#4CC38A]' : wr >= 49 ? 'text-[#ECEEF2]' : 'text-[#E05263]'}`}>
                      {wr >= 0 ? `${wr.toFixed(1)}%` : '-'}
                    </span>
                    <span className="w-12 text-[#9A9FA9]">
                      {pr >= 0 ? `${pr.toFixed(2)}%` : '-'}
                    </span>
                    <span className="w-12 font-medium text-[#E2B455]">
                      {br >= 0 ? `${br.toFixed(1)}%` : '-'}
                      {sortBy === 'trend_delta_ban' && trendBan > -900 && stat?.trend_delta_ban != null && (
                        <span className={`block text-[9px] ${trendBan >= 0 ? 'text-[#4CC38A]' : 'text-[#E05263]'}`}>
                          {trendBan >= 0 ? `+${trendBan.toFixed(1)}` : trendBan.toFixed(1)}
                        </span>
                      )}
                    </span>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
