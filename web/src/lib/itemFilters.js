/**
 * Utilitas filter item untuk Fase 3/4.
 *
 * CATATAN PENTING DATA:
 * Endpoint /academy/equipment Rone Arena API tidak mengirim kategori atau harga,
 * sehingga equipment baru otomatis tersimpan di DB dengan default `category='defense'`.
 * Oleh karena itu, JANGAN filter item defense asli hanya dari `category === 'defense'`.
 * Selalu andalkan kolom kurasi manual `tags` dan `triggers`.
 */

export function getCuratedItems(items = []) {
  return items.filter(
    (item) =>
      (Array.isArray(item.tags) && item.tags.length > 0) ||
      (Array.isArray(item.triggers) && item.triggers.length > 0)
  )
}

export function getItemsByTag(items = [], tag) {
  return items.filter((item) => Array.isArray(item.tags) && item.tags.includes(tag))
}

export function getItemsByTrigger(items = [], trigger) {
  return items.filter((item) => Array.isArray(item.triggers) && item.triggers.includes(trigger))
}

export function getAdaptiveDefenseItems(items = [], defenseType) {
  // defenseType: 'phys_def' | 'magic_def' | 'anti_heal'
  return getItemsByTag(items, defenseType)
}
