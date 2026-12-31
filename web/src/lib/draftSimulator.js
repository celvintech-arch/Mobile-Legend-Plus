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

const SNAKE_PICKS_BLUE_FIRST = [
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

// Epic (6 ban): 2 -> 2 -> 1 -> 1 -> lalu Pick
const RANK_STEPS_EPIC_6BAN = [
  { group: 'allyBans', index: 0, side: 'ally', type: 'ban', label: 'Ban Tim 1' },
  { group: 'allyBans', index: 1, side: 'ally', type: 'ban', label: 'Ban Tim 2' },
  { group: 'enemyBans', index: 0, side: 'enemy', type: 'ban', label: 'Ban Musuh 1' },
  { group: 'enemyBans', index: 1, side: 'enemy', type: 'ban', label: 'Ban Musuh 2' },
  { group: 'allyBans', index: 2, side: 'ally', type: 'ban', label: 'Ban Tim 3' },
  { group: 'enemyBans', index: 2, side: 'enemy', type: 'ban', label: 'Ban Musuh 3' },
  ...SNAKE_PICKS_BLUE_FIRST,
]

// Legend (8 ban): 2 -> 2 -> 2 -> 2 -> baru Pick (tanpa ban fase 2)
const RANK_STEPS_LEGEND_8BAN = [
  { group: 'allyBans', index: 0, side: 'ally', type: 'ban', label: 'Ban Tim 1' },
  { group: 'allyBans', index: 1, side: 'ally', type: 'ban', label: 'Ban Tim 2' },
  { group: 'enemyBans', index: 0, side: 'enemy', type: 'ban', label: 'Ban Musuh 1' },
  { group: 'enemyBans', index: 1, side: 'enemy', type: 'ban', label: 'Ban Musuh 2' },
  { group: 'allyBans', index: 2, side: 'ally', type: 'ban', label: 'Ban Tim 3' },
  { group: 'allyBans', index: 3, side: 'ally', type: 'ban', label: 'Ban Tim 4' },
  { group: 'enemyBans', index: 2, side: 'enemy', type: 'ban', label: 'Ban Musuh 3' },
  { group: 'enemyBans', index: 3, side: 'enemy', type: 'ban', label: 'Ban Musuh 4' },
  ...SNAKE_PICKS_BLUE_FIRST,
]

// Mythic+ Ranked (10 ban): seluruh ban dulu sebelum pick (3 -> 3 -> 2 -> 2 -> baru Pick)
const RANK_STEPS_MYTHIC_10BAN = [
  { group: 'allyBans', index: 0, side: 'ally', type: 'ban', label: 'Ban Tim 1' },
  { group: 'allyBans', index: 1, side: 'ally', type: 'ban', label: 'Ban Tim 2' },
  { group: 'allyBans', index: 2, side: 'ally', type: 'ban', label: 'Ban Tim 3' },
  { group: 'enemyBans', index: 0, side: 'enemy', type: 'ban', label: 'Ban Musuh 1' },
  { group: 'enemyBans', index: 1, side: 'enemy', type: 'ban', label: 'Ban Musuh 2' },
  { group: 'enemyBans', index: 2, side: 'enemy', type: 'ban', label: 'Ban Musuh 3' },
  { group: 'allyBans', index: 3, side: 'ally', type: 'ban', label: 'Ban Tim 4' },
  { group: 'allyBans', index: 4, side: 'ally', type: 'ban', label: 'Ban Tim 5' },
  { group: 'enemyBans', index: 3, side: 'enemy', type: 'ban', label: 'Ban Musuh 4' },
  { group: 'enemyBans', index: 4, side: 'enemy', type: 'ban', label: 'Ban Musuh 5' },
  ...SNAKE_PICKS_BLUE_FIRST,
]

// Khusus MPL / Turnamen: 2 fase ban (3/3 -> Pick 3/3 -> Ban 2/2 -> Pick 2/2)
const TOURNAMENT_STEPS_MPL_10BAN = [
  { group: 'allyBans', index: 0, side: 'ally', type: 'ban', label: 'Ban Tim 1' },
  { group: 'allyBans', index: 1, side: 'ally', type: 'ban', label: 'Ban Tim 2' },
  { group: 'allyBans', index: 2, side: 'ally', type: 'ban', label: 'Ban Tim 3' },
  { group: 'enemyBans', index: 0, side: 'enemy', type: 'ban', label: 'Ban Musuh 1' },
  { group: 'enemyBans', index: 1, side: 'enemy', type: 'ban', label: 'Ban Musuh 2' },
  { group: 'enemyBans', index: 2, side: 'enemy', type: 'ban', label: 'Ban Musuh 3' },
  ...SNAKE_PICKS_BLUE_FIRST.slice(0, 6),
  { group: 'enemyBans', index: 3, side: 'enemy', type: 'ban', label: 'Ban Musuh 4' },
  { group: 'enemyBans', index: 4, side: 'enemy', type: 'ban', label: 'Ban Musuh 5' },
  { group: 'allyBans', index: 3, side: 'ally', type: 'ban', label: 'Ban Tim 4' },
  { group: 'allyBans', index: 4, side: 'ally', type: 'ban', label: 'Ban Tim 5' },
  ...SNAKE_PICKS_BLUE_FIRST.slice(6),
]

function flipStepsForSecondPick(steps) {
  return steps.map((step) => {
    // Fase ban tetap mulai dari tim kita; hanya urutan pick yang dibalik saat Second Pick.
    if (step.type !== 'pick') return step
    const isAlly = step.side === 'ally'
    const nextSide = isAlly ? 'enemy' : 'ally'
    const nextGroup = isAlly ? 'enemyPicks' : 'allyPicks'
    const sideWord = nextSide === 'ally' ? 'Tim' : 'Musuh'
    return {
      ...step,
      group: nextGroup,
      side: nextSide,
      label: `Pick ${sideWord} ${step.index + 1}`,
    }
  })
}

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
    steps: TOURNAMENT_STEPS_MPL_10BAN,
  },
}

