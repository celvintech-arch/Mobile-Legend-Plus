/**
 * Aplikasi ML Plus — Adaptive Build Advisor v2 (Role & Hero-Aware)
 * Pure JS (tanpa React).
 *
 * ATURAN KETAT DATA:
 * JANGAN pernah memfilter item defense asli hanya dari `category === 'defense'`,
 * karena equipment baru dari API masuk dengan default `category='defense'`.
 * Seluruh saran item defensif/counter diambil lewat kolom kurasi `tags` dan `triggers`.
 */

import { getCuratedItems, getItemsByTag } from './itemFilters.js'

const ARCHETYPE_LABELS = {
  tank_roam: 'Tank / Roam',
  fighter: 'Fighter',
  marksman: 'Marksman',
  mage: 'Mage',
  assassin: 'Assassin',
  team: 'Semua Role',
}

/**
 * Override build per hero untuk mekanik unik yang tidak terwakili oleh role standar.
 */
export const HERO_BUILD_OVERRIDES = {
  marcel: {
    archetype: 'tank_roam',
    damageProfile: 'defense_scaling',
    avoidItemSlugs: [
      'sea-halberd',
      'malefic-roar',
      'malefic-gun',
      'demon-hunter-sword',
      'rose-gold-meteor',
      'wind-of-nature',
      'glowing-wand',
      'divine-glaive',
      'genius-wand',
      'blood-wings',
      'wishing-lantern',
      'clock-of-destiny',
    ],
    preferredItemSlugs: [
      'thunder-belt',
      'dominance-ice',
      'antique-cuirass',
      'athenas-shield',
      'blade-armor',
      'oracle',
      'immortality',
      'radiant-armor',
    ],
    note: 'Marcel mengonversi defense ke damage/utilitas — fokus item Tank/Defense, hindari item damage fisik biasa.',
  },
  edith: {
    archetype: 'tank_roam',
    damageProfile: 'defense_scaling',
    avoidItemSlugs: [
      'sea-halberd',
      'malefic-roar',
      'malefic-gun',
      'demon-hunter-sword',
      'rose-gold-meteor',
      'wind-of-nature',
      'glowing-wand',
      'divine-glaive',
      'genius-wand',
      'blood-wings',
      'wishing-lantern',
      'clock-of-destiny',
      'winter-crown',
    ],
    preferredItemSlugs: [
      'thunder-belt',
      'oracle',
      'dominance-ice',
      'antique-cuirass',
      'athenas-shield',
      'blade-armor',
      'chastise-pauldron',
      'radiant-armor',
      'immortality',
    ],
    note: 'Primal Wrath mengubah tiap Extra Phys/Magic Def menjadi 3.5 Magic Power — fokus Thunder Belt, Oracle (shield amp) & defense.',
  },
}

const PHYSICAL_OFFENSIVE_SLUGS = new Set([
  'sea-halberd',
  'malefic-roar',
  'malefic-gun',
  'demon-hunter-sword',
  'rose-gold-meteor',
  'wind-of-nature',
  // Batch 11 Tier-3 physical items
  'war-axe',
  'endless-battle',
  'corrosion-scythe',
  'golden-staff',
  'haas-claws',
  'blade-of-despair',
  'sky-piercer',
])

const MAGIC_OFFENSIVE_SLUGS = new Set([
  'glowing-wand',
  'divine-glaive',
  'genius-wand',
  'blood-wings',
  'wishing-lantern',
  'clock-of-destiny',
  // Batch 11 Tier-3 magic items
  'ice-queen-wand',
  'enchanted-talisman',
  'concentrated-energy',
  'holy-crystal',
])

const TANK_ONLY_DEF_SLUGS = new Set([
  'blade-armor',
  'chastise-pauldron',
  'cursed-helmet',
  'guardian-helmet',
  'thunder-belt',
])

const ULT_RELIANT_HERO_SLUGS = new Set([
  'angela',
  'estes',
  'floryn',
  'diggie',
  'atlas',
  'tigreal',
  'chip',
  'kaja',
  'zetian',
  'vexana',
  'valentina',
])

const SQUISHY_SURVIVAL_SLUGS = new Set([
  'wind-of-nature',
  'rose-gold-meteor',
  'winter-crown',
  'blood-wings',
])

