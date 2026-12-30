import { useEffect, useState } from 'react'
import { Check, Star } from 'lucide-react'
import { LaneIcon } from './LaneIcon'
import { computeTierLabel } from './TierBadge'

const ROLE_BG = {
  tank: 'from-[#1D314F] to-[#111926]',
  fighter: 'from-[#44311B] to-[#1A140D]',
  assassin: 'from-[#49222C] to-[#1B1014]',
  mage: 'from-[#352754] to-[#151120]',
  marksman: 'from-[#1D3E31] to-[#0E1B16]',
  support: 'from-[#1E3B42] to-[#0F1A1D]',
}

function getInitials(name = '?') {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase()
  return name.slice(0, 2).toUpperCase()
}

export function HeroPortraitTile({
  hero,
  selected = false,
  disabled = false,
  inPool = false,
  showCheck = false,
  tierStat = undefined,
  onClick,
}) {
  const [imgFailed, setImgFailed] = useState(false)

  useEffect(() => {
    setImgFailed(false)
  }, [hero?.icon_url])

  const primaryRole = (hero?.roles?.[0] || '').toLowerCase()
  const primaryLane = hero?.lanes?.[0] || ''
  const bgGradient = ROLE_BG[primaryRole] || 'from-[#2A303D] to-[#14171D]'

  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={showCheck ? selected : undefined}
      onClick={onClick}
      className={`press-tactile tile-hover group relative aspect-square w-full overflow-hidden rounded-md border text-left ${
        selected
          ? 'border-[#E2B455] ring-2 ring-[#E2B455]/45'
          : disabled
            ? 'cursor-not-allowed border-[#1F232C] opacity-30 grayscale'
            : 'border-[#2B313E] hover:border-[#E2B455]/70'
      }`}
    >
      {hero.icon_url && !imgFailed ? (
        <img
          src={hero.icon_url}
          alt={hero.name}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover object-top transition-transform duration-200 group-hover:scale-105"
        />
      ) : (
        <div
          className={`flex h-full w-full items-center justify-center bg-gradient-to-br ${bgGradient}`}
        >
          <span className="font-display text-2xl font-bold tracking-wider text-white/80">
            {getInitials(hero.name)}
          </span>
        </div>
      )}

      {/* Top-left tier badge (picker) or micro lane icon */}
      {tierStat !== undefined ? (
        (() => {
          const { tier, style } = computeTierLabel(tierStat)
          return (
            <span
              className={`font-display absolute left-1 top-1 inline-flex h-4.5 min-w-5 items-center justify-center rounded px-1 text-[10px] font-bold leading-none shadow ${style}`}
              title={`Tier ${tier}`}
            >
              {tier}
            </span>
          )
        })()
      ) : (
        primaryLane && (
          <span
            className="absolute left-1 top-1 flex h-5 w-5 items-center justify-center rounded bg-black/65 text-[#D8DCE3]"
            title={primaryLane}
          >
            <LaneIcon lane={primaryLane} className="h-3 w-3" />
          </span>
        )
      )}

      {/* Top-right pool star or check */}
      {showCheck ? (
        <span
          title={selected ? 'Terpilih sebagai hero andalan (ketuk untuk atur lane)' : 'Ketuk untuk tandai sebagai hero andalan'}
          className={`absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded border ${
            selected
              ? 'border-[#E2B455] bg-[#E2B455] text-[#0E1013]'
              : 'border-white/55 bg-black/65 text-transparent'
          }`}
          aria-hidden="true"
        >
          <Check className="h-3.5 w-3.5 stroke-[3]" />
        </span>
      ) : (
        inPool && (
          <span className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded bg-black/65">
            <Star className="h-3 w-3 fill-[#E2B455] text-[#E2B455]" aria-label="Hero andalan" />
          </span>
        )
      )}

      {/* Bottom dark scrim + crisp name */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/65 to-transparent px-1.5 pb-1 pt-5">
        <span className="block truncate text-[11px] font-semibold leading-tight text-white drop-shadow">
          {hero.name}
        </span>
      </div>
    </button>
  )
}
