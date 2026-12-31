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
import { runCalibrationBacktest } from '../src/lib/calibration.js'

export { runCalibrationBacktest }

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
