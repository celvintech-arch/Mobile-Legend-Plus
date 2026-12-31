/**
 * Generator kartu ringkasan Draft 5v5 ke PNG (100% client-side offscreen <canvas>).
 * Tanpa dependency eksternal; avatar luar dimuat CORS-safe dengan fallback inisial role.
 */

const CARD_W = 1200
const CARD_H = 675

const ROLE_BADGE_COLORS = {
  tank: { bg: '#1D283A', fg: '#9CC0F8', border: '#314668' },
  fighter: { bg: '#2D2418', fg: '#E6C27A', border: '#4A3B23' },
  assassin: { bg: '#2E1C22', fg: '#EC97A2', border: '#4E2C36' },
  mage: { bg: '#251F33', fg: '#C6B3F2', border: '#3E3258' },
  marksman: { bg: '#182924', fg: '#8CD5B2', border: '#2A493D' },
  support: { bg: '#19282C', fg: '#8FD0DC', border: '#2A464E' },
}

const POWER_METRICS = [
  { key: 'early', label: 'EARLY' },
  { key: 'late', label: 'LATE' },
  { key: 'cc', label: 'CC' },
  { key: 'frontline', label: 'FRONT' },
  { key: 'sustain', label: 'SUSTAIN' },
]

function getInitials(name = '?') {
  const words = String(name).trim().split(/\s+/).filter(Boolean)
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase()
  return String(name).slice(0, 2).toUpperCase()
}

export function buildDraftCardFilename({ patchId = 'meta', rankTier = 'all' } = {}) {
  const safePatch = String(patchId || 'meta').replace(/[^a-zA-Z0-9._-]/g, '')
  const safeRank = String(rankTier || 'all').replace(/[^a-zA-Z0-9_-]/g, '')
  return `mlplus-draft-${safeRank}-${safePatch}.png`
}

/**
 * Helper murni untuk memvalidasi & merangkum isi kartu PNG (dipakai renderer & unit test).
 */
export function buildDraftCardModel({
  draft,
  heroesBySlug,
  prediction,
  powerCurve = null,
  rankTier = 'all',
  patchId = '-',
}) {
  const lookup =
    heroesBySlug instanceof Map
      ? heroesBySlug
      : new Map(Object.entries(heroesBySlug || {}))

  const mapSlugs = (arr) =>
    Array.from({ length: 5 }, (_, i) => {
      const slug = arr?.[i] || null
      return slug ? lookup.get(slug) || null : null
    })

  const allyHeroes = mapSlugs(draft?.allyPicks)
  const enemyHeroes = mapSlugs(draft?.enemyPicks)
  const bluePct = Number.isFinite(Number(prediction?.bluePct)) ? Math.round(Number(prediction.bluePct)) : 50
  const redPct = Number.isFinite(Number(prediction?.redPct)) ? Math.round(Number(prediction.redPct)) : 100 - bluePct

  return {
    patchId: patchId || '-',
    rankLabel: rankTier === 'all' ? 'SEMUA RANK' : String(rankTier || 'all').toUpperCase(),
    allyHeroes,
    enemyHeroes,
    bluePct,
    redPct,
    blueGrade: prediction?.blueGrade || '-',
    redGrade: prediction?.redGrade || '-',
    advantageLabel: prediction?.advantageLabel || 'Seimbang',
    allyProfile: prediction?.allyProfile || {},
    enemyProfile: prediction?.enemyProfile || {},
    blueBreakdown: prediction?.blueBreakdown || null,
    redBreakdown: prediction?.redBreakdown || null,
    timingVerdict: powerCurve?.ready ? powerCurve.timingVerdict : null,
    filename: buildDraftCardFilename({ patchId, rankTier }),
  }
}

function loadCorsImage(url, timeoutMs = 2500) {
  if (!url || typeof Image === 'undefined') return Promise.resolve(null)
  return new Promise((resolve) => {
    let settled = false
    const done = (val) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(val)
    }
    const timer = setTimeout(() => done(null), timeoutMs)
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.referrerPolicy = 'no-referrer'
    img.onload = () => done(img)
    img.onerror = () => done(null)
    img.src = url
  })
}

