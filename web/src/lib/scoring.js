/**
 * Aplikasi ML Plus — Pure JS Scoring Engine (Fase 4)
 * Tanpa dependency React/Supabase agar mudah diuji lewat Node & mudah di-tuning.
 *
 * Rumus utama:
 *   S(h) = w1 * C(h, E) + w2 * Y(h, A) + w3 * B(h, A) + w4 * M(h) + w5 * P(h)
 * Seluruh komponen dinormalisasi ke rentang 0..100 sebelum dikalikan bobot.
 */

import { assignOptimalLanes, laneLabelToApiKey } from './laneAssignment.js'

export const DRAFT_PHASE_WEIGHTS = {
  first_pick: {
    label: 'First Pick',
    description: 'Fokus meta kuat & fleksibilitas aman (musuh baru 0–1 pick).',
    weights: { counter: 0.14, synergy: 0.16, balance: 0.22, meta: 0.34, comfort: 0.14 },
  },
  mid_pick: {
    label: 'Mid Pick',
    description: 'Seimbang antara counter, synergy, dan komposisi tim.',
    weights: { counter: 0.26, synergy: 0.18, balance: 0.24, meta: 0.20, comfort: 0.12 },
  },
  last_pick: {
    label: 'Last Pick',
    description: 'Hukuman tajam ke komposisi musuh & penutup kekurangan tim.',
    weights: { counter: 0.36, synergy: 0.14, balance: 0.26, meta: 0.12, comfort: 0.12 },
  },
}

const CONFIDENCE_K_PICK_RATE = 0.8
const LOW_PICK_RATE_THRESHOLD = 0.3
const MIN_SIGNAL_CONFIDENCE = 0.25
const MIN_SIGNAL_PICK_RATE = 0.2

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

  // Guard sampel minimum agar tidak melabeli noise awal/jarang pick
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

// Aturan pasangan tag counter (kandidat memiliki key -> efektif melawan value)
const TAG_COUNTER_RULES = [
  { heroTags: ['anti_dash'], enemyTags: ['dash', 'high_mobility'], bonus: 18, label: 'Anti-dash' },
  { heroTags: ['anti_heal'], enemyTags: ['regen', 'shield', 'sustain'], bonus: 14, label: 'Anti-heal' },
  { heroTags: ['suppression'], enemyTags: ['dash', 'high_mobility', 'burst'], bonus: 16, label: 'Suppression' },
  { heroTags: ['cc', 'hard_cc'], enemyTags: ['dash', 'high_mobility'], bonus: 9, label: 'CC pengunci' },
  { heroTags: ['anti_tank'], enemyTags: ['frontliner'], bonus: 14, label: 'Anti-tank' },
]

// Aturan pasangan tag synergy ringan bila data synergy otomatis masih terbatas
const TAG_SYNERGY_RULES = [
  { heroTags: ['burst', 'aoe_burst'], allyTags: ['initiator', 'cc', 'aoe_cc', 'hard_cc'], bonus: 9, label: 'Follow-up burst' },
  { heroTags: ['initiator', 'aoe_cc', 'cc'], allyTags: ['burst', 'dps'], bonus: 8, label: 'Set-up combo' },
  { heroTags: ['shield', 'regen'], allyTags: ['frontliner', 'initiator', 'late_scaler'], bonus: 8, label: 'Sustain sekutu' },
  { heroTags: ['frontliner'], allyTags: ['late_scaler', 'poke', 'dps'], bonus: 7, label: 'Badan depan tim' },
]

function clamp(value, min = 0, max = 100) {
  return Math.max(min, Math.min(max, value))
}

function softScale(delta, maxMag = 46, scale = 34) {
  return maxMag * Math.tanh(delta / scale)
}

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

