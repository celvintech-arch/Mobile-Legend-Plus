/**
 * Aplikasi ML Plus — Analitik Pribadi & Anti-Tilt (v0.3c)
 * Pure JS (tanpa dependency React/Supabase).
 */

import { normalizeHistoryEntry } from './draftHistory.js'

const LANES = [
  { id: 'EXP Lane', shortLabel: 'EXP' },
  { id: 'Jungle', shortLabel: 'Jungle' },
  { id: 'Mid Lane', shortLabel: 'Mid' },
  { id: 'Gold Lane', shortLabel: 'Gold' },
  { id: 'Roam', shortLabel: 'Roam' },
]

function pct(wins, games) {
  return games > 0 ? Math.round((wins / games) * 100) : null
}

function collectPoolSlugs(heroPool) {
  const set = new Set()
  if (!heroPool || typeof heroPool !== 'object') return set
  for (const list of Object.values(heroPool)) {
    if (!Array.isArray(list)) continue
    for (const slug of list) {
      if (typeof slug === 'string' && slug.trim()) set.add(slug.trim())
    }
  }
  return set
}

function heroNameOf(slug, heroesBySlug) {
  const lookup =
    heroesBySlug instanceof Map
      ? heroesBySlug
      : new Map(Object.entries(heroesBySlug || {}))
  return lookup.get(slug)?.name || slug
}

/**
 * Hitung analitik pribadi dari riwayat draft yang sudah memiliki outcome W/L.
 */