const OASIS_ELIGIBLE_HERO_SLUGS = new Set([
  'rafaela',
  'estes',
  'floryn',
  'angela',
  'mathilda',
  'minotaur',
])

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
    initiatorCount: 0,
    frontlinerCount: 0,
    frontlinerHeroes: [],
    magicScore: 0,
    physicalScore: 0,
    magicHeroes: [],
    physicalHeroes: [],
    magicBurstHeroes: [],
    magicDpsHeroes: [],
    physSkillBurstHeroes: [],
    physBasicDpsHeroes: [],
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

    const hasBurst = (tags.get('burst') || 0) > 0 || (tags.get('aoe_burst') || 0) > 0
    const hasDps = (tags.get('dps') || 0) > 0
    const hasPoke = (tags.get('poke') || 0) > 0

    if (hasBurst) {
      summary.burstCount += 1
      summary.burstHeroes.push(enemy.name)
    }

    if (Math.max(tags.get('dash') || 0, tags.get('high_mobility') || 0) > 0) {
      summary.dashCount += 1
      summary.dashHeroes.push(enemy.name)
    }

    if ((tags.get('initiator') || 0) > 0) {
      summary.initiatorCount += 1
    }

    if ((tags.get('frontliner') || 0) > 0 || roles.includes('tank')) {
      summary.frontlinerCount += 1
      summary.frontlinerHeroes.push(enemy.name)
    }

    const dt = (enemy.damage_type || '').toLowerCase()
    const isMagic = dt === 'magic' || dt === 'mixed' || roles.includes('mage')
    const isPhysical = dt === 'physical' || dt === 'mixed'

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

    if (isMagic) {
      if (hasBurst) summary.magicBurstHeroes.push(enemy.name)
      if (hasDps || hasPoke) summary.magicDpsHeroes.push(enemy.name)
    }
    if (isPhysical) {
      if (roles.includes('marksman') || (hasDps && !roles.includes('assassin'))) {
        summary.physBasicDpsHeroes.push(enemy.name)
      }
      if (hasBurst && (roles.includes('assassin') || roles.includes('fighter') || !roles.includes('marksman'))) {
        summary.physSkillBurstHeroes.push(enemy.name)
      }
    }
  }

  return summary
}

function resolveArchetypeFromRoles(roles = []) {
  const lower = roles.map((r) => String(r).toLowerCase())
  if (lower.includes('tank') || lower.includes('support')) return 'tank_roam'
  if (lower.includes('marksman')) return 'marksman'
  if (lower.includes('mage')) return 'mage'
  if (lower.includes('assassin')) return 'assassin'
  if (lower.includes('fighter')) return 'fighter'
  return 'team'
}

function resolveRecipient({ heroes, selectedHeroSlug, selectedRole, buildVariant = null }) {
  if (selectedHeroSlug) {
    const hero = heroes.find((h) => h.slug === selectedHeroSlug)
    if (hero) {
      if (hero.slug === 'bane') {
        const variant = buildVariant === 'physical' ? 'physical' : 'magic'
        const isPhys = variant === 'physical'
        return {
          slug: hero.slug,
          name: hero.name,
          role: isPhys ? 'Fighter' : 'Mage',
          archetype: isPhys ? 'fighter' : 'mage',
          label: isPhys ? 'Bane Physical' : 'Bane Magic',
          damageType: isPhys ? 'physical' : 'magic',
          buildVariant: variant,
          supportsBuildVariant: true,
          override: isPhys
            ? {
                avoidItemSlugs: [...MAGIC_OFFENSIVE_SLUGS, 'winter-crown'],
                preferredItemSlugs: ['sea-halberd', 'malefic-roar', 'antique-cuirass', 'athenas-shield', 'queens-wings', 'immortality'],
                note: null,
              }
            : {
                avoidItemSlugs: [...PHYSICAL_OFFENSIVE_SLUGS],
                preferredItemSlugs: ['glowing-wand', 'divine-glaive', 'blood-wings', 'winter-crown', 'athenas-shield', 'immortality'],
                note: null,
              },
          overrideNote: null,
        }
      }

      const override = HERO_BUILD_OVERRIDES[hero.slug] || null
      const roleOverride = selectedRole && selectedRole !== 'ALL' ? [selectedRole] : hero.roles || []
      const archetype = override?.archetype || resolveArchetypeFromRoles(roleOverride)
      const damageType = override?.damageProfile || (hero.damage_type || 'physical').toLowerCase()
      return {
        slug: hero.slug,
        name: hero.name,
        role: hero.roles?.[0] || selectedRole || null,
        archetype,
        label: ARCHETYPE_LABELS[archetype] || 'Hero',
        damageType,
        buildVariant: null,
        supportsBuildVariant: false,
        override,
        overrideNote: override?.note || null,
      }
    }
  }

  if (selectedRole && selectedRole !== 'ALL') {
    const archetype = resolveArchetypeFromRoles([selectedRole])
    const damageType = archetype === 'mage' ? 'magic' : archetype === 'tank_roam' ? 'defense' : 'physical'
    return {
      slug: null,
      name: selectedRole,
      role: selectedRole,
      archetype,
      label: ARCHETYPE_LABELS[archetype] || selectedRole,
      damageType,
      override: null,
      overrideNote: null,
    }
  }

  return {
    slug: null,
    name: null,
    role: null,
    archetype: 'team',
    label: ARCHETYPE_LABELS.team,
    damageType: 'mixed',
    override: null,
    overrideNote: null,
  }
}

