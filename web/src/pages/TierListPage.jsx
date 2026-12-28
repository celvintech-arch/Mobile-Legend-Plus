import { useMemo, useState } from 'react'
import { ArrowUpDown, Search, Star, TrendingUp } from 'lucide-react'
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
    <div className="space-y-4">
      {/* Header & Controls */}
      <section className="space-y-3 rounded-2xl border border-[#24324B] bg-[#111827] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-lg font-semibold text-[#F1F5F9]">Tier List & Meta Explorer</h1>
            <p className="text-xs text-[#94A3B8]">
              Ketuk hero mana pun untuk melihat tag mekanik, counter, dan sinergi.
            </p>
          </div>
          <select
            aria-label="Pilih Rank Tier"
            value={rankTier}
            onChange={(e) => onRankTierChange(e.target.value)}
            className="min-h-11 rounded-lg border border-[#24324B] bg-[#0B1120] px-3 text-xs font-semibold text-[#F1F5F9]"
          >
            {ACTIVE_RANK_TIERS.map((tier) => (
              <option key={tier.id} value={tier.id}>{tier.label}</option>
            ))}
            {UNAVAILABLE_RANK_TIERS.map((tier) => (
              <option key={tier.id} value={tier.id} disabled>{tier.label} (Segera hadir)</option>
            ))}
          </select>
        </div>

        {/* Search + Sort */}
        <div className="flex flex-wrap gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari nama atau alias (mis. haya, lance, yss)..."
              aria-label="Cari hero di Tier List"
              className="min-h-11 w-full rounded-xl border border-[#24324B] bg-[#0B1120] pl-10 pr-4 text-xs text-[#F1F5F9] placeholder:text-slate-500"
            />
          </div>
          <div className="flex items-center gap-1.5 rounded-xl border border-[#24324B] bg-[#0B1120] px-2.5">
            <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            <select
              aria-label="Urutkan berdasarkan"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="min-h-11 bg-transparent text-xs font-semibold text-slate-200 focus:outline-none"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id} className="bg-[#111827]">
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Lane chips */}
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setLaneFilter('ALL')}
            className={`min-h-11 shrink-0 rounded-lg border px-3 text-xs font-semibold ${
              laneFilter === 'ALL'
                ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                : 'border-[#24324B] bg-[#0B1120] text-slate-300'
            }`}
          >
            Semua Lane
          </button>
          {STANDARD_LANES.map((lane) => (
            <button
              key={lane}
              type="button"
              onClick={() => setLaneFilter(lane)}
              className={`min-h-11 shrink-0 rounded-lg border px-3 text-xs font-semibold ${
                laneFilter === lane
                  ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                  : 'border-[#24324B] bg-[#0B1120] text-slate-300'
              }`}
            >
              {lane.replace(' Lane', '')}
            </button>
          ))}
        </div>
      </section>

      {/* Hero Rows */}
      <section className="space-y-2">
        <p className="px-1 text-xs text-[#94A3B8]">
          Menampilkan <strong className="text-slate-200 tabular-nums">{rows.length}</strong> hero
        </p>
        {rows.length === 0 ? (
          <div className="rounded-2xl border border-[#24324B] bg-[#111827] p-8 text-center text-xs text-[#94A3B8]">
            Hero tidak ditemukan.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {rows.map(({ hero, stat, wr, pr, br, trendBan, isHiddenOp }, idx) => (
              <button
                key={hero.slug}
                type="button"
                onClick={() => onSelectHeroDetail(hero)}
                className="flex min-h-16 items-center justify-between gap-3 rounded-xl border border-[#24324B] bg-[#111827] p-3 text-left transition-colors hover:border-sky-400/50 hover:bg-[#182235]"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <span className="w-5 shrink-0 text-center text-[11px] font-bold text-slate-500 tabular-nums">
                    {idx + 1}
                  </span>
                  <HeroAvatar hero={hero} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-semibold text-white">{hero.name}</span>
                      {heroPoolSlugs.has(hero.slug) && (
                        <Star className="h-3 w-3 shrink-0 fill-amber-400 text-amber-400" aria-label="Hero andalan" />
                      )}
                      {isHiddenOp && (
                        <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                          <TrendingUp className="h-2.5 w-2.5" aria-hidden="true" />
                          OP
                        </span>
                      )}
                    </div>
                    <p className="truncate text-[11px] text-[#94A3B8]">
                      {hero.lanes?.map((l) => l.replace(' Lane', '')).join('/') || '-'} · {hero.power_spike}
                    </p>
                  </div>
                </div>

                <div className="grid shrink-0 grid-cols-3 gap-2.5 text-right text-[11px] tabular-nums">
                  <div>
                    <p className="text-[9px] uppercase text-slate-500">WR</p>
                    <p className={`font-semibold ${wr >= 52 ? 'text-emerald-300' : wr >= 49 ? 'text-slate-200' : 'text-rose-300'}`}>
                      {wr >= 0 ? `${wr.toFixed(1)}%` : '-'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[9px] uppercase text-slate-500">PR</p>
                    <p className="font-semibold text-sky-300">{pr >= 0 ? `${pr.toFixed(2)}%` : '-'}</p>
                  </div>
                  <div>
                    <p className="text-[9px] uppercase text-slate-500">BR</p>
                    <p className="font-semibold text-amber-300">
                      {br >= 0 ? `${br.toFixed(1)}%` : '-'}
                      {sortBy === 'trend_delta_ban' && trendBan > -900 && stat?.trend_delta_ban != null && (
                        <span className={`block text-[9px] ${trendBan >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                          {trendBan >= 0 ? `+${trendBan.toFixed(1)}` : trendBan.toFixed(1)}
                        </span>
                      )}
                    </p>
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
