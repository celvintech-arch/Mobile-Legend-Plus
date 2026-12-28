import { useMemo, useState } from 'react'
import { AlertTriangle, Ban, ShieldAlert, Star, Swords, Zap } from 'lucide-react'
import { STANDARD_LANES } from '../lib/dataCache'
import { getDraftRecommendations, getSmartBanRecommendations } from '../lib/scoring'
import { getAdaptiveBuildAdvice } from '../lib/adaptiveBuild'
import { HeroAvatar } from './HeroAvatar'
import { LaneIcon } from './LaneIcon'
import { TierBadge } from './TierBadge'

const SUB_TABS = [
  { id: 'pick', label: 'Rekomendasi Pick' },
  { id: 'ban', label: 'Smart Ban' },
  { id: 'build', label: 'Adaptive Build' },
]

const ITEM_FRAME = {
  attack: 'border-[#9E3F3F] bg-[#211314] text-[#F4B4B8]',
  magic: 'border-[#5D4696] bg-[#191426] text-[#D0C1F7]',
  defense: 'border-[#3B628F] bg-[#121B26] text-[#B7D5F7]',
  movement: 'border-[#397A5C] bg-[#11201A] text-[#A8E3C6]',
  battle_spell: 'border-[#8E7134] bg-[#201A0F] text-[#F1D28A]',
  emblem: 'border-[#6A5A3E] bg-[#1C1812] text-[#E6D1AA]',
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
        limit: 6,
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
        limit: 6,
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
      aria-label="Command Center Rekomendasi"
      className="overflow-hidden rounded-md border border-[#262B36] bg-[#15181E]"
    >
      {/* Broadcast Tab Header */}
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
                className={`relative min-h-11 px-3 text-xs font-semibold tracking-wide transition-colors ${
                  isActive ? 'text-white' : 'text-[#9A9FA9] hover:text-white'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  {tab.label}
                  {tab.id === 'build' && buildAdvice.flags.length > 0 && (
                    <span className="font-display rounded bg-[#E05263] px-1.5 text-[11px] font-bold leading-4 text-white tabular-nums">
                      {buildAdvice.flags.length}
                    </span>
                  )}
                </span>
                {isActive && (
                  <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#E2B455]" aria-hidden="true" />
                )}
              </button>
            )
          })}
        </div>

        <span className="font-display hidden text-xs font-bold uppercase tracking-widest text-[#E2B455] sm:inline">
          {pickResult.phaseLabel}
        </span>
      </div>

      {/* Sub-tab: Rekomendasi Pick */}
      {subTab === 'pick' && (
        <div className="anim-tab">
          {/* Visual Lane Icon Bar + Pool Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#262B36] bg-[#12151B] px-2.5 py-2">
            <div className="flex gap-1 overflow-x-auto">
              {['ALL', ...STANDARD_LANES].map((lane) => {
                const active = targetLane === lane
                return (
                  <button
                    key={lane}
                    type="button"
                    title={lane === 'ALL' ? 'Semua Lane' : lane}
                    onClick={() => setTargetLane(lane)}
                    className={`press-tactile inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded border px-2.5 text-[11px] font-semibold ${
                      active
                        ? 'border-[#E2B455] bg-[#E2B455]/18 text-[#F1D28A]'
                        : 'border-[#272C37] bg-[#0E1013] text-[#9A9FA9] hover:text-white'
                    }`}
                  >
                    <LaneIcon lane={lane} className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">
                      {lane === 'ALL' ? 'All' : lane.replace(' Lane', '')}
                    </span>
                  </button>
                )
              })}
            </div>

            <button
              type="button"
              aria-pressed={prioritizePool}
              onClick={() => setPrioritizePool((p) => !p)}
              className={`press-tactile inline-flex min-h-9 shrink-0 items-center gap-1 rounded border px-2.5 text-[11px] font-semibold ${
                prioritizePool
                  ? 'border-[#E2B455]/70 bg-[#E2B455]/15 text-[#F1D28A]'
                  : 'border-[#272C37] bg-[#0E1013] text-[#9A9FA9]'
              }`}
            >
              <Star className={`h-3.5 w-3.5 ${prioritizePool ? 'fill-[#E2B455] text-[#E2B455]' : ''}`} aria-hidden="true" />
              <span>Pool</span>
            </button>
          </div>

          <ul className="divide-y divide-[#232732]">
            {pickResult.recommendations.map((rec, idx) => {
              const barWidth = Math.max(12, Math.min(100, rec.score))
              const hasVisualTargets =
                (rec.counterTargets && rec.counterTargets.length > 0) ||
                (rec.synergyTargets && rec.synergyTargets.length > 0)

              return (
                <li
                  key={rec.hero.slug}
                  className="flex items-center gap-2.5 px-3 py-2.5 transition-colors hover:bg-[#1B1F28]"
                >
                  <span className={`font-display w-4 shrink-0 text-center text-base font-bold tabular-nums ${
                    idx === 0 ? 'text-[#E2B455]' : 'text-[#676E7D]'
                  }`}>
                    {idx + 1}
                  </span>

                  <button
                    type="button"
                    onClick={() => onSelectHeroDetail?.(rec.hero)}
                    className="relative shrink-0"
                    aria-label={`Detail ${rec.hero.name}`}
                  >
                    <HeroAvatar hero={rec.hero} size="lg" className={idx === 0 ? 'border-[#E2B455]/80' : ''} />
                    {rec.inPool && (
                      <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#0E1013]">
                        <Star className="h-3 w-3 fill-[#E2B455] text-[#E2B455]" aria-label="Hero andalan" />
                      </span>
                    )}
                  </button>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onSelectHeroDetail?.(rec.hero)}
                        className="font-display truncate text-left text-lg font-bold uppercase leading-none tracking-wide text-white hover:text-[#E2B455]"
                      >
                        {rec.hero.name}
                      </button>
                      <TierBadge stat={rec.stat} className="h-5 min-w-6 text-[10px]" />
                      {rec.hero.lanes?.[0] && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] text-[#9A9FA9]">
                          <LaneIcon lane={rec.hero.lanes[0]} className="h-3 w-3" />
                          {rec.hero.lanes[0].replace(' Lane', '')}
                        </span>
                      )}
                    </div>

                    {/* Visual Counter / Synergy mini-avatar chips */}
                    {hasVisualTargets ? (
                      <div className="flex flex-wrap items-center gap-2">
                        {rec.counterTargets?.length > 0 && (
                          <div className="flex items-center gap-1">
                            <span className="text-[10px] font-semibold uppercase tracking-wide text-[#4CC38A]">
                              vs
                            </span>
                            {rec.counterTargets.map((ct) => (
                              <span
                                key={`c-${ct.hero.id}`}
                                title={`Counter ${ct.hero.name} (${ct.label})`}
                                className="inline-flex items-center gap-1 rounded bg-[#14231C] py-0.5 pl-0.5 pr-1.5 text-[10px] font-semibold text-[#8CD5B2]"
                              >
                                <HeroAvatar hero={ct.hero} size="xs" className="h-5 w-5 rounded border-0" />
                                <span className="tabular-nums">{ct.label}</span>
                              </span>
                            ))}
                          </div>
                        )}
                        {rec.synergyTargets?.length > 0 && (
                          <div className="flex items-center gap-1">
                            <span className="text-[10px] font-semibold uppercase tracking-wide text-[#4D93F6]">
                              +
                            </span>
                            {rec.synergyTargets.map((st) => (
                              <span
                                key={`s-${st.hero.id}`}
                                title={`Sinergi ${st.hero.name} (${st.label})`}
                                className="inline-flex items-center gap-1 rounded bg-[#131E2E] py-0.5 pl-0.5 pr-1.5 text-[10px] font-semibold text-[#9CC0F8]"
                              >
                                <HeroAvatar hero={st.hero} size="xs" className="h-5 w-5 rounded border-0" />
                                <span className="tabular-nums">{st.label}</span>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      <p className="truncate text-[11px] text-[#9A9FA9]">{rec.reasons.join(' · ')}</p>
                    )}

                    {/* Compact Score Bar */}
                    <div className="h-1 w-full max-w-[180px] overflow-hidden rounded-full bg-[#242934]">
                      <div
                        className={`h-full transition-all ${idx === 0 ? 'bg-[#E2B455]' : 'bg-[#4D93F6]'}`}
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <span className={`font-display text-2xl font-bold leading-none tabular-nums ${
                      idx === 0 ? 'text-[#E2B455]' : 'text-[#ECEEF2]'
                    }`}>
                      {rec.score.toFixed(1)}
                    </span>
                    {hasEmptyAllyPick && (
                      <button
                        type="button"
                        onClick={() => onQuickPick(rec.hero.slug)}
                        aria-label={`Pick ${rec.hero.name}`}
                        className="press-tactile flex h-10 w-10 items-center justify-center rounded border border-[#4D93F6] bg-[#4D93F6]/15 text-[#8DB9FA] hover:bg-[#4D93F6] hover:text-[#0B111B]"
                      >
                        <Swords className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      )}

      {/* Sub-tab: Smart Ban */}
      {subTab === 'ban' && (
        <div className="anim-tab grid grid-cols-1 divide-y divide-[#232732] sm:grid-cols-2 sm:divide-y-0">
          {banRecommendations.map((item, idx) => (
            <div
              key={item.hero.slug}
              className="flex items-center gap-2.5 border-b border-r border-[#232732] p-3 hover:bg-[#1B1F28]"
            >
              <span className="font-display w-4 shrink-0 text-center text-sm font-bold text-[#E05263] tabular-nums">
                {idx + 1}
              </span>
              <button type="button" onClick={() => onSelectHeroDetail?.(item.hero)} className="shrink-0">
                <HeroAvatar hero={item.hero} size="md" className="border-[#613139]" />
              </button>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onSelectHeroDetail?.(item.hero)}
                    className="font-display truncate text-base font-bold uppercase tracking-wide text-white hover:text-[#E2B455]"
                  >
                    {item.hero.name}
                  </button>
                  {item.isPoolThreat && (
                    <Zap className="h-3.5 w-3.5 shrink-0 text-[#E05263]" aria-label="Ancaman tim" />
                  )}
                </div>
                <p className="truncate text-[11px] text-[#9A9FA9] tabular-nums">
                  Ban {item.banRate.toFixed(1)}% · {item.reasons[0]}
                </p>
              </div>
              {hasEmptyAllyBan && (
                <button
                  type="button"
                  onClick={() => onQuickBan(item.hero.slug)}
                  aria-label={`Ban ${item.hero.name}`}
                  className="press-tactile flex h-10 w-10 shrink-0 items-center justify-center rounded border border-[#E2B455]/70 bg-[#E2B455]/12 text-[#E2B455] hover:bg-[#E2B455] hover:text-[#0E1013]"
                >
                  <Ban className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Sub-tab: Adaptive Build */}
      {subTab === 'build' && (
        <div className="anim-tab">
          {buildAdvice.enemyCount === 0 ? (
            <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
              <ShieldAlert className="h-6 w-6 text-[#676E7D]" aria-hidden="true" />
              <p className="text-xs text-[#9A9FA9]">
                Pilih minimal 1 hero di sisi <strong className="text-[#E05263]">Musuh</strong> untuk mengaktifkan saran item adaptif.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#232732]">
              {(buildAdvice.damageSplit.magicPct > 0 || buildAdvice.damageSplit.physicalPct > 0) && (
                <div className="space-y-1.5 bg-[#12151B] px-3 py-2.5">
                  <div className="flex items-center justify-between text-[11px] font-bold tabular-nums">
                    <span className="text-[#C6B3F2]">MAGIC {buildAdvice.damageSplit.magicPct}%</span>
                    <span className="text-[#E2B455]">PHYSICAL {buildAdvice.damageSplit.physicalPct}%</span>
                  </div>
                  <div className="flex h-2.5 overflow-hidden rounded-sm bg-[#232732]">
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
                    <div className="flex items-center gap-2">
                      <AlertTriangle
                        className={`h-4 w-4 shrink-0 ${
                          flag.severity === 'high'
                            ? 'text-[#E05263]'
                            : flag.severity === 'medium'
                              ? 'text-[#E2B455]'
                              : 'text-[#4D93F6]'
                        }`}
                        aria-hidden="true"
                      />
                      <h3 className="font-display text-base font-bold uppercase tracking-wide text-white">
                        {flag.title}
                      </h3>
                    </div>
                    <p className="pl-6 text-[11px] text-[#9A9FA9]">{flag.reason}</p>
                    {flag.items.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5 pl-6">
                        {flag.items.map((it) => (
                          <span
                            key={it.slug}
                            title={it.note}
                            className={`rounded border px-2.5 py-1 text-[11px] font-semibold ${
                              ITEM_FRAME[it.category] || ITEM_FRAME.defense
                            }`}
                          >
                            {it.name}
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
