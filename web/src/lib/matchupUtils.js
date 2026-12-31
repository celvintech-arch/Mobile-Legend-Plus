/**
 * Utilitas ringan bersama untuk deduplikasi matchup & inisial hero fallback.
 */

export function getInitials(name = '?') {
  const words = String(name || '?').trim().split(/\s+/).filter(Boolean)
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase()
  return String(name || '?').slice(0, 2).toUpperCase()
}

export function matchRankPrio(matchup, rankTier = 'all') {
  const mTier = String(matchup?.rank_tier || 'all').toLowerCase()
  const tierBonus =
    mTier === rankTier ? 0.3 : mTier === 'mythic' ? 0.2 : mTier === 'all' ? 0.1 : 0
  return (matchup?.source === 'manual' ? 4 : matchup?.source === 'hybrid' ? 3 : 1) + tierBonus
}

export function dedupMatchupsByOther(rows, getOtherId, rankTier = 'all') {
  const best = new Map()
  for (const m of rows) {
    const oid = getOtherId(m)
    const prev = best.get(oid)
    if (!prev || matchRankPrio(m, rankTier) > matchRankPrio(prev, rankTier)) {
      best.set(oid, m)
    }
  }
  return [...best.values()]
}
