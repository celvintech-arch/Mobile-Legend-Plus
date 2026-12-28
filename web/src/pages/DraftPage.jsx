import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeftRight, Ban, BookmarkPlus, Bot, Compass, Copy, Link2, Play, Plus, RotateCcw, Star, Undo2 } from 'lucide-react'
import { ACTIVE_RANK_TIERS, UNAVAILABLE_RANK_TIERS } from '../lib/dataCache'
import { DraftSimulatorBar } from '../components/DraftSimulatorBar'
import { HeroAvatar } from '../components/HeroAvatar'
import { LaneIcon } from '../components/LaneIcon'
import { QuickDraftBar } from '../components/QuickDraftBar'
import { RecommendationPanel } from '../components/RecommendationPanel'
import { TeamPowerMeter } from '../components/TeamPowerMeter'

function getNextDraftStep(draft) {
  const banAllyIdx = draft.allyBans.findIndex((s) => !s)
  if (banAllyIdx !== -1 && draft.allyBans.filter(Boolean).length <= draft.enemyBans.filter(Boolean).length && draft.allyBans.filter(Boolean).length < 3) {
    return { group: 'allyBans', index: banAllyIdx, label: `Ban Tim ${banAllyIdx + 1}`, tone: 'ban' }
  }
  const banEnemyIdx = draft.enemyBans.findIndex((s) => !s)
  if (banEnemyIdx !== -1 && draft.enemyBans.filter(Boolean).length < 3) {
    return { group: 'enemyBans', index: banEnemyIdx, label: `Ban Musuh ${banEnemyIdx + 1}`, tone: 'ban' }
  }
  const allyPickIdx = draft.allyPicks.findIndex((s) => !s)
  const enemyPickIdx = draft.enemyPicks.findIndex((s) => !s)
  if (allyPickIdx !== -1 && (enemyPickIdx === -1 || allyPickIdx <= enemyPickIdx)) {
    return { group: 'allyPicks', index: allyPickIdx, label: `Pick Tim ${allyPickIdx + 1}`, tone: 'ally' }
  }
  if (enemyPickIdx !== -1) {
    return { group: 'enemyPicks', index: enemyPickIdx, label: `Pick Musuh ${enemyPickIdx + 1}`, tone: 'enemy' }
  }
  if (banAllyIdx !== -1) {
    return { group: 'allyBans', index: banAllyIdx, label: `Ban Tim ${banAllyIdx + 1}`, tone: 'ban' }
  }
  if (banEnemyIdx !== -1) {
    return { group: 'enemyBans', index: banEnemyIdx, label: `Ban Musuh ${banEnemyIdx + 1}`, tone: 'ban' }
  }
  return null
}

function BanSlot({ slotIndex, side, hero, isNext, onClick }) {
  const sideLabel = side === 'ally' ? 'Tim' : 'Musuh'
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Ban ${sideLabel} ${slotIndex + 1}${hero ? `: ${hero.name}` : ' (kosong)'}`}
      className={`press-tactile relative flex h-11 w-full items-center justify-center overflow-hidden rounded border ${
        hero
          ? 'lock-flash-ban border-[#614C24] bg-[#1C1812]'
          : isNext
            ? 'anim-turn-pulse border-[#E2B455] bg-[#241E12] text-[#E2B455]'
            : 'border-[#272C37] bg-[#111318] text-[#5C6372] hover:border-[#3E4656]'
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
  )
}

