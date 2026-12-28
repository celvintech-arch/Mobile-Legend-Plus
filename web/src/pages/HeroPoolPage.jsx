import { useMemo, useRef, useState } from 'react'
import { Check, Download, Search, Trash2, Upload, X } from 'lucide-react'
import { STANDARD_LANES } from '../lib/dataCache'
import { exportHeroPoolJson, parseImportedHeroPool } from '../lib/heroPool'
import { HeroAvatar } from '../components/HeroAvatar'

export function HeroPoolPage({ heroes, heroPool, onToggleHero, onReplacePool, onClearPool }) {
  const [activeLane, setActiveLane] = useState(STANDARD_LANES[0])
  const [query, setQuery] = useState('')
  const [onlySelected, setOnlySelected] = useState(false)
  const [feedback, setFeedback] = useState(null)
  const fileInputRef = useRef(null)

  const selectedInLane = useMemo(
    () => new Set(heroPool[activeLane] || []),
    [heroPool, activeLane]
  )

  const totalUnique = useMemo(() => {
    const s = new Set()
    for (const lane of STANDARD_LANES) {
      for (const slug of heroPool[lane] || []) s.add(slug)
    }
    return s.size
  }, [heroPool])

  const filteredHeroes = useMemo(() => {
    const q = query.trim().toLowerCase()
    return heroes
      .filter((hero) => {
        if (onlySelected && !selectedInLane.has(hero.slug)) return false
        if (!q) return true
        return (
          hero.name.toLowerCase().includes(q) ||
          hero.slug.toLowerCase().includes(q) ||
          (Array.isArray(hero.aliases) && hero.aliases.some((a) => a.toLowerCase().includes(q)))
        )
      })
      .sort((a, b) => {
        const aIsLane = a.lanes?.some((l) => l.toLowerCase() === activeLane.toLowerCase()) ? 0 : 1
        const bIsLane = b.lanes?.some((l) => l.toLowerCase() === activeLane.toLowerCase()) ? 0 : 1
        if (aIsLane !== bIsLane) return aIsLane - bIsLane
        const aSel = selectedInLane.has(a.slug) ? 0 : 1
        const bSel = selectedInLane.has(b.slug) ? 0 : 1
        if (aSel !== bSel) return aSel - bSel
        return a.name.localeCompare(b.name)
      })
  }, [heroes, activeLane, query, onlySelected, selectedInLane])

  function handleExport() {
    exportHeroPoolJson(heroPool)
    setFeedback({ type: 'success', text: 'Hero Pool diunduh sebagai file JSON.' })
  }

  async function handleImportFile(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      const text = await file.text()
      const validSlugs = new Set(heroes.map((h) => h.slug))
      const { pool, importedCount } = parseImportedHeroPool(text, validSlugs)
      onReplacePool(pool)
      setFeedback({ type: 'success', text: `Berhasil impor ${importedCount} entri hero pool.` })
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'File JSON tidak dapat dibaca.' })
    }
  }

  return (
    <div className="anim-tab space-y-3">
      {/* Header */}
      <div className="space-y-2.5 border-b border-[#262B36] pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="font-display text-xl font-bold uppercase tracking-wide text-white">
              Hero Pool Pribadi
            </h1>
            <p className="text-xs text-[#9A9FA9]">
              <strong className="tabular-nums text-[#ECEEF2]">{totalUnique}</strong> hero unik tersimpan lokal di browser ini.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={handleExport}
              className="press-tactile inline-flex min-h-10 items-center gap-1.5 rounded border border-[#2F3644] bg-[#15181E] px-3 text-xs font-semibold text-[#ECEEF2] hover:border-[#E2B455]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="press-tactile inline-flex min-h-10 items-center gap-1.5 rounded border border-[#2F3644] bg-[#15181E] px-3 text-xs font-semibold text-[#ECEEF2] hover:border-[#E2B455]"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              Import
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportFile}
              className="hidden"
              aria-label="Pilih file JSON Hero Pool"
            />
            {totalUnique > 0 && (
              <button
                type="button"
                onClick={() => {
                  onClearPool()
                  setFeedback({ type: 'success', text: 'Hero Pool dikosongkan.' })
                }}
                className="press-tactile inline-flex min-h-10 items-center gap-1.5 rounded border border-[#4A262D] bg-[#1B1315] px-3 text-xs font-semibold text-[#F08A95]"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Hapus
              </button>
            )}
          </div>
        </div>

        {feedback && (
          <div
            role={feedback.type === 'error' ? 'alert' : 'status'}
            className={`flex items-center justify-between gap-2 rounded border px-3 py-2 text-xs ${
              feedback.type === 'error'
                ? 'border-[#562A32] bg-[#1D1316] text-[#F08A95]'
                : 'border-[#284D3D] bg-[#121D18] text-[#8CD5B2]'
            }`}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Tutup pesan"
              className="flex h-7 w-7 items-center justify-center"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Lane Tabs */}
        <div className="flex gap-1.5 overflow-x-auto pb-0.5" role="tablist" aria-label="Pilih lane hero pool">
          {STANDARD_LANES.map((lane) => {
            const count = (heroPool[lane] || []).length
            const isActive = lane === activeLane
            return (
              <button
                key={lane}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveLane(lane)}
                className={`press-tactile flex min-h-11 shrink-0 items-center gap-1.5 rounded border px-3 text-xs font-semibold ${
                  isActive
                    ? 'border-[#E2B455] bg-[#E2B455]/15 text-[#F1D28A]'
                    : 'border-[#262B36] bg-[#15181E] text-[#9A9FA9]'
                }`}
              >
                <span>{lane.replace(' Lane', '')}</span>
                <span className="font-display text-xs tabular-nums text-[#E2B455]">
                  {count}
                </span>
              </button>
            )
          })}
        </div>

        {/* Search + Filter */}
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#676E7D]" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Cari hero untuk ${activeLane}...`}
              aria-label={`Cari hero untuk ${activeLane}`}
              className="min-h-11 w-full rounded-md border border-[#2F3644] bg-[#15181E] pl-9 pr-3 text-xs text-[#ECEEF2] placeholder:text-[#676E7D] focus:border-[#E2B455] focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => setOnlySelected((prev) => !prev)}
            aria-pressed={onlySelected}
            className={`press-tactile min-h-11 shrink-0 rounded-md border px-3 text-xs font-semibold ${
              onlySelected
                ? 'border-[#E2B455] bg-[#E2B455]/15 text-[#F1D28A]'
                : 'border-[#2F3644] bg-[#15181E] text-[#9A9FA9]'
            }`}
          >
            Terpilih ({selectedInLane.size})
          </button>
        </div>
      </div>

      {/* Checklist */}
      <div className="overflow-hidden rounded-lg border border-[#262B36] bg-[#15181E]">
        {filteredHeroes.length === 0 ? (
          <p className="px-4 py-10 text-center text-xs text-[#9A9FA9]">
            {onlySelected ? `Belum ada hero dicentang untuk ${activeLane}.` : 'Hero tidak ditemukan.'}
          </p>
        ) : (
          <div className="grid grid-cols-1 divide-y divide-[#232732] sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filteredHeroes.map((hero) => {
              const isChecked = selectedInLane.has(hero.slug)
              const isNativeLane = hero.lanes?.some(
                (l) => l.toLowerCase() === activeLane.toLowerCase()
              )
              return (
                <button
                  key={`${activeLane}-${hero.slug}`}
                  type="button"
                  aria-pressed={isChecked}
                  onClick={() => onToggleHero(activeLane, hero.slug)}
                  className={`press-tactile flex min-h-14 items-center gap-2.5 border-b border-r border-[#232732] px-3 py-2 text-left ${
                    isChecked ? 'bg-[#1D1A13]' : 'hover:bg-[#1D212A]'
                  }`}
                >
                  <HeroAvatar hero={hero} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-[13px] font-semibold text-[#ECEEF2]">{hero.name}</span>
                      {isNativeLane && (
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-[#4D93F6]">
                          Utama
                        </span>
                      )}
                    </div>
                    <p className="truncate text-[11px] text-[#9A9FA9]">{hero.roles?.join(' / ') || '-'}</p>
                  </div>
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded border ${
                      isChecked
                        ? 'border-[#E2B455] bg-[#E2B455] text-[#0E1013]'
                        : 'border-[#3A4252] bg-[#0E1013] text-transparent'
                    }`}
                    aria-hidden="true"
                  >
                    <Check className="h-3.5 w-3.5 stroke-[3]" />
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
