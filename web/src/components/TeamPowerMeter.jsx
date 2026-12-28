import { useMemo, useState } from 'react'
import { AlertTriangle, X } from 'lucide-react'
import { computeDraftPrediction } from '../lib/scoring'

const METRICS = [
  { key: 'early', label: 'Early' },
  { key: 'late', label: 'Late' },
  { key: 'cc', label: 'CC' },
  { key: 'frontline', label: 'Frontline' },
  { key: 'sustain', label: 'Sustain' },
]

const GRADE_STYLE = {
  S: 'border-[#E2B455] bg-[#E2B455]/20 text-[#F1D28A]',
  A: 'border-[#4CC38A] bg-[#4CC38A]/15 text-[#7DE0AE]',
  B: 'border-[#4D93F6] bg-[#4D93F6]/15 text-[#9CC0F8]',
  C: 'border-[#E05263] bg-[#E05263]/15 text-[#F08A95]',
  '-': 'border-[#2F3644] bg-[#12151B] text-[#676E7D]',
}

const GAP_STYLE = {
  danger: 'border-[#562A32] bg-[#241316] text-[#F4A6AF]',
  warn: 'border-[#5B4922] bg-[#211A0E] text-[#E6C77A]',
  info: 'border-[#2D3D56] bg-[#131B26] text-[#A2C1F0]',
}

