import { useMemo } from 'react'
import { Ban, BookmarkPlus, Play, RotateCcw, Star } from 'lucide-react'
import { ACTIVE_RANK_TIERS, UNAVAILABLE_RANK_TIERS } from '../lib/dataCache'
import { HeroAvatar } from '../components/HeroAvatar'
import { RecommendationPanel } from '../components/RecommendationPanel'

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
          ? 'border-[#544425] bg-[#1C1812]'
          : isNext
            ? 'border-[#E2B455] bg-[#221D13] text-[#E2B455]'
            : 'border-[#262B36] bg-[#111318] text-[#5C6372] hover:border-[#3A4252]'
      }`}
    >
      {hero ? (
        <>
          <HeroAvatar hero={hero} size="xs" className="h-full w-full rounded-none border-0 opacity-65 grayscale-[60%]" />
          <span
            className="absolute inset-0 flex items-center justify-center bg-black/35"
            aria-hidden="true"
          >
            <Ban className="h-3.5 w-3.5 text-[#E2B455]" />
          </span>
        </>
      ) : (
        <span className="font-display text-[11px] font-semibold tracking-wider tabular-nums">
          B{slotIndex + 1}
        </span>
      )}
    </button>
  )
}

function CompactPickRow({ index, side, hero, stat, isPoolHero, isNext, onClick }) {
  const isAlly = side === 'ally'
  const sideLabel = isAlly ? 'Tim' : 'Musuh'
  const nextStyle = isAlly
    ? 'border-[#4D93F6] bg-[#141D2B]'
    : 'border-[#E05263] bg-[#251519]'
  const filledStyle = isAlly
    ? 'border-[#2C4266] bg-[#131922] hover:border-[#4D93F6]'
    : 'border-[#562A32] bg-[#1D1316] hover:border-[#E05263]'

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Pick ${sideLabel} ${index + 1}${hero ? `: ${hero.name}` : ' (kosong)'}`}
      className={`press-tactile flex min-h-12 w-full items-center gap-2 rounded border px-2 py-1.5 ${
        isAlly ? 'text-left' : 'flex-row-reverse text-right'
      } ${
        hero
          ? filledStyle
          : isNext
            ? nextStyle
            : 'border-[#232732] bg-[#111318] hover:border-[#3A4252]'
      }`}
    >
      {hero ? (
        <HeroAvatar hero={hero} size="sm" />
      ) : (
        <span
          className={`font-display flex h-9 w-9 shrink-0 items-center justify-center rounded border text-xs font-bold tracking-wider tabular-nums ${
            isAlly
              ? 'border-[#26344D] bg-[#151A24] text-[#4D93F6]'
              : 'border-[#44232A] bg-[#1A1316] text-[#E05263]'
          }`}
        >
          {isAlly ? `A${index + 1}` : `E${index + 1}`}
        </span>
      )}

      <div className="min-w-0 flex-1">
        {hero ? (
          <>
            <div className={`flex items-center gap-1 ${isAlly ? '' : 'justify-end'}`}>
              {isPoolHero && isAlly && (
                <Star className="h-3 w-3 shrink-0 fill-[#E2B455] text-[#E2B455]" aria-label="Hero andalan" />
              )}
              <span className="truncate text-xs font-semibold text-[#ECEEF2] sm:text-[13px]">
                {hero.name}
              </span>
              {isPoolHero && !isAlly && (
                <Star className="h-3 w-3 shrink-0 fill-[#E2B455] text-[#E2B455]" aria-label="Hero andalan" />
              )}
            </div>
            <p className="truncate text-[10px] text-[#9A9FA9] tabular-nums">
              {hero.lanes?.[0]?.replace(' Lane', '') || hero.roles?.[0] || 'Flex'}
              {stat?.win_rate != null ? ` · ${Number(stat.win_rate).toFixed(1)}%` : ''}
            </p>
          </>
        ) : (
          <p className={`text-[11px] font-medium ${isNext ? 'text-[#ECEEF2]' : 'text-[#676E7D]'}`}>
            {isNext ? 'Pilih hero' : `Slot ${index + 1}`}
          </p>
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
  onSaveDraft,
  onResetDraft,
  onGoToHeroPool,
  activePatch,
}) {
  const filledCounts = useMemo(() => {
    const allyPicks = draft.allyPicks.filter(Boolean).length
    const enemyPicks = draft.enemyPicks.filter(Boolean).length
    const bans = draft.allyBans.filter(Boolean).length + draft.enemyBans.filter(Boolean).length
    return { allyPicks, enemyPicks, bans, total: allyPicks + enemyPicks + bans }
  }, [draft])

  const nextStep = useMemo(() => getNextDraftStep(draft), [draft])
  const hasHeroPool = heroPoolSlugs.size > 0

  return (
    <div className="anim-tab space-y-3">
      {/* Unified Control Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#262B36] pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="rank-tier-select" className="sr-only">
            Rank Tier
          </label>
          <select
            id="rank-tier-select"
            value={rankTier}
            onChange={(e) => onRankTierChange(e.target.value)}
            className="min-h-11 rounded-md border border-[#2F3644] bg-[#15181E] px-2.5 text-xs font-semibold text-[#ECEEF2]"
          >
            {ACTIVE_RANK_TIERS.map((tier) => (
              <option key={tier.id} value={tier.id}>
                {tier.label}
              </option>
            ))}
            {UNAVAILABLE_RANK_TIERS.map((tier) => (
              <option key={tier.id} value={tier.id} disabled>
                {tier.label} (Segera hadir)
              </option>
            ))}
          </select>

          {nextStep && (
            <button
              type="button"
              onClick={() => onOpenSlot(nextStep)}
              className="press-tactile inline-flex min-h-11 items-center gap-1.5 rounded-md border border-[#E2B455]/60 bg-[#E2B455]/12 px-3 text-xs font-semibold text-[#F1D28A] hover:bg-[#E2B455]/20"
            >
              <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              <span>{nextStep.label}</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onSaveDraft}
            disabled={filledCounts.allyPicks + filledCounts.enemyPicks === 0}
            className="press-tactile inline-flex min-h-11 items-center gap-1.5 rounded-md border border-[#2F3644] bg-[#15181E] px-2.5 text-xs font-semibold text-[#ECEEF2] hover:border-[#4CC38A] hover:text-[#4CC38A] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <BookmarkPlus className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Simpan</span>
          </button>
          <button
            type="button"
            onClick={onResetDraft}
            disabled={filledCounts.total === 0}
            className="press-tactile inline-flex min-h-11 items-center gap-1.5 rounded-md border border-[#2F3644] bg-[#15181E] px-2.5 text-xs font-semibold text-[#ECEEF2] hover:border-[#E05263] hover:text-[#E05263] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Desktop 2-column broadcast desk: Board (kiri) + Rekomendasi (kanan) */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12 lg:items-start lg:gap-4">
        <div className="space-y-3 lg:col-span-7">
          {/* Side-by-Side 5v5 Broadcast Board */}
          <section aria-label="Papan Draft 5v5" className="overflow-hidden rounded-lg border border-[#262B36] bg-[#15181E]">
        {/* Header Bar Blue vs Red */}
        <div className="grid grid-cols-[1fr_auto_1fr] items-center border-b border-[#262B36] bg-[#111318] px-2.5 py-2">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-sm bg-[#4D93F6]" aria-hidden="true" />
            <h1 className="font-display text-sm font-bold uppercase tracking-wider text-[#ECEEF2]">
              Tim · <span className="tabular-nums text-[#4D93F6]">{filledCounts.allyPicks}/5</span>
            </h1>
          </div>
          <span className="font-display px-2 text-xs font-bold tracking-widest text-[#676E7D]">
            VS
          </span>
          <div className="flex items-center justify-end gap-2">
            <span className="font-display text-sm font-bold uppercase tracking-wider text-[#ECEEF2]">
              <span className="tabular-nums text-[#E05263]">{filledCounts.enemyPicks}/5</span> · Musuh
            </span>
            <span className="h-2 w-2 rounded-sm bg-[#E05263]" aria-hidden="true" />
          </div>
        </div>

        {/* Integrated Ban Strip */}
        <div className="grid grid-cols-[1fr_1px_1fr] border-b border-[#262B36] bg-[#12151B]">
          <div className="grid grid-cols-5 gap-1 p-1.5">
            {draft.allyBans.map((slug, idx) => (
              <BanSlot
                key={`ally-ban-${idx}`}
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
                key={`enemy-ban-${idx}`}
                side="enemy"
                slotIndex={idx}
                hero={slug ? heroesBySlug.get(slug) : null}
                isNext={nextStep?.group === 'enemyBans' && nextStep?.index === idx}
                onClick={() => onOpenSlot({ group: 'enemyBans', index: idx, label: `Ban Musuh ${idx + 1}`, tone: 'ban' })}
              />
            ))}
          </div>
        </div>

        {/* 5v5 Pick Rows */}
        <div className="grid grid-cols-[1fr_1px_1fr]">
          <div className="space-y-1.5 p-2">
            {draft.allyPicks.map((slug, idx) => {
              const hero = slug ? heroesBySlug.get(slug) : null
              const stat = hero ? statsByHeroId.get(hero.id) : null
              return (
                <CompactPickRow
                  key={`ally-pick-${idx}`}
                  side="ally"
                  index={idx}
                  hero={hero}
                  stat={stat}
                  isPoolHero={Boolean(hero && heroPoolSlugs.has(hero.slug))}
                  isNext={nextStep?.group === 'allyPicks' && nextStep?.index === idx}
                  onClick={() => onOpenSlot({ group: 'allyPicks', index: idx, label: `Pick Tim ${idx + 1}`, tone: 'ally' })}
                />
              )
            })}
          </div>

          <div className="bg-[#262B36]" aria-hidden="true" />

          <div className="space-y-1.5 p-2">
            {draft.enemyPicks.map((slug, idx) => {
              const hero = slug ? heroesBySlug.get(slug) : null
              const stat = hero ? statsByHeroId.get(hero.id) : null
              return (
                <CompactPickRow
                  key={`enemy-pick-${idx}`}
                  side="enemy"
                  index={idx}
                  hero={hero}
                  stat={stat}
                  isPoolHero={Boolean(hero && heroPoolSlugs.has(hero.slug))}
                  isNext={nextStep?.group === 'enemyPicks' && nextStep?.index === idx}
                  onClick={() => onOpenSlot({ group: 'enemyPicks', index: idx, label: `Pick Musuh ${idx + 1}`, tone: 'enemy' })}
                />
              )
            })}
          </div>
        </div>
      </section>

      {!hasHeroPool && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#3E3522] bg-[#191610] px-3 py-2 text-xs text-[#DFC487]">
          <span>Hero Pool kosong — tandai hero andalanmu agar rekomendasi memprioritaskan kenyamananmu.</span>
          <button
            type="button"
            onClick={onGoToHeroPool}
            className="press-tactile min-h-10 shrink-0 rounded border border-[#E2B455]/50 px-3 text-xs font-semibold text-[#F1D28A] hover:bg-[#E2B455]/15"
          >
            Atur Pool
          </button>
        </div>
      )}
        </div>

        {/* Flat Recommendation Desk (sticky side-by-side di desktop) */}
        <div className="lg:sticky lg:top-16 lg:col-span-5">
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
          />
        </div>
      </div>
    </div>
  )
}
