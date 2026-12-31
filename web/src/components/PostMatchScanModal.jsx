import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, Camera, CheckCircle2, Loader2, Upload, X } from 'lucide-react'
import { STANDARD_LANES } from '../lib/dataCache'
import { createDraftHistoryEntry } from '../lib/draftHistory'
import { scanPostMatchScreenshot } from '../lib/screenshotScanner'
import { useModalFocusTrap } from '../lib/useModalFocusTrap'

export function PostMatchScanModal({
  isOpen,
  heroes,
  rankTier = 'all',
  patchId = '-',
  onSaveEntry,
  onClose,
}) {
  const [previewUrl, setPreviewUrl] = useState(null)
  const [isScanning, setIsScanning] = useState(false)
  const [progress, setProgress] = useState({ stage: '', progress: 0 })
  const [error, setError] = useState(null)
  const [scanResult, setScanResult] = useState(null)
  const [isDragging, setIsDragging] = useState(false)

  // Form konfirmasi 1-tap
  const [outcome, setOutcome] = useState(null)
  const [durationLabel, setDurationLabel] = useState('')
  const [scoreText, setScoreText] = useState('')
  const [kdaText, setKdaText] = useState('')
  const [playedHeroSlug, setPlayedHeroSlug] = useState('')
  const [playedLane, setPlayedLane] = useState('')
  const [nemesisHeroSlug, setNemesisHeroSlug] = useState('')

  const fileInputRef = useRef(null)
  const previewUrlRef = useRef(null)
  const activeScanIdRef = useRef(0)
  const modalRef = useRef(null)

  useModalFocusTrap(isOpen, modalRef)

  const sortedHeroes = useMemo(
    () => [...(heroes || [])].sort((a, b) => a.name.localeCompare(b.name)),
    [heroes]
  )

  function revokePreview() {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current)
      previewUrlRef.current = null
    }
    setPreviewUrl(null)
  }

  function resetAll() {
    activeScanIdRef.current += 1
    revokePreview()
    setIsScanning(false)
    setProgress({ stage: '', progress: 0 })
    setError(null)
    setScanResult(null)
    setOutcome(null)
    setDurationLabel('')
    setScoreText('')
    setKdaText('')
    setPlayedHeroSlug('')
    setPlayedLane('')
    setNemesisHeroSlug('')
  }

  useEffect(() => {
    if (!isOpen) resetAll()
    return () => revokePreview()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return
    function onKeyDown(e) {
      if (e.key === 'Escape') onClose()
    }
    function onPaste(e) {
      const items = e.clipboardData?.items
      if (!items) return
      for (const it of items) {
        if (it.type.startsWith('image/')) {
          const f = it.getAsFile()
          if (f) handleProcessFile(f)
          break
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('paste', onPaste)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('paste', onPaste)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen])

  async function handleProcessFile(file) {
    if (!file) return
    const scanId = ++activeScanIdRef.current
    revokePreview()
    setError(null)
    setScanResult(null)

    if (!file.type.startsWith('image/')) {
      setError('File bukan gambar yang valid. Gunakan screenshot PNG/JPG/WebP.')
      return
    }

    const url = URL.createObjectURL(file)
    previewUrlRef.current = url
    setPreviewUrl(url)
    setIsScanning(true)
    setProgress({ stage: 'Menyiapkan gambar...', progress: 10 })

    try {
      const parsed = await scanPostMatchScreenshot(file, {
        onProgress: (p) => {
          if (activeScanIdRef.current === scanId) setProgress(p)
        },
      })
      if (activeScanIdRef.current !== scanId) return
      setScanResult(parsed)
      setOutcome(parsed.outcome)
      setDurationLabel(parsed.durationLabel || '')
      setScoreText(
        parsed.teamScore != null && parsed.enemyScore != null
          ? `${parsed.teamScore}-${parsed.enemyScore}`
          : ''
      )
      setKdaText(parsed.kda || '')
    } catch (err) {
      if (activeScanIdRef.current !== scanId) return
      setError(err?.message || 'Gagal membaca screenshot.')
    } finally {
      if (activeScanIdRef.current === scanId) setIsScanning(false)
    }
  }

  function handleSave(e) {
    e.preventDefault()
    if (outcome !== 'win' && outcome !== 'loss') {
      setError('Pilih hasil match W (Menang) atau L (Kalah) terlebih dahulu.')
      return
    }
    const entry = createDraftHistoryEntry({
      draft: {
        allyPicks: playedHeroSlug ? [playedHeroSlug] : [],
        enemyPicks: nemesisHeroSlug ? [nemesisHeroSlug] : [],
        allyBans: [],
        enemyBans: [],
      },
      rankTier,
      patchId,
      outcome,
      playedHeroSlug: playedHeroSlug || null,
      playedLane: playedLane || null,
      nemesisHeroSlug: nemesisHeroSlug || null,
      durationLabel: durationLabel.trim() || null,
      scoreText: scoreText.trim() || null,
      kdaText: kdaText.trim() || null,
      source: 'ocr',
    })
    onSaveEntry(entry)
    onClose()
  }

  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Scan Screenshot Hasil Match"
      onClick={onClose}
    >
      <div
        ref={modalRef}
        className="w-full max-w-md overflow-hidden rounded-lg border border-[#2F3644] bg-[#15181E] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#222731] bg-[#12151B] px-4 py-3">
          <div className="flex items-center gap-2">
            <Camera className="h-4 w-4 text-[#E2B455]" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold uppercase tracking-wide text-white">
              Scan Screenshot Match
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal scan"
            className="flex h-8 w-8 items-center justify-center rounded text-[#9A9FA9] hover:bg-[#1D212A] hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="max-h-[82dvh] space-y-3 overflow-y-auto p-4">
          <div className="space-y-1 rounded border border-[#284D3D] bg-[#111D18] px-2.5 py-1.5 text-[11px] text-[#8CD5B2]">
            <p>Diproses 100% di HP kamu — gambar tidak pernah diunggah.</p>
            <p className="text-[10px] text-[#9A9FA9]">
              Scan pertama perlu internet singkat untuk memuat model OCR lokal.
            </p>
          </div>

          {/* Dropzone / Input File */}
          <div
            onDragOver={(e) => {
              e.preventDefault()
              setIsDragging(true)
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault()
              setIsDragging(false)
              handleProcessFile(e.dataTransfer.files?.[0])
            }}
            className={`flex flex-col items-center justify-center gap-2 rounded-md border border-dashed p-4 text-center transition-colors ${
              isDragging
                ? 'border-[#E2B455] bg-[#1F190D]'
                : 'border-[#3A4252] bg-[#12151B]'
            }`}
          >
            {previewUrl ? (
              <img
                src={previewUrl}
                alt="Preview screenshot hasil match"
                className="max-h-28 w-auto rounded border border-[#262B36] object-contain"
              />
            ) : (
              <Upload className="h-6 w-6 text-[#8F96A3]" aria-hidden="true" />
            )}

            <button
              type="button"
              disabled={isScanning}
              onClick={() => fileInputRef.current?.click()}
              className="press-tactile inline-flex min-h-9 items-center gap-1.5 rounded border border-[#E2B455] bg-[#E2B455]/18 px-3 text-xs font-semibold text-[#F1D28A] hover:bg-[#E2B455] hover:text-[#0E1013] disabled:opacity-50"
            >
              <Camera className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{previewUrl ? 'Ganti Screenshot' : 'Pilih Screenshot'}</span>
            </button>
            <span className="text-[10px] text-[#9A9FA9]">
              Mendukung PNG/JPG/WebP (maks. 15 MB) · drag &amp; drop atau Ctrl+V
            </span>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                handleProcessFile(e.target.files?.[0])
                e.target.value = ''
              }}
            />
          </div>

          {/* Progress OCR */}
          {isScanning && (
            <div className="space-y-1.5 rounded border border-[#262B36] bg-[#12151B] p-3">
              <div className="flex items-center justify-between text-xs text-[#ECEEF2]">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#E2B455]" aria-hidden="true" />
                  {progress.stage}
                </span>
                <span className="tabular-nums text-[#E2B455]">{progress.progress}%</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-[#232732]">
                <div
                  className="h-full bg-[#E2B455] transition-all"
                  style={{ width: `${progress.progress}%` }}
                />
              </div>
            </div>
          )}

          {error && (
            <p
              role="alert"
              className="rounded border border-[#562A32] bg-[#1D1316] px-3 py-2 text-xs text-[#F4A6AF]"
            >
              {error}
            </p>
          )}

          {/* Layar Konfirmasi 1-Tap */}
          {scanResult && !isScanning && (
            <form onSubmit={handleSave} className="space-y-3 rounded-md border border-[#262B36] bg-[#12151B] p-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                {scanResult.needsReview ? (
                  <span className="inline-flex items-center gap-1 rounded bg-[#211A0E] px-2 py-0.5 text-[10px] font-bold text-[#E6C77A]">
                    <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                    Perlu Cek ({scanResult.confidence}%)
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded bg-[#111D18] px-2 py-0.5 text-[10px] font-bold text-[#8CD5B2]">
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    Terbaca ({scanResult.confidence}%)
                  </span>
                )}
              </div>

              {/* Outcome W / L */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  aria-pressed={outcome === 'win'}
                  onClick={() => setOutcome('win')}
                  className={`press-tactile font-display min-h-10 rounded border text-sm font-bold uppercase ${
                    outcome === 'win'
                      ? 'border-[#4CC38A] bg-[#4CC38A] text-[#0B1611]'
                      : 'border-[#2D453B] bg-[#14201B] text-[#8CD5B2]'
                  }`}
                >
                  W · Victory
                </button>
                <button
                  type="button"
                  aria-pressed={outcome === 'loss'}
                  onClick={() => setOutcome('loss')}
                  className={`press-tactile font-display min-h-10 rounded border text-sm font-bold uppercase ${
                    outcome === 'loss'
                      ? 'border-[#E05263] bg-[#E05263] text-white'
                      : 'border-[#4A262D] bg-[#1D1316] text-[#F4A6AF]'
                  }`}
                >
                  L · Defeat
                </button>
              </div>

              {/* Durasi / Skor / KDA */}
              <div className="grid grid-cols-3 gap-2 text-xs">
                <label className="space-y-1">
                  <span className="block text-[10px] font-bold uppercase text-[#9A9FA9]">Durasi</span>
                  <input
                    type="text"
                    value={durationLabel}
                    onChange={(e) => setDurationLabel(e.target.value)}
                    placeholder="14:32"
                    className="w-full rounded border border-[#2F3644] bg-[#0E1013] px-2 py-1.5 text-xs text-[#ECEEF2] tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-[10px] font-bold uppercase text-[#9A9FA9]">Skor</span>
                  <input
                    type="text"
                    value={scoreText}
                    onChange={(e) => setScoreText(e.target.value)}
                    placeholder="28-19"
                    className="w-full rounded border border-[#2F3644] bg-[#0E1013] px-2 py-1.5 text-xs text-[#ECEEF2] tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-[10px] font-bold uppercase text-[#9A9FA9]">K/D/A</span>
                  <input
                    type="text"
                    value={kdaText}
                    onChange={(e) => setKdaText(e.target.value)}
                    placeholder="9/2/11"
                    className="w-full rounded border border-[#2F3644] bg-[#0E1013] px-2 py-1.5 text-xs text-[#ECEEF2] tabular-nums"
                  />
                </label>
              </div>

              {/* Opsional Hero Saya, Lane, Musuh Tersulit */}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <label className="space-y-1">
                  <span className="block text-[10px] font-bold uppercase text-[#9A9FA9]">Hero Saya</span>
                  <select
                    value={playedHeroSlug}
                    onChange={(e) => setPlayedHeroSlug(e.target.value)}
                    className="w-full rounded border border-[#2F3644] bg-[#0E1013] px-2 py-1.5 text-xs text-[#ECEEF2]"
                  >
                    <option value="">(Opsional)</option>
                    {sortedHeroes.map((h) => (
                      <option key={`sh-${h.slug}`} value={h.slug}>{h.name}</option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="block text-[10px] font-bold uppercase text-[#9A9FA9]">Musuh Tersulit</span>
                  <select
                    value={nemesisHeroSlug}
                    onChange={(e) => setNemesisHeroSlug(e.target.value)}
                    className="w-full rounded border border-[#2F3644] bg-[#0E1013] px-2 py-1.5 text-xs text-[#ECEEF2]"
                  >
                    <option value="">(Opsional)</option>
                    {sortedHeroes.map((h) => (
                      <option key={`nm-${h.slug}`} value={h.slug}>{h.name}</option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="flex flex-wrap gap-1">
                {STANDARD_LANES.map((lane) => {
                  const active = playedLane === lane
                  return (
                    <button
                      key={`sc-lane-${lane}`}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setPlayedLane(active ? '' : lane)}
                      className={`rounded border px-2 py-1 text-[10px] font-semibold ${
                        active
                          ? 'border-[#4D93F6] bg-[#4D93F6]/20 text-[#9CC0F8]'
                          : 'border-[#272C37] bg-[#0E1013] text-[#9A9FA9]'
                      }`}
                    >
                      {lane.replace(' Lane', '')}
                    </button>
                  )
                })}
              </div>

              <button
                type="submit"
                className="press-tactile w-full min-h-10 rounded border border-[#4CC38A] bg-[#4CC38A] text-xs font-bold uppercase tracking-wide text-[#0B1611] hover:opacity-95"
              >
                Simpan ke Statistik
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
