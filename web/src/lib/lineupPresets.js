/**
 * Penyimpanan lokal Preset Lineup / Kombo Favorit (Squad & Draft 5v5).
 * Pure JS dengan fallback aman bila localStorage tidak tersedia.
 */

export const LINEUP_PRESETS_KEY = 'mlplus_lineup_presets_v1'
export const MAX_LINEUP_PRESETS = 12

/**
 * @typedef {object} LineupPreset
 * @property {string} id
 * @property {string} name
 * @property {(string|null)[]} allyPicks
 * @property {string} createdAt
 */

function normalizePreset(raw) {
  if (!raw || typeof raw !== 'object') return null
  const name = String(raw.name || '').trim().slice(0, 32)
  const allyPicks = Array.isArray(raw.allyPicks)
    ? raw.allyPicks.slice(0, 5).map((s) => (typeof s === 'string' && s.trim() ? s.trim().toLowerCase() : null))
    : []
  while (allyPicks.length < 5) allyPicks.push(null)
  if (!name || !allyPicks.some(Boolean)) return null
  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : `preset-${Date.now()}`,
    name,
    allyPicks,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
  }
}

/** @returns {LineupPreset[]} */
export function loadLineupPresets() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return []
    const parsed = JSON.parse(window.localStorage.getItem(LINEUP_PRESETS_KEY) || '[]')
    if (!Array.isArray(parsed)) return []
    return parsed.map(normalizePreset).filter(Boolean).slice(0, MAX_LINEUP_PRESETS)
  } catch {
    return []
  }
}

/**
 * @param {LineupPreset[]} presets
 * @returns {boolean}
 */
export function saveLineupPresets(presets) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false
    const clean = (Array.isArray(presets) ? presets : []).map(normalizePreset).filter(Boolean).slice(0, MAX_LINEUP_PRESETS)
    window.localStorage.setItem(LINEUP_PRESETS_KEY, JSON.stringify(clean))
    return true
  } catch {
    return false
  }
}

/**
 * Tambahkan preset baru (mengembalikan daftar terbaru tanpa duplikat nama yang sama).
 * @param {LineupPreset[]} existing
 * @param {string} name
 * @param {(string|null)[]} allyPicks
 * @returns {LineupPreset[]}
 */
export function addLineupPreset(existing, name, allyPicks) {
  const next = normalizePreset({
    id: `preset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    allyPicks,
    createdAt: new Date().toISOString(),
  })
  if (!next) return Array.isArray(existing) ? existing : []
  const filtered = (Array.isArray(existing) ? existing : []).filter(
    (p) => p && p.name.trim().toLowerCase() !== next.name.toLowerCase()
  )
  return [next, ...filtered].slice(0, MAX_LINEUP_PRESETS)
}

/**
 * @param {LineupPreset[]} existing
 * @param {string} id
 * @returns {LineupPreset[]}
 */
export function removeLineupPreset(existing, id) {
  return (Array.isArray(existing) ? existing : []).filter((p) => p && p.id !== id)
}
