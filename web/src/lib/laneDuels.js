/**
 * Aplikasi ML Plus — 5 Kartu Duel Lane Head-to-Head (v0.3b -> v1.5)
 * Pure JS (tanpa React/Supabase).
 */

import {
  getTagMatchupMultiplier,
  normalizeMatchupDelta,
  TAG_MATCHUP_MULTIPLIER,
} from './scoring.js'

export const DUEL_LANES = [
  { id: 'EXP Lane', shortLabel: 'EXP' },
  { id: 'Jungle', shortLabel: 'Jungle' },
  { id: 'Mid Lane', shortLabel: 'Mid' },
  { id: 'Gold Lane', shortLabel: 'Gold' },
  { id: 'Roam', shortLabel: 'Roam' },
]

const LANE_TAG_COUNTERS = [
  { heroTags: ['anti_dash'], oppTags: ['dash', 'high_mobility'], weight: 2.2, label: 'anti-dash' },
  { heroTags: ['anti_heal'], oppTags: ['regen', 'shield', 'sustain'], weight: 1.8, label: 'anti-heal' },
  { heroTags: ['suppression'], oppTags: ['dash', 'high_mobility', 'burst'], weight: 2.0, label: 'suppression' },
  { heroTags: ['anti_tank'], oppTags: ['frontliner'], weight: 1.8, label: 'anti-tank' },
  { heroTags: ['hard_cc', 'aoe_cc'], oppTags: ['dash', 'high_mobility'], weight: 1.2, label: 'hard CC' },
]

const PATCH_LANE_TIPS = {
  'EXP Lane': 'EXP Lane lebih kaya (2.2.38) — jaga wave & tempo rotasi ke Turtle.',
  Jungle: 'Early invade berisiko (+20% dmg defensif lawan) — disiplin clear & Retri.',
  'Mid Lane': 'Clear cepat untuk bantu buka map sungai & tekan Golden Turret.',
  'Gold Lane': 'Fokus farm aman sampai 2 item inti; manfaatkan Golden Turret yang meluruh.',
  Roam: 'Buka vision semak sebelum objektif & lindungi core di fase awal.',
}

function normLane(lane) {
  const s = String(lane || '').trim().toLowerCase()
  if (s.includes('exp')) return 'EXP Lane'
  if (s.includes('jungle')) return 'Jungle'
  if (s.includes('mid')) return 'Mid Lane'
  if (s.includes('gold')) return 'Gold Lane'
  if (s.includes('roam')) return 'Roam'
  return null
}

/**
 * Pasangkan 1–5 hero ke 5 lane unik tanpa duplikasi:
 * memprioritaskan `lanes[0]` (lane utama), lalu flex `lanes[1+]`, lalu lane tersisa.
 */
export function assignOptimalLanes(pickSlugs = [], heroesBySlug = new Map()) {
  const lookup =
    heroesBySlug instanceof Map
      ? heroesBySlug
      : new Map(Object.entries(heroesBySlug || {}))

  const heroes = (pickSlugs || [])
    .map((slug) => (slug ? lookup.get(slug) : null))
    .filter(Boolean)
    .slice(0, 5)

  const laneIds = DUEL_LANES.map((l) => l.id)
  const assigned = new Map()
  if (heroes.length === 0) return assigned

  // Backtracking optimal (maks 5 hero -> sangat cepat, <= 120 permutasi)
  const candidateLanes = heroes.map((h) => {
    const prefs = (Array.isArray(h.lanes) ? h.lanes : [])
      .map(normLane)
      .filter(Boolean)
    const uniquePrefs = [...new Set(prefs)]
    return uniquePrefs
  })

  let bestScore = -Infinity
  let bestAssignment = null

  function search(idx, usedMask, current, score) {
    if (idx === heroes.length) {
      if (score > bestScore) {
        bestScore = score
        bestAssignment = [...current]
      }
      return
    }
    const prefs = candidateLanes[idx]
    for (let li = 0; li < laneIds.length; li++) {
      if (usedMask & (1 << li)) continue
      const laneId = laneIds[li]
      const prefIdx = prefs.indexOf(laneId)
      const bonus = prefIdx === 0 ? 10 : prefIdx > 0 ? Math.max(2, 6 - prefIdx) : 0
      current[idx] = laneId
      search(idx + 1, usedMask | (1 << li), current, score + bonus)
    }
  }

  search(0, 0, new Array(heroes.length), 0)

  if (bestAssignment) {
    for (let i = 0; i < heroes.length; i++) {
      assigned.set(bestAssignment[i], heroes[i])
    }
  }
  return assigned
}

