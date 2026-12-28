export function computeTierPower(stat) {
  if (!stat || stat.win_rate == null) return -999
  const wr = Number(stat.win_rate)
  const br = stat.ban_rate != null ? Number(stat.ban_rate) : 0
  const pr = stat.pick_rate != null ? Number(stat.pick_rate) : 0
  return (wr - 50) * 2.2 + Math.min(br, 60) * 0.22 + Math.min(pr, 4) * 1.4
}

export function computeTierLabel(stat) {
  const power = computeTierPower(stat)
  if (power <= -900) return { tier: '?', style: 'bg-[#262B36] text-[#9A9FA9]', power }
  if (power >= 12) return { tier: 'S+', style: 'bg-[#E2B455] text-[#0E1013]', power }
  if (power >= 6.5) return { tier: 'S', style: 'bg-[#E05263] text-white', power }
  if (power >= 2) return { tier: 'A', style: 'bg-[#4D93F6] text-[#0B111B]', power }
  if (power >= -2.5) return { tier: 'B', style: 'bg-[#4CC38A] text-[#0B1611]', power }
  return { tier: 'C', style: 'bg-[#363D4C] text-[#D1D5DB]', power }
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
