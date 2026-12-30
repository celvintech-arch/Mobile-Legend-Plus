import { useEffect, useMemo } from 'react'
import { TrendingUp, X } from 'lucide-react'
import { computeTeamPowerCurve } from '../lib/powerCurve'
import { formatTagLabel } from '../lib/tagLabels'
import { HeroAvatar } from './HeroAvatar'
import { TierBadge } from './TierBadge'

function StatCompareRow({ label, valA, valB, suffix = '', higherIsBetter = true }) {
  const aNum = valA != null && Number.isFinite(Number(valA)) ? Number(valA) : null
  const bNum = valB != null && Number.isFinite(Number(valB)) ? Number(valB) : null
  const aWins = aNum != null && bNum != null && (higherIsBetter ? aNum > bNum : aNum < bNum)
  const bWins = aNum != null && bNum != null && (higherIsBetter ? bNum > aNum : bNum < aNum)

  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 py-1.5 text-xs tabular-nums">
      <span className={`text-left font-bold ${aWins ? 'text-[#4D93F6]' : 'text-[#C4CAD4]'}`}>
        {aNum != null ? `${aNum.toFixed(label === 'Pick Rate' ? 2 : 1)}${suffix}` : '-'}
      </span>
      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#9A9FA9]">
        {label}
      </span>
      <span className={`text-right font-bold ${bWins ? 'text-[#E05263]' : 'text-[#C4CAD4]'}`}>
        {bNum != null ? `${bNum.toFixed(label === 'Pick Rate' ? 2 : 1)}${suffix}` : '-'}
      </span>
    </div>
  )
}

