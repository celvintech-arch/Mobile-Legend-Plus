import { AlertTriangle, CheckCircle2, Database, History, Info, RefreshCw, ShieldCheck, Trash2, XCircle } from 'lucide-react'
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
  const matchupsCount = meta?.heroMatchups?.length || 0
  const counterCount = (meta?.heroMatchups || []).filter((m) => m.relation_type === 'counter').length
  const synergyCount = (meta?.heroMatchups || []).filter((m) => m.relation_type === 'synergy').length
  const itemsCount = meta?.items?.length || 0
  const curatedItemsCount = getCuratedItems(meta?.items || []).length
  const heroTagsCount = meta?.heroTags?.length || 0

  const cacheSourceLabel = {
    network: 'Baru diunduh dari Supabase',
    cache_fresh: 'Cache lokal (masih sinkron, hemat kuota)',
    cache_offline: 'Cache lokal (mode offline / fallback)',
    none: 'Belum ada data',
  }[dataSource] || dataSource

  return (
    <div className="space-y-4">
      {/* Status Patch */}
      <section className="space-y-4 rounded-2xl border border-[#24324B] bg-[#111827] p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h1 className="text-lg font-semibold text-[#F1F5F9]">Info & Status Meta</h1>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-[#94A3B8]">
                Patch aktif:{' '}
                <strong className="font-semibold text-white tabular-nums">
                  {patch?.id || '-'}
                </strong>
              </span>
              <StatusBadge status={patch?.data_status} isOffline={dataSource === 'cache_offline'} />
            </div>
          </div>

          <button
            type="button"
            disabled={isRefreshing}
            onClick={onRefresh}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[#24324B] bg-[#182235] px-3.5 text-xs font-semibold text-slate-100 hover:border-sky-400/50 hover:bg-sky-500/15 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
            {isRefreshing ? 'Memeriksa...' : 'Cek Pembaruan'}
          </button>
        </div>

        {warning && (
          <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            {warning}
          </div>
        )}

        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-[#24324B] bg-[#0B1120] p-3">
            <dt className="text-[11px] font-medium uppercase tracking-wide text-[#94A3B8]">
              Jendela Statistik
            </dt>
            <dd className="mt-1 text-base font-semibold text-[#F1F5F9] tabular-nums">
              {patch?.active_window ? `Past ${patch.active_window}` : '-'}
            </dd>
          </div>
          <div className="rounded-xl border border-[#24324B] bg-[#0B1120] p-3">
            <dt className="text-[11px] font-medium uppercase tracking-wide text-[#94A3B8]">
              Terakhir Sync API
            </dt>
            <dd className="mt-1 text-sm font-semibold text-[#F1F5F9] tabular-nums">
              {formatDateTime(patch?.last_synced_at)}
            </dd>
          </div>
          <div className="rounded-xl border border-[#24324B] bg-[#0B1120] p-3">
            <dt className="text-[11px] font-medium uppercase tracking-wide text-[#94A3B8]">
              Sumber Muat Browser
            </dt>
            <dd className="mt-1 text-xs font-medium text-sky-300">{cacheSourceLabel}</dd>
          </div>
        </dl>
      </section>

      {/* Ringkasan Dataset */}
      <section className="rounded-2xl border border-[#24324B] bg-[#111827] p-4">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-[#F1F5F9]">
          <Database className="h-4 w-4 text-sky-300" aria-hidden="true" />
          Ringkasan Dataset Tersimpan
        </h2>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-xl border border-[#24324B] bg-[#0B1120] p-3">
            <p className="text-[11px] uppercase tracking-wide text-[#94A3B8]">Heroes</p>
            <p className="mt-1 text-2xl font-semibold text-white tabular-nums">{heroesCount}</p>
          </div>
          <div className="rounded-xl border border-[#24324B] bg-[#0B1120] p-3">
            <p className="text-[11px] uppercase tracking-wide text-[#94A3B8]">Baris Stats</p>
            <p className="mt-1 text-2xl font-semibold text-white tabular-nums">{statsCount}</p>
          </div>
          <div className="rounded-xl border border-[#24324B] bg-[#0B1120] p-3">
            <p className="text-[11px] uppercase tracking-wide text-[#94A3B8]">Matchups</p>
            <p className="mt-1 text-2xl font-semibold text-white tabular-nums">{matchupsCount}</p>
            <p className="mt-0.5 text-[10px] text-[#94A3B8] tabular-nums">
              {counterCount} counter · {synergyCount} synergy
            </p>
          </div>
          <div className="rounded-xl border border-[#24324B] bg-[#0B1120] p-3">
            <p className="text-[11px] uppercase tracking-wide text-[#94A3B8]">Items / Spell</p>
            <p className="mt-1 text-2xl font-semibold text-white tabular-nums">{itemsCount}</p>
            <p className="mt-0.5 text-[10px] text-[#94A3B8] tabular-nums">
              {curatedItemsCount} item terkurasi · {heroTagsCount} hero tag
            </p>
          </div>
        </div>
      </section>

      {/* Catatan Keterbatasan Data */}
      <section className="space-y-2.5 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-amber-200">
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          Catatan Keterbatasan Data Saat Ini
        </h2>
        <ul className="list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-slate-300">
          <li>
            <strong>Tier Rank Immortal belum tersedia:</strong> Saat ini data statistik aktif mencakup 6 tier
            (<span className="tabular-nums">all, epic, legend, mythic, honor, glory</span>) sesuai dukungan Rone Arena API v1.16.1.
          </li>
          <li>
            <strong>Data synergy otomatis masih terbatas:</strong> Sync harian mengambil data <em>counter</em> statistik secara hemat kuota;
            data <em>synergy</em> otomatis (`/compatibility`) dimatikan default dan sementara mengandalkan kurasi manual.
          </li>
          <li>
            <strong>Kategori item default:</strong> Equipment baru dari API otomatis masuk dengan default{' '}
            <code className="rounded bg-slate-800 px-1 py-0.5 text-[11px]">category=&apos;defense&apos;</code> dan{' '}
            <code className="rounded bg-slate-800 px-1 py-0.5 text-[11px]">cost=null</code>. Filter item adaptif Fase 4 nanti
            akan memakai kolom kurasi <code className="rounded bg-slate-800 px-1 py-0.5 text-[11px]">tags</code> /{' '}
            <code className="rounded bg-slate-800 px-1 py-0.5 text-[11px]">triggers</code>.
          </li>
        </ul>
      </section>

      {/* Riwayat Draft Pribadi (localStorage) */}
      <section className="space-y-3 rounded-2xl border border-[#24324B] bg-[#111827] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold text-[#F1F5F9]">
              <History className="h-4 w-4 text-sky-300" aria-hidden="true" />
              Riwayat Draft Pribadi
            </h2>
            <p className="mt-0.5 text-[11px] text-[#94A3B8] tabular-nums">
              {historyStats.total} draft tersimpan · {historyStats.wins}W / {historyStats.losses}L
              {historyStats.winRate != null ? ` (WR ${historyStats.winRate}%)` : ''}
            </p>
          </div>
          {draftHistory.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 text-xs font-semibold text-rose-200 hover:bg-rose-500/20"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Hapus Semua
            </button>
          )}
        </div>

        {draftHistory.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[#24324B] bg-[#0B1120] p-4 text-center text-xs text-[#94A3B8]">
            Belum ada draft tersimpan. Tekan tombol <strong className="text-slate-200">Simpan</strong> di halaman Draft 5v5 setelah match dimulai.
          </p>
        ) : (
          <div className="space-y-2">
            {draftHistory.slice(0, 10).map((entry) => {
              const allyNames = entry.allyPicks.map((s) => heroesBySlug.get(s)?.name || s).join(', ') || '-'
              const enemyNames = entry.enemyPicks.map((s) => heroesBySlug.get(s)?.name || s).join(', ') || '-'
              return (
                <article
                  key={entry.id}
                  className="space-y-2 rounded-xl border border-[#24324B] bg-[#0B1120] p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-[#94A3B8] tabular-nums">
                      {formatDateTime(entry.createdAt)} · Patch {entry.patchId} · {entry.rankTier}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onUpdateHistoryResult?.(entry.id, 'win')}
                        aria-pressed={entry.result === 'win'}
                        className={`inline-flex min-h-9 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold ${
                          entry.result === 'win'
                            ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                            : 'border-[#24324B] bg-[#111827] text-slate-300'
                        }`}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        W
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateHistoryResult?.(entry.id, 'loss')}
                        aria-pressed={entry.result === 'loss'}
                        className={`inline-flex min-h-9 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold ${
                          entry.result === 'loss'
                            ? 'border-rose-400 bg-rose-500/20 text-rose-200'
                            : 'border-[#24324B] bg-[#111827] text-slate-300'
                        }`}
                      >
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        L
                      </button>
                      <button
                        type="button"
                        aria-label="Hapus riwayat draft"
                        onClick={() => onDeleteHistoryEntry?.(entry.id)}
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#24324B] bg-[#111827] text-slate-400 hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  <p className="text-sky-200">
                    <span className="font-semibold">Tim:</span> {allyNames}
                  </p>
                  <p className="text-rose-200">
                    <span className="font-semibold">Musuh:</span> {enemyNames}
                  </p>
                </article>
              )
            })}
          </div>
        )}
      </section>

      {/* Disclaimer & Kredit Wajib */}
      <section className="space-y-2.5 rounded-2xl border border-[#24324B] bg-[#111827] p-4">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-[#F1F5F9]">
          <ShieldCheck className="h-4 w-4 text-emerald-400" aria-hidden="true" />
          Disclaimer & Kredit Sumber Data
        </h2>
        <p className="text-xs leading-relaxed text-[#94A3B8]">
          Aplikasi ML Plus adalah proyek <strong>fan-made, gratis, dan non-komersial</strong> yang dirancang
          sebagai alat bantu <em>second-screen</em> pasif (input manual). Aplikasi ini tidak berafiliasi dengan Moonton,
          tidak membaca memori game, dan tidak melakukan otomatisasi input apa pun.
        </p>
        <div className="flex items-center gap-2 rounded-xl border border-[#24324B] bg-[#0B1120] px-3 py-2.5 text-xs font-medium text-slate-200">
          <Info className="h-4 w-4 shrink-0 text-sky-300" aria-hidden="true" />
          <span>Data from Rone Arena API. Game data © Moonton.</span>
        </div>
      </section>
    </div>
  )
}
