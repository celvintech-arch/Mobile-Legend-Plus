import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Info, Loader2, Shield, Star, Swords, Trophy } from 'lucide-react'
import { loadMetaBundle, readLocalCache, STANDARD_LANES } from './lib/dataCache'
import { createEmptyPool, loadHeroPool, saveHeroPool } from './lib/heroPool'
import { createDraftHistoryEntry, loadDraftHistory, saveDraftHistory } from './lib/draftHistory'
import { buildDraftShareUrl, parseDraftFromSearch } from './lib/draftShare'
import { chooseBotHero, DRAFT_FORMATS, getBanLimitForRank, getNextSimStep } from './lib/draftSimulator'
import { getAdaptiveBuildAdvice } from './lib/adaptiveBuild'
import { computeGameplan } from './lib/gameplan'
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
  { id: 'draft', label: 'Draft', icon: Swords },
  { id: 'tier', label: 'Tier', icon: Trophy },
  { id: 'pool', label: 'Pool', icon: Star },
  { id: 'info', label: 'Info', icon: Info },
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
  const [isFirstPick, setIsFirstPick] = useState(true)
  const [draft, setDraft] = useState(() => createEmptyDraft())
  const [undoStack, setUndoStack] = useState([])
  const [pickerTarget, setPickerTarget] = useState(null)
  const [detailHero, setDetailHero] = useState(null)
  const [toast, setToast] = useState(null)
  const [toastText, setToastText] = useState('')
  const [heroPool, setHeroPool] = useState(() => loadHeroPool())
  const [draftHistory, setDraftHistory] = useState(() => loadDraftHistory())
  const [simConfig, setSimConfig] = useState({
    enabled: false,
    formatId: 'ranked',
    playerSide: 'ally',
    paused: false,
  })
  const [simSecondsLeft, setSimSecondsLeft] = useState(DRAFT_FORMATS.ranked.secondsPerTurn)
  const [isBotThinking, setIsBotThinking] = useState(false)
  const hydratedFromUrlRef = useRef(false)

  const fetchMeta = useCallback(async (forceRefresh = false) => {
    if (forceRefresh) setIsRefreshing(true)
    else setIsLoading(true)

    const result = await loadMetaBundle({ forceRefresh })
    if (result.data) setMeta(result.data)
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
    setToastText(toast)
    const timer = setTimeout(() => setToast(null), 2400)
    return () => clearTimeout(timer)
  }, [toast])

  const heroes = useMemo(() => meta?.heroes || [], [meta])

  const heroesById = useMemo(() => {
    const map = new Map()
    for (const h of heroes) map.set(h.id, h)
    return map
  }, [heroes])

  const heroesBySlug = useMemo(() => {
    const map = new Map()
    for (const h of heroes) map.set(h.slug, h)
    return map
  }, [heroes])

  // Muat draft dari tautan URL (?ap=...&ep=...&ab=...&eb=...&rt=...) satu kali saat data hero siap
  useEffect(() => {
    if (hydratedFromUrlRef.current || heroesBySlug.size === 0) return
    hydratedFromUrlRef.current = true
    if (typeof window === 'undefined' || !window.location.search) return
    const parsed = parseDraftFromSearch(window.location.search, heroesBySlug)
    if (!parsed) return
    setDraft(parsed.draft)
    if (parsed.rankTier) setRankTier(parsed.rankTier)
    setToast('Draft dari tautan berhasil dimuat.')
  }, [heroesBySlug])

  const simStep = useMemo(() => {
    if (!simConfig.enabled) return null
    return getNextSimStep(simConfig.formatId, draft, rankTier, isFirstPick)
  }, [simConfig.enabled, simConfig.formatId, draft, rankTier, isFirstPick])

  const simStepKey = simStep ? `${simConfig.formatId}:${simStep.stepNumber}` : null

  const applySimChoice = useCallback(
    (step) => {
      if (!step || heroes.length === 0) return
      const slug = chooseBotHero({
        step,
        draft,
        heroes,
        heroTags: meta?.heroTags || [],
        heroStats: meta?.heroStats || [],
        heroMatchups: meta?.heroMatchups || [],
        rankTier,
        activePatch: meta?.patch,
        heroPool,
      })
      if (!slug) return
      setDraft((prev) => {
        if (prev[step.group][step.index]) return prev
        const nextList = [...prev[step.group]]
        nextList[step.index] = slug
        return { ...prev, [step.group]: nextList }
      })
      setPickerTarget(null)
    },
    [draft, heroes, meta, rankTier, heroPool]
  )

  // Reset countdown setiap kali giliran simulasi berpindah
  useEffect(() => {
    if (!simConfig.enabled || !simStepKey) return
    const fmt = DRAFT_FORMATS[simConfig.formatId] || DRAFT_FORMATS.ranked
    setSimSecondsLeft(fmt.secondsPerTurn)
  }, [simConfig.enabled, simConfig.formatId, simStepKey])

  // Jalankan langkah Bot otomatis setelah jeda singkat
  useEffect(() => {
    if (!simConfig.enabled || !simStep || simConfig.paused) {
      setIsBotThinking(false)
      return undefined
    }
    const isBotTurn = simConfig.playerSide !== 'both' && simStep.side !== simConfig.playerSide
    if (!isBotTurn) {
      setIsBotThinking(false)
      return undefined
    }
    setIsBotThinking(true)
    const timer = setTimeout(() => {
      applySimChoice(simStep)
      setIsBotThinking(false)
    }, 850)
    return () => clearTimeout(timer)
  }, [simConfig.enabled, simConfig.paused, simConfig.playerSide, simStep, applySimChoice])

  // Timer 30 detik per giliran simulasi
  useEffect(() => {
    if (!simConfig.enabled || !simStep || simConfig.paused) return undefined
    const interval = setInterval(() => {
      setSimSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1))
    }, 1000)
    return () => clearInterval(interval)
  }, [simConfig.enabled, simStep, simConfig.paused])

  // Auto-pick ketika waktu habis pada giliran pemain
  useEffect(() => {
    if (!simConfig.enabled || !simStep || simConfig.paused || simSecondsLeft > 0) return
    applySimChoice(simStep)
    setToast(`Waktu habis — otomatis memilih untuk ${simStep.label}.`)
  }, [simConfig.enabled, simConfig.paused, simStep, simSecondsLeft, applySimChoice])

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

  function commitDraft(updater) {
    const next = typeof updater === 'function' ? updater(draft) : updater
    if (next === draft) return
    setUndoStack((stack) => [...stack.slice(-14), draft])
    setDraft(next)
  }

  function handleUndoDraft() {
    setUndoStack((stack) => {
      if (stack.length === 0) return stack
      const prevDraft = stack[stack.length - 1]
      setDraft(prevDraft)
      return stack.slice(0, -1)
    })
    setToast('Langkah draft terakhir diurungkan.')
  }

  function handleSelectHero(slug) {
    if (!pickerTarget) return
    commitDraft((prev) => {
      const nextList = [...prev[pickerTarget.group]]
      nextList[pickerTarget.index] = slug
      return { ...prev, [pickerTarget.group]: nextList }
    })
    setPickerTarget(null)
  }

  function handleClearSlot() {
    if (!pickerTarget) return
    commitDraft((prev) => {
      const nextList = [...prev[pickerTarget.group]]
      nextList[pickerTarget.index] = null
      return { ...prev, [pickerTarget.group]: nextList }
    })
    setPickerTarget(null)
  }

  function handleQuickPick(slug) {
    commitDraft((prev) => {
      const emptyIdx = prev.allyPicks.findIndex((s) => !s)
      if (emptyIdx === -1) return prev
      const nextList = [...prev.allyPicks]
      nextList[emptyIdx] = slug
      return { ...prev, allyPicks: nextList }
    })
  }

  function handleQuickBan(slug) {
    const limit = getBanLimitForRank(rankTier)
    commitDraft((prev) => {
      const emptyIdx = prev.allyBans.slice(0, limit).findIndex((s) => !s)
      if (emptyIdx === -1) return prev
      const nextList = [...prev.allyBans]
      nextList[emptyIdx] = slug
      return { ...prev, allyBans: nextList }
    })
  }

  function handleQuickFillSlot(group, slug, explicitIndex = null) {
    const limit = group === 'allyBans' || group === 'enemyBans' ? getBanLimitForRank(rankTier) : 5
    commitDraft((prev) => {
      const list = prev[group]
      if (!Array.isArray(list)) return prev
      const targetIdx =
        explicitIndex != null && explicitIndex >= 0 && explicitIndex < limit && !list[explicitIndex]
          ? explicitIndex
          : list.slice(0, limit).findIndex((s) => !s)
      if (targetIdx === -1) return prev
      const nextList = [...list]
      nextList[targetIdx] = slug
      return { ...prev, [group]: nextList }
    })
  }

  function handleSaveDraft() {
    const entry = createDraftHistoryEntry({ draft, rankTier, patchId: meta?.patch?.id })
    setDraftHistory((prev) => [entry, ...prev].slice(0, 50))
    setToast('Draft disimpan ke Riwayat (tab Info).')
  }

  function handleSwapSides() {
    commitDraft((prev) => ({
      allyBans: [...prev.enemyBans],
      enemyBans: [...prev.allyBans],
      allyPicks: [...prev.enemyPicks],
      enemyPicks: [...prev.allyPicks],
    }))
    setToast('Sisi Tim ↔ Musuh ditukar.')
  }

  async function handleCopyDraft() {
    const nameOf = (slug) => heroesBySlug.get(slug)?.name || slug
    const allyPicks = draft.allyPicks.filter(Boolean).map(nameOf)
    const enemyPicks = draft.enemyPicks.filter(Boolean).map(nameOf)
    const allyBans = draft.allyBans.filter(Boolean).map(nameOf)
    const enemyBans = draft.enemyBans.filter(Boolean).map(nameOf)

    const build = getAdaptiveBuildAdvice({
      heroes,
      heroTags: meta?.heroTags || [],
      items: meta?.items || [],
      enemyPickSlugs: draft.enemyPicks,
    })

    const lines = [
      `Mobile Legends Plus (Patch ${meta?.patch?.id || '-'} · ${rankTier})`,
      `Tim   : ${allyPicks.join(', ') || '-'}`,
      `Musuh : ${enemyPicks.join(', ') || '-'}`,
    ]
    if (allyBans.length || enemyBans.length) {
      lines.push(`Ban   : [${allyBans.join(', ') || '-'}] vs [${enemyBans.join(', ') || '-'}]`)
    }
    if (build.flags.length > 0) {
      lines.push('Saran Build:')
      for (const f of build.flags.slice(0, 4)) {
        const itemNames = f.items.slice(0, 3).map((i) => i.name).join(', ')
        lines.push(`- ${f.title}${itemNames ? `: ${itemNames}` : ''}`)
      }
    }
    const plan = computeGameplan({
      allyPickSlugs: draft.allyPicks,
      enemyPickSlugs: draft.enemyPicks,
      heroes,
      heroTags: meta?.heroTags || [],
    })
    if (plan.ready && plan.tempo) {
      lines.push(`Gameplan: ${plan.tempo.badge} — ${plan.tempo.summary}`)
    }

    try {
      await navigator.clipboard.writeText(lines.join('\n'))
      setToast('Ringkasan draft disalin ke clipboard.')
    } catch {
      setToast('Gagal menyalin otomatis. Izinkan akses clipboard browser.')
    }
  }

  async function handleCopyShareLink() {
    const shareUrl = buildDraftShareUrl({ draft, rankTier })
    try {
      await navigator.clipboard.writeText(shareUrl)
      setToast('Tautan draft disalin! Bagikan ke teman mabar.')
    } catch {
      setToast('Gagal menyalin tautan otomatis. Izinkan akses clipboard.')
    }
  }

  function handleToggleSim() {
    setSimConfig((prev) => {
      if (prev.enabled) return { ...prev, enabled: false, paused: false }
      return { ...prev, enabled: true, paused: false }
    })
  }

  function handleChangeSimConfig(partial) {
    setSimConfig((prev) => ({ ...prev, ...partial, paused: false }))
  }

  function handleRestartSim() {
    setDraft(createEmptyDraft())
    setPickerTarget(null)
    const fmt = DRAFT_FORMATS[simConfig.formatId] || DRAFT_FORMATS.ranked
    setSimSecondsLeft(fmt.secondsPerTurn)
    setSimConfig((prev) => ({ ...prev, enabled: true, paused: false }))
    setToast('Simulasi draft dimulai ulang.')
  }

  function handleExitSim() {
    setSimConfig((prev) => ({ ...prev, enabled: false, paused: false }))
    setIsBotThinking(false)
  }

  function handleUpdateHistoryResult(id, result) {
    setDraftHistory((prev) => prev.map((e) => (e.id === id ? { ...e, result } : e)))
  }

  function handleDeleteHistoryEntry(id) {
    setDraftHistory((prev) => prev.filter((e) => e.id !== id))
  }

  const ROLE_DEFAULT_LANE = {
    Tank: 'Roam',
    Fighter: 'EXP Lane',
    Assassin: 'Jungle',
    Mage: 'Mid Lane',
    Marksman: 'Gold Lane',
    Support: 'Roam',
  }

  function handleTogglePoolHero(hero, activeRole) {
    const slug = hero?.slug
    if (!slug) return
    setHeroPool((prev) => {
      const existsAnywhere = STANDARD_LANES.some((lane) => (prev[lane] || []).includes(slug))
      if (existsAnywhere) {
        const next = { ...prev }
        for (const lane of STANDARD_LANES) {
          if ((next[lane] || []).includes(slug)) {
            next[lane] = next[lane].filter((s) => s !== slug)
          }
        }
        return next
      }

      const heroLanes = Array.isArray(hero.lanes) ? hero.lanes : []
      const matchedLane = heroLanes
        .map((l) => STANDARD_LANES.find((std) => std.toLowerCase() === String(l).trim().toLowerCase()))
        .find(Boolean)
      const targetLane =
        matchedLane ||
        ROLE_DEFAULT_LANE[activeRole] ||
        ROLE_DEFAULT_LANE[hero.roles?.[0]] ||
        'EXP Lane'

      return {
        ...prev,
        [targetLane]: [...new Set([...(prev[targetLane] || []), slug])],
      }
    })
  }

  return (
    <div className="min-h-dvh bg-[#0E1013] text-[#ECEEF2]">
      {/* Solid Tactical Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#262B36] bg-[#111318]">
        <div className="mx-auto flex h-12 w-full max-w-[1440px] items-center justify-between gap-3 px-3 sm:px-5 lg:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-[#E2B455]/60 bg-[#1C1810] text-[#E2B455]">
              <Shield className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="font-display truncate text-base font-bold uppercase tracking-wider text-white">
              Mobile Legends Plus
            </span>
            {meta?.patch?.id && (
              <span className="hidden text-[11px] font-medium text-[#9A9FA9] tabular-nums sm:inline">
                v{meta.patch.id} · {meta.patch.active_window}
              </span>
            )}
          </div>

          {/* Desktop Inline Tabs */}
          <nav aria-label="Navigasi utama" className="hidden h-full items-stretch sm:flex">
            {TABS.map((tab) => {
              const isActive = activeTab === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative inline-flex items-center px-3.5 text-xs font-semibold tracking-wide transition-colors ${
                    isActive ? 'text-[#ECEEF2]' : 'text-[#9A9FA9] hover:text-[#ECEEF2]'
                  }`}
                >
                  {tab.label}
                  {isActive && (
                    <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#E2B455]" aria-hidden="true" />
                  )}
                </button>
              )
            })}
          </nav>

          <div className="shrink-0">
            {meta?.patch && (
              <StatusBadge status={meta.patch.data_status} isOffline={dataSource === 'cache_offline'} />
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-[1440px] px-3 pb-20 pt-3 sm:px-5 sm:pb-10 lg:px-6 lg:pt-4">
        {isLoading && !meta ? (
          <div className="space-y-3" aria-busy="true" aria-label="Memuat data hero dan patch">
            <div className="flex items-center justify-between border-b border-[#262B36] pb-2.5">
              <div className="flex items-center gap-2">
                <div className="skeleton-box h-10 w-28 rounded" />
                <div className="skeleton-box h-10 w-24 rounded" />
              </div>
              <div className="flex items-center gap-1.5">
                <Loader2 className="h-4 w-4 animate-spin text-[#E2B455]" aria-hidden="true" />
                <span className="text-xs text-[#9A9FA9]">Memuat data...</span>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-[260px_minmax(0,1fr)_260px] xl:grid-cols-[290px_minmax(0,1fr)_290px]">
              <div className="hidden space-y-2 lg:block">
                {[0, 1, 2, 3, 4].map((i) => (
                  <div key={`sl-${i}`} className="skeleton-box h-[78px] rounded-md" />
                ))}
              </div>
              <div className="space-y-2 rounded-md border border-[#262B36] bg-[#15181E] p-3">
                <div className="skeleton-box h-9 w-full rounded" />
                {[0, 1, 2, 3, 4].map((i) => (
                  <div key={`sc-${i}`} className="skeleton-box h-14 w-full rounded" />
                ))}
              </div>
              <div className="hidden space-y-2 lg:block">
                {[0, 1, 2, 3, 4].map((i) => (
                  <div key={`sr-${i}`} className="skeleton-box h-[78px] rounded-md" />
                ))}
              </div>
            </div>
          </div>
        ) : error && !meta ? (
          <div className="mx-auto max-w-lg space-y-3 rounded-lg border border-[#562A32] bg-[#1D1316] p-5">
            <h1 className="font-display text-lg font-bold uppercase text-[#F08A95]">
              Belum Terhubung ke Supabase
            </h1>
            <p className="text-xs leading-relaxed text-[#ECEEF2]">{error}</p>
            <p className="text-xs leading-relaxed text-[#9A9FA9]">
              Salin <code className="rounded bg-[#0E1013] px-1 py-0.5">web/.env.example</code> ke <code className="rounded bg-[#0E1013] px-1 py-0.5">web/.env</code>, isi URL dan Publishable Key (<code className="rounded bg-[#0E1013] px-1 py-0.5">sb_publishable_...</code>), lalu muat ulang.
            </p>
            <button
              type="button"
              onClick={() => fetchMeta(true)}
              className="press-tactile min-h-10 rounded border border-[#E05263] bg-[#E05263]/15 px-4 text-xs font-semibold text-[#F08A95]"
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
                isFirstPick={isFirstPick}
                onToggleFirstPick={setIsFirstPick}
                onOpenSlot={setPickerTarget}
                onSelectHeroDetail={setDetailHero}
                onQuickPick={handleQuickPick}
                onQuickBan={handleQuickBan}
                onQuickFillSlot={handleQuickFillSlot}
                usedSlugs={usedSlugs}
                onSwapSides={handleSwapSides}
                onCopyDraft={handleCopyDraft}
                onCopyShareLink={handleCopyShareLink}
                onSaveDraft={handleSaveDraft}
                onUndoDraft={handleUndoDraft}
                canUndo={undoStack.length > 0}
                onResetDraft={() => commitDraft(createEmptyDraft())}
                activePatch={meta?.patch}
                simConfig={simConfig}
                simStep={simStep}
                simSecondsLeft={simSecondsLeft}
                isBotThinking={isBotThinking}
                onToggleSim={handleToggleSim}
                onChangeSimConfig={handleChangeSimConfig}
                onToggleSimPause={() => setSimConfig((prev) => ({ ...prev, paused: !prev.paused }))}
                onSkipSimTurn={() => applySimChoice(simStep)}
                onRestartSim={handleRestartSim}
                onExitSim={handleExitSim}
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
                heroPoolSlugs={heroPoolSlugs}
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

      {/* Toast (symmetric enter/exit transition) */}
      <div
        role="status"
        aria-live="polite"
        className={`toast-shell fixed bottom-18 left-1/2 z-50 rounded-md border border-[#4CC38A]/60 bg-[#15181E] px-3.5 py-2 text-xs font-medium text-[#ECEEF2] shadow-lg sm:bottom-6 ${
          toast ? 'toast-visible' : 'toast-hidden'
        }`}
      >
        {toastText}
      </div>

      {/* Solid Mobile Bottom Navigation */}
      <nav
        aria-label="Navigasi bawah mobile"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[#262B36] bg-[#111318] pb-safe sm:hidden"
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
                className={`relative flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${
                  isActive ? 'text-[#E2B455]' : 'text-[#9A9FA9]'
                }`}
              >
                {isActive && (
                  <span className="absolute inset-x-4 top-0 h-[2px] bg-[#E2B455]" aria-hidden="true" />
                )}
                <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            )
          })}
        </div>
      </nav>

      <HeroPickerModal
        isOpen={Boolean(pickerTarget)}
        slotLabel={pickerTarget?.label || ''}
        slotTone={pickerTarget?.tone || 'ally'}
        heroes={heroes}
        statsByHeroId={statsByHeroId}
        usedSlugs={usedSlugs}
        heroPoolSlugs={heroPoolSlugs}
        currentHeroSlug={currentPickerSlug}
        onSelect={handleSelectHero}
        onClearSlot={handleClearSlot}
        onClose={() => setPickerTarget(null)}
      />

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
