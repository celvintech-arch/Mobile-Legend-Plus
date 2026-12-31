import { useMemo, useState } from 'react'
import { AlertTriangle, TrendingUp, X } from 'lucide-react'
import { computeDraftPrediction } from '../lib/scoring'
import { computeTeamPowerCurve } from '../lib/powerCurve'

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
  prediction: externalPrediction = null,
}) {
  const [selectedGap, setSelectedGap] = useState(null)
  const [activeCurveIdx, setActiveCurveIdx] = useState(null)

  const computedPrediction = useMemo(
    () =>
      externalPrediction ||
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
    [externalPrediction, allyPickSlugs, enemyPickSlugs, heroes, heroTags, heroStats, heroMatchups, rankTier, activePatch]
  )
  const prediction = computedPrediction

  const powerCurve = useMemo(
    () =>
      computeTeamPowerCurve({
        heroes,
        heroStats,
        allyPickSlugs,
        enemyPickSlugs,
        rankTier,
        activeWindow: activePatch?.active_window || null,
      }),
    [heroes, heroStats, allyPickSlugs, enemyPickSlugs, rankTier, activePatch]
  )

  if (!prediction.ready) return null

  const { allyProfile: ally, enemyProfile: enemy } = prediction

  const curveGeometry = (() => {
    if (!powerCurve.ready) return null
    const W = 280
    const H = 86
    const padL = 26
    const padR = 10
    const padT = 10
    const padB = 18
    const innerW = W - padL - padR
    const innerH = H - padT - padB

    const values = []
    for (const p of powerCurve.points) {
      if (p.allyWr != null) values.push(p.allyWr)
      if (p.enemyWr != null) values.push(p.enemyWr)
    }
    const rawMin = Math.min(...values, 48.5)
    const rawMax = Math.max(...values, 51.5)
    const minY = Math.floor(rawMin - 0.8)
    const maxY = Math.ceil(rawMax + 0.8)
    const spanY = Math.max(2, maxY - minY)

    const xOf = (idx) => padL + (idx / Math.max(1, powerCurve.points.length - 1)) * innerW
    const yOf = (val) => padT + (1 - (val - minY) / spanY) * innerH

    const allyPts = powerCurve.points
      .map((p, idx) => (p.allyWr != null ? `${xOf(idx).toFixed(1)},${yOf(p.allyWr).toFixed(1)}` : null))
      .filter(Boolean)
      .join(' ')
    const enemyPts = powerCurve.points
      .map((p, idx) => (p.enemyWr != null ? `${xOf(idx).toFixed(1)},${yOf(p.enemyWr).toFixed(1)}` : null))
      .filter(Boolean)
      .join(' ')

    const midY = yOf(50)
    const showMid = midY >= padT && midY <= padT + innerH

    return { W, H, padL, padR, padT, padB, innerW, innerH, minY, maxY, xOf, yOf, allyPts, enemyPts, midY, showMid }
  })()

  const focusedPoint =
    powerCurve.ready && activeCurveIdx != null
      ? powerCurve.points[activeCurveIdx]
      : powerCurve.peakAllyAdvantage && Math.abs(powerCurve.peakAllyAdvantage.diff) >= Math.abs(powerCurve.peakEnemyAdvantage?.diff || 0)
        ? powerCurve.peakAllyAdvantage
        : powerCurve.peakEnemyAdvantage

  function toggleGap(side, gap) {
    const key = `${side}:${gap.text}`
    setSelectedGap((prev) => (prev?.key === key ? null : { key, side, ...gap }))
  }

  return (
    <section
      aria-label="Prediksi Draft dan Perbandingan Kekuatan Tim"
      className="space-y-3 rounded-md bg-[#15181E] p-3"
    >
      {/* Estimasi Keunggulan Draft & Grade S/A/B/C */}
      <div className="space-y-1.5 border-b border-[#232732] pb-2.5">
        <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
          <div className="flex items-center gap-1.5">
            <span
              key={`bg-${prediction.blueGrade}`}
              className={`font-display anim-grade-pop inline-flex h-6 w-6 items-center justify-center rounded border text-xs font-bold ${GRADE_STYLE[prediction.blueGrade] || GRADE_STYLE['-']}`}
              title={ally.count > 0 ? `Skor Tim: ${prediction.blueScore}` : 'Belum ada pick tim'}
            >
              {prediction.blueGrade}
            </span>
            <span className="font-display text-sm font-bold text-[#4D93F6]">{prediction.bluePct}%</span>
          </div>

          <div className="text-center">
            <span className="block text-[9px] font-semibold uppercase tracking-wider text-[#9A9FA9]">
              Est. Keunggulan Draft
            </span>
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#ECEEF2]">
              {prediction.advantageLabel}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="font-display text-sm font-bold text-[#E05263]">{prediction.redPct}%</span>
            <span
              key={`rg-${prediction.redGrade}`}
              className={`font-display anim-grade-pop inline-flex h-6 w-6 items-center justify-center rounded border text-xs font-bold ${GRADE_STYLE[prediction.redGrade] || GRADE_STYLE['-']}`}
              title={enemy.count > 0 ? `Skor Musuh: ${prediction.redScore}` : 'Belum ada pick musuh'}
            >
              {prediction.redGrade}
            </span>
          </div>
        </div>

        <div
          className="flex h-2 w-full overflow-hidden rounded-sm bg-[#232732]"
          role="img"
          aria-label={`Estimasi draft: Tim ${prediction.bluePct} persen, Musuh ${prediction.redPct} persen`}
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
        {prediction.blueBreakdown && prediction.redBreakdown && ally.count > 0 && enemy.count > 0 && (
          <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5 text-[10px] text-[#A5ACB8] tabular-nums">
            <span>
              Komposisi{' '}
              <strong className="text-[#9CC0F8]">{prediction.blueBreakdown.balance}</strong>
              <span className="text-[#6F7685]">/</span>
              <strong className="text-[#F4A6AF]">{prediction.redBreakdown.balance}</strong>
            </span>
            <span className="text-[#4E5564]">·</span>
            <span>
              Counter{' '}
              <strong className="text-[#9CC0F8]">{prediction.blueBreakdown.counter}</strong>
              <span className="text-[#6F7685]">/</span>
              <strong className="text-[#F4A6AF]">{prediction.redBreakdown.counter}</strong>
            </span>
            <span className="text-[#4E5564]">·</span>
            <span>
              Sinergi{' '}
              <strong className="text-[#9CC0F8]">{prediction.blueBreakdown.synergy}</strong>
              <span className="text-[#6F7685]">/</span>
              <strong className="text-[#F4A6AF]">{prediction.redBreakdown.synergy}</strong>
            </span>
            <span className="text-[#4E5564]">·</span>
            <span>
              Meta{' '}
              <strong className="text-[#9CC0F8]">{prediction.blueBreakdown.meta}</strong>
              <span className="text-[#6F7685]">/</span>
              <strong className="text-[#F4A6AF]">{prediction.redBreakdown.meta}</strong>
            </span>
          </div>
        )}
        <p className="text-center text-[10px] text-[#8F96A3]">
          Skor draft dihitung dari statistik WR, counter, sinergi &amp; komposisi (bukan jaminan menang)
        </p>
      </div>

      {/* Power Meter Header + Bars */}
      <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] font-bold uppercase tracking-wider">
        <span className="text-[#4D93F6] tabular-nums">
          Tim · {ally.count > 0 ? `Magic ${ally.magicPct}% • Phys ${ally.physicalPct}%` : '-'}
        </span>
        <span className="font-display text-xs tracking-widest text-[#A5ACB8]">Power Meter</span>
        <span className="text-[#E05263] tabular-nums">
          {enemy.count > 0 ? `Magic ${enemy.magicPct}% • Phys ${enemy.physicalPct}%` : '-'} · Musuh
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
      {/* Mini Inline SVG Power Curve (Tim vs Musuh, 10m–20+m) */}
      {curveGeometry && (
        <div className="space-y-1.5 border-t border-[#232732] pt-2.5">
          <div className="flex flex-wrap items-center justify-between gap-1 text-[10px]">
            <span className="inline-flex items-center gap-1 font-bold uppercase tracking-wider text-[#C4CAD4]">
              <TrendingUp className="h-3 w-3 text-[#E2B455]" aria-hidden="true" />
              <span>Kurva Durasi</span>
            </span>
            <div className="flex items-center gap-1.5 tabular-nums">
              {powerCurve.isFallbackTier && (
                <span className="rounded bg-[#262B36] px-1 py-px text-[9px] font-semibold uppercase text-[#9A9FA9]">
                  Data: {powerCurve.curveSourceTier}
                </span>
              )}
              <span className="inline-flex items-center gap-1 text-[9px] font-semibold text-[#4D93F6]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#4D93F6]" aria-hidden="true" />
                Tim
              </span>
              <span className="inline-flex items-center gap-1 text-[9px] font-semibold text-[#E05263]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#E05263]" aria-hidden="true" />
                Musuh
              </span>
            </div>
          </div>

          <svg
            viewBox={`0 0 ${curveGeometry.W} ${curveGeometry.H}`}
            className="h-auto w-full select-none overflow-visible rounded bg-[#111318]"
            role="img"
            aria-label={`Kurva win rate berdasarkan durasi: ${powerCurve.timingVerdict}`}
            onMouseLeave={() => setActiveCurveIdx(null)}
          >
            {/* Grid garis atas, 50%, bawah */}
            <line
              x1={curveGeometry.padL}
              y1={curveGeometry.padT}
              x2={curveGeometry.W - curveGeometry.padR}
              y2={curveGeometry.padT}
              stroke="#232732"
              strokeWidth="0.75"
            />
            {curveGeometry.showMid && (
              <line
                x1={curveGeometry.padL}
                y1={curveGeometry.midY}
                x2={curveGeometry.W - curveGeometry.padR}
                y2={curveGeometry.midY}
                stroke="#3A4252"
                strokeDasharray="3 3"
                strokeWidth="0.8"
              />
            )}
            <line
              x1={curveGeometry.padL}
              y1={curveGeometry.padT + curveGeometry.innerH}
              x2={curveGeometry.W - curveGeometry.padR}
              y2={curveGeometry.padT + curveGeometry.innerH}
              stroke="#232732"
              strokeWidth="0.75"
            />

            {/* Label sumbu Y */}
            <text x={curveGeometry.padL - 3} y={curveGeometry.padT + 3} textAnchor="end" fill="#676E7D" fontSize="7.5">
              {curveGeometry.maxY}%
            </text>
            <text x={curveGeometry.padL - 3} y={curveGeometry.padT + curveGeometry.innerH + 2} textAnchor="end" fill="#676E7D" fontSize="7.5">
              {curveGeometry.minY}%
            </text>

            {/* Garis kurva Tim & Musuh */}
            <polyline fill="none" stroke="#4D93F6" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" points={curveGeometry.allyPts} />
            <polyline fill="none" stroke="#E05263" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" points={curveGeometry.enemyPts} />

            {/* Titik interaktif + label menit */}
            {powerCurve.points.map((p, idx) => {
              const cx = curveGeometry.xOf(idx)
              const isActive = activeCurveIdx === idx || (activeCurveIdx == null && focusedPoint?.min === p.min)
              return (
                <g
                  key={p.label}
                  className="cursor-pointer"
                  onMouseEnter={() => setActiveCurveIdx(idx)}
                  onClick={() => setActiveCurveIdx(idx === activeCurveIdx ? null : idx)}
                >
                  <rect
                    x={cx - 16}
                    y={0}
                    width={32}
                    height={curveGeometry.H}
                    fill="transparent"
                  />
                  {isActive && (
                    <line x1={cx} y1={curveGeometry.padT} x2={cx} y2={curveGeometry.padT + curveGeometry.innerH} stroke="#E2B455" strokeWidth="0.8" strokeOpacity="0.6" />
                  )}
                  {p.allyWr != null && (
                    <circle cx={cx} cy={curveGeometry.yOf(p.allyWr)} r={isActive ? 3.4 : 2.1} fill="#4D93F6" stroke="#111318" strokeWidth="1" />
                  )}
                  {p.enemyWr != null && (
                    <circle cx={cx} cy={curveGeometry.yOf(p.enemyWr)} r={isActive ? 3.4 : 2.1} fill="#E05263" stroke="#111318" strokeWidth="1" />
                  )}
                  <text
                    x={cx}
                    y={curveGeometry.H - 4}
                    textAnchor="middle"
                    fill={isActive ? '#F1D28A' : '#676E7D'}
                    fontSize="7.5"
                    fontWeight={isActive ? '700' : '500'}
                  >
                    {p.shortLabel}
                  </text>
                </g>
              )
            })}
          </svg>

          <div className="flex flex-wrap items-center justify-between gap-1 text-[10px]">
            <span className="font-semibold text-[#F1D28A]">{powerCurve.timingVerdict}</span>
            {focusedPoint && focusedPoint.allyWr != null && focusedPoint.enemyWr != null && (
              <span className="text-[#9A9FA9] tabular-nums">
                {focusedPoint.label}:{' '}
                <strong className="text-[#4D93F6]">{focusedPoint.allyWr.toFixed(1)}%</strong>
                {' vs '}
                <strong className="text-[#E05263]">{focusedPoint.enemyWr.toFixed(1)}%</strong>
                {' '}
                <span className={focusedPoint.diff >= 0 ? 'text-[#4CC38A]' : 'text-[#F4A6AF]'}>
                  ({focusedPoint.diff >= 0 ? '+' : ''}{focusedPoint.diff.toFixed(1)}%)
                </span>
              </span>
            )}
          </div>
          <p className="text-[9px] leading-snug text-[#8F96A3]">
            Berdasarkan WR menit akhir pertandingan — dapat dipengaruhi bias snowball / durasi end cepat.
          </p>
        </div>
      )}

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
