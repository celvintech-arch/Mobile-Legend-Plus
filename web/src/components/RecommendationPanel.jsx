import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, Ban, CheckCircle2, Compass, Crosshair, Gem, ShieldAlert, Star, Swords, TriangleAlert, XCircle, Zap } from 'lucide-react'
import { STANDARD_LANES, STANDARD_ROLES } from '../lib/dataCache'
import { getDraftRecommendations, getSmartBanRecommendations } from '../lib/scoring'
import { getAdaptiveBuildAdvice } from '../lib/adaptiveBuild'
import { computeGameplan } from '../lib/gameplan'
import { buildLaneDuels } from '../lib/laneDuels'
import { HeroAvatar } from './HeroAvatar'
import { ItemBadge } from './ItemBadge'
import { LaneIcon } from './LaneIcon'
import { ROLE_META } from './RoleMeta'
import { TierBadge } from './TierBadge'

const DRAFT_TABS = [
  { id: 'pick', label: 'Pick', desktopLabel: 'Rekomendasi Pick' },
  { id: 'ban', label: 'Ban', desktopLabel: 'Smart Ban' },
]

const MATCH_TABS = [
  { id: 'build', label: 'Build', desktopLabel: 'Build Hero' },
  { id: 'duel', label: 'Duel', desktopLabel: 'Duel Lane' },
  { id: 'plan', label: 'Gameplan', desktopLabel: 'Gameplan' },
]

const TARGET_BADGE_STYLE = {
  danger: 'bg-[#E05263]/20 text-[#F4A6AF] border border-[#E05263]/40',
  warn: 'bg-[#E2B455]/18 text-[#F1D28A] border border-[#E2B455]/35',
  info: 'bg-[#4D93F6]/18 text-[#9CC0F8] border border-[#4D93F6]/35',
}

const DUEL_STATUS_STYLE = {
  advantage: 'border-[#284D3D] bg-[#111D18] text-[#8CD5B2]',
  even: 'border-[#2F3644] bg-[#161922] text-[#C4CAD4]',
  warning: 'border-[#562A32] bg-[#241316] text-[#F4A6AF]',
  pending: 'border-[#262B36] bg-[#12151B] text-[#8F96A3]',
}

const TEMPO_STYLE = {
  gold: 'border-[#5B4922] bg-[#1F190D] text-[#F1D28A]',
  blue: 'border-[#2D456B] bg-[#121A26] text-[#9CC0F8]',
  green: 'border-[#284D3D] bg-[#111D18] text-[#8CD5B2]',
  info: 'border-[#2F3644] bg-[#141820] text-[#ECEEF2]',
}

function formatSpikeLabel(spike) {
  const s = String(spike || 'mid').toLowerCase()
  if (s === 'early') return 'Early'
  if (s === 'late') return 'Late'
  return 'Mid'
}

