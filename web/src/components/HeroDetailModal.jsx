import { useEffect, useMemo } from 'react'
import { X } from 'lucide-react'
import { HeroAvatar } from './HeroAvatar'

const DAMAGE_TEXT = {
  magic: 'Magic',
  physical: 'Physical',
  mixed: 'Mixed',
}

const SPIKE_TEXT = {
  early: 'Early',
  mid: 'Mid',
  late: 'Late',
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
      .map((m) => ({ ...m, other: heroesById.get(m.hero_id === hero.id ? m.target_hero_id : m.hero_id) }))
      .filter((m) => m.other)
    return { tags, strongAgainst, counteredBy, synergies }
  }, [hero, heroTags, heroMatchups, heroesById])

  if (!hero || !details) return null

  return (
    <div
      className="anim-overlay fixed inset-0 z-50 flex items-end justify-center bg-black/75 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="hero-detail-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="anim-sheet flex max-h-[86dvh] w-full flex-col rounded-t-lg border border-[#323846] bg-[#15181E] shadow-2xl sm:max-w-lg sm:rounded-lg">
        <div className="flex items-center justify-between gap-3 border-b border-[#262B36] bg-[#111318] p-4">
          <div className="flex min-w-0 items-center gap-3">
            <HeroAvatar hero={hero} size="lg" />
            <div className="min-w-0">
              <h2 id="hero-detail-title" className="font-display truncate text-xl font-bold uppercase tracking-wide text-white">
                {hero.name}
              </h2>
              <p className="truncate text-xs text-[#9A9FA9]">
                {hero.roles?.join(' / ') || '-'} · {hero.lanes?.join(' / ') || 'Flex'} · {DAMAGE_TEXT[hero.damage_type] || hero.damage_type} · {SPIKE_TEXT[hero.power_spike] || hero.power_spike}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail hero"
            className="press-tactile flex h-10 w-10 shrink-0 items-center justify-center rounded border border-[#2F3644] bg-[#1D212A] text-[#ECEEF2]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 divide-y divide-[#232732] overflow-y-auto pb-safe">
          {/* Flat stat strip */}
          <div className="grid grid-cols-3 divide-x divide-[#232732] bg-[#111318]">
            <div className="px-3 py-2.5 text-center">
              <p className="text-[10px] font-medium uppercase tracking-wider text-[#9A9FA9]">Win ({rankTier})</p>
              <p className="font-display mt-0.5 text-xl font-bold text-[#4CC38A] tabular-nums">
                {stat?.win_rate != null ? `${Number(stat.win_rate).toFixed(1)}%` : '-'}
              </p>
            </div>
            <div className="px-3 py-2.5 text-center">
              <p className="text-[10px] font-medium uppercase tracking-wider text-[#9A9FA9]">Pick</p>
              <p className="font-display mt-0.5 text-xl font-bold text-[#4D93F6] tabular-nums">
                {stat?.pick_rate != null ? `${Number(stat.pick_rate).toFixed(2)}%` : '-'}
              </p>
            </div>
            <div className="px-3 py-2.5 text-center">
              <p className="text-[10px] font-medium uppercase tracking-wider text-[#9A9FA9]">Ban</p>
              <p className="font-display mt-0.5 text-xl font-bold text-[#E2B455] tabular-nums">
                {stat?.ban_rate != null ? `${Number(stat.ban_rate).toFixed(1)}%` : '-'}
              </p>
            </div>
          </div>

          <div className="space-y-2 p-4">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#9A9FA9]">Tag Mekanik</h3>
            <div className="flex flex-wrap gap-1.5">
              {details.tags.map((t) => (
                <span key={t.tag} className="rounded border border-[#2F3644] bg-[#0E1013] px-2 py-0.5 text-[11px] text-[#ECEEF2]">
                  {t.tag} <span className="text-[#676E7D] tabular-nums">{Number(t.weight).toFixed(1)}</span>
                </span>
              ))}
            </div>
          </div>

          {details.strongAgainst.length > 0 && (
            <div className="space-y-2 p-4">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#4CC38A]">Kuat Melawan</h3>
              <ul className="divide-y divide-[#232732]">
                {details.strongAgainst.map((m) => (
                  <li key={`sa-${m.other.id}-${m.source}`} className="flex items-center justify-between gap-2 py-1.5 text-xs">
                    <div className="flex min-w-0 items-center gap-2">
                      <HeroAvatar hero={m.other} size="xs" />
                      <span className="truncate font-medium text-[#ECEEF2]">{m.other.name}</span>
                    </div>
                    <span className="font-display shrink-0 text-sm font-bold text-[#4CC38A] tabular-nums">
                      +{Number(m.delta_score).toFixed(2)}%
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {details.counteredBy.length > 0 && (
            <div className="space-y-2 p-4">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#E05263]">Waspada Melawan</h3>
              <p className="text-xs leading-relaxed text-[#ECEEF2]">
                {details.counteredBy.map((m) => `${m.other.name} (${Number(m.delta_score).toFixed(1)}%)`).join(' · ')}
              </p>
            </div>
          )}

          {details.synergies.length > 0 && (
            <div className="space-y-2 p-4">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[#4D93F6]">Sinergi Populer</h3>
              <ul className="divide-y divide-[#232732]">
                {details.synergies.map((m) => (
                  <li key={`syn-${m.other.id}-${m.source}`} className="flex items-center justify-between gap-2 py-1.5 text-xs">
                    <div className="flex min-w-0 items-center gap-2">
                      <HeroAvatar hero={m.other} size="xs" />
                      <div className="min-w-0">
                        <p className="truncate font-medium text-[#ECEEF2]">{m.other.name}</p>
                        {m.reason && <p className="truncate text-[10px] text-[#9A9FA9]">{m.reason}</p>}
                      </div>
                    </div>
                    <span className="font-display shrink-0 text-sm font-bold text-[#4D93F6] tabular-nums">
                      +{Number(m.delta_score).toFixed(1)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
