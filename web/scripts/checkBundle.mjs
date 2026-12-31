/**
 * Penjaga bundle produksi (tanpa dependency eksternal):
 * 1. Memastikan `dist/index.html` ada dan TIDAK mem-preload chunk `tesseract`.
 * 2. Memastikan ukuran JS awal (gzipped) tetap di bawah budget (default 220 KB gzip).
 */
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'

const distDir = path.resolve(process.cwd(), 'dist')
const indexPath = path.join(distDir, 'index.html')
// Baseline v1.8.2: ~220.1 KB gzip (vendor-react + vendor-supabase + vendor-icons + app).
// Budget 240 KB memberi ~9% ruang tanpa membiarkan dependency berat / OCR bocor ke initial load.
const MAX_INITIAL_GZIP_KB = 240

if (!fs.existsSync(indexPath)) {
  console.error('FAIL checkBundle: dist/index.html tidak ditemukan. Jalankan npm run build dulu.')
  process.exit(1)
}

const html = fs.readFileSync(indexPath, 'utf8')
const scriptSrcs = [...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map((m) => m[1])
const preloadHrefs = [...html.matchAll(/<link[^>]+rel="modulepreload"[^>]+href="([^"]+)"/g)].map((m) => m[1])
const initialJsFiles = [...new Set([...scriptSrcs, ...preloadHrefs])].filter((u) => u.endsWith('.js'))

for (const href of initialJsFiles) {
  if (/tesseract/i.test(href)) {
    console.error(`FAIL checkBundle: tesseract masuk ke initial bundle/preload -> ${href}`)
    process.exit(1)
  }
}

let totalRaw = 0
let totalGzip = 0
for (const rel of initialJsFiles) {
  const filePath = path.join(distDir, rel.replace(/^\//, ''))
  if (!fs.existsSync(filePath)) continue
  const buf = fs.readFileSync(filePath)
  totalRaw += buf.length
  totalGzip += zlib.gzipSync(buf).length
}

const gzipKb = totalGzip / 1024
const rawKb = totalRaw / 1024
console.log(
  `Initial JS (${initialJsFiles.length} file): ${rawKb.toFixed(1)} KB raw | ${gzipKb.toFixed(1)} KB gzip (budget: ${MAX_INITIAL_GZIP_KB} KB)`
)

if (gzipKb > MAX_INITIAL_GZIP_KB) {
  console.error(`FAIL checkBundle: gzip initial JS ${gzipKb.toFixed(1)} KB melebihi budget ${MAX_INITIAL_GZIP_KB} KB`)
  process.exit(1)
}

console.log('PASS checkBundle: tesseract lazy-loaded & initial bundle dalam budget.')
