import { Ban, Star, Zap } from 'lucide-react'
import { STANDARD_ROLES } from '../../lib/dataCache'
import { HeroAvatar } from '../HeroAvatar'
import { ROLE_META } from '../RoleMeta'
import { TierBadge } from '../TierBadge'

export function BanTab({
  banRecommendations,
  targetRole,
  onTargetRoleChange,
  prioritizePool,
  onTogglePrioritizePool,
  showScoreHelp,
  onToggleScoreHelp,
  hasEmptyAllyBan,
  onQuickBan,
  onSelectHeroDetail,
}) {
  return (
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
                onClick={() => onTargetRoleChange(role)}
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
          onClick={onTogglePrioritizePool}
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
            onClick={onToggleScoreHelp}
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
          {banRecommendations.map((item, idx) => (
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
                  onClick={onToggleScoreHelp}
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
          ))}
        </ul>
      )}
    </div>
  )
}
