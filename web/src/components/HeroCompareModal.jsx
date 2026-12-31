import { useEffect, useMemo, useRef, useState } from 'react'
import { TrendingUp, X } from 'lucide-react'
import { getHeroBaseBuildAdvice } from '../lib/adaptiveBuild'
import { summarizeHeroCurve } from '../lib/powerCurve'
import { formatTagLabel } from '../lib/tagLabels'
import { useModalFocusTrap } from '../lib/useModalFocusTrap'
import { HeroAvatar } from './HeroAvatar'
import { ItemBadge } from './ItemBadge'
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

function getHeroTopMatchups(heroId, heroMatchups, heroesById, rankTier) {
  if (!heroId || !heroMatchups?.length) return { counters: [], synergies: [] }
  const rankPrio = (m) => {
    const mTier = String(m.rank_tier || 'all').toLowerCase()
    const tierBonus = mTier === rankTier ? 0.3 : mTier === 'mythic' ? 0.2 : mTier === 'all' ? 0.1 : 0
    return (m.source === 'manual' ? 4 : m.source === 'hybrid' ? 3 : 1) + tierBonus
  }
  const dedup = (rows, getOtherId) => {
    const best = new Map()
    for (const m of rows) {
      const oid = getOtherId(m)
      const prev = best.get(oid)
      if (!prev || rankPrio(m) > rankPrio(prev)) best.set(oid, m)
    }
    return [...best.values()]
  }
  const counters = dedup(
    heroMatchups.filter((m) => m.relation_type === 'counter' && m.hero_id === heroId && Number(m.delta_score) > 0),
    (m) => m.target_hero_id
  )
    .sort((a, b) => Number(b.delta_score) - Number(a.delta_score))
    .slice(0, 3)
    .map((m) => ({ ...m, other: heroesById?.get(m.target_hero_id) }))
    .filter((m) => m.other)

  const synergies = dedup(
    heroMatchups.filter((m) => m.relation_type === 'synergy' && (m.hero_id === heroId || m.target_hero_id === heroId)),
    (m) => (m.hero_id === heroId ? m.target_hero_id : m.hero_id)
  )
    .sort((a, b) => Number(b.delta_score) - Number(a.delta_score))
    .slice(0, 3)
    .map((m) => ({ ...m, other: heroesById?.get(m.hero_id === heroId ? m.target_hero_id : m.hero_id) }))
    .filter((m) => m.other)

  return { counters, synergies }
}

function formatLaneChip(laneKey) {
  if (laneKey === 'exp') return 'EXP'
  return laneKey ? laneKey.charAt(0).toUpperCase() + laneKey.slice(1) : ''
}