function isItemSuitableForRecipient(item, recipient) {
  if (!item || item.category === 'battle_spell' || item.category === 'spell' || item.category === 'emblem') return false
  const slug = item.slug
  const { archetype, damageType, override } = recipient

  if (override?.avoidItemSlugs?.includes(slug)) return false
  if (slug === 'flask-of-the-oasis') {
    if (recipient.slug) return OASIS_ELIGIBLE_HERO_SLUGS.has(recipient.slug)
    return String(recipient.role || '').toLowerCase() === 'support'
  }
  if (archetype === 'team') return true

  const isMagicUser = damageType === 'magic'
  const isPhysicalUser = damageType === 'physical' || damageType === 'mixed'

  if (archetype === 'tank_roam') {
    if (PHYSICAL_OFFENSIVE_SLUGS.has(slug) || MAGIC_OFFENSIVE_SLUGS.has(slug)) return false
    if (slug === 'winter-crown') return false
    return true
  }

  if (archetype === 'fighter') {
    if (!isMagicUser && MAGIC_OFFENSIVE_SLUGS.has(slug)) return false
    if (slug === 'wind-of-nature' || slug === 'malefic-gun') return false
    return true
  }

  if (archetype === 'marksman') {
    if (TANK_ONLY_DEF_SLUGS.has(slug) || slug === 'brute-force-breastplate' || slug === 'oracle' || slug === 'queens-wings') {
      return false
    }
    if (!isMagicUser && MAGIC_OFFENSIVE_SLUGS.has(slug)) return false
    if (!isPhysicalUser && PHYSICAL_OFFENSIVE_SLUGS.has(slug)) return false
    return true
  }

  if (archetype === 'mage') {
    if (TANK_ONLY_DEF_SLUGS.has(slug) || slug === 'brute-force-breastplate' || slug === 'oracle' || slug === 'queens-wings') {
      return false
    }
    if (PHYSICAL_OFFENSIVE_SLUGS.has(slug)) return false
    return true
  }

  if (archetype === 'assassin') {
    if (TANK_ONLY_DEF_SLUGS.has(slug)) return false
    if (!isMagicUser && MAGIC_OFFENSIVE_SLUGS.has(slug)) return false
    if (!isPhysicalUser && PHYSICAL_OFFENSIVE_SLUGS.has(slug)) return false
    if (slug === 'wind-of-nature' || slug === 'malefic-gun') return false
    return true
  }

  return true
}

function rankAndMapItems(items, recipient, prioritySlugs = [], limit = 6) {
  const seen = new Set()
  const unique = items.filter((it) => {
    if (!it || seen.has(it.slug)) return false
    seen.add(it.slug)
    return isItemSuitableForRecipient(it, recipient)
  })

  const overridePreferred = recipient.override?.preferredItemSlugs || []
  const scoreItem = (it) => {
    let score = 0
    const pIdx = prioritySlugs.indexOf(it.slug)
    if (pIdx !== -1) score += 100 - pIdx * 5
    const oIdx = overridePreferred.indexOf(it.slug)
    if (oIdx !== -1) score += 40 - oIdx * 2
    if (recipient.archetype === 'marksman' && SQUISHY_SURVIVAL_SLUGS.has(it.slug)) score += 10
    if (recipient.archetype === 'mage' && (it.slug === 'winter-crown' || it.slug === 'blood-wings')) score += 10
    return score
  }

  return unique
    .sort((a, b) => scoreItem(b) - scoreItem(a))
    .slice(0, limit)
    .map((it) => ({
      slug: it.slug,
      name: it.name,
      category: it.category,
      icon_url: it.icon_url || null,
      note: it.reason_template || 'Opsi item adaptif',
    }))
}

function findCatalogEntry(allItems, slug, fallbackName, fallbackCategory, fallbackNote) {
  const found = allItems.find((it) => it.slug === slug)
  if (found) {
    return {
      slug: found.slug,
      name: found.name,
      category: found.category,
      icon_url: found.icon_url || null,
      note: fallbackNote || found.reason_template || found.name,
    }
  }
  return {
    slug,
    name: fallbackName,
    category: fallbackCategory,
    icon_url: null,
    note: fallbackNote,
  }
}