export function computePersonalAnalytics(
  historyEntries = [],
  { heroPool = {}, heroesBySlug = new Map() } = {}
) {
  const normalized = (Array.isArray(historyEntries) ? historyEntries : [])
    .map(normalizeHistoryEntry)
    .filter(Boolean)

  const finished = normalized
    .filter((e) => e.outcome === 'win' || e.outcome === 'loss')
    .sort((a, b) => {
      const ta = Date.parse(a.outcomeUpdatedAt || a.createdAt || 0)
      const tb = Date.parse(b.outcomeUpdatedAt || b.createdAt || 0)
      return tb - ta
    })

  const wins = finished.filter((e) => e.outcome === 'win').length
  const losses = finished.filter((e) => e.outcome === 'loss').length
  const totalLogged = finished.length

  // Streak terkini (diurutkan terbaru -> terlama)
  let currentStreak = { type: null, count: 0 }
  if (finished.length > 0) {
    const firstType = finished[0].outcome
    let count = 0
    for (const e of finished) {
      if (e.outcome === firstType) count += 1
      else break
    }
    currentStreak = { type: firstType, count }
  }

  const tiltAlert = currentStreak.type === 'loss' && currentStreak.count >= 3
  const tiltMessage = tiltAlert
    ? `Kalah ${currentStreak.count} match beruntun — istirahat 5–10 menit dulu agar fokus & keputusan draft kembali tajam.`
    : null

  // Kalibrasi TeamPowerMeter (3 bucket + akurasi non-netral min 5 sampel + Brier/Log-Loss min 10 sampel)
  const buckets = {
    low: { id: 'low', label: '<45%', games: 0, wins: 0, losses: 0, winRate: null, predSum: 0 },
    mid: { id: 'mid', label: '45–55%', games: 0, wins: 0, losses: 0, winRate: null, predSum: 0 },
    high: { id: 'high', label: '>55%', games: 0, wins: 0, losses: 0, winRate: null, predSum: 0 },
  }
  let evaluatedPredictions = 0
  let correctPredictions = 0
  let evaluatedAllPredictions = 0
  let brierSum = 0
  let logLossSum = 0

  for (const e of finished) {
    if (e.predictedWinPct == null) continue
    const pPct = Number(e.predictedWinPct)
    if (!Number.isFinite(pPct)) continue
    const isWin = e.outcome === 'win'
    const y = isWin ? 1 : 0
    const pProb = Math.max(0.02, Math.min(0.98, pPct / 100))

    evaluatedAllPredictions += 1
    brierSum += (pProb - y) * (pProb - y)
    logLossSum += -(y * Math.log(pProb) + (1 - y) * Math.log(1 - pProb))

    const bKey = pPct < 45 ? 'low' : pPct > 55 ? 'high' : 'mid'
    buckets[bKey].games += 1
    buckets[bKey].predSum += pPct
    if (isWin) buckets[bKey].wins += 1
    else buckets[bKey].losses += 1

    if (pPct >= 55 || pPct <= 45) {
      evaluatedPredictions += 1
      if ((pPct >= 55 && isWin) || (pPct <= 45 && !isWin)) {
        correctPredictions += 1
      }
    }
  }

  const predictionBuckets = Object.values(buckets).map((b) => {
    const winRate = pct(b.wins, b.games)
    const avgPredictedPct = b.games > 0 ? Math.round(b.predSum / b.games) : null
    return {
      id: b.id,
      label: b.label,
      games: b.games,
      wins: b.wins,
      losses: b.losses,
      winRate,
      avgPredictedPct,
      calibrationGap: winRate != null && avgPredictedPct != null ? winRate - avgPredictedPct : null,
    }
  })
  const predictionAccuracyReady = evaluatedPredictions >= 5
  const predictionAccuracyPct = predictionAccuracyReady
    ? Math.round((correctPredictions / evaluatedPredictions) * 100)
    : null
  const calibrationMetricsReady = evaluatedAllPredictions >= 10
  const brierScore = calibrationMetricsReady ? Number((brierSum / evaluatedAllPredictions).toFixed(4)) : null
  const logLoss = calibrationMetricsReady ? Number((logLossSum / evaluatedAllPredictions).toFixed(4)) : null

  // Performa hero pribadi (dari playedHeroSlug agar tidak tercampur hero rekan tim)
  const heroMap = new Map()
  const laneMap = new Map(
    LANES.map((l) => [l.id, { lane: l.id, shortLabel: l.shortLabel, games: 0, wins: 0, losses: 0, winRate: null }])
  )
  const nemesisMap = new Map()

  for (const e of finished) {
    const isWin = e.outcome === 'win'

    if (e.playedHeroSlug) {
      const rec = heroMap.get(e.playedHeroSlug) || {
        slug: e.playedHeroSlug,
        name: heroNameOf(e.playedHeroSlug, heroesBySlug),
        games: 0,
        wins: 0,
        losses: 0,
      }
      rec.games += 1
      if (isWin) rec.wins += 1
      else rec.losses += 1
      heroMap.set(e.playedHeroSlug, rec)
    }

    if (e.playedLane && laneMap.has(e.playedLane)) {
      const lRec = laneMap.get(e.playedLane)
      lRec.games += 1
      if (isWin) lRec.wins += 1
      else lRec.losses += 1
    }

    if (!isWin) {
      const enemySet = new Set(e.enemyPicks || [])
      const counted = new Set()
      for (const slug of enemySet) {
        const rec = nemesisMap.get(slug) || {
          slug,
          name: heroNameOf(slug, heroesBySlug),
          appearances: 0,
          score: 0,
        }
        const isManualNemesis = e.nemesisHeroSlug === slug
        rec.appearances += 1
        rec.score += isManualNemesis ? 1.5 : 1.0
        nemesisMap.set(slug, rec)
        counted.add(slug)
      }
      if (e.nemesisHeroSlug && !counted.has(e.nemesisHeroSlug)) {
        const slug = e.nemesisHeroSlug
        const rec = nemesisMap.get(slug) || {
          slug,
          name: heroNameOf(slug, heroesBySlug),
          appearances: 0,
          score: 0,
        }
        rec.appearances += 1
        rec.score += 1.5
        nemesisMap.set(slug, rec)
      }
    }
  }

  const heroStats = [...heroMap.values()].map((r) => ({
    ...r,
    winRate: pct(r.wins, r.games),
  }))

  const topHeroes = [...heroStats]
    .sort((a, b) => {
      const aMin = a.games >= 2 ? 1 : 0
      const bMin = b.games >= 2 ? 1 : 0
      if (bMin !== aMin) return bMin - aMin
      if (b.winRate !== a.winRate) return (b.winRate || 0) - (a.winRate || 0)
      return b.games - a.games
    })
    .slice(0, 5)

  const laneStats = [...laneMap.values()].map((l) => ({
    ...l,
    winRate: pct(l.wins, l.games),
  }))

  const bestLane =
    [...laneStats]
      .filter((l) => l.games > 0)
      .sort((a, b) => {
        const aMin = a.games >= 2 ? 1 : 0
        const bMin = b.games >= 2 ? 1 : 0
        if (bMin !== aMin) return bMin - aMin
        if (b.winRate !== a.winRate) return (b.winRate || 0) - (a.winRate || 0)
        return b.games - a.games
      })[0] || null

  const nemesisList = [...nemesisMap.values()]
    .filter((n) => n.appearances >= 2)
    .map((n) => ({ ...n, score: Number(n.score.toFixed(1)) }))
    .sort((a, b) => (b.score !== a.score ? b.score - a.score : b.appearances - a.appearances))
    .slice(0, 3)

  // Saran Hero Pool (min 3 match)
  const poolSlugs = collectPoolSlugs(heroPool)
  const addToPool = heroStats
    .filter((h) => !poolSlugs.has(h.slug) && h.games >= 3 && (h.winRate || 0) >= 65)
    .sort((a, b) => (b.winRate || 0) - (a.winRate || 0))
    .map((h) => ({ ...h, suggestion: 'Tambahkan ke Pool' }))

  const reviewFromPool = heroStats
    .filter((h) => poolSlugs.has(h.slug) && h.games >= 3 && (h.winRate || 0) <= 35)
    .sort((a, b) => (a.winRate || 0) - (b.winRate || 0))
    .map((h) => ({ ...h, suggestion: 'Tinjau Counter/Build' }))

  return {
    totalEntries: normalized.length,
    totalLogged,
    wins,
    losses,
    winRate: pct(wins, totalLogged),
    currentStreak,
    tiltAlert,
    tiltMessage,
    predictionBuckets,
    evaluatedPredictions,
    predictionAccuracyReady,
    predictionAccuracyPct,
    evaluatedAllPredictions,
    calibrationMetricsReady,
    brierScore,
    logLoss,
    heroStats,
    topHeroes,
    laneStats,
    bestLane,
    nemesisList,
    poolSuggestions: {
      addToPool,
      reviewFromPool,
    },
  }
}