function getPickRateOpts(statsMapsByTier, heroId, targetId, sourceRankTier = 'all') {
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

/**
 * Bangun peta statistik efektif per hero untuk rankTier & activeWindow tertentu.
 * Memisahkan window ketat (anti bocor 15d -> 7d) sekaligus menerapkan
 * Low-Pick Stabilization (blend win_rate 7d + 15d) bila umur patch >= 12 hari
 * dan pick_rate 7d < 0.35%.
 */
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

/**
 * Normalisasi simetris skala `hero_matchups.delta_score` agar outlier statistik
 * (`stats` bisa mencapai 8..10+) tidak menenggelamkan kurasi `manual` (2.8..4.8).
 * Mendukung Empirical Bayes shrinkage opsional berbasis `pick_rate` pasangan
 * untuk `source === 'stats'` (dan bobot separuh untuk `'hybrid'`).
 * Single source of truth untuk scoring.js & laneDuels.js.
 */
export function normalizeMatchupDelta(rawDelta, source = 'stats', options = null) {
  const ds = Number(rawDelta) || 0
  if (ds === 0) return 0
  if (source === 'manual') return ds * 1.15
  const shrink = computePickRateShrink(source, options)
  if (source === 'hybrid') return 5.0 * Math.tanh(ds / 5.0) * 1.05 * shrink
  return 4.6 * Math.tanh(ds / 4.6) * shrink
}

function buildTagMap(heroTags = []) {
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

function buildStatsMap(heroStats = [], rankTier = 'all', activeWindow = null) {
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

function matchupTierRank(rowTier, targetTier) {
  const mt = String(rowTier || 'all').toLowerCase()
  const tt = String(targetTier || 'all').toLowerCase()
  if (mt === tt) return 0.3
  if (mt === 'mythic') return 0.2
  if (mt === 'all') return 0.1
  return 0
}

export function buildMatchupIndex(heroMatchups = [], { rankTier = 'all' } = {}) {
  // key: `${heroId}:${targetHeroId}:${relationType}`
  // manual (rank_tier='all') selalu prioritas tertinggi (4), hybrid (3+tier), stats fallback targetTier->mythic->all (1+tier)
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

export function detectDraftPhase(enemyCount) {
  if (enemyCount <= 1) return 'first_pick'
  if (enemyCount === 2) return 'mid_pick'
  return 'last_pick'
}

export function getEffectiveWeights(phase, prioritizeHeroPool = false) {
  const base = { ...(DRAFT_PHASE_WEIGHTS[phase] || DRAFT_PHASE_WEIGHTS.mid_pick).weights }
  if (!prioritizeHeroPool) return base

  const extra = 0.14
  base.comfort += extra
  const others = ['counter', 'synergy', 'balance', 'meta']
  const otherSum = others.reduce((acc, k) => acc + base[k], 0)
  for (const k of others) {
    base[k] = Number((base[k] * (1 - extra / otherSum)).toFixed(4))
  }
  return base
}

function getHeroTags(tagMap, heroId) {
  return tagMap.get(heroId) || new Map()
}

function hasAnyTag(heroTagMap, candidates) {
  let maxWeight = 0
  for (const t of candidates) {
    const w = heroTagMap.get(t) || 0
    if (w > maxWeight) maxWeight = w
  }
  return maxWeight
}

function matchesLane(hero, lane) {
  if (!lane || lane === 'ALL') return true
  const lanes = Array.isArray(hero.lanes) ? hero.lanes : []
  return lanes.some((l) => l.toLowerCase() === lane.toLowerCase())
}

function computeCounterScore(hero, enemies, tagMap, matchupIndex, { forPrediction = false, allStatsMap = null } = {}) {
  if (!enemies.length) {
    return { score: 50, reasons: [], targets: [] }
  }

  let totalDelta = 0
  const reasons = []
  const targetsById = new Map()
  const heroTags = getHeroTags(tagMap, hero.id)

  for (const enemy of enemies) {
    const directLabel = (dsLabel) => (dsLabel >= 3.5 ? 'Counter kuat' : 'Counter')

    // 1. Direct matchup: hero_id meng-counter target_hero_id (delta_score > 0)
    const direct = matchupIndex.bestByPair.get(`${hero.id}:${enemy.id}:counter`)
    let directDelta = null
    let directSource = null
    let pairDelta = 0
    if (direct) {
      const rawDs = Number(direct.delta_score) || 0
      const prOpts = getPickRateOpts(allStatsMap, hero.id, enemy.id, direct.rank_tier)
      const effDs = normalizeMatchupDelta(rawDs, direct.source, prOpts)
      pairDelta += effDs * 5.4
      if (rawDs > 0) {
        directDelta = rawDs
        directSource = direct.source || 'stats'
        reasons.push({
          priority: 100 + effDs,
          text: `Counter ${enemy.name} (${rawDs > 0 ? '+' : ''}${rawDs.toFixed(2)}%)`,
        })
        targetsById.set(enemy.id, { hero: enemy, delta: rawDs, label: directLabel(rawDs), hasTagLabel: false })
      }
    }

    // Penalti reverse hanya bila direct matchup belum bernilai negatif (cegah double-penalty pada data simetris)
    const reverse = matchupIndex.bestByPair.get(`${enemy.id}:${hero.id}:counter`)
    if (reverse && Number(reverse.delta_score) > 0 && (directDelta != null || !direct || Number(direct.delta_score) >= 0)) {
      const revOpts = getPickRateOpts(allStatsMap, enemy.id, hero.id, reverse.rank_tier)
      const effRev = normalizeMatchupDelta(reverse.delta_score, reverse.source, revOpts)
      pairDelta -= effRev * (direct ? 2.6 : 4.2)
    }

    // 2. Tag mekanik: redam bobot bila direct matchup positif sudah ada (anti double-counting), alasan tetap tampil
    const enemyTags = getHeroTags(tagMap, enemy.id)
    const tagMult =
      directDelta != null && directDelta > 0
        ? getTagMatchupMultiplier(directSource, TAG_MATCHUP_MULTIPLIER.noneCounter)
        : TAG_MATCHUP_MULTIPLIER.noneCounter
    let tagDeltaForPair = 0
    for (const rule of TAG_COUNTER_RULES) {
      const hw = hasAnyTag(heroTags, rule.heroTags)
      const ew = hasAnyTag(enemyTags, rule.enemyTags)
      if (hw > 0 && ew > 0) {
        const bonus = rule.bonus * Math.min(hw, 1.5) * Math.min(ew, 1.5) * tagMult
        tagDeltaForPair += bonus
        reasons.push({
          priority: 70 + bonus,
          text: `${rule.label} vs ${enemy.name}`,
        })
        const existing = targetsById.get(enemy.id)
        if (!existing || !existing.hasTagLabel) {
          targetsById.set(enemy.id, {
            hero: enemy,
            delta: directDelta != null ? Math.max(directDelta, bonus / 10) : bonus / 10,
            label: rule.label,
            hasTagLabel: true,
          })
        }
      }
    }
    // Cap bonus tag per pasangan agar 1 matchup tidak menenggelamkan counter terhadap 2-3 musuh lain
    pairDelta += Math.min(tagDeltaForPair, 18)
    totalDelta += clamp(pairDelta, -24, 28)
  }

  // Untuk prediksi 5v5 gunakan rata-rata per musuh (hindari inflasi sqrt(5) pada grade S/A)
  const divisor = forPrediction ? Math.max(1, enemies.length) : Math.max(1, Math.sqrt(enemies.length))
  const scaledDelta = totalDelta / divisor
  const score = forPrediction
    ? clamp(50 + softScale(scaledDelta, 44, 18))
    : clamp(50 + softScale(scaledDelta, 48, 32))
  const targets = [...targetsById.values()].sort((a, b) => b.delta - a.delta).slice(0, 3)
  return { score, reasons, targets }
}

function computeSynergyScore(hero, allies, tagMap, matchupIndex, { forPrediction = false, allStatsMap = null } = {}) {
  if (!allies.length) {
    return { score: 50, reasons: [], targets: [] }
  }

  let totalDelta = 0
  const reasons = []
  const targetsById = new Map()
  const heroTags = getHeroTags(tagMap, hero.id)

  for (const ally of allies) {
    const m1 = matchupIndex.bestByPair.get(`${hero.id}:${ally.id}:synergy`)
    const m2 = matchupIndex.bestByPair.get(`${ally.id}:${hero.id}:synergy`)
    const syn = m1 || m2
    let synDelta = null
    let synSource = null
    let pairDelta = 0
    if (syn) {
      const rawDs = Number(syn.delta_score) || 0
      const prOpts = getPickRateOpts(allStatsMap, hero.id, ally.id, syn.rank_tier)
      const effDs = normalizeMatchupDelta(rawDs, syn.source, prOpts)
      pairDelta += effDs * 5.6
      if (rawDs > 0) {
        synDelta = rawDs
        synSource = syn.source || 'stats'
        reasons.push({
          priority: 85 + effDs,
          text: `Sinergi ${ally.name} (+${rawDs.toFixed(1)})`,
        })
        targetsById.set(ally.id, {
          hero: ally,
          delta: rawDs,
          label: rawDs >= 3.5 ? 'Sinergi kuat' : 'Sinergi',
          hasTagLabel: false,
        })
      }
    }

    const allyTags = getHeroTags(tagMap, ally.id)
    const tagMult =
      synDelta != null && synDelta > 0
        ? getTagMatchupMultiplier(synSource, TAG_MATCHUP_MULTIPLIER.noneSynergy)
        : TAG_MATCHUP_MULTIPLIER.noneSynergy
    let tagDeltaForPair = 0
    for (const rule of TAG_SYNERGY_RULES) {
      const hw = hasAnyTag(heroTags, rule.heroTags)
      const aw = hasAnyTag(allyTags, rule.allyTags)
      if (hw > 0 && aw > 0) {
        const bonus = rule.bonus * tagMult
        tagDeltaForPair += bonus
        reasons.push({
          priority: 45 + bonus,
          text: `${rule.label} bersama ${ally.name}`,
        })
        const existing = targetsById.get(ally.id)
        if (!existing || !existing.hasTagLabel) {
          targetsById.set(ally.id, {
            hero: ally,
            delta: synDelta != null ? Math.max(synDelta, bonus / 10) : bonus / 10,
            label: rule.label,
            hasTagLabel: true,
          })
        }
      }
    }
    pairDelta += Math.min(tagDeltaForPair, 12)
    totalDelta += clamp(pairDelta, -14, 22)
  }

  const divisor = forPrediction ? Math.max(1, allies.length) : Math.max(1, Math.sqrt(allies.length))
  const score = forPrediction
    ? clamp(50 + softScale(totalDelta / divisor, 40, 18))
    : clamp(50 + softScale(totalDelta / divisor, 48, 30))
  const targets = [...targetsById.values()].sort((a, b) => b.delta - a.delta).slice(0, 2)
  return { score, reasons, targets }
}

function computeBalanceScore(hero, allies, tagMap, targetLane) {
  let score = 50
  const reasons = []
  const heroTags = getHeroTags(tagMap, hero.id)
  const roles = (hero.roles || []).map((r) => r.toLowerCase())

  // Kesesuaian lane yang sedang ingin diisi + penalti duplikasi lane saat targetLane === 'ALL'
  if (targetLane && targetLane !== 'ALL') {
    if (matchesLane(hero, targetLane)) {
      score += 22
      reasons.push({ priority: 60, text: `Cocok untuk ${targetLane}` })
    } else {
      score -= 28
    }
  } else if (allies.length >= 1) {
    const filledPrimaryLanes = new Map()
    for (const ally of allies) {
      const primary = String(ally.lanes?.[0] || '').trim().toLowerCase()
      if (primary) filledPrimaryLanes.set(primary, (filledPrimaryLanes.get(primary) || 0) + 1)
    }
    const candidateLanes = (Array.isArray(hero.lanes) ? hero.lanes : [])
      .map((l) => String(l || '').trim().toLowerCase())
      .filter(Boolean)
    if (candidateLanes.length > 0) {
      const hasOpenLane = candidateLanes.some((l) => !filledPrimaryLanes.has(l))
      const primaryTaken = filledPrimaryLanes.get(candidateLanes[0]) || 0
      if (!hasOpenLane) {
        const isCriticalDup = ['gold lane', 'jungle', 'roam'].includes(candidateLanes[0]) && allies.length >= 2
        score -= isCriticalDup ? 26 : 18
      } else if (primaryTaken > 0) {
        score -= 2
      }
    }
  }

  // Hitung komposisi tim saat ini
  let magicCount = 0
  let physicalCount = 0
  let frontlinerCount = 0
  let ccCount = 0
  let waveClearCount = 0
  const spikes = { early: 0, mid: 0, late: 0 }

  for (const ally of allies) {
    const dt = (ally.damage_type || '').toLowerCase()
    const aRoles = (ally.roles || []).map((r) => r.toLowerCase())
    const aTags = getHeroTags(tagMap, ally.id)
    if (dt === 'mixed') {
      magicCount += 0.5
      physicalCount += 0.5
    } else if (dt === 'magic' || aRoles.includes('mage')) {
      magicCount += 1
    } else if (dt === 'physical') {
      physicalCount += 1
    }
    if (hasAnyTag(aTags, ['frontliner', 'initiator']) > 0 || aRoles.includes('tank')) {
      frontlinerCount += 1
    }
    if (hasAnyTag(aTags, ['cc', 'hard_cc', 'aoe_cc', 'suppression']) > 0) {
      ccCount += 1
    }
    if (hasAnyTag(aTags, ['wave_clear', 'split_push']) > 0) {
      waveClearCount += 1
    }
    if (ally.power_spike && spikes[ally.power_spike] != null) {
      spikes[ally.power_spike] += 1
    }
  }

  const hDt = (hero.damage_type || '').toLowerCase()
  const isMagicHero = hDt !== 'mixed' && (hDt === 'magic' || roles.includes('mage'))
  const isPhysicalHero = hDt === 'physical'

  // Keseimbangan damage type
  if (allies.length >= 1) {
    if (magicCount === 0 && (isMagicHero || hDt === 'mixed')) {
      score += isMagicHero ? 24 : 12
      reasons.push({ priority: 82, text: 'Menambah magic damage tim' })
    } else if (physicalCount === 0 && (isPhysicalHero || hDt === 'mixed')) {
      score += isPhysicalHero ? 20 : 10
      reasons.push({ priority: 78, text: 'Menambah physical damage tim' })
    } else if (magicCount >= 3 && isPhysicalHero) {
      score += 10
      reasons.push({ priority: 55, text: 'Menyeimbangkan damage tim' })
    } else if (physicalCount >= 3 && isMagicHero) {
      score += 10
      reasons.push({ priority: 55, text: 'Menyeimbangkan damage tim' })
    }
  }

  // Kebutuhan frontliner / initiator
  const isFrontliner =
    hasAnyTag(heroTags, ['frontliner', 'initiator']) > 0 || roles.includes('tank')
  if (allies.length >= 1 && frontlinerCount === 0 && isFrontliner) {
    score += 16
    reasons.push({ priority: 75, text: 'Menambah frontliner tim' })
  }

  // Kebutuhan CC
  const hasCC = hasAnyTag(heroTags, ['cc', 'hard_cc', 'aoe_cc', 'suppression']) > 0
  if (allies.length >= 1 && ccCount < 2 && hasCC) {
    score += 10
    reasons.push({ priority: 64, text: 'Menambah CC tim' })
  }

  // Kebutuhan wave clear / push
  if (allies.length >= 2 && waveClearCount === 0 && hasAnyTag(heroTags, ['wave_clear', 'split_push']) > 0) {
    score += 8
    reasons.push({ priority: 50, text: 'Bantu wave clear/push' })
  }

  // Keseimbangan kurva power spike
  if (allies.length >= 2 && hero.power_spike) {
    if (hero.power_spike === 'early' && spikes.early === 0 && spikes.late >= 2) {
      score += 6
      reasons.push({ priority: 44, text: 'Jaga tempo early game' })
    } else if (hero.power_spike === 'late' && spikes.late === 0 && spikes.early >= 2) {
      score += 6
      reasons.push({ priority: 44, text: 'Beri asuransi late game' })
    }
  }

  // Bonus fleksibilitas untuk First Pick
  if (allies.length === 0 && ((hero.lanes || []).length >= 2 || hasAnyTag(heroTags, ['flex']) > 0)) {
    score += 8
  }

  return { score: clamp(score), reasons }
}

function computeMetaScore(stat) {
  if (!stat) {
    return { score: 50, alpha: 0, isLowSample: true, isTrendingUp: false, reasons: [] }
  }

  const wr = stat.win_rate != null ? Number(stat.win_rate) : 50
  const pr = stat.pick_rate != null ? Number(stat.pick_rate) : 0
  const br = stat.ban_rate != null ? Number(stat.ban_rate) : 0
  const trendBan = stat.trend_delta_ban != null ? Number(stat.trend_delta_ban) : 0
  const trendPick = stat.trend_delta_pick != null ? Number(stat.trend_delta_pick) : 0

  // Bobot kepercayaan sampel / cold-start: alpha = sample_confidence atau n/(n+k)
  const alpha =
    stat.sample_confidence != null
      ? Math.max(0, Math.min(1, Number(stat.sample_confidence)))
      : pr / (pr + CONFIDENCE_K_PICK_RATE)

  // Soft-cap tanh agar hero S+ tetap terpisah rapi dari S/A (tidak menumpuk di plafon 100)
  const wrPart = (wr - 50) * 4.5
  const banPart = Math.min(br, 65) * 0.28
  const pickPart = Math.min(pr, 4.5) * 2.2
  const trendPart = Math.max(-6, Math.min(10, trendBan * 0.8 + trendPick * 2.5))
  const rawStatScore = clamp(50 + softScale(wrPart + banPart + pickPart + trendPart, 46, 38))

  // Shrinkage ke netral (50) saat sampel kecil
  const isLowSample = pr < LOW_PICK_RATE_THRESHOLD || alpha < 0.35
  const effectiveAlpha = pr < LOW_PICK_RATE_THRESHOLD ? Math.min(alpha, 0.3) : alpha
  const score = clamp(effectiveAlpha * rawStatScore + (1 - effectiveAlpha) * 50)

  const reasons = []
  const isTrendingUp = trendBan >= 2 || trendPick >= 0.35
  if (isTrendingUp) {
    reasons.push({ priority: 66, text: 'Tren meta sedang naik' })
  }

  return { score, alpha: effectiveAlpha, isLowSample, isTrendingUp, reasons }
}

function computeComfortScore(hero, heroPool, targetLane) {
  if (!heroPool || typeof heroPool !== 'object') {
    return { score: 50, inPool: false, reasons: [] }
  }

  if (targetLane && targetLane !== 'ALL') {
    const inTargetLane = (heroPool[targetLane] || []).includes(hero.slug)
    if (inTargetLane) {
      return {
        score: 100,
        inPool: true,
        reasons: [{ priority: 72, text: `Hero andalan ${targetLane}` }],
      }
    }
  }

  for (const list of Object.values(heroPool)) {
    if (Array.isArray(list) && list.includes(hero.slug)) {
      return {
        score: targetLane && targetLane !== 'ALL' ? 70 : 100,
        inPool: true,
        reasons: [{ priority: 68, text: 'Ada di Hero Pool' }],
      }
    }
  }

  return { score: 40, inPool: false, reasons: [] }
}

function dedupReasons(reasons, limit = 3) {
  const seen = new Set()
  return reasons
    .sort((a, b) => b.priority - a.priority)
    .filter((r) => {
      if (!r?.text || seen.has(r.text)) return false
      seen.add(r.text)
      return true
    })
    .slice(0, limit)
    .map((r) => r.text)
}

/**
 * Hitung daftar rekomendasi Pick terurut untuk seluruh kandidat hero yang tersedia.
 */
export function getDraftRecommendations({
  heroes = [],
  heroTags = [],
  heroStats = [],
  heroMatchups = [],
  draft = { allyBans: [], enemyBans: [], allyPicks: [], enemyPicks: [] },
  heroPool = {},
  rankTier = 'all',
  activeWindow = null,
  releaseDate = null,
  dataStatus = 'live',
  targetLane = 'ALL',
  targetRole = 'ALL',
  prioritizeHeroPool = false,
  limit = 10,
}) {
  const bySlug = new Map(heroes.map((h) => [h.slug, h]))
  const usedSlugs = new Set([
    ...(draft.allyBans || []),
    ...(draft.enemyBans || []),
    ...(draft.allyPicks || []),
    ...(draft.enemyPicks || []),
  ].filter(Boolean))

  const allies = (draft.allyPicks || []).map((s) => bySlug.get(s)).filter(Boolean)
  const enemies = (draft.enemyPicks || []).map((s) => bySlug.get(s)).filter(Boolean)

  const tagMap = buildTagMap(heroTags)
  const statsMap = buildEffectiveStatsMap(heroStats, rankTier, activeWindow, { releaseDate })
  const statsMapsByTier = {
    all: buildStatsMap(heroStats, 'all', activeWindow),
    mythic: buildStatsMap(heroStats, 'mythic', activeWindow),
  }
  const tierContext = computeTierContext([...statsMap.values()])
  const matchupIndex = buildMatchupIndex(heroMatchups, { rankTier })
  const byId = new Map(heroes.map((h) => [h.id, h]))
  const usedIds = new Set([...usedSlugs].map((s) => bySlug.get(s)?.id).filter((id) => id != null))
  const phase = detectDraftPhase(enemies.length)
  const weights = getEffectiveWeights(phase, prioritizeHeroPool)

  const candidates = []
  const roleFilterLower = targetRole && targetRole !== 'ALL' ? targetRole.toLowerCase() : null
  for (const hero of heroes) {
    if (hero.is_active === false || usedSlugs.has(hero.slug)) continue
    if (roleFilterLower) {
      const roles = Array.isArray(hero.roles) ? hero.roles : []
      if (!roles.some((r) => r.toLowerCase() === roleFilterLower)) continue
    }

    const stat = statsMap.get(hero.id) || null
    const metaSignal = classifyMetaSignal(stat, tierContext)
    const counter = computeCounterScore(hero, enemies, tagMap, matchupIndex, { allStatsMap: statsMapsByTier })
    const synergy = computeSynergyScore(hero, allies, tagMap, matchupIndex, { allStatsMap: statsMapsByTier })
    const balance = computeBalanceScore(hero, allies, tagMap, targetLane)
    const meta = computeMetaScore(stat)
    const comfort = computeComfortScore(hero, heroPool, targetLane)

    // Blind-pick exposure penalty hanya saat slot musuh masih terbuka (first_pick & mid_pick)
    let exposurePenalty = 0
    let topExposureHero = null
    if (phase === 'first_pick' || phase === 'mid_pick') {
      const openIncoming = (matchupIndex.allCountersByTarget.get(hero.id) || [])
        .filter((m) => !usedIds.has(m.hero_id) && m.hero_id !== hero.id && Number(m.delta_score) > 0)
        .map((m) => ({
          heroId: m.hero_id,
          eff: normalizeMatchupDelta(
            m.delta_score,
            m.source,
            getPickRateOpts(statsMapsByTier, m.hero_id, hero.id, m.rank_tier)
          ),
        }))
        .sort((a, b) => b.eff - a.eff)
        .slice(0, 3)

      if (openIncoming.length > 0) {
        const sumTop3 = openIncoming.reduce((acc, item) => acc + item.eff, 0)
        const avgOver3 = sumTop3 / 3
        const isFirst = phase === 'first_pick'
        exposurePenalty = Math.min(isFirst ? 6.0 : 3.5, avgOver3 * (isFirst ? 1.55 : 0.95))
        topExposureHero = byId.get(openIncoming[0].heroId) || null
      }
    }

    const rawTotal =
      weights.counter * counter.score +
      weights.synergy * synergy.score +
      weights.balance * balance.score +
      weights.meta * meta.score +
      weights.comfort * comfort.score
    const total = Math.max(0, rawTotal - exposurePenalty)

    const hasManualTags = tagMap.has(hero.id)
    const allReasons = [
      ...counter.reasons,
      ...synergy.reasons,
      ...balance.reasons,
      ...meta.reasons,
      ...comfort.reasons,
    ]
    if (exposurePenalty >= 3.0 && topExposureHero) {
      allReasons.push({ priority: 55, text: `Rawan counter: ${topExposureHero.name}` })
    }
    const reasons = dedupReasons(allReasons, 3)

    const badges = []
    if (counter.score >= 64) badges.push('Strong Counter')
    if (comfort.inPool) badges.push('Hero Andalan')
    if (meta.isTrendingUp) badges.push('Tren Naik')
    if (dataStatus === 'early_patch') badges.push('Data Patch Awal')
    if (!hasManualTags) badges.push('Belum Ada Tag')
    if (meta.isLowSample) badges.push('Sampel Kecil')

    candidates.push({
      hero,
      stat,
      metaSignal,
      score: Number(total.toFixed(1)),
      components: {
        counter: Number(counter.score.toFixed(1)),
        synergy: Number(synergy.score.toFixed(1)),
        balance: Number(balance.score.toFixed(1)),
        meta: Number(meta.score.toFixed(1)),
        comfort: Number(comfort.score.toFixed(1)),
      },
      reasons,
      badges,
      counterTargets: counter.targets,
      synergyTargets: synergy.targets,
      exposurePenalty: Number(exposurePenalty.toFixed(1)),
      hasManualTags,
      inPool: comfort.inPool,
      isLowSample: meta.isLowSample,
      matchesTargetLane: matchesLane(hero, targetLane),
    })
  }

  candidates.sort((a, b) => b.score - a.score)

  return {
    phase,
    phaseLabel: DRAFT_PHASE_WEIGHTS[phase].label,
    phaseDescription: DRAFT_PHASE_WEIGHTS[phase].description,
    weights,
    limitedSynergyData: matchupIndex.synergyCount < 20,
    totalCandidates: candidates.length,
    recommendations: candidates.slice(0, limit),
  }
}

/**
 * Rekomendasi Smart Ban berdasarkan meta ban rate + trend + ancaman ke tim/Hero Pool.
 */
export function getSmartBanRecommendations({
  heroes = [],
  heroMatchups = [],
  heroStats = [],
  draft = { allyBans: [], enemyBans: [], allyPicks: [], enemyPicks: [] },
  heroPool = {},
  rankTier = 'all',
  activeWindow = null,
  releaseDate = null,
  targetRole = 'ALL',
  prioritizeHeroPool = true,
  allowCrossTeamBan = true,
  limit = 10,
}) {
  const bySlug = new Map(heroes.map((h) => [h.slug, h]))
  const usedSlugs = new Set([
    ...(draft.allyBans || []),
    ...(allowCrossTeamBan ? [] : draft.enemyBans || []),
    ...(draft.allyPicks || []),
    ...(draft.enemyPicks || []),
  ].filter(Boolean))

  const poolSlugs = new Set()
  for (const list of Object.values(heroPool || {})) {
    if (Array.isArray(list)) {
      for (const s of list) poolSlugs.add(s)
    }
  }

  const protectedHeroes = [
    ...(draft.allyPicks || []).map((s) => bySlug.get(s)).filter(Boolean),
    ...heroes.filter((h) => poolSlugs.has(h.slug) && !(draft.allyPicks || []).includes(h.slug)),
  ]
  const protectedIds = new Map(protectedHeroes.map((h) => [h.id, h]))

  const statsMap = buildEffectiveStatsMap(heroStats, rankTier, activeWindow, { releaseDate })
  const statsMapsByTier = {
    all: buildStatsMap(heroStats, 'all', activeWindow),
    mythic: buildStatsMap(heroStats, 'mythic', activeWindow),
  }
  const matchupIndex = buildMatchupIndex(heroMatchups, { rankTier })

  const results = []
  const roleFilterLower = targetRole && targetRole !== 'ALL' ? targetRole.toLowerCase() : null
  for (const hero of heroes) {
    if (hero.is_active === false || usedSlugs.has(hero.slug)) continue
    if (roleFilterLower) {
      const roles = Array.isArray(hero.roles) ? hero.roles : []
      if (!roles.some((r) => r.toLowerCase() === roleFilterLower)) continue
    }

    const stat = statsMap.get(hero.id)
    const banRate = stat?.ban_rate != null ? Number(stat.ban_rate) : 0
    const pickRate = stat?.pick_rate != null ? Number(stat.pick_rate) : 0
    const trendBan = stat?.trend_delta_ban != null ? Number(stat.trend_delta_ban) : 0
    const wr = stat?.win_rate != null ? Number(stat.win_rate) : 50
    const conf =
      stat?.sample_confidence != null
        ? Math.max(0, Math.min(1, Number(stat.sample_confidence)))
        : pickRate / (pickRate + CONFIDENCE_K_PICK_RATE)

    // Soft-cap banRate agar tidak mendominasi mutlak; WR dua arah meredam Trap Pick tanpa membunuh hero high-skill (mis. Fanny ~48.5%); trendBan dishrink sampel kecil
    const banPart = 60 * Math.tanh(banRate / 58)
    const trendPart = Math.max(0, trendBan) * 3.2 * Math.max(0.45, conf)
    const wrAdj = clamp((wr - 50) * 1.9, -12, 16)
    let score = Math.max(0, banPart + trendPart + wrAdj)
    const reasons = []

    if (trendBan >= 2 && conf >= 0.35) {
      reasons.push(`Lonjakan ban (+${trendBan.toFixed(1)}%)`)
    }

    // Ancaman counter terhadap allyPicks atau hero pool pengguna
    const outgoingCounters = matchupIndex.allCountersByHero.get(hero.id) || []
    let maxThreat = null
    for (const m of outgoingCounters) {
      const target = protectedIds.get(m.target_hero_id)
      const rawDs = Number(m.delta_score) || 0
      const effDs = normalizeMatchupDelta(
        rawDs,
        m.source,
        getPickRateOpts(statsMapsByTier, hero.id, m.target_hero_id, m.rank_tier)
      )
      if (target && rawDs > 0) {
        const isPicked = (draft.allyPicks || []).includes(target.slug)
        if (!isPicked && !prioritizeHeroPool) continue
        const threatWeight = isPicked ? 7.8 : 4.2
        score += Math.min(effDs * threatWeight, isPicked ? 36 : 22)
        if (!maxThreat || effDs * threatWeight > maxThreat.weight) {
          maxThreat = { target, ds: rawDs, isPicked, weight: effDs * threatWeight }
        }
      }
    }

    if (maxThreat) {
      reasons.unshift(
        `Ancam ${maxThreat.target.name}${maxThreat.isPicked ? ' (tim)' : ' (pool)'}`
      )
    } else if (banRate > 0) {
      reasons.push(`Ban ${banRate.toFixed(0)}% · WR ${wr.toFixed(1)}%`)
    } else {
      reasons.push(`WR ${wr.toFixed(1)}%`)
    }

    results.push({
      hero,
      stat,
      score: Number(score.toFixed(1)),
      banRate,
      trendBan,
      reasons: reasons.slice(0, 2),
      isPoolThreat: Boolean(maxThreat),
    })
  }

  results.sort((a, b) => b.score - a.score)
  return results.slice(0, limit)
}

/**
 * Hitung profil kekuatan komposisi satu tim (Blue atau Red) untuk Team Power Meter.
 * Mengembalikan skor 0..100 untuk Early, Late, CC, Frontline, serta % Magic/Physical.
 */
export function computeTeamProfile({ heroSlugs = [], heroes = [], heroTags = [] }) {
  const bySlug = new Map(heroes.map((h) => [h.slug, h]))
  const team = (heroSlugs || []).map((s) => bySlug.get(s)).filter(Boolean)

  if (team.length === 0) {
    return {
      count: 0,
      early: 0,
      late: 0,
      cc: 0,
      frontline: 0,
      sustain: 0,
      magicPct: 0,
      physicalPct: 0,
    }
  }

  const tagMap = buildTagMap(heroTags)
  let early = 0
  let late = 0
  let cc = 0
  let frontline = 0
  let sustain = 0
  let magic = 0
  let physical = 0

  for (const h of team) {
    const tags = getHeroTags(tagMap, h.id)
    const roles = (h.roles || []).map((r) => r.toLowerCase())
    const spike = (h.power_spike || 'mid').toLowerCase()

    if (spike === 'early') early += 1.25
    else if (spike === 'mid') {
      early += 0.55
      late += 0.55
    } else if (spike === 'late') late += 1.35
    else {
      early += 0.5
      late += 0.5
    }

    if (hasAnyTag(tags, ['early_bully']) > 0) early += 0.65
    if (hasAnyTag(tags, ['late_scaler']) > 0) late += 0.65

    const ccW = hasAnyTag(tags, ['suppression', 'hard_cc', 'aoe_cc', 'cc'])
    if (ccW > 0) cc += Math.min(ccW, 1.5)

    const frontW = hasAnyTag(tags, ['frontliner', 'initiator'])
    if (frontW > 0 || roles.includes('tank')) frontline += Math.max(frontW, 1.0)

    const susW = hasAnyTag(tags, ['regen', 'shield', 'sustain'])
    if (susW > 0) sustain += Math.min(susW, 1.5)

    const dt = (h.damage_type || '').toLowerCase()
    if (dt === 'magic' || roles.includes('mage')) magic += 1
    else if (dt === 'mixed') {
      magic += 0.5
      physical += 0.5
    } else if (dt === 'physical') physical += 1
  }

  const totalDmg = magic + physical
  const magicPct = totalDmg > 0 ? Math.round((magic / totalDmg) * 100) : 0
  const physicalPct = totalDmg > 0 ? 100 - magicPct : 0

  return {
    count: team.length,
    early: Math.round(clamp((early / 5.5) * 100)),
    late: Math.round(clamp((late / 5.5) * 100)),
    cc: Math.round(clamp((cc / 4.8) * 100)),
    frontline: Math.round(clamp((frontline / 3.4) * 100)),
    sustain: Math.round(clamp((sustain / 4.2) * 100)),
    magicPct,
    physicalPct,
  }
}

function scoreToGrade(score) {
  if (score >= 68) return 'S'
  if (score >= 56) return 'A'
  if (score >= 44) return 'B'
  return 'C'
}

function evaluateCompositionGaps(team, profile, tagMap, opponents, oppProfile) {
  const gaps = []
  const n = team.length
  if (n === 0) return gaps

  const countWithTag = (list, tags) =>
    list.filter((h) => hasAnyTag(getHeroTags(tagMap, h.id), tags) > 0).length

  const hasRole = (list, roleName) =>
    list.some((h) => (h.roles || []).some((r) => r.toLowerCase() === roleName.toLowerCase()))

  const hasAntiHealHero = countWithTag(team, ['anti_heal']) > 0
  const hasAntiDash = countWithTag(team, ['anti_dash', 'suppression']) > 0
  const hasAntiTank = countWithTag(team, ['anti_tank']) > 0
  const hasInitiator = countWithTag(team, ['initiator']) > 0
  const hasWaveClear = countWithTag(team, ['wave_clear']) > 0
  const hasSplitPush = countWithTag(team, ['split_push']) > 0
  const hasDps = countWithTag(team, ['dps']) > 0 || hasRole(team, 'marksman')
  const hasPoke = countWithTag(team, ['poke']) > 0
  const hasBurst = countWithTag(team, ['burst', 'aoe_burst']) > 0
  const hasHardCc = countWithTag(team, ['hard_cc', 'aoe_cc', 'suppression']) > 0

  const oppList = opponents || []
  const oppSustainCount = countWithTag(oppList, ['regen', 'shield', 'sustain'])
  const oppDashCount = countWithTag(oppList, ['dash', 'high_mobility'])
  const oppFrontCount = countWithTag(oppList, ['frontliner'])
  const oppSetupCount = countWithTag(oppList, ['aoe_cc', 'initiator'])
  const oppBurstCount = countWithTag(oppList, ['burst', 'aoe_burst'])

  // 1. Kerentanan langsung terhadap musuh (danger / warn)
  if (oppProfile && oppProfile.count >= 2 && (oppProfile.sustain >= 48 || oppSustainCount >= 2)) {
    gaps.push({
      tone: hasAntiHealHero ? 'info' : 'warn',
      text: hasAntiHealHero ? 'Lengkapi Item Anti-Heal' : 'Butuh Item Anti-Heal',
      tip: hasAntiHealHero
        ? 'Tim sudah punya anti-heal bawaan, tetap lengkapi item Anti-Heal (Dominance Ice / Glowing Wand / Sea Halberd) agar regen & shield musuh tertekan penuh.'
        : 'Siapkan item Anti-Heal sesuai role (Dominance Ice / Glowing Wand / Sea Halberd) untuk memotong regen & shield musuh.',
    })
  }
  if (oppDashCount >= 2 && !hasAntiDash) {
    gaps.push({
      tone: 'danger',
      text: 'Rentan Dive & Dash',
      tip: 'Musuh sangat lincah; pertimbangkan Khufra, Minsitthar, Phoveus, Franco, atau Kaja.',
    })
  }
  if ((oppFrontCount >= 2 || (oppProfile && oppProfile.frontline >= 55)) && !hasAntiTank) {
    gaps.push({
      tone: 'danger',
      text: 'Sulit Tembus Tank',
      tip: 'Tambah hero anti-tank (Karrie, Lunox, Valir) atau item penetrasi / %HP.',
    })
  }
  if (oppSetupCount >= 2 && oppProfile && oppProfile.cc >= 50) {
    gaps.push({
      tone: 'danger',
      text: 'Rawan Combo CC',
      tip: 'Musuh punya banyak set-up teamfight; pertimbangkan Diggie atau spell Purify.',
    })
  }
  if (oppBurstCount >= 2 && n >= 2 && profile.frontline < 35 && profile.sustain < 35) {
    gaps.push({
      tone: 'danger',
      text: 'Rawan Burst Instan',
      tip: 'Komposisi terlalu empuk; siapkan Athena Shield, Antique Cuirass, atau Winter Crown.',
    })
  }

  // 2. Ketidakseimbangan komposisi internal (warn)
  if (n >= 2 && profile.magicPct === 0) {
    gaps.push({
      tone: 'warn',
      text: 'Kurang Magic Dmg',
      tip: 'Semua damage fisik; musuh sangat mudah menumpuk Physical Defense.',
    })
  } else if (n >= 2 && profile.physicalPct === 0) {
    gaps.push({
      tone: 'warn',
      text: 'Kurang Physical Dmg',
      tip: 'Semua damage magic; musuh mudah menahan dengan Magic Defense.',
    })
  } else if (n >= 4 && profile.magicPct <= 20) {
    gaps.push({
      tone: 'warn',
      text: 'Magic Dmg Tipis',
      tip: 'Porsi magic kecil — pertimbangkan mage burst/DPS agar item defense musuh terbagi.',
    })
  } else if (n >= 4 && profile.physicalPct <= 20) {
    gaps.push({
      tone: 'warn',
      text: 'Physical Dmg Tipis',
      tip: 'Porsi physical kecil — bisa menyulitkan push turret dan Lord cepat.',
    })
  }

  if (n >= 3 && profile.frontline < 30) {
    gaps.push({
      tone: 'warn',
      text: 'Tanpa Frontliner',
      tip: 'Kurang badan depan untuk membuka semak, zona Turtle/Lord, dan menahan damage.',
    })
  }
  if (n >= 3 && !hasInitiator) {
    gaps.push({
      tone: 'warn',
      text: 'Minim Inisiator',
      tip: 'Sulit memicu teamfight saat musuh bermain disiplin di belakang.',
    })
  }
  if (n >= 3 && (profile.cc < 30 || !hasHardCc)) {
    gaps.push({
      tone: 'warn',
      text: 'Minim Hard CC',
      tip: 'Sulit mengunci core lincah atau memutus skill channeling musuh.',
    })
  }
  if (n >= 3 && profile.early < 28 && profile.late >= 48) {
    gaps.push({
      tone: 'warn',
      text: 'Lemah Early Game',
      tip: 'Main aman & hindari war berlebihan sebelum item inti selesai.',
    })
  }
  if (n >= 3 && profile.late < 28 && profile.early >= 48) {
    gaps.push({
      tone: 'warn',
      text: 'Rawan Kalah Late',
      tip: 'Wajib snowball & akhiri game lebih cepat sebelum musuh full item.',
    })
  }

  // 3. Utilitas & objektif (info)
  if (n >= 3 && !hasDps) {
    gaps.push({
      tone: 'info',
      text: 'Minim DPS / Lord',
      tip: 'Kurang sumber sustained damage untuk menghancurkan turret dan objektif besar.',
    })
  }
  if (n >= 4 && !hasWaveClear) {
    gaps.push({
      tone: 'info',
      text: 'Wave Clear Tipis',
      tip: 'Agak sulit menahan tekanan minion/Lord saat sedang bertahan di base.',
    })
  }
  if (n >= 4 && !hasPoke && !hasBurst) {
    gaps.push({
      tone: 'info',
      text: 'Minim Poke / Burst',
      tip: 'Kurang alat cicil HP atau eksekusi instan sebelum kontes objektif.',
    })
  }
  if (n >= 4 && !hasSplitPush) {
    gaps.push({
      tone: 'info',
      text: 'Minim Split Push',
      tip: 'Opsi lane samping terbatas jika tim kalah kekuatan 5v5.',
    })
  }

  const toneRank = { danger: 0, warn: 1, info: 2 }
  gaps.sort((a, b) => (toneRank[a.tone] ?? 9) - (toneRank[b.tone] ?? 9))
  return gaps.slice(0, 8)
}

function evaluateSideScore({
  team,
  opponents,
  profile,
  tagMap,
  matchupIndex,
  statMap,
  allStatsMap,
  activePatch,
}) {
  if (team.length === 0) {
    return { total: 0, meta: 50, counter: 50, synergy: 50, balance: 50 }
  }

  let metaSum = 0
  let counterSum = 0
  let synergySum = 0

  for (const hero of team) {
    const stat = statMap.get(hero.id) || null
    const m = computeMetaScore(stat)
    metaSum += m.score

    if (opponents.length > 0) {
      const c = computeCounterScore(hero, opponents, tagMap, matchupIndex, { forPrediction: true, allStatsMap })
      counterSum += c.score
    } else {
      counterSum += 50
    }

    const allies = team.filter((a) => a.id !== hero.id)
    if (allies.length > 0) {
      const y = computeSynergyScore(hero, allies, tagMap, matchupIndex, { forPrediction: true, allStatsMap })
      synergySum += y.score
    } else {
      synergySum += 50
    }
  }

  const n = team.length
  const metaAvg = metaSum / n
  const counterAvg = counterSum / n
  const synergyAvg = synergySum / n

  // Skor balance komposisi tim (skala terkendali agar tidak mudah jenuh 100/20)
  let balance = 50
  if (n >= 2) {
    if (profile.magicPct >= 20 && profile.physicalPct >= 20) balance += 10
    else balance -= 8
  }
  if (profile.frontline >= 35) balance += 8
  else if (n >= 3) balance -= 6

  if (profile.cc >= 35) balance += 6
  else if (n >= 3) balance -= 5

  if (profile.sustain >= 30) balance += 4
  if (profile.early >= 35 && profile.late >= 35) balance += 4
  balance = clamp(balance, 25, 82)

  const total =
    opponents.length > 0
      ? 0.36 * metaAvg + 0.34 * counterAvg + 0.16 * synergyAvg + 0.14 * balance
      : 0.50 * metaAvg + 0.26 * synergyAvg + 0.24 * balance

  return {
    total: Number(total.toFixed(1)),
    meta: Math.round(metaAvg),
    counter: Math.round(counterAvg),
    synergy: Math.round(synergyAvg),
    balance: Math.round(balance),
  }
}

function logit(prob) {
  const p = clamp(Number(prob) || 0.5, 0.05, 0.95)
  return Math.log(p / (1 - p))
}

function sigmoid(x) {
  return 1 / (1 + Math.exp(-x))
}

function scoreDiffToLogitDelta(scoreDiff) {
  // Skala 0..100 -> ~0.028 logit per poin selisih komponen
  return (Number(scoreDiff) || 0) * 0.028
}

function computeSideMetaLogit(team, statMap) {
  if (!team.length) return 0
  let sum = 0
  for (const h of team) {
    const wr = statMap.get(h.id)?.win_rate
    const wrProb = wr != null && Number.isFinite(Number(wr)) ? Number(wr) / 100 : 0.5
    sum += logit(wrProb)
  }
  return sum / team.length
}

/**
 * Prediksi keunggulan draft (Tim Biru vs Musuh Merah) dengan model aditif Log-Odds (logit_v3),
 * Draft Grade (S/A/B/C), dan daftar kekurangan komposisi masing-masing tim.
 */
export function computeDraftPrediction({
  allyPickSlugs = [],
  enemyPickSlugs = [],
  heroes = [],
  heroTags = [],
  heroStats = [],
  heroMatchups = [],
  rankTier = 'all',
  activePatch = null,
}) {
  const bySlug = new Map(heroes.map((h) => [h.slug, h]))
  const allyTeam = (allyPickSlugs || []).map((s) => bySlug.get(s)).filter(Boolean)
  const enemyTeam = (enemyPickSlugs || []).map((s) => bySlug.get(s)).filter(Boolean)

  const allyProfile = computeTeamProfile({ heroSlugs: allyPickSlugs, heroes, heroTags })
  const enemyProfile = computeTeamProfile({ heroSlugs: enemyPickSlugs, heroes, heroTags })

  if (allyTeam.length === 0 && enemyTeam.length === 0) {
    return {
      ready: false,
      bluePct: 50,
      redPct: 50,
      blueScore: 0,
      redScore: 0,
      blueGrade: '-',
      redGrade: '-',
      advantageLabel: 'Belum ada pick',
      blueGaps: [],
      redGaps: [],
      allyProfile,
      enemyProfile,
      blueBreakdown: null,
      redBreakdown: null,
    }
  }

  const tagMap = buildTagMap(heroTags)
  const activeWindow = activePatch?.active_window || null
  const statMap = buildEffectiveStatsMap(heroStats, rankTier, activeWindow, {
    releaseDate: activePatch?.release_date || null,
  })
  const statsMapsByTier = {
    all: buildStatsMap(heroStats, 'all', activeWindow),
    mythic: buildStatsMap(heroStats, 'mythic', activeWindow),
  }
  const matchupIndex = buildMatchupIndex(heroMatchups, { rankTier })

  const blueBreakdown = evaluateSideScore({
    team: allyTeam,
    opponents: enemyTeam,
    profile: allyProfile,
    tagMap,
    matchupIndex,
    statMap,
    allStatsMap: statsMapsByTier,
    activePatch,
  })
  const redBreakdown = evaluateSideScore({
    team: enemyTeam,
    opponents: allyTeam,
    profile: enemyProfile,
    tagMap,
    matchupIndex,
    statMap,
    allStatsMap: statsMapsByTier,
    activePatch,
  })

  // Penyelarasan ringan dengan rata-rata timeline_wr_by_lane (fallback timeline_wr) bila kedua sisi punya data kurva durasi
  let timelineDiffAvg = null
  if (allyTeam.length > 0 && enemyTeam.length > 0) {
    const buildLaneKeyMap = (pickSlugs) => {
      const assigned = assignOptimalLanes(pickSlugs, bySlug)
      const map = new Map()
      for (const [laneLabel, h] of assigned.entries()) {
        const key = laneLabelToApiKey(laneLabel)
        if (h?.id != null && key) map.set(h.id, key)
      }
      return map
    }
    const hasCurveData = (r) => {
      if (!r) return false
      if (Array.isArray(r.timeline_wr) && r.timeline_wr.length > 0) return true
      return Boolean(
        r.timeline_wr_by_lane &&
          typeof r.timeline_wr_by_lane === 'object' &&
          Object.values(r.timeline_wr_by_lane).some(
            (entry) => Array.isArray(entry?.buckets) && entry.buckets.length > 0
          )
      )
    }
    const avgSideTimeline = (team, laneKeyByHeroId) => {
      const vals = []
      for (const h of team) {
        const row = statMap.get(h.id)
        const s = hasCurveData(row)
          ? row
          : heroStats.find((r) => r.hero_id === h.id && r.rank_tier === 'mythic' && hasCurveData(r)) ||
            heroStats.find((r) => r.hero_id === h.id && r.rank_tier === 'all' && hasCurveData(r))
        if (!s) continue
        const laneKey = laneKeyByHeroId.get(h.id) || s.timeline_lane || null
        const laneEntry =
          laneKey && s.timeline_wr_by_lane && typeof s.timeline_wr_by_lane === 'object'
            ? s.timeline_wr_by_lane[laneKey]
            : null
        const buckets =
          Array.isArray(laneEntry?.buckets) && laneEntry.buckets.length > 0
            ? laneEntry.buckets
            : s.timeline_wr || []
        const valid = buckets.map((p) => Number(p.wr)).filter((v) => Number.isFinite(v))
        if (valid.length > 0) vals.push(valid.reduce((a, b) => a + b, 0) / valid.length)
      }
      return vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : null
    }
    const aTl = avgSideTimeline(allyTeam, buildLaneKeyMap(allyPickSlugs))
    const eTl = avgSideTimeline(enemyTeam, buildLaneKeyMap(enemyPickSlugs))
    if (aTl != null && eTl != null) {
      timelineDiffAvg = Number((aTl - eTl).toFixed(2))
    }
  }

  // Model aditif Log-Odds (logit_v3, simetris & selaras tanda dengan blueBreakdown vs redBreakdown)
  // Proporsi mengikuti evaluasi tim (0.36 meta : 0.34 counter : 0.16 synergy : 0.14 balance)
  // dL_lane hanya memakai selisih timeline_wr (bebas double-counting dari direct counter matchup)
  const LOGIT_ALPHA = { meta: 1.0, counter: 0.90, synergy: 0.42, lane: 0.45, balance: 0.38 }
  const LOGIT_TEMP = 1.25
  let logOddsDelta = 0
  let bluePct = 50
  if (allyTeam.length > 0 && enemyTeam.length > 0) {
    const dWrLogit = computeSideMetaLogit(allyTeam, statMap) - computeSideMetaLogit(enemyTeam, statMap)
    const dMeta = scoreDiffToLogitDelta(blueBreakdown.meta - redBreakdown.meta) * 0.6 + dWrLogit * 1.4
    const dCounter = scoreDiffToLogitDelta(blueBreakdown.counter - redBreakdown.counter)
    const dSynergy = scoreDiffToLogitDelta(blueBreakdown.synergy - redBreakdown.synergy)
    const dLane = timelineDiffAvg != null ? (timelineDiffAvg / 100) * 4.0 : 0
    const dComp = scoreDiffToLogitDelta(blueBreakdown.balance - redBreakdown.balance)
    const rawDeltaL =
      LOGIT_ALPHA.meta * dMeta +
      LOGIT_ALPHA.counter * dCounter +
      LOGIT_ALPHA.synergy * dSynergy +
      LOGIT_ALPHA.lane * dLane +
      LOGIT_ALPHA.balance * dComp
    logOddsDelta = Number((rawDeltaL / LOGIT_TEMP).toFixed(4))
    bluePct = Math.round(clamp(sigmoid(logOddsDelta) * 100, 26, 74))
  } else if (allyTeam.length > 0) {
    const dSolo = ((blueBreakdown.total - 50) / 50) * 0.65
    logOddsDelta = Number((dSolo / LOGIT_TEMP).toFixed(4))
    bluePct = Math.round(clamp(sigmoid(logOddsDelta) * 100, 38, 66))
  } else {
    const dSolo = -((redBreakdown.total - 50) / 50) * 0.65
    logOddsDelta = Number((dSolo / LOGIT_TEMP).toFixed(4))
    bluePct = Math.round(clamp(sigmoid(logOddsDelta) * 100, 34, 62))
  }
  const redPct = 100 - bluePct

  const delta = bluePct - redPct
  let advantageLabel = 'Seimbang'
  if (allyTeam.length > 0 && enemyTeam.length > 0) {
    if (delta >= 28) advantageLabel = 'Tim Unggul Jauh'
    else if (delta >= 14) advantageLabel = 'Tim Unggul'
    else if (delta >= 6) advantageLabel = 'Tim Sedikit Unggul'
    else if (delta <= -28) advantageLabel = 'Musuh Unggul Jauh'
    else if (delta <= -14) advantageLabel = 'Musuh Unggul'
    else if (delta <= -6) advantageLabel = 'Musuh Sedikit Unggul'
  } else {
    advantageLabel = 'Menunggu lawan'
  }

  return {
    ready: allyTeam.length > 0 || enemyTeam.length > 0,
    bothPicked: allyTeam.length > 0 && enemyTeam.length > 0,
    bluePct,
    redPct,
    blueScore: blueBreakdown.total,
    redScore: redBreakdown.total,
    blueGrade: allyTeam.length > 0 ? scoreToGrade(blueBreakdown.total) : '-',
    redGrade: enemyTeam.length > 0 ? scoreToGrade(redBreakdown.total) : '-',
    advantageLabel,
    timelineDiffAvg,
    logOddsDelta,
    modelVersion: 'logit_v3',
    blueGaps: evaluateCompositionGaps(allyTeam, allyProfile, tagMap, enemyTeam, enemyProfile),
    redGaps: evaluateCompositionGaps(enemyTeam, enemyProfile, tagMap, allyTeam, allyProfile),
    allyProfile,
    enemyProfile,
    blueBreakdown,
    redBreakdown,
  }
}
