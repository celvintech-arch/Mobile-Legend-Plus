import {
  Crosshair,
  HeartHandshake,
  LayoutGrid,
  Shield,
  Sparkles,
  Swords,
  Zap,
} from 'lucide-react'

export const ROLE_META = {
  ALL: { icon: LayoutGrid, color: 'text-[#C4CAD4]' },
  Tank: { icon: Shield, color: 'text-[#9CC0F8]' },
  Fighter: { icon: Swords, color: 'text-[#E6C27A]' },
  Assassin: { icon: Zap, color: 'text-[#EC97A2]' },
  Mage: { icon: Sparkles, color: 'text-[#C6B3F2]' },
  Marksman: { icon: Crosshair, color: 'text-[#8CD5B2]' },
  Support: { icon: HeartHandshake, color: 'text-[#8FD0DC]' },
}

export function RoleIcon({ role = 'ALL', className = 'h-3.5 w-3.5' }) {
  const entry = ROLE_META[role] || ROLE_META.ALL
  const Icon = entry.icon
  return <Icon className={className} aria-hidden="true" />
}