function buildDistinctPickLine(rec) {
  const stat = rec?.stat
  const spike = formatSpikeLabel(rec?.hero?.power_spike)
  const rawWr = stat?.win_rate
  const wrNum = rawWr != null && rawWr !== '' ? Number(rawWr) : NaN
  if (Number.isFinite(wrNum)) {
    const rawBr = stat?.ban_rate
    const brNum = rawBr != null && rawBr !== '' ? Number(rawBr) : NaN
    if (Number.isFinite(brNum) && brNum >= 1) {
      return `WR ${wrNum.toFixed(1)}% · Ban ${brNum.toFixed(0)}% · ${spike}`
    }
    return `WR ${wrNum.toFixed(1)}% · ${spike}`
  }
  const lane = rec?.hero?.lanes?.[0]?.replace(' Lane', '') || rec?.hero?.roles?.[0] || 'Flex'
  return `Meta ${lane} · ${spike}`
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
  banLimit = 5,
  nextTurnType = null,
  isDraftComplete = false,
  selectedBuildHeroSlug = null,
  onSelectBuildHero = null,
  buildFocusTick = 0,
}) {
  const [subTab, setSubTab] = useState('ban')
  const [targetRole, setTargetRole] = useState('ALL')
  const [targetLane, setTargetLane] = useState('ALL')
  const [prioritizePool, setPrioritizePool] = useState(true)
  const [localBuildHeroSlug, setLocalBuildHeroSlug] = useState(null)
  const [baneBuildVariant, setBaneBuildVariant] = useState('magic')
  const [showScoreHelp, setShowScoreHelp] = useState(false)
  const lastPhaseRef = useRef(null)

  const allyHeroes = useMemo(() => {
    const bySlug = new Map(heroes.map((h) => [h.slug, h]))
    return (draft.allyPicks || []).map((s) => (s ? bySlug.get(s) : null)).filter(Boolean)
  }, [heroes, draft.allyPicks])

  const effectiveBuildHeroSlug = useMemo(() => {
    const preferred = selectedBuildHeroSlug ?? localBuildHeroSlug
    if (preferred && allyHeroes.some((h) => h.slug === preferred)) return preferred
    return allyHeroes[0]?.slug || null
  }, [selectedBuildHeroSlug, localBuildHeroSlug, allyHeroes])

  function handlePickBuildHero(slug) {
    if (onSelectBuildHero) onSelectBuildHero(slug)
    else setLocalBuildHeroSlug(slug)
  }

  // Auto-switch ke tab Build ketika user mengetuk ikon hero Tim di strip 5v5
  useEffect(() => {
    if (buildFocusTick > 0 && isDraftComplete) setSubTab('build')
  }, [buildFocusTick, isDraftComplete])

  // Auto-switch tab mengikuti perubahan fase (ban -> pick -> selesai) tanpa mengganggu klik manual
  useEffect(() => {
    const phaseKey = isDraftComplete ? 'done' : nextTurnType === 'ban' ? 'ban' : nextTurnType === 'pick' ? 'pick' : 'idle'
    if (lastPhaseRef.current === phaseKey) return
    lastPhaseRef.current = phaseKey
    if (phaseKey === 'ban') setSubTab('ban')
    else if (phaseKey === 'pick') setSubTab('pick')
    else if (phaseKey === 'done') setSubTab('plan')
  }, [nextTurnType, isDraftComplete])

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
        releaseDate: activePatch?.release_date || null,
        dataStatus: activePatch?.data_status || 'live',
        targetLane,
        targetRole,
        prioritizeHeroPool: prioritizePool,
        limit: 12,
      }),
    [heroes, heroTags, heroStats, heroMatchups, draft, heroPool, rankTier, activePatch, targetLane, targetRole, prioritizePool]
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
        targetRole,
        prioritizeHeroPool: prioritizePool,
        limit: 12,
      }),
    [heroes, heroMatchups, heroStats, draft, heroPool, rankTier, activePatch, targetRole, prioritizePool]
  )

  const buildAdvice = useMemo(
    () =>
      getAdaptiveBuildAdvice({
        heroes,
        heroTags,
        items,
        enemyPickSlugs: draft.enemyPicks,
        allyPickSlugs: draft.allyPicks,
        selectedHeroSlug: effectiveBuildHeroSlug,
        buildVariant: effectiveBuildHeroSlug === 'bane' ? baneBuildVariant : null,
      }),
    [heroes, heroTags, items, draft.enemyPicks, draft.allyPicks, effectiveBuildHeroSlug, baneBuildVariant]
  )

  const gameplan = useMemo(
    () =>
      computeGameplan({
        allyPickSlugs: draft.allyPicks,
        enemyPickSlugs: draft.enemyPicks,
        heroes,
        heroTags,
      }),
    [draft.allyPicks, draft.enemyPicks, heroes, heroTags]
  )

  const laneDuels = useMemo(
    () =>
      buildLaneDuels({
        heroes,
        heroTags,
        heroStats,
        matchups: heroMatchups,
        allyPickSlugs: draft.allyPicks,
        enemyPickSlugs: draft.enemyPicks,
        rankTier,
        activeWindow: activePatch?.active_window || null,
      }),
    [heroes, heroTags, heroStats, heroMatchups, draft.allyPicks, draft.enemyPicks, rankTier, activePatch]
  )

  const hasEmptyAllyPick = draft.allyPicks.some((s) => !s)
  const hasEmptyAllyBan = draft.allyBans.slice(0, banLimit).some((s) => !s)
  const hasUrgentBuildThreat = buildAdvice.flags.some(
    (f) => f.severity === 'high' || f.id === 'anti_heal'
  )
  const visibleTabs = isDraftComplete ? MATCH_TABS : DRAFT_TABS
  const effectiveSubTab = visibleTabs.some((t) => t.id === subTab)
    ? subTab
    : visibleTabs[0].id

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

      {/* Sub-tab: Rekomendasi Pick */}
      {effectiveSubTab === 'pick' && (
        <div className="anim-tab flex flex-1 flex-col">
          {/* Visual Role + Lane Icon Filter Bar + Pool Toggle */}
          <div className="space-y-1.5 border-b border-[#262B36] bg-[#12151B] px-2.5 py-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-1 overflow-x-auto pb-0.5" role="tablist" aria-label="Filter role rekomendasi pick">
                {['ALL', ...STANDARD_ROLES].map((role) => {
                  const active = targetRole === role
                  const meta = ROLE_META[role] || ROLE_META.ALL
                  const Icon = meta.icon
                  return (
                    <button
                      key={role}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      title={role === 'ALL' ? 'Semua Role' : role}
                      onClick={() => setTargetRole(role)}
                      className={`press-tactile inline-flex min-h-8 shrink-0 items-center gap-1 rounded border px-2 text-[11px] font-semibold ${
                        active
                          ? 'border-[#E2B455] bg-[#E2B455]/18 text-[#F1D28A]'
                          : 'border-[#272C37] bg-[#0E1013] text-[#9A9FA9] hover:text-white'
                      }`}
                    >
                      <Icon className={`h-3.5 w-3.5 ${active ? 'text-[#E2B455]' : meta.color}`} aria-hidden="true" />
                      <span className="hidden sm:inline">{role === 'ALL' ? 'All' : role}</span>
                    </button>
                  )
                })}
              </div>

              <button
                type="button"
                aria-pressed={prioritizePool}
                onClick={() => setPrioritizePool((p) => !p)}
                className={`press-tactile inline-flex min-h-8 shrink-0 items-center gap-1 rounded border px-2.5 text-[11px] font-semibold ${
                  prioritizePool
                    ? 'border-[#E2B455]/70 bg-[#E2B455]/15 text-[#F1D28A]'
                    : 'border-[#272C37] bg-[#0E1013] text-[#9A9FA9]'
                }`}
              >
                <Star className={`h-3.5 w-3.5 ${prioritizePool ? 'fill-[#E2B455] text-[#E2B455]' : ''}`} aria-hidden="true" />
                <span>Pool</span>
              </button>
            </div>

            <div className="flex items-center gap-1 overflow-x-auto pb-0.5 sm:gap-1" role="tablist" aria-label="Filter lane rekomendasi pick">
              {['ALL', ...STANDARD_LANES].map((lane) => {
                const active = targetLane === lane
                const shortLabel = lane === 'ALL' ? 'Semua Lane' : lane.replace(' Lane', '')
                const mobileLabel = lane === 'ALL' ? 'Semua' : shortLabel
                return (
                  <button
                    key={lane}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    title={lane === 'ALL' ? 'Semua Lane' : lane}
                    onClick={() => setTargetLane(lane)}
                    className={`press-tactile inline-flex min-h-7 flex-auto shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded border px-1.5 py-1 text-[10px] font-semibold sm:flex-initial sm:px-2 sm:text-[11px] ${
                      active
                        ? 'border-[#4D93F6] bg-[#4D93F6]/18 text-[#9CC0F8]'
                        : 'border-[#272C37] bg-[#0E1013] text-[#9A9FA9] hover:text-white'
                    }`}
                  >
                    <LaneIcon lane={lane} className="hidden h-3 w-3 shrink-0 sm:block" />
                    <span className="sm:hidden">{mobileLabel}</span>
                    <span className="hidden sm:inline">{shortLabel}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {showScoreHelp && (
            <div
              role="note"
              className="flex items-center justify-between gap-2 border-b border-[#222731] bg-[#111318] px-3 py-1.5 text-[10px] text-[#C4CAD4]"
            >
              <span>
                <strong className="text-[#F1D28A]">Skor Pick (0–100):</strong> gabungan counter musuh, sinergi tim, keseimbangan komposisi, meta aktif, &amp; Hero Pool.
              </span>
              <button
                type="button"
                onClick={() => setShowScoreHelp(false)}
                className="shrink-0 font-semibold text-[#9A9FA9] hover:text-white"
              >
                Tutup
              </button>
            </div>
          )}

          {pickResult.recommendations.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2.5 px-4 py-10 text-center">
              <p className="text-xs text-[#9A9FA9]">
                Tidak ada kandidat hero untuk kombinasi filter role &amp; lane ini.
              </p>
              {(targetRole !== 'ALL' || targetLane !== 'ALL') && (
                <button
                  type="button"
                  onClick={() => {
                    setTargetRole('ALL')
                    setTargetLane('ALL')
                  }}
                  className="press-tactile rounded border border-[#E2B455]/70 bg-[#E2B455]/15 px-3 py-1.5 text-[11px] font-semibold text-[#F1D28A] hover:bg-[#E2B455]/25"
                >
                  Reset Filter
                </button>
              )}
            </div>
          ) : (
          <ul className="grid flex-1 grid-cols-1 gap-px bg-[#222731] sm:grid-cols-2 lg:auto-rows-fr">
            {pickResult.recommendations.map((rec, idx) => {
              const hasVisualTargets =
                (rec.counterTargets && rec.counterTargets.length > 0) ||
                (rec.synergyTargets && rec.synergyTargets.length > 0)

              return (
                <li
                  key={rec.hero.slug}
                  style={{ '--stagger-i': Math.min(idx, 9) }}
                  className="anim-row-in flex items-center gap-2 bg-[#15181E] px-2.5 py-2 transition-colors hover:bg-[#1B1F28]"
                >
                  <span className={`font-display w-4 shrink-0 text-center text-sm font-bold tabular-nums ${
                    idx === 0 ? 'text-[#E2B455]' : 'text-[#8F96A3]'
                  }`}>
                    {idx + 1}
                  </span>

                  <button
                    type="button"
                    onClick={() => onSelectHeroDetail?.(rec.hero)}
                    className="relative shrink-0"
                    aria-label={`Detail ${rec.hero.name}`}
                  >
                    <HeroAvatar hero={rec.hero} size="md" className={idx === 0 ? 'border-[#E2B455]/80' : ''} />
                    {rec.inPool && (
                      <span className="absolute -right-1 -top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#0E1013]">
                        <Star className="h-2.5 w-2.5 fill-[#E2B455] text-[#E2B455]" aria-label="Hero andalan" />
                      </span>
                    )}
                  </button>

                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex min-w-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onSelectHeroDetail?.(rec.hero)}
                        className="font-display min-w-0 truncate text-left text-base font-bold uppercase leading-none tracking-wide text-white hover:text-[#E2B455]"
                      >
                        {rec.hero.name}
                      </button>
                      <TierBadge stat={rec.stat} className="h-4.5 min-w-5 shrink-0 px-1 text-[9px]" />
                      {rec.metaSignal?.id === 'hidden_gem' && (
                        <span
                          title={rec.metaSignal.reason}
                          className="inline-flex shrink-0 items-center gap-0.5 rounded bg-[#4CC38A]/18 px-1 py-px text-[8px] font-bold uppercase text-[#8CD5B2]"
                        >
                          <Gem className="h-2.5 w-2.5" aria-hidden="true" />
                          <span>Gem</span>
                        </span>
                      )}
                      {rec.metaSignal?.id === 'trap_pick' && (
                        <span
                          title={rec.metaSignal.reason}
                          className="inline-flex shrink-0 items-center gap-0.5 rounded bg-[#E05263]/18 px-1 py-px text-[8px] font-bold uppercase text-[#F4A6AF]"
                        >
                          <TriangleAlert className="h-2.5 w-2.5" aria-hidden="true" />
                          <span>Trap</span>
                        </span>
                      )}
                    </div>

                    {hasVisualTargets ? (
                      <div className="flex flex-wrap items-center gap-1">
                        {rec.counterTargets?.slice(0, 2).map((ct) => (
                          <span
                            key={`c-${ct.hero.id}`}
                            title={`Counter ${ct.hero.name} (${ct.label})`}
                            className="inline-flex items-center gap-0.5 rounded bg-[#14231C] py-0.5 pl-0.5 pr-1 text-[9px] font-semibold text-[#8CD5B2]"
                          >
                            <HeroAvatar hero={ct.hero} size="xs" className="h-4 w-4 rounded-sm border-0" />
                            <span className="tabular-nums">{ct.label}</span>
                          </span>
                        ))}
                        {rec.synergyTargets?.slice(0, 1).map((st) => (
                          <span
                            key={`s-${st.hero.id}`}
                            title={`Sinergi ${st.hero.name} (${st.label})`}
                            className="inline-flex items-center gap-0.5 rounded bg-[#131E2E] py-0.5 pl-0.5 pr-1 text-[9px] font-semibold text-[#9CC0F8]"
                          >
                            <HeroAvatar hero={st.hero} size="xs" className="h-4 w-4 rounded-sm border-0" />
                            <span className="tabular-nums">{st.label}</span>
                          </span>
                        ))}
                        {rec.stat?.win_rate != null && (
                          <span className="text-[10px] font-medium text-[#A5ACB8] tabular-nums">
                            · WR {Number(rec.stat.win_rate).toFixed(0)}%
                          </span>
                        )}
                      </div>
                    ) : (
                      <p className="truncate text-[10px] text-[#A5ACB8]">
                        {buildDistinctPickLine(rec)}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowScoreHelp((v) => !v)}
                      title="Ketuk untuk penjelasan skor Pick"
                      className="text-right leading-none hover:opacity-90"
                    >
                      <span className="block text-[8px] font-semibold uppercase tracking-wider text-[#8F96A3] underline decoration-[#4E5564] decoration-dotted underline-offset-2">
                        Skor
                      </span>
                      <span className={`font-display text-lg font-bold leading-none tabular-nums ${
                        idx === 0 ? 'text-[#E2B455]' : 'text-[#ECEEF2]'
                      }`}>
                        {rec.score.toFixed(0)}
                      </span>
                    </button>
                    {hasEmptyAllyPick && (
                      <button
                        type="button"
                        onClick={() => onQuickPick(rec.hero.slug)}
                        aria-label={`Pick ${rec.hero.name}`}
                        className="press-tactile flex h-8 w-8 items-center justify-center rounded border border-[#4D93F6] bg-[#4D93F6]/15 text-[#8DB9FA] hover:bg-[#4D93F6] hover:text-[#0B111B]"
                      >
                        <Swords className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
          )}
        </div>
      )}

      {/* Sub-tab: Smart Ban (tampilan & filter role disamakan dengan Rekomendasi Pick) */}
      {effectiveSubTab === 'ban' && (
        <div className="anim-tab flex flex-1 flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#262B36] bg-[#12151B] px-2.5 py-2">
            <div className="flex gap-1 overflow-x-auto pb-0.5" role="tablist" aria-label="Filter role smart ban">
              {['ALL', ...STANDARD_ROLES].map((role) => {
                const active = targetRole === role
                const meta = ROLE_META[role] || ROLE_META.ALL
                const Icon = meta.icon
                return (
                  <button
                    key={role}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    title={role === 'ALL' ? 'Semua Role' : role}
                    onClick={() => setTargetRole(role)}
                    className={`press-tactile inline-flex min-h-9 shrink-0 items-center gap-1 rounded border px-2 text-[11px] font-semibold ${
                      active
                        ? 'border-[#E05263] bg-[#E05263]/18 text-[#F4A6AF]'
                        : 'border-[#272C37] bg-[#0E1013] text-[#9A9FA9] hover:text-white'
                    }`}
                  >
                    <Icon className={`h-3.5 w-3.5 ${active ? 'text-[#E05263]' : meta.color}`} aria-hidden="true" />
                    <span className="hidden sm:inline">{role === 'ALL' ? 'All' : role}</span>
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

          {showScoreHelp && (
            <div
              role="note"
              className="flex items-center justify-between gap-2 border-b border-[#222731] bg-[#111318] px-3 py-1.5 text-[10px] text-[#C4CAD4]"
            >
              <span>
                <strong className="text-[#F4A6AF]">Skor Ban:</strong> gabungan Ban Rate, tren lonjakan ban, WR (meredam Trap Pick), &amp; ancaman counter ke Tim/Pool.
              </span>
              <button
                type="button"
                onClick={() => setShowScoreHelp(false)}
                className="shrink-0 font-semibold text-[#9A9FA9] hover:text-white"
              >
                Tutup
              </button>
            </div>
          )}

          {banRecommendations.length === 0 ? (
            <p className="px-4 py-8 text-center text-xs text-[#9A9FA9]">
              Tidak ada kandidat ban untuk role ini.
            </p>
          ) : (
            <ul className="grid flex-1 grid-cols-1 gap-px bg-[#222731] sm:grid-cols-2 lg:auto-rows-fr">
              {banRecommendations.map((item, idx) => {
                return (
                  <li
                    key={item.hero.slug}
                    style={{ '--stagger-i': Math.min(idx, 9) }}
                    className="anim-row-in flex items-center gap-2 bg-[#15181E] px-2.5 py-2 transition-colors hover:bg-[#1B1F28]"
                  >
                    <span className={`font-display w-4 shrink-0 text-center text-sm font-bold tabular-nums ${
                      idx === 0 ? 'text-[#E05263]' : 'text-[#8F96A3]'
                    }`}>
                      {idx + 1}
                    </span>

                    <button
                      type="button"
                      onClick={() => onSelectHeroDetail?.(item.hero)}
                      className="relative shrink-0"
                      aria-label={`Detail ${item.hero.name}`}
                    >
                      <HeroAvatar
                        hero={item.hero}
                        size="md"
                        className={idx === 0 ? 'border-[#E05263]/80' : 'border-[#543038]'}
                      />
                      {item.isPoolThreat && (
                        <span className="absolute -right-1 -top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#0E1013]">
                          <Zap className="h-2.5 w-2.5 text-[#E05263]" aria-label="Ancaman tim" />
                        </span>
                      )}
                    </button>

                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onSelectHeroDetail?.(item.hero)}
                          className="font-display truncate text-left text-base font-bold uppercase leading-none tracking-wide text-white hover:text-[#E2B455]"
                        >
                          {item.hero.name}
                        </button>
                        <TierBadge stat={item.stat} className="h-4.5 min-w-5 shrink-0 px-1 text-[9px]" />
                      </div>
                      <p className="truncate text-[10px] text-[#A5ACB8]">
                        {item.reasons?.[0] || (item.hero.roles?.[0] ? item.hero.roles[0] : 'Ancaman meta')}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setShowScoreHelp((v) => !v)}
                        title="Ketuk untuk penjelasan skor Ban"
                        className="text-right leading-none hover:opacity-90"
                      >
                        <span className="block text-[8px] font-semibold uppercase tracking-wider text-[#8F96A3] underline decoration-[#4E5564] decoration-dotted underline-offset-2">
                          Skor
                        </span>
                        <span className={`font-display text-lg font-bold leading-none tabular-nums ${
                          idx === 0 ? 'text-[#E05263]' : 'text-[#ECEEF2]'
                        }`}>
                          {item.score.toFixed(0)}
                        </span>
                      </button>
                      {hasEmptyAllyBan && (
                        <button
                          type="button"
                          onClick={() => onQuickBan(item.hero.slug)}
                          aria-label={`Ban ${item.hero.name}`}
                          className="press-tactile flex h-8 w-8 items-center justify-center rounded border border-[#E2B455]/70 bg-[#E2B455]/12 text-[#E2B455] hover:bg-[#E2B455] hover:text-[#0E1013]"
                        >
                          <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}

      {/* Sub-tab: Adaptive Build */}
      {effectiveSubTab === 'build' && (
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
              {/* Selector Hero Tim ringkas untuk Adaptive Build Role/Hero-Aware */}
              {allyHeroes.length > 0 && (
                <div className="space-y-1.5 bg-[#12151B] px-3 py-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#9A9FA9]">
                      Build untuk:{' '}
                      <strong className="text-white">
                        {buildAdvice.recipient?.name || 'Semua Role'}
                      </strong>{' '}
                      {buildAdvice.recipient?.label && buildAdvice.recipient?.slug && (
                        <span className="rounded bg-[#E2B455]/15 px-1.5 py-0.5 text-[9px] font-semibold text-[#F1D28A]">
                          {buildAdvice.recipient.label}
                        </span>
                      )}
                      {buildAdvice.recipient?.supportsBuildVariant && (
                        <span
                          role="group"
                          aria-label="Varian build Bane"
                          className="ml-1 inline-flex overflow-hidden rounded border border-[#2F3644] bg-[#0E1013]"
                        >
                          {['magic', 'physical'].map((variant) => {
                            const active = baneBuildVariant === variant
                            return (
                              <button
                                key={variant}
                                type="button"
                                aria-pressed={active}
                                onClick={() => setBaneBuildVariant(variant)}
                                className={`px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide transition-colors ${
                                  active
                                    ? variant === 'magic'
                                      ? 'bg-[#8F70D6] text-white'
                                      : 'bg-[#E2B455] text-[#0E1013]'
                                    : 'text-[#9A9FA9] hover:text-white'
                                }`}
                              >
                                {variant === 'magic' ? 'Magic' : 'Physical'}
                              </button>
                            )
                          })}
                        </span>
                      )}
                    </span>
                    <div className="flex items-center gap-1 overflow-x-auto" role="tablist" aria-label="Pilih hero untuk saran build">
                      {allyHeroes.map((h) => {
                        const active = effectiveBuildHeroSlug === h.slug
                        return (
                          <button
                            key={`bh-${h.slug}`}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            title={`Build ${h.name}`}
                            aria-label={`Build ${h.name}`}
                            onClick={() => handlePickBuildHero(h.slug)}
                            className={`press-tactile relative rounded p-0.5 transition-colors ${
                              active
                                ? 'bg-[#E2B455]/25 ring-1 ring-[#E2B455]'
                                : 'opacity-65 hover:opacity-100'
                            }`}
                          >
                            <HeroAvatar hero={h} size="xs" className="h-6 w-6 rounded-sm border-0" />
                          </button>
                        )
                      })}
                    </div>
                  </div>
                  {buildAdvice.recipient?.overrideNote && (
                    <p className="rounded border border-[#5B4922] bg-[#1F190D] px-2 py-1 text-[10px] leading-snug text-[#F1D28A]">
                      {buildAdvice.recipient.overrideNote}
                    </p>
                  )}
                </div>
              )}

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

              {(buildAdvice.boots || buildAdvice.spells?.length > 0 || buildAdvice.emblems?.length > 0) && (
                <div className="space-y-2.5 bg-[#12151B]/60 px-3 py-2.5">
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#9A9FA9]">
                    <span className="rounded bg-[#1B2332] px-1.5 py-0.5 text-[#9CC0F8]">1. Sepatu</span>
                    <span>→</span>
                    <span className="rounded bg-[#241316] px-1.5 py-0.5 text-[#F4A6AF]">2. Counter &amp; Bertahan</span>
                    <span className="ml-auto text-[9px] font-normal normal-case text-[#9A9FA9]">
                      Lengkapi sisa slot dengan item core hero kamu · ketuk item untuk alasan
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {buildAdvice.boots && (
                      <div className="space-y-1.5">
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-[#9A9FA9]">
                          Rekomendasi Sepatu
                        </span>
                        <ItemBadge item={buildAdvice.boots} />
                      </div>
                    )}
                    {buildAdvice.spells?.length > 0 && (
                      <div className="space-y-1.5">
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-[#9A9FA9]">
                          Battle Spell
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {buildAdvice.spells.map((it) => (
                            <ItemBadge key={`sp-${it.slug}`} item={it} />
                          ))}
                        </div>
                      </div>
                    )}
                    {buildAdvice.emblems?.length > 0 && (
                      <div className="space-y-1.5">
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-[#9A9FA9]">
                          Emblem Talent
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {buildAdvice.emblems.map((it) => (
                            <ItemBadge key={`em-${it.slug}`} item={it} />
                          ))}
                        </div>
                      </div>
                    )}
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
                          <ItemBadge key={it.slug} item={it} />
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

      {/* Sub-tab: Duel Lane (5 Kartu Head-to-Head) */}
      {effectiveSubTab === 'duel' && (
        <div className="anim-tab divide-y divide-[#232732]">
          {laneDuels.map((d) => (
            <div key={d.lane} className="space-y-1.5 px-3 py-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="inline-flex w-14 shrink-0 items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#C4CAD4]">
                    <LaneIcon lane={d.lane} className="h-3.5 w-3.5 text-[#E2B455]" />
                    <span>{d.shortLabel}</span>
                  </span>

                  <div className="flex min-w-0 items-center gap-1.5">
                    {d.ally ? (
                      <button
                        type="button"
                        onClick={() => onSelectHeroDetail?.(d.ally)}
                        title={d.ally.name}
                        className="press-tactile flex items-center gap-1 rounded hover:opacity-90"
                      >
                        <HeroAvatar hero={d.ally} size="sm" className="border-[#3360A8]" />
                        <span className="font-display hidden max-w-[78px] truncate text-xs font-bold uppercase tracking-wide text-white sm:inline">
                          {d.ally.name}
                        </span>
                      </button>
                    ) : (
                      <span className="text-[10px] text-[#676E7D]">-</span>
                    )}

                    <span className="font-display px-0.5 text-[10px] font-bold text-[#676E7D]">VS</span>

                    {d.enemy ? (
                      <button
                        type="button"
                        onClick={() => onSelectHeroDetail?.(d.enemy)}
                        title={d.enemy.name}
                        className="press-tactile flex items-center gap-1 rounded hover:opacity-90"
                      >
                        <HeroAvatar hero={d.enemy} size="sm" className="border-[#9E3644]" />
                        <span className="font-display hidden max-w-[78px] truncate text-xs font-bold uppercase tracking-wide text-white sm:inline">
                          {d.enemy.name}
                        </span>
                      </button>
                    ) : (
                      <span className="text-[10px] text-[#676E7D]">-</span>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {d.timelineEdge && (
                    <span className="hidden rounded bg-[#1B2332] px-1.5 py-0.5 text-[9px] font-semibold text-[#9CC0F8] tabular-nums sm:inline">
                      {d.timelineEdge}
                    </span>
                  )}
                  {d.source && (
                    <span className="hidden text-[9px] font-medium text-[#8F96A3] sm:inline">
                      {d.source}
                    </span>
                  )}
                  <span
                    className={`rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide tabular-nums ${
                      DUEL_STATUS_STYLE[d.status] || DUEL_STATUS_STYLE.even
                    }`}
                  >
                    {d.statusLabel}
                    {d.status !== 'pending' && d.delta !== 0 && (
                      <span className="ml-1 opacity-80">
                        {d.delta > 0 ? `+${d.delta.toFixed(1)}` : d.delta.toFixed(1)}
                      </span>
                    )}
                  </span>
                </div>
              </div>
              <p className="text-[11px] leading-snug text-[#9A9FA9]">{d.tactic}</p>
            </div>
          ))}
        </div>
      )}

      {/* Sub-tab: Gameplan vs Musuh */}
      {effectiveSubTab === 'plan' && (
        <div className="anim-tab">
          {!gameplan.ready ? (
            <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
              <Compass className="h-6 w-6 text-[#676E7D]" aria-hidden="true" />
              <p className="text-xs text-[#9A9FA9]">
                Isi minimal 1 hero <strong className="text-[#E05263]">Musuh</strong> untuk membuka panduan gameplay melawan mereka.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#232732]">
              {/* Tempo Banner */}
              <div className={`space-y-1 border-b border-[#232732] px-3 py-3 ${TEMPO_STYLE[gameplan.tempo.tone] || TEMPO_STYLE.info}`}>
                <div className="flex items-center gap-2">
                  <Compass className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="font-display text-sm font-bold uppercase tracking-wider">
                    Tempo: {gameplan.tempo.badge}
                  </span>
                </div>
                <p className="pl-6 text-[11px] leading-relaxed text-[#ECEEF2]/90">
                  {gameplan.tempo.summary}
                </p>
              </div>

              {/* Prioritas Target Musuh */}
              {gameplan.targets.length > 0 && (
                <div className="space-y-2 px-3 py-3">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#E05263]">
                    <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Prioritas Target Musuh</span>
                  </div>
                  <div className="space-y-1.5">
                    {gameplan.targets.map((t) => (
                      <button
                        key={t.hero.id}
                        type="button"
                        onClick={() => onSelectHeroDetail?.(t.hero)}
                        className="flex w-full items-center gap-2.5 rounded border border-[#262B36] bg-[#12151B] px-2.5 py-2 text-left transition-colors hover:border-[#E05263]/60"
                      >
                        <HeroAvatar hero={t.hero} size="sm" />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-display text-sm font-bold uppercase tracking-wide text-white">
                              {t.hero.name}
                            </span>
                            <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              TARGET_BADGE_STYLE[t.tone] || TARGET_BADGE_STYLE.info
                            }`}>
                              {t.label}
                            </span>
                          </div>
                          <p className="text-[11px] leading-snug text-[#9A9FA9]">{t.note}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Rencana Early / Mid / Late */}
              <div className="grid grid-cols-1 gap-2 px-3 py-3 sm:grid-cols-3">
                {gameplan.phases.map((p) => (
                  <div
                    key={p.id}
                    className="space-y-1.5 rounded border border-[#262B36] bg-[#12151B] p-2.5"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-display text-sm font-bold uppercase tracking-wide text-[#E2B455]">
                        {p.title}
                      </span>
                      <span className="text-[10px] font-semibold text-[#676E7D] tabular-nums">
                        {p.time}
                      </span>
                    </div>
                    <ul className="space-y-1 text-[11px] leading-relaxed text-[#C4CAD4]">
                      {p.points.map((pt) => (
                        <li key={pt} className="flex items-start gap-1.5">
                          <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#E2B455]" aria-hidden="true" />
                          <span>{pt}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>

              {/* Disiplin vs Musuh */}
              <div className="space-y-1.5 px-3 py-3">
                <span className="block text-[10px] font-bold uppercase tracking-wider text-[#9A9FA9]">
                  Disiplin &amp; Waspada
                </span>
                <ul className="space-y-1.5">
                  {gameplan.dosAndDonts.map((rule) => (
                    <li
                      key={rule.text}
                      className={`flex items-start gap-2 rounded border px-2.5 py-1.5 text-[11px] leading-snug ${
                        rule.type === 'dont'
                          ? 'border-[#4A262D] bg-[#1D1316] text-[#F4B4BC]'
                          : 'border-[#284D3D] bg-[#111D18] text-[#A8E3C6]'
                      }`}
                    >
                      {rule.type === 'dont' ? (
                        <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E05263]" aria-hidden="true" />
                      ) : (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#4CC38A]" aria-hidden="true" />
                      )}
                      <span>{rule.text}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Cheat-sheet Retribution & Catatan Patch 2.2.38 (ringkas collapsible) */}
              {gameplan.retributionRef?.length > 0 && (
                <details className="group bg-[#12151B] px-3 py-2 text-[10px] text-[#9A9FA9]">
                  <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-2 gap-y-1 font-semibold text-[#C4CAD4] hover:text-white">
                    <span className="font-display rounded bg-[#E2B455]/18 px-1.5 py-px text-[9px] font-bold uppercase tracking-wider text-[#F1D28A]">
                      Retri {gameplan.patchId}
                    </span>
                    <span className="tabular-nums">
                      {gameplan.retributionRef
                        .map((r) => `${r.minute}m=${r.damage}`)
                        .join(' · ')}
                    </span>
                    <span className="ml-auto text-[9px] text-[#676E7D] group-open:hidden">
                      + Makro
                    </span>
                    <span className="ml-auto hidden text-[9px] text-[#676E7D] group-open:inline">
                      − Tutup
                    </span>
                  </summary>
                  {gameplan.patchNotes?.length > 0 && (
                    <ul className="mt-2 space-y-1 border-t border-[#222731] pt-2 text-[10px] leading-snug text-[#9A9FA9]">
                      {gameplan.patchNotes.map((note) => (
                        <li key={note} className="flex items-start gap-1.5">
                          <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#E2B455]" aria-hidden="true" />
                          <span>{note}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </details>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  )
}
