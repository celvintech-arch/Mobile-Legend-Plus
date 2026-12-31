const HISTORY_KEY = 'mlplus_draft_history_v1'
const MAX_ENTRIES = 50

const CANONICAL_LANES = {
  'exp lane': 'EXP Lane',
  'mid lane': 'Mid Lane',
  'gold lane': 'Gold Lane',
  jungle: 'Jungle',
  roam: 'Roam',
}

export function normalizePlayedLane(lane) {
  if (!lane || typeof lane !== 'string') return null
  return CANONICAL_LANES[lane.trim().toLowerCase()] || null
}

function normalizeOutcome(raw) {
  if (raw?.outcome === 'win' || raw?.outcome === 'loss') return raw.outcome
  if (raw?.result === 'win' || raw?.result === 'loss') return raw.result
  return null
}

function normalizePredictedPct(value) {
  if (value === null || value === undefined || value === '') return null
  const num = Number(value)
  if (!Number.isFinite(num)) return null
  return Math.max(0, Math.min(100, Math.round(num)))
}

/**
 * Normalisasi entry riwayat (100% backward-compatible dengan format lama v0.1/v0.2).
 */
export function normalizeHistoryEntry(raw, { requireId = false } = {}) {
  if (!raw || typeof raw !== 'object') return null
  const rawId = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : null
  if (requireId && !rawId) return null
  const id = rawId || `legacy-${Math.random().toString(36).slice(2, 9)}`

  const outcome = normalizeOutcome(raw)
  const cleanSlugs = (arr) =>
    Array.isArray(arr)
      ? arr.filter((s) => typeof s === 'string' && s.trim()).map((s) => s.trim())
      : []

  return {
    id,
    createdAt:
      typeof raw.createdAt === 'string' && !Number.isNaN(Date.parse(raw.createdAt))
        ? raw.createdAt
        : new Date().toISOString(),
    patchId: typeof raw.patchId === 'string' && raw.patchId ? raw.patchId : '-',
    rankTier: typeof raw.rankTier === 'string' && raw.rankTier ? raw.rankTier : 'all',
    result: outcome || 'pending',
    outcome,
    playedHeroSlug:
      typeof raw.playedHeroSlug === 'string' && raw.playedHeroSlug.trim()
        ? raw.playedHeroSlug.trim()
        : null,
    playedLane: normalizePlayedLane(raw.playedLane),
    nemesisHeroSlug:
      typeof raw.nemesisHeroSlug === 'string' && raw.nemesisHeroSlug.trim()
        ? raw.nemesisHeroSlug.trim()
        : null,
    predictedWinPct: normalizePredictedPct(raw.predictedWinPct),
    durationLabel:
      typeof raw.durationLabel === 'string' && /^\d{2}:\d{2}$/.test(raw.durationLabel.trim())
        ? raw.durationLabel.trim()
        : null,
    scoreText:
      typeof raw.scoreText === 'string' && raw.scoreText.trim()
        ? raw.scoreText.trim().slice(0, 16)
        : null,
    kdaText:
      typeof raw.kdaText === 'string' && /^\d{1,2}\/\d{1,2}\/\d{1,2}$/.test(raw.kdaText.trim())
        ? raw.kdaText.trim()
        : null,
    source: raw.source === 'ocr' ? 'ocr' : 'manual',
    outcomeUpdatedAt:
      typeof raw.outcomeUpdatedAt === 'string' && !Number.isNaN(Date.parse(raw.outcomeUpdatedAt))
        ? raw.outcomeUpdatedAt
        : null,
    allyPicks: cleanSlugs(raw.allyPicks),
    enemyPicks: cleanSlugs(raw.enemyPicks),
    allyBans: cleanSlugs(raw.allyBans),
    enemyBans: cleanSlugs(raw.enemyBans),
  }
}

export function loadDraftHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.map(normalizeHistoryEntry).filter(Boolean)
  } catch {
    return []
  }
}

export function saveDraftHistory(entries) {
  try {
    const normalized = (Array.isArray(entries) ? entries : [])
      .map(normalizeHistoryEntry)
      .filter(Boolean)
      .slice(0, MAX_ENTRIES)
    localStorage.setItem(HISTORY_KEY, JSON.stringify(normalized))
    return true
  } catch {
    return false
  }
}

export function createDraftHistoryEntry({
  draft,
  rankTier,
  patchId,
  result = 'pending',
  outcome = null,
  playedHeroSlug = null,
  playedLane = null,
  nemesisHeroSlug = null,
  predictedWinPct = null,
  durationLabel = null,
  scoreText = null,
  kdaText = null,
  source = 'manual',
}) {
  const resolvedOutcome =
    outcome === 'win' || outcome === 'loss'
      ? outcome
      : result === 'win' || result === 'loss'
        ? result
        : null
  const nowIso = new Date().toISOString()

  return normalizeHistoryEntry({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: nowIso,
    patchId: patchId || '-',
    rankTier: rankTier || 'all',
    result: resolvedOutcome || 'pending',
    outcome: resolvedOutcome,
    playedHeroSlug,
    playedLane,
    nemesisHeroSlug,
    predictedWinPct,
    durationLabel,
    scoreText,
    kdaText,
    source,
    outcomeUpdatedAt: resolvedOutcome ? nowIso : null,
    allyPicks: (draft?.allyPicks || []).filter(Boolean),
    enemyPicks: (draft?.enemyPicks || []).filter(Boolean),
    allyBans: (draft?.allyBans || []).filter(Boolean),
    enemyBans: (draft?.enemyBans || []).filter(Boolean),
  })
}