function buildSpellAndEmblemAdvice(summary, recipient, allItems) {
  const isSquishy = recipient.archetype === 'marksman' || recipient.archetype === 'mage' || recipient.archetype === 'assassin'
  const isTankLike = recipient.archetype === 'tank_roam'
  const hasSuppression = summary.suppressionHeroes.length > 0

  const spellPicks = []
  const addSpell = (slug, name, note) => {
    if (spellPicks.some((s) => s.slug === slug)) return
    spellPicks.push(findCatalogEntry(allItems, slug, name, 'battle_spell', note))
  }

  if (summary.ccCount >= 2 && isSquishy) {
    addSpell(
      'purify',
      'Purify',
      hasSuppression
        ? `Lepas CC musuh (tidak melepas suppression: ${summary.suppressionHeroes.join(', ')}).`
        : 'Lepas & kebal sementara dari rantai crowd control musuh.'
    )
  }
  if (summary.burstCount >= 2 && (isTankLike || recipient.archetype === 'fighter')) {
    addSpell('vengeance', 'Vengeance', 'Redam & pantulkan burst saat menahan garis depan.')
  }
  if (summary.burstCount >= 2 && isSquishy) {
    addSpell('aegis', 'Aegis', 'Shield darurat menghadapi dive/burst instan.')
  }
  if (summary.dashCount >= 2 && isTankLike) {
    addSpell('petrify', 'Petrify', 'Kunci hero lincah yang masuk ke lini belakang.')
  }
  if (summary.initiatorCount >= 1 || spellPicks.length === 0) {
    addSpell('flicker', 'Flicker', 'Posisi ulang / keluar cepat dari inisiasi musuh.')
  }
  if (summary.ccCount >= 2 && spellPicks.length < 2 && !isTankLike) {
    addSpell('sprint', 'Sprint', 'Kebal slow & kabur dari kejaran musuh.')
  }

  const emblemPicks = []
  const addEmblem = (slug, name, note) => {
    if (emblemPicks.some((e) => e.slug === slug)) return
    emblemPicks.push(findCatalogEntry(allItems, slug, name, 'emblem', note))
  }

  if (isTankLike) {
    addEmblem('tenacity', 'Tenacity', 'Tambahan defense saat HP turun di tengah war.')
    addEmblem(
      summary.burstCount >= 2 || summary.ccCount >= 2 ? 'pull-yourself-together' : 'concussive-blast',
      summary.burstCount >= 2 || summary.ccCount >= 2 ? 'Pull Yourself Together' : 'Concussive Blast',
      summary.burstCount >= 2 || summary.ccCount >= 2
        ? 'Percepat CD Battle Spell & item aktif saat sering war.'
        : 'Damage area tambahan berbasis max HP.'
    )
  } else if (recipient.archetype === 'fighter') {
    addEmblem('tenacity', 'Tenacity', 'Tahan burst saat duel atau buka teamfight.')
    addEmblem(
      summary.frontlinerCount >= 2 ? 'brave-smite' : 'festival-of-blood',
      summary.frontlinerCount >= 2 ? 'Brave Smite' : 'Festival of Blood',
      summary.frontlinerCount >= 2
        ? 'Regen HP berkala dari skill saat fight panjang.'
        : 'Spell vamp tambahan untuk sustain laning & war.'
    )
  } else if (recipient.archetype === 'marksman') {
    addEmblem(
      summary.burstCount >= 2 ? 'tenacity' : 'quantum-charge',
      summary.burstCount >= 2 ? 'Tenacity' : 'Quantum Charge',
      summary.burstCount >= 2
        ? 'Bantu bertahan dari combo burst assassin/mage.'
        : 'Movement speed & regen ringan untuk kiting.'
    )
    addEmblem('weapons-master', 'Weapons Master', 'Maksimalkan scaling item attack di late game.')
  } else if (recipient.archetype === 'mage') {
    addEmblem(
      summary.ccCount >= 2 ? 'pull-yourself-together' : 'bargain-hunter',
      summary.ccCount >= 2 ? 'Pull Yourself Together' : 'Bargain Hunter',
      summary.ccCount >= 2
        ? 'Pangkas cooldown Purify/Flicker & item bertahan.'
        : 'Percepat item inti di early-mid game.'
    )
    addEmblem('lethal-ignition', 'Lethal Ignition', 'Tambahan damage burst saat kombo mendarat.')
  } else if (recipient.archetype === 'assassin') {
    addEmblem(
      summary.burstCount >= 2 ? 'tenacity' : 'master-assassin',
      summary.burstCount >= 2 ? 'Tenacity' : 'Master Assassin',
      summary.burstCount >= 2
        ? 'Tambahan ketahanan saat masuk ke backline.'
        : 'Naikkan damage pick-off terhadap target terisolasi.'
    )
    addEmblem('killing-spree', 'Killing Spree', 'Regen & speed setelah eliminasi untuk kabur/reset.')
  } else {
    addEmblem('tenacity', 'Tenacity', 'Opsi aman menghadapi burst musuh.')
    addEmblem('pull-yourself-together', 'Pull Yourself Together', 'Percepat CD Battle Spell melawan CC/burst.')
  }

  return {
    spells: spellPicks.slice(0, 2),
    emblems: emblemPicks.slice(0, 2),
  }
}

