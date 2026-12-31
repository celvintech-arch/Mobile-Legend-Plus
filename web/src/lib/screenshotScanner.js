/**
 * Aplikasi ML Plus — Browser Screenshot Preprocessor & Lazy OCR Worker (v1.0a)
 *
 * `tesseract.js` v7 dimuat SECARA LAZY lewat `await import('tesseract.js')`
 * hanya saat user menekan Scan, agar initial bundle tetap ramping.
 */

import { detectHeroFromText, parsePostMatchText } from './ocrParser.js'

const MAX_IMAGE_BYTES = 15 * 1024 * 1024 // 15 MB
const MAX_WIDTH_PX = 1280
const OCR_TIMEOUT_MS = 60_000

function withTimeout(promise, ms, message) {
  let timer = null
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms)
  })
  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timer) clearTimeout(timer)
  })
}

async function decodeImageSource(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file)
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close?.(),
      }
    } catch {
      // Fallback ke HTMLImageElement bila browser menolak createImageBitmap
    }
  }

  const objectUrl = URL.createObjectURL(file)
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('Gambar tidak dapat dibuka.'))
      el.src = objectUrl
    })
    return {
      source: img,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      cleanup: () => URL.revokeObjectURL(objectUrl),
    }
  } catch (err) {
    URL.revokeObjectURL(objectUrl)
    throw err
  }
}

function applyGrayscaleContrast(ctx, width, height) {
  const imageData = ctx.getImageData(0, 0, width, height)
  const data = imageData.data
  let minL = 255
  let maxL = 0

  for (let i = 0; i < data.length; i += 4) {
    const lum = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2])
    data[i] = lum
    data[i + 1] = lum
    data[i + 2] = lum
    if (lum < minL) minL = lum
    if (lum > maxL) maxL = lum
  }

  const span = Math.max(1, maxL - minL)
  for (let i = 0; i < data.length; i += 4) {
    const stretched = Math.max(0, Math.min(255, Math.round(((data[i] - minL) / span) * 255)))
    data[i] = stretched
    data[i + 1] = stretched
    data[i + 2] = stretched
  }

  ctx.putImageData(imageData, 0, 0)
}

function createProcessedCrop(source, sx, sy, sw, sh, targetWidth) {
  const scale = sw > targetWidth ? targetWidth / sw : 1
  const outW = Math.max(1, Math.round(sw * scale))
  const outH = Math.max(1, Math.round(sh * scale))
  const canvas = document.createElement('canvas')
  canvas.width = outW
  canvas.height = outH
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, outW, outH)
  applyGrayscaleContrast(ctx, outW, outH)
  return canvas
}

/**
 * Validasi, resize (lebar maks 1280px), crop header & area skor/tengah,
 * lalu konversi grayscale + contrast stretch di offscreen canvas.
 */
export async function preprocessPostMatchImage(file) {
  if (!file || typeof file.type !== 'string' || !file.type.startsWith('image/')) {
    throw new Error('File bukan gambar yang valid. Pilih screenshot PNG/JPG/WebP.')
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error('Ukuran gambar terlalu besar (maks. 15 MB).')
  }

  const decoded = await decodeImageSource(file)
  try {
    const { source, width, height } = decoded
    if (!width || !height) {
      throw new Error('Dimensi gambar tidak terbaca.')
    }

    // Crop header (0–28% tinggi): VICTORY/DEFEAT, skor tim vs musuh, durasi
    const headerH = Math.max(1, Math.round(height * 0.28))
    const headerCanvas = createProcessedCrop(source, 0, 0, width, headerH, MAX_WIDTH_PX)

    // Crop tengah (22–88% tinggi): K/D/A scoreboard
    const bodyY = Math.round(height * 0.22)
    const bodyH = Math.max(1, Math.round(height * 0.66))
    const bodyCanvas = createProcessedCrop(source, 0, bodyY, width, bodyH, MAX_WIDTH_PX)

    return { headerCanvas, bodyCanvas, width, height }
  } finally {
    decoded.cleanup()
  }
}

/**
 * Jalankan OCR post-match menggunakan tesseract.js v7 (lazy-loaded).
 * Worker SELALU dihentikan di blok `finally` agar aman di memori HP.
 */
export async function scanPostMatchScreenshot(file, { onProgress, heroes = [] } = {}) {
  const report = (stage, progress) => onProgress?.({ stage, progress })

  report('Menyiapkan gambar...', 12)
  const { headerCanvas, bodyCanvas } = await preprocessPostMatchImage(file)

  report('Memuat mesin OCR...', 32)
  const deadline = Date.now() + OCR_TIMEOUT_MS
  const remainingMs = () => Math.max(1000, deadline - Date.now())
  let worker = null
  let timedOut = false
  let workerError = null
  try {
    const { createWorker } = await import('tesseract.js')
    const initPromise = createWorker('eng', 1, {
      errorHandler: (err) => {
        workerError = err
      },
    }).then((w) => {
      // Jika sudah timeout saat worker akhirnya selesai diinisialisasi, langsung terminasi
      if (timedOut) {
        w.terminate().catch(() => {})
        return null
      }
      worker = w
      return w
    })

    const activeWorker = await withTimeout(
      initPromise,
      remainingMs(),
      'Waktu tunggu mesin OCR habis. Periksa koneksi internet untuk pemakaian pertama.'
    ).catch((err) => {
      timedOut = true
      throw err
    })

    if (!activeWorker) {
      throw workerError || new Error('Gagal memulai mesin OCR.')
    }

    report('Membaca hasil match...', 58)
    const headerRes = await withTimeout(
      activeWorker.recognize(headerCanvas),
      remainingMs(),
      'Waktu baca header match habis. Coba gambar dengan resolusi lebih ringan.'
    )

    report('Membaca skor & K/D/A...', 80)
    const bodyRes = await withTimeout(
      activeWorker.recognize(bodyCanvas),
      remainingMs(),
      'Waktu baca area skor habis. Coba gambar yang lebih jelas.'
    )

    report('Menganalisis hasil...', 95)
    // Default tesseract.js v7 mengembalikan `data.text` & `data.confidence` global (tanpa `data.lines`)
    const headerText = headerRes?.data?.text || ''
    const bodyText = bodyRes?.data?.text || ''
    const confs = []
    if (typeof headerRes?.data?.confidence === 'number') confs.push(headerRes.data.confidence)
    if (typeof bodyRes?.data?.confidence === 'number') confs.push(bodyRes.data.confidence)

    const parsed = parsePostMatchText(`${headerText}\n${bodyText}`, {
      headerText,
      bodyText,
      lineConfidences: confs,
    })
    parsed.detectedHeroSlug = detectHeroFromText(`${headerText}\n${bodyText}`, heroes)

    report('Selesai', 100)
    return parsed
  } catch (err) {
    const msg = String(err?.message || workerError?.message || err || '')
    if (/Waktu tunggu|Waktu baca/i.test(msg)) {
      throw err
    }
    if (/fetch|network|offline|failed to load/i.test(msg)) {
      throw new Error('Mesin OCR gagal mengunduh model bahasa. Periksa koneksi internet untuk pemakaian pertama.', { cause: err })
    }
    if (msg.includes('gambar') || msg.includes('15 MB') || msg.includes('Dimensi')) {
      throw err
    }
    throw new Error('Gagal membaca screenshot. Pastikan gambar tajam dan menampilkan layar hasil match.', { cause: err })
  } finally {
    timedOut = true
    if (worker) {
      try {
        await worker.terminate()
      } catch {
        // abaikan error cleanup worker
      }
    }
  }
}
