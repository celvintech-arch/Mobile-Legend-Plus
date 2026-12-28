import { useMemo, useState } from 'react'
import { AlertTriangle, Ban, ShieldAlert, Sparkles, Star, Swords } from 'lucide-react'
import { STANDARD_LANES } from '../lib/dataCache'
import { getDraftRecommendations, getSmartBanRecommendations } from '../lib/scoring'
import { getAdaptiveBuildAdvice } from '../lib/adaptiveBuild'
import { HeroAvatar } from './HeroAvatar'

const SUB_TABS = [
  { id: 'pick', label: 'Rekomendasi Pick', icon: Sparkles },
  { id: 'ban', label: 'Smart Ban', icon: Ban },
  { id: 'build', label: 'Adaptive Build', icon: ShieldAlert },
]

function getBadgeClass(badge) {
  switch (badge) {
    case 'Strong Counter':
      return 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
    case 'Hero Andalan':
      return 'border-amber-500/40 bg-amber-500/15 text-amber-300'
    case 'Tren Naik':
      return 'border-sky-500/40 bg-sky-500/15 text-sky-300'
    case 'Data Patch Awal':
    case 'Sampel Kecil':
      return 'border-amber-500/35 bg-amber-500/10 text-amber-200'
    case 'Belum Ada Tag':
      return 'border-slate-600 bg-slate-800/90 text-slate-300'
    default:
      return 'border-slate-600 bg-slate-800 text-slate-300'
  }
}

function getSeverityClass(severity) {
  if (severity === 'high') return 'border-rose-500/40 bg-rose-500/10'
  if (severity === 'medium') return 'border-amber-500/40 bg-amber-500/10'
  return 'border-sky-500/35 bg-sky-500/10'
}

