import { useEffect, useMemo, useState } from 'react'
import { Ban, BookmarkPlus, ImageDown, Plus, Share2, Star, X } from 'lucide-react'
import { getBanLimitForRank, getNextDraftTurn } from '../lib/draftSimulator'
import { computeTeamPowerCurve } from '../lib/powerCurve'
import { computeDraftPrediction } from '../lib/scoring'
import { useWakeLock } from '../lib/useWakeLock'
import { DraftSimulatorBar } from '../components/DraftSimulatorBar'
import { HeroAvatar } from '../components/HeroAvatar'
import { LaneIcon } from '../components/LaneIcon'
import { QuickDraftBar } from '../components/QuickDraftBar'
import { RecommendationPanel } from '../components/RecommendationPanel'
import { TeamPowerMeter } from '../components/TeamPowerMeter'

function BanSlot({ slotIndex, side, hero, isNext, onClick, onClear }) {
  const sideLabel = side === 'ally' ? 'Tim' : 'Musuh'
  return (
    <div className="group relative">
      <button
        type="button"
        onClick={onClick}
        aria-label={`Ban ${sideLabel} ${slotIndex + 1}${hero ? `: ${hero.name}` : ' (kosong)'}`}
        className={`press-tactile relative flex h-11 w-full items-center justify-center overflow-hidden rounded border ${
          hero
            ? 'lock-flash-ban border-[#614C24] bg-[#1C1812]'
            : isNext
              ? 'anim-turn-pulse border-[#E2B455] bg-[#241E12] text-[#E2B455]'
              : 'border-[#252A34] bg-[#12141A] text-[#5C6372] hover:border-[#3E4656]'
        }`}
      >
        {hero ? (
          <span key={hero.slug} className="anim-lock-in relative h-full w-full">
            <HeroAvatar hero={hero} size="sm" className="h-full w-full rounded-none border-0 opacity-60 grayscale-[65%]" />
            <span className="absolute inset-0 flex items-center justify-center bg-black/35" aria-hidden="true">
              <Ban className="h-3.5 w-3.5 text-[#E2B455]" />
            </span>
          </span>
        ) : (
          <span className="font-display text-[11px] font-bold tracking-wider tabular-nums">
            B{slotIndex + 1}
          </span>
        )}
      </button>
      {hero && onClear && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onClear()
          }}
          aria-label={`Hapus ban ${hero.name}`}
          className="absolute -right-1 -top-1 z-20 flex h-5 w-5 items-center justify-center rounded-full border border-[#3E4656] bg-[#111318] text-[#C4CAD4] opacity-90 transition-opacity hover:border-[#E05263] hover:text-[#F4A6AF] lg:opacity-0 lg:group-hover:opacity-100 lg:focus:opacity-100"
        >
          <X className="h-3 w-3" aria-hidden="true" />
        </button>
      )}
    </div>
  )
}