function buildTagMap(heroTags = []) {
  const map = new Map()
  for (const row of heroTags) {
    if (!row || row.hero_id == null || !row.tag) continue
    const t = String(row.tag).trim().toLowerCase()
    if (!map.has(row.hero_id)) map.set(row.hero_id, new Map())
    const inner = map.get(row.hero_id)
    inner.set(t, Math.max(inner.get(t) || 0, Number(row.weight) || 1))
  }
  return map
}

function duelTierRank(rowTier, targetTier) {
  const mt = String(rowTier || 'all').toLowerCase()
  const tt = String(targetTier || 'all').toLowerCase()
  if (mt === tt) return 0.3
  if (mt === 'mythic') return 0.2
  if (mt === 'all') return 0.1
  return 0
}

function buildMatchupLookup(matchups = [], rankTier = 'all') {
  const map = new Map()
  for (const m of matchups) {
    if (m.relation_type !== 'counter' || m.hero_id == null || m.target_hero_id == null) continue
    const mTier = String(m.rank_tier || 'all').toLowerCase()
    const key = `${m.hero_id}:${m.target_hero_id}`
    const existing = map.get(key)
    const prio =
      m.source === 'manual'
        ? 4
        : m.source === 'hybrid'
          ? 3 + duelTierRank(mTier, rankTier)
          : 1 + duelTierRank(mTier, rankTier)
    const oldPrio = existing
      ? existing.source === 'manual'
        ? 4
        : existing.source === 'hybrid'
          ? 3 + duelTierRank(existing.rank_tier, rankTier)
          : 1 + duelTierRank(existing.rank_tier, rankTier)
      : 0
    if (!existing || prio > oldPrio) map.set(key, { ...m, rank_tier: mTier })
  }
  return map
}

function buildStrictTierStatLookup(heroStats = [], rankTier = 'all', activeWindow = null) {
  const map = new Map()
  const matchedWindow = new Set()
  for (const row of heroStats) {
    if (row.rank_tier !== rankTier) continue
    if (activeWindow && row.time_window === activeWindow) {
      map.set(row.hero_id, row)
      matchedWindow.add(row.hero_id)
    } else if (!matchedWindow.has(row.hero_id) && !map.has(row.hero_id)) {
      map.set(row.hero_id, row)
    }
  }
  return map
}

function getPickRateOpts(statsMapsByTier, heroId, targetId, sourceRankTier = 'all') {
  const tierKey = sourceRankTier === 'mythic' && statsMapsByTier.mythic?.size > 0 ? 'mythic' : 'all'
  const chosenMap = statsMapsByTier[tierKey] || statsMapsByTier.all
  if (!chosenMap) return null
  const hPr = chosenMap.get(heroId)?.pick_rate
  const tPr = chosenMap.get(targetId)?.pick_rate
  if (hPr == null || tPr == null) return null
  return { heroPickRate: Number(hPr), targetPickRate: Number(tPr) }
}

function buildStatLookup(heroStats = [], rankTier = 'all', activeWindow = null) {
  const primary = buildStrictTierStatLookup(heroStats, rankTier, activeWindow)
  if (primary.size > 0 || rankTier === 'all') return primary
  return buildStrictTierStatLookup(heroStats, 'all', activeWindow)
}

