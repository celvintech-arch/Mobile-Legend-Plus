import { getDraftRecommendations, getSmartBanRecommendations } from './scoring.js'

/**
 * Urutan giliran resmi Ranked 10-Ban (Mythic+ MLBB) & MPL Turnamen (6+4 Ban).
 * Setiap langkah memiliki: { group, index, side ('ally'|'enemy'), type ('ban'|'pick'), label }
 */
export const DRAFT_FORMATS = {
  ranked: {
    id: 'ranked',
    label: 'Ranked 10-Ban',
    secondsPerTurn: 30,
    steps: [
      { group: 'allyBans', index: 0, side: 'ally', type: 'ban', label: 'Ban Biru 1' },
      { group: 'enemyBans', index: 0, side: 'enemy', type: 'ban', label: 'Ban Merah 1' },
      { group: 'allyBans', index: 1, side: 'ally', type: 'ban', label: 'Ban Biru 2' },
      { group: 'enemyBans', index: 1, side: 'enemy', type: 'ban', label: 'Ban Merah 2' },
      { group: 'allyBans', index: 2, side: 'ally', type: 'ban', label: 'Ban Biru 3' },
      { group: 'enemyBans', index: 2, side: 'enemy', type: 'ban', label: 'Ban Merah 3' },
      { group: 'allyBans', index: 3, side: 'ally', type: 'ban', label: 'Ban Biru 4' },
      { group: 'enemyBans', index: 3, side: 'enemy', type: 'ban', label: 'Ban Merah 4' },
      { group: 'allyBans', index: 4, side: 'ally', type: 'ban', label: 'Ban Biru 5' },
      { group: 'enemyBans', index: 4, side: 'enemy', type: 'ban', label: 'Ban Merah 5' },
      { group: 'allyPicks', index: 0, side: 'ally', type: 'pick', label: 'Pick Biru 1' },
      { group: 'enemyPicks', index: 0, side: 'enemy', type: 'pick', label: 'Pick Merah 1' },
      { group: 'enemyPicks', index: 1, side: 'enemy', type: 'pick', label: 'Pick Merah 2' },
      { group: 'allyPicks', index: 1, side: 'ally', type: 'pick', label: 'Pick Biru 2' },
      { group: 'allyPicks', index: 2, side: 'ally', type: 'pick', label: 'Pick Biru 3' },
      { group: 'enemyPicks', index: 2, side: 'enemy', type: 'pick', label: 'Pick Merah 3' },
      { group: 'enemyPicks', index: 3, side: 'enemy', type: 'pick', label: 'Pick Merah 4' },
      { group: 'allyPicks', index: 3, side: 'ally', type: 'pick', label: 'Pick Biru 4' },
      { group: 'allyPicks', index: 4, side: 'ally', type: 'pick', label: 'Pick Biru 5' },
      { group: 'enemyPicks', index: 4, side: 'enemy', type: 'pick', label: 'Pick Merah 5' },
    ],
  },
  mpl: {
    id: 'mpl',
    label: 'MPL / Turnamen',
    secondsPerTurn: 30,
    steps: [
      { group: 'allyBans', index: 0, side: 'ally', type: 'ban', label: 'Ban Biru 1' },
      { group: 'enemyBans', index: 0, side: 'enemy', type: 'ban', label: 'Ban Merah 1' },
      { group: 'allyBans', index: 1, side: 'ally', type: 'ban', label: 'Ban Biru 2' },
      { group: 'enemyBans', index: 1, side: 'enemy', type: 'ban', label: 'Ban Merah 2' },
      { group: 'allyBans', index: 2, side: 'ally', type: 'ban', label: 'Ban Biru 3' },
      { group: 'enemyBans', index: 2, side: 'enemy', type: 'ban', label: 'Ban Merah 3' },
      { group: 'allyPicks', index: 0, side: 'ally', type: 'pick', label: 'Pick Biru 1' },
      { group: 'enemyPicks', index: 0, side: 'enemy', type: 'pick', label: 'Pick Merah 1' },
      { group: 'enemyPicks', index: 1, side: 'enemy', type: 'pick', label: 'Pick Merah 2' },
      { group: 'allyPicks', index: 1, side: 'ally', type: 'pick', label: 'Pick Biru 2' },
      { group: 'allyPicks', index: 2, side: 'ally', type: 'pick', label: 'Pick Biru 3' },
      { group: 'enemyPicks', index: 2, side: 'enemy', type: 'pick', label: 'Pick Merah 3' },
      { group: 'enemyBans', index: 3, side: 'enemy', type: 'ban', label: 'Ban Merah 4' },
      { group: 'allyBans', index: 3, side: 'ally', type: 'ban', label: 'Ban Biru 4' },
      { group: 'enemyBans', index: 4, side: 'enemy', type: 'ban', label: 'Ban Merah 5' },
      { group: 'allyBans', index: 4, side: 'ally', type: 'ban', label: 'Ban Biru 5' },
      { group: 'enemyPicks', index: 3, side: 'enemy', type: 'pick', label: 'Pick Merah 4' },
      { group: 'allyPicks', index: 3, side: 'ally', type: 'pick', label: 'Pick Biru 4' },
      { group: 'allyPicks', index: 4, side: 'ally', type: 'pick', label: 'Pick Biru 5' },
      { group: 'enemyPicks', index: 4, side: 'enemy', type: 'pick', label: 'Pick Merah 5' },
    ],
  },
}

/**
 * Cari langkah simulasi pertama yang slotnya masih kosong.
 */
export function getNextSimStep(formatId, draft) {
  const format = DRAFT_FORMATS[formatId] || DRAFT_FORMATS.ranked
  for (let i = 0; i < format.steps.length; i += 1) {
    const step = format.steps[i]
    if (!draft?.[step.group]?.[step.index]) {
      return { ...step, stepNumber: i + 1, totalSteps: format.steps.length }
    }
  }
  return null
}

/**
 * Pilih hero terbaik untuk Bot (atau auto-pick saat timer habis).
 * Jika sisi adalah 'enemy', perspektif ally/enemy dibalik agar bot memilih
 * hero yang benar-benar meng-counter tim biru dan melengkapi tim merah.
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
