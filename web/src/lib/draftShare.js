const VALID_RANK_TIER_IDS = new Set(['all', 'epic', 'legend', 'mythic', 'honor', 'glory'])

const GROUP_KEYS = [
  ['ab', 'allyBans'],
  ['eb', 'enemyBans'],
  ['ap', 'allyPicks'],
  ['ep', 'enemyPicks'],
]

function normalizeList(rawStr, validSlugsSet) {
  if (!rawStr) return [null, null, null, null, null]
  const parts = rawStr.split(',').slice(0, 5)
  const out = [null, null, null, null, null]
  const seen = new Set()
  for (let i = 0; i < parts.length; i += 1) {
    const slug = parts[i].trim().toLowerCase()
    if (!slug || seen.has(slug)) continue
    if (!validSlugsSet || validSlugsSet.has(slug)) {
      out[i] = slug
      seen.add(slug)
    }
  }
  return out
}

export function buildDraftShareUrl({ draft, rankTier = 'all', baseUrl } = {}) {
  const originUrl =
    baseUrl ||
    (typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : 'https://localhost/')
  const params = new URLSearchParams()

  for (const [paramKey, groupKey] of GROUP_KEYS) {
    const raw = (draft?.[groupKey] || []).map((s) => s || '')
    while (raw.length > 0 && !raw[raw.length - 1]) raw.pop()
    if (raw.length > 0) params.set(paramKey, raw.join(','))
  }

  if (rankTier && rankTier !== 'all') {
    params.set('rt', rankTier)
  }

  const query = params.toString()
  return query ? `${originUrl}?${query}` : originUrl
}

export function parseDraftFromSearch(search, validSlugsSet = null) {
  const params = new URLSearchParams(search || '')
  const hasDraftParam = GROUP_KEYS.some(([paramKey]) => params.has(paramKey))
  if (!hasDraftParam) return null

  const draft = {
    allyBans: normalizeList(params.get('ab'), validSlugsSet),
    enemyBans: normalizeList(params.get('eb'), validSlugsSet),
    allyPicks: normalizeList(params.get('ap'), validSlugsSet),
    enemyPicks: normalizeList(params.get('ep'), validSlugsSet),
  }

  const hasAnyValid = Object.values(draft).some((list) => list.some(Boolean))
  if (!hasAnyValid) return null

  const rawRank = (params.get('rt') || '').trim().toLowerCase()
  const rankTier = VALID_RANK_TIER_IDS.has(rawRank) ? rawRank : null

  return { draft, rankTier }
}
