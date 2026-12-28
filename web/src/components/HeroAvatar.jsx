import { useEffect, useState } from 'react'

const ROLE_COLORS = {
  tank: 'bg-sky-900/80 text-sky-200 border-sky-500/40',
  fighter: 'bg-amber-900/80 text-amber-200 border-amber-500/40',
  assassin: 'bg-rose-900/80 text-rose-200 border-rose-500/40',
  mage: 'bg-violet-900/80 text-violet-200 border-violet-500/40',
  marksman: 'bg-emerald-900/80 text-emerald-200 border-emerald-500/40',
  support: 'bg-teal-900/80 text-teal-200 border-teal-500/40',
}

function getInitials(name = '?') {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length >= 2) {
    return (words[0][0] + words[1][0]).toUpperCase()
  }
  return name.slice(0, 2).toUpperCase()
}

export function HeroAvatar({ hero, size = 'md', className = '' }) {
  const [imgFailed, setImgFailed] = useState(false)

  useEffect(() => {
    setImgFailed(false)
  }, [hero?.icon_url])

  const sizeClass =
    size === 'sm'
      ? 'h-9 w-9 text-xs'
      : size === 'lg'
        ? 'h-12 w-12 text-sm'
        : 'h-10 w-10 text-xs'

  const primaryRole = (hero?.roles?.[0] || '').toLowerCase()
  const fallbackColor = ROLE_COLORS[primaryRole] || 'bg-slate-800 text-slate-200 border-slate-600/50'

  if (!hero) {
    return (
      <div
        className={`${sizeClass} shrink-0 rounded-lg border border-dashed border-slate-700 bg-slate-900/60 ${className}`}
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
        onError={() => setImgFailed(true)}
        className={`${sizeClass} shrink-0 rounded-lg border border-slate-700/80 bg-slate-900 object-cover ${className}`}
      />
    )
  }

  return (
    <div
      className={`${sizeClass} flex shrink-0 items-center justify-center rounded-lg border font-semibold tracking-tight ${fallbackColor} ${className}`}
      aria-label={hero.name}
    >
      {getInitials(hero.name)}
    </div>
  )
}
