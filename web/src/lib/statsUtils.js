/**
 * Utilitas statistik, distribusi tier, tag map, dan indeks matchup.
 * Diekstrak dari `scoring.js` (dan di-re-export di sana agar kompatibel penuh).
 */

export const CONFIDENCE_K_PICK_RATE = 0.8
const MIN_SIGNAL_CONFIDENCE = 0.25
const MIN_SIGNAL_PICK_RATE = 0.2

export const MATCHUP_PR_SHRINK_K = 0.30
export const LOW_PICK_STABILIZE_THRESHOLD = 0.35
export const MIN_PATCH_AGE_FOR_15D_DAYS = 12

export const TAG_MATCHUP_MULTIPLIER = {
  manual: 0.10,
  hybrid: 0.15,
  stats: 0.25,
  noneCounter: 0.65,
  noneSynergy: 0.75,
}

export function clamp(value, min = 0, max = 100) {
  return Math.max(min, Math.min(max, value))
}

function computePercentile(sortedValues, pct) {
  if (!sortedValues.length) return 0
  if (sortedValues.length === 1) return sortedValues[0]
  const pos = (sortedValues.length - 1) * pct
  const base = Math.floor(pos)
  const rest = pos - base
  const next = sortedValues[base + 1]
  return next !== undefined ? sortedValues[base] + rest * (next - sortedValues[base]) : sortedValues[base]
}

/**
 * Hitung ringkasan distribusi statistik dalam satu rank tier agar
 * klasifikasi sinyal meta (Trap Pick / Hidden Gem) adaptif antar-tier.
 */
export function computeTierContext(stats = []) {
  const valid = []
  for (const s of stats) {
    if (!s || s.win_rate == null) continue
    valid.push({
      wr: Number(s.win_rate),
      pr: s.pick_rate != null ? Number(s.pick_rate) : 0,
      br: s.ban_rate != null ? Number(s.ban_rate) : 0,
    })
  }
  if (valid.length === 0) {
    return { count: 0, avgWr: 50, wrP25: 48, wrP75: 52, prMedian: 0.65, prP75: 1.0, brP75: 15 }
  }

  const wrs = valid.map((v) => v.wr).sort((a, b) => a - b)
  const prs = valid.map((v) => v.pr).sort((a, b) => a - b)
  const brs = valid.map((v) => v.br).sort((a, b) => a - b)
  const avgWr = wrs.reduce((acc, v) => acc + v, 0) / wrs.length

  return {
    count: valid.length,
    avgWr: Number(avgWr.toFixed(2)),
    wrP25: Number(computePercentile(wrs, 0.25).toFixed(2)),
    wrP75: Number(computePercentile(wrs, 0.75).toFixed(2)),
    prMedian: Number(computePercentile(prs, 0.5).toFixed(2)),
    prP75: Number(computePercentile(prs, 0.75).toFixed(2)),
    brP75: Number(computePercentile(brs, 0.75).toFixed(2)),
  }
}

/**
 * Klasifikasi sinyal meta relatif terhadap distribusi rank tier aktif:
 * - `trap_pick`: populer (pick rate tinggi / ban tidak ekstrem) namun WR jelas di bawah rata-rata tier.
 * - `hidden_gem`: pick rate rendah/moderat namun WR tinggi & sampel cukup terpercaya.
 * Mengembalikan null bila sampel terlalu kecil atau performa netral.
 */
export function classifyMetaSignal(stat, tierContext = null) {
  if (!stat || stat.win_rate == null) return null

  const wr = Number(stat.win_rate)
  const pr = stat.pick_rate != null ? Number(stat.pick_rate) : 0
  const br = stat.ban_rate != null ? Number(stat.ban_rate) : 0
  const conf =
    stat.sample_confidence != null
      ? Math.max(0, Math.min(1, Number(stat.sample_confidence)))
      : pr / (pr + CONFIDENCE_K_PICK_RATE)

  if (conf < MIN_SIGNAL_CONFIDENCE || pr < MIN_SIGNAL_PICK_RATE) {
    return null
  }

  const ctx =
    tierContext && tierContext.count > 0
      ? tierContext
      : { avgWr: 50, wrP25: 48, wrP75: 52, prMedian: 0.65, prP75: 1.0, brP75: 15 }

  const trapWrThreshold = Math.min(ctx.avgWr - 2.0, ctx.wrP25)
  const isPopularTrap = pr >= Math.max(ctx.prP75, 0.85) || (pr >= ctx.prMedian * 1.15 && br <= Math.max(ctx.brP75, 18))
  if (isPopularTrap && wr <= trapWrThreshold && br < 45) {
    return {
      id: 'trap_pick',
      label: 'Trap Pick',
      shortLabel: 'Trap',
      reason: `Pick tinggi (${pr.toFixed(2)}%) namun WR ${wr.toFixed(1)}% di bawah rata-rata tier (${ctx.avgWr.toFixed(1)}%).`,
    }
  }

  const gemWrThreshold = Math.max(ctx.avgWr + 2.0, ctx.wrP75)
  const isUnderRadar = pr <= Math.max(ctx.prMedian * 0.95, 0.72) && br <= Math.max(ctx.brP75, 12)
  if (isUnderRadar && wr >= gemWrThreshold && conf >= 0.25) {
    return {
      id: 'hidden_gem',
      label: 'Hidden Gem',
      shortLabel: 'Gem',
      reason: `Pick rendah (${pr.toFixed(2)}%) tetapi WR tinggi (${wr.toFixed(1)}%) dengan sampel memadai.`,
    }
  }

  return null
}

