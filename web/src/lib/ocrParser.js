/**
 * Aplikasi ML Plus — Pure JS Post-Match OCR Parser (v1.0a)
 * Tanpa dependency browser/React/tesseract agar mudah diuji lewat Node.
 */

const EXACT_WIN_RE = /\b(VICTORY|WIN|MENANG)\b/i
const FUZZY_WIN_RE = /\b(V[I1|!L]CT[O0]RY|V1CT0RY|VICT0RY|V1CTORY|M[E3]N[A4]NG)\b/i
const EXACT_LOSS_RE = /\b(DEFEAT|LOSE|KALAH)\b/i
const FUZZY_LOSS_RE = /\b(D[E3]F[E3][A4]T|DEFE4T|D3FEAT|K[A4]L[A4]H)\b/i

const DURATION_LABEL_RE = /(duration|durasi|time|waktu)/i
const TIME_RE = /\b(\d{1,2})\s*[:.]\s*(\d{2})\b/g
const SCORE_PAIR_RE = /\b(\d{1,2})\s*(?:vs|[-—–])\s*(\d{1,2})\b/i
const TWO_NUMBERS_RE = /^\s*(\d{1,2})\s{1,}(\d{1,2})\s*$/
const KDA_RE = /\b(\d{1,2})\s*[/|\\]\s*(\d{1,2})\s*[/|\\]\s*(\d{1,2})\b/g

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val))
}

function parseDurationFromLines(lines, headerText = '') {
  const candidates = []
  const searchList = headerText
    ? [
        ...headerText.split(/\r?\n/).map((line, i) => ({ line, idx: i, inHeader: true })),
        ...lines.map((line, i) => ({ line, idx: i, inHeader: false })),
      ]
    : lines.map((line, i) => ({ line, idx: i, inHeader: i <= 3 }))

  for (const { line, idx, inHeader } of searchList) {
    const hasLabel = DURATION_LABEL_RE.test(line)
    TIME_RE.lastIndex = 0
    let match
    while ((match = TIME_RE.exec(line)) !== null) {
      const mm = Number(match[1])
      const ss = Number(match[2])
      if (!Number.isInteger(mm) || !Number.isInteger(ss)) continue
      if (ss < 0 || ss >= 60) continue
      const totalSec = mm * 60 + ss
      // Rentang durasi match MLBB yang wajar: 04:00 s.d. 59:59
      if (totalSec < 240 || totalSec > 3599) continue

      let priority = 1
      if (hasLabel) priority += 5
      if (inHeader) priority += 2
      // Hindari jam status bar HP di baris paling atas (mis. 23:59 atau 22:15 tanpa label durasi)
      const looksLikePhoneClock = !hasLabel && inHeader && idx === 0 && mm >= 20
      if (looksLikePhoneClock) priority -= 4
      if (!hasLabel && mm === 23 && ss >= 50) priority -= 3

      candidates.push({
        mm,
        ss,
        durationSec: totalSec,
        durationLabel: `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`,
        priority,
        hasLabel,
      })
    }
  }

  if (candidates.length === 0) return { durationLabel: null, durationSec: null, hasDurationLabel: false }
  candidates.sort((a, b) => b.priority - a.priority)
  const best = candidates[0]
  return {
    durationLabel: best.durationLabel,
    durationSec: best.durationSec,
    hasDurationLabel: best.hasLabel,
  }
}

function parseScores(lines, headerText = '') {
  const sourceLines = headerText
    ? [...headerText.split(/\r?\n/), ...lines.slice(0, 6)]
    : lines.slice(0, 6)

  for (const rawLine of sourceLines) {
    const line = rawLine.trim()
    if (!line) continue
    if (/\d{1,2}:\d{2}/.test(line)) {
      // Tetap cek jika ada pola 28 - 19 terpisah dari jam
      const pairWithoutTime = line.replace(/\b\d{1,2}:\d{2}\b/g, ' ').trim()
      const m = pairWithoutTime.match(SCORE_PAIR_RE)
      if (m) {
        const a = Number(m[1])
        const b = Number(m[2])
        if (a >= 0 && a <= 99 && b >= 0 && b <= 99) return { teamScore: a, enemyScore: b }
      }
      continue
    }

    const pairMatch = line.match(SCORE_PAIR_RE)
    if (pairMatch) {
      const a = Number(pairMatch[1])
      const b = Number(pairMatch[2])
      if (a >= 0 && a <= 99 && b >= 0 && b <= 99) return { teamScore: a, enemyScore: b }
    }

    const twoMatch = line.match(TWO_NUMBERS_RE)
    if (twoMatch) {
      const a = Number(twoMatch[1])
      const b = Number(twoMatch[2])
      if (a >= 0 && a <= 99 && b >= 0 && b <= 99) return { teamScore: a, enemyScore: b }
    }

    // Pola skor dipisahkan teks di tengah header: "28  VICTORY  19"
    const aroundOutcome = line.match(/\b(\d{1,2})\s+(?:VICTORY|DEFEAT|V[I1|L]CT[O0]RY|D[E3]F[E3][A4]T)\s+(\d{1,2})\b/i)
    if (aroundOutcome) {
      const a = Number(aroundOutcome[1])
      const b = Number(aroundOutcome[2])
      if (a >= 0 && a <= 99 && b >= 0 && b <= 99) return { teamScore: a, enemyScore: b }
    }
  }

  return { teamScore: null, enemyScore: null }
}