function buildBootsAdvice(summary, recipient, allItems) {
  const isMage = recipient.archetype === 'mage'
  const isMarksman = recipient.archetype === 'marksman'
  const isTankOrFighter = recipient.archetype === 'tank_roam' || recipient.archetype === 'fighter'
  const isAssassin = recipient.archetype === 'assassin'

  let pick = null
  if (summary.ccCount >= 2) {
    pick = {
      slug: 'tough-boots',
      name: 'Tough Boots',
      note: 'Kurangi durasi CC musuh & tambah Magic Defense sejak early.',
    }
  } else if (
    summary.magicScore >= 3 ||
    summary.magicBurstHeroes.length >= 2 ||
    (summary.magicScore > summary.physicalScore && summary.magicScore >= 2)
  ) {
    pick = {
      slug: 'tough-boots',
      name: 'Tough Boots',
      note: 'Tahan poke/burst Magic musuh & pangkas durasi CC.',
    }
  } else if (
    summary.physBasicDpsHeroes.length >= 2 ||
    summary.physicalScore >= 3 ||
    (isTankOrFighter && summary.physicalScore > summary.magicScore)
  ) {
    pick = {
      slug: 'warrior-boots',
      name: 'Warrior Boots',
      note: 'Tambah Physical Defense terhadap basic attack & tekanan lane fisik.',
    }
  } else if (isMage) {
    pick = {
      slug: 'arcane-boots',
      name: 'Arcane Boots',
      note: 'Magic Penetration early untuk memperbesar burst skill mage.',
    }
  } else if (isMarksman) {
    pick = {
      slug: 'swift-boots',
      name: 'Swift Boots',
      note: 'Tambahan Attack Speed untuk farming & DPS lebih cepat.',
    }
  } else if (isAssassin) {
    pick = {
      slug: 'magic-boots',
      name: 'Magic Boots',
      note: 'Cooldown Reduction untuk rotasi & eksekusi skill lebih sering.',
    }
  } else {
    pick = {
      slug: 'tough-boots',
      name: 'Tough Boots',
      note: 'Opsi sepatu aman melawan CC & damage campuran.',
    }
  }

  return findCatalogEntry(allItems, pick.slug, pick.name, 'movement', pick.note)
}

/**
 * Ringkasan build dasar 1 hero (Sepatu, Battle Spell, Emblem, & catatan override)
 * untuk ditampilkan langsung di HeroDetailModal tanpa perlu mengisi tim musuh.
 */
export function getHeroBaseBuildAdvice({ hero, items = [], buildVariant = null } = {}) {
  if (!hero) return null
  const recipient = resolveRecipient({
    heroes: [hero],
    selectedHeroSlug: hero.slug,
    buildVariant,
  })
  const emptySummary = {
    regenCount: 0,
    ccCount: 0,
    suppressionHeroes: [],
    burstCount: 0,
    dashCount: 0,
    initiatorCount: 0,
    frontlinerCount: 0,
    magicScore: 0,
    physicalScore: 0,
    magicBurstHeroes: [],
    physBasicDpsHeroes: [],
  }
  const boots = buildBootsAdvice(emptySummary, recipient, items)
  const { spells, emblems } = buildSpellAndEmblemAdvice(emptySummary, recipient, items)
  return {
    boots,
    spell: spells[0] || null,
    emblem: emblems[0] || null,
    archetypeLabel: recipient.label,
    overrideNote: recipient.overrideNote,
    supportsBuildVariant: Boolean(recipient.supportsBuildVariant),
  }
}

/**
 * Analisis komposisi musuh dan hasilkan flag Adaptive Build (item, sepatu, spell, emblem, prioritas defense)
 * yang menyesuaikan hero/role penerima (tetap backward-compatible tanpa argumen tim).
 */
