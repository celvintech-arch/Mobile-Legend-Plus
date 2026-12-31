import { useRef } from 'react'
import { ROLE_META } from './RoleMeta'

/**
 * Bilah filter Role bersama dengan dukungan navigasi keyboard (ArrowLeft/ArrowRight)
 * untuk `HeroPickerModal`, `TierListPage`, dan `HeroPoolPage`.
 */
export function RoleFilterBar({
  roles,
  value,
  onChange,
  ariaLabel = 'Filter role hero',
  allLabel = 'Semua',
  buttonClassName = 'min-h-9 px-2.5 text-xs',
  containerClassName = 'flex gap-1 overflow-x-auto pb-0.5',
  labelClassName = '',
  tone = 'gold',
  countsByRole = null,
}) {
  const listRef = useRef(null)
  const activeClass =
    tone === 'enemy'
      ? 'border-[#E05263] bg-[#E05263]/18 text-[#F4A6AF]'
      : 'border-[#E2B455] bg-[#E2B455]/18 text-[#F1D28A]'
  const activeIconClass = tone === 'enemy' ? 'text-[#E05263]' : 'text-[#E2B455]'

  function handleKeyDown(e, idx) {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    e.preventDefault()
    const delta = e.key === 'ArrowRight' ? 1 : -1
    const nextIdx = (idx + delta + roles.length) % roles.length
    onChange(roles[nextIdx])
    const buttons = listRef.current?.querySelectorAll('[role="tab"]')
    buttons?.[nextIdx]?.focus()
  }

  return (
    <div ref={listRef} className={containerClassName} role="tablist" aria-label={ariaLabel}>
      {roles.map((role, idx) => {
        const active = value === role
        const meta = ROLE_META[role] || ROLE_META.ALL
        const Icon = meta.icon
        const count = countsByRole ? countsByRole[role] : null
        return (
          <button
            key={role}
            type="button"
            role="tab"
            tabIndex={active ? 0 : -1}
            aria-selected={active}
            title={role === 'ALL' ? 'Semua Role' : role}
            onClick={() => onChange(role)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className={`press-tactile inline-flex shrink-0 items-center gap-1.5 rounded border font-semibold ${buttonClassName} ${
              active
                ? activeClass
                : 'border-[#262B36] bg-[#15181E] text-[#9A9FA9] hover:text-white'
            }`}
          >
            <Icon
              className={`h-3.5 w-3.5 ${active ? activeIconClass : meta.color}`}
              aria-hidden="true"
            />
            <span className={labelClassName}>{role === 'ALL' ? allLabel : role}</span>
            {count && (
              <span className="font-display text-xs tabular-nums">
                <span className={count.selected > 0 ? 'text-[#F1D28A]' : 'text-[#A5ACB8]'}>
                  {count.selected}
                </span>
                <span className="text-[#8F96A3]">/{count.total}</span>
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
