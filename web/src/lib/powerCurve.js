/**
 * Aplikasi ML Plus — Data-Driven Team Power Curve (v0.3b)
 * Pure JS (tanpa React/Supabase).
 *
 * Menggunakan kolom `hero_stats.timeline_wr` (skala 0..100, 6 titik: 10-12m .. 20+m)
 * dan `timeline_total_wr` sebagai baseline delta relatif untuk menangkap bentuk
 * kurva power spike sebenarnya.
 */

import { applyLaneOverrides, assignOptimalLanes } from './laneAssignment.js'

export const TIMELINE_BUCKETS = [
  { min: 10, max: 12, label: '10–12m', shortLabel: '10m' },
  { min: 12, max: 14, label: '12–14m', shortLabel: '12m' },
  { min: 14, max: 16, label: '14–16m', shortLabel: '14m' },
  { min: 16, max: 18, label: '16–18m', shortLabel: '16m' },
  { min: 18, max: 20, label: '18–20m', shortLabel: '18m' },
  { min: 20, max: null, label: '20+m', shortLabel: '20+m' },
]

const LANE_KEY_MAP = {
  'EXP Lane': 'exp',
  'Mid Lane': 'mid',
  'Gold Lane': 'gold',
  Jungle: 'jungle',
  Roam: 'roam',
}

const LANE_PHASE_WEIGHTS = {
  early: { roam: 1.15, jungle: 1.15, mid: 1.10, exp: 0.95, gold: 0.80 },
  mid: { roam: 1.00, jungle: 1.00, mid: 1.00, exp: 1.00, gold: 1.00 },
  late: { gold: 1.25, jungle: 1.10, mid: 1.00, exp: 0.95, roam: 0.80 },
}

function getLanePhaseWeight(laneKey, bucketMin) {
  const phase = bucketMin <= 14 ? 'early' : bucketMin >= 18 ? 'late' : 'mid'
  return LANE_PHASE_WEIGHTS[phase]?.[laneKey] ?? 1.0
}

function hasValidTimeline(row) {
  if (!row) return false
  if (Array.isArray(row.timeline_wr) && row.timeline_wr.length > 0) return true
  if (row.timeline_wr_by_lane && typeof row.timeline_wr_by_lane === 'object') {
    return Object.values(row.timeline_wr_by_lane).some(
      (entry) => Array.isArray(entry?.buckets) && entry.buckets.length > 0
    )
  }
  return false
}

function pickTimelineStatsForTier(heroStats, rankTier, activeWindow) {
  const byHero = new Map()
  const matchedWindow = new Set()
  for (const row of heroStats) {
    if (row.rank_tier !== rankTier || !hasValidTimeline(row)) continue
    if (activeWindow && row.time_window === activeWindow) {
      byHero.set(row.hero_id, row)
      matchedWindow.add(row.hero_id)
      continue
    }
    if (!matchedWindow.has(row.hero_id) && !byHero.has(row.hero_id)) {
      byHero.set(row.hero_id, row)
    }
  }
  return byHero
}

function resolveTierFallbackOrder(rankTier) {
  const order = []
  const push = (t) => {
    if (t && !order.includes(t)) order.push(t)
  }
  push(rankTier || 'all')
  push('mythic')
  push('all')
  return order
}

function extractBucketPoint(row, bucket, preferredLaneKey = null) {
  const laneEntry =
    preferredLaneKey && row.timeline_wr_by_lane && typeof row.timeline_wr_by_lane === 'object'
      ? row.timeline_wr_by_lane[preferredLaneKey]
      : null
  const buckets = Array.isArray(laneEntry?.buckets) && laneEntry.buckets.length > 0
    ? laneEntry.buckets
    : row.timeline_wr || []
  const match = buckets.find(
    (p) => Number(p.min) === bucket.min && ((bucket.max == null && p.max == null) || Number(p.max) === bucket.max)
  )
  if (!match || match.wr == null) return null
  const wr = Number(match.wr)
  if (!Number.isFinite(wr)) return null
  const totalFromLane = laneEntry?.total_wr
  const base =
    totalFromLane != null && Number.isFinite(Number(totalFromLane))
      ? Number(totalFromLane)
      : row.timeline_total_wr != null && Number.isFinite(Number(row.timeline_total_wr))
        ? Number(row.timeline_total_wr)
        : row.win_rate != null && Number.isFinite(Number(row.win_rate))
          ? Number(row.win_rate)
          : 50
  return { wr, delta: wr - base }
}