export function getAdaptiveBuildAdvice({
  heroes = [],
  heroTags = [],
  items = [],
  enemyPickSlugs = [],
  allyPickSlugs = [],
  selectedHeroSlug = null,
  selectedRole = null,
  buildVariant = null,
}) {
  const bySlug = new Map(heroes.map((h) => [h.slug, h]))
  const enemies = (enemyPickSlugs || []).map((s) => bySlug.get(s)).filter(Boolean)
  const effectiveHeroSlug =
    selectedHeroSlug || (Array.isArray(allyPickSlugs) ? null : null)
  const recipient = resolveRecipient({
    heroes,
    selectedHeroSlug: effectiveHeroSlug,
    selectedRole,
    buildVariant,
  })

  if (enemies.length === 0) {
    return {
      enemyCount: 0,
      damageSplit: { magicPct: 0, physicalPct: 0 },
      recipient: {
        slug: recipient.slug,
        name: recipient.name,
        role: recipient.role,
        archetype: recipient.archetype,
        label: recipient.label,
        damageType: recipient.damageType,
        buildVariant: recipient.buildVariant || null,
        supportsBuildVariant: Boolean(recipient.supportsBuildVariant),
        overrideNote: recipient.overrideNote,
      },
      flags: [],
      boots: null,
      spells: [],
      emblems: [],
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
    const rawAntiHeal = getItemsByTag(curatedItems, 'anti_heal')
    const antiHealPriority =
      recipient.archetype === 'tank_roam'
        ? ['dominance-ice']
        : recipient.damageType === 'magic'
          ? ['glowing-wand', 'dominance-ice']
          : ['sea-halberd', 'dominance-ice', 'glowing-wand']
    const suggested = rankAndMapItems(rawAntiHeal, recipient, antiHealPriority, 3)

    flags.push({
      id: 'anti_heal',
      severity: summary.regenCount >= 2 ? 'high' : 'medium',
      title: summary.regenCount >= 2 ? 'Wajib Anti-Heal' : 'Pertimbangkan Anti-Heal',
      reason: `Musuh punya sustain/heal/shield dari ${summary.regenHeroes.join(', ')}.`,
      items: suggested,
      fallbackRule:
        suggested.length === 0
          ? 'Bawa item efek anti-heal sesuai tipe hero (Dominance Ice / Glowing Wand / Sea Halberd).'
          : null,
    })
  }

  // 2. Anti-CC / Battle Spell Purify
  if (summary.ccCount >= 2 || summary.ccWeight >= 2.4) {
    const rawAntiCc = getItemsByTag(curatedItems, 'anti_cc')
    const ccPriority =
      recipient.archetype === 'tank_roam' || recipient.archetype === 'fighter'
        ? ['tough-boots', 'brute-force-breastplate', 'purify', 'sprint']
        : ['purify', 'tough-boots', 'sprint']
    const antiCcItems = rankAndMapItems(rawAntiCc, recipient, ccPriority, 4)
    // Pastikan spell anti-cc tetap tertera (purify/sprint difilter di isItemSuitableForRecipient -> ambil langsung bila perlu)
    const antiCcSpells = rawAntiCc
      .filter((it) => it.category === 'battle_spell')
      .map((it) => ({
        slug: it.slug,
        name: it.name,
        category: it.category,
        icon_url: it.icon_url || null,
        note: it.reason_template || 'Lepas & kebal sementara dari crowd control',
      }))
    const mergedAntiCc = [...antiCcSpells, ...antiCcItems].filter(
      (it, idx, arr) => arr.findIndex((x) => x.slug === it.slug) === idx
    )
    const orderedAntiCc = mergedAntiCc
      .sort((a, b) => {
        const ai = ccPriority.indexOf(a.slug)
        const bi = ccPriority.indexOf(b.slug)
        return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi)
      })
      .slice(0, 4)
    const hasSuppression = summary.suppressionHeroes.length > 0

    flags.push({
      id: 'anti_cc',
      severity: summary.ccCount >= 3 ? 'high' : 'medium',
      title: 'Prioritaskan Anti-CC',
      reason: `Musuh padat CC (${summary.ccHeroes.join(', ')}).${
        hasSuppression
          ? ` Catatan: Purify tidak melepas suppression (${summary.suppressionHeroes.join(', ')}).`
          : ''
      }`,
      items: orderedAntiCc,
      fallbackRule:
        orderedAntiCc.length === 0
          ? 'Gunakan Battle Spell Purify untuk core/marksman/mage dan sepatu pengurang durasi CC.'
          : null,
    })
  }

  // 3. Magic Defense — bedakan Magic Burst vs Magic DPS / Poke
  const hasMagicThreat =
    totalDmg > 0 &&
    (magicPct >= 60 || summary.magicScore >= 3 || summary.magicBurstHeroes.length >= 2)
  if (hasMagicThreat) {
    const isMagicBurstHeavy = summary.magicBurstHeroes.length > 0 && summary.magicBurstHeroes.length >= summary.magicDpsHeroes.length
    const isMagicDpsHeavy = summary.magicDpsHeroes.length > 0 && !isMagicBurstHeavy
    const magicPriority = isMagicBurstHeavy
      ? ['athenas-shield', 'rose-gold-meteor', 'blood-wings', 'oracle', 'tough-boots', 'cursed-helmet']
      : isMagicDpsHeavy
        ? ['radiant-armor', 'oracle', 'cursed-helmet', 'tough-boots', 'athenas-shield']
        : ['athenas-shield', 'radiant-armor', 'rose-gold-meteor', 'tough-boots', 'oracle']

    const magicDefItems = rankAndMapItems(getItemsByTag(curatedItems, 'magic_def'), recipient, magicPriority, 4)
    const title = isMagicBurstHeavy
      ? 'Prioritas Anti-Magic Burst'
      : isMagicDpsHeavy
        ? 'Prioritas Anti-Magic DPS / Poke'
        : 'Prioritas Magic Defense'
    const reasonDetail = isMagicBurstHeavy
      ? `Ancaman magic burst dari ${summary.magicBurstHeroes.join(', ')}.`
      : isMagicDpsHeavy
        ? `Ancaman magic poke/DPS dari ${summary.magicDpsHeroes.join(', ')}.`
        : `Komposisi damage musuh didominasi Magic (${magicPct}%: ${summary.magicHeroes.join(', ')}).`

    flags.push({
      id: 'magic_def',
      severity: magicPct >= 65 || summary.magicBurstHeroes.length >= 2 ? 'high' : 'medium',
      title,
      reason: reasonDetail,
      items: magicDefItems,
      fallbackRule:
        magicDefItems.length === 0
          ? 'Prioritaskan Athena\'s Shield (vs burst) atau Radiant Armor (vs DPS/poke).'
          : null,
    })
  }

  // 4. Physical Defense — bedakan Phys Skill Burst vs Basic Attack / Crit DPS
  const hasPhysThreat =
    totalDmg > 0 &&
    (physicalPct >= 60 || summary.physicalScore >= 3 || summary.physBasicDpsHeroes.length >= 2)
  if (hasPhysThreat) {
    const isPhysBasicHeavy =
      summary.physBasicDpsHeroes.length > 0 &&
      summary.physBasicDpsHeroes.length >= summary.physSkillBurstHeroes.length
    const isPhysBurstHeavy = summary.physSkillBurstHeroes.length > 0 && !isPhysBasicHeavy
    const physPriority = isPhysBasicHeavy
      ? ['blade-armor', 'chastise-pauldron', 'dominance-ice', 'wind-of-nature', 'warrior-boots', 'thunder-belt']
      : isPhysBurstHeavy
        ? ['antique-cuirass', 'wind-of-nature', 'warrior-boots', 'brute-force-breastplate', 'chastise-pauldron', 'thunder-belt']
        : ['antique-cuirass', 'dominance-ice', 'chastise-pauldron', 'blade-armor', 'wind-of-nature', 'warrior-boots']

    const rawPhysDef = getItemsByTag(curatedItems, 'phys_def')
    const dpsTriggeredPhys = isPhysBasicHeavy
      ? rawPhysDef.filter((it) => Array.isArray(it.triggers) && it.triggers.includes('dps'))
      : []
    const physPool = [
      ...dpsTriggeredPhys,
      ...rawPhysDef.filter((it) => !dpsTriggeredPhys.some((d) => d.slug === it.slug)),
    ]
    const physDefItems = rankAndMapItems(physPool, recipient, physPriority, 4)
    const title = isPhysBasicHeavy
      ? 'Prioritas Anti-Basic Attack / Attack Speed'
      : isPhysBurstHeavy
        ? 'Prioritas Anti-Physical Skill Burst'
        : 'Prioritas Physical Defense'
    const reasonDetail = isPhysBasicHeavy
      ? `Ancaman DPS/crit basic attack dari ${summary.physBasicDpsHeroes.join(', ')}.`
      : isPhysBurstHeavy
        ? `Ancaman physical skill burst dari ${summary.physSkillBurstHeroes.join(', ')}.`
        : `Komposisi damage musuh didominasi Physical (${physicalPct}%: ${summary.physicalHeroes.join(', ')}).`

    flags.push({
      id: 'phys_def',
      severity: physicalPct >= 65 || summary.physBasicDpsHeroes.length >= 2 ? 'high' : 'medium',
      title,
      reason: reasonDetail,
      items: physDefItems,
      fallbackRule:
        physDefItems.length === 0
          ? 'Prioritaskan Antique Cuirass (vs skill burst) atau Blade Armor/Dominance Ice (vs DPS/crit).'
          : null,
    })
  }

  // 5. Anti-Tank (dilewati untuk tank_roam / override defense-scaling seperti Marcel)
  if (summary.frontlinerCount >= 2 && recipient.archetype !== 'tank_roam') {
    const antiTankPriority =
      recipient.damageType === 'magic'
        ? ['divine-glaive', 'wishing-lantern', 'glowing-wand', 'genius-wand']
        : ['malefic-roar', 'demon-hunter-sword', 'malefic-gun', 'sea-halberd']
    const antiTankItems = rankAndMapItems(
      getItemsByTag(curatedItems, 'anti_tank'),
      recipient,
      antiTankPriority,
      4
    )

    flags.push({
      id: 'anti_tank',
      severity: summary.frontlinerCount >= 3 ? 'high' : 'medium',
      title: 'Pertimbangkan Item Anti-Tank',
      reason: `Musuh memiliki ${summary.frontlinerCount} frontliner tebal (${summary.frontlinerHeroes.join(', ')}).`,
      items: antiTankItems,
      fallbackRule:
        antiTankItems.length === 0
          ? 'Gunakan item penetrasi (Malefic Roar/Divine Glaive) atau damage berbasis HP.'
          : null,
    })
  }

  // 6. Anti-Burst & Survivability (memanfaatkan tag 'anti_burst' di DB!)
  if (summary.burstCount >= 1 || summary.dashCount >= 2) {
    const rawAntiBurst = getItemsByTag(curatedItems, 'anti_burst')
    const antiBurstPriority =
      recipient.archetype === 'marksman'
        ? ['wind-of-nature', 'rose-gold-meteor', 'immortality']
        : recipient.archetype === 'mage'
          ? ['winter-crown', 'blood-wings', 'immortality']
          : recipient.archetype === 'tank_roam'
            ? ['immortality', 'queens-wings', 'thunder-belt']
            : recipient.archetype === 'fighter'
              ? ['queens-wings', 'immortality', 'rose-gold-meteor']
              : ['immortality', 'rose-gold-meteor', 'winter-crown', 'queens-wings']

    const antiBurstItems = rankAndMapItems(rawAntiBurst, recipient, antiBurstPriority, 4)
    const notes = []
    if (summary.burstCount >= 1) notes.push(`burst (${summary.burstHeroes.join(', ')})`)
    if (summary.dashCount >= 2) notes.push(`mobilitas/dash tinggi (${summary.dashHeroes.join(', ')})`)

    flags.push({
      id: 'anti_burst',
      severity: summary.burstCount >= 2 ? 'high' : 'info',
      title: summary.burstCount >= 2 ? 'Prioritas Anti-Burst' : 'Opsi Bertahan (Anti-Burst)',
      reason: `Waspada ${notes.join(' serta ')}.`,
      items: antiBurstItems,
      fallbackRule: 'Pertimbangkan Winter Crown, Wind of Nature, Rose Gold Meteor, atau Immortality sesuai role.',
    })
  }

  // 7. Cooldown Ultimate (khusus hero ult-reliant lewat tag 'ult_cdr', tidak spam ke hero non-ult)
  if (recipient.slug && ULT_RELIANT_HERO_SLUGS.has(recipient.slug)) {
    const ultCdrItems = rankAndMapItems(getItemsByTag(curatedItems, 'ult_cdr'), recipient, ['fleeting-time'], 2)
    if (ultCdrItems.length > 0) {
      flags.push({
        id: 'ult_cdr',
        severity: 'info',
        title: 'Opsi Cooldown Ultimate',
        reason: `${recipient.name} sangat bergantung pada kesiapan ultimate di setiap teamfight.`,
        items: ultCdrItems,
        fallbackRule: null,
      })
    }
  }

  const boots = buildBootsAdvice(summary, recipient, items)
  const { spells, emblems } = buildSpellAndEmblemAdvice(summary, recipient, items)

  return {
    enemyCount: enemies.length,
    damageSplit: { magicPct, physicalPct },
    recipient: {
      slug: recipient.slug,
      name: recipient.name,
      role: recipient.role,
      archetype: recipient.archetype,
      label: recipient.label,
      damageType: recipient.damageType,
      buildVariant: recipient.buildVariant || null,
      supportsBuildVariant: Boolean(recipient.supportsBuildVariant),
      overrideNote: recipient.overrideNote,
    },
    flags,
    boots,
    spells,
    emblems,
    hasCuratedItems: curatedItems.length > 0,
  }
}
