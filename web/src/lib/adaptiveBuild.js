/**
 * Aplikasi ML Plus — Adaptive Build Advisor (Fase 4)
 * Pure JS (tanpa React).
 *
 * ATURAN KETAT DATA:
 * JANGAN pernah memfilter item defense asli dari `category === 'defense'`,
 * karena equipment baru dari API masuk dengan default `category='defense'`.
 * Seluruh saran item diambil lewat kolom kurasi `tags` dan `triggers`.
 */

import { getCuratedItems, getItemsByTag, getItemsByTrigger } from './itemFilters.js'

function buildEnemyTagSummary(enemies, heroTags) {
  const tagMap = new Map()
  for (const row of heroTags) {
    if (!row || row.hero_id == null || !row.tag) continue
    const t = String(row.tag).trim().toLowerCase()
    const w = Number.isFinite(Number(row.weight)) ? Number(row.weight) : 1
    if (!tagMap.has(row.hero_id)) tagMap.set(row.hero_id, new Map())
    const inner = tagMap.get(row.hero_id)
    inner.set(t, Math.max(inner.get(t) || 0, w))
  }

  const summary = {
    regenCount: 0,
    regenWeight: 0,
    regenHeroes: [],
    ccCount: 0,
    ccWeight: 0,
    ccHeroes: [],
    suppressionHeroes: [],
    burstCount: 0,
    burstHeroes: [],
    dashCount: 0,
    dashHeroes: [],
    frontlinerCount: 0,
    frontlinerHeroes: [],
    magicScore: 0,
    physicalScore: 0,
    magicHeroes: [],
    physicalHeroes: [],
  }

  for (const enemy of enemies) {
    const tags = tagMap.get(enemy.id) || new Map()
    const roles = (enemy.roles || []).map((r) => r.toLowerCase())

    const sustainW = Math.max(
      tags.get('regen') || 0,
      tags.get('shield') || 0,
      tags.get('sustain') || 0
    )
    if (sustainW > 0) {
      summary.regenCount += 1
      summary.regenWeight += sustainW
      summary.regenHeroes.push(enemy.name)
    }

    const ccW = Math.max(
      tags.get('cc') || 0,
      tags.get('hard_cc') || 0,
      tags.get('aoe_cc') || 0,
      tags.get('suppression') || 0
    )
    if (ccW > 0) {
      summary.ccCount += 1
      summary.ccWeight += ccW
      summary.ccHeroes.push(enemy.name)
    }
    if ((tags.get('suppression') || 0) > 0) {
      summary.suppressionHeroes.push(enemy.name)
    }

    if ((tags.get('burst') || 0) > 0) {
      summary.burstCount += 1
      summary.burstHeroes.push(enemy.name)
    }

    if (Math.max(tags.get('dash') || 0, tags.get('high_mobility') || 0) > 0) {
      summary.dashCount += 1
      summary.dashHeroes.push(enemy.name)
    }

    if ((tags.get('frontliner') || 0) > 0 || roles.includes('tank')) {
      summary.frontlinerCount += 1
      summary.frontlinerHeroes.push(enemy.name)
    }

    const dt = (enemy.damage_type || '').toLowerCase()
    if (dt === 'magic' || roles.includes('mage')) {
      summary.magicScore += 1
      summary.magicHeroes.push(enemy.name)
    } else if (dt === 'mixed') {
      summary.magicScore += 0.5
      summary.physicalScore += 0.5
      summary.magicHeroes.push(enemy.name)
      summary.physicalHeroes.push(enemy.name)
    } else if (dt === 'physical') {
      summary.physicalScore += 1
      summary.physicalHeroes.push(enemy.name)
    }
  }

  return summary
}

/**
 * Analisis komposisi musuh dan hasilkan flag Adaptive Build (item, spell, prioritas defense).
 */