function averageSideCurve(teamHeroes, statsByHero, assignedLaneKeyByHeroId = null) {
  let coveredHeroes = 0
  for (const h of teamHeroes) {
    if (statsByHero.has(h.id)) coveredHeroes += 1
  }

  const buckets = TIMELINE_BUCKETS.map((bucket) => {
    let wrSum = 0
    let deltaSum = 0
    let wSum = 0
    let count = 0
    for (const h of teamHeroes) {
      const row = statsByHero.get(h.id)
      if (!row) continue
      const laneKey = assignedLaneKeyByHeroId?.get(h.id) || row.timeline_lane || null
      const pt = extractBucketPoint(row, bucket, laneKey)
      if (!pt) continue
      const w = assignedLaneKeyByHeroId ? getLanePhaseWeight(laneKey, bucket.min) : 1.0
      wrSum += pt.wr * w
      deltaSum += pt.delta * w
      wSum += w
      count += 1
    }
    return {
      ...bucket,
      wr: wSum > 0 ? Number((wrSum / wSum).toFixed(2)) : null,
      delta: wSum > 0 ? Number((deltaSum / wSum).toFixed(2)) : null,
      count,
    }
  })

  return { coveredHeroes, buckets }
}

function formatRangeLabel(startLabel, endLabel) {
  if (!startLabel) return ''
  if (startLabel === endLabel) return startLabel
  const start = startLabel.replace(/m$/, '').split('–')[0]
  const end = endLabel.includes('+') ? '20+m' : `${endLabel.split('–')[1] || endLabel.replace(/m$/, '')}`
  return `${start}–${end}`
}

function buildTimingVerdict(points) {
  const valid = points.filter((p) => p.allyWr != null && p.enemyWr != null)
  if (valid.length === 0) return 'Data kurva durasi belum tersedia'

  // Selalu gunakan p.diff (selisih absolut yang digambar di SVG) untuk klaim "Unggul" / "Tertinggal"
  // agar teks tidak pernah bertentangan dengan posisi garis biru vs merah.
  const ABS_THRESHOLD = 0.7
  const MOMENTUM_THRESHOLD = 0.8

  const allyStrong = valid.filter((p) => p.diff >= ABS_THRESHOLD)
  const enemyStrong = valid.filter((p) => p.diff <= -ABS_THRESHOLD)

  const allyEarly = allyStrong.filter((p) => p.min <= 14)
  const allyLate = allyStrong.filter((p) => p.min >= 18)
  const enemyEarly = enemyStrong.filter((p) => p.min <= 14)
  const enemyLate = enemyStrong.filter((p) => p.min >= 18)

  if (allyEarly.length > 0 && enemyLate.length > 0) {
    return `Tim unggul ${formatRangeLabel(allyEarly[0].label, allyEarly[allyEarly.length - 1].label)} • Musuh unggul ${formatRangeLabel(enemyLate[0].label, enemyLate[enemyLate.length - 1].label)}`
  }
  if (enemyEarly.length > 0 && allyLate.length > 0) {
    return `Musuh unggul ${formatRangeLabel(enemyEarly[0].label, enemyEarly[enemyEarly.length - 1].label)} • Tim unggul ${formatRangeLabel(allyLate[0].label, allyLate[allyLate.length - 1].label)}`
  }
  if (allyStrong.length >= 4) {
    return `Tim unggul konsisten (${formatRangeLabel(allyStrong[0].label, allyStrong[allyStrong.length - 1].label)})`
  }
  if (enemyStrong.length >= 4) {
    return `Musuh unggul konsisten (${formatRangeLabel(enemyStrong[0].label, enemyStrong[enemyStrong.length - 1].label)})`
  }
  if (allyStrong.length > 0 && enemyStrong.length > 0) {
    return `Tim unggul ${formatRangeLabel(allyStrong[0].label, allyStrong[allyStrong.length - 1].label)} • Musuh unggul ${formatRangeLabel(enemyStrong[0].label, enemyStrong[enemyStrong.length - 1].label)}`
  }
  if (allyStrong.length > 0) {
    return `Tim unggul di ${formatRangeLabel(allyStrong[0].label, allyStrong[allyStrong.length - 1].label)}`
  }
  if (enemyStrong.length > 0) {
    return `Musuh unggul di ${formatRangeLabel(enemyStrong[0].label, enemyStrong[enemyStrong.length - 1].label)}`
  }

  // Jika garis absolut seimbang, delta relatif hanya disebut sebagai "momentum"
  const allyMomentum = valid.filter((p) => p.deltaDiff >= MOMENTUM_THRESHOLD)
  const enemyMomentum = valid.filter((p) => p.deltaDiff <= -MOMENTUM_THRESHOLD)
  if (allyMomentum.length > 0 && enemyMomentum.length === 0) {
    return `Seimbang • momentum tim menguat ${formatRangeLabel(allyMomentum[0].label, allyMomentum[allyMomentum.length - 1].label)}`
  }
  if (enemyMomentum.length > 0 && allyMomentum.length === 0) {
    return `Seimbang • momentum musuh menguat ${formatRangeLabel(enemyMomentum[0].label, enemyMomentum[enemyMomentum.length - 1].label)}`
  }
  if (allyMomentum.length > 0 && enemyMomentum.length > 0) {
    return `Seimbang • momentum tim melandai saat musuh naik ${formatRangeLabel(enemyMomentum[0].label, enemyMomentum[enemyMomentum.length - 1].label)}`
  }
  return 'Kurva kekuatan seimbang sepanjang mid–late'
}