function CinematicPickSlot({ index, side, hero, stat, isPoolHero, isNext, onClick }) {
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
    <button
      type="button"
      onClick={onClick}
      aria-label={`Pick ${sideLabel} ${index + 1}${hero ? `: ${hero.name}` : ' (kosong)'}`}
      className={`press-tactile group relative flex h-[56px] w-full items-center overflow-hidden rounded-md border lg:h-[78px] ${
        isAlly ? 'text-left' : 'flex-row-reverse text-right'
      } ${borderClass}`}
    >
      {/* Ambient blurred portrait wash (MPL broadcast style, sharp avatar sits on top) */}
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
      <div className={`relative z-10 h-full w-[52px] shrink-0 overflow-hidden lg:w-[74px] ${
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
      <div className="relative z-10 min-w-0 flex-1 px-2.5 py-1">
        {hero ? (
          <>
            <div className={`flex items-center gap-1 ${isAlly ? '' : 'justify-end'}`}>
              {isPoolHero && isAlly && (
                <Star className="h-3 w-3 shrink-0 fill-[#E2B455] text-[#E2B455]" aria-label="Hero andalan" />
              )}
              <span className="font-display truncate text-base font-bold uppercase leading-none tracking-wide text-white lg:text-xl">
                {hero.name}
              </span>
              {isPoolHero && !isAlly && (
                <Star className="h-3 w-3 shrink-0 fill-[#E2B455] text-[#E2B455]" aria-label="Hero andalan" />
              )}
            </div>
            <div className={`mt-1 flex items-center gap-1.5 text-[10px] text-[#C4CAD4] lg:text-[11px] ${isAlly ? '' : 'justify-end'}`}>
              {lane && <LaneIcon lane={lane} className="h-3 w-3 opacity-85" />}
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
              isNext ? 'text-white' : 'text-[#676E7D]'
            }`}>
              {isNext ? 'Pilih Hero' : `${isAlly ? 'A' : 'E'}${index + 1}`}
            </p>
            <p className="hidden text-[10px] text-[#676E7D] lg:block">
              Slot {index + 1}
            </p>
          </div>
        )}
      </div>
    </button>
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
  onOpenSlot,
  onSelectHeroDetail,
  onQuickPick,
  onQuickBan,
  onQuickFillSlot,
  onSwapSides,
  onCopyDraft,
  onCopyShareLink,
  onSaveDraft,
  onResetDraft,
  onUndoDraft,
  canUndo = false,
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
  const [openPlanToken, setOpenPlanToken] = useState(0)
  const [quickFocusTrigger, setQuickFocusTrigger] = useState(0)
  const panelRef = useRef(null)

  const filledCounts = useMemo(() => {
    const allyPicks = draft.allyPicks.filter(Boolean).length
    const enemyPicks = draft.enemyPicks.filter(Boolean).length
    const bans = draft.allyBans.filter(Boolean).length + draft.enemyBans.filter(Boolean).length
    return { allyPicks, enemyPicks, bans, total: allyPicks + enemyPicks + bans }
  }, [draft])

  const nextStep = useMemo(() => {
    if (simConfig?.enabled && simStep) {
      return {
        group: simStep.group,
        index: simStep.index,
        label: simStep.label,
        tone: simStep.type === 'ban' ? 'ban' : simStep.side,
      }
    }
    return getNextDraftStep(draft)
  }, [simConfig?.enabled, simStep, draft])

  // B5: Shortcut keyboard '/' fokus langsung ke Mode Cepat, 'Ctrl+Z' untuk Undo
  useEffect(() => {
    function onKeyDown(e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        const isTextField =
          (e.target?.tagName || '').toLowerCase() === 'input' && String(e.target?.value || '').length > 0
        if (!isTextField && canUndo && onUndoDraft) {
          e.preventDefault()
          onUndoDraft()
        }
        return
      }
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return
      const tag = (e.target?.tagName || '').toLowerCase()
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) return
      e.preventDefault()
      setQuickFocusTrigger((n) => n + 1)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [canUndo, onUndoDraft])

  return (
    <div className="anim-tab space-y-3">
      {/* Compact Broadcast Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#262B36] pb-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="rank-tier-select" className="sr-only">Rank Tier</label>
          <select
            id="rank-tier-select"
            value={rankTier}
            onChange={(e) => onRankTierChange(e.target.value)}
            className="min-h-10 rounded border border-[#2F3644] bg-[#15181E] px-2.5 text-xs font-semibold text-[#ECEEF2]"
          >
            {ACTIVE_RANK_TIERS.map((tier) => (
              <option key={tier.id} value={tier.id}>{tier.label}</option>
            ))}
            {UNAVAILABLE_RANK_TIERS.map((tier) => (
              <option key={tier.id} value={tier.id} disabled>{tier.label} (Segera hadir)</option>
            ))}
          </select>

          {nextStep && (
            <button
              type="button"
              onClick={() => onOpenSlot(nextStep)}
              className="press-tactile inline-flex min-h-10 items-center gap-1.5 rounded border border-[#E2B455] bg-[#E2B455] px-3 text-xs font-bold text-[#0E1013] hover:bg-[#EBBE63]"
            >
              <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              <span>{nextStep.label}</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleSim}
            title="Mode Latihan Simulasi Draft vs Bot"
            aria-pressed={Boolean(simConfig?.enabled)}
            className={`press-tactile inline-flex min-h-10 items-center gap-1.5 rounded border px-2.5 text-xs font-semibold ${
              simConfig?.enabled
                ? 'border-[#E2B455] bg-[#E2B455]/20 text-[#F1D28A]'
                : 'border-[#2F3644] bg-[#15181E] text-[#ECEEF2] hover:border-[#E2B455] hover:text-[#E2B455]'
            }`}
          >
            <Bot className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Simulasi</span>
          </button>
          <button
            type="button"
            onClick={onSwapSides}
            disabled={filledCounts.total === 0}
            title="Tukar sisi Tim ↔ Musuh"
            aria-label="Tukar sisi Tim dan Musuh"
            className="press-tactile inline-flex min-h-10 items-center gap-1.5 rounded border border-[#2F3644] bg-[#15181E] px-2.5 text-xs font-semibold text-[#ECEEF2] hover:border-[#4D93F6] hover:text-[#4D93F6] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Swap</span>
          </button>
          <button
            type="button"
            onClick={onCopyShareLink}
            disabled={filledCounts.total === 0}
            title="Salin link URL draft untuk teman mabar"
            aria-label="Salin link draft"
            className="press-tactile inline-flex min-h-10 items-center gap-1.5 rounded border border-[#2F3644] bg-[#15181E] px-2.5 text-xs font-semibold text-[#ECEEF2] hover:border-[#4D93F6] hover:text-[#4D93F6] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Link2 className="h-4 w-4" aria-hidden="true" />
            <span className="hidden md:inline">Link</span>
          </button>
          <button
            type="button"
            onClick={onCopyDraft}
            disabled={filledCounts.allyPicks + filledCounts.enemyPicks === 0}
            title="Salin ringkasan draft untuk WhatsApp/Discord"
            aria-label="Salin ringkasan draft"
            className="press-tactile inline-flex min-h-10 items-center gap-1.5 rounded border border-[#2F3644] bg-[#15181E] px-2.5 text-xs font-semibold text-[#ECEEF2] hover:border-[#E2B455] hover:text-[#E2B455] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Copy className="h-4 w-4" aria-hidden="true" />
            <span className="hidden md:inline">Salin</span>
          </button>
          <button
            type="button"
            onClick={onSaveDraft}
            disabled={filledCounts.allyPicks + filledCounts.enemyPicks === 0}
            className="press-tactile inline-flex min-h-10 items-center gap-1.5 rounded border border-[#2F3644] bg-[#15181E] px-2.5 text-xs font-semibold text-[#ECEEF2] hover:border-[#4CC38A] hover:text-[#4CC38A] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <BookmarkPlus className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Simpan</span>
          </button>
          <button
            type="button"
            onClick={onUndoDraft}
            disabled={!canUndo}
            title="Urungkan langkah draft terakhir"
            aria-label="Urungkan langkah terakhir"
            className="press-tactile inline-flex min-h-10 items-center gap-1 rounded border border-[#2F3644] bg-[#15181E] px-2.5 text-xs font-semibold text-[#ECEEF2] hover:border-[#E2B455] hover:text-[#E2B455] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Undo2 className="h-4 w-4" aria-hidden="true" />
            <span className="hidden lg:inline">Undo</span>
          </button>
          <button
            type="button"
            onClick={onResetDraft}
            disabled={filledCounts.total === 0}
            className="press-tactile inline-flex min-h-10 items-center gap-1.5 rounded border border-[#2F3644] bg-[#15181E] px-2.5 text-xs font-semibold text-[#ECEEF2] hover:border-[#E05263] hover:text-[#E05263] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Reset</span>
          </button>
        </div>
      </div>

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

      {/* Mode Cepat: ketik beruntun + Enter / 1-tap tanpa buka-tutup modal */}
      {!simConfig?.enabled && (
        <QuickDraftBar
          draft={draft}
          heroes={heroes}
          statsByHeroId={statsByHeroId}
          usedSlugs={usedSlugs}
          onQuickFillSlot={onQuickFillSlot}
          focusTrigger={quickFocusTrigger}
        />
      )}

      {/* Desktop 3-Column Broadcast Layout: BLUE SIDE | COMMAND CENTER | RED SIDE */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[260px_minmax(0,1fr)_260px] xl:grid-cols-[290px_minmax(0,1fr)_290px]">
        {/* Mobile paired Blue vs Red header + picks (hidden on lg+) */}
        <div className="overflow-hidden rounded-md border border-[#262B36] bg-[#15181E] lg:hidden">
          <div className="grid grid-cols-[1fr_auto_1fr] items-center border-b border-[#262B36] bg-[#111318] px-2.5 py-1.5">
            <span className="font-display text-sm font-bold uppercase tracking-wider text-[#4D93F6]">
              Tim {filledCounts.allyPicks}/5
            </span>
            <span className="font-display px-2 text-xs font-bold tracking-widest text-[#676E7D]">VS</span>
            <span className="font-display text-right text-sm font-bold uppercase tracking-wider text-[#E05263]">
              {filledCounts.enemyPicks}/5 Musuh
            </span>
          </div>
          <div className="grid grid-cols-[1fr_1px_1fr] border-b border-[#262B36] bg-[#12151B]">
            <div className="grid grid-cols-5 gap-1 p-1.5">
              {draft.allyBans.map((slug, idx) => (
                <BanSlot
                  key={`m-ab-${idx}`}
                  side="ally"
                  slotIndex={idx}
                  hero={slug ? heroesBySlug.get(slug) : null}
                  isNext={nextStep?.group === 'allyBans' && nextStep?.index === idx}
                  onClick={() => onOpenSlot({ group: 'allyBans', index: idx, label: `Ban Tim ${idx + 1}`, tone: 'ban' })}
                />
              ))}
            </div>
            <div className="bg-[#262B36]" aria-hidden="true" />
            <div className="grid grid-cols-5 gap-1 p-1.5">
              {draft.enemyBans.map((slug, idx) => (
                <BanSlot
                  key={`m-eb-${idx}`}
                  side="enemy"
                  slotIndex={idx}
                  hero={slug ? heroesBySlug.get(slug) : null}
                  isNext={nextStep?.group === 'enemyBans' && nextStep?.index === idx}
                  onClick={() => onOpenSlot({ group: 'enemyBans', index: idx, label: `Ban Musuh ${idx + 1}`, tone: 'ban' })}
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
                  />
                )
              })}
            </div>
            <div className="bg-[#262B36]" aria-hidden="true" />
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
                  />
                )
              })}
            </div>
          </div>
        </div>

        {/* Desktop LEFT: Blue Side (Tim) */}
        <aside aria-label="Pick Tim (Blue Side)" className="hidden space-y-2 lg:block">
          <div className="flex items-center justify-between border-b-2 border-[#4D93F6] pb-1">
            <h1 className="font-display text-lg font-bold uppercase tracking-wider text-white">
              Blue · Tim
            </h1>
            <span className="font-display text-base font-bold text-[#4D93F6] tabular-nums">
              {filledCounts.allyPicks}/5
            </span>
          </div>
          <div className="grid grid-cols-5 gap-1">
            {draft.allyBans.map((slug, idx) => (
              <BanSlot
                key={`d-ab-${idx}`}
                side="ally"
                slotIndex={idx}
                hero={slug ? heroesBySlug.get(slug) : null}
                isNext={nextStep?.group === 'allyBans' && nextStep?.index === idx}
                onClick={() => onOpenSlot({ group: 'allyBans', index: idx, label: `Ban Tim ${idx + 1}`, tone: 'ban' })}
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
                />
              )
            })}
          </div>
        </aside>

        {/* CENTER: Command Center */}
        <div ref={panelRef} className="min-w-0 space-y-3">
          {filledCounts.allyPicks === 5 && filledCounts.enemyPicks === 5 && (
            <div className="anim-row-in flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#4CC38A]/55 bg-[#121E18] px-3 py-2 text-xs">
              <span className="font-semibold text-[#A8E3C6]">
                Draft 5v5 lengkap — siap bertanding!
              </span>
              <button
                type="button"
                onClick={() => {
                  setOpenPlanToken((n) => n + 1)
                  panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
                }}
                className="press-tactile inline-flex min-h-8 items-center gap-1.5 rounded bg-[#4CC38A] px-2.5 text-[11px] font-bold text-[#0B1611]"
              >
                <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                Lihat Gameplan
              </button>
            </div>
          )}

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
            openPlanToken={openPlanToken}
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
        <aside aria-label="Pick Musuh (Red Side)" className="hidden space-y-2 lg:block">
          <div className="flex items-center justify-between border-b-2 border-[#E05263] pb-1">
            <span className="font-display text-base font-bold text-[#E05263] tabular-nums">
              {filledCounts.enemyPicks}/5
            </span>
            <span className="font-display text-lg font-bold uppercase tracking-wider text-white">
              Musuh · Red
            </span>
          </div>
          <div className="grid grid-cols-5 gap-1">
            {draft.enemyBans.map((slug, idx) => (
              <BanSlot
                key={`d-eb-${idx}`}
                side="enemy"
                slotIndex={idx}
                hero={slug ? heroesBySlug.get(slug) : null}
                isNext={nextStep?.group === 'enemyBans' && nextStep?.index === idx}
                onClick={() => onOpenSlot({ group: 'enemyBans', index: idx, label: `Ban Musuh ${idx + 1}`, tone: 'ban' })}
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
                />
              )
            })}
          </div>
        </aside>
      </div>
    </div>
  )
}