export function TeamPowerMeter({
  allyPickSlugs,
  enemyPickSlugs,
  heroes,
  heroTags,
  heroStats = [],
  heroMatchups = [],
  rankTier = 'all',
  activePatch = null,
}) {
  const [selectedGap, setSelectedGap] = useState(null)

  const prediction = useMemo(
    () =>
      computeDraftPrediction({
        allyPickSlugs,
        enemyPickSlugs,
        heroes,
        heroTags,
        heroStats,
        heroMatchups,
        rankTier,
        activePatch,
      }),
    [allyPickSlugs, enemyPickSlugs, heroes, heroTags, heroStats, heroMatchups, rankTier, activePatch]
  )

  if (!prediction.ready) return null

  const { allyProfile: ally, enemyProfile: enemy } = prediction

  function toggleGap(side, gap) {
    const key = `${side}:${gap.text}`
    setSelectedGap((prev) => (prev?.key === key ? null : { key, side, ...gap }))
  }

  return (
    <section
      aria-label="Prediksi Draft dan Perbandingan Kekuatan Tim"
      className="space-y-3 rounded-md border border-[#262B36] bg-[#15181E] p-3"
    >
      {/* Estimasi Keunggulan Draft & Grade S/A/B/C */}
      <div className="space-y-1.5 border-b border-[#232732] pb-2.5">
        <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
          <div className="flex items-center gap-1.5">
            <span
              key={`bg-${prediction.blueGrade}`}
              className={`font-display anim-grade-pop inline-flex h-6 w-6 items-center justify-center rounded border text-xs font-bold ${GRADE_STYLE[prediction.blueGrade] || GRADE_STYLE['-']}`}
              title={ally.count > 0 ? `Skor Tim Biru: ${prediction.blueScore}` : 'Belum ada pick tim'}
            >
              {prediction.blueGrade}
            </span>
            <span className="font-display text-sm font-bold text-[#4D93F6]">{prediction.bluePct}%</span>
          </div>

          <span className="text-center text-[10px] font-bold uppercase tracking-wider text-[#C4CAD4]">
            {prediction.advantageLabel}
          </span>

          <div className="flex items-center gap-1.5">
            <span className="font-display text-sm font-bold text-[#E05263]">{prediction.redPct}%</span>
            <span
              key={`rg-${prediction.redGrade}`}
              className={`font-display anim-grade-pop inline-flex h-6 w-6 items-center justify-center rounded border text-xs font-bold ${GRADE_STYLE[prediction.redGrade] || GRADE_STYLE['-']}`}
              title={enemy.count > 0 ? `Skor Tim Merah: ${prediction.redScore}` : 'Belum ada pick musuh'}
            >
              {prediction.redGrade}
            </span>
          </div>
        </div>

        <div
          className="flex h-2 w-full overflow-hidden rounded-sm bg-[#232732]"
          role="img"
          aria-label={`Estimasi draft: Tim Biru ${prediction.bluePct} persen, Musuh Merah ${prediction.redPct} persen`}
        >
          <div
            className="meter-bar h-full bg-[#4D93F6]"
            style={{ width: `${prediction.bluePct}%` }}
          />
          <div className="h-full w-[2px] shrink-0 bg-[#0E1013]" />
          <div
            className="meter-bar h-full bg-[#E05263]"
            style={{ width: `${prediction.redPct}%` }}
          />
        </div>
        <p className="text-center text-[10px] text-[#676E7D]">
          Estimasi berbasis statistik WR, counter, synergy &amp; komposisi (bukan jaminan menang)
        </p>
      </div>

      {/* Power Meter Header + Bars */}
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
              <div className="flex items-center gap-1.5">
                <span className={`w-6 text-left font-bold ${av > ev ? 'text-[#4D93F6]' : 'text-[#9A9FA9]'}`}>
                  {av}
                </span>
                <div className="flex h-2 flex-1 justify-end overflow-hidden rounded-sm bg-[#232732]">
                  <div
                    className={`meter-bar h-full ${av >= ev ? 'bg-[#4D93F6]' : 'bg-[#314E7A]'}`}
                    style={{ width: `${av}%` }}
                  />
                </div>
              </div>

              <span className="text-center font-semibold uppercase tracking-wide text-[#C4CAD4]">
                {m.label}
              </span>

              <div className="flex items-center gap-1.5">
                <div className="flex h-2 flex-1 overflow-hidden rounded-sm bg-[#232732]">
                  <div
                    className={`meter-bar h-full ${ev >= av ? 'bg-[#E05263]' : 'bg-[#6F2D37]'}`}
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

      {/* Checklist Kekurangan Komposisi Tim (Tap-to-Expand untuk HP) */}
      {(prediction.blueGaps.length > 0 || prediction.redGaps.length > 0 || ally.count >= 2 || enemy.count >= 2) && (
        <div className="space-y-2 border-t border-[#232732] pt-2.5">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="space-y-1.5">
              <span className="block text-[9px] font-bold uppercase tracking-wider text-[#4D93F6] tabular-nums">
                Celah Tim Kamu{prediction.blueGaps.length > 0 ? ` (${prediction.blueGaps.length})` : ''}
              </span>
              {prediction.blueGaps.length > 0 ? (
                <div className="flex flex-wrap gap-1">
                  {prediction.blueGaps.map((g) => {
                    const active = selectedGap?.key === `blue:${g.text}`
                    return (
                      <button
                        key={`bg-${g.text}`}
                        type="button"
                        aria-expanded={active}
                        onClick={() => toggleGap('blue', g)}
                        title={g.tip || g.text}
                        className={`press-tactile inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                          GAP_STYLE[g.tone] || GAP_STYLE.warn
                        } ${active ? 'ring-1 ring-[#E2B455]' : ''}`}
                      >
                        <AlertTriangle className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                        {g.text}
                      </button>
                    )
                  })}
                </div>
              ) : (
                <span className="text-[10px] text-[#4CC38A]">
                  {ally.count > 0 ? 'Komposisi seimbang' : 'Menunggu pick'}
                </span>
              )}
            </div>

            <div className="space-y-1.5 sm:text-right">
              <span className="block text-[9px] font-bold uppercase tracking-wider text-[#E05263] tabular-nums">
                Celah Musuh{prediction.redGaps.length > 0 ? ` (${prediction.redGaps.length})` : ''}
              </span>
              {prediction.redGaps.length > 0 ? (
                <div className="flex flex-wrap gap-1 sm:justify-end">
                  {prediction.redGaps.map((g) => {
                    const active = selectedGap?.key === `red:${g.text}`
                    return (
                      <button
                        key={`rg-${g.text}`}
                        type="button"
                        aria-expanded={active}
                        onClick={() => toggleGap('red', g)}
                        title={g.tip || g.text}
                        className={`press-tactile inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                          GAP_STYLE[g.tone] || GAP_STYLE.warn
                        } ${active ? 'ring-1 ring-[#E2B455]' : ''}`}
                      >
                        <AlertTriangle className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                        {g.text}
                      </button>
                    )
                  })}
                </div>
              ) : (
                <span className="text-[10px] text-[#9A9FA9]">
                  {enemy.count > 0 ? 'Komposisi rapi' : 'Menunggu pick'}
                </span>
              )}
            </div>
          </div>

          {selectedGap && (
            <div
              role="note"
              className="anim-row-in flex items-start justify-between gap-2 rounded border border-[#2F3644] bg-[#111318] px-2.5 py-2 text-[11px] leading-snug text-[#ECEEF2]"
            >
              <div>
                <span className={`font-bold ${selectedGap.side === 'blue' ? 'text-[#4D93F6]' : 'text-[#E05263]'}`}>
                  {selectedGap.side === 'blue' ? 'Tim Kamu' : 'Musuh'} · {selectedGap.text}:
                </span>{' '}
                <span className="text-[#C4CAD4]">{selectedGap.tip}</span>
              </div>
              <button
                type="button"
                aria-label="Tutup saran celah"
                onClick={() => setSelectedGap(null)}
                className="flex h-5 w-5 shrink-0 items-center justify-center text-[#9A9FA9] hover:text-white"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
