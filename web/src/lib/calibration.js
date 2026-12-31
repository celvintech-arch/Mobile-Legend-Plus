/**
 * Kalibrasi Empiris Log-Odds v3 (`logit_v3`) — single source of truth
 * untuk CLI `scripts/backtestDraft.mjs` dan panel `PersonalStatsPanel.jsx`.
 */
import { normalizeHistoryEntry } from './draftHistory.js'

export const BASE_LOGIT_TEMP = 1.25

function clampProb(p) {
  return Math.max(0.02, Math.min(0.98, p))
}

function logit(p) {
  const c = clampProb(p)
  return Math.log(c / (1 - c))
}

function sigmoid(x) {
  return 1 / (1 + Math.exp(-x))
}

function evaluateTemp(samples, tempScale) {
  let brierSum = 0
  let logLossSum = 0
  let correctNonNeutral = 0
  let totalNonNeutral = 0

  for (const s of samples) {
    const scaledLogit = (s.rawLogit * BASE_LOGIT_TEMP) / tempScale
    const prob = clampProb(sigmoid(scaledLogit))
    brierSum += (prob - s.y) ** 2
    logLossSum += -(s.y * Math.log(prob) + (1 - s.y) * Math.log(1 - prob))

    if (prob > 0.55 || prob < 0.45) {
      totalNonNeutral += 1
      if ((prob > 0.55 && s.y === 1) || (prob < 0.45 && s.y === 0)) {
        correctNonNeutral += 1
      }
    }
  }

  const n = samples.length
  return {
    temp: Number(tempScale.toFixed(2)),
    brierScore: Number((brierSum / n).toFixed(4)),
    logLoss: Number((logLossSum / n).toFixed(4)),
    nonNeutralCount: totalNonNeutral,
    nonNeutralAccuracyPct:
      totalNonNeutral > 0 ? Math.round((correctNonNeutral / totalNonNeutral) * 100) : null,
  }
}

/**
 * Evaluasi kalibrasi prediksi vs outcome W/L dan sarankan `LOGIT_TEMP` optimal.
 * @param {object[]} rawEntries
 */
export function runCalibrationBacktest(rawEntries = []) {
  const entries = (Array.isArray(rawEntries) ? rawEntries : [])
    .map((e) => normalizeHistoryEntry(e))
    .filter((e) => e && (e.outcome === 'win' || e.outcome === 'loss') && e.predictedWinPct != null)

  if (entries.length === 0) {
    return {
      ready: false,
      count: 0,
      baseline: null,
      bestByBrier: null,
      bestByLogLoss: null,
      buckets: [],
      recommendation: 'Belum ada match dengan outcome W/L & prediksi.',
    }
  }

  const samples = entries.map((e) => {
    const p = clampProb(Number(e.predictedWinPct) / 100)
    return { y: e.outcome === 'win' ? 1 : 0, p, rawLogit: logit(p) }
  })

  const baseline = evaluateTemp(samples, BASE_LOGIT_TEMP)
  const candidates = []
  for (let t = 0.70; t <= 2.21; t += 0.05) {
    candidates.push(evaluateTemp(samples, t))
  }

  const bestByBrier = candidates.reduce((best, cur) => (cur.brierScore < best.brierScore ? cur : best), candidates[0])
  const bestByLogLoss = candidates.reduce((best, cur) => (cur.logLoss < best.logLoss ? cur : best), candidates[0])

  const bucketDefs = [
    { id: 'low', label: '<45%', match: (p) => p < 0.45 },
    { id: 'mid', label: '45–55%', match: (p) => p >= 0.45 && p <= 0.55 },
    { id: 'high', label: '>55%', match: (p) => p > 0.55 },
  ]
  const buckets = bucketDefs.map((b) => {
    const rows = samples.filter((s) => b.match(s.p))
    if (rows.length === 0) return { id: b.id, label: b.label, games: 0, avgPredPct: null, actualWrPct: null, gapPp: null }
    const avgPredPct = Math.round((rows.reduce((a, r) => a + r.p, 0) / rows.length) * 100)
    const actualWrPct = Math.round((rows.reduce((a, r) => a + r.y, 0) / rows.length) * 100)
    return { id: b.id, label: b.label, games: rows.length, avgPredPct, actualWrPct, gapPp: actualWrPct - avgPredPct }
  })

  return {
    ready: true,
    count: samples.length,
    baseline,
    bestByBrier,
    bestByLogLoss,
    buckets,
    recommendation:
      samples.length < 20
        ? `Sampel masih kecil (${samples.length}/20) — kumpulkan minimal 20 match sebelum mengubah LOGIT_TEMP.`
        : Math.abs(bestByLogLoss.temp - BASE_LOGIT_TEMP) <= 0.1
          ? `LOGIT_TEMP saat ini (${BASE_LOGIT_TEMP}) sudah dekat optimal (saran ${bestByLogLoss.temp}).`
          : `Pertimbangkan uji LOGIT_TEMP=${bestByLogLoss.temp} (LL ${baseline.logLoss} -> ${bestByLogLoss.logLoss}).`,
  }
}
