import { useMemo } from 'react'
import { Ban, BookmarkPlus, Play, RotateCcw, Shield, Star, Swords } from 'lucide-react'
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

function BanSlot({ slotIndex, side, hero, onClick }) {
  const sideLabel = side === 'ally' ? 'Tim' : 'Musuh'
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Ban ${sideLabel} ${slotIndex + 1}${hero ? `: ${hero.name}` : ' (kosong)'}`}
      className={`group flex min-h-12 w-full flex-col items-center justify-center rounded-lg border p-1 transition-colors ${
        hero
          ? 'border-amber-500/50 bg-amber-500/10 text-amber-100'
          : 'border-dashed border-[#2c3d59] bg-[#0f172a]/70 text-slate-500 hover:border-amber-500/40 hover:text-amber-300'
      }`}
    >
      {hero ? (
        <div className="relative flex w-full flex-col items-center gap-0.5">
          <div className="relative">
            <HeroAvatar hero={hero} size="sm" className="opacity-85 grayscale-[35%]" />
            <Ban
              className="absolute -right-1 -top-1 h-3.5 w-3.5 rounded-full bg-[#0B1120] text-amber-400"
              aria-hidden="true"
            />
          </div>
          <span className="max-w-full truncate px-0.5 text-[10px] font-medium text-amber-200">
            {hero.name}
          </span>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-0.5">
          <Ban className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="text-[10px] font-medium tabular-nums">B{slotIndex + 1}</span>
        </div>
      )}
    </button>
  )
}

function PickSlot({ index, side, hero, stat, isPoolHero, onClick }) {
  const isAlly = side === 'ally'
  const sideLabel = isAlly ? 'Tim' : 'Musuh'
  const activeBorder = isAlly
    ? 'border-sky-400/55 bg-sky-500/10'
    : 'border-rose-400/55 bg-rose-500/10'
  const emptyHover = isAlly
    ? 'hover:border-sky-400/50 hover:bg-sky-500/5'
    : 'hover:border-rose-400/50 hover:bg-rose-500/5'
  const badgeColor = isAlly ? 'text-sky-300 bg-sky-500/15' : 'text-rose-300 bg-rose-500/15'

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Pick ${sideLabel} ${index + 1}${hero ? `: ${hero.name}` : ' (kosong)'}`}
      className={`flex min-h-14 w-full items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left transition-colors ${
        hero ? activeBorder : `border-dashed border-[#2c3d59] bg-[#111827] ${emptyHover}`
      }`}
    >
      {hero ? (
        <>
          <HeroAvatar hero={hero} size="md" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1">
              <span className="truncate text-sm font-semibold text-[#F1F5F9]">{hero.name}</span>
              {isPoolHero && (
                <Star
                  className="h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-400"
                  aria-label="Hero andalan"
                />
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#94A3B8]">
              <span className="truncate">
                {hero.lanes?.map((l) => l.replace(' Lane', '')).join('/') || hero.roles?.[0] || 'Flex'}
              </span>
              {stat && stat.win_rate != null && (
                <span className="tabular-nums text-slate-300">
                  WR {Number(stat.win_rate).toFixed(1)}%
                </span>
              )}
            </div>
          </div>
        </>
      ) : (
        <>
          <span
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-xs font-bold tabular-nums ${badgeColor}`}
          >
            {isAlly ? 'A' : 'E'}{index + 1}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-slate-300">
              Pick {sideLabel} {index + 1}
            </p>
            <p className="text-[11px] text-slate-500">Ketuk untuk pilih</p>
          </div>
        </>
      )}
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
    <div className="space-y-4">
      {/* Toolbar: Rank Tier + Reset Draft */}
      <section className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#24324B] bg-[#111827] p-3">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <label htmlFor="rank-tier-select" className="text-xs font-semibold text-[#94A3B8]">
            Rank Tier
          </label>
          <select
            id="rank-tier-select"
            value={rankTier}
            onChange={(e) => onRankTierChange(e.target.value)}
            className="min-h-11 rounded-lg border border-[#24324B] bg-[#0B1120] px-3 text-xs font-semibold text-[#F1F5F9] focus:border-sky-400 focus:outline-none"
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
          <span className="hidden text-[11px] text-slate-400 sm:inline">
            Patch <span className="font-semibold text-slate-200 tabular-nums">{activePatch?.id || '-'}</span>
            {activePatch?.active_window ? ` · ${activePatch.active_window}` : ''}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onSaveDraft}
            disabled={filledCounts.allyPicks + filledCounts.enemyPicks === 0}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 text-xs font-semibold text-emerald-200 transition-colors hover:bg-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <BookmarkPlus className="h-4 w-4" aria-hidden="true" />
            Simpan
          </button>
          <button
            type="button"
            onClick={onResetDraft}
            disabled={filledCounts.total === 0}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[#24324B] bg-[#182235] px-3.5 text-xs font-semibold text-slate-100 transition-colors hover:border-rose-400/50 hover:bg-rose-500/15 hover:text-rose-200 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Reset Draft
          </button>
        </div>
      </section>

      {/* Indikator Giliran Draft Interaktif */}
      {nextStep && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3.5 py-2 text-xs text-sky-100">
          <span>
            Giliran berikutnya:{' '}
            <strong className="font-semibold text-white">{nextStep.label}</strong>
          </span>
          <button
            type="button"
            onClick={() => onOpenSlot(nextStep)}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-sky-400/50 bg-sky-500/20 px-3 text-xs font-semibold text-sky-100 hover:bg-sky-500/30"
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            Isi {nextStep.label}
          </button>
        </div>
      )}

      {/* Banner opsional jika Hero Pool masih kosong */}
      {!hasHeroPool && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
          <p className="min-w-0 flex-1">
            Hero Pool masih kosong. Tandai hero andalanmu agar rekomendasi di Fase 4 nanti sesuai gaya mainmu.
          </p>
          <button
            type="button"
            onClick={onGoToHeroPool}
            className="min-h-11 shrink-0 rounded-lg border border-amber-400/40 bg-amber-500/20 px-3 text-xs font-semibold text-amber-100 hover:bg-amber-500/30"
          >
            Atur Hero Pool
          </button>
        </div>
      )}

      {/* Ban Row (Kiri Tim / Kanan Musuh) */}
      <section aria-label="Slot Ban" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-[#24324B] bg-[#111827] p-3">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-sky-300">
              <Ban className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              Ban Tim
            </h2>
            <span className="text-[11px] text-slate-400 tabular-nums">
              {draft.allyBans.filter(Boolean).length}/5
            </span>
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {draft.allyBans.map((slug, idx) => (
              <BanSlot
                key={`ally-ban-${idx}`}
                side="ally"
                slotIndex={idx}
                hero={slug ? heroesBySlug.get(slug) : null}
                onClick={() => onOpenSlot({ group: 'allyBans', index: idx, label: `Ban Tim ${idx + 1}`, tone: 'ban' })}
              />
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-[#24324B] bg-[#111827] p-3">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-rose-300">
              <Ban className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              Ban Musuh
            </h2>
            <span className="text-[11px] text-slate-400 tabular-nums">
              {draft.enemyBans.filter(Boolean).length}/5
            </span>
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {draft.enemyBans.map((slug, idx) => (
              <BanSlot
                key={`enemy-ban-${idx}`}
                side="enemy"
                slotIndex={idx}
                hero={slug ? heroesBySlug.get(slug) : null}
                onClick={() => onOpenSlot({ group: 'enemyBans', index: idx, label: `Ban Musuh ${idx + 1}`, tone: 'ban' })}
              />
            ))}
          </div>
        </div>
      </section>

      {/* Pick Grid 5v5 */}
      <section aria-label="Slot Pick 5v5" className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="rounded-2xl border border-[#24324B] bg-[#111827] p-3">
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold text-sky-300">
              <Shield className="h-4 w-4" aria-hidden="true" />
              Pick Tim (Sekutu)
            </h2>
            <span className="text-xs font-medium text-slate-400 tabular-nums">
              {filledCounts.allyPicks}/5
            </span>
          </div>
          <div className="space-y-2">
            {draft.allyPicks.map((slug, idx) => {
              const hero = slug ? heroesBySlug.get(slug) : null
              const stat = hero ? statsByHeroId.get(hero.id) : null
              return (
                <PickSlot
                  key={`ally-pick-${idx}`}
                  side="ally"
                  index={idx}
                  hero={hero}
                  stat={stat}
                  isPoolHero={Boolean(hero && heroPoolSlugs.has(hero.slug))}
                  onClick={() => onOpenSlot({ group: 'allyPicks', index: idx, label: `Pick Tim ${idx + 1}`, tone: 'ally' })}
                />
              )
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-[#24324B] bg-[#111827] p-3">
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold text-rose-300">
              <Swords className="h-4 w-4" aria-hidden="true" />
              Pick Musuh (Lawan)
            </h2>
            <span className="text-xs font-medium text-slate-400 tabular-nums">
              {filledCounts.enemyPicks}/5
            </span>
          </div>
          <div className="space-y-2">
            {draft.enemyPicks.map((slug, idx) => {
              const hero = slug ? heroesBySlug.get(slug) : null
              const stat = hero ? statsByHeroId.get(hero.id) : null
              return (
                <PickSlot
                  key={`enemy-pick-${idx}`}
                  side="enemy"
                  index={idx}
                  hero={hero}
                  stat={stat}
                  isPoolHero={Boolean(hero && heroPoolSlugs.has(hero.slug))}
                  onClick={() => onOpenSlot({ group: 'enemyPicks', index: idx, label: `Pick Musuh ${idx + 1}`, tone: 'enemy' })}
                />
              )
            })}
          </div>
        </div>
      </section>

      {/* Panel Rekomendasi Pick, Smart Ban & Adaptive Build (Fase 4) */}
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
  )
}