function drawRoundedRect(ctx, x, y, w, h, r, fill, stroke = null, lineWidth = 1) {
  const rad = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rad, y)
  ctx.arcTo(x + w, y, x + w, y + h, rad)
  ctx.arcTo(x + w, y + h, x, y + h, rad)
  ctx.arcTo(x, y + h, x, y, rad)
  ctx.arcTo(x, y, x + w, y, rad)
  ctx.closePath()
  if (fill) {
    ctx.fillStyle = fill
    ctx.fill()
  }
  if (stroke) {
    ctx.strokeStyle = stroke
    ctx.lineWidth = lineWidth
    ctx.stroke()
  }
}

function drawAvatar(ctx, hero, img, x, y, size, borderColor) {
  drawRoundedRect(ctx, x, y, size, size, 6, '#12141A', borderColor, 2)
  if (!hero) return

  if (img) {
    ctx.save()
    drawRoundedRect(ctx, x + 2, y + 2, size - 4, size - 4, 4, null)
    ctx.clip()
    ctx.drawImage(img, x + 2, y + 2, size - 4, size - 4)
    ctx.restore()
    return
  }

  const roleKey = String(hero.roles?.[0] || '').toLowerCase()
  const pal = ROLE_BADGE_COLORS[roleKey] || { bg: '#1D212A', fg: '#ECEEF2', border: '#3A4252' }
  drawRoundedRect(ctx, x + 2, y + 2, size - 4, size - 4, 4, pal.bg)
  ctx.fillStyle = pal.fg
  ctx.font = '700 18px "Segoe UI", system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(getInitials(hero.name), x + size / 2, y + size / 2 + 1)
}

function drawSideSlots(ctx, heroes, imagesBySlug, side, startX, startY, slotW, slotH, gap) {
  const isAlly = side === 'ally'
  const borderCol = isAlly ? '#3360A8' : '#9E3644'
  const bgCol = isAlly ? '#121822' : '#1E1417'
  const nameCol = isAlly ? '#DCEBFF' : '#FFD6DC'

  for (let i = 0; i < 5; i++) {
    const hero = heroes[i]
    const y = startY + i * (slotH + gap)
    drawRoundedRect(ctx, startX, y, slotW, slotH, 8, bgCol, borderCol, 1.5)
    const avatarSize = slotH - 16
    const ax = isAlly ? startX + 8 : startX + slotW - 8 - avatarSize
    drawAvatar(ctx, hero, hero ? imagesBySlug.get(hero.slug) : null, ax, y + 8, avatarSize, borderCol)

    ctx.textAlign = isAlly ? 'left' : 'right'
    ctx.textBaseline = 'middle'
    const tx = isAlly ? ax + avatarSize + 14 : ax - 14
    if (hero) {
      ctx.fillStyle = nameCol
      ctx.font = '700 22px "Segoe UI", system-ui, sans-serif'
      ctx.fillText(hero.name.toUpperCase().slice(0, 14), tx, y + slotH / 2 - 10)
      ctx.fillStyle = '#9A9FA9'
      ctx.font = '600 14px "Segoe UI", system-ui, sans-serif'
      const metaText = `${(hero.lanes?.[0] || hero.roles?.[0] || 'Flex').replace(' Lane', '')} · ${(hero.damage_type || '-').toUpperCase()}`
      ctx.fillText(metaText, tx, y + slotH / 2 + 14)
    } else {
      ctx.fillStyle = '#676E7D'
      ctx.font = '600 16px "Segoe UI", system-ui, sans-serif'
      ctx.fillText(`SLOT ${i + 1}`, tx, y + slotH / 2)
    }
  }
}