/**
 * Helper murni (tanpa localStorage) untuk memperbarui outcome & metadata match.
 */
export function applyDraftOutcomePatch(entries = [], id, patch = {}) {
  const nowIso = new Date().toISOString()
  return (Array.isArray(entries) ? entries : []).map((raw) => {
    const entry = normalizeHistoryEntry(raw)
    if (!entry || entry.id !== id) return entry
    const nextOutcome =
      patch.outcome === null
        ? null
        : patch.outcome === 'win' || patch.outcome === 'loss'
          ? patch.outcome
          : entry.outcome
    return normalizeHistoryEntry({
      ...entry,
      ...patch,
      id: entry.id,
      outcome: nextOutcome,
      result: nextOutcome || 'pending',
      playedLane:
        patch.playedLane !== undefined
          ? normalizePlayedLane(patch.playedLane)
          : entry.playedLane,
      predictedWinPct:
        patch.predictedWinPct !== undefined
          ? normalizePredictedPct(patch.predictedWinPct)
          : entry.predictedWinPct,
      outcomeUpdatedAt: nowIso,
    })
  }).filter(Boolean)
}

export function updateDraftOutcome(id, patch = {}) {
  const updated = applyDraftOutcomePatch(loadDraftHistory(), id, patch)
  saveDraftHistory(updated)
  return updated
}

export function exportDraftHistoryJson(entries = null) {
  const list = Array.isArray(entries) ? entries : loadDraftHistory()
  const normalized = list.map(normalizeHistoryEntry).filter(Boolean)
  return JSON.stringify(
    {
      version: 1,
      exportedAt: new Date().toISOString(),
      entries: normalized,
    },
    null,
    2
  )
}

export function importDraftHistoryJson(jsonString, existingEntries = null) {
  const base = Array.isArray(existingEntries)
    ? existingEntries.map(normalizeHistoryEntry).filter(Boolean)
    : loadDraftHistory()

  let parsed
  try {
    parsed = JSON.parse(String(jsonString || ''))
  } catch {
    return {
      ok: false,
      entries: base,
      importedCount: 0,
      skippedCount: 0,
      error: 'Format JSON tidak valid — riwayat lama tetap aman.',
    }
  }

  const rawList = Array.isArray(parsed)
    ? parsed
    : parsed && Array.isArray(parsed.entries)
      ? parsed.entries
      : null

  if (!rawList) {
    return {
      ok: false,
      entries: base,
      importedCount: 0,
      skippedCount: 0,
      error: 'JSON tidak berisi array riwayat draft.',
    }
  }

  const byId = new Map(base.map((e) => [e.id, e]))
  let importedCount = 0
  let skippedCount = 0

  for (const item of rawList) {
    const entry = normalizeHistoryEntry(item, { requireId: true })
    if (!entry) {
      skippedCount += 1
      continue
    }
    const existing = byId.get(entry.id)
    if (!existing) {
      byId.set(entry.id, entry)
      importedCount += 1
    } else {
      const existingTs = Date.parse(existing.outcomeUpdatedAt || existing.createdAt || 0)
      const incomingTs = Date.parse(entry.outcomeUpdatedAt || entry.createdAt || 0)
      if (incomingTs >= existingTs) {
        byId.set(entry.id, entry)
        importedCount += 1
      } else {
        skippedCount += 1
      }
    }
  }

  const merged = [...byId.values()]
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, MAX_ENTRIES)

  if (existingEntries === null) {
    saveDraftHistory(merged)
  }

  return {
    ok: true,
    entries: merged,
    importedCount,
    skippedCount,
    error: null,
  }
}

export function computeHistoryStats(entries = []) {
  const normalized = (Array.isArray(entries) ? entries : [])
    .map(normalizeHistoryEntry)
    .filter(Boolean)

  const wins = normalized.filter((e) => e.outcome === 'win').length
  const losses = normalized.filter((e) => e.outcome === 'loss').length
  const finished = wins + losses

  const allyMap = new Map()
  const enemyMap = new Map()

  for (const entry of normalized) {
    if (entry.outcome !== 'win' && entry.outcome !== 'loss') continue
    const isWin = entry.outcome === 'win'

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
    total: normalized.length,
    wins,
    losses,
    finished,
    winRate: finished > 0 ? Math.round((wins / finished) * 100) : null,
    topAllies,
    toughestEnemies,
  }
}
