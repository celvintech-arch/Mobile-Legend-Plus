import { useMemo, useState } from 'react'
import { AlertTriangle, Ban, Star, Swords } from 'lucide-react'
import { STANDARD_LANES } from '../lib/dataCache'
import { getDraftRecommendations, getSmartBanRecommendations } from '../lib/scoring'
import { getAdaptiveBuildAdvice } from '../lib/adaptiveBuild'
import { HeroAvatar } from './HeroAvatar'

const SUB_TABS = [
  { id: 'pick', label: 'Pick' },
  { id: 'ban', label: 'Ban' },
  { id: 'build', label: 'Build' },
]

function getSeverityStyle(severity) {
  if (severity === 'high') return 'text-[#F08A95]'
  if (severity === 'medium') return 'text-[#E2B455]'
  return 'text-[#9CC0F8]'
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
      aria-label="Rekomendasi Draft"
      className="overflow-hidden rounded-lg border border-[#262B36] bg-[#15181E]"
    >
      {/* Flat Tab Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#262B36] bg-[#111318] px-3">
        <div className="flex" role="tablist" aria-label="Panel rekomendasi">
          {SUB_TABS.map((tab) => {
            const isActive = subTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setSubTab(tab.id)}
                className={`relative min-h-11 px-3.5 text-xs font-semibold tracking-wide transition-colors ${
                  isActive ? 'text-[#ECEEF2]' : 'text-[#9A9FA9] hover:text-[#ECEEF2]'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  {tab.label}
                  {tab.id === 'build' && buildAdvice.flags.length > 0 && (
                    <span className="font-display rounded bg-[#E05263]/20 px-1.5 text-[11px] font-bold text-[#F08A95] tabular-nums">
                      {buildAdvice.flags.length}
                    </span>
                  )}
                </span>
                {isActive && (
                  <span
                    className="absolute inset-x-0 bottom-0 h-[2px] bg-[#E2B455]"
                    aria-hidden="true"
                  />
                )}
              </button>
            )
          })}
        </div>

        <span className="font-display text-xs font-semibold uppercase tracking-wider text-[#9A9FA9]">
          {pickResult.phaseLabel}
        </span>
      </div>

      {/* Sub-tab: Pick */}
      {subTab === 'pick' && (
        <div className="anim-tab">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#262B36] px-3 py-2">
            <select
              aria-label="Filter lane tujuan"
              value={targetLane}
              onChange={(e) => setTargetLane(e.target.value)}
              className="min-h-10 rounded border border-[#2F3644] bg-[#0E1013] px-2.5 text-xs font-semibold text-[#ECEEF2]"
            >
              <option value="ALL">Semua Lane</option>
              {STANDARD_LANES.map((lane) => (
                <option key={lane} value={lane}>{lane}</option>
              ))}
            </select>

            <button
              type="button"
              aria-pressed={prioritizePool}
              onClick={() => setPrioritizePool((p) => !p)}
              className={`press-tactile inline-flex min-h-10 items-center gap-1.5 rounded border px-2.5 text-xs font-semibold ${
                prioritizePool
                  ? 'border-[#E2B455]/60 bg-[#E2B455]/12 text-[#F1D28A]'
                  : 'border-[#2F3644] bg-[#0E1013] text-[#9A9FA9]'
              }`}
            >
              <Star className={`h-3.5 w-3.5 ${prioritizePool ? 'fill-[#E2B455] text-[#E2B455]' : ''}`} aria-hidden="true" />
              Prioritas Pool
            </button>
          </div>

          <ul className="divide-y divide-[#232732]">
            {pickResult.recommendations.map((rec, idx) => (
              <li
                key={rec.hero.slug}
                className="flex items-center gap-2.5 px-3 py-2.5 transition-colors hover:bg-[#191D25]"
              >
                <span className="font-display w-4 shrink-0 text-center text-sm font-bold text-[#676E7D] tabular-nums">
                  {idx + 1}
                </span>
                <button
                  type="button"
                  onClick={() => onSelectHeroDetail?.(rec.hero)}
                  className="shrink-0 rounded focus-visible:outline-[#E2B455]"
                  aria-label={`Detail ${rec.hero.name}`}
                >
                  <HeroAvatar hero={rec.hero} size="sm" />
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <button
                      type="button"
                      onClick={() => onSelectHeroDetail?.(rec.hero)}
                      className="truncate text-left text-sm font-semibold text-[#ECEEF2] hover:text-[#E2B455]"
                    >
                      {rec.hero.name}
                    </button>
                    <span className="text-[11px] text-[#9A9FA9]">
                      {rec.hero.lanes?.[0]?.replace(' Lane', '') || rec.hero.roles?.[0] || 'Flex'}
                    </span>
                    {rec.inPool && (
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-[#E2B455]">
                        Pool
                      </span>
                    )}
                    {rec.components.counter >= 64 && (
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-[#4CC38A]">
                        Counter
                      </span>
                    )}
                  </div>
                  <p className="truncate text-xs text-[#9A9FA9]">
                    {rec.reasons.join(' · ')}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2.5">
                  <span className="font-display text-xl font-bold text-[#E2B455] tabular-nums">
                    {rec.score.toFixed(1)}
                  </span>
                  {hasEmptyAllyPick && (
                    <button
                      type="button"
                      onClick={() => onQuickPick(rec.hero.slug)}
                      aria-label={`Pick ${rec.hero.name}`}
                      className="press-tactile inline-flex min-h-10 items-center gap-1 rounded border border-[#4D93F6]/50 bg-[#4D93F6]/12 px-2.5 text-xs font-semibold text-[#8DB9FA] hover:bg-[#4D93F6]/22"
                    >
                      <Swords className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="hidden sm:inline">Pick</span>
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Sub-tab: Smart Ban */}
      {subTab === 'ban' && (
        <ul className="anim-tab divide-y divide-[#232732]">
          {banRecommendations.map((item, idx) => (
            <li
              key={item.hero.slug}
              className="flex items-center gap-2.5 px-3 py-2.5 transition-colors hover:bg-[#191D25]"
            >
              <span className="font-display w-4 shrink-0 text-center text-sm font-bold text-[#676E7D] tabular-nums">
                {idx + 1}
              </span>
              <button
                type="button"
                onClick={() => onSelectHeroDetail?.(item.hero)}
                className="shrink-0"
                aria-label={`Detail ${item.hero.name}`}
              >
                <HeroAvatar hero={item.hero} size="sm" />
              </button>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <button
                    type="button"
                    onClick={() => onSelectHeroDetail?.(item.hero)}
                    className="truncate text-left text-sm font-semibold text-[#ECEEF2] hover:text-[#E2B455]"
                  >
                    {item.hero.name}
                  </button>
                  {item.isPoolThreat && (
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-[#E05263]">
                      Ancaman Tim
                    </span>
                  )}
                </div>
                <p className="truncate text-xs text-[#9A9FA9]">{item.reasons.join(' · ')}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2.5">
                <span className="font-display text-xl font-bold text-[#E05263] tabular-nums">
                  {item.score.toFixed(0)}
                </span>
                {hasEmptyAllyBan && (
                  <button
                    type="button"
                    onClick={() => onQuickBan(item.hero.slug)}
                    aria-label={`Ban ${item.hero.name}`}
                    className="press-tactile inline-flex min-h-10 items-center gap-1 rounded border border-[#E2B455]/50 bg-[#E2B455]/12 px-2.5 text-xs font-semibold text-[#F1D28A] hover:bg-[#E2B455]/22"
                  >
                    <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Ban</span>
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {/* Sub-tab: Adaptive Build */}
      {subTab === 'build' && (
        <div className="anim-tab">
          {buildAdvice.enemyCount === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-[#9A9FA9]">
              Pilih minimal satu hero di sisi <strong className="text-[#E05263]">Musuh</strong> untuk mengaktifkan saran item dan battle spell.
            </p>
          ) : (
            <div className="divide-y divide-[#232732]">
              {(buildAdvice.damageSplit.magicPct > 0 || buildAdvice.damageSplit.physicalPct > 0) && (
                <div className="space-y-1.5 px-3 py-3">
                  <div className="flex items-center justify-between text-[11px] font-semibold tabular-nums">
                    <span className="text-[#B69DF5]">Magic {buildAdvice.damageSplit.magicPct}%</span>
                    <span className="text-[#9A9FA9]">Proporsi Damage Musuh</span>
                    <span className="text-[#E2B455]">Physical {buildAdvice.damageSplit.physicalPct}%</span>
                  </div>
                  <div className="flex h-2 overflow-hidden rounded-sm bg-[#232732]">
                    <div className="bg-[#8F70D6] transition-all" style={{ width: `${buildAdvice.damageSplit.magicPct}%` }} />
                    <div className="bg-[#E2B455] transition-all" style={{ width: `${buildAdvice.damageSplit.physicalPct}%` }} />
                  </div>
                </div>
              )}

              {buildAdvice.flags.length === 0 ? (
                <p className="px-4 py-6 text-xs text-[#9A9FA9]">
                  Belum ada flag build khusus untuk komposisi musuh saat ini.
                </p>
              ) : (
                buildAdvice.flags.map((flag) => (
                  <div key={flag.id} className="space-y-2 px-3 py-3">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className={`mt-0.5 h-4 w-4 shrink-0 ${getSeverityStyle(flag.severity)}`} aria-hidden="true" />
                      <div className="min-w-0 flex-1">
                        <h3 className={`text-sm font-semibold ${getSeverityStyle(flag.severity)}`}>
                          {flag.title}
                        </h3>
                        <p className="text-xs text-[#9A9FA9]">{flag.reason}</p>
                      </div>
                    </div>
                    {flag.items.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5 pl-6">
                        {flag.items.map((it) => (
                          <span
                            key={it.slug}
                            title={it.note}
                            className="rounded border border-[#323846] bg-[#0E1013] px-2 py-1 text-[11px] font-semibold text-[#ECEEF2]"
                          >
                            {it.name}
                            {it.category === 'battle_spell' && (
                              <span className="ml-1 text-[10px] font-normal text-[#4D93F6]">Spell</span>
                            )}
                            {it.category === 'movement' && (
                              <span className="ml-1 text-[10px] font-normal text-[#4CC38A]">Boots</span>
                            )}
                          </span>
                        ))}
                      </div>
                    ) : (
                      flag.fallbackRule && (
                        <p className="pl-6 text-[11px] text-[#9A9FA9]">{flag.fallbackRule}</p>
                      )
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}
    </section>
  )
}