export function getTagMatchupMultiplier(source, fallback = TAG_MATCHUP_MULTIPLIER.noneCounter) {
  if (source === 'manual') return TAG_MATCHUP_MULTIPLIER.manual
  if (source === 'hybrid') return TAG_MATCHUP_MULTIPLIER.hybrid
  if (source === 'stats') return TAG_MATCHUP_MULTIPLIER.stats
  return fallback
}

function computePickRateShrink(source, options) {
  if (source === 'manual') return 1.0
  const heroPr = Number(options?.heroPickRate)
  const targetPr = Number(options?.targetPickRate)
  if (!Number.isFinite(heroPr) || !Number.isFinite(targetPr) || heroPr <= 0 || targetPr <= 0) {
    return 1.0
  }
  const prEff = Math.sqrt(heroPr * targetPr)
  const rawShrink = prEff / (prEff + MATCHUP_PR_SHRINK_K)
  if (source === 'hybrid') return 0.5 + 0.5 * rawShrink
  return rawShrink
}

export function getPickRateOpts(statsMapsByTier, heroId, targetId, sourceRankTier = 'all') {
  if (!statsMapsByTier) return null
  const tierKey = sourceRankTier === 'mythic' && statsMapsByTier.mythic?.size > 0 ? 'mythic' : 'all'
  const chosenMap = statsMapsByTier[tierKey] || statsMapsByTier.all || statsMapsByTier
  if (!chosenMap || typeof chosenMap.get !== 'function') return null
  const heroPr = chosenMap.get(heroId)?.pick_rate
  const targetPr = chosenMap.get(targetId)?.pick_rate
  if (heroPr == null || targetPr == null) return null
  return { heroPickRate: Number(heroPr), targetPickRate: Number(targetPr) }
}

export function computePatchAgeDays(releaseDate, referenceDate = null) {
  if (!releaseDate) return null
  const rel = new Date(`${String(releaseDate).slice(0, 10)}T00:00:00Z`)
  if (Number.isNaN(rel.getTime())) return null
  const ref = referenceDate ? new Date(referenceDate) : new Date()
  if (Number.isNaN(ref.getTime())) return null
  const diffMs = Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth(), ref.getUTCDate()) - rel.getTime()
  return Math.max(0, Math.floor(diffMs / 86400000))
}

export function buildStatsMap(heroStats = [], rankTier = 'all', activeWindow = null) {
  const map = new Map()
  const matchedWindow = new Set()
  for (const row of heroStats) {
    if (row.rank_tier !== rankTier) continue
    if (activeWindow && row.time_window === activeWindow) {
      map.set(row.hero_id, row)
      matchedWindow.add(row.hero_id)
      continue
    }
    if (!matchedWindow.has(row.hero_id) && !map.has(row.hero_id)) {
      map.set(row.hero_id, row)
    }
  }
  return map
}