function hasAnyTimelineData(row) {
  if (!row) return false
  if (Array.isArray(row.timeline_wr) && row.timeline_wr.length > 0) return true
  if (row.timeline_wr_by_lane && typeof row.timeline_wr_by_lane === 'object') {
    return Object.values(row.timeline_wr_by_lane).some(
      (entry) => Array.isArray(entry?.buckets) && entry.buckets.length > 0
    )
  }
  return false
}

function laneLabelToApiKey(laneLabel) {
  const s = String(laneLabel || '').trim().toLowerCase()
  if (s.includes('exp')) return 'exp'
  if (s.includes('jungle')) return 'jungle'
  if (s.includes('mid')) return 'mid'
  if (s.includes('gold')) return 'gold'
  if (s.includes('roam')) return 'roam'
  return null
}

function extractLaneBuckets(row, laneKey) {
  if (!row) return []
  const byLane =
    laneKey && row.timeline_wr_by_lane && typeof row.timeline_wr_by_lane === 'object'
      ? row.timeline_wr_by_lane[laneKey]
      : null
  if (Array.isArray(byLane?.buckets) && byLane.buckets.length > 0) return byLane.buckets
  return Array.isArray(row.timeline_wr) ? row.timeline_wr : []
}

function getHeroTimelineRow(heroId, heroStats = [], rankTier = 'all', activeWindow = null) {
  const order = []
  for (const t of [rankTier || 'all', 'mythic', 'all']) {
    if (t && !order.includes(t)) order.push(t)
  }
  for (const tier of order) {
    const exact = heroStats.find(
      (r) =>
        r.hero_id === heroId &&
        r.rank_tier === tier &&
        (!activeWindow || r.time_window === activeWindow) &&
        hasAnyTimelineData(r)
    )
    if (exact) return exact
    const fallback = heroStats.find(
      (r) => r.hero_id === heroId && r.rank_tier === tier && hasAnyTimelineData(r)
    )
    if (fallback) return fallback
  }
  return null
}

function computeLaneTimelineEdge(allyId, enemyId, heroStats = [], rankTier = 'all', activeWindow = null, laneLabel = null) {
  const aRow = getHeroTimelineRow(allyId, heroStats, rankTier, activeWindow)
  const eRow = getHeroTimelineRow(enemyId, heroStats, rankTier, activeWindow)
  if (!aRow || !eRow) return { avgDiff: null, edgeLabel: null }

  const laneKey = laneLabelToApiKey(laneLabel)
  const aBuckets = extractLaneBuckets(aRow, laneKey)
  const eBuckets = extractLaneBuckets(eRow, laneKey)
  if (aBuckets.length === 0 || eBuckets.length === 0) return { avgDiff: null, edgeLabel: null }

  const diffs = []
  for (const p of aBuckets) {
    const q = eBuckets.find(
      (x) => Number(x.min) === Number(p.min) && ((p.max == null && x.max == null) || Number(x.max) === Number(p.max))
    )
    if (p.wr == null || q?.wr == null) continue
    const d = Number(p.wr) - Number(q.wr)
    if (Number.isFinite(d)) diffs.push({ min: Number(p.min), max: p.max, diff: d })
  }
  if (diffs.length === 0) return { avgDiff: null, edgeLabel: null }

  const avgDiff = diffs.reduce((acc, x) => acc + x.diff, 0) / diffs.length
  const early = diffs.filter((x) => x.min <= 14)
  const late = diffs.filter((x) => x.min >= 18)
  const earlyAvg = early.length ? early.reduce((a, b) => a + b.diff, 0) / early.length : 0
  const lateAvg = late.length ? late.reduce((a, b) => a + b.diff, 0) / late.length : 0

  let edgeLabel = null
  if (earlyAvg >= 1.5 && lateAvg <= -1.2) edgeLabel = 'Kuat 10–14m'
  else if (earlyAvg <= -1.5 && lateAvg >= 1.2) edgeLabel = 'Kuat 18+m'
  else if (avgDiff >= 1.8) edgeLabel = `WR +${avgDiff.toFixed(1)}%`
  else if (avgDiff <= -1.8) edgeLabel = `WR ${avgDiff.toFixed(1)}%`

  return { avgDiff: Number(avgDiff.toFixed(2)), edgeLabel }
}

