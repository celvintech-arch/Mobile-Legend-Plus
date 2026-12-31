/**
 * Utilitas pemetaan lane unik optimal (maks 5 hero, backtracking <= 120 permutasi).
 * Diekstrak agar dapat dipakai bersama oleh `scoring.js`, `laneDuels.js`, & `powerCurve.js`
 * tanpa circular dependency.
 */

export const DUEL_LANES = [
  { id: 'EXP Lane', shortLabel: 'EXP' },
  { id: 'Jungle', shortLabel: 'Jungle' },
  { id: 'Mid Lane', shortLabel: 'Mid' },
  { id: 'Gold Lane', shortLabel: 'Gold' },
  { id: 'Roam', shortLabel: 'Roam' },
]

export const LANE_API_KEY_MAP = {
  'EXP Lane': 'exp',
  'Mid Lane': 'mid',
  'Gold Lane': 'gold',
  Jungle: 'jungle',
  Roam: 'roam',
}

export function laneLabelToApiKey(laneLabel) {
  const s = String(laneLabel || '').trim().toLowerCase()
  if (s.includes('exp')) return 'exp'
  if (s.includes('jungle')) return 'jungle'
  if (s.includes('mid')) return 'mid'
  if (s.includes('gold')) return 'gold'
  if (s.includes('roam')) return 'roam'
  return null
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

  const candidateLanes = heroes.map((h) => {
    const prefs = (Array.isArray(h.lanes) ? h.lanes : [])
      .map(normLane)
      .filter(Boolean)
    return [...new Set(prefs)]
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

/**
 * Terapkan override lane manual (swap otomatis bila hero sudah menempati lane lain).
 * Dipakai bersama oleh `laneDuels.js`, `powerCurve.js`, dan `scoring.js`.
 */
export function applyLaneOverrides(autoMap, overrides, bySlug) {
  if (!overrides || typeof overrides !== 'object') return autoMap
  const lookup =
    bySlug instanceof Map ? bySlug : new Map(Object.entries(bySlug || {}))
  const result = new Map(autoMap)
  for (const [lane, slug] of Object.entries(overrides)) {
    const hero = slug ? lookup.get(slug) : null
    if (!hero) continue
    let prevLane = null
    for (const [k, v] of result.entries()) {
      if (v?.slug === slug) {
        prevLane = k
        break
      }
    }
    const displaced = result.get(lane) || null
    result.set(lane, hero)
    if (prevLane && prevLane !== lane) {
      if (displaced) result.set(prevLane, displaced)
      else result.delete(prevLane)
    }
  }
  return result
}
