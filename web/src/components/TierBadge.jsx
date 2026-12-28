export function computeTierLabel(stat) {
  if (!stat || stat.win_rate == null) return { tier: '?', style: 'bg-[#262B36] text-[#9A9FA9]' }
  const wr = Number(stat.win_rate)
  const br = stat.ban_rate != null ? Number(stat.ban_rate) : 0
  const pr = stat.pick_rate != null ? Number(stat.pick_rate) : 0
  const power = (wr - 50) * 2.2 + Math.min(br, 60) * 0.22 + Math.min(pr, 4) * 1.4

  if (power >= 12) return { tier: 'S+', style: 'bg-[#E2B455] text-[#0E1013]' }
  if (power >= 6.5) return { tier: 'S', style: 'bg-[#E05263] text-white' }
  if (power >= 2) return { tier: 'A', style: 'bg-[#4D93F6] text-[#0B111B]' }
  if (power >= -2.5) return { tier: 'B', style: 'bg-[#4CC38A] text-[#0B1611]' }
  return { tier: 'C', style: 'bg-[#363D4C] text-[#D1D5DB]' }
}

export function TierBadge({ stat, className = '' }) {
  const { tier, style } = computeTierLabel(stat)
  return (
    <span
      className={`font-display inline-flex h-6 min-w-7 items-center justify-center rounded px-1.5 text-xs font-bold leading-none tracking-wide ${style} ${className}`}
    >
      {tier}
    </span>
  )
}