/**
 * Ringkas kurva durasi (timeline_wr / timeline_wr_by_lane) untuk 1 hero: titik puncak & titik terlemah,
 * dengan fallback otomatis rankTier -> 'mythic' -> 'all'.
 */
export function summarizeHeroCurve(heroId, heroStats = [], rankTier = 'all', activeWindow = null, preferredLane = null) {
  if (heroId == null) return null
  const tierOrder = resolveTierFallbackOrder(rankTier)
  let chosenTier = null
  let chosenRow = null
  let bestTierIdx = Infinity
  let bestExact = false
  for (const row of heroStats) {
    if (row.hero_id !== heroId || !hasValidTimeline(row)) continue
    const tIdx = tierOrder.indexOf(row.rank_tier)
    if (tIdx === -1) continue
    const isExact = Boolean(activeWindow && row.time_window === activeWindow)
    if (tIdx < bestTierIdx || (tIdx === bestTierIdx && isExact && !bestExact)) {
      chosenTier = row.rank_tier
      chosenRow = row
      bestTierIdx = tIdx
      bestExact = isExact
      if (tIdx === 0 && isExact) break
    }
  }
  if (!chosenRow) return null

  const byLane =
    chosenRow.timeline_wr_by_lane && typeof chosenRow.timeline_wr_by_lane === 'object'
      ? chosenRow.timeline_wr_by_lane
      : null
  const availableLanes = byLane
    ? Object.keys(byLane).filter((k) => Array.isArray(byLane[k]?.buckets) && byLane[k].buckets.length > 0)
    : []
  const normPref = preferredLane ? String(preferredLane).trim().toLowerCase() : null
  const mappedPref = normPref ? LANE_KEY_MAP[preferredLane] || normPref.replace(/\s+lane$/, '') : null
  const selectedLane =
    mappedPref && availableLanes.includes(mappedPref)
      ? mappedPref
      : chosenRow.timeline_lane || availableLanes[0] || null

  const points = TIMELINE_BUCKETS.map((bucket) => {
    const pt = extractBucketPoint(chosenRow, bucket, selectedLane)
    return {
      min: bucket.min,
      max: bucket.max,
      label: bucket.label,
      shortLabel: bucket.shortLabel,
      wr: pt ? Number(pt.wr.toFixed(2)) : null,
      delta: pt ? Number(pt.delta.toFixed(2)) : null,
    }
  })

  const valid = points.filter((p) => p.wr != null)
  if (valid.length < 2) return null

  const peakBucket = valid.reduce((best, p) => (p.wr > best.wr ? p : best), valid[0])
  const weakBucket = valid.reduce((best, p) => (p.wr < best.wr ? p : best), valid[0])
  const summaryText = `Puncak ${peakBucket.label} (${peakBucket.wr.toFixed(1)}%) • Lemah ${weakBucket.label} (${weakBucket.wr.toFixed(1)}%)`

  return {
    tier: chosenTier,
    isFallbackTier: chosenTier !== (rankTier || 'all'),
    availableLanes,
    selectedLane,
    points,
    peakBucket,
    weakBucket,
    summaryText,
  }
}

/**
 * Hitung kurva win rate & delta relatif Tim vs Musuh dari `hero_stats.timeline_wr`.
 * Fallback otomatis: rankTier -> 'mythic' -> 'all'.
 */
