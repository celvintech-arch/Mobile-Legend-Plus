/**
 * Tabel aturan statis & override hero untuk Adaptive Build Advisor v2.
 * Diekstrak dari `adaptiveBuild.js`.
 */

export const ARCHETYPE_LABELS = {
  tank_roam: 'Tank / Roam',
  fighter: 'Fighter',
  marksman: 'Marksman',
  mage: 'Mage',
  assassin: 'Assassin',
  team: 'Semua Role',
}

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

export const PHYSICAL_OFFENSIVE_SLUGS = new Set([
  'sea-halberd',
  'malefic-roar',
  'malefic-gun',
  'demon-hunter-sword',
  'rose-gold-meteor',
  'wind-of-nature',
  'war-axe',
  'endless-battle',
  'corrosion-scythe',
  'golden-staff',
  'haas-claws',
  'blade-of-despair',
  'sky-piercer',
])

export const MAGIC_OFFENSIVE_SLUGS = new Set([
  'glowing-wand',
  'divine-glaive',
  'genius-wand',
  'blood-wings',
  'wishing-lantern',
  'clock-of-destiny',
  'ice-queen-wand',
  'enchanted-talisman',
  'concentrated-energy',
  'holy-crystal',
])

export const TANK_ONLY_DEF_SLUGS = new Set([
  'blade-armor',
  'chastise-pauldron',
  'cursed-helmet',
  'guardian-helmet',
  'thunder-belt',
])

export const ULT_RELIANT_HERO_SLUGS = new Set([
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

export const SQUISHY_SURVIVAL_SLUGS = new Set([
  'wind-of-nature',
  'rose-gold-meteor',
  'winter-crown',
  'blood-wings',
])

export const OASIS_ELIGIBLE_HERO_SLUGS = new Set([
  'rafaela',
  'estes',
  'floryn',
  'angela',
  'mathilda',
  'minotaur',
])