function parseKda(rawText) {
  KDA_RE.lastIndex = 0
  let match
  while ((match = KDA_RE.exec(rawText)) !== null) {
    const k = Number(match[1])
    const d = Number(match[2])
    const a = Number(match[3])
    if (k >= 0 && k <= 40 && d >= 0 && d <= 30 && a >= 0 && a <= 50) {
      return `${k}/${d}/${a}`
    }
  }
  return null
}

/**
 * Ekstrak outcome, durasi, skor tim vs musuh, dan kandidat K/D/A dari teks hasil OCR.
 */
export function parsePostMatchText(
  rawText = '',
  { lineConfidences = [], headerText = '', bodyText = '' } = {}
) {
  const combined = headerText || bodyText
    ? [headerText, bodyText].filter(Boolean).join('\n')
    : rawText
  const trimmed = combined.trim()

  if (!trimmed) {
    return {
      outcome: null,
      outcomeConfidence: 0,
      durationLabel: null,
      durationSec: null,
      teamScore: null,
      enemyScore: null,
      kda: null,
      confidence: 0,
      needsReview: true,
      rawPreview: '',
    }
  }

  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)

  const avgLineConf =
    Array.isArray(lineConfidences) && lineConfidences.length > 0
      ? lineConfidences.reduce((acc, v) => acc + clamp(Number(v) || 0, 0, 100), 0) / lineConfidences.length
      : null

  // 1. Deteksi Outcome
  let outcome = null
  let outcomeConfidence = 0
  if (EXACT_WIN_RE.test(trimmed)) {
    outcome = 'win'
    outcomeConfidence = 94
  } else if (EXACT_LOSS_RE.test(trimmed)) {
    outcome = 'loss'
    outcomeConfidence = 94
  } else if (FUZZY_WIN_RE.test(trimmed)) {
    outcome = 'win'
    outcomeConfidence = 82
  } else if (FUZZY_LOSS_RE.test(trimmed)) {
    outcome = 'loss'
    outcomeConfidence = 82
  }

  if (outcome && avgLineConf != null) {
    outcomeConfidence = Math.round(outcomeConfidence * 0.65 + avgLineConf * 0.35)
  }

  // 2. Durasi
  const { durationLabel, durationSec, hasDurationLabel } = parseDurationFromLines(lines, headerText)

  // 3. Skor Tim vs Musuh
  const { teamScore, enemyScore } = parseScores(lines, headerText)

  // 4. Kandidat K/D/A
  const kda = parseKda(bodyText || trimmed)

  // 5. Confidence keseluruhan (ambang review otomatis: < 80%)
  let confidence
  if (outcome) {
    confidence = outcomeConfidence * 0.65
    if (durationLabel) confidence += hasDurationLabel ? 15 : 11
    if (teamScore != null && enemyScore != null) confidence += 10
    if (kda) confidence += 10
    if (avgLineConf != null) {
      confidence = Math.min(confidence, avgLineConf * 0.5 + confidence * 0.5 + 10)
    }
  } else {
    confidence = (durationLabel ? 15 : 0) + (kda ? 10 : 0) + (teamScore != null ? 10 : 0)
  }
  confidence = Math.round(clamp(confidence, 0, 100))

  const needsReview = !outcome || confidence < 80

  return {
    outcome,
    outcomeConfidence,
    durationLabel,
    durationSec,
    teamScore,
    enemyScore,
    kda,
    confidence,
    needsReview,
    rawPreview: lines.slice(0, 8).join(' | ').slice(0, 260),
  }
}

/**
 * Deteksi kandidat hero yang dimainkan dari teks hasil OCR (cocokkan nama & alias terpanjang).
 *
 * @param {string} rawText
 * @param {{ slug: string, name: string, aliases?: string[] }[]} heroes
 * @returns {string|null}
 */
export function detectHeroFromText(rawText = '', heroes = []) {
  const normalized = String(rawText || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (!normalized || !Array.isArray(heroes) || heroes.length === 0) return null

  const padded = ` ${normalized} `
  let bestSlug = null
  let bestLen = 0
  for (const h of heroes) {
    if (!h?.slug) continue
    const candidates = [h.name, ...(Array.isArray(h.aliases) ? h.aliases : [])]
    for (const rawName of candidates) {
      const clean = String(rawName || '')
        .toLowerCase()
        .replace(/[^a-z0-9\s]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
      if (clean.length < 3 || clean.length <= bestLen) continue
      if (padded.includes(` ${clean} `)) {
        bestSlug = h.slug
        bestLen = clean.length
      }
    }
  }
  return bestSlug
}