/**
 * Pilih format draft otomatis sesuai rank tier (dan opsi First Pick / Second Pick).
 */
export function getDraftFormatForRank(rankTier = 'all', isFirstPick = true) {
  const tier = String(rankTier || 'all').toLowerCase()
  const base =
    tier === 'epic'
      ? DRAFT_FORMATS.epic
      : tier === 'legend'
        ? DRAFT_FORMATS.legend
        : DRAFT_FORMATS.ranked
  if (isFirstPick) return base
  return { ...base, steps: flipStepsForSecondPick(base.steps) }
}

/**
 * Cari langkah berikutnya yang slotnya masih kosong mengikuti urutan rankTier & First/Second Pick.
 * Jika skipBans=true, lewati fase ban dan langsung arahkan ke Pick Tim/Musuh.
 */
export function getNextDraftTurn(draft, rankTier = 'all', formatOverride = null, isFirstPick = true, skipBans = false) {
  const base = formatOverride
    ? DRAFT_FORMATS[formatOverride] || getDraftFormatForRank(rankTier, true)
    : getDraftFormatForRank(rankTier, true)
  const rawSteps = isFirstPick ? base.steps : flipStepsForSecondPick(base.steps)
  const steps = skipBans ? rawSteps.filter((s) => s.type === 'pick') : rawSteps

  for (let i = 0; i < steps.length; i += 1) {
    const step = steps[i]
    if (!draft?.[step.group]?.[step.index]) {
      const sameTypeTotal = steps.filter((s) => s.type === 'pick' ? s.type === 'pick' : s.type === step.type).length
      const sameTypeNumber = steps.slice(0, i + 1).filter((s) => s.type === step.type).length
      return {
        ...step,
        tone: step.type === 'ban' ? 'ban' : step.side,
        stepNumber: i + 1,
        totalSteps: steps.length,
        phaseStepNumber: sameTypeNumber,
        phaseTotalSteps: sameTypeTotal,
        formatLabel: base.label,
      }
    }
  }
  return null
}

/**
 * Buat contoh draft 5v5 instan (balanced 5 lane per sisi tanpa duplikat)
 * agar user baru bisa langsung melihat Gameplan, Build, Duel Lane & Power Curve.
 */
export function pickSampleDraft5v5({ heroes = [], heroStats = [], rankTier = 'all', activeWindow = null }) {
  const LANES = ['EXP Lane', 'Jungle', 'Mid Lane', 'Gold Lane', 'Roam']
  const statsByHero = new Map()
  for (const row of heroStats) {
    if (row.rank_tier !== rankTier) continue
    if (activeWindow && row.time_window === activeWindow) {
      statsByHero.set(row.hero_id, row)
    } else if (!statsByHero.has(row.hero_id)) {
      statsByHero.set(row.hero_id, row)
    }
  }

  const scoreHero = (h) => {
    const s = statsByHero.get(h.id)
    if (!s) return 0
    return (Number(s.win_rate) || 50) + (Number(s.pick_rate) || 0) * 1.5
  }

  const active = heroes.filter((h) => h.is_active !== false).sort((a, b) => scoreHero(b) - scoreHero(a))
  const used = new Set()
  const pickForLane = (lane) => {
    const primary = active.find((h) => !used.has(h.slug) && h.lanes?.[0] === lane)
    if (primary) {
      used.add(primary.slug)
      return primary.slug
    }
    const flex = active.find((h) => !used.has(h.slug) && Array.isArray(h.lanes) && h.lanes.includes(lane))
    if (flex) {
      used.add(flex.slug)
      return flex.slug
    }
    const any = active.find((h) => !used.has(h.slug))
    if (any) {
      used.add(any.slug)
      return any.slug
    }
    return null
  }

  const allyPicks = LANES.map((lane) => pickForLane(lane))
  const enemyPicks = LANES.map((lane) => pickForLane(lane))
  const banCandidates = active.filter((h) => !used.has(h.slug)).slice(0, 10).map((h) => h.slug)
  const allyBans = [0, 2, 4, 6, 8].map((i) => banCandidates[i] || null)
  const enemyBans = [1, 3, 5, 7, 9].map((i) => banCandidates[i] || null)

  return { allyBans, enemyBans, allyPicks, enemyPicks }
}

/**
 * Kompatibilitas mode simulasi.
 */
export function getNextSimStep(formatId, draft, rankTier = 'all', isFirstPick = true) {
  if (formatId === 'ranked') {
    return getNextDraftTurn(draft, rankTier, null, isFirstPick)
  }
  return getNextDraftTurn(draft, rankTier, formatId, isFirstPick)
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
  const releaseDate = activePatch?.release_date || null

  if (step.type === 'ban') {
    const bans = getSmartBanRecommendations({
      heroes,
      heroMatchups,
      heroStats,
      draft: perspectiveDraft,
      heroPool: step.side === 'ally' ? heroPool : {},
      rankTier,
      activeWindow,
      releaseDate,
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
    releaseDate,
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
