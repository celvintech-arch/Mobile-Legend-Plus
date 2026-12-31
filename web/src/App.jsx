import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Info, Loader2, Shield, Star, Swords, Trophy } from 'lucide-react'
import { ACTIVE_RANK_TIERS, loadMetaBundle, readLocalCache, STANDARD_LANES } from './lib/dataCache'
import { buildEffectiveStatsMap } from './lib/scoring'
import { createEmptyPool, loadHeroPool, saveHeroPool } from './lib/heroPool'
import {
  applyDraftOutcomePatch,
  createDraftHistoryEntry,
  loadDraftHistory,
  saveDraftHistory,
} from './lib/draftHistory'
import { buildDraftShareUrl, parseDraftFromSearch } from './lib/draftShare'
import { canUseNativeShare, copyTextSafe, shareOrCopyLink } from './lib/shareUtils'
import { decodeSquadInvite } from './lib/squadPlanner'
import { chooseBotHero, getBanLimitForRank, getNextSimStep, pickSampleDraft5v5 } from './lib/draftSimulator'
import { useModalFocusTrap } from './lib/useModalFocusTrap'
import { StatusBadge } from './components/StatusBadge'
import { DraftPage } from './pages/DraftPage'

const HeroDetailModal = lazy(() =>
  import('./components/HeroDetailModal').then((m) => ({ default: m.HeroDetailModal }))
)
const HeroPickerModal = lazy(() =>
  import('./components/HeroPickerModal').then((m) => ({ default: m.HeroPickerModal }))
)
const HeroPoolPage = lazy(() =>
  import('./pages/HeroPoolPage').then((m) => ({ default: m.HeroPoolPage }))
)
const InfoMetaPage = lazy(() =>
  import('./pages/InfoMetaPage').then((m) => ({ default: m.InfoMetaPage }))
)
const TierListPage = lazy(() =>
  import('./pages/TierListPage').then((m) => ({ default: m.TierListPage }))
)

import { ACTIVE_DRAFT_SESSION_KEY, PREFS_SESSION_KEY } from './lib/storageKeys'
const VALID_ACTIVE_RANK_IDS = new Set(ACTIVE_RANK_TIERS.map((t) => t.id))
const ROLE_DEFAULT_LANE = {
  Tank: 'Roam',
  Fighter: 'EXP Lane',
  Assassin: 'Jungle',
  Mage: 'Mid Lane',
  Marksman: 'Gold Lane',
  Support: 'Roam',
}

function loadUserPrefs() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { rankTier: 'all', isFirstPick: true, skipBans: false }
    }
    const raw = window.localStorage.getItem(PREFS_SESSION_KEY)
    if (!raw) return { rankTier: 'all', isFirstPick: true, skipBans: false }
    const parsed = JSON.parse(raw)
    return {
      rankTier: VALID_ACTIVE_RANK_IDS.has(parsed?.rankTier) ? parsed.rankTier : 'all',
      isFirstPick: typeof parsed?.isFirstPick === 'boolean' ? parsed.isFirstPick : true,
      skipBans: typeof parsed?.skipBans === 'boolean' ? parsed.skipBans : false,
    }
  } catch {
    return { rankTier: 'all', isFirstPick: true, skipBans: false }
  }
}

function createEmptyDraft() {
  return {
    allyBans: [null, null, null, null, null],
    enemyBans: [null, null, null, null, null],
    allyPicks: [null, null, null, null, null],
    enemyPicks: [null, null, null, null, null],
  }
}