export function RecommendationPanel({
  heroes,
  heroTags,
  heroStats,
  heroMatchups,
  items,
  draft,
  heroPool,
  rankTier,
  activePatch,
  onQuickPick,
  onQuickBan,
  onSelectHeroDetail,
}) {
  const [subTab, setSubTab] = useState('pick')
  const [targetLane, setTargetLane] = useState('ALL')
  const [prioritizePool, setPrioritizePool] = useState(true)

  const pickResult = useMemo(
    () =>
      getDraftRecommendations({
        heroes,
        heroTags,
        heroStats,
        heroMatchups,
        draft,
        heroPool,
        rankTier,
        activeWindow: activePatch?.active_window || null,
        dataStatus: activePatch?.data_status || 'live',
        targetLane,
        prioritizeHeroPool: prioritizePool,
        limit: 5,
      }),
    [heroes, heroTags, heroStats, heroMatchups, draft, heroPool, rankTier, activePatch, targetLane, prioritizePool]
  )

  const banRecommendations = useMemo(
    () =>
      getSmartBanRecommendations({
        heroes,
        heroMatchups,
        heroStats,
        draft,
        heroPool,
        rankTier,
        activeWindow: activePatch?.active_window || null,
        limit: 5,
      }),
    [heroes, heroMatchups, heroStats, draft, heroPool, rankTier, activePatch]
  )

  const buildAdvice = useMemo(
    () =>
      getAdaptiveBuildAdvice({
        heroes,
        heroTags,
        items,
        enemyPickSlugs: draft.enemyPicks,
      }),
    [heroes, heroTags, items, draft.enemyPicks]
  )

  const hasEmptyAllyPick = draft.allyPicks.some((s) => !s)
  const hasEmptyAllyBan = draft.allyBans.some((s) => !s)

  return (
    <section
      aria-label="Mesin Rekomendasi Draft"
      className="space-y-3 rounded-2xl border border-[#24324B] bg-[#111827] p-3.5"
    >
      {/* Sub-tab header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Panel rekomendasi">
          {SUB_TABS.map((tab) => {
            const Icon = tab.icon
            const isActive = subTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setSubTab(tab.id)}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                  isActive
                    ? 'border-sky-400 bg-sky-500/20 text-sky-100'
                    : 'border-[#24324B] bg-[#0B1120] text-[#94A3B8] hover:bg-[#182235] hover:text-slate-100'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {tab.label}
                {tab.id === 'build' && buildAdvice.flags.length > 0 && (
                  <span className="rounded-full bg-rose-500/25 px-1.5 py-0.5 text-[10px] font-bold text-rose-200 tabular-nums">
                    {buildAdvice.flags.length}
                  </span>
                )}
              </button>
            )
          })}
        </div>

        <div className="text-[11px] text-[#94A3B8]">
          Fase:{' '}
          <strong className="font-semibold text-sky-300">{pickResult.phaseLabel}</strong>
        </div>
      </div>

      {/* Konten Tab: Rekomendasi Pick */}
      {subTab === 'pick' && (
        <div className="space-y-3">
          {/* Controls: Lane filter + Prioritize Hero Pool */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setTargetLane('ALL')}
                className={`min-h-11 shrink-0 rounded-lg border px-2.5 text-[11px] font-semibold transition-colors ${
                  targetLane === 'ALL'
                    ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                    : 'border-[#24324B] bg-[#0B1120] text-slate-300 hover:bg-[#182235]'
                }`}
              >
                Semua Lane
              </button>
              {STANDARD_LANES.map((lane) => (
                <button
                  key={lane}
                  type="button"
                  onClick={() => setTargetLane(lane)}
                  className={`min-h-11 shrink-0 rounded-lg border px-2.5 text-[11px] font-semibold transition-colors ${
                    targetLane === lane
                      ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                      : 'border-[#24324B] bg-[#0B1120] text-slate-300 hover:bg-[#182235]'
                  }`}
                >
                  {lane.replace(' Lane', '')}
                </button>
              ))}
            </div>

            <button
              type="button"
              aria-pressed={prioritizePool}
              onClick={() => setPrioritizePool((p) => !p)}
              className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-[11px] font-semibold transition-colors ${
                prioritizePool
                  ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                  : 'border-[#24324B] bg-[#0B1120] text-slate-300 hover:bg-[#182235]'
              }`}
            >
              <Star className={`h-3.5 w-3.5 ${prioritizePool ? 'fill-amber-400 text-amber-400' : ''}`} aria-hidden="true" />
              Prioritas Pool
            </button>
          </div>

          <p className="text-[11px] text-[#94A3B8]">
            {pickResult.phaseDescription}
            {pickResult.limitedSynergyData && (
              <span className="ml-1 text-amber-300/90">
                (Catatan: data synergy otomatis masih terbatas, skor synergy memakai tag mekanik & kurasi manual.)
              </span>
            )}
          </p>

          {/* Top 5 Pick Cards */}
          <div className="space-y-2">
            {pickResult.recommendations.map((rec, idx) => (
              <article
                key={rec.hero.slug}
                className="flex flex-col gap-2 rounded-xl border border-[#24324B] bg-[#0B1120] p-3 sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 flex-1 items-start gap-2.5">
                  <span className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-800 text-[11px] font-bold text-slate-300 tabular-nums">
                    {idx + 1}
                  </span>
                  <HeroAvatar hero={rec.hero} size="md" />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onSelectHeroDetail?.(rec.hero)}
                        className="text-left text-sm font-semibold text-white underline-offset-2 hover:text-sky-300 hover:underline"
                      >
                        {rec.hero.name}
                      </button>
                      <span className="text-[11px] text-[#94A3B8]">
                        {rec.hero.lanes?.map((l) => l.replace(' Lane', '')).join('/') || rec.hero.roles?.[0] || 'Flex'}
                      </span>
                    </div>

                    {/* Reasons */}
                    <p className="text-xs leading-snug text-slate-200">
                      {rec.reasons.join(' • ')}
                    </p>

                    {/* Badges + Component Scores */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {rec.badges.slice(0, 3).map((b) => (
                        <span
                          key={b}
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${getBadgeClass(b)}`}
                        >
                          {b}
                        </span>
                      ))}
                      <span className="text-[10px] text-slate-500 tabular-nums">
                        C:{Math.round(rec.components.counter)} Y:{Math.round(rec.components.synergy)} B:{Math.round(rec.components.balance)} M:{Math.round(rec.components.meta)} P:{Math.round(rec.components.comfort)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center justify-between gap-3 border-t border-[#1e293b] pt-2 sm:flex-col sm:items-end sm:border-t-0 sm:pt-0">
                  <div className="text-left sm:text-right">
                    <p className="text-[10px] uppercase tracking-wide text-[#94A3B8]">Skor</p>
                    <p className="text-lg font-bold leading-none text-sky-300 tabular-nums">
                      {rec.score.toFixed(1)}
                    </p>
                  </div>
                  {hasEmptyAllyPick && (
                    <button
                      type="button"
                      onClick={() => onQuickPick(rec.hero.slug)}
                      className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-sky-400/40 bg-sky-500/15 px-3 text-xs font-semibold text-sky-200 hover:bg-sky-500/25"
                    >
                      <Swords className="h-3.5 w-3.5" aria-hidden="true" />
                      Pick
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* Konten Tab: Smart Ban */}
      {subTab === 'ban' && (
        <div className="space-y-2">
          <p className="text-[11px] text-[#94A3B8]">
            Prioritas ban berdasarkan ban rate & tren tier{' '}
            <strong className="text-slate-200">{rankTier}</strong> ditambah ancaman counter ke tim/Hero Pool.
          </p>
          {banRecommendations.map((item, idx) => (
            <article
              key={item.hero.slug}
              className="flex items-center justify-between gap-3 rounded-xl border border-[#24324B] bg-[#0B1120] p-3"
            >
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-amber-500/15 text-[11px] font-bold text-amber-300 tabular-nums">
                  {idx + 1}
                </span>
                <HeroAvatar hero={item.hero} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onSelectHeroDetail?.(item.hero)}
                      className="truncate text-left text-sm font-semibold text-white underline-offset-2 hover:text-amber-300 hover:underline"
                    >
                      {item.hero.name}
                    </button>
                    {item.isPoolThreat && (
                      <span className="rounded-full border border-rose-500/40 bg-rose-500/15 px-2 py-0.5 text-[10px] font-medium text-rose-200">
                        Ancaman Pool
                      </span>
                    )}
                  </div>
                  <p className="truncate text-xs text-slate-300">
                    {item.reasons.join(' • ')}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <div className="hidden text-right sm:block">
                  <p className="text-[10px] uppercase text-[#94A3B8]">Skor</p>
                  <p className="text-sm font-bold text-amber-300 tabular-nums">
                    {item.score.toFixed(1)}
                  </p>
                </div>
                {hasEmptyAllyBan && (
                  <button
                    type="button"
                    onClick={() => onQuickBan(item.hero.slug)}
                    className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/15 px-3 text-xs font-semibold text-amber-200 hover:bg-amber-500/25"
                  >
                    <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                    Ban
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Konten Tab: Adaptive Build */}
      {subTab === 'build' && (
        <div className="space-y-3">
          {buildAdvice.enemyCount === 0 ? (
            <div className="rounded-xl border border-dashed border-[#2c3d59] bg-[#0B1120] p-6 text-center text-xs text-[#94A3B8]">
              Pilih minimal 1 hero di slot <strong className="text-rose-300">Pick Musuh</strong> untuk melihat saran Anti-Heal, Purify, dan prioritas Defense otomatis.
            </div>
          ) : (
            <>
              {/* Damage split bar */}
              {(buildAdvice.damageSplit.magicPct > 0 || buildAdvice.damageSplit.physicalPct > 0) && (
                <div className="space-y-1.5 rounded-xl border border-[#24324B] bg-[#0B1120] p-3">
                  <div className="flex justify-between text-[11px] font-medium">
                    <span className="text-violet-300 tabular-nums">
                      Magic {buildAdvice.damageSplit.magicPct}%
                    </span>
                    <span className="text-[#94A3B8]">Perkiraan Komposisi Damage Musuh</span>
                    <span className="text-amber-300 tabular-nums">
                      Physical {buildAdvice.damageSplit.physicalPct}%
                    </span>
                  </div>
                  <div className="flex h-2.5 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="bg-violet-500 transition-all"
                      style={{ width: `${buildAdvice.damageSplit.magicPct}%` }}
                    />
                    <div
                      className="bg-amber-500 transition-all"
                      style={{ width: `${buildAdvice.damageSplit.physicalPct}%` }}
                    />
                  </div>
                </div>
              )}

              {buildAdvice.flags.length === 0 ? (
                <div className="rounded-xl border border-[#24324B] bg-[#0B1120] p-4 text-xs text-slate-300">
                  Belum ada flag build khusus dari {buildAdvice.enemyCount} hero musuh yang dipilih. Pastikan hero musuh memiliki <code className="rounded bg-slate-800 px-1 py-0.5">hero_tags</code> kurasi manual untuk analisis yang lebih tajam.
                </div>
              ) : (
                <div className="space-y-2">
                  {buildAdvice.flags.map((flag) => (
                    <article
                      key={flag.id}
                      className={`space-y-2 rounded-xl border p-3 ${getSeverityClass(flag.severity)}`}
                    >
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-slate-100" aria-hidden="true" />
                        <div className="min-w-0 flex-1">
                          <h3 className="text-sm font-semibold text-white">{flag.title}</h3>
                          <p className="mt-0.5 text-xs text-slate-200">{flag.reason}</p>
                        </div>
                      </div>

                      {flag.items.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5 pl-6">
                          {flag.items.map((it) => (
                            <span
                              key={it.slug}
                              title={it.note}
                              className="rounded-lg border border-slate-600/70 bg-[#0B1120]/90 px-2.5 py-1 text-[11px] font-semibold text-slate-100"
                            >
                              {it.name}
                              {it.category === 'battle_spell' && (
                                <span className="ml-1 text-[10px] font-normal text-sky-300">
                                  (Spell)
                                </span>
                              )}
                            </span>
                          ))}
                        </div>
                      ) : (
                        flag.fallbackRule && (
                          <p className="pl-6 text-[11px] text-slate-300">{flag.fallbackRule}</p>
                        )
                      )}
                    </article>
                  ))}
                </div>
              )}

              <p className="text-[10px] text-slate-500">
                * Saran item disaring dari kolom kurasi <code className="text-slate-400">tags/triggers</code> (bukan default <code className="text-slate-400">category=&apos;defense&apos;</code>).
              </p>
            </>
          )}
        </div>
      )}
    </section>
  )
}