export function getAdaptiveBuildAdvice({
  heroes = [],
  heroTags = [],
  items = [],
  enemyPickSlugs = [],
}) {
  const bySlug = new Map(heroes.map((h) => [h.slug, h]))
  const enemies = (enemyPickSlugs || []).map((s) => bySlug.get(s)).filter(Boolean)

  if (enemies.length === 0) {
    return {
      enemyCount: 0,
      damageSplit: { magicPct: 0, physicalPct: 0 },
      flags: [],
      hasCuratedItems: getCuratedItems(items).length > 0,
    }
  }

  const summary = buildEnemyTagSummary(enemies, heroTags)
  const curatedItems = getCuratedItems(items)
  const totalDmg = summary.magicScore + summary.physicalScore
  const magicPct = totalDmg > 0 ? Math.round((summary.magicScore / totalDmg) * 100) : 0
  const physicalPct = totalDmg > 0 ? 100 - magicPct : 0
  const flags = []

  // 1. Anti-Heal (sustain/regen/shield)
  if (summary.regenCount >= 2 || summary.regenWeight >= 1.5) {
    const suggested = getItemsByTag(curatedItems, 'anti_heal')
    flags.push({
      id: 'anti_heal',
      severity: summary.regenCount >= 2 ? 'high' : 'medium',
      title: summary.regenCount >= 2 ? 'Wajib Anti-Heal' : 'Pertimbangkan Anti-Heal',
      reason: `Musuh punya sustain/heal/shield dari ${summary.regenHeroes.join(', ')}.`,
      items: suggested.map((it) => ({
        slug: it.slug,
        name: it.name,
        category: it.category,
        icon_url: it.icon_url || null,
        note: it.reason_template || 'Kurangi efek heal & shield musuh',
      })),
      fallbackRule:
        suggested.length === 0
          ? 'Bawa item efek anti-heal sesuai tipe hero (magic/physical/tank).'
          : null,
    })
  }

  // 2. Anti-CC / Battle Spell Purify
  if (summary.ccCount >= 2 || summary.ccWeight >= 2.4) {
    const antiCcItems = getItemsByTag(curatedItems, 'anti_cc')
    const hasSuppression = summary.suppressionHeroes.length > 0
    flags.push({
      id: 'anti_cc',
      severity: summary.ccCount >= 3 ? 'high' : 'medium',
      title: 'Prioritaskan Purify & Anti-CC',
      reason: `Musuh padat CC (${summary.ccHeroes.join(', ')}).${
        hasSuppression
          ? ` Catatan: Purify tidak melepas suppression (${summary.suppressionHeroes.join(', ')}).`
          : ''
      }`,
      items: antiCcItems.map((it) => ({
        slug: it.slug,
        name: it.name,
        category: it.category,
        icon_url: it.icon_url || null,
        note: it.reason_template || 'Lepas & kebal sementara dari crowd control',
      })),
      fallbackRule:
        antiCcItems.length === 0
          ? 'Gunakan Battle Spell Purify untuk core/marksman/mage dan sepatu pengurang durasi CC.'
          : null,
    })
  }

  // 3. Dominasi Magic Damage
  if (totalDmg > 0 && (magicPct >= 60 || summary.magicScore >= 3)) {
    const magicDefItems = getItemsByTag(curatedItems, 'magic_def')
    flags.push({
      id: 'magic_def',
      severity: magicPct >= 65 ? 'high' : 'medium',
      title: 'Prioritas Magic Defense',
      reason: `Komposisi damage musuh didominasi Magic (${magicPct}%: ${summary.magicHeroes.join(', ')}).`,
      items: magicDefItems.map((it) => ({
        slug: it.slug,
        name: it.name,
        category: it.category,
        icon_url: it.icon_url || null,
        note: it.reason_template || 'Redam magic damage musuh',
      })),
      fallbackRule:
        magicDefItems.length === 0
          ? 'Belum ada item magic_def terkurasi di database; prioritaskan Magic Defense sesuai burst vs poke.'
          : null,
    })
  }

  // 4. Dominasi Physical Damage
  if (totalDmg > 0 && (physicalPct >= 60 || summary.physicalScore >= 3)) {
    const physDefItems = getItemsByTag(curatedItems, 'phys_def')
    flags.push({
      id: 'phys_def',
      severity: physicalPct >= 65 ? 'high' : 'medium',
      title: 'Prioritas Physical Defense',
      reason: `Komposisi damage musuh didominasi Physical (${physicalPct}%: ${summary.physicalHeroes.join(', ')}).`,
      items: physDefItems.map((it) => ({
        slug: it.slug,
        name: it.name,
        category: it.category,
        icon_url: it.icon_url || null,
        note: it.reason_template || 'Redam physical damage musuh',
      })),
      fallbackRule:
        physDefItems.length === 0
          ? 'Belum ada item phys_def terkurasi di database; prioritaskan Physical Defense.'
          : null,
    })
  }

  // 5. Ancaman Frontliner tebal -> Anti-Tank
  if (summary.frontlinerCount >= 2) {
    const antiTankItems = getItemsByTag(curatedItems, 'anti_tank')
    flags.push({
      id: 'anti_tank',
      severity: summary.frontlinerCount >= 3 ? 'high' : 'medium',
      title: 'Pertimbangkan Item Anti-Tank',
      reason: `Musuh memiliki ${summary.frontlinerCount} frontliner tebal (${summary.frontlinerHeroes.join(', ')}).`,
      items: antiTankItems.map((it) => ({
        slug: it.slug,
        name: it.name,
        category: it.category,
        icon_url: it.icon_url || null,
        note: it.reason_template || 'Efektif menembus HP/defense frontliner musuh',
      })),
      fallbackRule:
        antiTankItems.length === 0
          ? 'Gunakan item penetrasi (Malefic Roar/Divine Glaive) atau damage berbasis HP.'
          : null,
    })
  }

  // 6. Ancaman Burst / Dash tinggi
  if (summary.burstCount >= 2 || summary.dashCount >= 2) {
    const triggerItems = [
      ...getItemsByTrigger(curatedItems, 'burst'),
      ...getItemsByTrigger(curatedItems, 'initiator'),
    ]
    const seen = new Set()
    const uniqueItems = triggerItems.filter((it) => {
      if (seen.has(it.slug)) return false
      seen.add(it.slug)
      return true
    })

    const notes = []
    if (summary.burstCount >= 2) notes.push(`burst (${summary.burstHeroes.join(', ')})`)
    if (summary.dashCount >= 2) notes.push(`mobilitas/dash tinggi (${summary.dashHeroes.join(', ')})`)

    flags.push({
      id: 'survivability',
      severity: 'info',
      title: 'Waspada Burst & Mobilitas',
      reason: `Musuh memiliki ${notes.join(' serta ')}.`,
      items: uniqueItems.map((it) => ({
        slug: it.slug,
        name: it.name,
        category: it.category,
        icon_url: it.icon_url || null,
        note: it.reason_template || 'Opsi bertahan dari burst/dive musuh',
      })),
      fallbackRule: 'Pertimbangkan item/spell bertahan hidup dan jaga posisi backline.',
    })
  }

  return {
    enemyCount: enemies.length,
    damageSplit: { magicPct, physicalPct },
    flags,
    hasCuratedItems: curatedItems.length > 0,
  }
}
