/**
 * Aplikasi ML Plus — Pure JS Gameplan vs Musuh Engine
 * Tanpa dependency React/Supabase agar mudah diuji lewat Node.
 * Menghasilkan panduan tempo permainan, rencana Early/Mid/Late,
 * prioritas target musuh, dan disiplin posisi berdasarkan hero_tags.
 */

import { computeTeamProfile } from './scoring.js'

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

export function computeGameplan({
  allyPickSlugs = [],
  enemyPickSlugs = [],
  heroes = [],
  heroTags = [],
}) {
  const bySlug = new Map(heroes.map((h) => [h.slug, h]))
  const allies = (allyPickSlugs || []).map((s) => bySlug.get(s)).filter(Boolean)
  const enemies = (enemyPickSlugs || []).map((s) => bySlug.get(s)).filter(Boolean)

  if (enemies.length === 0) {
    return {
      ready: false,
      tempo: null,
      phases: [],
      targets: [],
      dosAndDonts: [],
    }
  }

  const tagSets = buildTagSetByHero(heroTags)
  const hasTag = (hero, tags) => {
    const set = tagSets.get(hero.id)
    if (!set) return false
    return tags.some((t) => set.has(t))
  }

  const allyProfile = computeTeamProfile({ heroSlugs: allyPickSlugs, heroes, heroTags })
  const enemyProfile = computeTeamProfile({ heroSlugs: enemyPickSlugs, heroes, heroTags })

  // Identifikasi hero kunci di kedua sisi
  const enemyEarly = enemies.filter((h) => h.power_spike === 'early' || hasTag(h, ['early_bully']))
  const enemyLate = enemies.filter((h) => h.power_spike === 'late' || hasTag(h, ['late_scaler']))
  const enemyHealers = enemies.filter((h) => hasTag(h, ['regen', 'shield']))
  const enemySetup = enemies.filter((h) => hasTag(h, ['aoe_cc', 'initiator']))
  const enemyDash = enemies.filter((h) => hasTag(h, ['dash', 'high_mobility']))
  const enemyBurst = enemies.filter((h) => hasTag(h, ['burst', 'aoe_burst']))
  const enemyFront = enemies.filter((h) => hasTag(h, ['frontliner']))
  const enemySplit = enemies.filter((h) => hasTag(h, ['split_push']))
  const enemySuppression = enemies.filter((h) => hasTag(h, ['suppression']))

  const allyEarly = allies.filter((h) => h.power_spike === 'early' || hasTag(h, ['early_bully']))
  const allyLate = allies.filter((h) => h.power_spike === 'late' || hasTag(h, ['late_scaler']))
  const allySplit = allies.filter((h) => hasTag(h, ['split_push']))
  const allyPoke = allies.filter((h) => hasTag(h, ['poke']))
  const allyFront = allies.filter((h) => hasTag(h, ['frontliner', 'initiator']))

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
          ? 'Musuh condong agresif di early — pilih hero yang tahan tekanan awal & aman farm.'
          : 'Musuh condong kuat di late game — siapkan hero tempo cepat untuk menekan sebelum menit 12.',
    }
  } else if (earlyDiff >= 10 && lateDiff <= 4) {
    tempo = {
      id: 'snowball',
      badge: 'Snowball Cepat',
      tone: 'gold',
      summary:
        'Power spike tim kamu lebih cepat. Menangkan Turtle awal, kuasai jungle musuh, dan usahakan selesai sebelum menit 14.',
    }
  } else if (lateDiff >= 10 && earlyDiff <= 4) {
    tempo = {
      id: 'scale',
      badge: 'Main Sabar · Scale',
      tone: 'blue',
      summary:
        'Tim kamu lebih kuat di late game. Hindari war ceroboh di early, jaga wave & farm core utama hingga 2–3 item inti jadi.',
    }
  } else {
    tempo = {
      id: 'objective',
      badge: 'Tempo Objektif',
      tone: 'green',
      summary:
        'Kekuatan kedua tim cukup berimbang. Menangkan rotasi Turtle/Lord, manfaatkan keunggulan jumlah, dan hindari mati sia-sia.',
    }
  }

  // 2. Rencana per Fase (Early / Mid / Late)
  const earlyLines = []
  if (enemyEarly.length >= 1) {
    earlyLines.push(`Waspada tekanan awal & invasi dari ${listNames(enemyEarly)}.`)
  }
  if (allyEarly.length >= 1 && tempo.id === 'snowball') {
    earlyLines.push(`Gunakan keunggulan ${listNames(allyEarly)} untuk mengamankan Turtle pertama & curi buff.`)
  } else if (tempo.id === 'scale') {
    earlyLines.push('Prioritaskan freeze wave, trade aman, dan jangan paksa kontes Turtle kalau kalah jumlah.')
  } else {
    earlyLines.push('Bantu mid lane clear cepat agar roamer bisa duluan buka map di area Turtle.')
  }

  const midLines = []
  if (enemyHealers.length >= 1) {
    midLines.push(`Beli item Anti-Heal sebelum menit 8 untuk menahan regen/shield ${listNames(enemyHealers)}.`)
  }
  if (enemySetup.length >= 2 || (enemyProfile.cc >= 50 && enemySetup.length >= 1)) {
    midLines.push(`Hindari teamfight di lorong sempit melawan set-up ${listNames(enemySetup)}.`)
  } else if (allySplit.length >= 1 && enemyFront.length >= 2) {
    midLines.push(`Pecah formasi musuh lewat split-push ${listNames(allySplit)} sebelum memaksa Lord.`)
  } else if (allyPoke.length >= 1) {
    midLines.push(`Cicil HP musuh dengan ${listNames(allyPoke)} dulu sebelum tim masuk kontes objektif.`)
  } else {
    midLines.push('Cari pick-off 1 hero musuh sebelum Lord pertama muncul agar kontes objektif unggul jumlah.')
  }
  if (enemySplit.length >= 1) {
    midLines.push(`Awasi lane samping dari dorongan split-push ${listNames(enemySplit)}.`)
  }

  const lateLines = []
  if (allyLate.length >= 1) {
    lateLines.push(`Lindungi core late-game (${listNames(allyLate)}) — jangan biarkan masuk garis depan lebih dulu.`)
  }
  if (enemyLate.length >= 1) {
    lateLines.push(`Fokus zoning/kunci ${listNames(enemyLate)} saat Lord berevolusi, jangan habiskan ulti ke tank musuh.`)
  } else if (enemyFront.length >= 2) {
    lateLines.push('Mainkan posisi melebar (front-to-back) dan serang dengan penetrasi sambil jaga jarak aman.')
  } else {
    lateLines.push('Kontrol semak sekitar Lord lebih dulu; paksa musuh mengecek tanpa vision.')
  }
  if (allyFront.length === 0 && allies.length >= 3) {
    lateLines.push('Tim minim frontliner — hindari face-check semak, gunakan skill poke untuk membuka vision.')
  }

  const phases = [
    { id: 'early', title: 'Early Game', time: '0–5 mnt', points: earlyLines.slice(0, 2) },
    { id: 'mid', title: 'Mid Game', time: '5–12 mnt', points: midLines.slice(0, 2) },
    { id: 'late', title: 'Late Game', time: '12+ mnt', points: lateLines.slice(0, 2) },
  ]

  // 3. Prioritas Target Musuh (maks. 3 hero)
  const targetCandidates = []
  const seenTargets = new Set()
  const pushTarget = (hero, priority, label, note) => {
    if (!hero || seenTargets.has(hero.id)) return
    seenTargets.add(hero.id)
    targetCandidates.push({ hero, priority, label, note })
  }

  for (const h of enemyHealers) {
    const isRegen = tagSets.get(h.id)?.has('regen')
    pushTarget(
      h,
      98,
      'Putus Sustain',
      isRegen ? 'Potong heal dengan Anti-Heal dan tekan sebelum war panjang.' : 'Serap/hancurkan shield cepat; jangan biarkan core musuh tebal.'
    )
  }
  for (const h of enemyLate) {
    pushTarget(h, 92, 'Kunci Carry', 'Jangan beri ruang farm gratis; paksa ulti/spell sebelum Lord.')
  }
  for (const h of enemySetup) {
    pushTarget(h, 88, 'Waspada Set-up', 'Lacak posisinya di semak sebelum kumpul rapat teamfight.')
  }
  for (const h of enemyDash) {
    pushTarget(h, 82, 'Tahan Mobilitas', 'Simpan hard CC/suppression sampai ia masuk ke lini belakang.')
  }
  for (const h of enemyBurst) {
    pushTarget(h, 76, 'Hindari Pick-off', 'Jangan jalan sendirian di jalur gelap tanpa vision.')
  }

  const targets = targetCandidates.sort((a, b) => b.priority - a.priority).slice(0, 3)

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
      text: `Jangan mengandalkan Purify terhadap suppression ${listNames(enemySuppression)} — jaga jarak & biarkan frontliner memancing ultinya.`,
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
      text: `Wajib disiplin Anti-Heal dan fokus satu target agar regen ${listNames(enemyHealers)} tidak membalikkan fight.`,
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
  if (dosAndDonts.length === 0) {
    dosAndDonts.push({
      type: 'do',
      text: 'Jaga tempo lane, selalu cek minimap sebelum masuk sungai, dan prioritaskan objektif dibanding kill kejar jauh.',
    })
  }

  return {
    ready: true,
    tempo,
    phases,
    targets,
    dosAndDonts: dosAndDonts.slice(0, 4),
  }
}