export function HeroCompareModal({
  heroA,
  heroB,
  heroes = [],
  heroesById = null,
  heroStats = [],
  heroTags = [],
  heroMatchups = [],
  items = [],
  statsByHeroId,
  rankTier = 'all',
  activeWindow = null,
  onClose,
}) {
  const modalRef = useRef(null)
  const [curveLaneA, setCurveLaneA] = useState(null)
  const [curveLaneB, setCurveLaneB] = useState(null)

  useModalFocusTrap(Boolean(heroA && heroB), modalRef)

  useEffect(() => {
    setCurveLaneA(null)
  }, [heroA?.id])

  useEffect(() => {
    setCurveLaneB(null)
  }, [heroB?.id])

  useEffect(() => {
    if (!heroA || !heroB) return
    function onKey(e) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [heroA, heroB, onClose])

  const lookupById = useMemo(
    () => heroesById || new Map(heroes.map((h) => [h.id, h])),
    [heroesById, heroes]
  )

  const curveA = useMemo(
    () => (heroA ? summarizeHeroCurve(heroA.id, heroStats, rankTier, activeWindow, curveLaneA) : null),
    [heroA, heroStats, rankTier, activeWindow, curveLaneA]
  )
  const curveB = useMemo(
    () => (heroB ? summarizeHeroCurve(heroB.id, heroStats, rankTier, activeWindow, curveLaneB) : null),
    [heroB, heroStats, rankTier, activeWindow, curveLaneB]
  )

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

  const baseBuildA = useMemo(
    () => (heroA && items.length > 0 ? getHeroBaseBuildAdvice({ hero: heroA, items }) : null),
    [heroA, items]
  )
  const baseBuildB = useMemo(
    () => (heroB && items.length > 0 ? getHeroBaseBuildAdvice({ hero: heroB, items }) : null),
    [heroB, items]
  )

  const matchupsA = useMemo(
    () => getHeroTopMatchups(heroA?.id, heroMatchups, lookupById, rankTier),
    [heroA?.id, heroMatchups, lookupById, rankTier]
  )
  const matchupsB = useMemo(
    () => getHeroTopMatchups(heroB?.id, heroMatchups, lookupById, rankTier),
    [heroB?.id, heroMatchups, lookupById, rankTier]
  )

  if (!heroA || !heroB) return null

  const statA = statsByHeroId?.get(heroA.id) || null
  const statB = statsByHeroId?.get(heroB.id) || null

  const svg = (() => {
    const ptsA = curveA?.points || []
    const ptsB = curveB?.points || []
    const basePts = ptsA.length >= ptsB.length ? ptsA : ptsB
    if (basePts.length < 2) return null
    const vals = []
    for (const p of ptsA) if (p.wr != null) vals.push(p.wr)
    for (const p of ptsB) if (p.wr != null) vals.push(p.wr)
    if (vals.length < 2) return null
    const W = 280
    const H = 84
    const padL = 26
    const padR = 10
    const padT = 8
    const padB = 18
    const innerW = W - padL - padR
    const innerH = H - padT - padB
    const minY = Math.floor(Math.min(...vals, 48) - 0.8)
    const maxY = Math.ceil(Math.max(...vals, 52) + 0.8)
    const spanY = Math.max(2, maxY - minY)
    const xOf = (idx) => padL + (idx / Math.max(1, basePts.length - 1)) * innerW
    const yOf = (val) => padT + (1 - (val - minY) / spanY) * innerH
    const aPts = ptsA.map((p, i) => (p.wr != null ? `${xOf(i).toFixed(1)},${yOf(p.wr).toFixed(1)}` : null)).filter(Boolean).join(' ')
    const bPts = ptsB.map((p, i) => (p.wr != null ? `${xOf(i).toFixed(1)},${yOf(p.wr).toFixed(1)}` : null)).filter(Boolean).join(' ')
    const midY = yOf(50)
    return { W, H, padL, padR, padT, innerH, minY, maxY, xOf, aPts, bPts, basePts, midY, showMid: midY >= padT && midY <= padT + innerH }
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
      <div
        ref={modalRef}
        className="anim-sheet flex max-h-[90dvh] w-full flex-col rounded-t-lg border border-[#323846] bg-[#15181E] shadow-2xl sm:max-w-xl sm:rounded-lg"
      >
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

          {/* Multi-Lane Power Curve */}
          {svg && (
            <div className="space-y-1.5 rounded-md border border-[#262B36] bg-[#12151B] p-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                <span className="inline-flex items-center gap-1 font-bold uppercase tracking-wider text-[#C4CAD4]">
                  <TrendingUp className="h-3 w-3 text-[#E2B455]" aria-hidden="true" />
                  <span>Kurva Durasi</span>
                </span>
                <span className="text-[#9A9FA9] uppercase">Data: {curveA?.tier || curveB?.tier}</span>
              </div>

              {(curveA?.availableLanes?.length >= 2 || curveB?.availableLanes?.length >= 2) && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                  <div className="flex items-center gap-1">
                    {curveA?.availableLanes?.length >= 2 && (
                      <div className="inline-flex overflow-hidden rounded border border-[#3360A8]/60 bg-[#0E1013]">
                        {curveA.availableLanes.map((lk) => (
                          <button
                            key={`la-${lk}`}
                            type="button"
                            onClick={() => setCurveLaneA(lk)}
                            className={`px-1.5 py-0.5 text-[9px] font-semibold ${
                              curveA.selectedLane === lk ? 'bg-[#4D93F6] text-[#0B111B]' : 'text-[#9CC0F8] hover:text-white'
                            }`}
                          >
                            {formatLaneChip(lk)}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    {curveB?.availableLanes?.length >= 2 && (
                      <div className="inline-flex overflow-hidden rounded border border-[#9E3644]/60 bg-[#0E1013]">
                        {curveB.availableLanes.map((lk) => (
                          <button
                            key={`lb-${lk}`}
                            type="button"
                            onClick={() => setCurveLaneB(lk)}
                            className={`px-1.5 py-0.5 text-[9px] font-semibold ${
                              curveB.selectedLane === lk ? 'bg-[#E05263] text-white' : 'text-[#F4A6AF] hover:text-white'
                            }`}
                          >
                            {formatLaneChip(lk)}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              <svg viewBox={`0 0 ${svg.W} ${svg.H}`} className="h-auto w-full rounded bg-[#0E1013]">
                <line x1={svg.padL} y1={svg.padT} x2={svg.W - svg.padR} y2={svg.padT} stroke="#232732" strokeWidth="0.75" />
                {svg.showMid && (
                  <line x1={svg.padL} y1={svg.midY} x2={svg.W - svg.padR} y2={svg.midY} stroke="#3A4252" strokeDasharray="3 3" strokeWidth="0.75" />
                )}
                <line x1={svg.padL} y1={svg.padT + svg.innerH} x2={svg.W - svg.padR} y2={svg.padT + svg.innerH} stroke="#232732" strokeWidth="0.75" />
                <text x={svg.padL - 3} y={svg.padT + 3} textAnchor="end" fill="#8F96A3" fontSize="7.5">{svg.maxY}%</text>
                <text x={svg.padL - 3} y={svg.padT + svg.innerH + 2} textAnchor="end" fill="#8F96A3" fontSize="7.5">{svg.minY}%</text>
                {svg.aPts && <polyline fill="none" stroke="#4D93F6" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" points={svg.aPts} />}
                {svg.bPts && <polyline fill="none" stroke="#E05263" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" points={svg.bPts} />}
                {svg.basePts.map((p, idx) => (
                  <text key={p.label} x={svg.xOf(idx)} y={svg.H - 4} textAnchor="middle" fill="#8F96A3" fontSize="7.5">
                    {p.shortLabel}
                  </text>
                ))}
              </svg>
              <div className="flex flex-wrap items-center justify-between gap-1 text-[9px] tabular-nums">
                <span className="text-[#9CC0F8]">{curveA?.peakBucket ? `Puncak ${curveA.peakBucket.shortLabel} (${curveA.peakBucket.wr.toFixed(1)}%)` : '-'}</span>
                <span className="text-[#F4A6AF]">{curveB?.peakBucket ? `Puncak ${curveB.peakBucket.shortLabel} (${curveB.peakBucket.wr.toFixed(1)}%)` : '-'}</span>
              </div>
            </div>
          )}

          {/* Setup Dasar Comparison */}
          {(baseBuildA || baseBuildB) && (
            <div className="grid grid-cols-2 gap-2">
              {[
                { hero: heroA, build: baseBuildA, labelClass: 'text-[#9CC0F8]' },
                { hero: heroB, build: baseBuildB, labelClass: 'text-[#F4A6AF]' },
              ].map(({ hero, build, labelClass }) => (
                <div key={`bb-${hero.id}`} className="space-y-1.5 rounded-md border border-[#262B36] bg-[#12151B] p-2.5">
                  <span className={`block text-[10px] font-bold uppercase tracking-wider ${labelClass}`}>
                    Setup Dasar
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {build?.boots && <ItemBadge item={build.boots} />}
                    {build?.spell && <ItemBadge item={build.spell} />}
                    {build?.emblem && <ItemBadge item={build.emblem} />}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Top Counter & Sinergi */}
          {(matchupsA.counters.length > 0 || matchupsB.counters.length > 0 || matchupsA.synergies.length > 0 || matchupsB.synergies.length > 0) && (
            <div className="grid grid-cols-2 gap-2">
              {[
                { hero: heroA, data: matchupsA, labelClass: 'text-[#9CC0F8]' },
                { hero: heroB, data: matchupsB, labelClass: 'text-[#F4A6AF]' },
              ].map(({ hero, data, labelClass }) => (
                <div key={`mu-${hero.id}`} className="space-y-2 rounded-md border border-[#262B36] bg-[#12151B] p-2.5">
                  {data.counters.length > 0 && (
                    <div className="space-y-1">
                      <span className={`block text-[9px] font-bold uppercase tracking-wider ${labelClass}`}>
                        Kuat Melawan
                      </span>
                      <div className="space-y-1">
                        {data.counters.map((m) => (
                          <div key={`c-${m.other.id}`} className="flex items-center justify-between gap-1 text-[10px]">
                            <span className="flex min-w-0 items-center gap-1">
                              <HeroAvatar hero={m.other} size="xs" className="h-4 w-4 rounded-sm border-0" />
                              <span className="truncate text-[#ECEEF2]">{m.other.name}</span>
                            </span>
                            <span className="font-bold text-[#4CC38A] tabular-nums">+{Number(m.delta_score).toFixed(1)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {data.synergies.length > 0 && (
                    <div className="space-y-1">
                      <span className="block text-[9px] font-bold uppercase tracking-wider text-[#9A9FA9]">
                        Sinergi
                      </span>
                      <div className="space-y-1">
                        {data.synergies.map((m) => (
                          <div key={`s-${m.other.id}`} className="flex items-center justify-between gap-1 text-[10px]">
                            <span className="flex min-w-0 items-center gap-1">
                              <HeroAvatar hero={m.other} size="xs" className="h-4 w-4 rounded-sm border-0" />
                              <span className="truncate text-[#ECEEF2]">{m.other.name}</span>
                            </span>
                            <span className="font-bold text-[#9CC0F8] tabular-nums">+{Number(m.delta_score).toFixed(1)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))}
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
