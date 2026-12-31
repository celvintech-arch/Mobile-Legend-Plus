/**
 * Backtest & Kalibrasi Empiris Log-Odds v3 (`logit_v3`)
 *
 * Penggunaan:
 *   node scripts/backtestDraft.mjs --demo
 *   node scripts/backtestDraft.mjs --input ../path/to/mlplus-draft-history-YYYY-MM-DD.json
 *
 * Script ini read-only dan tidak mengubah kode atau database.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { normalizeHistoryEntry } from '../src/lib/draftHistory.js'

const BASE_LOGIT_TEMP = 1.25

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
    // Re-scale log-odds relatif terhadap temperature default (1.25)
    const scaledLogit = (s.rawLogit * BASE_LOGIT_TEMP) / tempScale
    const prob = clampProb(sigmoid(scaledLogit))
    brierSum += (prob - s.y) ** 2
    logLossSum += -(s.y * Math.log(prob) + (1 - s.y) * Math.log(1 - prob))

    if (prob >= 0.55 || prob <= 0.45) {
      totalNonNeutral += 1
      if ((prob >= 0.55 && s.y === 1) || (prob <= 0.45 && s.y === 0)) {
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

export function runCalibrationBacktest(rawEntries = []) {
  const entries = (Array.isArray(rawEntries) ? rawEntries : [])
    .map((e) => normalizeHistoryEntry(e))
    .filter((e) => e && (e.outcome === 'win' || e.outcome === 'loss') && e.predictedWinPct != null)

  if (entries.length === 0) {
    return { ready: false, count: 0, baseline: null, bestByBrier: null, bestByLogLoss: null, buckets: [] }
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

function buildDemoDataset() {
  const rows = []
  const pattern = [
    [64, 'win'], [62, 'win'], [60, 'loss'], [58, 'win'], [57, 'win'],
    [54, 'win'], [52, 'loss'], [50, 'win'], [49, 'loss'], [48, 'loss'],
    [43, 'loss'], [41, 'loss'], [39, 'win'], [37, 'loss'], [66, 'win'],
    [61, 'win'], [56, 'loss'], [55, 'win'], [53, 'win'], [44, 'loss'],
    [42, 'loss'], [46, 'win'], [51, 'loss'], [59, 'win'], [63, 'win'],
  ]
  for (let i = 0; i < pattern.length; i++) {
    rows.push({
      id: `demo-${i + 1}`,
      createdAt: new Date(Date.now() - i * 86400_000).toISOString(),
      predictedWinPct: pattern[i][0],
      outcome: pattern[i][1],
      allyPicks: ['tigreal', 'xavier'],
      enemyPicks: ['fanny', 'ling'],
    })
  }
  return rows
}

function runCli() {
  const args = process.argv.slice(2)
  const isDemo = args.includes('--demo')
  const inputIdx = args.indexOf('--input')
  const inputFile = inputIdx !== -1 ? args[inputIdx + 1] : null

  let entries = []
  if (isDemo) {
    entries = buildDemoDataset()
    console.log('Mode DEMO: menggunakan 25 match sintetis.')
  } else if (inputFile) {
    const abs = path.resolve(process.cwd(), inputFile)
    const parsed = JSON.parse(fs.readFileSync(abs, 'utf8'))
    entries = Array.isArray(parsed) ? parsed : parsed?.entries || []
    console.log(`Membaca riwayat dari: ${abs}`)
  } else {
    console.log('Penggunaan:')
    console.log('  node scripts/backtestDraft.mjs --demo')
    console.log('  node scripts/backtestDraft.mjs --input <file-export-riwayat.json>')
    process.exit(0)
  }

  const report = runCalibrationBacktest(entries)
  if (!report.ready) {
    console.log('Belum ada match dengan outcome W/L & predictedWinPct.')
    process.exit(0)
  }

  console.log(`\nTotal sampel dievaluasi : ${report.count}`)
  console.log(`Baseline (T=${report.baseline.temp})        : Brier=${report.baseline.brierScore} | Log-Loss=${report.baseline.logLoss} | Akurasi non-netral=${report.baseline.nonNeutralAccuracyPct ?? '-'}% (${report.baseline.nonNeutralCount} match)`)
  console.log(`Terbaik (Brier)         : T=${report.bestByBrier.temp} | Brier=${report.bestByBrier.brierScore} | Log-Loss=${report.bestByBrier.logLoss}`)
  console.log(`Terbaik (Log-Loss)      : T=${report.bestByLogLoss.temp} | Brier=${report.bestByLogLoss.brierScore} | Log-Loss=${report.bestByLogLoss.logLoss}`)
  console.log('\nKalibrasi per Bucket:')
  for (const b of report.buckets) {
    const info = b.games === 0 ? '0 match' : `${b.games} match | Pred=${b.avgPredPct}% | Aktual=${b.actualWrPct}% | Gap=${b.gapPp > 0 ? '+' : ''}${b.gapPp}pp`
    console.log(`  ${b.label.padEnd(7)} : ${info}`)
  }
  console.log(`\nRekomendasi: ${report.recommendation}`)
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) runCli()