export function buildEffectiveStatsMap(
  heroStats = [],
  rankTier = 'all',
  activeWindow = '7d',
  { releaseDate = null, referenceDate = null } = {}
) {
  const baseMap = buildStatsMap(heroStats, rankTier, activeWindow)
  if (!activeWindow || activeWindow === '15d') return baseMap

  const patchAge = computePatchAgeDays(releaseDate, referenceDate)
  if (patchAge == null || patchAge < MIN_PATCH_AGE_FOR_15D_DAYS) return baseMap

  const map15d = new Map()
  for (const row of heroStats) {
    if (row.rank_tier === rankTier && row.time_window === '15d') {
      map15d.set(row.hero_id, row)
    }
  }
  if (map15d.size === 0) return baseMap

  const blended = new Map()
  for (const [heroId, stat7] of baseMap.entries()) {
    if (stat7.time_window !== activeWindow) {
      blended.set(heroId, stat7)
      continue
    }
    const stat15 = map15d.get(heroId)
    const pr7 = stat7.pick_rate != null ? Number(stat7.pick_rate) : null
    const wr7 = stat7.win_rate != null ? Number(stat7.win_rate) : null
    const wr15 = stat15?.win_rate != null ? Number(stat15.win_rate) : null

    if (
      stat15 &&
      pr7 != null &&
      Number.isFinite(pr7) &&
      pr7 < LOW_PICK_STABILIZE_THRESHOLD &&
      wr7 != null &&
      wr15 != null &&
      Number.isFinite(wr7) &&
      Number.isFinite(wr15)
    ) {
      const w7 = clamp(pr7 / LOW_PICK_STABILIZE_THRESHOLD, 0.25, 1.0)
      const w15 = 1 - w7
      const wrBlend = Number((w7 * wr7 + w15 * wr15).toFixed(2))
      const baseConf =
        stat7.sample_confidence != null
          ? Number(stat7.sample_confidence)
          : pr7 / (pr7 + CONFIDENCE_K_PICK_RATE)
      const confBlend = Number(clamp(baseConf + w15 * 0.15, 0, 1).toFixed(3))
      blended.set(heroId, {
        ...stat7,
        win_rate: wrBlend,
        sample_confidence: confBlend,
        isStabilized15d: true,
        blendWeight15d: Number(w15.toFixed(2)),
        rawWinRate7d: wr7,
        rawWinRate15d: wr15,
      })
    } else {
      blended.set(heroId, stat7)
    }
  }
  return blended
}

export function normalizeMatchupDelta(rawDelta, source = 'stats', options = null) {
  const ds = Number(rawDelta) || 0
  if (ds === 0) return 0
  if (source === 'manual') return ds * 1.15
  const shrink = computePickRateShrink(source, options)
  if (source === 'hybrid') return 5.0 * Math.tanh(ds / 5.0) * 1.05 * shrink
  return 4.6 * Math.tanh(ds / 4.6) * shrink
}

export function buildTagMap(heroTags = []) {
  const map = new Map()
  for (const row of heroTags) {
    if (!row || row.hero_id == null || !row.tag) continue
    const tag = String(row.tag).trim().toLowerCase()
    const weight = Number.isFinite(Number(row.weight)) ? Number(row.weight) : 1
    if (!map.has(row.hero_id)) {
      map.set(row.hero_id, new Map())
    }
    const inner = map.get(row.hero_id)
    inner.set(tag, Math.max(inner.get(tag) || 0, weight))
  }
  return map
}

function matchupTierRank(rowTier, targetTier) {
  const mt = String(rowTier || 'all').toLowerCase()
  const tt = String(targetTier || 'all').toLowerCase()
  if (mt === tt) return 0.3
  if (mt === 'mythic') return 0.2
  if (mt === 'all') return 0.1
  return 0
}

export function buildMatchupIndex(heroMatchups = [], { rankTier = 'all' } = {}) {
  const bestByPair = new Map()
  const allCountersByHero = new Map()
  const allCountersByTarget = new Map()
  const allSynergiesByHero = new Map()
  let synergyCount = 0

  for (const m of heroMatchups) {
    if (m.hero_id == null || m.target_hero_id == null || m.hero_id === m.target_hero_id) continue
    const rel = String(m.relation_type || '').toLowerCase()
    if (rel !== 'counter' && rel !== 'synergy') continue

    const mTier = String(m.rank_tier || 'all').toLowerCase()
    const key = `${m.hero_id}:${m.target_hero_id}:${rel}`
    const existing = bestByPair.get(key)
    const priority =
      m.source === 'manual'
        ? 4
        : m.source === 'hybrid'
          ? 3 + matchupTierRank(mTier, rankTier)
          : 1 + matchupTierRank(mTier, rankTier)
    const existingPriority = existing
      ? existing.source === 'manual'
        ? 4
        : existing.source === 'hybrid'
          ? 3 + matchupTierRank(existing.rank_tier, rankTier)
          : 1 + matchupTierRank(existing.rank_tier, rankTier)
      : 0

    if (!existing || priority > existingPriority) {
      bestByPair.set(key, { ...m, rank_tier: mTier })
    }
  }

  for (const m of bestByPair.values()) {
    if (m.relation_type === 'counter') {
      if (!allCountersByHero.has(m.hero_id)) allCountersByHero.set(m.hero_id, [])
      allCountersByHero.get(m.hero_id).push(m)
      if (!allCountersByTarget.has(m.target_hero_id)) allCountersByTarget.set(m.target_hero_id, [])
      allCountersByTarget.get(m.target_hero_id).push(m)
    } else {
      synergyCount += 1
      if (!allSynergiesByHero.has(m.hero_id)) allSynergiesByHero.set(m.hero_id, [])
      allSynergiesByHero.get(m.hero_id).push(m)
    }
  }

  return {
    bestByPair,
    allCountersByHero,
    allCountersByTarget,
    allSynergiesByHero,
    synergyCount,
  }
}