export async function renderDraftCardPng(params) {
  const model = buildDraftCardModel(params)
  const canvas = document.createElement('canvas')
  canvas.width = CARD_W
  canvas.height = CARD_H
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('Canvas 2D tidak tersedia pada browser ini.')
  }

  // Background matte obsidian + subtle grid
  ctx.fillStyle = '#0E1013'
  ctx.fillRect(0, 0, CARD_W, CARD_H)
  ctx.strokeStyle = 'rgba(255,255,255,0.03)'
  ctx.lineWidth = 1
  for (let x = 0; x < CARD_W; x += 48) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, CARD_H)
    ctx.stroke()
  }
  for (let y = 0; y < CARD_H; y += 48) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(CARD_W, y)
    ctx.stroke()
  }

  // Top broadcast accent strip
  ctx.fillStyle = '#4D93F6'
  ctx.fillRect(0, 0, CARD_W / 3, 6)
  ctx.fillStyle = '#E2B455'
  ctx.fillRect(CARD_W / 3, 0, CARD_W / 3, 6)
  ctx.fillStyle = '#E05263'
  ctx.fillRect((CARD_W / 3) * 2, 0, CARD_W / 3, 6)

  // Header
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#ECEEF2'
  ctx.font = '700 28px "Segoe UI", system-ui, sans-serif'
  ctx.fillText('MOBILE LEGENDS ', 48, 48)
  const wTitle = ctx.measureText('MOBILE LEGENDS ').width
  ctx.fillStyle = '#E2B455'
  ctx.fillText('PLUS', 48 + wTitle, 48)

  drawRoundedRect(ctx, CARD_W - 290, 28, 242, 38, 6, '#15181E', '#2F3644', 1.5)
  ctx.textAlign = 'center'
  ctx.fillStyle = '#C4CAD4'
  ctx.font = '700 14px "Segoe UI", system-ui, sans-serif'
  ctx.fillText(`${model.rankLabel}  ·  PATCH ${model.patchId}`, CARD_W - 169, 48)

  // Preload avatar images concurrently (CORS-safe; fallback ke inisial)
  const uniqueHeroes = [
    ...model.allyHeroes,
    ...model.enemyHeroes,
  ].filter(Boolean)
  const seen = new Set()
  const uniqueList = []
  for (const h of uniqueHeroes) {
    if (seen.has(h.slug)) continue
    seen.add(h.slug)
    uniqueList.push(h)
  }
  const imagesBySlug = new Map()
  await Promise.all(
    uniqueList.map(async (h) => {
      const img = await loadCorsImage(h.icon_url)
      if (img) imagesBySlug.set(h.slug, img)
    })
  )

  // Column labels
  ctx.textAlign = 'left'
  ctx.fillStyle = '#4D93F6'
  ctx.font = '700 18px "Segoe UI", system-ui, sans-serif'
  ctx.fillText('TIM (BLUE SIDE)', 48, 108)

  ctx.textAlign = 'right'
  ctx.fillStyle = '#E05263'
  ctx.fillText('MUSUH (RED SIDE)', CARD_W - 48, 108)

  // 5v5 hero slots
  drawSideSlots(ctx, model.allyHeroes, imagesBySlug, 'ally', 48, 128, 326, 80, 12)
  drawSideSlots(ctx, model.enemyHeroes, imagesBySlug, 'enemy', CARD_W - 48 - 326, 128, 326, 80, 12)

  // Center Analytics Panel
  const cx = 404
  const cy = 128
  const cw = 392
  const ch = 448
  drawRoundedRect(ctx, cx, cy, cw, ch, 10, '#15181E', '#262B36', 1.5)

  // Est. Keunggulan Draft
  ctx.textAlign = 'center'
  ctx.fillStyle = '#9A9FA9'
  ctx.font = '700 13px "Segoe UI", system-ui, sans-serif'
  ctx.fillText('EST. KEUNGGULAN DRAFT (LOG-ODDS V3)', cx + cw / 2, cy + 32)

  ctx.fillStyle = '#4D93F6'
  ctx.font = '700 44px "Segoe UI", system-ui, sans-serif'
  ctx.textAlign = 'left'
  ctx.fillText(`${model.bluePct}%`, cx + 28, cy + 82)
  ctx.fillStyle = '#E05263'
  ctx.textAlign = 'right'
  ctx.fillText(`${model.redPct}%`, cx + cw - 28, cy + 82)

  // Grade badges
  drawRoundedRect(ctx, cx + 136, cy + 62, 38, 38, 6, 'rgba(77,147,246,0.18)', '#4D93F6', 1.5)
  drawRoundedRect(ctx, cx + cw - 174, cy + 62, 38, 38, 6, 'rgba(224,82,99,0.18)', '#E05263', 1.5)
  ctx.textAlign = 'center'
  ctx.font = '700 20px "Segoe UI", system-ui, sans-serif'
  ctx.fillStyle = '#9CC0F8'
  ctx.fillText(model.blueGrade, cx + 155, cy + 82)
  ctx.fillStyle = '#F4A6AF'
  ctx.fillText(model.redGrade, cx + cw - 155, cy + 82)

  // Win bar
  const barX = cx + 28
  const barY = cy + 120
  const barW = cw - 56
  drawRoundedRect(ctx, barX, barY, barW, 14, 4, '#232732')
  const blueW = Math.round((barW * model.bluePct) / 100)
  drawRoundedRect(ctx, barX, barY, blueW, 14, 4, '#4D93F6')
  ctx.fillStyle = '#E05263'
  ctx.fillRect(barX + blueW + 2, barY, Math.max(0, barW - blueW - 2), 14)

  ctx.textAlign = 'center'
  ctx.fillStyle = '#F1D28A'
  ctx.font = '700 15px "Segoe UI", system-ui, sans-serif'
  ctx.fillText(model.advantageLabel.toUpperCase(), cx + cw / 2, cy + 156)

  // Power Meter 5 metrics
  ctx.strokeStyle = '#262B36'
  ctx.beginPath()
  ctx.moveTo(cx + 24, cy + 180)
  ctx.lineTo(cx + cw - 24, cy + 180)
  ctx.stroke()

  ctx.fillStyle = '#9A9FA9'
  ctx.font = '700 12px "Segoe UI", system-ui, sans-serif'
  ctx.fillText('POWER METER', cx + cw / 2, cy + 202)

  POWER_METRICS.forEach((m, idx) => {
    const rowY = cy + 232 + idx * 32
    const av = Math.round(Number(model.allyProfile?.[m.key]) || 0)
    const ev = Math.round(Number(model.enemyProfile?.[m.key]) || 0)

    ctx.textAlign = 'left'
    ctx.fillStyle = av > ev ? '#4D93F6' : '#9A9FA9'
    ctx.font = '700 13px "Segoe UI", system-ui, sans-serif'
    ctx.fillText(String(av), cx + 26, rowY)

    ctx.textAlign = 'right'
    ctx.fillStyle = ev > av ? '#E05263' : '#9A9FA9'
    ctx.fillText(String(ev), cx + cw - 26, rowY)

    ctx.textAlign = 'center'
    ctx.fillStyle = '#C4CAD4'
    ctx.font = '600 12px "Segoe UI", system-ui, sans-serif'
    ctx.fillText(m.label, cx + cw / 2, rowY)

    const sideBarW = 104
    const leftBarX = cx + 56
    const rightBarX = cx + cw - 56 - sideBarW
    drawRoundedRect(ctx, leftBarX, rowY - 5, sideBarW, 10, 3, '#232732')
    const aw = Math.round((sideBarW * Math.min(100, av)) / 100)
    if (aw > 0) drawRoundedRect(ctx, leftBarX + sideBarW - aw, rowY - 5, aw, 10, 3, av >= ev ? '#4D93F6' : '#314E7A')

    drawRoundedRect(ctx, rightBarX, rowY - 5, sideBarW, 10, 3, '#232732')
    const ew = Math.round((sideBarW * Math.min(100, ev)) / 100)
    if (ew > 0) drawRoundedRect(ctx, rightBarX, rowY - 5, ew, 10, 3, ev >= av ? '#E05263' : '#6F2D37')
  })

  // Timing verdict
  if (model.timingVerdict) {
    drawRoundedRect(ctx, cx + 22, cy + 394, cw - 44, 34, 6, '#1F190D', '#5B4922', 1)
    ctx.textAlign = 'center'
    ctx.fillStyle = '#F1D28A'
    ctx.font = '600 12px "Segoe UI", system-ui, sans-serif'
    ctx.fillText(model.timingVerdict.slice(0, 48), cx + cw / 2, cy + 412)
  }

  // Footer disclaimer
  ctx.textAlign = 'left'
  ctx.fillStyle = '#6F7685'
  ctx.font = '500 13px "Segoe UI", system-ui, sans-serif'
  ctx.fillText('Estimasi berbasis statistik WR, counter, sinergi & komposisi — bukan jaminan hasil pertandingan.', 48, CARD_H - 36)
  ctx.textAlign = 'right'
  ctx.fillStyle = '#9A9FA9'
  ctx.font = '600 13px "Segoe UI", system-ui, sans-serif'
  ctx.fillText('Fan-made · Data from Rone Arena API', CARD_W - 48, CARD_H - 36)

  const blob = await new Promise((resolve, reject) => {
    try {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Gagal membuat gambar PNG.'))), 'image/png')
    } catch {
      reject(new Error('Browser membatasi ekspor canvas untuk gambar ini.'))
    }
  })

  return { blob, filename: model.filename }
}
