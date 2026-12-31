import { getSupabaseConfigError, isSupabaseConfigured, supabase } from './supabase'
import { idbDelete, idbGet, idbSet, isValidMetaSnapshot } from './idbCache'

const CACHE_KEY = 'mlplus_meta_cache_v1'
const PAGE_SIZE = 1000

// 6 rank tier aktif di Rone Arena API v1.16.1; 'immortal' belum tersedia.
export const ACTIVE_RANK_TIERS = [
  { id: 'all', label: 'Semua Rank' },
  { id: 'epic', label: 'Epic' },
  { id: 'legend', label: 'Legend' },
  { id: 'mythic', label: 'Mythic' },
  { id: 'honor', label: 'Honor' },
  { id: 'glory', label: 'Glory' },
]

export const UNAVAILABLE_RANK_TIERS = [
  { id: 'immortal', label: 'Immortal', reason: 'Belum tersedia dari sumber data' },
]

export const STANDARD_LANES = [
  'Gold Lane',
  'EXP Lane',
  'Mid Lane',
  'Jungle',
  'Roam',
]

export const STANDARD_ROLES = [
  'Tank',
  'Fighter',
  'Assassin',
  'Mage',
  'Marksman',
  'Support',
]

export function readLocalCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (!isValidMetaSnapshot(parsed)) return null
    return parsed
  } catch {
    return null
  }
}

function removeLegacyLocalCache() {
  try {
    localStorage.removeItem(CACHE_KEY)
  } catch {
    // ignore storage errors
  }
}

function writeLocalCache(data) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(data))
    return true
  } catch {
    // Jika kuota localStorage penuh, aplikasi tetap jalan dari state memori.
    return false
  }
}

export async function readMetaCache() {
  const fromIdb = await idbGet(CACHE_KEY)
  if (isValidMetaSnapshot(fromIdb)) return fromIdb

  const legacy = readLocalCache()
  if (!legacy) return null

  // Migrasi sekali jalan dari localStorage ke IndexedDB agar kuota localStorage lega
  const migrated = await idbSet(CACHE_KEY, legacy)
  if (migrated) removeLegacyLocalCache()
  return legacy
}

async function writeMetaCache(data) {
  const savedToIdb = await idbSet(CACHE_KEY, data)
  if (savedToIdb) {
    removeLegacyLocalCache()
    return true
  }
  return writeLocalCache(data)
}

async function fetchAllRows(table, columns, orderCols = null, eqFilters = null) {
  const rows = []
  let from = 0

  while (true) {
    let query = supabase.from(table).select(columns)
    if (eqFilters && typeof eqFilters === 'object') {
      for (const [col, val] of Object.entries(eqFilters)) {
        if (val !== undefined && val !== null) {
          query = query.eq(col, val)
        }
      }
    }
    if (Array.isArray(orderCols)) {
      for (const col of orderCols) {
        query = query.order(col, { ascending: true })
      }
    } else if (orderCols) {
      query = query.order(orderCols, { ascending: true })
    }
    query = query.range(from, from + PAGE_SIZE - 1)
    const { data, error } = await query
    if (error) {
      throw new Error(`Gagal memuat tabel ${table}: ${error.message}`)
    }
    const batch = data || []
    rows.push(...batch)
    if (batch.length < PAGE_SIZE) break
    from += PAGE_SIZE
  }

  return rows
}

/**
 * Muat data MLBB dengan strategi hemat egress:
 * 1. Cek id & last_synced_at pada tabel `patches` terlebih dahulu.
 * 2. Jika identik dengan cache lokal -> pakai cache (tanpa mengunduh ulang 6 tabel).
 * 3. Jika berbeda atau belum ada cache -> unduh paralel seluruh tabel read-only.
 * 4. Jika koneksi gagal -> fallback ke cache lokal bila tersedia.
 */
export async function loadMetaBundle({ forceRefresh = false } = {}) {
  const cached = await readMetaCache()
  const configError = getSupabaseConfigError()

  if (!isSupabaseConfigured || !supabase) {
    if (cached) {
      return {
        data: cached,
        source: 'cache_offline',
        warning: configError,
        error: null,
      }
    }
    return {
      data: null,
      source: 'none',
      warning: null,
      error: configError,
    }
  }

  try {
    const { data: activePatch, error: patchError } = await supabase
      .from('patches')
      .select('id, release_date, active_window, is_active, data_status, notes, gameplan_notes, last_synced_at, updated_at')
      .eq('is_active', true)
      .limit(1)
      .maybeSingle()

    if (patchError) {
      throw new Error(`Gagal memeriksa versi patch: ${patchError.message}`)
    }

    if (!activePatch) {
      throw new Error('Belum ada patch aktif di tabel patches.')
    }

    const cacheIsFresh =
      !forceRefresh &&
      cached &&
      cached.patch?.id === activePatch.id &&
      (cached.patch?.last_synced_at || null) === (activePatch.last_synced_at || null) &&
      cached.heroes.length > 0

    if (cacheIsFresh) {
      return {
        data: cached,
        source: 'cache_fresh',
        warning: null,
        error: null,
      }
    }

    const [heroes, heroTags, heroStats, heroMatchups, items] = await Promise.all([
      fetchAllRows(
        'heroes',
        'id, external_id, slug, name, roles, lanes, damage_type, power_spike, aliases, icon_url, is_active',
        'id'
      ),
      fetchAllRows('hero_tags', 'hero_id, tag, weight, source, note', ['hero_id', 'tag']),
      fetchAllRows(
        'hero_stats',
        'patch_id, hero_id, rank_tier, time_window, win_rate, pick_rate, ban_rate, trend_delta_ban, trend_delta_pick, sample_confidence, timeline_wr, timeline_lane, timeline_total_wr, timeline_wr_by_lane, data_source, synced_at',
        'id',
        { patch_id: activePatch.id }
      ),
      fetchAllRows(
        'hero_matchups',
        'patch_id, hero_id, target_hero_id, relation_type, delta_score, source, rank_tier, reason',
        'id',
        { patch_id: activePatch.id }
      ),
      fetchAllRows(
        'items',
        'id, external_id, slug, name, category, cost, tags, triggers, reason_template, icon_url, is_active',
        'id'
      ),
    ])

    heroes.sort((a, b) => a.name.localeCompare(b.name))
    items.sort((a, b) => a.name.localeCompare(b.name))

    const bundle = {
      patch: activePatch,
      heroes: heroes.filter((h) => h.is_active !== false),
      heroTags,
      heroStats,
      heroMatchups,
      items: items.filter((it) => it.is_active !== false),
      fetchedAt: new Date().toISOString(),
    }

    await writeMetaCache(bundle)

    return {
      data: bundle,
      source: 'network',
      warning: null,
      error: null,
    }
  } catch (err) {
    if (cached) {
      return {
        data: cached,
        source: 'cache_offline',
        warning: `Menampilkan cache lokal (${err.message}).`,
        error: null,
      }
    }
    return {
      data: null,
      source: 'none',
      warning: null,
      error: err.message || 'Gagal terhubung ke Supabase.',
    }
  }
}

export async function clearLocalCache() {
  removeLegacyLocalCache()
  return idbDelete(CACHE_KEY)
}
