import { useEffect, useMemo, useRef, useState } from 'react'
import { Search, Zap } from 'lucide-react'
import { HeroAvatar } from './HeroAvatar'
import { computeTierPower } from './TierBadge'

export function QuickDraftBar({
  heroes,
  statsByHeroId,
  usedSlugs,
  nextTurn = null,
  isFirstPick = true,
  onToggleFirstPick,
  onQuickFillSlot,
  focusTrigger = 0,
}) {
  const [query, setQuery] = useState('')
  const inputRef = useRef(null)

  useEffect(() => {
    if (focusTrigger > 0) {
      inputRef.current?.focus()
    }
  }, [focusTrigger])

  const isEffectiveBan = nextTurn?.type === 'ban'

  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase()
    return heroes
      .filter((hero) => {
        if (usedSlugs.has(hero.slug)) return false
        if (!q) return true
        return (
          hero.name.toLowerCase().includes(q) ||
          hero.slug.toLowerCase().includes(q) ||
          (Array.isArray(hero.aliases) && hero.aliases.some((a) => a.toLowerCase().includes(q)))
        )
      })
      .sort((a, b) => {
        if (q) {
          const aStarts = a.name.toLowerCase().startsWith(q) || a.slug.startsWith(q) ? 0 : 1
          const bStarts = b.name.toLowerCase().startsWith(q) || b.slug.startsWith(q) ? 0 : 1
          if (aStarts !== bStarts) return aStarts - bStarts
        } else if (isEffectiveBan) {
          const aBan = Number(statsByHeroId?.get(a.id)?.ban_rate || 0)
          const bBan = Number(statsByHeroId?.get(b.id)?.ban_rate || 0)
          if (bBan !== aBan) return bBan - aBan
        }
        const aPower = computeTierPower(statsByHeroId?.get(a.id) || null)
        const bPower = computeTierPower(statsByHeroId?.get(b.id) || null)
        if (bPower !== aPower) return bPower - aPower
        return a.name.localeCompare(b.name)
      })
      .slice(0, 8)
  }, [heroes, statsByHeroId, usedSlugs, query, isEffectiveBan])

  function commitPick(slug) {
    if (!slug || !nextTurn) return
    onQuickFillSlot(nextTurn.group, slug, nextTurn.index)
    setQuery('')
    inputRef.current?.focus()
  }

  const flowBadgeClass = !nextTurn
    ? 'border-[#4CC38A]/60 bg-[#4CC38A]/15 text-[#8CD5B2]'
    : nextTurn.tone === 'enemy'
      ? 'border-[#E05263] bg-[#E05263]/20 text-[#F4A6AF]'
      : nextTurn.tone === 'ally'
        ? 'border-[#4D93F6] bg-[#4D93F6]/20 text-[#9CC0F8]'
        : 'border-[#E2B455] bg-[#E2B455]/20 text-[#F1D28A]'

  return (
    <section
      aria-label="Input Draft Cepat Alur ML"
      className="space-y-2 rounded-md border border-[#2C3341] bg-[#14171D] p-2.5"
    >
      <div className="flex flex-wrap items-center gap-2">
        {/* Badge langkah aktif Alur ML */}
        <span
          className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded border px-2.5 text-[11px] font-bold tabular-nums ${flowBadgeClass}`}
        >
          <Zap className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{nextTurn ? `Alur ML · ${nextTurn.stepNumber}/${nextTurn.totalSteps}` : 'Draft Selesai'}</span>
        </span>

        {/* Toggle First Pick / Second Pick tepat di sebelah Alur ML */}
        <div
          role="radiogroup"
          aria-label="Urutan giliran tim"
          className="inline-flex shrink-0 overflow-hidden rounded border border-[#2F3644] bg-[#0E1013]"
        >
          <button
            type="button"
            role="radio"
            aria-checked={isFirstPick}
            onClick={() => {
              if (!isFirstPick) onToggleFirstPick?.(true)
              inputRef.current?.focus()
            }}
            className={`press-tactile min-h-9 px-2.5 text-[11px] font-semibold ${
              isFirstPick
                ? 'bg-[#4D93F6]/22 text-[#9CC0F8]'
                : 'text-[#9A9FA9] hover:text-white'
            }`}
          >
            First Pick
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={!isFirstPick}
            onClick={() => {
              if (isFirstPick) onToggleFirstPick?.(false)
              inputRef.current?.focus()
            }}
            className={`press-tactile min-h-9 border-l border-[#2F3644] px-2.5 text-[11px] font-semibold ${
              !isFirstPick
                ? 'bg-[#E05263]/22 text-[#F4A6AF]'
                : 'text-[#9A9FA9] hover:text-white'
            }`}
          >
            Second Pick
          </button>
        </div>

        {/* Always-ready quick search input */}
        <div className="relative min-w-[180px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#676E7D]" aria-hidden="true" />
          <label htmlFor="quick-draft-input" className="sr-only">
            {nextTurn ? `Ketik hero untuk ${nextTurn.label}` : 'Semua slot draft sudah penuh'}
          </label>
          <input
            id="quick-draft-input"
            ref={inputRef}
            type="search"
            disabled={!nextTurn}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
              e.preventDefault()
              if (suggestions[0]) commitPick(suggestions[0].slug)
            }}
            placeholder={
              nextTurn
                ? `${nextTurn.label}: ketik nama/alias + Enter`
                : 'Semua slot draft sudah penuh'
            }
            autoComplete="off"
            className="min-h-9 w-full rounded border border-[#2F3644] bg-[#0E1013] pl-8 pr-2.5 text-xs text-[#ECEEF2] placeholder:text-[#676E7D] focus:border-[#E2B455] focus:outline-none disabled:opacity-50"
          />
        </div>
      </div>

      {/* 1-row quick tap suggestion strip (ban rate saat fase ban, tier saat pick) */}
      {nextTurn && suggestions.length > 0 && (
        <div className="flex gap-1.5 overflow-x-auto pb-0.5">
          {suggestions.map((hero, idx) => (
            <button
              key={hero.slug}
              type="button"
              onClick={() => commitPick(hero.slug)}
              className={`press-tactile inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded border py-0.5 pl-1 pr-2 text-[11px] font-semibold ${
                idx === 0 && query.trim()
                  ? 'border-[#E2B455] bg-[#E2B455]/18 text-[#F1D28A]'
                  : isEffectiveBan
                    ? 'border-[#4A262D] bg-[#161113] text-[#ECEEF2] hover:border-[#E05263]'
                    : 'border-[#272C37] bg-[#0E1013] text-[#ECEEF2] hover:border-[#4D93F6]'
              }`}
            >
              <HeroAvatar hero={hero} size="xs" className="h-6 w-6 rounded-sm border-0" />
              <span className="max-w-[92px] truncate">{hero.name}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  )
}