function CinematicPickSlot({ index, side, hero, stat, isPoolHero, isNext, onClick, onClear }) {
  const isAlly = side === 'ally'
  const sideLabel = isAlly ? 'Tim' : 'Musuh'
  const lane = hero?.lanes?.[0] || ''

  const borderClass = hero
    ? isAlly
      ? 'lock-flash-ally border-[#3360A8]'
      : 'lock-flash-enemy border-[#9E3644]'
    : isNext
      ? isAlly
        ? 'anim-turn-pulse border-[#4D93F6] bg-[#131C2B]'
        : 'anim-turn-pulse border-[#E05263] bg-[#241317]'
      : 'border-[#252A34] bg-[#12141A] hover:border-[#3D4555]'

  return (
    <div className="group relative">
      <button
        type="button"
        onClick={onClick}
        aria-label={`Pick ${sideLabel} ${index + 1}${hero ? `: ${hero.name}` : ' (kosong)'}`}
        className={`press-tactile relative flex h-[44px] w-full items-center overflow-hidden rounded-md border lg:h-[78px] ${
          isAlly ? 'text-left' : 'flex-row-reverse text-right'
        } ${borderClass}`}
      >
        {hero?.icon_url && (
          <img
            src={hero.icon_url}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover opacity-28 blur-md"
          />
        )}
        {hero && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 ${
              isAlly
                ? 'bg-gradient-to-r from-[#0F1B2E]/95 via-[#111722]/75 to-transparent'
                : 'bg-gradient-to-l from-[#2A1116]/95 via-[#1C1215]/75 to-transparent'
            }`}
          />
        )}

        {/* Portrait anchor */}
        <div className={`relative z-10 h-full w-[42px] shrink-0 overflow-hidden lg:w-[74px] ${
          hero ? (isAlly ? 'border-r border-[#3360A8]/50' : 'border-l border-[#9E3644]/50') : ''
        }`}>
          {hero ? (
            hero.icon_url ? (
              <img
                key={hero.slug}
                src={hero.icon_url}
                alt={hero.name}
                referrerPolicy="no-referrer"
                className="anim-lock-in h-full w-full object-cover object-top"
              />
            ) : (
              <HeroAvatar key={hero.slug} hero={hero} size="lg" className="anim-lock-in h-full w-full rounded-none border-0" />
            )
          ) : (
            <div className={`flex h-full w-full items-center justify-center ${
              isNext
                ? isAlly ? 'text-[#4D93F6]' : 'text-[#E05263]'
                : 'text-[#555C6B]'
            }`}>
              <Plus className="h-4 w-4 lg:h-5 lg:w-5" aria-hidden="true" />
            </div>
          )}
        </div>

        {/* Text overlay */}
        <div className={`relative z-10 min-w-0 flex-1 py-0.5 lg:px-2.5 lg:py-1 ${
          hero ? (isAlly ? 'pl-2 pr-6' : 'pl-6 pr-2') : 'px-2'
        }`}>
          {hero ? (
            <>
              <div className={`flex min-w-0 items-center gap-1 ${isAlly ? '' : 'justify-end'}`}>
                {isPoolHero && isAlly && (
                  <Star className="h-3 w-3 shrink-0 fill-[#E2B455] text-[#E2B455]" aria-label="Hero andalan" />
                )}
                <span className="font-display min-w-0 truncate text-sm font-bold uppercase leading-none tracking-wide text-white lg:text-xl">
                  {hero.name}
                </span>
                {isPoolHero && !isAlly && (
                  <Star className="h-3 w-3 shrink-0 fill-[#E2B455] text-[#E2B455]" aria-label="Hero andalan" />
                )}
              </div>
              <div className={`mt-0.5 flex items-center gap-1 text-[10px] leading-none text-[#C4CAD4] lg:mt-1 lg:gap-1.5 lg:text-[11px] ${isAlly ? '' : 'justify-end'}`}>
                {lane && <LaneIcon lane={lane} className="h-2.5 w-2.5 opacity-85 lg:h-3 lg:w-3" />}
                <span className="truncate">{lane.replace(' Lane', '') || hero.roles?.[0] || 'Flex'}</span>
                {stat?.win_rate != null && (
                  <span className={`font-semibold tabular-nums ${Number(stat.win_rate) >= 51 ? 'text-[#4CC38A]' : 'text-[#ECEEF2]'}`}>
                    {Number(stat.win_rate).toFixed(1)}%
                  </span>
                )}
              </div>
            </>
          ) : (
            <div className={isAlly ? '' : 'text-right'}>
              <p className={`font-display text-xs font-bold uppercase tracking-wider lg:text-sm ${
                isNext ? 'text-white' : 'text-[#8F96A3]'
              }`}>
                {isNext ? 'Pilih Hero' : `Pick ${index + 1}`}
              </p>
              <p className="hidden text-[10px] text-[#8F96A3] lg:block">
                {isAlly ? 'Slot Tim' : 'Slot Musuh'}
              </p>
            </div>
          )}
        </div>
      </button>

      {hero && onClear && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onClear()
          }}
          aria-label={`Hapus ${hero.name} dari slot`}
          className={`absolute top-1 z-20 flex h-6 w-6 items-center justify-center rounded-full border border-[#3E4656] bg-[#0E1013]/90 text-[#C4CAD4] opacity-90 transition-opacity hover:border-[#E05263] hover:text-[#F4A6AF] lg:opacity-0 lg:group-hover:opacity-100 lg:focus:opacity-100 ${
            isAlly ? 'right-1' : 'left-1'
          }`}
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  )
}

