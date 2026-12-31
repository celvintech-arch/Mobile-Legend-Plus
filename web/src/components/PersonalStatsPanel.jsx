import { useMemo, useRef, useState } from 'react'
import {
  Activity,
  Camera,
  ChevronDown,
  ChevronUp,
  Download,
  HeartHandshake,
  Plus,
  ShieldAlert,
  Target,
  Trash2,
  Trophy,
  Upload,
} from 'lucide-react'
import { runCalibrationBacktest } from '../lib/calibration'
import { STANDARD_LANES } from '../lib/dataCache'
import { computePersonalAnalytics } from '../lib/draftAnalytics'
import { exportDraftHistoryJson, importDraftHistoryJson } from '../lib/draftHistory'
import { HeroAvatar } from './HeroAvatar'
import { PostMatchScanModal } from './PostMatchScanModal'

function formatShortDate(iso) {
  if (!iso) return '-'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '-'
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d)
}

export function PersonalStatsPanel({
  heroes,
  heroPool,
  draftHistory,
  rankTier = 'all',
  patchId = '-',
  alwaysOpen = false,
  onAddHistoryEntry,
  onUpdateOutcome,
  onReplaceHistory,
  onDeleteHistoryEntry,
  onQuickAddPoolHero,
}) {
  const [expandedId, setExpandedId] = useState(null)
  const [sectionOpen, setSectionOpen] = useState(() => alwaysOpen || (draftHistory?.length || 0) > 0)
  const isBodyOpen = alwaysOpen || sectionOpen
  const [scanOpen, setScanOpen] = useState(false)
  const [feedback, setFeedback] = useState(null)
  const [historyFilter, setHistoryFilter] = useState('all')
  const [historyQuery, setHistoryQuery] = useState('')
  const [visibleCount, setVisibleCount] = useState(15)
  const fileInputRef = useRef(null)

  const heroesBySlug = useMemo(() => new Map(heroes.map((h) => [h.slug, h])), [heroes])

  const filteredHistory = useMemo(() => {
    const q = historyQuery.trim().toLowerCase()
    return (draftHistory || []).filter((entry) => {
      if (historyFilter === 'win' && entry.outcome !== 'win') return false
      if (historyFilter === 'loss' && entry.outcome !== 'loss') return false
      if (historyFilter === 'pending' && entry.outcome !== null) return false
      if (!q) return true
      const slugs = [
        ...(entry.allyPicks || []),
        ...(entry.enemyPicks || []),
        entry.playedHeroSlug,
        entry.nemesisHeroSlug,
      ].filter(Boolean)
      return slugs.some((slug) => {
        const hero = heroesBySlug.get(slug)
        return slug.toLowerCase().includes(q) || hero?.name?.toLowerCase().includes(q)
      })
    })
  }, [draftHistory, historyFilter, historyQuery, heroesBySlug])

  const analytics = useMemo(
    () => computePersonalAnalytics(draftHistory, { heroPool, heroesBySlug }),
    [draftHistory, heroPool, heroesBySlug]
  )

  const calibration = useMemo(
    () => runCalibrationBacktest(draftHistory),
    [draftHistory]
  )

  function handleExportHistory() {
    const json = exportDraftHistoryJson(draftHistory)
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `mlplus-draft-history-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1500)
    setFeedback({ type: 'success', text: 'Riwayat draft diunduh sebagai JSON.' })
  }

  async function handleImportHistory(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      const text = await file.text()
      const res = importDraftHistoryJson(text, draftHistory)
      if (!res.ok) {
        setFeedback({ type: 'error', text: res.error })
        return
      }
      onReplaceHistory(res.entries)
      setSectionOpen(true)
      setFeedback({
        type: 'success',
        text: `Impor ${res.importedCount} match (dilewati: ${res.skippedCount}).`,
      })
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'Gagal membaca file JSON riwayat.' })
    }
  }

  const bestHero = analytics.topHeroes[0] || null
  const isEmpty = analytics.totalEntries === 0

  return (
    <section
      aria-label="Statistik Saya dan Riwayat Draft"
      className="overflow-hidden rounded-md border border-[#262B36] bg-[#15181E]"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#222731] bg-[#12151B] px-3 py-2.5">
        {alwaysOpen ? (
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <Activity className="h-4 w-4 shrink-0 text-[#E2B455]" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold uppercase tracking-wide text-white">
              Statistik Saya &amp; Riwayat
            </h2>
            {analytics.totalLogged > 0 && (
              <span className="rounded bg-[#232732] px-1.5 py-0.5 text-[10px] font-bold text-[#ECEEF2] tabular-nums">
                {analytics.wins}W–{analytics.losses}L ({analytics.winRate}%)
              </span>
            )}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setSectionOpen((v) => !v)}
            aria-expanded={sectionOpen}
            className="flex min-w-0 flex-1 items-center gap-2 text-left"
          >
            <Activity className="h-4 w-4 shrink-0 text-[#E2B455]" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold uppercase tracking-wide text-white">
              Statistik Saya
            </h2>
            {analytics.totalLogged > 0 && (
              <span className="rounded bg-[#232732] px-1.5 py-0.5 text-[10px] font-bold text-[#ECEEF2] tabular-nums">
                {analytics.wins}W–{analytics.losses}L ({analytics.winRate}%)
              </span>
            )}
            {sectionOpen ? (
              <ChevronUp className="ml-auto h-4 w-4 text-[#9A9FA9]" aria-hidden="true" />
            ) : (
              <ChevronDown className="ml-auto h-4 w-4 text-[#9A9FA9]" aria-hidden="true" />
            )}
          </button>
        )}

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setScanOpen(true)}
            className="press-tactile inline-flex min-h-9 items-center gap-1.5 rounded border border-[#E2B455] bg-[#E2B455] px-3 text-xs font-bold text-[#0E1013] shadow-sm hover:bg-[#F1D28A]"
          >
            <Camera className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Scan Screenshot</span>
          </button>
          <button
            type="button"
            onClick={handleExportHistory}
            className="press-tactile inline-flex min-h-9 items-center gap-1 rounded border border-[#2F3644] bg-[#15181E] px-2.5 text-[11px] font-semibold text-[#ECEEF2] hover:border-[#E2B455]"
          >
            <Download className="h-3 w-3" aria-hidden="true" />
            <span>Export Riwayat</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="press-tactile inline-flex min-h-9 items-center gap-1 rounded border border-[#2F3644] bg-[#15181E] px-2.5 text-[11px] font-semibold text-[#ECEEF2] hover:border-[#E2B455]"
          >
            <Upload className="h-3 w-3" aria-hidden="true" />
            <span>Import Riwayat</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportHistory}
            className="hidden"
            aria-label="Impor file JSON riwayat draft"
          />
        </div>
      </div>

      {/* Soft Anti-Tilt Banner (non-blocking) */}
      {analytics.tiltAlert && (
        <div
          role="status"
          className="flex items-start gap-2 border-b border-[#5B4922] bg-[#1F190D] px-3 py-2 text-xs text-[#F1D28A]"
        >
          <HeartHandshake className="mt-0.5 h-4 w-4 shrink-0 text-[#E2B455]" aria-hidden="true" />
          <span>{analytics.tiltMessage}</span>
        </div>
      )}

      {feedback && (
        <p
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`border-b border-[#222731] px-3 py-1.5 text-[11px] ${
            feedback.type === 'error'
              ? 'bg-[#1D1316] text-[#F08A95]'
              : 'bg-[#121D18] text-[#8CD5B2]'
          }`}
        >
          {feedback.text}
        </p>
      )}

      {isBodyOpen && (
        <div className="space-y-3 p-3">
          {analytics.totalLogged === 0 ? (
            <p className="rounded border border-[#262B36] bg-[#12151B] px-3 py-3 text-xs text-[#9A9FA9]">
              Belum ada hasil match tercatat. Simpan draft 5v5 di tab <strong className="text-white">Draft</strong> lalu ketuk{' '}
              <strong className="text-[#4CC38A]">W</strong> / <strong className="text-[#E05263]">L</strong> setelah main untuk melihat akurasi prediksi &amp; nemesis.
            </p>
          ) : (
            <>
              {/* 4 Kartu Mini Analitik */}
              <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
                <div className="rounded border border-[#262B36] bg-[#12151B] p-2.5">
                  <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#9A9FA9]">
                    <Trophy className="h-3 w-3 text-[#E2B455]" aria-hidden="true" />
                    <span>WR &amp; Streak</span>
                  </div>
                  <p className="font-display mt-1 text-xl font-bold text-white tabular-nums">
                    {analytics.winRate}%
                  </p>
                  <p className="text-[10px] text-[#9A9FA9] tabular-nums">
                    {analytics.wins}W–{analytics.losses}L ·{' '}
                    {analytics.currentStreak.count > 0 ? (
                      <span className={analytics.currentStreak.type === 'win' ? 'text-[#4CC38A]' : 'text-[#F08A95]'}>
                        {analytics.currentStreak.count} {analytics.currentStreak.type === 'win' ? 'W' : 'L'} beruntun
                      </span>
                    ) : '-'}
                  </p>
                </div>

                <div className="rounded border border-[#262B36] bg-[#12151B] p-2.5">
                  <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#9A9FA9]">
                    <Target className="h-3 w-3 text-[#4D93F6]" aria-hidden="true" />
                    <span>Akurasi Prediksi</span>
                  </div>
                  <p className="font-display mt-1 text-xl font-bold text-white tabular-nums">
                    {analytics.predictionAccuracyReady ? `${analytics.predictionAccuracyPct}%` : '—'}
                  </p>
                  <p className="text-[10px] text-[#9A9FA9] tabular-nums">
                    {analytics.predictionAccuracyReady
                      ? `${analytics.evaluatedPredictions} match non-netral`
                      : `${analytics.evaluatedPredictions}/5 sampel`}
                  </p>
                  {analytics.calibrationMetricsReady ? (
                    <p
                      title={calibration.recommendation}
                      className="mt-1 text-[9px] text-[#A5ACB8] tabular-nums"
                    >
                      Brier <strong className="text-[#ECEEF2]">{analytics.brierScore.toFixed(3)}</strong> · LL{' '}
                      <strong className="text-[#ECEEF2]">{analytics.logLoss.toFixed(3)}</strong>
                      {calibration.ready && calibration.count >= 20 && calibration.bestByLogLoss ? (
                        <span className="block text-[#9CC0F8]">
                          Saran T={calibration.bestByLogLoss.temp} (kini {calibration.baseline.temp})
                        </span>
                      ) : (
                        <span className="block text-[#8F96A3]">
                          Kalibrasi T: {calibration.count}/20 match
                        </span>
                      )}
                    </p>
                  ) : analytics.evaluatedAllPredictions > 0 ? (
                    <p className="mt-1 text-[9px] text-[#8F96A3] tabular-nums">
                      {analytics.evaluatedAllPredictions}/10 untuk Brier/LL
                    </p>
                  ) : null}
                  {analytics.predictionBuckets.some((b) => b.games > 0) && (
                    <div className="mt-1 flex flex-wrap gap-1 text-[9px] tabular-nums">
                      {analytics.predictionBuckets
                        .filter((b) => b.games > 0)
                        .map((b) => (
                          <span
                            key={b.id}
                            title={`Prediksi rata-rata ${b.avgPredictedPct}% vs WR aktual ${b.winRate}% (${b.games} match)`}
                            className="rounded bg-[#1B202B] px-1 py-0.5 text-[#C4CAD4]"
                          >
                            {b.label} {b.winRate}%
                            {b.calibrationGap != null
                              ? ` (${b.calibrationGap > 0 ? '+' : ''}${b.calibrationGap})`
                              : ''}
                          </span>
                        ))}
                    </div>
                  )}
                </div>

                <div className="rounded border border-[#262B36] bg-[#12151B] p-2.5">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-[#9A9FA9]">
                    Hero / Lane Terbaik
                  </span>
                  <p className="font-display mt-1 truncate text-base font-bold uppercase text-white">
                    {bestHero ? bestHero.name : analytics.bestLane ? analytics.bestLane.shortLabel : '—'}
                  </p>
                  <p className="text-[10px] text-[#9A9FA9] tabular-nums">
                    {bestHero
                      ? `${bestHero.wins}W–${bestHero.losses}L (${bestHero.winRate}%)`
                      : analytics.bestLane
                        ? `${analytics.bestLane.wins}W–${analytics.bestLane.losses}L`
                        : 'Pilih Hero/Lane'}
                  </p>
                </div>

                <div className="rounded border border-[#262B36] bg-[#12151B] p-2.5">
                  <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#9A9FA9]">
                    <ShieldAlert className="h-3 w-3 text-[#E05263]" aria-hidden="true" />
                    <span>Personal Nemesis</span>
                  </div>
                  {analytics.nemesisList.length > 0 ? (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {analytics.nemesisList.map((n) => (
                        <span
                          key={n.slug}
                          className="inline-flex items-center gap-1 rounded bg-[#241316] px-1.5 py-0.5 text-[10px] font-semibold text-[#F4A6AF] tabular-nums"
                        >
                          {n.name} ({n.appearances}×)
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-1 text-[10px] text-[#9A9FA9]">Belum ada (min. 2× kalah)</p>
                  )}
                </div>
              </div>

              {/* Saran Hero Pool berbasis hasil pribadi */}
              {(analytics.poolSuggestions.addToPool.length > 0 ||
                analytics.poolSuggestions.reviewFromPool.length > 0) && (
                <div className="flex flex-wrap gap-1.5 text-[10px]">
                  {analytics.poolSuggestions.addToPool.map((h) => (
                    <button
                      key={`add-${h.slug}`}
                      type="button"
                      onClick={() => onQuickAddPoolHero?.(heroesBySlug.get(h.slug))}
                      className="press-tactile inline-flex items-center gap-1 rounded border border-[#284D3D] bg-[#111D18] px-2 py-1 font-semibold text-[#8CD5B2]"
                    >
                      <Plus className="h-3 w-3" aria-hidden="true" />
                      {h.name} ({h.winRate}%) · Tambahkan ke Pool
                    </button>
                  ))}
                  {analytics.poolSuggestions.reviewFromPool.map((h) => (
                    <span
                      key={`rev-${h.slug}`}
                      className="inline-flex items-center gap-1 rounded border border-[#562A32] bg-[#241316] px-2 py-1 font-semibold text-[#F4A6AF]"
                    >
                      {h.name} ({h.winRate}%) · Tinjau Counter/Build
                    </span>
                  ))}
                </div>
              )}
            </>
          )}

          {/* Daftar Riwayat Draft + Filter + Tombol 1-ketuk W/L */}
          {!isEmpty && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1" role="tablist" aria-label="Filter riwayat draft">
                  {[
                    { id: 'all', label: `Semua (${draftHistory.length})` },
                    { id: 'win', label: `W (${analytics.wins})` },
                    { id: 'loss', label: `L (${analytics.losses})` },
                    { id: 'pending', label: `Belum (${Math.max(0, draftHistory.length - analytics.totalLogged)})` },
                  ].map((f) => {
                    const active = historyFilter === f.id
                    return (
                      <button
                        key={f.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => {
                          setHistoryFilter(f.id)
                          setVisibleCount(15)
                        }}
                        className={`press-tactile min-h-7 rounded border px-2 text-[10px] font-semibold tabular-nums ${
                          active
                            ? 'border-[#E2B455] bg-[#E2B455]/18 text-[#F1D28A]'
                            : 'border-[#272C37] bg-[#12151B] text-[#9A9FA9] hover:text-white'
                        }`}
                      >
                        {f.label}
                      </button>
                    )
                  })}
                </div>
                <input
                  type="search"
                  value={historyQuery}
                  onChange={(e) => {
                    setHistoryQuery(e.target.value)
                    setVisibleCount(15)
                  }}
                  placeholder="Cari hero di riwayat..."
                  aria-label="Cari hero di riwayat"
                  className="min-h-7 w-full rounded border border-[#2F3644] bg-[#12151B] px-2.5 text-[11px] text-[#ECEEF2] placeholder:text-[#8F96A3] focus:border-[#E2B455] focus:outline-none sm:w-48"
                />
              </div>

              {filteredHistory.length === 0 ? (
                <p className="rounded border border-[#262B36] bg-[#12151B] px-3 py-6 text-center text-xs text-[#9A9FA9]">
                  Tidak ada match yang cocok dengan filter ini.
                </p>
              ) : (
            <ul className="divide-y divide-[#232732] overflow-hidden rounded border border-[#262B36] bg-[#12151B]">
              {filteredHistory.slice(0, visibleCount).map((entry) => {
                const isExpanded = expandedId === entry.id
                const allyObjs = (entry.allyPicks || []).map((s) => heroesBySlug.get(s)).filter(Boolean)
                const enemyObjs = (entry.enemyPicks || []).map((s) => heroesBySlug.get(s)).filter(Boolean)
                return (
                  <li key={entry.id} className="space-y-2 px-2.5 py-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-[#9A9FA9] tabular-nums">
                          <span>{formatShortDate(entry.createdAt)}</span>
                          <span className="uppercase">{entry.rankTier}</span>
                          <span>P.{entry.patchId}</span>
                          {entry.predictedWinPct != null && (
                            <span className="rounded bg-[#1B2332] px-1.5 py-px font-bold text-[#9CC0F8]">
                              Pred {entry.predictedWinPct}%
                            </span>
                          )}
                          {entry.source === 'ocr' && (
                            <span className="rounded bg-[#211A0E] px-1.5 py-px font-bold uppercase text-[#E6C77A]">
                              OCR
                            </span>
                          )}
                          {entry.durationLabel && <span>{entry.durationLabel}</span>}
                          {entry.scoreText && <span>{entry.scoreText}</span>}
                          {entry.kdaText && <span className="font-semibold text-[#ECEEF2]">{entry.kdaText}</span>}
                        </div>
                        <div className="flex items-center gap-1">
                          <div className="flex items-center gap-0.5">
                            {allyObjs.slice(0, 5).map((h) => (
                              <HeroAvatar key={`ha-${entry.id}-${h.slug}`} hero={h} size="xs" className="h-5 w-5 rounded-sm border-[#3360A8]" />
                            ))}
                          </div>
                          <span className="px-0.5 text-[9px] font-bold text-[#8F96A3]">VS</span>
                          <div className="flex items-center gap-0.5">
                            {enemyObjs.slice(0, 5).map((h) => (
                              <HeroAvatar key={`he-${entry.id}-${h.slug}`} hero={h} size="xs" className="h-5 w-5 rounded-sm border-[#9E3644]" />
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          aria-pressed={entry.outcome === 'win'}
                          onClick={() => onUpdateOutcome(entry.id, { outcome: entry.outcome === 'win' ? null : 'win' })}
                          className={`press-tactile font-display min-h-9 min-w-10 rounded border text-sm font-bold ${
                            entry.outcome === 'win'
                              ? 'border-[#4CC38A] bg-[#4CC38A] text-[#0B1611]'
                              : 'border-[#2D453B] bg-[#14201B] text-[#8CD5B2] hover:border-[#4CC38A]'
                          }`}
                        >
                          W
                        </button>
                        <button
                          type="button"
                          aria-pressed={entry.outcome === 'loss'}
                          onClick={() => onUpdateOutcome(entry.id, { outcome: entry.outcome === 'loss' ? null : 'loss' })}
                          className={`press-tactile font-display min-h-9 min-w-10 rounded border text-sm font-bold ${
                            entry.outcome === 'loss'
                              ? 'border-[#E05263] bg-[#E05263] text-white'
                              : 'border-[#4A262D] bg-[#1D1316] text-[#F4A6AF] hover:border-[#E05263]'
                          }`}
                        >
                          L
                        </button>
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={() => setExpandedId(isExpanded ? null : entry.id)}
                          className="press-tactile min-h-9 rounded border border-[#2F3644] bg-[#15181E] px-2 text-[10px] font-semibold text-[#C4CAD4] hover:border-[#E2B455]"
                        >
                          Detail
                        </button>
                        <button
                          type="button"
                          aria-label="Hapus riwayat draft"
                          onClick={() => onDeleteHistoryEntry?.(entry.id)}
                          className="flex h-9 w-8 items-center justify-center rounded border border-[#262B36] text-[#676E7D] hover:border-[#E05263] hover:text-[#F4A6AF]"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="space-y-2 border-t border-[#222731] pt-2 text-[10px]">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="w-16 font-bold uppercase text-[#9A9FA9]">Hero Saya</span>
                          {allyObjs.map((h) => {
                            const active = entry.playedHeroSlug === h.slug
                            return (
                              <button
                                key={`ph-${entry.id}-${h.slug}`}
                                type="button"
                                aria-pressed={active}
                                onClick={() => onUpdateOutcome(entry.id, { playedHeroSlug: active ? null : h.slug })}
                                className={`inline-flex items-center gap-1 rounded border py-0.5 pl-0.5 pr-1.5 font-semibold ${
                                  active
                                    ? 'border-[#E2B455] bg-[#E2B455]/20 text-[#F1D28A]'
                                    : 'border-[#272C37] bg-[#15181E] text-[#C4CAD4]'
                                }`}
                              >
                                <HeroAvatar hero={h} size="xs" className="h-4 w-4 rounded-sm border-0" />
                                <span>{h.name}</span>
                              </button>
                            )
                          })}
                        </div>

                        <div className="flex flex-wrap items-center gap-1">
                          <span className="w-16 font-bold uppercase text-[#9A9FA9]">Lane</span>
                          {STANDARD_LANES.map((lane) => {
                            const active = entry.playedLane === lane
                            return (
                              <button
                                key={`pl-${entry.id}-${lane}`}
                                type="button"
                                aria-pressed={active}
                                onClick={() => onUpdateOutcome(entry.id, { playedLane: active ? null : lane })}
                                className={`rounded border px-2 py-1 font-semibold ${
                                  active
                                    ? 'border-[#4D93F6] bg-[#4D93F6]/20 text-[#9CC0F8]'
                                    : 'border-[#272C37] bg-[#15181E] text-[#9A9FA9]'
                                }`}
                              >
                                {lane.replace(' Lane', '')}
                              </button>
                            )
                          })}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="w-16 font-bold uppercase text-[#9A9FA9]">Nemesis</span>
                          {enemyObjs.map((h) => {
                            const active = entry.nemesisHeroSlug === h.slug
                            return (
                              <button
                                key={`nm-${entry.id}-${h.slug}`}
                                type="button"
                                aria-pressed={active}
                                onClick={() => onUpdateOutcome(entry.id, { nemesisHeroSlug: active ? null : h.slug })}
                                className={`inline-flex items-center gap-1 rounded border py-0.5 pl-0.5 pr-1.5 font-semibold ${
                                  active
                                    ? 'border-[#E05263] bg-[#E05263]/20 text-[#F4A6AF]'
                                    : 'border-[#272C37] bg-[#15181E] text-[#C4CAD4]'
                                }`}
                              >
                                <HeroAvatar hero={h} size="xs" className="h-4 w-4 rounded-sm border-0" />
                                <span>{h.name}</span>
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
              )}

              {filteredHistory.length > visibleCount && (
                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    onClick={() => setVisibleCount((n) => n + 20)}
                    className="press-tactile min-h-8 rounded border border-[#2F3644] bg-[#12151B] px-3.5 text-[11px] font-semibold text-[#C4CAD4] hover:border-[#E2B455] hover:text-white tabular-nums"
                  >
                    Tampilkan lebih banyak (sisa {filteredHistory.length - visibleCount})
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {scanOpen && (
        <PostMatchScanModal
          isOpen
          heroes={heroes}
          rankTier={rankTier}
          patchId={patchId}
          onSaveEntry={(entry) => {
            onAddHistoryEntry?.(entry)
            setSectionOpen(true)
            setFeedback({ type: 'success', text: 'Hasil scan match disimpan ke Statistik Saya.' })
          }}
          onClose={() => setScanOpen(false)}
        />
      )}
    </section>
  )
}
