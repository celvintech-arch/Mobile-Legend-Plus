/**
 * Utilitas filter item untuk Fase 3/4+.
 *
 * CATATAN PENTING DATA:
 * Endpoint /academy/equipment Rone Arena API tidak mengirim kategori atau harga,
 * sehingga equipment baru otomatis tersimpan di DB dengan default `category='defense'`.
 * Oleh karena itu, JANGAN filter item defense asli hanya dari `category === 'defense'`.
 * Selalu andalkan kolom kurasi manual `tags` dan `triggers`.
 */

export const LEGACY_ITEM_SLUGS = new Set([
  // 7 slug removed / discarded / non-equipment dari API
  'allow-throw',
  'ares-crown-removed',
  'evil-hunter-removed',
  'goldshine-hammer-removed',
  'greedy-crusher-removed',
  'throw-forbidden',
  'twilight-armor-discarded',
  // 8 item jungle / roam mask lama
  'beast-killer',
  'raptor-machete',
  'pillager-axe',
  'star-shard',
  'wooden-mask',
  'courage-mask',
  'shadow-mask',
  'awe-mask',
])

export function isDeprecatedItem(item) {
  if (!item) return true
  const slug = String(item.slug || '').trim().toLowerCase()
  if (!slug) return true
  if (LEGACY_ITEM_SLUGS.has(slug)) return true
  if (slug.endsWith('-removed') || slug.endsWith('-discarded')) return true
  return false
}

export function getCuratedItems(items = []) {
  return items.filter(
    (item) =>
      !isDeprecatedItem(item) &&
      ((Array.isArray(item.tags) && item.tags.length > 0) ||
        (Array.isArray(item.triggers) && item.triggers.length > 0))
  )
}

export function getItemsByTag(items = [], tag) {
  return items.filter((item) => !isDeprecatedItem(item) && Array.isArray(item.tags) && item.tags.includes(tag))
}

export function getItemsByTrigger(items = [], trigger) {
  return items.filter((item) => !isDeprecatedItem(item) && Array.isArray(item.triggers) && item.triggers.includes(trigger))
}

export function getAdaptiveDefenseItems(items = [], defenseType) {
  // defenseType: 'phys_def' | 'magic_def' | 'anti_heal'
  return getItemsByTag(items, defenseType)
}
