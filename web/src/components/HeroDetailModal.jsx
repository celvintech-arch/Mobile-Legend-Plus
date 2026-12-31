import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Ban, Gem, Star, Swords, TrendingUp, TriangleAlert, X } from 'lucide-react'
import { getHeroBaseBuildAdvice } from '../lib/adaptiveBuild'
import { summarizeHeroCurve } from '../lib/powerCurve'
import { buildEffectiveStatsMap, classifyMetaSignal, computeTierContext } from '../lib/scoring'
import { formatTagLabel } from '../lib/tagLabels'
import { useModalFocusTrap } from '../lib/useModalFocusTrap'
import { HeroAvatar } from './HeroAvatar'
import { ItemBadge } from './ItemBadge'

const DAMAGE_TEXT = {
  magic: 'Magic',
  physical: 'Physical',
  mixed: 'Mixed',
}

const SPIKE_TEXT = {
  early: 'Early',
  mid: 'Mid',
  late: 'Late',
  balanced: 'Balanced',
}

export function HeroDetailModal({
  hero,
  stat,
  statsByHeroId = null,
  heroesById,
  heroTags = [],
  heroStats = [],
  heroMatchups = [],
  items = [],
  rankTier = 'all',
  activeWindow = null,
  releaseDate = null,
  inPool = false,
  canQuickPick = false,
  canQuickBan = false,
  previousHero = null,
  onBack = null,
  onSelectHero = null,
  onTogglePool,
  onQuickPick,
  onQuickBan,
  onClose,
}) {
  const [curveLane, setCurveLane] = useState(null)
  const modalRef = useRef(null)

  useModalFocusTrap(Boolean(hero), modalRef)

  useEffect(() => {
    setCurveLane(null)
  }, [hero?.id])

  useEffect(() => {
    if (!hero) return
    function onKey(e) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [hero, onClose])

  const details = useMemo(() => {
    if (!hero) return null
    const tags = heroTags
      .filter((t) => t.hero_id === hero.id)
      .sort((a, b) => (Number(b.weight) || 1) - (Number(a.weight) || 1))
    const matchRankPrio = (m) => {
      const mTier = String(m.rank_tier || 'all').toLowerCase()
      const tierBonus = mTier === rankTier ? 0.3 : mTier === 'mythic' ? 0.2 : mTier === 'all' ? 0.1 : 0
      return (m.source === 'manual' ? 4 : m.source === 'hybrid' ? 3 : 1) + tierBonus
    }
    const dedupMatchupsByOther = (rows, getOtherId) => {
      const best = new Map()
      for (const m of rows) {
        const oid = getOtherId(m)
        const prev = best.get(oid)
        if (!prev || matchRankPrio(m) > matchRankPrio(prev)) best.set(oid, m)
      }
      return [...best.values()]
    }
    const strongAgainst = dedupMatchupsByOther(
      heroMatchups.filter((m) => m.relation_type === 'counter' && m.hero_id === hero.id && Number(m.delta_score) > 0),
      (m) => m.target_hero_id
    )
      .sort((a, b) => Number(b.delta_score) - Number(a.delta_score))
      .slice(0, 5)
      .map((m) => ({ ...m, other: heroesById.get(m.target_hero_id) }))
      .filter((m) => m.other)
    const counteredBy = dedupMatchupsByOther(
      heroMatchups.filter((m) => m.relation_type === 'counter' && m.target_hero_id === hero.id && Number(m.delta_score) > 0),
      (m) => m.hero_id
    )
      .sort((a, b) => Number(b.delta_score) - Number(a.delta_score))
      .slice(0, 5)
      .map((m) => ({ ...m, other: heroesById.get(m.hero_id) }))
      .filter((m) => m.other)
    const synergies = dedupMatchupsByOther(
      heroMatchups.filter((m) => m.relation_type === 'synergy' && (m.hero_id === hero.id || m.target_hero_id === hero.id)),
      (m) => (m.hero_id === hero.id ? m.target_hero_id : m.hero_id)
    )
      .sort((a, b) => Number(b.delta_score) - Number(a.delta_score))
      .slice(0, 5)
      .map((m) => ({ ...m, other: heroesById.get(m.hero_id === hero.id ? m.target_hero_id : m.hero_id) }))
      .filter((m) => m.other)
    const timeline = summarizeHeroCurve(hero.id, heroStats, rankTier, activeWindow, curveLane)
    const effectiveMap =
      statsByHeroId && statsByHeroId.size > 0
        ? statsByHeroId
        : buildEffectiveStatsMap(heroStats, rankTier, activeWindow, { releaseDate })
    const tierCtx = computeTierContext([...effectiveMap.values()])
    const metaSignal = classifyMetaSignal(stat, tierCtx)
    const baseBuild = getHeroBaseBuildAdvice({ hero, items })
    return { tags, strongAgainst, counteredBy, synergies, timeline, metaSignal, baseBuild }
  }, [hero, heroTags, heroStats, heroMatchups, heroesById, items, rankTier, activeWindow, releaseDate, statsByHeroId, stat, curveLane])

  if (!hero || !details) return null

  const curveSvg = (() => {
    if (!details.timeline) return null
    const pts = details.timeline.points
    const vals = pts.map((p) => p.wr).filter((v) => v != null && Number.isFinite(v))
    if (vals.length < 2) return null
    const W = 280
    const H = 68
    const padL = 26
    const padR = 10
    const padT = 8
    const padB = 16
    const innerW = W - padL - padR
    const innerH = H - padT - padB
    const minY = Math.floor(Math.min(...vals, 48) - 0.8)
    const maxY = Math.ceil(Math.max(...vals, 52) + 0.8)
    const spanY = Math.max(2, maxY - minY)
    const xOf = (idx) => padL + (idx / Math.max(1, pts.length - 1)) * innerW
    const yOf = (val) => padT + (1 - (val - minY) / spanY) * innerH
    const polyline = pts
      .map((p, i) => (p.wr != null ? `${xOf(i).toFixed(1)},${yOf(p.wr).toFixed(1)}` : null))
      .filter(Boolean)
      .join(' ')
    const midY = yOf(50)
    return { W, H, padL, padR, padT, innerH, minY, maxY, xOf, yOf, pts, polyline, midY, showMid: midY >= padT && midY <= padT + innerH }
  })()

  return (
    <div
      className="anim-overlay fixed inset-0 z-50 flex items-end justify-center bg-black/75 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="hero-detail-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        ref={modalRef}
        className="anim-sheet flex max-h-[88dvh] w-full flex-col rounded-t-lg border border-[#323846] bg-[#15181E] shadow-2xl sm:max-w-lg sm:rounded-lg"
      >
        <div className="flex items-center justify-between gap-3 border-b border-[#262B36] bg-[#111318] p-4">
          <div className="flex min-w-0 items-center gap-3">
            {previousHero && onBack && (
              <button
                type="button"
                onClick={onBack}
                title={`Kembali ke ${previousHero.name}`}
                aria-label={`Kembali ke ${previousHero.name}`}
                className="press-tactile flex h-9 w-9 shrink-0 items-center justify-center rounded border border-[#2F3644] bg-[#1D212A] text-[#ECEEF2] hover:border-[#E2B455] hover:text-[#F1D28A]"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
            <HeroAvatar hero={hero} size="lg" />
            <div className="min-w-0">
              <h2 id="hero-detail-title" className="font-display truncate text-xl font-bold uppercase tracking-wide text-white">
                {hero.name}
              </h2>
              <p className="truncate text-xs text-[#A5ACB8]">
                {hero.roles?.join(' / ') || '-'} · {hero.lanes?.join(' / ') || 'Flex'} · {DAMAGE_TEXT[hero.damage_type] || hero.damage_type} · {SPIKE_TEXT[hero.power_spike] || hero.power_spike}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail hero"
            className="press-tactile flex h-10 w-10 shrink-0 items-center justify-center rounded border border-[#2F3644] bg-[#1D212A] text-[#ECEEF2]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Quick Actions Bar (+Pool, Pick Tim, Ban) */}
        {(onTogglePool || canQuickPick || canQuickBan) && (
          <div className="flex flex-wrap items-center gap-1.5 border-b border-[#262B36] bg-[#12151B] px-4 py-2">
            {onTogglePool && (
              <button
                type="button"
                aria-pressed={inPool}
                onClick={() => onTogglePool(hero, hero.roles?.[0])}
                className={`press-tactile inline-flex min-h-8 items-center gap-1 rounded border px-2.5 text-[11px] font-semibold ${
                  inPool
                    ? 'border-[#E2B455] bg-[#E2B455]/20 text-[#F1D28A]'
                    : 'border-[#2F3644] bg-[#15181E] text-[#ECEEF2] hover:border-[#E2B455]'
                }`}
              >
                <Star className={`h-3.5 w-3.5 ${inPool ? 'fill-[#E2B455] text-[#E2B455]' : ''}`} aria-hidden="true" />
                <span>{inPool ? 'Di Hero Pool' : '+ Hero Pool'}</span>
              </button>
            )}
            {canQuickPick && onQuickPick && (
              <button
                type="button"
                onClick={() => {
                  onQuickPick(hero.slug)
                  onClose()
                }}
                className="press-tactile inline-flex min-h-8 items-center gap-1 rounded border border-[#4D93F6] bg-[#4D93F6]/18 px-2.5 text-[11px] font-semibold text-[#9CC0F8] hover:bg-[#4D93F6] hover:text-[#0B111B]"
              >
                <Swords className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Pick Tim</span>
              </button>
            )}
            {canQuickBan && onQuickBan && (
              <button
                type="button"
                onClick={() => {
                  onQuickBan(hero.slug)
                  onClose()
                }}
                className="press-tactile inline-flex min-h-8 items-center gap-1 rounded border border-[#E05263] bg-[#E05263]/18 px-2.5 text-[11px] font-semibold text-[#F4A6AF] hover:bg-[#E05263] hover:text-white"
              >
                <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Ban</span>
              </button>
            )}
          </div>
        )}

        <div className="flex-1 divide-y divide-[#232732] overflow-y-auto pb-safe">
          {/* Flat stat strip */}
          <div className="grid grid-cols-3 divide-x divide-[#232732] bg-[#111318]">
            <div className="px-3 py-2.5 text-center">
              <p className="text-[10px] font-medium uppercase tracking-wider text-[#9A9FA9]">Win ({rankTier})</p>
              <p className="font-display mt-0.5 text-xl font-bold text-[#4CC38A] tabular-nums">
                {stat?.win_rate != null ? `${Number(stat.win_rate).toFixed(1)}%` : '-'}
              </p>
            </div>
            <div className="px-3 py-2.5 text-center">
              <p className="text-[10px] font-medium uppercase tracking-wider text-[#9A9FA9]">Pick</p>
              <p className="font-display mt-0.5 text-xl font-bold text-[#4D93F6] tabular-nums">
                {stat?.pick_rate != null ? `${Number(stat.pick_rate).toFixed(2)}%` : '-'}
              </p>
            </div>
            <div className="px-3 py-2.5 text-center">
              <p className="text-[10px] font-medium uppercase tracking-wider text-[#9A9FA9]">Ban</p>
              <p className="font-display mt-0.5 text-xl font-bold text-[#E2B455] tabular-nums">
                {stat?.ban_rate != null ? `${Number(stat.ban_rate).toFixed(1)}%` : '-'}
              </p>
            </div>
          </div>

          {/* Sinyal Meta & Tren Singkat */}
          {(details.metaSignal || stat?.isStabilized15d || stat?.trend_delta_ban != null || stat?.trend_delta_pick != null) && (
            <div className="flex flex-wrap items-center gap-2 bg-[#12151B] px-4 py-2 text-[11px]">
              {stat?.isStabilized15d && (
                <span
                  title={`WR distabilkan gabungan 7d (${stat.rawWinRate7d?.toFixed(1)}%) & 15d (${stat.rawWinRate15d?.toFixed(1)}%) karena pick rate < 0.35%.`}
                  className="inline-flex items-center gap-1 rounded bg-[#232938] px-2 py-0.5 text-[10px] font-semibold text-[#C4CAD4]"
                >
                  Stabilisasi 15d
                </span>
              )}
              {details.metaSignal?.id === 'hidden_gem' && (
                <span className="inline-flex items-center gap-1 rounded bg-[#4CC38A]/18 px-2 py-0.5 text-[10px] font-bold uppercase text-[#8CD5B2]">
                  <Gem className="h-3 w-3" aria-hidden="true" />
                  Hidden Gem
                </span>
              )}
              {details.metaSignal?.id === 'trap_pick' && (
                <span className="inline-flex items-center gap-1 rounded bg-[#E05263]/18 px-2 py-0.5 text-[10px] font-bold uppercase text-[#F4A6AF]">
                  <TriangleAlert className="h-3 w-3" aria-hidden="true" />
                  Trap Pick
                </span>
              )}
              {stat?.trend_delta_ban != null && Math.abs(Number(stat.trend_delta_ban)) >= 0.5 && (
                <span className="text-[#A5ACB8] tabular-nums">
                  Tren Ban:{' '}
                  <strong className={Number(stat.trend_delta_ban) >= 0 ? 'text-[#E2B455]' : 'text-[#8CD5B2]'}>
                    {Number(stat.trend_delta_ban) >= 0 ? '+' : ''}{Number(stat.trend_delta_ban).toFixed(1)}%
                  </strong>
                </span>
              )}
              {stat?.trend_delta_pick != null && Math.abs(Number(stat.trend_delta_pick)) >= 0.1 && (
                <span className="text-[#A5ACB8] tabular-nums">
                  Tren Pick:{' '}
                  <strong className={Number(stat.trend_delta_pick) >= 0 ? 'text-[#9CC0F8]' : 'text-[#F4A6AF]'}>
                    {Number(stat.trend_delta_pick) >= 0 ? '+' : ''}{Number(stat.trend_delta_pick).toFixed(2)}%
                  </strong>
                </span>
              )}
            </div>
          )}

          {/* Setup Dasar Hero (Sepatu, Spell, Emblem & catatan khusus) */}
          {details.baseBuild && (
            <div className="space-y-2 p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#9A9FA9]">
                  Setup Dasar ({details.baseBuild.archetypeLabel})
                </h3>
                <span className="text-[9px] text-[#8F96A3]">Ketuk item untuk alasan</span>
              </div>
              {details.baseBuild.overrideNote && (
                <p className="rounded border border-[#5B4922] bg-[#1F190D] px-2.5 py-1.5 text-[10px] leading-snug text-[#F1D28A]">
                  {details.baseBuild.overrideNote}
                </p>
              )}
              <div className="flex flex-wrap gap-1.5">
                {details.baseBuild.boots && <ItemBadge item={details.baseBuild.boots} />}
                {details.baseBuild.spell && <ItemBadge item={details.baseBuild.spell} />}
                {details.baseBuild.emblem && <ItemBadge item={details.baseBuild.emblem} />}
              </div>
            </div>
          )}

          {curveSvg && (
            <div className="space-y-1.5 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                <span className="inline-flex items-center gap-1 font-semibold uppercase tracking-wider text-[#C4CAD4]">
                  <TrendingUp className="h-3 w-3 text-[#E2B455]" aria-hidden="true" />
                  <span>Win Rate per Durasi</span>
                </span>
                <div className="flex items-center gap-1.5">
                  {details.timeline?.availableLanes?.length >= 2 && (
                    <div className="inline-flex overflow-hidden rounded border border-[#2F3644] bg-[#0E1013]">
                      {details.timeline.availableLanes.map((laneKey) => {
                        const active = details.timeline.selectedLane === laneKey
                        const label = laneKey === 'exp' ? 'EXP' : laneKey.charAt(0).toUpperCase() + laneKey.slice(1)
                        return (
                          <button
                            key={laneKey}
                            type="button"
                            onClick={() => setCurveLane(laneKey)}
                            className={`px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                              active ? 'bg-[#E2B455] text-[#0E1013]' : 'text-[#A5ACB8] hover:text-white'
                            }`}
                          >
                            {label}
                          </button>
                        )
                      })}
                    </div>
                  )}
                  <span className="uppercase text-[#8F96A3]">Data: {details.timeline.tier}</span>
                </div>
              </div>
              <svg viewBox={`0 0 ${curveSvg.W} ${curveSvg.H}`} className="h-auto w-full rounded bg-[#0E1013]">
                <line x1={curveSvg.padL} y1={curveSvg.padT} x2={curveSvg.W - curveSvg.padR} y2={curveSvg.padT} stroke="#232732" strokeWidth="0.75" />
                {curveSvg.showMid && (
                  <line x1={curveSvg.padL} y1={curveSvg.midY} x2={curveSvg.W - curveSvg.padR} y2={curveSvg.midY} stroke="#3A4252" strokeDasharray="3 3" strokeWidth="0.75" />
                )}
                <line x1={curveSvg.padL} y1={curveSvg.padT + curveSvg.innerH} x2={curveSvg.W - curveSvg.padR} y2={curveSvg.padT + curveSvg.innerH} stroke="#232732" strokeWidth="0.75" />
                <text x={curveSvg.padL - 3} y={curveSvg.padT + 3} textAnchor="end" fill="#8F96A3" fontSize="7.5">{curveSvg.maxY}%</text>
                <text x={curveSvg.padL - 3} y={curveSvg.padT + curveSvg.innerH + 2} textAnchor="end" fill="#8F96A3" fontSize="7.5">{curveSvg.minY}%</text>
                <polyline fill="none" stroke="#E2B455" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" points={curveSvg.polyline} />
                {curveSvg.pts.map((p, idx) => (
                  <g key={p.shortLabel}>
                    {p.wr != null && (
                      <circle cx={curveSvg.xOf(idx)} cy={curveSvg.yOf(p.wr)} r="2.3" fill="#E2B455" stroke="#0E1013" strokeWidth="1" />
                    )}
                    <text x={curveSvg.xOf(idx)} y={curveSvg.H - 3} textAnchor="middle" fill="#8F96A3" fontSize="7.5">
                      {p.shortLabel}
                    </text>
                  </g>
                ))}
              </svg>
              {details.timeline?.summaryText && (
                <p className="text-[10px] font-semibold text-[#F1D28A] tabular-nums">
                  {details.timeline.summaryText}
                </p>
              )}
            </div>
          )}

          {details.tags.length > 0 && (
            <div className="space-y-2 p-4">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#9A9FA9]">Kelebihan &amp; Gaya Main</h3>
              <div className="flex flex-wrap gap-1.5">
                {details.tags.map((t) => (
                  <span key={t.tag} className="rounded border border-[#2F3644] bg-[#0E1013] px-2 py-0.5 text-[11px] font-medium text-[#ECEEF2]">
                    {formatTagLabel(t.tag)}
                  </span>
                ))}
              </div>
            </div>
          )}

          {details.strongAgainst.length > 0 && (
            <div className="space-y-2 p-4">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#4CC38A]">Kuat Melawan</h3>
              <ul className="divide-y divide-[#232732]">
                {details.strongAgainst.map((m) => (
                  <li key={`sa-${m.other.id}-${m.source}`}>
                    <button
                      type="button"
                      onClick={() => onSelectHero?.(m.other)}
                      className="flex w-full items-center justify-between gap-2 rounded py-1.5 text-left text-xs hover:bg-white/[0.04]"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <HeroAvatar hero={m.other} size="xs" />
                        <span className="truncate font-medium text-[#ECEEF2]">{m.other.name}</span>
                      </div>
                      <span className="font-display shrink-0 text-sm font-bold text-[#4CC38A] tabular-nums">
                        +{Number(m.delta_score).toFixed(1)}%
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {details.counteredBy.length > 0 && (
            <div className="space-y-2 p-4">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#E05263]">Waspada Melawan</h3>
              <ul className="divide-y divide-[#232732]">
                {details.counteredBy.map((m) => (
                  <li key={`cb-${m.other.id}-${m.source}`}>
                    <button
                      type="button"
                      onClick={() => onSelectHero?.(m.other)}
                      className="flex w-full items-center justify-between gap-2 rounded py-1.5 text-left text-xs hover:bg-white/[0.04]"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <HeroAvatar hero={m.other} size="xs" />
                        <span className="truncate font-medium text-[#ECEEF2]">{m.other.name}</span>
                      </div>
                      <span className="font-display shrink-0 text-sm font-bold text-[#F4A6AF] tabular-nums">
                        −{Number(m.delta_score).toFixed(1)}%
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {details.synergies.length > 0 && (
            <div className="space-y-2 p-4">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#4D93F6]">Sinergi Populer</h3>
              <ul className="divide-y divide-[#232732]">
                {details.synergies.map((m) => (
                  <li key={`syn-${m.other.id}-${m.source}`}>
                    <button
                      type="button"
                      onClick={() => onSelectHero?.(m.other)}
                      className="flex w-full items-center justify-between gap-2 rounded py-1.5 text-left text-xs hover:bg-white/[0.04]"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <HeroAvatar hero={m.other} size="xs" />
                        <div className="min-w-0">
                          <p className="truncate font-medium text-[#ECEEF2]">{m.other.name}</p>
                          {m.reason && <p className="truncate text-[10px] text-[#9A9FA9]">{m.reason}</p>}
                        </div>
                      </div>
                      <span className="font-display shrink-0 text-sm font-bold text-[#4D93F6] tabular-nums">
                        +{Number(m.delta_score).toFixed(1)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