function loadSessionDraft() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return createEmptyDraft()
    const raw = window.localStorage.getItem(ACTIVE_DRAFT_SESSION_KEY)
    if (!raw) return createEmptyDraft()
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return createEmptyDraft()
    const norm = (arr) =>
      Array.from({ length: 5 }, (_, i) => (typeof arr?.[i] === 'string' && arr[i] ? arr[i] : null))
    return {
      allyBans: norm(parsed.allyBans),
      enemyBans: norm(parsed.enemyBans),
      allyPicks: norm(parsed.allyPicks),
      enemyPicks: norm(parsed.enemyPicks),
    }
  } catch {
    return createEmptyDraft()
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
  const [poolSubTab, setPoolSubTab] = useState('heroes')
  const [bootData] = useState(() => ({
    cache: readLocalCache(),
    prefs: loadUserPrefs(),
  }))
  const [meta, setMeta] = useState(() => bootData.cache)
  const [dataSource, setDataSource] = useState(() =>
    bootData.cache ? 'cache_fresh' : 'none'
  )
  const [warning, setWarning] = useState(null)
  const [error, setError] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)

  const [rankTier, setRankTier] = useState(bootData.prefs.rankTier)
  const [isFirstPick, setIsFirstPick] = useState(bootData.prefs.isFirstPick)
  const [skipBans, setSkipBans] = useState(bootData.prefs.skipBans)
  const [draftState, setDraftState] = useState(() => ({
    present: loadSessionDraft(),
    past: [],
  }))
  const draft = draftState.present
  const draftUndoStack = draftState.past
  const setDraft = useCallback((updater) => {
    setDraftState((s) => {
      const next = typeof updater === 'function' ? updater(s.present) : updater
      if (next === s.present) return s
      return { present: next, past: s.past }
    })
  }, [])
  const [pickerTarget, setPickerTarget] = useState(null)
  const [detailHero, setDetailHero] = useState(null)
  const [detailHeroHistory, setDetailHeroHistory] = useState([])
  const [swUpdateWaiting, setSwUpdateWaiting] = useState(null)
  const [toastState, setToastState] = useState({ visible: false, text: '', action: null })
  const toastTimerRef = useRef(null)
  const toast = toastState.visible
  const toastText = toastState.text
  const toastAction = toastState.action
  const setToast = useCallback((payload) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    if (!payload) {
      setToastState((prev) => ({ ...prev, visible: false }))
      return
    }
    const text = typeof payload === 'string' ? payload : payload.text || ''
    const action = typeof payload === 'string' ? null : payload.action || null
    setToastState({ visible: true, text, action })
    toastTimerRef.current = setTimeout(() => {
      setToastState((prev) => ({ ...prev, visible: false }))
    }, 3200)
  }, [])
  useEffect(() => () => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
  }, [])
  const [manualShareUrl, setManualShareUrl] = useState(null)
  const manualShareDialogRef = useRef(null)
  const [heroPool, setHeroPool] = useState(() => loadHeroPool())
  const [draftHistory, setDraftHistory] = useState(() => loadDraftHistory())
  const [pendingSquadInvite, setPendingSquadInvite] = useState(null)
  const [simConfig, setSimConfig] = useState({
    enabled: false,
    formatId: 'ranked',
    playerSide: 'ally',
    paused: false,
  })
  const hydratedFromUrlRef = useRef(false)
  const fetchRequestIdRef = useRef(0)
  const draftRef = useRef(draft)
  useEffect(() => {
    draftRef.current = draft
  }, [draft])

  useModalFocusTrap(Boolean(manualShareUrl), manualShareDialogRef, () => setManualShareUrl(null))

  const fetchMeta = useCallback(async (forceRefresh = false) => {
    const reqId = ++fetchRequestIdRef.current
    if (forceRefresh) setIsRefreshing(true)
    else setIsLoading(true)

    const result = await loadMetaBundle({ forceRefresh })
    if (reqId !== fetchRequestIdRef.current) return
    if (result.data) setMeta(result.data)
    setDataSource(result.source)
    setWarning(result.warning)
    setError(result.error)
    setIsLoading(false)
    setIsRefreshing(false)
  }, [])

  useEffect(() => {
    const reqId = ++fetchRequestIdRef.current
    loadMetaBundle({ forceRefresh: false }).then((result) => {
      if (reqId !== fetchRequestIdRef.current) return
      if (result.data) setMeta(result.data)
      setDataSource(result.source)
      setWarning(result.warning)
      setError(result.error)
      setIsLoading(false)
      setIsRefreshing(false)
    })
  }, [])

  useEffect(() => {
    saveHeroPool(heroPool)
  }, [heroPool])

  useEffect(() => {
    saveDraftHistory(draftHistory)
  }, [draftHistory])

  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(ACTIVE_DRAFT_SESSION_KEY, JSON.stringify(draft))
      }
    } catch {
      // Abaikan bila localStorage dibatasi
    }
  }, [draft])

  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(
          PREFS_SESSION_KEY,
          JSON.stringify({ rankTier, isFirstPick, skipBans })
        )
      }
    } catch {
      // Abaikan bila localStorage dibatasi
    }
  }, [rankTier, isFirstPick, skipBans])

  useEffect(() => {
    if (typeof window === 'undefined') return undefined
    const onSwUpdate = (event) => {
      if (event?.detail?.registration) {
        setSwUpdateWaiting(event.detail.registration)
      }
    }
    window.addEventListener('mlplus-sw-update', onSwUpdate)
    return () => window.removeEventListener('mlplus-sw-update', onSwUpdate)
  }, [])

  function openDetailHero(hero, { pushHistory = false } = {}) {
    if (!hero) {
      setDetailHero(null)
      setDetailHeroHistory([])
      return
    }
    if (pushHistory && detailHero && detailHero.id !== hero.id) {
      setDetailHeroHistory((prev) => [...prev.slice(-14), detailHero])
    } else if (!pushHistory) {
      setDetailHeroHistory([])
    }
    setDetailHero(hero)
  }

  function handleDetailBack() {
    if (detailHeroHistory.length === 0) return
    const prev = detailHeroHistory[detailHeroHistory.length - 1]
    setDetailHeroHistory((stack) => stack.slice(0, -1))
    setDetailHero(prev)
  }

  function handleApplySwUpdate() {
    const waiting = swUpdateWaiting?.waiting
    if (!waiting) {
      window.location.reload()
      return
    }
    navigator.serviceWorker?.addEventListener(
      'controllerchange',
      () => window.location.reload(),
      { once: true }
    )
    waiting.postMessage({ type: 'SKIP_WAITING' })
  }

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

  // Muat draft dari tautan URL (?ap=...&ep=...&ab=...&eb=...&rt=...) atau undangan squad (?sq=...)
  useEffect(() => {
    if (hydratedFromUrlRef.current || heroesBySlug.size === 0) return
    hydratedFromUrlRef.current = true
    if (typeof window === 'undefined' || !window.location.search) return

    const params = new URLSearchParams(window.location.search)
    const sqParam = params.get('sq')
    if (sqParam) {
      const validSlugs = new Set(heroesBySlug.keys())
      const decodedFriend = decodeSquadInvite(sqParam, validSlugs)
      params.delete('sq')
      const nextQuery = params.toString()
      const cleanUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}${window.location.hash || ''}`
      window.history.replaceState({}, '', cleanUrl)
      queueMicrotask(() => {
        if (decodedFriend) {
          setPendingSquadInvite({ member: decodedFriend, rawCode: sqParam, nonce: Date.now() })
          setActiveTab('pool')
          setPoolSubTab('mabar')
          setToast(`Undangan squad dari ${decodedFriend.name} dibuka.`)
        } else {
          setToast('Tautan undangan squad tidak valid.')
        }
      })
      if (!params.toString()) return
    }

    const parsed = parseDraftFromSearch(`?${params.toString()}`, heroesBySlug)
    if (!parsed) return
    queueMicrotask(() => {
      setDraft(parsed.draft)
      if (parsed.rankTier) setRankTier(parsed.rankTier)
      setToast('Draft dari tautan berhasil dimuat.')
    })
  }, [heroesBySlug, setDraft, setToast])

  const simStep = useMemo(() => {
    if (!simConfig.enabled) return null
    return getNextSimStep(simConfig.formatId, draft, rankTier, isFirstPick)
  }, [simConfig.enabled, simConfig.formatId, draft, rankTier, isFirstPick])

  const applySimChoice = useCallback(
    (step) => {
      if (!step || heroes.length === 0) return
      const slug = chooseBotHero({
        step,
        draft: draftRef.current,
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
    [heroes, meta, rankTier, heroPool, setDraft]
  )

  const handleSimTimeout = useCallback(
    (step) => {
      if (!step) return
      applySimChoice(step)
      setToast(`Waktu habis — otomatis memilih untuk ${step.label}.`)
    },
    [applySimChoice, setToast]
  )

  const isBotThinking = Boolean(
    simConfig.enabled &&
    simStep &&
    !simConfig.paused &&
    simConfig.playerSide !== 'both' &&
    simStep.side !== simConfig.playerSide
  )

  // Jalankan langkah Bot otomatis setelah jeda singkat
  useEffect(() => {
    if (!isBotThinking || !simStep) return undefined
    const timer = setTimeout(() => {
      applySimChoice(simStep)
    }, 850)
    return () => clearTimeout(timer)
  }, [isBotThinking, simStep, applySimChoice])

  const statsByHeroId = useMemo(
    () =>
      buildEffectiveStatsMap(meta?.heroStats || [], rankTier, meta?.patch?.active_window || '7d', {
        releaseDate: meta?.patch?.release_date || null,
      }),
    [meta, rankTier]
  )

  const usedSlugs = useMemo(() => {
    const set = new Set()
    for (const group of ['allyBans', 'enemyBans', 'allyPicks', 'enemyPicks']) {
      for (const slug of draft[group]) {
        if (slug) set.add(slug)
      }
    }
    return set
  }, [draft])

  const pickerUsedSlugs = useMemo(() => {
    if (!pickerTarget) return usedSlugs
    const set = new Set()
    const isBan = pickerTarget.group === 'allyBans' || pickerTarget.group === 'enemyBans'
    const groups = isBan
      ? [pickerTarget.group, 'allyPicks', 'enemyPicks']
      : ['allyBans', 'enemyBans', 'allyPicks', 'enemyPicks']
    for (const group of groups) {
      for (const slug of draft[group]) {
        if (slug) set.add(slug)
      }
    }
    return set
  }, [draft, pickerTarget, usedSlugs])

  const allyBanBlockedSlugs = useMemo(() => {
    const set = new Set()
    for (const group of ['allyBans', 'allyPicks', 'enemyPicks']) {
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

  function commitDraftMutation(updater) {
    setDraftState((s) => {
      const next = typeof updater === 'function' ? updater(s.present) : updater
      if (next === s.present) return s
      return {
        present: next,
        past: [...s.past.slice(-29), s.present],
      }
    })
  }

  function handleUndoDraft() {
    setDraftState((s) => {
      if (s.past.length === 0) return s
      return {
        present: s.past[s.past.length - 1],
        past: s.past.slice(0, -1),
      }
    })
  }

  function handleSelectHero(slug) {
    if (!pickerTarget) return
    commitDraftMutation((prev) => {
      const group = pickerTarget.group
      const isBan = group === 'allyBans' || group === 'enemyBans'
      const blockedGroups = isBan
        ? [group, 'allyPicks', 'enemyPicks']
        : ['allyBans', 'enemyBans', 'allyPicks', 'enemyPicks']
      const currentInSlot = prev[group]?.[pickerTarget.index]
      if (slug !== currentInSlot) {
        const isBlocked = blockedGroups.some((g) => prev[g]?.includes(slug))
        if (isBlocked) return prev
      }
      const nextList = [...prev[group]]
      nextList[pickerTarget.index] = slug
      return { ...prev, [group]: nextList }
    })
    setPickerTarget(null)
  }

  function handleClearSlot() {
    if (!pickerTarget) return
    commitDraftMutation((prev) => {
      const nextList = [...prev[pickerTarget.group]]
      nextList[pickerTarget.index] = null
      return { ...prev, [pickerTarget.group]: nextList }
    })
    setPickerTarget(null)
  }

  function handleQuickPick(slug) {
    commitDraftMutation((prev) => {
      const emptyIdx = prev.allyPicks.findIndex((s) => !s)
      if (emptyIdx === -1) return prev
      const nextList = [...prev.allyPicks]
      nextList[emptyIdx] = slug
      return { ...prev, allyPicks: nextList }
    })
  }

  function handleQuickBan(slug) {
    const limit = getBanLimitForRank(rankTier)
    commitDraftMutation((prev) => {
      // Boleh double-ban lintas tim (allyBans vs enemyBans), tapi cegah duplikat di tim sendiri atau hero yg sudah di-pick
      if (
        prev.allyBans.includes(slug) ||
        prev.allyPicks.includes(slug) ||
        prev.enemyPicks.includes(slug)
      ) {
        return prev
      }
      const emptyIdx = prev.allyBans.slice(0, limit).findIndex((s) => !s)
      if (emptyIdx === -1) return prev
      const nextList = [...prev.allyBans]
      nextList[emptyIdx] = slug
      return { ...prev, allyBans: nextList }
    })
  }

  function handleQuickFillSlot(group, slug, explicitIndex = null) {
    const isBan = group === 'allyBans' || group === 'enemyBans'
    const limit = isBan ? getBanLimitForRank(rankTier) : 5
    commitDraftMutation((prev) => {
      const list = prev[group]
      if (!Array.isArray(list)) return prev
      const blockedGroups = isBan
        ? [group, 'allyPicks', 'enemyPicks']
        : ['allyBans', 'enemyBans', 'allyPicks', 'enemyPicks']
      if (blockedGroups.some((g) => prev[g]?.includes(slug))) return prev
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

  function handleQuickClearSlot(group, index) {
    commitDraftMutation((prev) => {
      const list = prev[group]
      if (!Array.isArray(list) || index < 0 || index >= list.length) return prev
      const nextList = [...list]
      nextList[index] = null
      return { ...prev, [group]: nextList }
    })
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
    commitDraftMutation(createEmptyDraft())
    setPickerTarget(null)
    setSimConfig((prev) => ({ ...prev, enabled: true, paused: false }))
    setToast('Simulasi draft dimulai ulang.')
  }

  function handleExitSim() {
    setSimConfig((prev) => ({ ...prev, enabled: false, paused: false }))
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

  function handleToggleHeroLane(hero, lane) {
    const slug = hero?.slug
    if (!slug || !lane) return
    setHeroPool((prev) => {
      const current = Array.isArray(prev[lane]) ? prev[lane] : []
      const exists = current.includes(slug)
      return {
        ...prev,
        [lane]: exists ? current.filter((s) => s !== slug) : [...new Set([...current, slug])],
      }
    })
  }

  function handleLoadSampleDraft() {
    if (heroes.length === 0) return
    const sample = pickSampleDraft5v5({
      heroes,
      heroStats: meta?.heroStats || [],
      rankTier,
      activeWindow: meta?.patch?.active_window || null,
    })
    commitDraftMutation(sample)
    setSimConfig((prev) => ({ ...prev, enabled: false, paused: false }))
    setToast('Contoh draft 5v5 dimuat — cek Gameplan, Build & Duel!')
  }

  async function handleShareDraft() {
    const url = buildDraftShareUrl({ draft, rankTier })
    const result = await shareOrCopyLink({
      title: 'Mobile Legends Plus — Draft 5v5',
      text: 'Cek komposisi & prediksi draft MLBB ini:',
      url,
    })
    if (result.status === 'shared') {
      setManualShareUrl(null)
      setToast('Draft dibagikan!')
    } else if (result.status === 'copied') {
      setManualShareUrl(null)
      setToast('Tautan draft disalin ke clipboard!')
    } else if (result.status === 'manual') {
      setManualShareUrl(url)
      setToast(null)
    }
  }

  async function handleManualCopyShareUrl() {
    if (!manualShareUrl) return
    const ok = await copyTextSafe(manualShareUrl)
    if (ok) {
      setManualShareUrl(null)
      setToast('Tautan draft disalin ke clipboard!')
    }
  }

  function handleSaveDraft(predictedWinPct = null) {
    const entry = createDraftHistoryEntry({
      draft,
      rankTier,
      patchId: meta?.patch?.id || '-',
      predictedWinPct,
    })
    const keyOf = (a, e, rt) => `${rt}|${(a || []).join(',')}|${(e || []).join(',')}`
    const nextKey = keyOf(entry.allyPicks, entry.enemyPicks, entry.rankTier)
    const latest = draftHistory[0]
    if (
      latest &&
      latest.outcome === null &&
      keyOf(latest.allyPicks, latest.enemyPicks, latest.rankTier) === nextKey
    ) {
      setToast({
        text: 'Draft ini sudah tersimpan — catat W/L di tab Pool.',
        action: {
          label: 'Buka Riwayat',
          onClick: () => {
            setActiveTab('pool')
            setPoolSubTab('riwayat')
            setToast(null)
          },
        },
      })
      return
    }
    setDraftHistory((prev) => [entry, ...prev].slice(0, 50))
    setToast({
      text: 'Draft disimpan — catat W/L di tab Pool.',
      action: {
        label: 'Buka Riwayat',
        onClick: () => {
          setActiveTab('pool')
          setPoolSubTab('riwayat')
          setToast(null)
        },
      },
    })
  }

  function handleUpdateOutcome(id, patch) {
    setDraftHistory((prev) => applyDraftOutcomePatch(prev, id, patch))
  }

  function handleDeleteHistoryEntry(id) {
    setDraftHistory((prev) => prev.filter((e) => e.id !== id))
  }

  function handleAddHistoryEntry(entry) {
    if (!entry) return
    setDraftHistory((prev) => [entry, ...prev].slice(0, 50))
    setToast('Hasil scan disimpan ke Statistik Saya.')
  }

  function handleLoadSquadToDraft(allySlugs = []) {
    const padded = [null, null, null, null, null]
    const squadSet = new Set()
    let idx = 0
    for (const s of allySlugs) {
      if (!s || squadSet.has(s) || !heroesBySlug.has(s) || idx >= 5) continue
      padded[idx] = s
      squadSet.add(s)
      idx += 1
    }
    let clearedConflicts = 0
    const stripConflicts = (arr = []) =>
      arr.map((slug) => {
        if (slug && squadSet.has(slug)) {
          clearedConflicts += 1
          return null
        }
        return slug
      })
    commitDraftMutation({
      allyPicks: padded,
      enemyPicks: stripConflicts(draft.enemyPicks),
      allyBans: stripConflicts(draft.allyBans),
      enemyBans: stripConflicts(draft.enemyBans),
    })
    setActiveTab('draft')
    setToast(
      clearedConflicts > 0
        ? `Kombo Squad dimuat (${clearedConflicts} slot konflik dibersihkan).`
        : 'Kombo Squad dimuat ke Draft 5v5!'
    )
  }

  return (
    <div className="min-h-dvh bg-[#0E1013] text-[#ECEEF2]">
      {/* Esports Broadcast Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-[#101319]/92 backdrop-blur-md">
        <div
          aria-hidden="true"
          className="h-[2px] w-full bg-gradient-to-r from-[#4D93F6]/65 via-[#E2B455]/85 to-[#E05263]/65"
        />
        <div className="mx-auto flex h-14 w-full max-w-[1440px] items-center justify-between gap-3 px-3 sm:px-5 lg:px-6">
          {/* Brand Logo */}
          <button
            type="button"
            onClick={() => setActiveTab('draft')}
            className="press-tactile flex min-w-0 items-center gap-2.5 text-left focus:outline-none"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#2B2212] to-[#14110B] text-[#E2B455] ring-1 ring-[#E2B455]/50 shadow-sm">
              <Shield className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="font-display block truncate text-[17px] font-bold uppercase leading-none tracking-wider text-white">
                Mobile Legends <span className="text-[#E2B455]">Plus</span>
              </span>
              <span className="mt-0.5 hidden text-[9px] font-semibold uppercase tracking-[0.16em] text-[#6F7685] sm:block">
                Draft &amp; Strategy Companion
              </span>
            </span>
          </button>

          {/* Desktop Segmented Pill Navigation */}
          <nav
            aria-label="Navigasi utama"
            className="hidden items-center gap-0.5 rounded-lg bg-[#090B0E] p-1 ring-1 ring-white/[0.06] sm:flex"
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
                  className={`press-tactile inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-semibold tracking-wide transition-colors ${
                    isActive
                      ? 'bg-[#1B2029] text-white shadow-sm ring-1 ring-[#E2B455]/45'
                      : 'text-[#8F96A3] hover:bg-white/[0.04] hover:text-[#ECEEF2]'
                  }`}
                >
                  <Icon
                    className={`h-3.5 w-3.5 ${isActive ? 'text-[#E2B455]' : 'text-[#6D7484]'}`}
                    aria-hidden="true"
                  />
                  <span>{tab.label}</span>
                  {tab.id === 'pool' && heroPoolSlugs.size > 0 && (
                    <span className="rounded bg-[#E2B455]/18 px-1.5 py-px text-[10px] font-bold leading-none text-[#F1D28A] tabular-nums">
                      {heroPoolSlugs.size}
                    </span>
                  )}
                </button>
              )
            })}
          </nav>

          {/* Right Status Cluster */}
          <div className="flex shrink-0 items-center gap-2">
            {meta?.patch?.id && (
              <span className="hidden items-center gap-1.5 rounded-md bg-[#171B22] px-2.5 py-1 text-[11px] font-semibold text-[#A5ACB8] ring-1 ring-white/[0.06] tabular-nums md:inline-flex">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#6D7484]">Patch</span>
                <span className="text-[#ECEEF2]">{meta.patch.id}</span>
              </span>
            )}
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
                skipBans={skipBans}
                onToggleSkipBans={setSkipBans}
                onOpenSlot={setPickerTarget}
                onSelectHeroDetail={(hero) => openDetailHero(hero)}
                onQuickPick={handleQuickPick}
                onQuickBan={handleQuickBan}
                onQuickFillSlot={handleQuickFillSlot}
                onQuickClearSlot={handleQuickClearSlot}
                onUndoDraft={handleUndoDraft}
                canUndo={draftUndoStack.length > 0}
                onLoadSampleDraft={handleLoadSampleDraft}
                onShareDraft={handleShareDraft}
                onNotify={(msg) => setToast(msg)}
                usedSlugs={usedSlugs}
                onResetDraft={() => commitDraftMutation(createEmptyDraft())}
                onSaveDraft={handleSaveDraft}
                activePatch={meta?.patch}
                simConfig={simConfig}
                simStep={simStep}
                isBotThinking={isBotThinking}
                onToggleSim={handleToggleSim}
                onChangeSimConfig={handleChangeSimConfig}
                onToggleSimPause={() => setSimConfig((prev) => ({ ...prev, paused: !prev.paused }))}
                onSkipSimTurn={() => applySimChoice(simStep)}
                onSimTimeout={handleSimTimeout}
                onRestartSim={handleRestartSim}
                onExitSim={handleExitSim}
              />
            )}

            {activeTab === 'tier' && (
              <Suspense
                fallback={
                  <div className="flex min-h-[40dvh] items-center justify-center text-xs text-[#9A9FA9]">
                    <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#E2B455]" aria-hidden="true" />
                    Memuat Tier List...
                  </div>
                }
              >
                <TierListPage
                  heroes={heroes}
                  heroesById={heroesById}
                  heroStats={meta?.heroStats || []}
                  heroTags={meta?.heroTags || []}
                  heroMatchups={meta?.heroMatchups || []}
                  items={meta?.items || []}
                  statsByHeroId={statsByHeroId}
                  heroPoolSlugs={heroPoolSlugs}
                  rankTier={rankTier}
                  activeWindow={meta?.patch?.active_window || null}
                  onRankTierChange={setRankTier}
                  onSelectHeroDetail={(hero) => openDetailHero(hero)}
                  onTogglePoolHero={handleTogglePoolHero}
                />
              </Suspense>
            )}

            {activeTab === 'pool' && (
              <Suspense
                fallback={
                  <div className="flex min-h-[40dvh] items-center justify-center text-xs text-[#9A9FA9]">
                    <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#E2B455]" aria-hidden="true" />
                    Memuat Hero Pool &amp; Squad...
                  </div>
                }
              >
                <HeroPoolPage
                  heroes={heroes}
                  heroPool={heroPool}
                  heroPoolSlugs={heroPoolSlugs}
                  onToggleHero={handleTogglePoolHero}
                  onToggleHeroLane={handleToggleHeroLane}
                  onReplacePool={setHeroPool}
                  onClearPool={() => setHeroPool(createEmptyPool())}
                  heroStats={meta?.heroStats || []}
                  heroTags={meta?.heroTags || []}
                  heroMatchups={meta?.heroMatchups || []}
                  rankTier={rankTier}
                  patchId={meta?.patch?.id || '-'}
                  onLoadSquadToDraft={handleLoadSquadToDraft}
                  pendingSquadInvite={pendingSquadInvite}
                  onConsumeSquadInvite={() => setPendingSquadInvite(null)}
                  draftHistory={draftHistory}
                  onAddHistoryEntry={handleAddHistoryEntry}
                  onUpdateOutcome={handleUpdateOutcome}
                  onReplaceHistory={setDraftHistory}
                  onDeleteHistoryEntry={handleDeleteHistoryEntry}
                  activeSubTab={poolSubTab}
                  onSubTabChange={setPoolSubTab}
                />
              </Suspense>
            )}

            {activeTab === 'info' && (
              <Suspense
                fallback={
                  <div className="flex min-h-[40dvh] items-center justify-center text-xs text-[#9A9FA9]">
                    <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#E2B455]" aria-hidden="true" />
                    Memuat Info Meta...
                  </div>
                }
              >
                <InfoMetaPage
                  meta={meta}
                  dataSource={dataSource}
                  warning={warning}
                  isRefreshing={isRefreshing}
                  onRefresh={() => fetchMeta(true)}
                  heroPool={heroPool}
                  draftHistory={draftHistory}
                  onReplacePool={setHeroPool}
                  onReplaceHistory={setDraftHistory}
                />
              </Suspense>
            )}
          </>
        )}
      </main>

      {/* Kotak salin manual bila clipboard & native share dibatasi browser/WebView */}
      {manualShareUrl && (
        <div
          ref={manualShareDialogRef}
          role="dialog"
          aria-modal="true"
          aria-label="Salin tautan draft"
          className="fixed inset-x-3 bottom-20 z-50 mx-auto max-w-lg rounded-lg border border-[#E2B455]/70 bg-[#15181E] p-3 shadow-2xl sm:bottom-6"
        >
          <div className="mb-2 flex items-center justify-between gap-2 text-xs font-semibold text-[#F1D28A]">
            <span>Salin tautan draft</span>
            <button
              type="button"
              onClick={() => setManualShareUrl(null)}
              className="text-[#9A9FA9] hover:text-white"
            >
              Tutup
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              readOnly
              value={manualShareUrl}
              onFocus={(e) => e.target.select()}
              aria-label="URL tautan draft"
              className="min-w-0 flex-1 rounded border border-[#2F3644] bg-[#0E1013] px-2.5 py-2 font-mono text-[11px] text-[#ECEEF2]"
            />
            <button
              type="button"
              onClick={handleManualCopyShareUrl}
              className="press-tactile shrink-0 rounded bg-[#E2B455] px-3 py-2 text-[11px] font-bold text-[#0E1013]"
            >
              Salin
            </button>
            {canUseNativeShare() && (
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.share({
                      title: 'Mobile Legends Plus — Draft 5v5',
                      text: 'Cek komposisi & prediksi draft MLBB ini:',
                      url: manualShareUrl,
                    })
                    setManualShareUrl(null)
                  } catch {
                    // Abaikan bila dibatalkan
                  }
                }}
                className="press-tactile shrink-0 rounded border border-[#4D93F6] bg-[#4D93F6]/18 px-2.5 py-2 text-[11px] font-semibold text-[#9CC0F8]"
              >
                Bagikan
              </button>
            )}
          </div>
        </div>
      )}

      {/* Banner pembaruan versi aplikasi (Service Worker waiting) */}
      {swUpdateWaiting && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-x-3 bottom-20 z-50 mx-auto flex max-w-md items-center justify-between gap-2.5 rounded-lg border border-[#4D93F6]/70 bg-[#131C2B] px-3.5 py-2.5 text-xs text-[#DCEBFF] shadow-2xl sm:bottom-6 sm:right-6 sm:left-auto"
        >
          <span>Versi baru ML Plus tersedia.</span>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={handleApplySwUpdate}
              className="press-tactile rounded bg-[#4D93F6] px-2.5 py-1 text-[11px] font-bold text-[#0B111B]"
            >
              Muat Ulang
            </button>
            <button
              type="button"
              onClick={() => setSwUpdateWaiting(null)}
              className="text-[11px] text-[#9A9FA9] hover:text-white"
            >
              Nanti
            </button>
          </div>
        </div>
      )}

      {/* Toast (symmetric enter/exit transition) */}
      <div
        role="status"
        aria-live="polite"
        className={`toast-shell fixed bottom-18 left-1/2 z-50 flex items-center gap-2.5 rounded-md border border-[#4CC38A]/60 bg-[#15181E] px-3.5 py-2 text-xs font-medium text-[#ECEEF2] shadow-lg sm:bottom-6 ${
          toast ? 'toast-visible' : 'toast-hidden'
        }`}
      >
        <span>{toastText}</span>
        {toastAction && (
          <button
            type="button"
            onClick={toastAction.onClick}
            className="shrink-0 rounded bg-[#E2B455]/20 px-2 py-0.5 text-[11px] font-bold text-[#F1D28A] hover:bg-[#E2B455] hover:text-[#0E1013]"
          >
            {toastAction.label}
          </button>
        )}
      </div>

      {/* Frosted Mobile Bottom Navigation */}
      <nav
        aria-label="Navigasi bawah mobile"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.08] bg-[#101319]/95 pb-safe backdrop-blur-md sm:hidden"
      >
        <div className="grid grid-cols-4 px-1 pt-1">
          {TABS.map((tab) => {
            const Icon = tab.icon
            const isActive = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`press-tactile flex min-h-13 flex-col items-center justify-center gap-0.5 rounded-lg text-[10px] font-semibold tracking-wide transition-colors ${
                  isActive ? 'text-[#F1D28A]' : 'text-[#8F96A3]'
                }`}
              >
                <span
                  className={`relative flex h-7 w-11 items-center justify-center rounded-full transition-colors ${
                    isActive ? 'bg-[#E2B455]/18' : ''
                  }`}
                >
                  <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                  {tab.id === 'pool' && heroPoolSlugs.size > 0 && (
                    <span className="absolute -right-0.5 -top-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-[#E2B455] px-1 text-[8px] font-bold leading-none text-[#0E1013] tabular-nums">
                      {heroPoolSlugs.size}
                    </span>
                  )}
                </span>
                <span>{tab.label}</span>
              </button>
            )
          })}
        </div>
      </nav>

      {pickerTarget && (
        <Suspense fallback={null}>
          <HeroPickerModal
            isOpen
            slotLabel={pickerTarget?.label || ''}
            slotTone={pickerTarget?.tone || 'ally'}
            heroes={heroes}
            statsByHeroId={statsByHeroId}
            usedSlugs={pickerUsedSlugs}
            heroPoolSlugs={heroPoolSlugs}
            currentHeroSlug={currentPickerSlug}
            onSelect={handleSelectHero}
            onClearSlot={handleClearSlot}
            onClose={() => setPickerTarget(null)}
          />
        </Suspense>
      )}

      {detailHero && (
        <Suspense fallback={null}>
          <HeroDetailModal
            hero={detailHero}
            stat={detailHero ? statsByHeroId.get(detailHero.id) : null}
            statsByHeroId={statsByHeroId}
            heroesById={heroesById}
            heroTags={meta?.heroTags || []}
            heroStats={meta?.heroStats || []}
            heroMatchups={meta?.heroMatchups || []}
            items={meta?.items || []}
            rankTier={rankTier}
            activeWindow={meta?.patch?.active_window || null}
            releaseDate={meta?.patch?.release_date || null}
            inPool={Boolean(detailHero && heroPoolSlugs.has(detailHero.slug))}
            canQuickPick={Boolean(
              activeTab === 'draft' &&
              detailHero &&
              !usedSlugs.has(detailHero.slug) &&
              draft.allyPicks.some((s) => !s)
            )}
            canQuickBan={Boolean(
              activeTab === 'draft' &&
              detailHero &&
              !allyBanBlockedSlugs.has(detailHero.slug) &&
              draft.allyBans.slice(0, getBanLimitForRank(rankTier)).some((s) => !s)
            )}
            previousHero={detailHeroHistory[detailHeroHistory.length - 1] || null}
            onBack={handleDetailBack}
            onSelectHero={(hero) => openDetailHero(hero, { pushHistory: true })}
            onTogglePool={handleTogglePoolHero}
            onQuickPick={handleQuickPick}
            onQuickBan={handleQuickBan}
            onClose={() => openDetailHero(null)}
          />
        </Suspense>
      )}
    </div>
  )
}
