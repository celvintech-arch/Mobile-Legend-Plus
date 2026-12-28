import { getDraftRecommendations, getSmartBanRecommendations } from './scoring.js'

/**
 * Jumlah ban per tim berdasarkan tier rank lobby MLBB:
 * - Epic            : 3 ban/tim (total 6 ban)
 * - Legend          : 4 ban/tim (total 8 ban)
 * - Mythic / Honor / Glory / all : 5 ban/tim (total 10 ban)
 */
export function getBanLimitForRank(rankTier = 'all') {
  const tier = String(rankTier || 'all').toLowerCase()
  if (tier === 'epic') return 3
  if (tier === 'legend') return 4
  return 5
}

const RANK_STEPS_EPIC_6BAN = [
  // Ban Fase 1 (Tim saya 2 -> Musuh 2 -> Tim saya 1 -> Musuh 1)
  { group: 'allyBans', index: 0, side: 'ally', type: 'ban', label: 'Ban Tim 1' },
  { group: 'allyBans', index: 1, side: 'ally', type: 'ban', label: 'Ban Tim 2' },
  { group: 'enemyBans', index: 0, side: 'enemy', type: 'ban', label: 'Ban Musuh 1' },
  { group: 'enemyBans', index: 1, side: 'enemy', type: 'ban', label: 'Ban Musuh 2' },
  { group: 'allyBans', index: 2, side: 'ally', type: 'ban', label: 'Ban Tim 3' },
  { group: 'enemyBans', index: 2, side: 'enemy', type: 'ban', label: 'Ban Musuh 3' },
  // Pick Snake Draft (1 - 2 - 2 - 2 - 2 - 1)
  { group: 'allyPicks', index: 0, side: 'ally', type: 'pick', label: 'Pick Tim 1' },
  { group: 'enemyPicks', index: 0, side: 'enemy', type: 'pick', label: 'Pick Musuh 1' },
  { group: 'enemyPicks', index: 1, side: 'enemy', type: 'pick', label: 'Pick Musuh 2' },
  { group: 'allyPicks', index: 1, side: 'ally', type: 'pick', label: 'Pick Tim 2' },
  { group: 'allyPicks', index: 2, side: 'ally', type: 'pick', label: 'Pick Tim 3' },
  { group: 'enemyPicks', index: 2, side: 'enemy', type: 'pick', label: 'Pick Musuh 3' },
  { group: 'enemyPicks', index: 3, side: 'enemy', type: 'pick', label: 'Pick Musuh 4' },
  { group: 'allyPicks', index: 3, side: 'ally', type: 'pick', label: 'Pick Tim 4' },
  { group: 'allyPicks', index: 4, side: 'ally', type: 'pick', label: 'Pick Tim 5' },
  { group: 'enemyPicks', index: 4, side: 'enemy', type: 'pick', label: 'Pick Musuh 5' },
]

const RANK_STEPS_LEGEND_8BAN = [
  // Ban Fase 1 (Tim saya 2 -> Musuh 2 -> Tim saya 1 -> Musuh 1)
  { group: 'allyBans', index: 0, side: 'ally', type: 'ban', label: 'Ban Tim 1' },
  { group: 'allyBans', index: 1, side: 'ally', type: 'ban', label: 'Ban Tim 2' },
  { group: 'enemyBans', index: 0, side: 'enemy', type: 'ban', label: 'Ban Musuh 1' },
  { group: 'enemyBans', index: 1, side: 'enemy', type: 'ban', label: 'Ban Musuh 2' },
  { group: 'allyBans', index: 2, side: 'ally', type: 'ban', label: 'Ban Tim 3' },
  { group: 'enemyBans', index: 2, side: 'enemy', type: 'ban', label: 'Ban Musuh 3' },
  // Pick Fase 1
  { group: 'allyPicks', index: 0, side: 'ally', type: 'pick', label: 'Pick Tim 1' },
  { group: 'enemyPicks', index: 0, side: 'enemy', type: 'pick', label: 'Pick Musuh 1' },
  { group: 'enemyPicks', index: 1, side: 'enemy', type: 'pick', label: 'Pick Musuh 2' },
  { group: 'allyPicks', index: 1, side: 'ally', type: 'pick', label: 'Pick Tim 2' },
  { group: 'allyPicks', index: 2, side: 'ally', type: 'pick', label: 'Pick Tim 3' },
  { group: 'enemyPicks', index: 2, side: 'enemy', type: 'pick', label: 'Pick Musuh 3' },
  // Ban Fase 2 (1 ban/tim)
  { group: 'enemyBans', index: 3, side: 'enemy', type: 'ban', label: 'Ban Musuh 4' },
  { group: 'allyBans', index: 3, side: 'ally', type: 'ban', label: 'Ban Tim 4' },
  // Pick Fase 2
  { group: 'enemyPicks', index: 3, side: 'enemy', type: 'pick', label: 'Pick Musuh 4' },
  { group: 'allyPicks', index: 3, side: 'ally', type: 'pick', label: 'Pick Tim 4' },
  { group: 'allyPicks', index: 4, side: 'ally', type: 'pick', label: 'Pick Tim 5' },
  { group: 'enemyPicks', index: 4, side: 'enemy', type: 'pick', label: 'Pick Musuh 5' },
]