export function computeTeamPowerCurve({
  heroes = [],
  heroStats = [],
  allyPickSlugs = [],
  enemyPickSlugs = [],
  rankTier = 'all',
  activeWindow = null,
  laneOverrides = null,
}) {
  const bySlug = new Map(heroes.map((h) => [h.slug, h]))
  const allies = (allyPickSlugs || []).map((s) => bySlug.get(s)).filter(Boolean)
  const enemies = (enemyPickSlugs || []).map((s) => bySlug.get(s)).filter(Boolean)

  if (allies.length === 0 || enemies.length === 0) {
    return {
      ready: false,
      curveSourceTier: null,
      isFallbackTier: false,
      points: [],
      allyCovered: 0,
      enemyCovered: 0,
      peakAllyAdvantage: null,
      peakEnemyAdvantage: null,
      timingVerdict: 'Pilih hero di kedua sisi untuk melihat kurva durasi',
    }
  }

  const tierOrder = resolveTierFallbackOrder(rankTier)
  let chosenTier = null
  let chosenStats = new Map()

  for (const candidateTier of tierOrder) {
    const map = pickTimelineStatsForTier(heroStats, candidateTier, activeWindow)
    const hasAlly = allies.some((h) => map.has(h.id))
    const hasEnemy = enemies.some((h) => map.has(h.id))
    if (hasAlly && hasEnemy) {
      chosenTier = candidateTier
      chosenStats = map
      break
    }
  }

  if (!chosenTier) {
    return {
      ready: false,
      curveSourceTier: null,
      isFallbackTier: false,
      points: [],
      allyCovered: 0,
      enemyCovered: 0,
      peakAllyAdvantage: null,
      peakEnemyAdvantage: null,
      timingVerdict: 'Data kurva durasi belum tersedia untuk hero terpilih',
    }
  }

  const allyAssigned = applyLaneOverrides(assignOptimalLanes(allyPickSlugs, bySlug), laneOverrides?.ally, bySlug)
  const enemyAssigned = applyLaneOverrides(assignOptimalLanes(enemyPickSlugs, bySlug), laneOverrides?.enemy, bySlug)
  const allyLaneKeys = new Map()
  for (const [laneLabel, h] of allyAssigned.entries()) {
    if (h?.id != null && LANE_KEY_MAP[laneLabel]) allyLaneKeys.set(h.id, LANE_KEY_MAP[laneLabel])
  }
  const enemyLaneKeys = new Map()
  for (const [laneLabel, h] of enemyAssigned.entries()) {
    if (h?.id != null && LANE_KEY_MAP[laneLabel]) enemyLaneKeys.set(h.id, LANE_KEY_MAP[laneLabel])
  }

  const allyCurve = averageSideCurve(allies, chosenStats, allyLaneKeys)
  const enemyCurve = averageSideCurve(enemies, chosenStats, enemyLaneKeys)

  const points = TIMELINE_BUCKETS.map((bucket, idx) => {
    const a = allyCurve.buckets[idx]
    const e = enemyCurve.buckets[idx]
    const diff = a.wr != null && e.wr != null ? Number((a.wr - e.wr).toFixed(2)) : 0
    const deltaDiff = a.delta != null && e.delta != null ? Number((a.delta - e.delta).toFixed(2)) : 0
    return {
      min: bucket.min,
      max: bucket.max,
      label: bucket.label,
      shortLabel: bucket.shortLabel,
      allyWr: a.wr,
      enemyWr: e.wr,
      allyDelta: a.delta,
      enemyDelta: e.delta,
      diff,
      deltaDiff,
    }
  })

  const valid = points.filter((p) => p.allyWr != null && p.enemyWr != null)
  const peakAllyAdvantage = valid.length
    ? valid.reduce((best, p) => (p.diff > best.diff ? p : best), valid[0])
    : null
  const peakEnemyAdvantage = valid.length
    ? valid.reduce((best, p) => (p.diff < best.diff ? p : best), valid[0])
    : null

  return {
    ready: valid.length >= 2,
    curveSourceTier: chosenTier,
    isFallbackTier: chosenTier !== (rankTier || 'all'),
    points,
    allyCovered: allyCurve.coveredHeroes,
    enemyCovered: enemyCurve.coveredHeroes,
    peakAllyAdvantage,
    peakEnemyAdvantage,
    timingVerdict: buildTimingVerdict(points),
  }
}
