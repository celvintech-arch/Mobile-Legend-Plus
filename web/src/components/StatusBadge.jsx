export function StatusBadge({ status, isOffline = false }) {
  if (isOffline) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-300">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-400" aria-hidden="true" />
        Mode Offline / Cache
      </span>
    )
  }

  const map = {
    live: {
      label: 'Data Live',
      style: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
      dot: 'bg-emerald-400',
    },
    early_patch: {
      label: 'Data Patch Awal',
      style: 'border-amber-500/40 bg-amber-500/10 text-amber-300',
      dot: 'bg-amber-400',
    },
    fallback: {
      label: 'Fallback Aman',
      style: 'border-rose-500/40 bg-rose-500/10 text-rose-300',
      dot: 'bg-rose-400',
    },
  }

  const cfg = map[status] || {
    label: status || 'Tidak diketahui',
    style: 'border-slate-600 bg-slate-800 text-slate-300',
    dot: 'bg-slate-400',
  }

  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${cfg.style}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} aria-hidden="true" />
      {cfg.label}
    </span>
  )
}
