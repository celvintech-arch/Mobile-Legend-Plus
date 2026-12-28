import { useMemo } from 'react'
import { computeTeamProfile } from '../lib/scoring'

const METRICS = [
  { key: 'early', label: 'Early' },
  { key: 'late', label: 'Late' },
  { key: 'cc', label: 'CC' },
  { key: 'frontline', label: 'Frontline' },
  { key: 'sustain', label: 'Sustain' },
]

export function TeamPowerMeter({ allyPickSlugs, enemyPickSlugs, heroes, heroTags }) {
  const ally = useMemo(
    () => computeTeamProfile({ heroSlugs: allyPickSlugs, heroes, heroTags }),
    [allyPickSlugs, heroes, heroTags]
  )
  const enemy = useMemo(
    () => computeTeamProfile({ heroSlugs: enemyPickSlugs, heroes, heroTags }),
    [enemyPickSlugs, heroes, heroTags]
  )

  if (ally.count === 0 && enemy.count === 0) return null

  return (
    <section
      aria-label="Perbandingan Kekuatan Tim"
      className="space-y-2.5 rounded-md border border-[#262B36] bg-[#15181E] p-3"
    >
      <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider">
        <span className="text-[#4D93F6] tabular-nums">
          Tim · {ally.count > 0 ? `M${ally.magicPct}% / P${ally.physicalPct}%` : '-'}
        </span>
        <span className="font-display text-xs tracking-widest text-[#9A9FA9]">Power Meter</span>
        <span className="text-[#E05263] tabular-nums">
          {enemy.count > 0 ? `M${enemy.magicPct}% / P${enemy.physicalPct}%` : '-'} · Musuh
        </span>
      </div>

      <div className="space-y-1.5">
        {METRICS.map((m) => {
          const av = ally[m.key]
          const ev = enemy[m.key]
          return (
            <div key={m.key} className="grid grid-cols-[1fr_64px_1fr] items-center gap-2 text-[10px] tabular-nums">
              {/* Blue bar grows right-to-left */}
              <div className="flex items-center gap-1.5">
                <span className={`w-6 text-left font-bold ${av > ev ? 'text-[#4D93F6]' : 'text-[#9A9FA9]'}`}>
                  {av}
                </span>
                <div className="flex h-2 flex-1 justify-end overflow-hidden rounded-sm bg-[#232732]">
                  <div
                    className={`h-full transition-all duration-300 ${av >= ev ? 'bg-[#4D93F6]' : 'bg-[#314E7A]'}`}
                    style={{ width: `${av}%` }}
                  />
                </div>
              </div>

              <span className="text-center font-semibold uppercase tracking-wide text-[#C4CAD4]">
                {m.label}
              </span>

              {/* Red bar grows left-to-right */}
              <div className="flex items-center gap-1.5">
                <div className="flex h-2 flex-1 overflow-hidden rounded-sm bg-[#232732]">
                  <div
                    className={`h-full transition-all duration-300 ${ev >= av ? 'bg-[#E05263]' : 'bg-[#6F2D37]'}`}
                    style={{ width: `${ev}%` }}
                  />
                </div>
                <span className={`w-6 text-right font-bold ${ev > av ? 'text-[#E05263]' : 'text-[#9A9FA9]'}`}>
                  {ev}
                </span>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
