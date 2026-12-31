import { useMemo, useState } from 'react'
import { getDraftRecommendations, getSmartBanRecommendations } from '../lib/scoring'
import { getAdaptiveBuildAdvice } from '../lib/adaptiveBuild'
import { computeGameplan } from '../lib/gameplan'
import { buildLaneDuels } from '../lib/laneDuels'
import { BanTab } from './recommendation/BanTab'
import { BuildTab } from './recommendation/BuildTab'
import { DuelTab } from './recommendation/DuelTab'
import { GameplanTab } from './recommendation/GameplanTab'
import { PickTab } from './recommendation/PickTab'

const DRAFT_TABS = [
  { id: 'pick', label: 'Pick', desktopLabel: 'Rekomendasi Pick' },
  { id: 'ban', label: 'Ban', desktopLabel: 'Smart Ban' },
]

const MATCH_TABS = [
  { id: 'build', label: 'Build', desktopLabel: 'Build Hero' },
  { id: 'duel', label: 'Duel', desktopLabel: 'Duel Lane' },
  { id: 'plan', label: 'Gameplan', desktopLabel: 'Gameplan' },
]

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
  banLimit = 5,
  nextTurnType = null,
  isDraftComplete = false,
  selectedBuildHeroSlug = null,
  onSelectBuildHero = null,
  buildFocusTick = 0,
  laneOverrides: externalLaneOverrides = null,
  onLaneOverridesChange = null,
}) {
  const [tabState, setTabState] = useState({ phaseKey: 'ban', buildTick: 0, tab: 'ban' })
  const [targetRole, setTargetRole] = useState('ALL')
  const [targetLane, setTargetLane] = useState('ALL')
  const [prioritizePool, setPrioritizePool] = useState(true)
  const [localBuildHeroSlug, setLocalBuildHeroSlug] = useState(null)
  const [baneBuildVariant, setBaneBuildVariant] = useState('magic')
  const [showScoreHelp, setShowScoreHelp] = useState(false)
  const [localLaneOverrides, setLocalLaneOverrides] = useState({ ally: {}, enemy: {} })
  const laneOverrides = externalLaneOverrides ?? localLaneOverrides
  const setLaneOverrides = onLaneOverridesChange ?? setLocalLaneOverrides

  const heroBySlugMap = useMemo(() => new Map(heroes.map((h) => [h.slug, h])), [heroes])
  const allyHeroes = useMemo(
    () => (draft.allyPicks || []).map((s) => (s ? heroBySlugMap.get(s) : null)).filter(Boolean),
    [heroBySlugMap, draft.allyPicks]
  )
  const enemyHeroes = useMemo(
    () => (draft.enemyPicks || []).map((s) => (s ? heroBySlugMap.get(s) : null)).filter(Boolean),
    [heroBySlugMap, draft.enemyPicks]
  )
  const hasLaneOverrides =
    Object.keys(laneOverrides.ally).length > 0 || Object.keys(laneOverrides.enemy).length > 0

  function handleOverrideLane(side, lane, slug) {
    setLaneOverrides((prev) => {
      const nextSide = { ...prev[side] }
      if (!slug) delete nextSide[lane]
      else nextSide[lane] = slug
      return { ...prev, [side]: nextSide }
    })
  }

  const effectiveBuildHeroSlug = useMemo(() => {
    const preferred = selectedBuildHeroSlug ?? localBuildHeroSlug
    if (preferred && allyHeroes.some((h) => h.slug === preferred)) return preferred
    return allyHeroes[0]?.slug || null
  }, [selectedBuildHeroSlug, localBuildHeroSlug, allyHeroes])

  function handlePickBuildHero(slug) {
    if (onSelectBuildHero) onSelectBuildHero(slug)
    else setLocalBuildHeroSlug(slug)
  }

  // Derivasi tab aktif langsung saat render (tanpa useEffect cascading render):
  // - Klik hero Tim di strip 5v5 (`buildFocusTick`) memfokuskan tab Build
  // - Perubahan fase (ban -> pick -> selesai) mengganti tab otomatis tanpa mengganggu klik manual
  const phaseKey = isDraftComplete ? 'done' : nextTurnType === 'ban' ? 'ban' : nextTurnType === 'pick' ? 'pick' : 'idle'
  const setSubTab = (nextTab) => setTabState({ phaseKey, buildTick: buildFocusTick, tab: nextTab })
  const derivedSubTab =
    buildFocusTick > 0 && isDraftComplete && tabState.buildTick !== buildFocusTick
      ? 'build'
      : tabState.phaseKey !== phaseKey
        ? phaseKey === 'ban'
          ? 'ban'
          : phaseKey === 'pick'
            ? 'pick'
            : phaseKey === 'done'
              ? 'plan'
              : tabState.tab
        : tabState.tab

  const visibleTabs = isDraftComplete ? MATCH_TABS : DRAFT_TABS
  const effectiveSubTab = visibleTabs.some((t) => t.id === derivedSubTab)
    ? derivedSubTab
    : visibleTabs[0].id

  const pickResult = useMemo(() => {
    if (effectiveSubTab !== 'pick') return { recommendations: [], threatFlags: [] }
    return getDraftRecommendations({
      heroes,
      heroTags,
      heroStats,
      heroMatchups,
      draft,
      heroPool,
      rankTier,
      activeWindow: activePatch?.active_window || null,
      releaseDate: activePatch?.release_date || null,
      dataStatus: activePatch?.data_status || 'live',
      targetLane,
      targetRole,
      prioritizeHeroPool: prioritizePool,
      limit: 12,
    })
  }, [effectiveSubTab, heroes, heroTags, heroStats, heroMatchups, draft, heroPool, rankTier, activePatch, targetLane, targetRole, prioritizePool])

  const banRecommendations = useMemo(() => {
    if (effectiveSubTab !== 'ban') return []
    return getSmartBanRecommendations({
      heroes,
      heroMatchups,
      heroStats,
      draft,
      heroPool,
      rankTier,
      activeWindow: activePatch?.active_window || null,
      releaseDate: activePatch?.release_date || null,
      targetRole,
      prioritizeHeroPool: prioritizePool,
      limit: 12,
    })
  }, [effectiveSubTab, heroes, heroMatchups, heroStats, draft, heroPool, rankTier, activePatch, targetRole, prioritizePool])

  const buildAdvice = useMemo(() => {
    if (!isDraftComplete) return { flags: [] }
    return getAdaptiveBuildAdvice({
      heroes,
      heroTags,
      items,
      enemyPickSlugs: draft.enemyPicks,
      allyPickSlugs: draft.allyPicks,
      selectedHeroSlug: effectiveBuildHeroSlug,
      buildVariant: effectiveBuildHeroSlug === 'bane' ? baneBuildVariant : null,
    })
  }, [isDraftComplete, heroes, heroTags, items, draft.enemyPicks, draft.allyPicks, effectiveBuildHeroSlug, baneBuildVariant])

  const gameplan = useMemo(() => {
    if (!isDraftComplete) return { ready: false }
    return computeGameplan({
      allyPickSlugs: draft.allyPicks,
      enemyPickSlugs: draft.enemyPicks,
      heroes,
      heroTags,
      activePatch,
    })
  }, [isDraftComplete, draft.allyPicks, draft.enemyPicks, heroes, heroTags, activePatch])

  const laneDuels = useMemo(() => {
    if (effectiveSubTab !== 'duel') return { duels: [] }
    return buildLaneDuels({
      heroes,
      heroTags,
      heroStats,
      matchups: heroMatchups,
      allyPickSlugs: draft.allyPicks,
      enemyPickSlugs: draft.enemyPicks,
      rankTier,
      activeWindow: activePatch?.active_window || null,
      laneOverrides: hasLaneOverrides ? laneOverrides : null,
    })
  }, [effectiveSubTab, heroes, heroTags, heroStats, heroMatchups, draft.allyPicks, draft.enemyPicks, rankTier, activePatch, laneOverrides, hasLaneOverrides])

  const hasEmptyAllyPick = draft.allyPicks.some((s) => !s)
  const hasEmptyAllyBan = draft.allyBans.slice(0, banLimit).some((s) => !s)
  const hasUrgentBuildThreat = buildAdvice.flags.some(
    (f) => f.severity === 'high' || f.id === 'anti_heal'
  )

  return (
    <section
      aria-label="Command Center Rekomendasi"
      className="flex flex-1 flex-col overflow-hidden rounded-md bg-[#15181E]"
    >
      {/* Broadcast Tab Header (Segmented Pill) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#222731] bg-[#12151B] px-2.5 py-1.5 sm:px-3">
        <div
          className="inline-flex overflow-x-auto rounded-md bg-[#0E1013] p-0.5 ring-1 ring-white/[0.08]"
          role="tablist"
          aria-label="Panel rekomendasi"
        >
          {visibleTabs.map((tab) => {
            const isActive = effectiveSubTab === tab.id
            const activePillClass =
              tab.id === 'ban'
                ? 'bg-[#E05263]/28 text-[#FFD6DC] ring-1 ring-[#E05263]/65'
                : tab.id === 'pick'
                  ? 'bg-[#4D93F6]/28 text-[#DCEBFF] ring-1 ring-[#4D93F6]/65'
                  : 'bg-[#E2B455]/24 text-[#F8E2A8] ring-1 ring-[#E2B455]/60'
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setSubTab(tab.id)}
                className={`press-tactile relative min-h-8 shrink-0 whitespace-nowrap rounded px-3 text-xs font-bold tracking-wide transition-colors sm:min-h-9 sm:px-3.5 ${
                  isActive ? activePillClass : 'text-[#9A9FA9] hover:text-white'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <span className="sm:hidden">{tab.label}</span>
                  <span className="hidden sm:inline">{tab.desktopLabel}</span>
                  {tab.id === 'build' && hasUrgentBuildThreat && (
                    <span
                      title="Ada ancaman mendesak (mis. Anti-Heal / Burst tinggi)"
                      aria-label="Ancaman mendesak"
                      className="font-display inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#E05263] text-[10px] font-bold leading-none text-white"
                    >
                      !
                    </span>
                  )}
                  {tab.id === 'plan' && gameplan.ready && (
                    <span className="h-1.5 w-1.5 rounded-full bg-[#4CC38A]" aria-hidden="true" />
                  )}
                </span>
              </button>
            )
          })}
        </div>

        {isDraftComplete && (
          <span className="font-display hidden text-xs font-bold uppercase tracking-widest text-[#4CC38A] sm:inline">
            Siap Tanding
          </span>
        )}
      </div>

      {effectiveSubTab === 'pick' && (
        <PickTab
          pickResult={pickResult}
          targetRole={targetRole}
          onTargetRoleChange={setTargetRole}
          targetLane={targetLane}
          onTargetLaneChange={setTargetLane}
          prioritizePool={prioritizePool}
          onTogglePrioritizePool={() => setPrioritizePool((p) => !p)}
          showScoreHelp={showScoreHelp}
          onToggleScoreHelp={() => setShowScoreHelp((v) => !v)}
          hasEmptyAllyPick={hasEmptyAllyPick}
          onQuickPick={onQuickPick}
          onSelectHeroDetail={onSelectHeroDetail}
        />
      )}

      {effectiveSubTab === 'ban' && (
        <BanTab
          banRecommendations={banRecommendations}
          targetRole={targetRole}
          onTargetRoleChange={setTargetRole}
          prioritizePool={prioritizePool}
          onTogglePrioritizePool={() => setPrioritizePool((p) => !p)}
          showScoreHelp={showScoreHelp}
          onToggleScoreHelp={() => setShowScoreHelp((v) => !v)}
          hasEmptyAllyBan={hasEmptyAllyBan}
          onQuickBan={onQuickBan}
          onSelectHeroDetail={onSelectHeroDetail}
        />
      )}

      {effectiveSubTab === 'build' && (
        <BuildTab
          buildAdvice={buildAdvice}
          allyHeroes={allyHeroes}
          effectiveBuildHeroSlug={effectiveBuildHeroSlug}
          onPickBuildHero={handlePickBuildHero}
          baneBuildVariant={baneBuildVariant}
          onChangeBaneVariant={setBaneBuildVariant}
        />
      )}

      {effectiveSubTab === 'duel' && (
        <DuelTab
          laneDuels={laneDuels}
          onSelectHeroDetail={onSelectHeroDetail}
          allyChoices={allyHeroes}
          enemyChoices={enemyHeroes}
          hasOverrides={hasLaneOverrides}
          onOverrideLane={handleOverrideLane}
          onResetOverrides={() => setLaneOverrides({ ally: {}, enemy: {} })}
        />
      )}

      {effectiveSubTab === 'plan' && (
        <GameplanTab gameplan={gameplan} onSelectHeroDetail={onSelectHeroDetail} />
      )}
    </section>
  )
}
