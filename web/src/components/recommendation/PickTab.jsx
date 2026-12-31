import { Gem, Star, Swords, TriangleAlert } from 'lucide-react'
import { STANDARD_LANES, STANDARD_ROLES } from '../../lib/dataCache'
import { HeroAvatar } from '../HeroAvatar'
import { LaneIcon } from '../LaneIcon'
import { ROLE_META } from '../RoleMeta'
import { TierBadge } from '../TierBadge'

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

export function PickTab({
  pickResult,
  targetRole,
  onTargetRoleChange,
  targetLane,
  onTargetLaneChange,
  prioritizePool,
  onTogglePrioritizePool,
  showScoreHelp,
  onToggleScoreHelp,
  hasEmptyAllyPick,
  onQuickPick,
  onSelectHeroDetail,
}) {
  return (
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
                  onClick={() => onTargetRoleChange(role)}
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
            onClick={onTogglePrioritizePool}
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
                onClick={() => onTargetLaneChange(lane)}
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
            onClick={onToggleScoreHelp}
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
                onTargetRoleChange('ALL')
                onTargetLaneChange('ALL')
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
                    onClick={onToggleScoreHelp}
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
  )
}
