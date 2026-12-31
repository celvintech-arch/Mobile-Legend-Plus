import { useState } from 'react'
import { getInitials } from '../lib/matchupUtils'

const ROLE_COLORS = {
  tank: 'bg-[#1D283A] text-[#9CC0F8] border-[#314668]',
  fighter: 'bg-[#2D2418] text-[#E6C27A] border-[#4A3B23]',
  assassin: 'bg-[#2E1C22] text-[#EC97A2] border-[#4E2C36]',
  mage: 'bg-[#251F33] text-[#C6B3F2] border-[#3E3258]',
  marksman: 'bg-[#182924] text-[#8CD5B2] border-[#2A493D]',
  support: 'bg-[#19282C] text-[#8FD0DC] border-[#2A464E]',
}

export function HeroAvatar({ hero, size = 'md', className = '' }) {
  const [failedUrl, setFailedUrl] = useState(null)
  const imgFailed = Boolean(hero?.icon_url && failedUrl === hero.icon_url)

  const sizeClass =
    size === 'xs'
      ? 'h-7 w-7 text-[10px]'
      : size === 'sm'
        ? 'h-9 w-9 text-xs'
        : size === 'lg'
          ? 'h-12 w-12 text-sm'
          : 'h-10 w-10 text-xs'

  const primaryRole = (hero?.roles?.[0] || '').toLowerCase()
  const fallbackColor = ROLE_COLORS[primaryRole] || 'bg-[#1D212A] text-[#ECEEF2] border-[#3A4252]'

  if (!hero) {
    return (
      <div
        className={`${sizeClass} shrink-0 rounded border border-dashed border-[#2F3644] bg-[#12141A] ${className}`}
        aria-hidden="true"
      />
    )
  }

  if (hero.icon_url && !imgFailed) {
    return (
      <img
        src={hero.icon_url}
        alt={hero.name}
        width={48}
        height={48}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailedUrl(hero.icon_url)}
        className={`${sizeClass} shrink-0 rounded border border-[#2F3644] bg-[#12141A] object-cover ${className}`}
      />
    )
  }

  return (
    <div
      role="img"
      className={`${sizeClass} font-display flex shrink-0 items-center justify-center rounded border font-bold tracking-wider ${fallbackColor} ${className}`}
      aria-label={hero.name}
    >
      {getInitials(hero.name)}
    </div>
  )
}
