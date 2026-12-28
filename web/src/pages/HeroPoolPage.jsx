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
        const matchName = hero.name.toLowerCase().includes(q)
        const matchSlug = hero.slug.toLowerCase().includes(q)
        const matchAlias = Array.isArray(hero.aliases) && hero.aliases.some((a) => a.toLowerCase().includes(q))
        return matchName || matchSlug || matchAlias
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
    setFeedback({ type: 'success', text: 'Hero Pool berhasil diunduh sebagai file JSON.' })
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
      setFeedback({
        type: 'success',
        text: `Berhasil mengimpor ${importedCount} entri hero pool dari ${file.name}.`,
      })
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.message || 'File JSON tidak dapat dibaca.',
      })
    }
  }

  return (
    <div className="space-y-4">
      {/* Header Summary + Export/Import */}
      <section className="space-y-3 rounded-2xl border border-[#24324B] bg-[#111827] p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold text-[#F1F5F9]">Hero Pool Pribadi</h1>
            <p className="mt-0.5 text-xs text-[#94A3B8]">
              Tersimpan otomatis di browser perangkat ini (<span className="tabular-nums font-semibold text-slate-200">{totalUnique}</span> hero unik ditandai).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[#24324B] bg-[#182235] px-3 text-xs font-semibold text-slate-100 hover:border-sky-400/50 hover:bg-sky-500/15"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Export JSON
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[#24324B] bg-[#182235] px-3 text-xs font-semibold text-slate-100 hover:border-sky-400/50 hover:bg-sky-500/15"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              Import JSON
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
                  setFeedback({ type: 'success', text: 'Seluruh Hero Pool telah dikosongkan.' })
                }}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 text-xs font-semibold text-rose-200 hover:bg-rose-500/20"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Kosongkan
              </button>
            )}
          </div>
        </div>

        {feedback && (
          <div
            role={feedback.type === 'error' ? 'alert' : 'status'}
            className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
              feedback.type === 'error'
                ? 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
            }`}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Tutup pesan"
              className="flex h-8 w-8 items-center justify-center rounded text-current opacity-80 hover:opacity-100"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </section>

      {/* Lane Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Pilih lane hero pool">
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
              className={`flex min-h-12 shrink-0 items-center gap-2 rounded-xl border px-3.5 text-xs font-semibold transition-colors ${
                isActive
                  ? 'border-sky-400 bg-sky-500/20 text-sky-100'
                  : 'border-[#24324B] bg-[#111827] text-slate-300 hover:bg-[#182235]'
              }`}
            >
              <span>{lane}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[11px] tabular-nums ${
                  count > 0 ? 'bg-amber-500/20 text-amber-300' : 'bg-slate-800 text-slate-400'
                }`}
              >
                {count}
              </span>
            </button>
          )
        })}
      </div>

      {/* Search & Filter */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <label htmlFor="pool-search-input" className="sr-only">
            Cari hero untuk ditambahkan ke {activeLane}
          </label>
          <input
            id="pool-search-input"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Cari hero untuk ${activeLane}...`}
            className="min-h-12 w-full rounded-xl border border-[#24324B] bg-[#111827] pl-10 pr-4 text-sm text-[#F1F5F9] placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
          />
        </div>

        <button
          type="button"
          onClick={() => setOnlySelected((prev) => !prev)}
          aria-pressed={onlySelected}
          className={`min-h-12 shrink-0 rounded-xl border px-3.5 text-xs font-semibold transition-colors ${
            onlySelected
              ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
              : 'border-[#24324B] bg-[#111827] text-slate-300 hover:bg-[#182235]'
          }`}
        >
          Terpilih Saja ({selectedInLane.size})
        </button>
      </div>

      {/* Checklist Grid */}
      {filteredHeroes.length === 0 ? (
        <div className="rounded-2xl border border-[#24324B] bg-[#111827] p-8 text-center">
          <p className="text-sm text-[#94A3B8]">
            {onlySelected
              ? `Belum ada hero yang dicentang untuk ${activeLane}.`
              : 'Hero tidak ditemukan.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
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
                className={`flex min-h-14 items-center gap-3 rounded-xl border p-2.5 text-left transition-colors ${
                  isChecked
                    ? 'border-amber-400/60 bg-amber-500/10'
                    : 'border-[#24324B] bg-[#111827] hover:border-slate-500 hover:bg-[#182235]'
                }`}
              >
                <HeroAvatar hero={hero} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-semibold text-[#F1F5F9]">
                      {hero.name}
                    </span>
                    {isNativeLane && (
                      <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-sky-300">
                        Lane Utama
                      </span>
                    )}
                  </div>
                  <p className="truncate text-[11px] text-[#94A3B8]">
                    {hero.roles?.join(' · ') || '-'}
                  </p>
                </div>
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${
                    isChecked
                      ? 'border-amber-400 bg-amber-400 text-slate-950'
                      : 'border-slate-600 bg-slate-900/70 text-transparent'
                  }`}
                  aria-hidden="true"
                >
                  <Check className="h-4 w-4 stroke-[3]" />
                </span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