function hasAnyTag(tagMap, candidates) {
  let maxW = 0
  for (const t of candidates) {
    const w = tagMap.get(t) || 0
    if (w > maxW) maxW = w
  }
  return maxW
}

function spikeValue(spike) {
  const s = String(spike || 'mid').toLowerCase()
  if (s === 'early') return 1
  if (s === 'mid') return 0
  return -1
}

/**
 * Bangun 5 kartu duel lane (EXP, Jungle, Mid, Gold, Roam) untuk Tim vs Musuh.
 */
export function buildLaneDuels({
  heroes = [],
  heroTags = [],
  heroStats = [],
  matchups = [],
  allyPickSlugs = [],
  enemyPickSlugs = [],
  rankTier = 'all',
  activeWindow = null,
}) {
  const bySlug = new Map(heroes.map((h) => [h.slug, h]))
  const allyByLane = assignOptimalLanes(allyPickSlugs, bySlug)
  const enemyByLane = assignOptimalLanes(enemyPickSlugs, bySlug)
  const tagMap = buildTagMap(heroTags)
  const matchupMap = buildMatchupLookup(matchups, rankTier)
  const statMap = buildStatLookup(heroStats, rankTier, activeWindow)
  const statsMapsByTier = {
    all: buildStrictTierStatLookup(heroStats, 'all', activeWindow),
    mythic: buildStrictTierStatLookup(heroStats, 'mythic', activeWindow),
  }

  return DUEL_LANES.map(({ id: lane, shortLabel }) => {
    const ally = allyByLane.get(lane) || null
    const enemy = enemyByLane.get(lane) || null

    if (!ally || !enemy) {
      return {
        lane,
        shortLabel,
        ally,
        enemy,
        status: 'pending',
        statusLabel: 'Menunggu',
        delta: 0,
        source: null,
        tactic: PATCH_LANE_TIPS[lane] || 'Menunggu kedua hero terisi.',
      }
    }

    let delta = 0
    const sources = []
    let tactic = PATCH_LANE_TIPS[lane]

    // 1. Direct counter matchup (normalisasi tunggal + Empirical Bayes PR shrinkage dari scoring.js)
    const direct = matchupMap.get(`${ally.id}:${enemy.id}`)
    const reverse = matchupMap.get(`${enemy.id}:${ally.id}`)
    let directSource = null
    if (direct && Number(direct.delta_score) > 0) {
      directSource = direct.source || 'stats'
      delta += normalizeMatchupDelta(direct.delta_score, direct.source, getPickRateOpts(statsMapsByTier, ally.id, enemy.id, direct.rank_tier))
      sources.push(direct.source === 'manual' ? 'Counter mekanik' : 'Data counter')
    }
    if (reverse && Number(reverse.delta_score) > 0) {
      if (!directSource || reverse.source === 'manual') directSource = reverse.source || 'stats'
      delta -= normalizeMatchupDelta(reverse.delta_score, reverse.source, getPickRateOpts(statsMapsByTier, enemy.id, ally.id, reverse.rank_tier))
      sources.push(reverse.source === 'manual' ? 'Ter-counter mekanik' : 'Kalah statistik')
    }

    // 2. Kecocokan tag mekanik (anti double-counting — single source of truth dari scoring.js)
    const tagMult = getTagMatchupMultiplier(directSource, TAG_MATCHUP_MULTIPLIER.noneCounter)
    const allyTags = tagMap.get(ally.id) || new Map()
    const enemyTags = tagMap.get(enemy.id) || new Map()
    let bestTagLabel = null
    let bestTagDir = 0
    for (const rule of LANE_TAG_COUNTERS) {
      const aw = hasAnyTag(allyTags, rule.heroTags)
      const ew = hasAnyTag(enemyTags, rule.oppTags)
      if (aw > 0 && ew > 0) {
        delta += rule.weight * tagMult
        if (Math.abs(rule.weight) > Math.abs(bestTagDir)) {
          bestTagDir = rule.weight
          bestTagLabel = rule.label
        }
      }
      const revAw = hasAnyTag(enemyTags, rule.heroTags)
      const revEw = hasAnyTag(allyTags, rule.oppTags)
      if (revAw > 0 && revEw > 0) {
        delta -= rule.weight * tagMult
        if (Math.abs(rule.weight) > Math.abs(bestTagDir)) {
          bestTagDir = -rule.weight
          bestTagLabel = rule.label
        }
      }
    }
    if (bestTagLabel && !sources.length) {
      sources.push(bestTagDir > 0 ? `Unggul ${bestTagLabel}` : `Waspada ${bestTagLabel}`)
    }

    // 3. Selisih win rate, timeline_wr per lane & kurva early spike
    const aStat = statMap.get(ally.id)
    const eStat = statMap.get(enemy.id)
    if (aStat?.win_rate != null && eStat?.win_rate != null) {
      const wrDiff = (Number(aStat.win_rate) - Number(eStat.win_rate)) * 0.35
      delta += Math.max(-2.5, Math.min(2.5, wrDiff))
    }

    const { avgDiff: timelineDiff, edgeLabel: timelineEdge } = computeLaneTimelineEdge(
      ally.id,
      enemy.id,
      heroStats,
      rankTier,
      activeWindow,
      lane
    )
    if (timelineDiff != null) {
      delta += Math.max(-1.8, Math.min(1.8, timelineDiff * 0.35))
    }

    const earlyDiff = spikeValue(ally.power_spike) - spikeValue(enemy.power_spike)
    delta += earlyDiff * 0.6

    delta = Number(delta.toFixed(1))

    let status = 'even'
    let statusLabel = 'Seimbang'
    if (delta >= 1.5) {
      status = 'advantage'
      statusLabel = 'Unggul'
    } else if (delta <= -1.5) {
      status = 'warning'
      statusLabel = 'Waspada'
    }

    // 1 kalimat taktik cepat Bahasa Indonesia (+ nuansa Patch 2.2.38)
    if (status === 'advantage') {
      if (lane === 'EXP Lane') {
        tactic = `Tekan wave untuk unggul EXP (lebih besar di 2.2.38) lalu rotasi cepat ke Turtle.`
      } else if (lane === 'Jungle') {
        tactic = `Kontrol tempo & sungai duluan; tetap hindari over-invade (+20% dmg defensif lawan).`
      } else if (bestTagLabel) {
        tactic = `Manfaatkan keunggulan ${bestTagLabel} untuk memaksa ${enemy.name} kehilangan farm/tempo.`
      } else {
        tactic = `Trade agresif terukur terhadap ${enemy.name} lalu bantu objektif terdekat.`
      }
    } else if (status === 'warning') {
      if (lane === 'EXP Lane') {
        tactic = `Main aman dekat turret & amankan EXP Lane sebelum duel panjang lawan ${enemy.name}.`
      } else if (lane === 'Jungle') {
        tactic = `Clear jungle sendiri (+20% dmg defensif early) & hindari duel 1v1 lawan ${enemy.name}.`
      } else if (bestTagLabel) {
        tactic = `Jaga jarak dari ${bestTagLabel} ${enemy.name}; minta rotasi roamer/mid sebelum trade.`
      } else {
        tactic = `Freeze wave & hindari all-in; tunggu item/bantuan tim untuk membalik tempo.`
      }
    } else if (earlyDiff < 0) {
      tactic = `Musuh lebih cepat aktif di early — main sabar sampai mid–late lalu balas objektif.`
    } else if (earlyDiff > 0) {
      tactic = `Unggul tempo awal lawan ${enemy.name} — tekan lane sebelum musuh scaling.`
    }

    return {
      lane,
      shortLabel,
      ally,
      enemy,
      status,
      statusLabel,
      delta,
      source: sources[0] || (aStat?.win_rate != null ? 'WR & spike' : 'Power spike'),
      timelineEdge,
      tactic,
    }
  })
}