const RANK_STEPS_MYTHIC_10BAN = [
  // Ban Fase 1 (Tim saya 2 -> Musuh 2 -> Tim saya 1 -> Musuh 1)
  { group: 'allyBans', index: 0, side: 'ally', type: 'ban', label: 'Ban Tim 1' },
  { group: 'allyBans', index: 1, side: 'ally', type: 'ban', label: 'Ban Tim 2' },
  { group: 'enemyBans', index: 0, side: 'enemy', type: 'ban', label: 'Ban Musuh 1' },
  { group: 'enemyBans', index: 1, side: 'enemy', type: 'ban', label: 'Ban Musuh 2' },
  { group: 'allyBans', index: 2, side: 'ally', type: 'ban', label: 'Ban Tim 3' },
  { group: 'enemyBans', index: 2, side: 'enemy', type: 'ban', label: 'Ban Musuh 3' },
  // Pick Fase 1
  { group: 'allyPicks', index: 0, side: 'ally', type: 'pick', label: 'Pick Tim 1' },
  { group: 'enemyPicks', index: 0, side: 'enemy', type: 'pick', label: 'Pick Musuh 1' },
  { group: 'enemyPicks', index: 1, side: 'enemy', type: 'pick', label: 'Pick Musuh 2' },
  { group: 'allyPicks', index: 1, side: 'ally', type: 'pick', label: 'Pick Tim 2' },
  { group: 'allyPicks', index: 2, side: 'ally', type: 'pick', label: 'Pick Tim 3' },
  { group: 'enemyPicks', index: 2, side: 'enemy', type: 'pick', label: 'Pick Musuh 3' },
  // Ban Fase 2 (2 ban/tim)
  { group: 'enemyBans', index: 3, side: 'enemy', type: 'ban', label: 'Ban Musuh 4' },
  { group: 'enemyBans', index: 4, side: 'enemy', type: 'ban', label: 'Ban Musuh 5' },
  { group: 'allyBans', index: 3, side: 'ally', type: 'ban', label: 'Ban Tim 4' },
  { group: 'allyBans', index: 4, side: 'ally', type: 'ban', label: 'Ban Tim 5' },
  // Pick Fase 2
  { group: 'enemyPicks', index: 3, side: 'enemy', type: 'pick', label: 'Pick Musuh 4' },
  { group: 'allyPicks', index: 3, side: 'ally', type: 'pick', label: 'Pick Tim 4' },
  { group: 'allyPicks', index: 4, side: 'ally', type: 'pick', label: 'Pick Tim 5' },
  { group: 'enemyPicks', index: 4, side: 'enemy', type: 'pick', label: 'Pick Musuh 5' },
]

/**
 * Urutan giliran resmi Ranked (menyesuaikan tier) & MPL Turnamen (6+4 Ban).
 */
