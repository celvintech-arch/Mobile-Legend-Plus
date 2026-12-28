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
  return {
    total: entries.length,
    wins,
    losses,
    winRate: finished > 0 ? Math.round((wins / finished) * 100) : null,
  }
}
