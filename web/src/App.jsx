import { useCallback, useEffect, useMemo, useState } from 'react'
import { Info, Loader2, Shield, Star, Swords, Trophy } from 'lucide-react'
import { loadMetaBundle, readLocalCache } from './lib/dataCache'
import { createEmptyPool, loadHeroPool, saveHeroPool } from './lib/heroPool'
import { createDraftHistoryEntry, loadDraftHistory, saveDraftHistory } from './lib/draftHistory'
import { HeroDetailModal } from './components/HeroDetailModal'
import { HeroPickerModal } from './components/HeroPickerModal'
import { StatusBadge } from './components/StatusBadge'
import { DraftPage } from './pages/DraftPage'
import { HeroPoolPage } from './pages/HeroPoolPage'
import { InfoMetaPage } from './pages/InfoMetaPage'
import { TierListPage } from './pages/TierListPage'

function createEmptyDraft() {
  return {
    allyBans: [null, null, null, null, null],
    enemyBans: [null, null, null, null, null],
    allyPicks: [null, null, null, null, null],
    enemyPicks: [null, null, null, null, null],
  }
}

const TABS = [
  { id: 'draft', label: 'Draft 5v5', icon: Swords },
  { id: 'tier', label: 'Tier List', icon: Trophy },
  { id: 'pool', label: 'Hero Pool', icon: Star },
  { id: 'info', label: 'Info & Meta', icon: Info },
]

