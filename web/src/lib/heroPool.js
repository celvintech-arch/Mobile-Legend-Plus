import { STANDARD_LANES } from './dataCache'

const POOL_KEY = 'mlplus_hero_pool_v1'

export function createEmptyPool() {
  return STANDARD_LANES.reduce((acc, lane) => {
    acc[lane] = []
    return acc
  }, {})
}

export function loadHeroPool() {
  const base = createEmptyPool()
  try {
    const raw = localStorage.getItem(POOL_KEY)
    if (!raw) return base
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return base

    for (const lane of STANDARD_LANES) {
      const list = parsed[lane]
      if (Array.isArray(list)) {
        base[lane] = [...new Set(list.filter((s) => typeof s === 'string' && s.trim()))]
      }
    }
    return base
  } catch {
    return base
  }
}

export function saveHeroPool(pool) {
  try {
    localStorage.setItem(POOL_KEY, JSON.stringify(pool))
    return true
  } catch {
    return false
  }
}

export function exportHeroPoolJson(pool) {
  const payload = {
    app: 'Aplikasi ML Plus',
    schema: 'hero_pool_v1',
    exportedAt: new Date().toISOString(),
    pool,
  }
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `mlplus-hero-pool-${new Date().toISOString().slice(0, 10)}.json`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}

export function parseImportedHeroPool(rawText, validSlugsSet = null) {
  const parsed = JSON.parse(rawText)
  const sourcePool = parsed?.pool && typeof parsed.pool === 'object' ? parsed.pool : parsed
  if (!sourcePool || typeof sourcePool !== 'object') {
    throw new Error('Format JSON tidak valid. Harus berisi objek lane hero pool.')
  }

  const next = createEmptyPool()
  let importedCount = 0
  let recognizedAnyLane = false

  for (const lane of STANDARD_LANES) {
    if (Array.isArray(sourcePool[lane])) {
      recognizedAnyLane = true
      const cleaned = sourcePool[lane]
        .filter((s) => typeof s === 'string' && s.trim())
        .map((s) => s.trim().toLowerCase())
        .filter((s) => (!validSlugsSet || validSlugsSet.has(s)))
      next[lane] = [...new Set(cleaned)]
      importedCount += next[lane].length
    }
  }

  if (!recognizedAnyLane) {
    throw new Error('JSON tidak memiliki daftar lane standar (Gold Lane, EXP Lane, Mid Lane, Jungle, Roam).')
  }

  return { pool: next, importedCount }
}