export function DraftPage({
  draft,
  heroes,
  heroesBySlug,
  heroTags,
  heroStats,
  heroMatchups,
  items,
  statsByHeroId,
  heroPool,
  heroPoolSlugs,
  rankTier,
  onRankTierChange,
  isFirstPick = true,
  onToggleFirstPick,
  skipBans = false,
  onToggleSkipBans,
  onOpenSlot,
  onSelectHeroDetail,
  onQuickPick,
  onQuickBan,
  onQuickFillSlot,
  onQuickClearSlot,
  onUndoDraft,
  canUndo = false,
  onLoadSampleDraft,
  onShareDraft,
  onNotify = null,
  onResetDraft,
  onSaveDraft,
  usedSlugs = new Set(),
  activePatch,
  simConfig,
  simStep,
  simSecondsLeft,
  isBotThinking,
  onToggleSim,
  onChangeSimConfig,
  onToggleSimPause,
  onSkipSimTurn,
  onRestartSim,
  onExitSim,
}) {
  const [quickFocusTrigger, setQuickFocusTrigger] = useState(0)
  const [selectedBuildHeroSlug, setSelectedBuildHeroSlug] = useState(null)
  const [buildFocusTick, setBuildFocusTick] = useState(0)
  const [isExportingPng, setIsExportingPng] = useState(false)
  const [miniMode, setMiniMode] = useState(() => {
    try {
      return typeof window !== 'undefined' && window.localStorage?.getItem('mlplus_mini_mode_v1') === '1'
    } catch {
      return false
    }
  })
  const wakeLock = useWakeLock()

  function handleToggleMiniMode() {
    setMiniMode((prev) => {
      const next = !prev
      try {
        window.localStorage?.setItem('mlplus_mini_mode_v1', next ? '1' : '0')
      } catch {
        // Abaikan bila localStorage dibatasi
      }
      return next
    })
  }
  const [welcomeDismissed, setWelcomeDismissed] = useState(() => {
    try {
      return typeof window !== 'undefined' && window.localStorage?.getItem('mlplus_welcome_dismissed_v1') === '1'
    } catch {
      return false
    }
  })

  function dismissWelcome() {
    setWelcomeDismissed(true)
    try {
      window.localStorage?.setItem('mlplus_welcome_dismissed_v1', '1')
    } catch {
      // Abaikan bila localStorage dibatasi
    }
  }

  const banLimit = getBanLimitForRank(rankTier)
  const banGridClass =
    banLimit === 3 ? 'grid-cols-3' : banLimit === 4 ? 'grid-cols-4' : 'grid-cols-5'

  const filledCounts = useMemo(() => {
    const allyPicks = draft.allyPicks.filter(Boolean).length
    const enemyPicks = draft.enemyPicks.filter(Boolean).length
    const bans =
      draft.allyBans.slice(0, banLimit).filter(Boolean).length +
      draft.enemyBans.slice(0, banLimit).filter(Boolean).length
    return { allyPicks, enemyPicks, bans, total: allyPicks + enemyPicks + bans }
  }, [draft, banLimit])

  const isDraftComplete = filledCounts.allyPicks === 5 && filledCounts.enemyPicks === 5

  const draftPrediction = useMemo(() => {
    if (!isDraftComplete) return null
    return computeDraftPrediction({
      allyPickSlugs: draft.allyPicks,
      enemyPickSlugs: draft.enemyPicks,
      heroes,
      heroTags,
      heroStats,
      heroMatchups,
      rankTier,
      activePatch,
    })
  }, [isDraftComplete, draft.allyPicks, draft.enemyPicks, heroes, heroTags, heroStats, heroMatchups, rankTier, activePatch])

  const nextStep = useMemo(() => {
    if (simConfig?.enabled && simStep) {
      return {
        group: simStep.group,
        index: simStep.index,
        side: simStep.side,
        type: simStep.type,
        label: simStep.label,
        tone: simStep.type === 'ban' ? 'ban' : simStep.side,
        stepNumber: simStep.stepNumber,
        totalSteps: simStep.totalSteps,
        phaseStepNumber: simStep.phaseStepNumber,
        phaseTotalSteps: simStep.phaseTotalSteps,
      }
    }
    return getNextDraftTurn(draft, rankTier, null, isFirstPick, skipBans)
  }, [simConfig?.enabled, simStep, draft, rankTier, isFirstPick, skipBans])

  // Shortcut keyboard '/' fokus langsung ke Mode Cepat & Ctrl/Cmd+Z untuk Undo draft
  useEffect(() => {
    function onKeyDown(e) {
      const tag = (e.target?.tagName || '').toLowerCase()
      const isEditable = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable
      if (isEditable) return

      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z') {
        if (canUndo && onUndoDraft) {
          e.preventDefault()
          onUndoDraft()
        }
        return
      }
      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault()
        setQuickFocusTrigger((n) => n + 1)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [canUndo, onUndoDraft])

  async function handleExportDraftPng() {
    if (!isDraftComplete || isExportingPng) return
    setIsExportingPng(true)
    try {
      const { renderDraftCardPng } = await import('../lib/draftCardExport')
      const curve = computeTeamPowerCurve({
        heroes,
        heroStats,
        allyPickSlugs: draft.allyPicks,
        enemyPickSlugs: draft.enemyPicks,
        rankTier,
        activeWindow: activePatch?.active_window || null,
      })
      const { blob, filename } = await renderDraftCardPng({
        draft,
        heroesBySlug,
        prediction: draftPrediction,
        powerCurve: curve,
        rankTier,
        patchId: activePatch?.id || '-',
      })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 1500)
      onNotify?.('Kartu draft 5v5 diunduh sebagai PNG!')
    } catch (err) {
      onNotify?.(err?.message || 'Gagal mengekspor gambar PNG di browser ini.')
    } finally {
      setIsExportingPng(false)
    }
  }

  return (
    <div className="anim-tab space-y-2.5">
      {/* Kartu sambutan singkat 1x untuk pengguna baru */}
      {!miniMode && !welcomeDismissed && filledCounts.total === 0 && !simConfig?.enabled && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#E2B455]/35 bg-[#191610] px-3 py-2 text-xs">
          <span className="text-[#ECEEF2]">
            <strong className="text-[#F1D28A]">Baru di sini?</strong> Pilih cara mulai tercepat:
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {onToggleSkipBans && (
              <button
                type="button"
                onClick={() => {
                  onToggleSkipBans(true)
                  dismissWelcome()
                }}
                className="press-tactile min-h-7 rounded border border-[#4D93F6]/60 bg-[#4D93F6]/18 px-2.5 text-[11px] font-semibold text-[#9CC0F8]"
              >
                Langsung Pick
              </button>
            )}
            {onLoadSampleDraft && (
              <button
                type="button"
                onClick={() => {
                  onLoadSampleDraft()
                  dismissWelcome()
                }}
                className="press-tactile min-h-7 rounded bg-[#E2B455] px-2.5 text-[11px] font-bold text-[#0E1013]"
              >
                Coba Contoh 5v5
              </button>
            )}
            <button
              type="button"
              onClick={dismissWelcome}
              aria-label="Tutup panduan awal"
              className="flex h-7 w-7 items-center justify-center rounded text-[#9A9FA9] hover:text-white"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Petunjuk singkat: mobile sentuh (< sm) vs desktop (sm:) */}
      {!miniMode && (
        <p className="px-0.5 text-[11px] text-[#B4BAC6] sm:hidden">
          Tap slot / cari hero · gulir ke bawah untuk saran
        </p>
      )}
      <div
        aria-label="Petunjuk penggunaan cepat"
        className="hidden items-center gap-x-4 gap-y-1 overflow-x-auto px-0.5 text-[11px] text-[#B4BAC6] sm:flex"
      >
        <span className="inline-flex shrink-0 items-center gap-1.5">
          <span className="font-display inline-flex h-4 w-4 items-center justify-center rounded-sm bg-[#E2B455]/25 text-[10px] font-bold text-[#F1D28A]">
            1
          </span>
          <span>Pilih <strong className="text-white">Rank</strong> &amp; <strong className="text-white">First/Second</strong></span>
        </span>
        <span className="inline-flex shrink-0 items-center gap-1.5">
          <span className="font-display inline-flex h-4 w-4 items-center justify-center rounded-sm bg-[#4D93F6]/25 text-[10px] font-bold text-[#9CC0F8]">
            2
          </span>
          <span>Ketik nama/alias + <strong className="text-white">Enter</strong> (atau tap hero) — otomatis lanjut ban ke pick</span>
        </span>
        <span className="inline-flex shrink-0 items-center gap-1.5">
          <span className="font-display inline-flex h-4 w-4 items-center justify-center rounded-sm bg-[#4CC38A]/25 text-[10px] font-bold text-[#8CD5B2]">
            3
          </span>
          <span>5v5 penuh otomatis buka <strong className="text-white">Gameplan</strong> &amp; <strong className="text-white">Build</strong></span>
        </span>
        <span className="hidden shrink-0 items-center gap-1 text-[#9A9FA9] lg:ml-auto lg:inline-flex">
          <kbd className="rounded bg-[#1D212A] px-1.5 py-px font-mono text-[10px] text-white">/</kbd> cari ·{' '}
          <kbd className="rounded bg-[#1D212A] px-1.5 py-px font-mono text-[10px] text-white">Ctrl+Z</kbd> undo
        </span>
      </div>

      {/* Unified Single Command Bar (Rank + First/Second + Alur ML + Search + Simulasi + Reset + Live Chips) */}
      <QuickDraftBar
        draft={draft}
        heroes={heroes}
        heroTags={heroTags}
        heroStats={heroStats}
        heroMatchups={heroMatchups}
        heroPool={heroPool}
        statsByHeroId={statsByHeroId}
        usedSlugs={usedSlugs}
        rankTier={rankTier}
        activePatch={activePatch}
        onRankTierChange={onRankTierChange}
        nextTurn={nextStep}
        isFirstPick={isFirstPick}
        onToggleFirstPick={onToggleFirstPick}
        skipBans={skipBans}
        onToggleSkipBans={onToggleSkipBans}
        onQuickFillSlot={onQuickFillSlot}
        onToggleSim={onToggleSim}
        onLoadSampleDraft={onLoadSampleDraft}
        onShareDraft={onShareDraft}
        onUndoDraft={onUndoDraft}
        canUndo={canUndo}
        onResetDraft={onResetDraft}
        hasAnySelection={filledCounts.total > 0}
        simEnabled={Boolean(simConfig?.enabled)}
        focusTrigger={quickFocusTrigger}
        miniMode={miniMode}
        onToggleMiniMode={handleToggleMiniMode}
        wakeLockSupported={wakeLock.supported}
        wakeLockEnabled={wakeLock.enabled}
        onToggleWakeLock={wakeLock.toggle}
      />

      {simConfig?.enabled && (
        <DraftSimulatorBar
          simConfig={simConfig}
          currentStep={simStep}
          secondsLeft={simSecondsLeft}
          isBotThinking={isBotThinking}
          onChangeConfig={onChangeSimConfig}
          onTogglePause={onToggleSimPause}
          onSkipBot={onSkipSimTurn}
          onOpenCurrentStep={() => nextStep && onOpenSlot(nextStep)}
          onRestart={onRestartSim}
          onExit={onExitSim}
        />
      )}

      {/* Sticky Mini 5v5 Strip di mobile saat masih fase draft */}
      {!isDraftComplete && !miniMode && (filledCounts.allyPicks > 0 || filledCounts.enemyPicks > 0) && (
        <div
          aria-label="Ringkasan pick aktif"
          className="sticky top-[58px] z-20 -mx-3 flex items-center justify-between gap-2 border-b border-[#222731] bg-[#111318]/95 px-3 py-1.5 backdrop-blur-sm lg:hidden"
        >
          <div className="flex items-center gap-0.5">
            {draft.allyPicks.map((slug, i) => {
              const h = slug ? heroesBySlug.get(slug) : null
              return <HeroAvatar key={`sm-a-${i}`} hero={h} size="xs" className="h-6 w-6 rounded-sm" />
            })}
          </div>
          <span className="font-display shrink-0 text-[10px] font-bold uppercase tracking-wider text-[#9A9FA9]">
            {nextStep ? nextStep.label.replace('Ban ', 'B.').replace('Pick ', 'P.') : 'VS'}
          </span>
          <div className="flex items-center gap-0.5">
            {draft.enemyPicks.map((slug, i) => {
              const h = slug ? heroesBySlug.get(slug) : null
              return <HeroAvatar key={`sm-e-${i}`} hero={h} size="xs" className="h-6 w-6 rounded-sm" />
            })}
          </div>
        </div>
      )}

      {/* Mode Siap Tanding (5v5 penuh): sisakan logo hero saja agar Gameplan & Build muat tanpa scroll */}
      {isDraftComplete ? (
        <div className="anim-tab space-y-3">
          {/* Compact 1-row VS Icon-Only Strip */}
          <div className="space-y-1.5 rounded-md bg-[#15181E] px-3 py-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
              <span className="font-semibold text-[#9CC0F8]">
                Ketuk hero Tim untuk ganti Build
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={isExportingPng}
                  onClick={handleExportDraftPng}
                  title="Unduh kartu ringkasan draft 5v5 sebagai gambar PNG"
                  className="press-tactile inline-flex min-h-7 items-center gap-1 rounded border border-[#2F3644] bg-[#12151B] px-2 text-[10px] font-semibold text-[#C4CAD4] hover:border-[#E2B455] hover:text-[#F1D28A] disabled:opacity-50"
                >
                  <ImageDown className="h-3 w-3" aria-hidden="true" />
                  <span>{isExportingPng ? 'Proses...' : 'PNG'}</span>
                </button>
                {onShareDraft && (
                  <button
                    type="button"
                    onClick={onShareDraft}
                    title="Salin tautan draft 5v5 ini"
                    className="press-tactile inline-flex min-h-7 items-center gap-1 rounded border border-[#2F3644] bg-[#12151B] px-2 text-[10px] font-semibold text-[#C4CAD4] hover:border-[#4D93F6] hover:text-white"
                  >
                    <Share2 className="h-3 w-3" aria-hidden="true" />
                    <span>Bagikan</span>
                  </button>
                )}
                {onSaveDraft && (
                  <button
                    type="button"
                    onClick={() => onSaveDraft(draftPrediction?.bluePct ?? null)}
                    title="Simpan draft & skor prediksi ke tab Pool → Riwayat & Scan"
                    className="press-tactile inline-flex min-h-7 items-center gap-1.5 rounded border border-[#E2B455]/75 bg-[#E2B455]/18 px-2.5 text-[10px] font-bold uppercase tracking-wide text-[#F1D28A] hover:bg-[#E2B455] hover:text-[#0E1013]"
                  >
                    <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Simpan Draft</span>
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <span className="font-display text-xs font-bold uppercase tracking-wider text-[#4D93F6] sm:text-sm">
                  Tim
                </span>
                <div className="flex items-center gap-1.5">
                  {draft.allyPicks.map((slug, idx) => {
                    const hero = slug ? heroesBySlug.get(slug) : null
                    if (!hero) return null
                    const effectiveBuildSlug =
                      selectedBuildHeroSlug && draft.allyPicks.includes(selectedBuildHeroSlug)
                        ? selectedBuildHeroSlug
                        : draft.allyPicks.find(Boolean)
                    const isBuildTarget = effectiveBuildSlug === hero.slug
                    return (
                      <div key={`cmp-a-${idx}`} className="group relative">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedBuildHeroSlug(hero.slug)
                            setBuildFocusTick((n) => n + 1)
                          }}
                          title={`Lihat build ${hero.name}`}
                          aria-label={`Lihat build ${hero.name}`}
                          aria-pressed={isBuildTarget}
                          className={`press-tactile block rounded-md focus:outline-none focus:ring-1 focus:ring-[#E2B455] ${
                            isBuildTarget ? 'ring-2 ring-[#E2B455]' : 'opacity-80 hover:opacity-100'
                          }`}
                        >
                          <HeroAvatar
                            hero={hero}
                            size="md"
                            className={`h-10 w-10 sm:h-11 sm:w-11 ${
                              isBuildTarget ? 'border-[#E2B455]' : 'border-[#3360A8]'
                            }`}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => onQuickClearSlot?.('allyPicks', idx)}
                          aria-label={`Ubah ${hero.name}`}
                          className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full border border-[#3E4656] bg-[#0E1013] text-[#C4CAD4] opacity-90 transition-opacity hover:border-[#E05263] hover:text-[#F4A6AF] lg:opacity-0 lg:group-hover:opacity-100"
                        >
                          <X className="h-2.5 w-2.5" aria-hidden="true" />
                        </button>
                      </div>
                    )
                  })}
                </div>
              </div>

              <span className="font-display px-1 text-xs font-bold tracking-widest text-[#8F96A3] sm:text-sm">
                VS
              </span>

              <div className="flex items-center gap-1.5 sm:gap-2">
                <div className="flex items-center gap-1.5">
                  {draft.enemyPicks.map((slug, idx) => {
                    const hero = slug ? heroesBySlug.get(slug) : null
                    if (!hero) return null
                    return (
                      <div key={`cmp-e-${idx}`} className="group relative">
                        <button
                          type="button"
                          onClick={() => onSelectHeroDetail?.(hero)}
                          title={hero.name}
                          aria-label={hero.name}
                          className="press-tactile block rounded-md focus:outline-none focus:ring-1 focus:ring-[#E05263]"
                        >
                          <HeroAvatar hero={hero} size="md" className="h-10 w-10 border-[#9E3644] sm:h-11 sm:w-11" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onQuickClearSlot?.('enemyPicks', idx)}
                          aria-label={`Ubah ${hero.name}`}
                          className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full border border-[#3E4656] bg-[#0E1013] text-[#C4CAD4] opacity-90 transition-opacity hover:border-[#E05263] hover:text-[#F4A6AF] lg:opacity-0 lg:group-hover:opacity-100"
                        >
                          <X className="h-2.5 w-2.5" aria-hidden="true" />
                        </button>
                      </div>
                    )
                  })}
                </div>
                <span className="font-display text-xs font-bold uppercase tracking-wider text-[#E05263] sm:text-sm">
                  Musuh
                </span>
              </div>
            </div>
          </div>

          {/* 2-Column Match Dashboard: Gameplan/Build (Left) | Power Meter + Celah (Right) */}
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] lg:items-start">
            <RecommendationPanel
              heroes={heroes}
              heroTags={heroTags}
              heroStats={heroStats}
              heroMatchups={heroMatchups}
              items={items}
              draft={draft}
              heroPool={heroPool}
              rankTier={rankTier}
              activePatch={activePatch}
              onQuickPick={onQuickPick}
              onQuickBan={onQuickBan}
              onSelectHeroDetail={onSelectHeroDetail}
              banLimit={banLimit}
              nextTurnType={nextStep?.type || null}
              isDraftComplete={isDraftComplete}
              selectedBuildHeroSlug={selectedBuildHeroSlug}
              onSelectBuildHero={setSelectedBuildHeroSlug}
              buildFocusTick={buildFocusTick}
            />

            <TeamPowerMeter
              allyPickSlugs={draft.allyPicks}
              enemyPickSlugs={draft.enemyPicks}
              heroes={heroes}
              heroTags={heroTags}
              heroStats={heroStats}
              heroMatchups={heroMatchups}
              rankTier={rankTier}
              activePatch={activePatch}
              prediction={draftPrediction}
            />
          </div>
        </div>
      ) : (
      /* Desktop 3-Column Broadcast Layout: TIM | COMMAND CENTER | MUSUH */
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[260px_minmax(0,1fr)_260px] lg:items-stretch xl:grid-cols-[290px_minmax(0,1fr)_290px]">
        {/* Mobile paired Blue vs Red header + picks (hidden on lg+) */}
        {miniMode ? (
          <div className="space-y-1.5 rounded-md border border-[#262B36] bg-[#12151B] px-2 py-1.5 lg:hidden">
            <div className="flex items-center justify-between gap-1 text-[10px]">
              <span className="font-bold uppercase tracking-wider text-[#8CD5B2]">
                Mode Mini · Pop-up
              </span>
              <button
                type="button"
                onClick={handleToggleMiniMode}
                className="rounded border border-[#2F3644] bg-[#1D212A] px-2 py-0.5 text-[9px] font-semibold text-[#ECEEF2] hover:border-[#E2B455]"
              >
                Perluas Board
              </button>
            </div>
            <div className="flex items-center justify-between gap-1">
              <div className="flex items-center gap-1">
                {draft.allyPicks.map((slug, idx) => {
                  const hero = slug ? heroesBySlug.get(slug) : null
                  const isNext = nextStep?.group === 'allyPicks' && nextStep?.index === idx
                  return (
                    <button
                      key={`mn-a-${idx}`}
                      type="button"
                      onClick={() => onOpenSlot({ group: 'allyPicks', index: idx, label: `Pick Tim ${idx + 1}`, tone: 'ally' })}
                      aria-label={`Pick Tim ${idx + 1}${hero ? `: ${hero.name}` : ' (kosong)'}`}
                      className={`rounded-sm ${isNext ? 'ring-1 ring-[#4D93F6]' : ''}`}
                    >
                      <HeroAvatar hero={hero} size="xs" className={`h-7 w-7 rounded-sm ${hero ? 'border-[#3360A8]' : 'border-dashed border-[#2F3644]'}`} />
                    </button>
                  )
                })}
              </div>
              <span className="font-display px-0.5 text-[10px] font-bold text-[#676E7D]">VS</span>
              <div className="flex items-center gap-1">
                {draft.enemyPicks.map((slug, idx) => {
                  const hero = slug ? heroesBySlug.get(slug) : null
                  const isNext = nextStep?.group === 'enemyPicks' && nextStep?.index === idx
                  return (
                    <button
                      key={`mn-e-${idx}`}
                      type="button"
                      onClick={() => onOpenSlot({ group: 'enemyPicks', index: idx, label: `Pick Musuh ${idx + 1}`, tone: 'enemy' })}
                      aria-label={`Pick Musuh ${idx + 1}${hero ? `: ${hero.name}` : ' (kosong)'}`}
                      className={`rounded-sm ${isNext ? 'ring-1 ring-[#E05263]' : ''}`}
                    >
                      <HeroAvatar hero={hero} size="xs" className={`h-7 w-7 rounded-sm ${hero ? 'border-[#9E3644]' : 'border-dashed border-[#2F3644]'}`} />
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        ) : (
        <div className="overflow-hidden rounded-md bg-[#15181E] lg:hidden">
          <div className="grid grid-cols-[1fr_auto_1fr] items-center border-b border-[#222731] bg-[#12151B] px-2.5 py-1.5">
            <span className="font-display text-sm font-bold uppercase tracking-wider text-[#4D93F6]">
              Tim {filledCounts.allyPicks}/5
            </span>
            <span className="font-display px-2 text-xs font-bold tracking-widest text-[#676E7D]">VS</span>
            <span className="font-display text-right text-sm font-bold uppercase tracking-wider text-[#E05263]">
              {filledCounts.enemyPicks}/5 Musuh
            </span>
          </div>
          <div className="grid grid-cols-[1fr_1px_1fr] border-b border-[#222731] bg-[#12151B]">
            <div className={`grid ${banGridClass} gap-1 p-1.5`}>
              {draft.allyBans.slice(0, banLimit).map((slug, idx) => (
                <BanSlot
                  key={`m-ab-${idx}`}
                  side="ally"
                  slotIndex={idx}
                  hero={slug ? heroesBySlug.get(slug) : null}
                  isNext={nextStep?.group === 'allyBans' && nextStep?.index === idx}
                  onClick={() => onOpenSlot({ group: 'allyBans', index: idx, label: `Ban Tim ${idx + 1}`, tone: 'ban' })}
                  onClear={() => onQuickClearSlot?.('allyBans', idx)}
                />
              ))}
            </div>
            <div className="bg-[#222731]" aria-hidden="true" />
            <div className={`grid ${banGridClass} gap-1 p-1.5`}>
              {draft.enemyBans.slice(0, banLimit).map((slug, idx) => (
                <BanSlot
                  key={`m-eb-${idx}`}
                  side="enemy"
                  slotIndex={idx}
                  hero={slug ? heroesBySlug.get(slug) : null}
                  isNext={nextStep?.group === 'enemyBans' && nextStep?.index === idx}
                  onClick={() => onOpenSlot({ group: 'enemyBans', index: idx, label: `Ban Musuh ${idx + 1}`, tone: 'ban' })}
                  onClear={() => onQuickClearSlot?.('enemyBans', idx)}
                />
              ))}
            </div>
          </div>
          <div className="grid grid-cols-[1fr_1px_1fr]">
            <div className="space-y-1.5 p-1.5">
              {draft.allyPicks.map((slug, idx) => {
                const hero = slug ? heroesBySlug.get(slug) : null
                return (
                  <CinematicPickSlot
                    key={`m-ap-${idx}`}
                    side="ally"
                    index={idx}
                    hero={hero}
                    stat={hero ? statsByHeroId.get(hero.id) : null}
                    isPoolHero={Boolean(hero && heroPoolSlugs.has(hero.slug))}
                    isNext={nextStep?.group === 'allyPicks' && nextStep?.index === idx}
                    onClick={() => onOpenSlot({ group: 'allyPicks', index: idx, label: `Pick Tim ${idx + 1}`, tone: 'ally' })}
                    onClear={() => onQuickClearSlot?.('allyPicks', idx)}
                  />
                )
              })}
            </div>
            <div className="bg-[#222731]" aria-hidden="true" />
            <div className="space-y-1.5 p-1.5">
              {draft.enemyPicks.map((slug, idx) => {
                const hero = slug ? heroesBySlug.get(slug) : null
                return (
                  <CinematicPickSlot
                    key={`m-ep-${idx}`}
                    side="enemy"
                    index={idx}
                    hero={hero}
                    stat={hero ? statsByHeroId.get(hero.id) : null}
                    isPoolHero={Boolean(hero && heroPoolSlugs.has(hero.slug))}
                    isNext={nextStep?.group === 'enemyPicks' && nextStep?.index === idx}
                    onClick={() => onOpenSlot({ group: 'enemyPicks', index: idx, label: `Pick Musuh ${idx + 1}`, tone: 'enemy' })}
                    onClear={() => onQuickClearSlot?.('enemyPicks', idx)}
                  />
                )
              })}
            </div>
          </div>
        </div>
        )}

        {/* Desktop LEFT: Blue Side (Tim) */}
        <aside aria-label="Pick Tim (Blue Side)" className="hidden lg:flex lg:flex-col lg:gap-2">
          <div className="flex items-center justify-between border-b-2 border-[#4D93F6] pb-1">
            <h1 className="font-display text-lg font-bold uppercase tracking-wider text-white">
              Tim
            </h1>
            <span className="font-display text-base font-bold text-[#4D93F6] tabular-nums">
              {filledCounts.allyPicks}/5
            </span>
          </div>
          <div className={`grid ${banGridClass} gap-1`}>
            {draft.allyBans.slice(0, banLimit).map((slug, idx) => (
              <BanSlot
                key={`d-ab-${idx}`}
                side="ally"
                slotIndex={idx}
                hero={slug ? heroesBySlug.get(slug) : null}
                isNext={nextStep?.group === 'allyBans' && nextStep?.index === idx}
                onClick={() => onOpenSlot({ group: 'allyBans', index: idx, label: `Ban Tim ${idx + 1}`, tone: 'ban' })}
                onClear={() => onQuickClearSlot?.('allyBans', idx)}
              />
            ))}
          </div>
          <div className="space-y-2">
            {draft.allyPicks.map((slug, idx) => {
              const hero = slug ? heroesBySlug.get(slug) : null
              return (
                <CinematicPickSlot
                  key={`d-ap-${idx}`}
                  side="ally"
                  index={idx}
                  hero={hero}
                  stat={hero ? statsByHeroId.get(hero.id) : null}
                  isPoolHero={Boolean(hero && heroPoolSlugs.has(hero.slug))}
                  isNext={nextStep?.group === 'allyPicks' && nextStep?.index === idx}
                  onClick={() => onOpenSlot({ group: 'allyPicks', index: idx, label: `Pick Tim ${idx + 1}`, tone: 'ally' })}
                  onClear={() => onQuickClearSlot?.('allyPicks', idx)}
                />
              )
            })}
          </div>
        </aside>

        {/* CENTER: Command Center */}
        <div className="flex min-w-0 flex-col gap-3">
          <RecommendationPanel
            heroes={heroes}
            heroTags={heroTags}
            heroStats={heroStats}
            heroMatchups={heroMatchups}
            items={items}
            draft={draft}
            heroPool={heroPool}
            rankTier={rankTier}
            activePatch={activePatch}
            onQuickPick={onQuickPick}
            onQuickBan={onQuickBan}
            onSelectHeroDetail={onSelectHeroDetail}
            banLimit={banLimit}
            nextTurnType={nextStep?.type || null}
            isDraftComplete={isDraftComplete}
          />

          <TeamPowerMeter
            allyPickSlugs={draft.allyPicks}
            enemyPickSlugs={draft.enemyPicks}
            heroes={heroes}
            heroTags={heroTags}
            heroStats={heroStats}
            heroMatchups={heroMatchups}
            rankTier={rankTier}
            activePatch={activePatch}
          />
        </div>

        {/* Desktop RIGHT: Red Side (Musuh) */}
        <aside aria-label="Pick Musuh (Red Side)" className="hidden lg:flex lg:flex-col lg:gap-2">
          <div className="flex items-center justify-between border-b-2 border-[#E05263] pb-1">
            <span className="font-display text-base font-bold text-[#E05263] tabular-nums">
              {filledCounts.enemyPicks}/5
            </span>
            <span className="font-display text-lg font-bold uppercase tracking-wider text-white">
              Musuh
            </span>
          </div>
          <div className={`grid ${banGridClass} gap-1`}>
            {draft.enemyBans.slice(0, banLimit).map((slug, idx) => (
              <BanSlot
                key={`d-eb-${idx}`}
                side="enemy"
                slotIndex={idx}
                hero={slug ? heroesBySlug.get(slug) : null}
                isNext={nextStep?.group === 'enemyBans' && nextStep?.index === idx}
                onClick={() => onOpenSlot({ group: 'enemyBans', index: idx, label: `Ban Musuh ${idx + 1}`, tone: 'ban' })}
                onClear={() => onQuickClearSlot?.('enemyBans', idx)}
              />
            ))}
          </div>
          <div className="space-y-2">
            {draft.enemyPicks.map((slug, idx) => {
              const hero = slug ? heroesBySlug.get(slug) : null
              return (
                <CinematicPickSlot
                  key={`d-ep-${idx}`}
                  side="enemy"
                  index={idx}
                  hero={hero}
                  stat={hero ? statsByHeroId.get(hero.id) : null}
                  isPoolHero={Boolean(hero && heroPoolSlugs.has(hero.slug))}
                  isNext={nextStep?.group === 'enemyPicks' && nextStep?.index === idx}
                  onClick={() => onOpenSlot({ group: 'enemyPicks', index: idx, label: `Pick Musuh ${idx + 1}`, tone: 'enemy' })}
                  onClear={() => onQuickClearSlot?.('enemyPicks', idx)}
                />
              )
            })}
          </div>
        </aside>
      </div>
      )}
    </div>
  )
}