export default function App() {
  const [activeTab, setActiveTab] = useState('draft')
  const [meta, setMeta] = useState(() => readLocalCache())
  const [dataSource, setDataSource] = useState(() => (readLocalCache() ? 'cache_fresh' : 'none'))
  const [warning, setWarning] = useState(null)
  const [error, setError] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)

  const [rankTier, setRankTier] = useState('all')
  const [draft, setDraft] = useState(() => createEmptyDraft())
  const [pickerTarget, setPickerTarget] = useState(null)
  const [detailHero, setDetailHero] = useState(null)
  const [toast, setToast] = useState(null)
  const [heroPool, setHeroPool] = useState(() => loadHeroPool())
  const [draftHistory, setDraftHistory] = useState(() => loadDraftHistory())

  const fetchMeta = useCallback(async (forceRefresh = false) => {
    if (forceRefresh) {
      setIsRefreshing(true)
    } else {
      setIsLoading(true)
    }
    const result = await loadMetaBundle({ forceRefresh })
    if (result.data) {
      setMeta(result.data)
    }
    setDataSource(result.source)
    setWarning(result.warning)
    setError(result.error)
    setIsLoading(false)
    setIsRefreshing(false)
  }, [])

  useEffect(() => {
    fetchMeta(false)
  }, [fetchMeta])

  useEffect(() => {
    saveHeroPool(heroPool)
  }, [heroPool])

  useEffect(() => {
    saveDraftHistory(draftHistory)
  }, [draftHistory])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 2600)
    return () => clearTimeout(timer)
  }, [toast])

  const heroes = useMemo(() => meta?.heroes || [], [meta])

  const heroesById = useMemo(() => {
    const map = new Map()
    for (const h of heroes) {
      map.set(h.id, h)
    }
    return map
  }, [heroes])

  const heroesBySlug = useMemo(() => {
    const map = new Map()
    for (const h of heroes) {
      map.set(h.slug, h)
    }
    return map
  }, [heroes])

  const statsByHeroId = useMemo(() => {
    const map = new Map()
    const stats = meta?.heroStats || []
    const activeWindow = meta?.patch?.active_window

    for (const s of stats) {
      if (s.rank_tier !== rankTier) continue
      if (activeWindow && s.time_window !== activeWindow && map.has(s.hero_id)) continue
      map.set(s.hero_id, s)
    }
    return map
  }, [meta, rankTier])

  const usedSlugs = useMemo(() => {
    const set = new Set()
    for (const group of ['allyBans', 'enemyBans', 'allyPicks', 'enemyPicks']) {
      for (const slug of draft[group]) {
        if (slug) set.add(slug)
      }
    }
    return set
  }, [draft])

  const heroPoolSlugs = useMemo(() => {
    const set = new Set()
    for (const list of Object.values(heroPool)) {
      for (const slug of list) set.add(slug)
    }
    return set
  }, [heroPool])

  const currentPickerSlug = pickerTarget
    ? draft[pickerTarget.group]?.[pickerTarget.index] || null
    : null

  function handleSelectHero(slug) {
    if (!pickerTarget) return
    setDraft((prev) => {
      const nextList = [...prev[pickerTarget.group]]
      nextList[pickerTarget.index] = slug
      return { ...prev, [pickerTarget.group]: nextList }
    })
    setPickerTarget(null)
  }

  function handleClearSlot() {
    if (!pickerTarget) return
    setDraft((prev) => {
      const nextList = [...prev[pickerTarget.group]]
      nextList[pickerTarget.index] = null
      return { ...prev, [pickerTarget.group]: nextList }
    })
    setPickerTarget(null)
  }

  function handleQuickPick(slug) {
    setDraft((prev) => {
      const emptyIdx = prev.allyPicks.findIndex((s) => !s)
      if (emptyIdx === -1) return prev
      const nextList = [...prev.allyPicks]
      nextList[emptyIdx] = slug
      return { ...prev, allyPicks: nextList }
    })
  }

  function handleQuickBan(slug) {
    setDraft((prev) => {
      const emptyIdx = prev.allyBans.findIndex((s) => !s)
      if (emptyIdx === -1) return prev
      const nextList = [...prev.allyBans]
      nextList[emptyIdx] = slug
      return { ...prev, allyBans: nextList }
    })
  }

  function handleSaveDraft() {
    const entry = createDraftHistoryEntry({
      draft,
      rankTier,
      patchId: meta?.patch?.id,
    })
    setDraftHistory((prev) => [entry, ...prev].slice(0, 50))
    setToast('Draft tersimpan ke Riwayat (cek di tab Info & Meta).')
  }

  function handleUpdateHistoryResult(id, result) {
    setDraftHistory((prev) =>
      prev.map((e) => (e.id === id ? { ...e, result } : e))
    )
  }

  function handleDeleteHistoryEntry(id) {
    setDraftHistory((prev) => prev.filter((e) => e.id !== id))
  }

  function handleTogglePoolHero(lane, slug) {
    setHeroPool((prev) => {
      const current = new Set(prev[lane] || [])
      if (current.has(slug)) {
        current.delete(slug)
      } else {
        current.add(slug)
      }
      return { ...prev, [lane]: [...current] }
    })
  }

  return (
    <div className="min-h-dvh bg-[#0B1120] text-[#F1F5F9]">
      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-[#24324B] bg-[#0B1120]/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-sky-400/40 bg-sky-500/15 text-sky-300">
              <Shield className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold tracking-tight text-white">
                Aplikasi ML Plus
              </p>
              <p className="truncate text-[11px] text-[#94A3B8]">
                Draft Helper · v0.2
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {meta?.patch && (
              <StatusBadge
                status={meta.patch.data_status}
                isOffline={dataSource === 'cache_offline'}
              />
            )}
          </div>
        </div>

        {/* Desktop Nav */}
        <nav
          aria-label="Navigasi utama"
          className="mx-auto hidden max-w-5xl gap-1 px-4 pb-2 sm:flex"
        >
          {TABS.map((tab) => {
            const Icon = tab.icon
            const isActive = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`inline-flex min-h-11 items-center gap-2 rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                  isActive
                    ? 'bg-sky-500/20 text-sky-200 ring-1 ring-inset ring-sky-400/40'
                    : 'text-[#94A3B8] hover:bg-[#182235] hover:text-slate-100'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {tab.label}
              </button>
            )
          })}
        </nav>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-5xl px-4 pb-24 pt-4 sm:pb-10">
        {isLoading && !meta ? (
          <div className="flex min-h-[50dvh] flex-col items-center justify-center gap-3 text-center">
            <Loader2 className="h-8 w-8 animate-spin text-sky-400" aria-hidden="true" />
            <p className="text-sm text-[#94A3B8]">Memuat data hero & patch dari Supabase...</p>
          </div>
        ) : error && !meta ? (
          <div className="mx-auto max-w-lg space-y-3 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-5">
            <h1 className="text-base font-semibold text-rose-200">
              Belum Terhubung ke Supabase
            </h1>
            <p className="text-xs leading-relaxed text-rose-100/90">{error}</p>
            <p className="text-xs leading-relaxed text-slate-300">
              Salin <code className="rounded bg-slate-800 px-1 py-0.5">web/.env.example</code> menjadi{' '}
              <code className="rounded bg-slate-800 px-1 py-0.5">web/.env</code>, isi{' '}
              <code className="rounded bg-slate-800 px-1 py-0.5">VITE_SUPABASE_URL</code> dan{' '}
              <code className="rounded bg-slate-800 px-1 py-0.5">VITE_SUPABASE_PUBLISHABLE_KEY</code>{' '}
              (<code className="rounded bg-slate-800 px-1 py-0.5">sb_publishable_...</code>), lalu restart dev server.
            </p>
            <button
              type="button"
              onClick={() => fetchMeta(true)}
              className="min-h-11 rounded-lg border border-rose-400/50 bg-rose-500/20 px-4 text-xs font-semibold text-rose-100 hover:bg-rose-500/30"
            >
              Coba Lagi
            </button>
          </div>
        ) : (
          <>
            {activeTab === 'draft' && (
              <DraftPage
                draft={draft}
                heroes={heroes}
                heroesBySlug={heroesBySlug}
                heroTags={meta?.heroTags || []}
                heroStats={meta?.heroStats || []}
                heroMatchups={meta?.heroMatchups || []}
                items={meta?.items || []}
                statsByHeroId={statsByHeroId}
                heroPool={heroPool}
                heroPoolSlugs={heroPoolSlugs}
                rankTier={rankTier}
                onRankTierChange={setRankTier}
                onOpenSlot={setPickerTarget}
                onSelectHeroDetail={setDetailHero}
                onQuickPick={handleQuickPick}
                onQuickBan={handleQuickBan}
                onSaveDraft={handleSaveDraft}
                onResetDraft={() => setDraft(createEmptyDraft())}
                onGoToHeroPool={() => setActiveTab('pool')}
                activePatch={meta?.patch}
              />
            )}

            {activeTab === 'tier' && (
              <TierListPage
                heroes={heroes}
                statsByHeroId={statsByHeroId}
                heroPoolSlugs={heroPoolSlugs}
                rankTier={rankTier}
                onRankTierChange={setRankTier}
                onSelectHeroDetail={setDetailHero}
              />
            )}

            {activeTab === 'pool' && (
              <HeroPoolPage
                heroes={heroes}
                heroPool={heroPool}
                onToggleHero={handleTogglePoolHero}
                onReplacePool={setHeroPool}
                onClearPool={() => setHeroPool(createEmptyPool())}
              />
            )}

            {activeTab === 'info' && (
              <InfoMetaPage
                meta={meta}
                dataSource={dataSource}
                warning={warning}
                isRefreshing={isRefreshing}
                onRefresh={() => fetchMeta(true)}
                draftHistory={draftHistory}
                onUpdateHistoryResult={handleUpdateHistoryResult}
                onDeleteHistoryEntry={handleDeleteHistoryEntry}
                onClearHistory={() => setDraftHistory([])}
              />
            )}
          </>
        )}
      </main>

      {/* Toast feedback */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-xl border border-emerald-400/40 bg-[#111827] px-4 py-2.5 text-xs font-medium text-emerald-200 shadow-lg sm:bottom-6"
        >
          {toast}
        </div>
      )}

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Navigasi bawah mobile"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[#24324B] bg-[#0B1120]/95 backdrop-blur pb-safe sm:hidden"
      >
        <div className="grid grid-cols-4">
          {TABS.map((tab) => {
            const Icon = tab.icon
            const isActive = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors ${
                  isActive ? 'text-sky-300' : 'text-[#94A3B8]'
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            )
          })}
        </div>
      </nav>

      {/* Hero Picker Modal / Bottom Sheet */}
      <HeroPickerModal
        isOpen={Boolean(pickerTarget)}
        slotLabel={pickerTarget?.label || ''}
        slotTone={pickerTarget?.tone || 'ally'}
        heroes={heroes}
        usedSlugs={usedSlugs}
        heroPoolSlugs={heroPoolSlugs}
        currentHeroSlug={currentPickerSlug}
        onSelect={handleSelectHero}
        onClearSlot={handleClearSlot}
        onClose={() => setPickerTarget(null)}
      />

      {/* Hero Detail Modal */}
      <HeroDetailModal
        hero={detailHero}
        stat={detailHero ? statsByHeroId.get(detailHero.id) : null}
        heroesById={heroesById}
        heroTags={meta?.heroTags || []}
        heroMatchups={meta?.heroMatchups || []}
        rankTier={rankTier}
        onClose={() => setDetailHero(null)}
      />
    </div>
  )
}
