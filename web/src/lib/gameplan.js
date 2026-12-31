/**
 * Aplikasi ML Plus — Pure JS Gameplan vs Musuh Engine (Patch 2.2.38)
 * Tanpa dependency React/Supabase agar mudah diuji lewat Node.
 * Menghasilkan panduan tempo permainan, rencana Early/Mid/Late yang selaras
 * dengan perubahan makro Patch 2.2.38, prioritas target musuh, disiplin posisi,
 * serta cheat-sheet Retribution berbasis durasi pertandingan.
 */

import { computeTeamProfile } from './scoring.js'

export const GAMEPLAN_PATCH_ID = '2.2.38'

export function getRetributionDamage(minute) {
  const m = Math.max(0, Math.floor(Number(minute) || 0))
  return 1000 + 200 * m
}

export const RETRIBUTION_REFERENCE = [2, 5, 8, 10, 12, 15].map((minute) => ({
  minute,
  damage: getRetributionDamage(minute),
}))

export const PATCH_2238_NOTES = [
  'EXP Lane memberi EXP lebih besar; banyak fighter/EXP scaling bergeser ke mid–late, sementara Jungle EXP lebih ketat.',
  'Early invade berisiko: tim bertahan mendapat +20% damage di area jungle sendiri pada periode awal.',
  'Golden Turret kini berupa Hybrid Defense yang meluruh seiring durasi (bukan tambahan HP Inner/Base).',
  'Respawn time lebih singkat di 18 menit pertama — konversi pick-off cepat ke objektif lalu mundur disiplin.',
]

function buildTagSetByHero(heroTags = []) {
  const map = new Map()
  for (const row of heroTags) {
    if (!row || row.hero_id == null || !row.tag) continue
    if (!map.has(row.hero_id)) map.set(row.hero_id, new Set())
    map.get(row.hero_id).add(String(row.tag).trim().toLowerCase())
  }
  return map
}

function listNames(list, limit = 2) {
  return list
    .slice(0, limit)
    .map((h) => h.name)
    .join(' / ')
}

/**
 * Hitung rencana permainan Early/Mid/Late berdasarkan komposisi tim vs musuh.
 * Bila `activePatch.gameplan_notes` (array string dari Supabase) tersedia,
 * catatan tersebut dipakai dan `isNotesStale` otomatis menjadi `false`.
 *
 * @param {object} params
 * @param {(string|null)[]} [params.allyPickSlugs]
 * @param {(string|null)[]} [params.enemyPickSlugs]
 * @param {object[]} [params.heroes]
 * @param {object[]} [params.heroTags]
 * @param {object|null} [params.activePatch]
 */