export function HeroCompareModal({
  heroA,
  heroB,
  heroes = [],
  heroStats = [],
  heroTags = [],
  statsByHeroId,
  rankTier = 'all',
  activeWindow = null,
  onClose,
}) {
  useEffect(() => {
    if (!heroA || !heroB) return
    function onKey(e) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [heroA, heroB, onClose])

  const curve = useMemo(() => {
    if (!heroA || !heroB) return null
    return computeTeamPowerCurve({
      heroes,
      heroStats,
      allyPickSlugs: [heroA.slug],
      enemyPickSlugs: [heroB.slug],
      rankTier,
      activeWindow,
    })
  }, [heroA, heroB, heroes, heroStats, rankTier, activeWindow])

  const tagsA = useMemo(
    () =>
      heroA
        ? heroTags
            .filter((t) => t.hero_id === heroA.id)
            .sort((a, b) => (Number(b.weight) || 1) - (Number(a.weight) || 1))
            .slice(0, 6)
        : [],
    [heroA, heroTags]
  )
  const tagsB = useMemo(
    () =>
      heroB
        ? heroTags
            .filter((t) => t.hero_id === heroB.id)
            .sort((a, b) => (Number(b.weight) || 1) - (Number(a.weight) || 1))
            .slice(0, 6)
        : [],
    [heroB, heroTags]
  )

  if (!heroA || !heroB) return null

  const statA = statsByHeroId?.get(heroA.id) || null
  const statB = statsByHeroId?.get(heroB.id) || null

  const svg = (() => {
    if (!curve?.ready) return null
    const W = 280
    const H = 82
    const padL = 26
    const padR = 10
    const padT = 8
    const padB = 18
    const innerW = W - padL - padR
    const innerH = H - padT - padB
    const vals = []
    for (const p of curve.points) {
      if (p.allyWr != null) vals.push(p.allyWr)
      if (p.enemyWr != null) vals.push(p.enemyWr)
    }
    const minY = Math.floor(Math.min(...vals, 48) - 0.8)
    const maxY = Math.ceil(Math.max(...vals, 52) + 0.8)
    const spanY = Math.max(2, maxY - minY)
    const xOf = (idx) => padL + (idx / Math.max(1, curve.points.length - 1)) * innerW
    const yOf = (val) => padT + (1 - (val - minY) / spanY) * innerH
    const aPts = curve.points.map((p, i) => (p.allyWr != null ? `${xOf(i).toFixed(1)},${yOf(p.allyWr).toFixed(1)}` : null)).filter(Boolean).join(' ')
    const bPts = curve.points.map((p, i) => (p.enemyWr != null ? `${xOf(i).toFixed(1)},${yOf(p.enemyWr).toFixed(1)}` : null)).filter(Boolean).join(' ')
    return { W, H, padL, padR, padT, innerH, minY, maxY, xOf, aPts, bPts }
  })()

  return (
    <div
      className="anim-overlay fixed inset-0 z-50 flex items-end justify-center bg-black/80 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="hero-compare-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="anim-sheet flex max-h-[88dvh] w-full flex-col rounded-t-lg border border-[#323846] bg-[#15181E] shadow-2xl sm:max-w-lg sm:rounded-lg">
        <div className="flex items-center justify-between gap-2 border-b border-[#262B36] bg-[#111318] px-4 py-3">
          <h2 id="hero-compare-title" className="font-display text-lg font-bold uppercase tracking-wide text-white">
            Bandingkan 2 Hero
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup perbandingan hero"
            className="press-tactile flex h-9 w-9 items-center justify-center rounded border border-[#2F3644] bg-[#1D212A] text-[#ECEEF2]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4 pb-safe">
          {/* Header VS */}
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-md border border-[#262B36] bg-[#12151B] p-3">
            <div className="flex min-w-0 items-center gap-2">
              <HeroAvatar hero={heroA} size="md" className="border-[#3360A8]" />
              <div className="min-w-0">
                <div className="flex items-center gap-1">
                  <span className="font-display truncate text-sm font-bold uppercase text-[#9CC0F8]">{heroA.name}</span>
                  <TierBadge stat={statA} className="h-4 min-w-4 px-1 text-[9px]" />
                </div>
                <p className="truncate text-[10px] text-[#9A9FA9]">{heroA.lanes?.[0]?.replace(' Lane', '') || '-'}</p>
              </div>
            </div>
            <span className="font-display px-1 text-xs font-bold tracking-widest text-[#8F96A3]">VS</span>
            <div className="flex min-w-0 flex-row-reverse items-center gap-2 text-right">
              <HeroAvatar hero={heroB} size="md" className="border-[#9E3644]" />
              <div className="min-w-0">
                <div className="flex items-center justify-end gap-1">
                  <TierBadge stat={statB} className="h-4 min-w-4 px-1 text-[9px]" />
                  <span className="font-display truncate text-sm font-bold uppercase text-[#F4A6AF]">{heroB.name}</span>
                </div>
                <p className="truncate text-[10px] text-[#9A9FA9]">{heroB.lanes?.[0]?.replace(' Lane', '') || '-'}</p>
              </div>
            </div>
          </div>

          {/* Stats Comparison */}
          <div className="divide-y divide-[#222731] rounded-md border border-[#262B36] bg-[#12151B] px-3 py-1">
            <StatCompareRow label="Win Rate" valA={statA?.win_rate} valB={statB?.win_rate} suffix="%" />
            <StatCompareRow label="Pick Rate" valA={statA?.pick_rate} valB={statB?.pick_rate} suffix="%" />
            <StatCompareRow label="Ban Rate" valA={statA?.ban_rate} valB={statB?.ban_rate} suffix="%" />
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 py-1.5 text-xs">
              <span className="capitalize font-semibold text-[#ECEEF2]">{heroA.power_spike || 'mid'}</span>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#9A9FA9]">Spike</span>
              <span className="text-right capitalize font-semibold text-[#ECEEF2]">{heroB.power_spike || 'mid'}</span>
            </div>
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 py-1.5 text-xs">
              <span className="capitalize font-semibold text-[#ECEEF2]">{heroA.damage_type || '-'}</span>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#9A9FA9]">Damage</span>
              <span className="text-right capitalize font-semibold text-[#ECEEF2]">{heroB.damage_type || '-'}</span>
            </div>
          </div>

          {/* Mini Power Curve */}
          {svg && (
            <div className="space-y-1.5 rounded-md border border-[#262B36] bg-[#12151B] p-2.5">
              <div className="flex items-center justify-between text-[10px]">
                <span className="inline-flex items-center gap-1 font-bold uppercase tracking-wider text-[#C4CAD4]">
                  <TrendingUp className="h-3 w-3 text-[#E2B455]" aria-hidden="true" />
                  <span>Kurva Durasi</span>
                </span>
                <span className="text-[#9A9FA9] uppercase">Data: {curve.curveSourceTier}</span>
              </div>
              <svg viewBox={`0 0 ${svg.W} ${svg.H}`} className="h-auto w-full rounded bg-[#0E1013]">
                <line x1={svg.padL} y1={svg.padT} x2={svg.W - svg.padR} y2={svg.padT} stroke="#232732" strokeWidth="0.75" />
                <line x1={svg.padL} y1={svg.padT + svg.innerH} x2={svg.W - svg.padR} y2={svg.padT + svg.innerH} stroke="#232732" strokeWidth="0.75" />
                <text x={svg.padL - 3} y={svg.padT + 3} textAnchor="end" fill="#8F96A3" fontSize="7.5">{svg.maxY}%</text>
                <text x={svg.padL - 3} y={svg.padT + svg.innerH + 2} textAnchor="end" fill="#8F96A3" fontSize="7.5">{svg.minY}%</text>
                <polyline fill="none" stroke="#4D93F6" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" points={svg.aPts} />
                <polyline fill="none" stroke="#E05263" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" points={svg.bPts} />
                {curve.points.map((p, idx) => (
                  <text key={p.label} x={svg.xOf(idx)} y={svg.H - 4} textAnchor="middle" fill="#8F96A3" fontSize="7.5">
                    {p.shortLabel}
                  </text>
                ))}
              </svg>
              <p className="text-[10px] font-semibold text-[#F1D28A]">{curve.timingVerdict}</p>
            </div>
          )}

          {/* Tag Mekanik (Human Labels) */}
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1.5 rounded-md border border-[#262B36] bg-[#12151B] p-2.5">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-[#9CC0F8]">
                {heroA.name}
              </span>
              <div className="flex flex-wrap gap-1">
                {tagsA.length > 0 ? tagsA.map((t) => (
                  <span key={t.tag} className="rounded bg-[#192334] px-1.5 py-0.5 text-[10px] text-[#DCEBFF]">
                    {formatTagLabel(t.tag)}
                  </span>
                )) : <span className="text-[10px] text-[#8F96A3]">-</span>}
              </div>
            </div>
            <div className="space-y-1.5 rounded-md border border-[#262B36] bg-[#12151B] p-2.5">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-[#F4A6AF]">
                {heroB.name}
              </span>
              <div className="flex flex-wrap gap-1">
                {tagsB.length > 0 ? tagsB.map((t) => (
                  <span key={t.tag} className="rounded bg-[#2A161A] px-1.5 py-0.5 text-[10px] text-[#FFD6DC]">
                    {formatTagLabel(t.tag)}
                  </span>
                )) : <span className="text-[10px] text-[#8F96A3]">-</span>}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