export const DRAFT_FORMATS = {
  ranked: {
    id: 'ranked',
    label: 'Ranked 10-Ban',
    secondsPerTurn: 30,
    steps: RANK_STEPS_MYTHIC_10BAN,
  },
  epic: {
    id: 'epic',
    label: 'Epic (6 Ban)',
    secondsPerTurn: 30,
    steps: RANK_STEPS_EPIC_6BAN,
  },
  legend: {
    id: 'legend',
    label: 'Legend (8 Ban)',
    secondsPerTurn: 30,
    steps: RANK_STEPS_LEGEND_8BAN,
  },
  mpl: {
    id: 'mpl',
    label: 'MPL / Turnamen',
    secondsPerTurn: 30,
    steps: RANK_STEPS_MYTHIC_10BAN,
  },
}

/**
 * Pilih format draft otomatis sesuai rank tier yang sedang aktif.
 */
export function getDraftFormatForRank(rankTier = 'all') {
  const tier = String(rankTier || 'all').toLowerCase()
  if (tier === 'epic') return DRAFT_FORMATS.epic
  if (tier === 'legend') return DRAFT_FORMATS.legend
  return DRAFT_FORMATS.ranked
}

/**
 * Cari langkah berikutnya yang slotnya masih kosong mengikuti urutan format / rankTier.
 */
export function getNextDraftTurn(draft, rankTier = 'all', formatOverride = null) {
  const format = formatOverride
    ? DRAFT_FORMATS[formatOverride] || getDraftFormatForRank(rankTier)
    : getDraftFormatForRank(rankTier)
  for (let i = 0; i < format.steps.length; i += 1) {
    const step = format.steps[i]
    if (!draft?.[step.group]?.[step.index]) {
      return {
        ...step,
        tone: step.type === 'ban' ? 'ban' : step.side,
        stepNumber: i + 1,
        totalSteps: format.steps.length,
        formatLabel: format.label,
      }
    }
  }
  return null
}

/**
 * Kompatibilitas lama untuk mode simulasi.
 */
export function getNextSimStep(formatId, draft, rankTier = 'all') {
  if (formatId === 'ranked') {
    return getNextDraftTurn(draft, rankTier, null)
  }
  return getNextDraftTurn(draft, rankTier, formatId)
}

/**
 * Pilih hero terbaik untuk Bot (atau auto-pick saat timer habis).
 */
export function chooseBotHero({
  step,
  draft,
  heroes,
  heroTags,
  heroStats,
  heroMatchups,
  rankTier,
  activePatch,
  heroPool = {},
  rng = Math.random,
}) {
  if (!step || !heroes?.length) return null

  const perspectiveDraft =
    step.side === 'enemy'
      ? {
          allyBans: draft.enemyBans,
          enemyBans: draft.allyBans,
          allyPicks: draft.enemyPicks,
          enemyPicks: draft.allyPicks,
        }
      : draft

  const activeWindow = activePatch?.active_window || null

  if (step.type === 'ban') {
    const bans = getSmartBanRecommendations({
      heroes,
      heroMatchups,
      heroStats,
      draft: perspectiveDraft,
      heroPool: step.side === 'ally' ? heroPool : {},
      rankTier,
      activeWindow,
      limit: 5,
    })
    if (bans.length === 0) return null
    const idx = Math.min(bans.length - 1, Math.floor(rng() * Math.min(3, bans.length)))
    return bans[idx]?.hero?.slug || bans[0]?.hero?.slug || null
  }

  const recResult = getDraftRecommendations({
    heroes,
    heroTags,
    heroStats,
    heroMatchups,
    draft: perspectiveDraft,
    heroPool: step.side === 'ally' ? heroPool : {},
    rankTier,
    activeWindow,
    dataStatus: activePatch?.data_status || 'live',
    targetLane: 'ALL',
    prioritizeHeroPool: false,
    limit: 5,
  })
  const picks = Array.isArray(recResult) ? recResult : recResult?.recommendations || []
  if (picks.length === 0) return null
  const idx = Math.min(picks.length - 1, Math.floor(rng() * Math.min(3, picks.length)))
  return picks[idx]?.hero?.slug || picks[0]?.hero?.slug || null
}
