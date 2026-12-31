import { HeroAvatar } from '../HeroAvatar'
import { LaneIcon } from '../LaneIcon'

const DUEL_STATUS_STYLE = {
  advantage: 'border-[#284D3D] bg-[#111D18] text-[#8CD5B2]',
  even: 'border-[#2F3644] bg-[#161922] text-[#C4CAD4]',
  warning: 'border-[#562A32] bg-[#241316] text-[#F4A6AF]',
  pending: 'border-[#262B36] bg-[#12151B] text-[#8F96A3]',
}

export function DuelTab({
  laneDuels,
  onSelectHeroDetail,
  allyChoices = [],
  enemyChoices = [],
  hasOverrides = false,
  onOverrideLane = null,
  onResetOverrides = null,
}) {
  return (
    <div className="anim-tab divide-y divide-[#232732]">
      {hasOverrides && onResetOverrides && (
        <div className="flex items-center justify-between bg-[#12151B] px-3 py-1.5 text-[10px] text-[#F1D28A]">
          <span>Posisi lane disesuaikan manual</span>
          <button
            type="button"
            onClick={onResetOverrides}
            className="rounded border border-[#E2B455]/50 px-2 py-0.5 font-semibold hover:bg-[#E2B455] hover:text-[#0E1013]"
          >
            Reset Auto
          </button>
        </div>
      )}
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
          {onOverrideLane && (allyChoices.length > 1 || enemyChoices.length > 1) && (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[10px]">
              {allyChoices.length > 1 && (
                <select
                  aria-label={`Tukar hero Tim di ${d.lane}`}
                  value={d.ally?.slug || ''}
                  onChange={(e) => onOverrideLane('ally', d.lane, e.target.value)}
                  className="rounded border border-[#2A3950] bg-[#0E1013] px-1.5 py-0.5 text-[#9CC0F8]"
                >
                  <option value="">Tim: -</option>
                  {allyChoices.map((h) => (
                    <option key={h.slug} value={h.slug}>
                      Tim: {h.name}
                    </option>
                  ))}
                </select>
              )}
              {enemyChoices.length > 1 && (
                <select
                  aria-label={`Tukar hero Musuh di ${d.lane}`}
                  value={d.enemy?.slug || ''}
                  onChange={(e) => onOverrideLane('enemy', d.lane, e.target.value)}
                  className="rounded border border-[#4D2A30] bg-[#0E1013] px-1.5 py-0.5 text-[#F4A6AF]"
                >
                  <option value="">Musuh: -</option>
                  {enemyChoices.map((h) => (
                    <option key={h.slug} value={h.slug}>
                      Musuh: {h.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
