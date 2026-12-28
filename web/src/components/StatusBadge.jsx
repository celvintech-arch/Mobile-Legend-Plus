export function StatusBadge({ status, isOffline = false }) {
  if (isOffline) {
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-[#E2B455]">
        <span className="h-1.5 w-1.5 rounded-full bg-[#E2B455]" aria-hidden="true" />
        OFFLINE
      </span>
    )
  }

  const map = {
    live: { label: 'LIVE', text: 'text-[#4CC38A]', dot: 'bg-[#4CC38A]' },
    early_patch: { label: 'PATCH AWAL', text: 'text-[#E2B455]', dot: 'bg-[#E2B455]' },
    fallback: { label: 'FALLBACK', text: 'text-[#E05263]', dot: 'bg-[#E05263]' },
  }

  const cfg = map[status] || {
    label: (status || 'N/A').toUpperCase(),
    text: 'text-[#9A9FA9]',
    dot: 'bg-[#9A9FA9]',
  }

  return (
    <span className={`inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wider ${cfg.text}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} aria-hidden="true" />
      {cfg.label}
    </span>
  )
}