export function computeGameplan({
  allyPickSlugs = [],
  enemyPickSlugs = [],
  heroes = [],
  heroTags = [],
  activePatch = null,
}) {
  const activePatchId = activePatch?.id || GAMEPLAN_PATCH_ID
  const dbNotes = Array.isArray(activePatch?.gameplan_notes)
    ? activePatch.gameplan_notes.filter((n) => typeof n === 'string' && n.trim().length > 0)
    : []
  const resolvedNotes = dbNotes.length > 0 ? dbNotes : PATCH_2238_NOTES
  const notesPatchId = dbNotes.length > 0 ? activePatchId : GAMEPLAN_PATCH_ID
  const isNotesStale = Boolean(dbNotes.length === 0 && activePatch?.id && activePatch.id !== GAMEPLAN_PATCH_ID)
  const bySlug = new Map(heroes.map((h) => [h.slug, h]))
  const allies = (allyPickSlugs || []).map((s) => bySlug.get(s)).filter(Boolean)
  const enemies = (enemyPickSlugs || []).map((s) => bySlug.get(s)).filter(Boolean)

  if (enemies.length === 0) {
    return {
      ready: false,
      patchId: activePatchId,
      notesPatchId,
      isNotesStale,
      tempo: null,
      phases: [],
      targets: [],
      dosAndDonts: [],
      retributionRef: RETRIBUTION_REFERENCE,
      patchNotes: resolvedNotes,
    }
  }

  const tagSets = buildTagSetByHero(heroTags)
  const hasTag = (hero, tags) => {
    const set = tagSets.get(hero.id)
    if (!set) return false
    return tags.some((t) => set.has(t))
  }

  const allyProfile = computeTeamProfile({ heroSlugs: allyPickSlugs, heroes, heroTags, bySlug })
  const enemyProfile = computeTeamProfile({ heroSlugs: enemyPickSlugs, heroes, heroTags, bySlug })

  // Identifikasi hero kunci di kedua sisi dalam 2 single-pass loop
  const enemyEarly = []
  const enemyLate = []
  const enemyHealers = []
  const enemySetup = []
  const enemyDash = []
  const enemyBurst = []
  const enemyFront = []
  const enemySplit = []
  const enemySuppression = []
  for (const h of enemies) {
    if (h.power_spike === 'early' || hasTag(h, ['early_bully'])) enemyEarly.push(h)
    if (h.power_spike === 'late' || hasTag(h, ['late_scaler'])) enemyLate.push(h)
    if (hasTag(h, ['regen', 'shield'])) enemyHealers.push(h)
    if (hasTag(h, ['aoe_cc', 'initiator'])) enemySetup.push(h)
    if (hasTag(h, ['dash', 'high_mobility'])) enemyDash.push(h)
    if (hasTag(h, ['burst', 'aoe_burst'])) enemyBurst.push(h)
    if (hasTag(h, ['frontliner'])) enemyFront.push(h)
    if (hasTag(h, ['split_push'])) enemySplit.push(h)
    if (hasTag(h, ['suppression'])) enemySuppression.push(h)
  }

  const allyEarly = []
  const allyLate = []
  const allySplit = []
  const allyPoke = []
  const allyFront = []
  for (const h of allies) {
    if (h.power_spike === 'early' || hasTag(h, ['early_bully'])) allyEarly.push(h)
    if (h.power_spike === 'late' || hasTag(h, ['late_scaler'])) allyLate.push(h)
    if (hasTag(h, ['split_push'])) allySplit.push(h)
    if (hasTag(h, ['poke'])) allyPoke.push(h)
    if (hasTag(h, ['frontliner', 'initiator'])) allyFront.push(h)
  }

  // 1. Tentukan Tempo Permainan
  const earlyDiff = allyProfile.early - enemyProfile.early
  const lateDiff = allyProfile.late - enemyProfile.late

  let tempo
  if (allies.length === 0) {
    tempo = {
      id: 'scout',
      badge: 'Baca Lawan',
      tone: 'info',
      summary:
        enemyEarly.length >= enemyLate.length
          ? 'Musuh condong agresif early — manfaatkan +20% damage pertahanan jungle sendiri dan amankan EXP Lane.'
          : 'Musuh condong kuat di late game — tekan Golden Turret saat defense meluruh sebelum menit 12.',
    }
  } else if (earlyDiff >= 10 && lateDiff <= 4) {
    tempo = {
      id: 'snowball',
      badge: 'Snowball Cepat',
      tone: 'gold',
      summary:
        'Power spike tim lebih cepat. Amankan Turtle & dorong Golden Turret saat Hybrid Defense meluruh sebelum respawn panjang (mnt 18+).',
    }
  } else if (lateDiff >= 10 && earlyDiff <= 4) {
    tempo = {
      id: 'scale',
      badge: 'Main Sabar · Scale',
      tone: 'blue',
      summary:
        'Tim lebih kuat di mid–late. Maksimalkan EXP Lane yang lebih kaya, lindungi jungle sendiri (+20% dmg defensif), dan scale core utama.',
    }
  } else {
    tempo = {
      id: 'objective',
      badge: 'Tempo Objektif',
      tone: 'green',
      summary:
        'Kekuatan berimbang. Karena respawn <18 mnt singkat, ubah tiap pick-off jadi Turtle/Lord atau turret tanpa memaksa overchase.',
    }
  }

  // 2. Rencana per Fase (Early / Mid / Late — selaras Patch 2.2.38)
  const earlyLines = []
  if (enemyEarly.length >= 1) {
    earlyLines.push(
      `Waspada tekanan awal ${listNames(enemyEarly)}; hindari invade balik karena lawan dapat +20% damage di jungle sendiri.`
    )
  } else {
    earlyLines.push(
      'Jungle EXP lebih ketat & early invade berisiko (+20% damage defensif lawan) — utamakan clear aman & kontes Turtle.'
    )
  }
  if (allyEarly.length >= 1 && tempo.id === 'snowball') {
    earlyLines.push(`Manfaatkan ${listNames(allyEarly)} di sungai Turtle & EXP Lane (sumber EXP lebih besar di 2.2.38).`)
  } else if (tempo.id === 'scale') {
    earlyLines.push('Freeze wave & jaga EXP Lane; jangan paksa kontes Turtle kalau kalah jumlah.')
  } else {
    earlyLines.push('Bantu mid clear cepat agar roamer & EXP Lane unggul tempo di Turtle pertama.')
  }

  const midLines = []
  if (enemyHealers.length >= 1) {
    midLines.push(`Beli Anti-Heal sebelum mnt 8 untuk menekan regen/shield ${listNames(enemyHealers)}.`)
  }
  if (enemySetup.length >= 2 || (enemyProfile.cc >= 50 && enemySetup.length >= 1)) {
    midLines.push(`Hindari lorong sempit lawan set-up ${listNames(enemySetup)}; dorong turret luar saat Hybrid Defense mulai meluruh.`)
  } else if (allySplit.length >= 1 && enemyFront.length >= 2) {
    midLines.push(`Pecah formasi lewat split-push ${listNames(allySplit)} saat Golden Turret makin tipis.`)
  } else if (allyPoke.length >= 1) {
    midLines.push(`Cicil dengan ${listNames(allyPoke)} lalu ambil Golden Turret saat Hybrid Defense meluruh.`)
  } else {
    midLines.push('Ambil pick-off cepat & tekan Golden Turret (Hybrid Defense meluruh seiring waktu) sebelum Lord.')
  }
  if (enemySplit.length >= 1) {
    midLines.push(`Awasi lane samping dari split-push ${listNames(enemySplit)}.`)
  }

  const lateLines = []
  if (allyLate.length >= 1) {
    lateLines.push(`Lindungi core scaling (${listNames(allyLate)}) & fighter EXP yang menguat di mid–late.`)
  }
  if (enemyLate.length >= 1) {
    lateLines.push(`Kunci ${listNames(enemyLate)} saat Lord berevolusi; mnt <18 respawn cepat jadi langsung reset habis objektif.`)
  } else if (enemyFront.length >= 2) {
    lateLines.push('Main melebar (front-to-back) dengan penetrasi; manfaatkan respawn panjang pasca mnt 18 untuk end.')
  } else {
    lateLines.push('Kontrol semak Lord lebih dulu; mnt <18 respawn cepat sehingga disiplin mundur setelah ambil turret.')
  }
  if (allyFront.length === 0 && allies.length >= 3) {
    lateLines.push('Minim frontliner — hindari face-check semak, buka vision pakai poke.')
  }

  const phases = [
    { id: 'early', title: 'Early Game', time: '0–5 mnt', points: earlyLines.slice(0, 2) },
    { id: 'mid', title: 'Mid Game', time: '5–12 mnt', points: midLines.slice(0, 2) },
    { id: 'late', title: 'Late Game', time: '12+ mnt', points: lateLines.slice(0, 2) },
  ]

  // 3. Prioritas Target Musuh (maks. 3 hero) — label & tone bervariasi agar tidak duplikatif
  const targetCandidates = []
  const seenTargets = new Set()
  const pushTarget = (hero, priority, label, tone, note) => {
    if (!hero || seenTargets.has(hero.id)) return
    seenTargets.add(hero.id)
    targetCandidates.push({ hero, priority, label, tone, note })
  }

  for (const h of enemyHealers) {
    const set = tagSets.get(h.id)
    const isRegen = set?.has('regen')
    const isShield = set?.has('shield')
    const roleShort = h.roles?.[0] || ''
    if (isRegen && !isShield) {
      pushTarget(
        h,
        98,
        'Putus Heal (Anti-Heal)',
        'danger',
        'Potong regenerasi dengan item Anti-Heal sebelum teamfight panjang.'
      )
    } else if (isShield && !isRegen) {
      pushTarget(
        h,
        96,
        'Pecah Shield',
        'warn',
        'Tembus shield cepat & gunakan Anti-Heal agar tidak menumpuk.'
      )
    } else {
      pushTarget(
        h,
        97,
        roleShort ? `Anti-Heal · ${roleShort}` : 'Putus Regen & Shield',
        'danger',
        'Prioritaskan item Anti-Heal dan tekan sebelum sustainer sempat heal tim.'
      )
    }
  }
  for (const h of enemyLate) {
    pushTarget(h, 92, 'Kunci Carry', 'warn', 'Jangan beri ruang farm gratis; paksa ulti/spell sebelum Lord.')
  }
  for (const h of enemySetup) {
    pushTarget(h, 88, 'Waspada Set-up', 'warn', 'Lacak posisinya di semak sebelum kumpul rapat teamfight.')
  }
  for (const h of enemyDash) {
    pushTarget(h, 82, 'Tahan Mobilitas', 'info', 'Simpan hard CC/suppression sampai ia masuk ke lini belakang.')
  }
  for (const h of enemyBurst) {
    pushTarget(h, 76, 'Hindari Pick-off', 'info', 'Jangan jalan sendirian di jalur gelap tanpa vision.')
  }

  // Variasikan label bila masih ada 2 target terpilih dengan teks identik
  const labelCounts = new Map()
  const targets = targetCandidates
    .sort((a, b) => b.priority - a.priority)
    .slice(0, 3)
    .map((t) => {
      const count = (labelCounts.get(t.label) || 0) + 1
      labelCounts.set(t.label, count)
      if (count === 1) return t
      const role = t.hero.roles?.[0]
      const suffix = role ? ` (${role})` : ` #${count}`
      return {
        ...t,
        label: `${t.label}${suffix}`,
        note: t.hero.power_spike === 'late'
          ? 'Ancaman sustain late game — tekan sejak mid sebelum item penuh.'
          : `Prioritas kedua: ${t.note.toLowerCase()}`,
      }
    })

  // 4. Disiplin vs Musuh (Do / Don't)
  const dosAndDonts = []
  if (enemySetup.length >= 1 && enemyProfile.cc >= 35) {
    dosAndDonts.push({
      type: 'dont',
      text: `Jangan kumpul berdekatan saat ultimate ${listNames(enemySetup)} masih aktif.`,
    })
  }
  if (enemySuppression.length >= 1) {
    dosAndDonts.push({
      type: 'dont',
      text: `Jangan mengandalkan Purify terhadap suppression ${listNames(enemySuppression)} — jaga jarak & pancing pakai frontliner.`,
    })
  }
  if (enemyBurst.length >= 1) {
    dosAndDonts.push({
      type: 'dont',
      text: `Jangan face-check semak sendirian saat ${listNames(enemyBurst)} hilang dari minimap.`,
    })
  }
  if (enemyHealers.length >= 1) {
    dosAndDonts.push({
      type: 'do',
      text: `Disiplin Anti-Heal & fokus satu target agar regen ${listNames(enemyHealers)} tidak membalikkan fight.`,
    })
  }
  if (enemyDash.length >= 2) {
    dosAndDonts.push({
      type: 'do',
      text: `Simpan skill CC untuk memutus dash ${listNames(enemyDash)}, jangan dihabiskan ke tank depan.`,
    })
  }
  if (enemySplit.length >= 1) {
    dosAndDonts.push({
      type: 'do',
      text: `Rapikan wave lane jauh sebelum Lord agar ${listNames(enemySplit)} tidak mencuri turret base.`,
    })
  }
  if (dosAndDonts.length < 4) {
    dosAndDonts.push({
      type: 'dont',
      text: 'Jangan over-invade early: area jungle musuh memberi +20% damage pertahanan (Patch 2.2.38).',
    })
  }

  return {
    ready: true,
    patchId: activePatchId,
    notesPatchId,
    isNotesStale,
    tempo,
    phases,
    targets,
    dosAndDonts: dosAndDonts.slice(0, 4),
    retributionRef: RETRIBUTION_REFERENCE,
    patchNotes: resolvedNotes,
  }
}
