import { CheckCircle2, RefreshCw, Trash2, XCircle } from 'lucide-react'
import { StatusBadge } from '../components/StatusBadge'
import { getCuratedItems } from '../lib/itemFilters'
import { computeHistoryStats } from '../lib/draftHistory'

function formatDateTime(value) {
  if (!value) return 'Belum tercatat'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

export function InfoMetaPage({
  meta,
  dataSource,
  warning,
  isRefreshing,
  onRefresh,
  draftHistory = [],
  onUpdateHistoryResult,
  onDeleteHistoryEntry,
  onClearHistory,
}) {
  const historyStats = computeHistoryStats(draftHistory)
  const heroesBySlug = new Map((meta?.heroes || []).map((h) => [h.slug, h]))
  const patch = meta?.patch
  const heroesCount = meta?.heroes?.length || 0
  const statsCount = meta?.heroStats?.length || 0
  const counterCount = (meta?.heroMatchups || []).filter((m) => m.relation_type === 'counter').length
  const synergyCount = (meta?.heroMatchups || []).filter((m) => m.relation_type === 'synergy').length
  const itemsCount = meta?.items?.length || 0
  const curatedItemsCount = getCuratedItems(meta?.items || []).length
  const heroTagsCount = meta?.heroTags?.length || 0

  const cacheSourceLabel = {
    network: 'Baru diunduh dari Supabase',
    cache_fresh: 'Cache lokal (hemat kuota)',
    cache_offline: 'Cache lokal (offline)',
    none: 'Belum ada data',
  }[dataSource] || dataSource

  return (
    <div className="anim-tab grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
      {/* Kolom kiri: Status Patch + Catatan Data & Disclaimer */}
      <div className="space-y-4 lg:col-span-7">
        <section className="overflow-hidden rounded-lg border border-[#262B36] bg-[#15181E]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#262B36] bg-[#111318] px-4 py-3">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="font-display text-xl font-bold uppercase tracking-wide text-white">
                Patch <span className="tabular-nums text-[#E2B455]">{patch?.id || '-'}</span>
              </h1>
              <StatusBadge status={patch?.data_status} isOffline={dataSource === 'cache_offline'} />
            </div>
            <button
              type="button"
              disabled={isRefreshing}
              onClick={onRefresh}
              className="press-tactile inline-flex min-h-10 items-center gap-1.5 rounded border border-[#2F3644] bg-[#1D212A] px-3 text-xs font-semibold text-[#ECEEF2] hover:border-[#E2B455] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
              {isRefreshing ? 'Memeriksa...' : 'Cek Pembaruan'}
            </button>
          </div>

          {warning && (
            <p className="border-b border-[#262B36] bg-[#1D1810] px-4 py-2 text-xs text-[#E2B455]">
              {warning}
            </p>
          )}

          <dl className="grid grid-cols-2 divide-x divide-y divide-[#232732] sm:grid-cols-4 sm:divide-y-0">
            <div className="px-4 py-3">
              <dt className="text-[10px] font-semibold uppercase tracking-wider text-[#9A9FA9]">Jendela</dt>
              <dd className="font-display mt-0.5 text-lg font-bold text-[#ECEEF2] tabular-nums">
                {patch?.active_window ? `Past ${patch.active_window}` : '-'}
              </dd>
            </div>
            <div className="px-4 py-3">
              <dt className="text-[10px] font-semibold uppercase tracking-wider text-[#9A9FA9]">Heroes</dt>
              <dd className="font-display mt-0.5 text-lg font-bold text-[#ECEEF2] tabular-nums">
                {heroesCount} <span className="text-xs font-normal text-[#9A9FA9]">({heroTagsCount} tag)</span>
              </dd>
            </div>
            <div className="px-4 py-3">
              <dt className="text-[10px] font-semibold uppercase tracking-wider text-[#9A9FA9]">Stats / Matchup</dt>
              <dd className="font-display mt-0.5 text-lg font-bold text-[#ECEEF2] tabular-nums">
                {statsCount} <span className="text-xs font-normal text-[#9A9FA9]">({counterCount}C · {synergyCount}S)</span>
              </dd>
            </div>
            <div className="px-4 py-3">
              <dt className="text-[10px] font-semibold uppercase tracking-wider text-[#9A9FA9]">Items</dt>
              <dd className="font-display mt-0.5 text-lg font-bold text-[#ECEEF2] tabular-nums">
                {itemsCount} <span className="text-xs font-normal text-[#9A9FA9]">({curatedItemsCount} kurasi)</span>
              </dd>
            </div>
          </dl>

          <div className="flex flex-wrap justify-between gap-2 border-t border-[#262B36] bg-[#111318] px-4 py-2 text-[11px] text-[#9A9FA9]">
            <span className="tabular-nums">Sync terakhir: {formatDateTime(patch?.last_synced_at)}</span>
            <span>{cacheSourceLabel}</span>
          </div>
        </section>

        <section className="space-y-3 border-t border-[#262B36] pt-4 text-xs leading-relaxed text-[#9A9FA9]">
          <div>
            <h2 className="font-display text-sm font-bold uppercase tracking-wide text-[#ECEEF2]">
              Catatan Data v0.2
            </h2>
            <p className="mt-1">
              Tier rank aktif mencakup 6 tier (<span className="tabular-nums">all, epic, legend, mythic, honor, glory</span>); <strong className="text-[#ECEEF2]">Immortal</strong> belum disediakan oleh Rone Arena API v1.16.1. Filter item adaptif memakai kolom kurasi <code className="rounded bg-[#1D212A] px-1 py-0.5 text-[#ECEEF2]">tags/triggers</code>, bukan default <code className="rounded bg-[#1D212A] px-1 py-0.5 text-[#ECEEF2]">category=&apos;defense&apos;</code>.
            </p>
          </div>
          <div>
            <h2 className="font-display text-sm font-bold uppercase tracking-wide text-[#ECEEF2]">
              Disclaimer & Kredit
            </h2>
            <p className="mt-1">
              Aplikasi ML Plus adalah proyek fan-made gratis dan non-komersial (second-screen pasif tanpa menyentuh klien game). Tidak berafiliasi dengan Moonton.{' '}
              <strong className="text-[#ECEEF2]">Data from Rone Arena API. Game data © Moonton.</strong>
            </p>
          </div>
        </section>
      </div>

      {/* Kolom kanan: Riwayat Draft Pribadi */}
      <section className="overflow-hidden rounded-lg border border-[#262B36] bg-[#15181E] lg:col-span-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#262B36] bg-[#111318] px-4 py-2.5">
          <div>
            <h2 className="font-display text-base font-bold uppercase tracking-wide text-white">
              Riwayat Draft Lokal
            </h2>
            <p className="text-[11px] text-[#9A9FA9] tabular-nums">
              {historyStats.total} match · {historyStats.wins}W / {historyStats.losses}L
              {historyStats.winRate != null ? ` · WR ${historyStats.winRate}%` : ''}
            </p>
          </div>
          {draftHistory.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              className="press-tactile inline-flex min-h-9 items-center gap-1 rounded border border-[#4A262D] bg-[#1B1315] px-2.5 text-[11px] font-semibold text-[#F08A95]"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Hapus Semua
            </button>
          )}
        </div>

        {draftHistory.length === 0 ? (
          <p className="px-4 py-6 text-center text-xs text-[#9A9FA9]">
            Belum ada draft tersimpan. Tekan <strong className="text-[#ECEEF2]">Simpan</strong> di halaman Draft 5v5.
          </p>
        ) : (
          <>
            {historyStats.finished > 0 && (
              <div className="grid grid-cols-1 gap-2.5 border-b border-[#232732] bg-[#12151B] px-4 py-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-[#4CC38A]">
                    Hero Andalan (W/L)
                  </span>
                  {historyStats.topAllies.length > 0 ? (
                    <ul className="space-y-1 text-[11px]">
                      {historyStats.topAllies.map((h) => (
                        <li key={`ha-${h.slug}`} className="flex items-center justify-between gap-2 tabular-nums">
                          <span className="truncate text-[#ECEEF2]">{heroesBySlug.get(h.slug)?.name || h.slug}</span>
                          <span className={h.winRate >= 50 ? 'text-[#4CC38A]' : 'text-[#F08A95]'}>
                            {h.wins}W-{h.losses}L ({h.winRate}%)
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <span className="text-[11px] text-[#676E7D]">-</span>
                  )}
                </div>

                <div className="space-y-1.5">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-[#E05263]">
                    Musuh Tersulit
                  </span>
                  {historyStats.toughestEnemies.length > 0 ? (
                    <ul className="space-y-1 text-[11px]">
                      {historyStats.toughestEnemies.map((h) => (
                        <li key={`he-${h.slug}`} className="flex items-center justify-between gap-2 tabular-nums">
                          <span className="truncate text-[#ECEEF2]">{heroesBySlug.get(h.slug)?.name || h.slug}</span>
                          <span className={h.winRate < 50 ? 'text-[#F08A95]' : 'text-[#9A9FA9]'}>
                            {h.wins}W-{h.losses}L ({h.winRate}%)
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <span className="text-[11px] text-[#676E7D]">-</span>
                  )}
                </div>
              </div>
            )}

            <ul className="divide-y divide-[#232732]">
            {draftHistory.slice(0, 12).map((entry) => {
              const allyNames = entry.allyPicks.map((s) => heroesBySlug.get(s)?.name || s).join(', ') || '-'
              const enemyNames = entry.enemyPicks.map((s) => heroesBySlug.get(s)?.name || s).join(', ') || '-'
              return (
                <li key={entry.id} className="space-y-1.5 px-4 py-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-[#9A9FA9] tabular-nums">
                      {formatDateTime(entry.createdAt)} · Patch {entry.patchId} · {entry.rankTier}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onUpdateHistoryResult?.(entry.id, 'win')}
                        aria-pressed={entry.result === 'win'}
                        className={`press-tactile inline-flex min-h-8 items-center gap-1 rounded border px-2 text-[11px] font-semibold ${
                          entry.result === 'win'
                            ? 'border-[#4CC38A] bg-[#4CC38A]/20 text-[#4CC38A]'
                            : 'border-[#2F3644] text-[#9A9FA9]'
                        }`}
                      >
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />W
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateHistoryResult?.(entry.id, 'loss')}
                        aria-pressed={entry.result === 'loss'}
                        className={`press-tactile inline-flex min-h-8 items-center gap-1 rounded border px-2 text-[11px] font-semibold ${
                          entry.result === 'loss'
                            ? 'border-[#E05263] bg-[#E05263]/20 text-[#F08A95]'
                            : 'border-[#2F3644] text-[#9A9FA9]'
                        }`}
                      >
                        <XCircle className="h-3 w-3" aria-hidden="true" />L
                      </button>
                      <button
                        type="button"
                        aria-label="Hapus riwayat"
                        onClick={() => onDeleteHistoryEntry?.(entry.id)}
                        className="flex h-8 w-8 items-center justify-center rounded border border-[#2F3644] text-[#9A9FA9] hover:text-[#E05263]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  <p className="text-[#9CC0F8]"><strong className="text-[#4D93F6]">Tim:</strong> {allyNames}</p>
                  <p className="text-[#EC97A2]"><strong className="text-[#E05263]">Musuh:</strong> {enemyNames}</p>
                </li>
              )
            })}
            </ul>
          </>
        )}
      </section>
    </div>
  )
}
