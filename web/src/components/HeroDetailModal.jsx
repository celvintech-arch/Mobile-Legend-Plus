import { useEffect, useMemo } from 'react'
import { Shield, Sparkles, Swords, X } from 'lucide-react'
import { HeroAvatar } from './HeroAvatar'

const DAMAGE_LABEL = {
  magic: { text: 'Magic', style: 'border-violet-500/40 bg-violet-500/15 text-violet-200' },
  physical: { text: 'Physical', style: 'border-amber-500/40 bg-amber-500/15 text-amber-200' },
  mixed: { text: 'Mixed', style: 'border-teal-500/40 bg-teal-500/15 text-teal-200' },
}

const SPIKE_LABEL = {
  early: 'Early Game',
  mid: 'Mid Game',
  late: 'Late Game',
  balanced: 'Balanced',
}

export function HeroDetailModal({
  hero,
  stat,
  heroesById,
  heroTags = [],
  heroMatchups = [],
  rankTier = 'all',
  onClose,
}) {
  useEffect(() => {
    if (!hero) return
    function onKey(e) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [hero, onClose])

  const details = useMemo(() => {
    if (!hero) return null

    const tags = heroTags
      .filter((t) => t.hero_id === hero.id)
      .sort((a, b) => (Number(b.weight) || 1) - (Number(a.weight) || 1))

    const strongAgainst = heroMatchups
      .filter((m) => m.relation_type === 'counter' && m.hero_id === hero.id && Number(m.delta_score) > 0)
      .sort((a, b) => Number(b.delta_score) - Number(a.delta_score))
      .slice(0, 5)
      .map((m) => ({ ...m, other: heroesById.get(m.target_hero_id) }))
      .filter((m) => m.other)

    const counteredBy = heroMatchups
      .filter((m) => m.relation_type === 'counter' && m.target_hero_id === hero.id && Number(m.delta_score) > 0)
      .sort((a, b) => Number(b.delta_score) - Number(a.delta_score))
      .slice(0, 5)
      .map((m) => ({ ...m, other: heroesById.get(m.hero_id) }))
      .filter((m) => m.other)

    const synergies = heroMatchups
      .filter((m) => m.relation_type === 'synergy' && (m.hero_id === hero.id || m.target_hero_id === hero.id))
      .sort((a, b) => Number(b.delta_score) - Number(a.delta_score))
      .slice(0, 5)
      .map((m) => ({
        ...m,
        other: heroesById.get(m.hero_id === hero.id ? m.target_hero_id : m.hero_id),
      }))
      .filter((m) => m.other)

    return { tags, strongAgainst, counteredBy, synergies }
  }, [hero, heroTags, heroMatchups, heroesById])

  if (!hero || !details) return null

  const dmgMeta = DAMAGE_LABEL[(hero.damage_type || '').toLowerCase()] || DAMAGE_LABEL.physical

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/75 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="hero-detail-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="flex max-h-[88dvh] w-full flex-col rounded-t-2xl border border-[#24324B] bg-[#111827] shadow-2xl sm:max-w-lg sm:rounded-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#24324B] p-4">
          <div className="flex min-w-0 items-center gap-3">
            <HeroAvatar hero={hero} size="lg" />
            <div className="min-w-0">
              <h2 id="hero-detail-title" className="truncate text-base font-bold text-white">
                {hero.name}
              </h2>
              <p className="truncate text-xs text-[#94A3B8]">
                {hero.roles?.join(' · ') || '-'} · {hero.lanes?.join(' / ') || 'Flex'}
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${dmgMeta.style}`}>
                  {dmgMeta.text}
                </span>
                <span className="rounded-full border border-sky-500/35 bg-sky-500/10 px-2 py-0.5 text-[10px] font-medium text-sky-200">
                  {SPIKE_LABEL[hero.power_spike] || hero.power_spike}
                </span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail hero"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[#24324B] bg-[#182235] text-slate-200 hover:bg-slate-700"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4 pb-safe">
          {/* Stats */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl border border-[#24324B] bg-[#0B1120] p-2.5 text-center">
              <p className="text-[10px] uppercase text-[#94A3B8]">Win Rate ({rankTier})</p>
              <p className="mt-0.5 text-base font-bold text-emerald-300 tabular-nums">
                {stat?.win_rate != null ? `${Number(stat.win_rate).toFixed(1)}%` : '-'}
              </p>
            </div>
            <div className="rounded-xl border border-[#24324B] bg-[#0B1120] p-2.5 text-center">
              <p className="text-[10px] uppercase text-[#94A3B8]">Pick Rate</p>
              <p className="mt-0.5 text-base font-bold text-sky-300 tabular-nums">
                {stat?.pick_rate != null ? `${Number(stat.pick_rate).toFixed(2)}%` : '-'}
              </p>
            </div>
            <div className="rounded-xl border border-[#24324B] bg-[#0B1120] p-2.5 text-center">
              <p className="text-[10px] uppercase text-[#94A3B8]">Ban Rate</p>
              <p className="mt-0.5 text-base font-bold text-amber-300 tabular-nums">
                {stat?.ban_rate != null ? `${Number(stat.ban_rate).toFixed(1)}%` : '-'}
              </p>
            </div>
          </div>

          {/* Tags */}
          <div className="space-y-1.5">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[#94A3B8]">
              Tag Mekanik
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {details.tags.map((t) => (
                <span
                  key={t.tag}
                  className="rounded-lg border border-[#24324B] bg-[#0B1120] px-2.5 py-1 text-[11px] font-medium text-slate-200"
                >
                  {t.tag}
                  <span className="ml-1 text-[10px] text-slate-400 tabular-nums">
                    {Number(t.weight).toFixed(1)}
                  </span>
                </span>
              ))}
            </div>
          </div>

          {/* Kuat Melawan */}
          {details.strongAgainst.length > 0 && (
            <div className="space-y-1.5">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-emerald-300">
                <Swords className="h-3.5 w-3.5" aria-hidden="true" />
                Kuat Melawan (Counter)
              </h3>
              <div className="space-y-1.5">
                {details.strongAgainst.map((m) => (
                  <div
                    key={`sa-${m.other.id}-${m.source}`}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[#24324B] bg-[#0B1120] px-3 py-2 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <HeroAvatar hero={m.other} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-white">{m.other.name}</p>
                        {m.reason && <p className="truncate text-[10px] text-[#94A3B8]">{m.reason}</p>}
                      </div>
                    </div>
                    <span className="shrink-0 font-semibold text-emerald-300 tabular-nums">
                      +{Number(m.delta_score).toFixed(2)}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Waspada Melawan */}
          {details.counteredBy.length > 0 && (
            <div className="space-y-1.5">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-rose-300">
                <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                Waspada Melawan
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {details.counteredBy.map((m) => (
                  <span
                    key={`cb-${m.other.id}-${m.source}`}
                    className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1 text-[11px] font-medium text-rose-200"
                  >
                    {m.other.name} ({Number(m.delta_score).toFixed(1)}%)
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Sinergi */}
          {details.synergies.length > 0 && (
            <div className="space-y-1.5">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-sky-300">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Sinergi Populer
              </h3>
              <div className="space-y-1.5">
                {details.synergies.map((m) => (
                  <div
                    key={`syn-${m.other.id}-${m.source}`}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[#24324B] bg-[#0B1120] px-3 py-2 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <HeroAvatar hero={m.other} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-white">{m.other.name}</p>
                        {m.reason && <p className="truncate text-[10px] text-[#94A3B8]">{m.reason}</p>}
                      </div>
                    </div>
                    <span className="shrink-0 font-semibold text-sky-300 tabular-nums">
                      +{Number(m.delta_score).toFixed(1)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
