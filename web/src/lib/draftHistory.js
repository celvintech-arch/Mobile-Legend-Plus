const HISTORY_KEY = 'mlplus_draft_history_v1'
const MAX_ENTRIES = 50

export function loadDraftHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function saveDraftHistory(entries) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(entries.slice(0, MAX_ENTRIES)))
    return true
  } catch {
    return false
  }
}

export function createDraftHistoryEntry({ draft, rankTier, patchId, result = 'pending' }) {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
    patchId: patchId || '-',
    rankTier: rankTier || 'all',
    result, // 'win' | 'loss' | 'pending'
    allyPicks: (draft?.allyPicks || []).filter(Boolean),
    enemyPicks: (draft?.enemyPicks || []).filter(Boolean),
    allyBans: (draft?.allyBans || []).filter(Boolean),
    enemyBans: (draft?.enemyBans || []).filter(Boolean),
  }
}

export function computeHistoryStats(entries = []) {
  const wins = entries.filter((e) => e.result === 'win').length
  const losses = entries.filter((e) => e.result === 'loss').length
  const finished = wins + losses

  const allyMap = new Map()
  const enemyMap = new Map()

  for (const entry of entries) {
    if (entry.result !== 'win' && entry.result !== 'loss') continue
    const isWin = entry.result === 'win'

    for (const slug of new Set(entry.allyPicks || [])) {
      const rec = allyMap.get(slug) || { slug, games: 0, wins: 0, losses: 0 }
      rec.games += 1
      if (isWin) rec.wins += 1
      else rec.losses += 1
      allyMap.set(slug, rec)
    }

    for (const slug of new Set(entry.enemyPicks || [])) {
      const rec = enemyMap.get(slug) || { slug, games: 0, wins: 0, losses: 0 }
      rec.games += 1
      if (isWin) rec.wins += 1
      else rec.losses += 1
      enemyMap.set(slug, rec)
    }
  }

  const topAllies = [...allyMap.values()]
    .map((r) => ({ ...r, winRate: Math.round((r.wins / r.games) * 100) }))
    .sort((a, b) => (b.games !== a.games ? b.games - a.games : b.winRate - a.winRate))
    .slice(0, 4)

  const toughestEnemies = [...enemyMap.values()]
    .map((r) => ({ ...r, winRate: Math.round((r.wins / r.games) * 100) }))
    .sort((a, b) => (b.losses !== a.losses ? b.losses - a.losses : a.winRate - b.winRate))
    .slice(0, 4)

  return {
    total: entries.length,
    wins,
    losses,
    finished,
    winRate: finished > 0 ? Math.round((wins / finished) * 100) : null,
    topAllies,
    toughestEnemies,
  }
}
