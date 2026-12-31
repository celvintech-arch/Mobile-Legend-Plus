import { useMemo } from 'react'
import { RefreshCw, Zap } from 'lucide-react'
import { STANDARD_ROLES } from '../lib/dataCache'
import { getCuratedItems } from '../lib/itemFilters'
import { CloudSyncCard } from '../components/CloudSyncCard'
import { ROLE_META } from '../components/RoleMeta'
import { StatusBadge } from '../components/StatusBadge'

function formatDateTime(value) {
  if (!value) return 'Belum tercatat'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

function formatWindowLabel(win) {
  if (!win) return '-'
  const m = String(win).trim().match(/^(\d+)\s*d$/i)
  if (m) return `${m[1]} Hari Terakhir`
  return `Past ${win}`
}

const GLOSSARY_ITEMS = [
  {
    term: 'Skor Smart Ban',
    desc: 'Gabungan Ban Rate, tren lonjakan ban, dan ancaman counter ke hero Tim/Pool (karena itu berbeda dari % Ban Rate murni).',
  },
  {
    term: 'Tier S+–C',
    desc: 'Peringkat meta otomatis dari kombinasi Win Rate, Pick Rate, dan Ban Rate pada rank tier aktif.',
  },
  {
    term: 'Hidden Gem',
    desc: 'Hero yang jarang dipilih tapi punya Win Rate tinggi dengan sampel statistik yang memadai.',
  },
  {
    term: 'Trap Pick',
    desc: 'Hero populer dengan Win Rate jelas di bawah rata-rata tier aktif — berisiko bila dipick tanpa counter jelas.',
  },
  {
    term: 'Kurva Durasi',
    desc: 'Perbandingan Win Rate absolut Tim vs Musuh dari menit 10–12m hingga 20+m berdasarkan data timeline_wr.',
  },
]

const DATA_SOURCE_LABELS = {
  network: 'Baru diunduh dari Supabase',
  cache_fresh: 'Cache lokal (hemat kuota)',
  cache_offline: 'Cache lokal (offline)',
  none: 'Belum ada data',
}

export function InfoMetaPage({
  meta,
  dataSource,
  warning,
  isRefreshing,
  onRefresh,
  heroPool = {},
  draftHistory = [],
  onReplacePool = null,
  onReplaceHistory = null,
}) {
  const heroes = useMemo(() => meta?.heroes || [], [meta])
  const patch = meta?.patch
  const heroesCount = heroes.length
  const activeWindow = patch?.active_window || null
  const {
    statsCount,
    stats15dCount,
    manualMatchupCount,
    counterCount,
    synergyCount,
    mythicStatsMatchupCount,
    curatedItemsCount,
    coverage,
  } = useMemo(() => {
    const allStats = meta?.heroStats || []
    let sCount = activeWindow ? 0 : allStats.length
    let s15d = 0
    const tlAll = new Set()
    const tlMythic = new Set()
    for (const s of allStats) {
      if (activeWindow && s.time_window === activeWindow) sCount += 1
      if (s.time_window === '15d') s15d += 1
      if (Array.isArray(s.timeline_wr) && s.timeline_wr.length > 0) {
        if (s.rank_tier === 'all') tlAll.add(s.hero_id)
        if (s.rank_tier === 'mythic') tlMythic.add(s.hero_id)
      }
    }

    const allMatchups = meta?.heroMatchups || []
    let manual = 0
    let counter = 0
    let synergy = 0
    let mythicStats = 0
    const synAll = new Set()
    const synMythic = new Set()
    for (const m of allMatchups) {
      const isManual = m.source === 'manual'
      const tier = m.rank_tier || 'all'
      if (isManual) manual += 1
      if (m.relation_type === 'counter' && (isManual || tier === 'all')) counter += 1
      if (m.relation_type === 'synergy') {
        if (isManual || tier === 'all') synergy += 1
        if (isManual || tier === 'all') {
          synAll.add(m.hero_id)
          synAll.add(m.target_hero_id)
        }
        if (isManual || tier === 'mythic') {
          synMythic.add(m.hero_id)
          synMythic.add(m.target_hero_id)
        }
      }
      if (m.source === 'stats' && m.rank_tier === 'mythic') mythicStats += 1
    }

    const total = Math.max(1, heroes.length)
    const pct = (n) => Math.round((n / total) * 100)

    return {
      statsCount: sCount,
      stats15dCount: s15d,
      manualMatchupCount: manual,
      counterCount: counter,
      synergyCount: synergy,
      mythicStatsMatchupCount: mythicStats,
      curatedItemsCount: getCuratedItems(meta?.items || []).length,
      coverage: {
        tlAllPct: pct(tlAll.size),
        tlMythicPct: pct(tlMythic.size),
        synAllPct: pct(synAll.size),
        synMythicPct: pct(synMythic.size),
      },
    }
  }, [meta, activeWindow, heroes.length])
  const itemsCount = meta?.items?.length || 0
  const heroTagsCount = meta?.heroTags?.length || 0

  const roleBreakdown = useMemo(() => {
    const counts = STANDARD_ROLES.map((role) => {
      const total = heroes.filter((h) =>
        (h.roles || []).some((r) => r.toLowerCase() === role.toLowerCase())
      ).length
      return { role, total }
    })
    const max = Math.max(1, ...counts.map((c) => c.total))
    return counts.map((c) => ({ ...c, pct: Math.round((c.total / max) * 100) }))
  }, [heroes])

  const cacheSourceLabel = DATA_SOURCE_LABELS[dataSource] || dataSource

  return (
    <div className="anim-tab grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
      {/* Kolom kiri: Status Patch + Catatan Data & Disclaimer */}
      <div className="space-y-4 lg:col-span-7">
        <section className="overflow-hidden rounded-lg bg-[#15181E]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#222731] bg-[#12151B] px-4 py-3">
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
              className="press-tactile inline-flex min-h-10 items-center gap-1.5 rounded bg-[#1D212A] px-3 text-xs font-semibold text-[#ECEEF2] hover:text-[#E2B455] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
              {isRefreshing ? 'Memeriksa...' : 'Cek Pembaruan'}
            </button>
          </div>

          {warning && (
            <p className="border-b border-[#222731] bg-[#1D1810] px-4 py-2 text-xs text-[#E2B455]">
              {warning}
            </p>
          )}

          <dl className="grid grid-cols-2 divide-x divide-y divide-[#20242E] sm:grid-cols-4 sm:divide-y-0">
            <div className="px-4 py-3">
              <dt className="text-[10px] font-semibold uppercase tracking-wider text-[#9A9FA9]">Jendela</dt>
              <dd className="font-display mt-0.5 text-lg font-bold text-[#ECEEF2] tabular-nums">
                {formatWindowLabel(patch?.active_window)}
              </dd>
            </div>
            <div className="px-4 py-3">
              <dt className="text-[10px] font-semibold uppercase tracking-wider text-[#9A9FA9]">Heroes</dt>
              <dd className="font-display mt-0.5 text-lg font-bold text-[#ECEEF2] tabular-nums">
                {heroesCount} <span className="text-xs font-normal text-[#A5ACB8]">({heroTagsCount} tag)</span>
              </dd>
            </div>
            <div className="px-4 py-3">
              <dt className="text-[10px] font-semibold uppercase tracking-wider text-[#9A9FA9]">Stats &amp; Matchup</dt>
              <dd className="font-display mt-0.5 text-base font-bold leading-snug text-[#ECEEF2] tabular-nums">
                {statsCount} Stats{stats15dCount > 0 ? <span className="text-[11px] font-normal text-[#A5ACB8]"> (+{stats15dCount} 15d)</span> : null}
                <span className="block text-[11px] font-normal text-[#A5ACB8]">
                  {counterCount + synergyCount} Matchup ({counterCount} Counter · {synergyCount} Sinergi · {manualMatchupCount} Manual{mythicStatsMatchupCount > 0 ? ` · +${mythicStatsMatchupCount} Mythic` : ''})
                </span>
                <span className="mt-0.5 block text-[10px] font-normal text-[#8F96A3]">
                  Cakupan Kurva: All {coverage.tlAllPct}% · Mythic {coverage.tlMythicPct}% | Sinergi: All {coverage.synAllPct}% · Mythic {coverage.synMythicPct}%
                </span>
              </dd>
            </div>
            <div className="px-4 py-3">
              <dt className="text-[10px] font-semibold uppercase tracking-wider text-[#9A9FA9]">Items</dt>
              <dd className="font-display mt-0.5 text-lg font-bold text-[#ECEEF2] tabular-nums">
                {itemsCount} <span className="text-xs font-normal text-[#A5ACB8]">({curatedItemsCount} kurasi)</span>
              </dd>
            </div>
          </dl>

          <div className="flex flex-wrap justify-between gap-2 border-t border-[#222731] bg-[#12151B] px-4 py-2 text-[11px] text-[#9A9FA9]">
            <span className="tabular-nums">Sync terakhir: {formatDateTime(patch?.last_synced_at)}</span>
            <span>{cacheSourceLabel}</span>
          </div>
        </section>

        <section className="overflow-hidden rounded-lg bg-[#15181E]">
          <div className="border-b border-[#222731] bg-[#12151B] px-4 py-2.5">
            <h2 className="font-display text-base font-bold uppercase tracking-wide text-white">
              Glosarium Singkat
            </h2>
          </div>
          <dl className="divide-y divide-[#20242E] px-4 text-xs leading-relaxed">
            {GLOSSARY_ITEMS.map((item) => (
              <div key={item.term} className="py-2.5 sm:grid sm:grid-cols-[132px_1fr] sm:gap-3">
                <dt className="font-semibold text-[#F1D28A]">{item.term}</dt>
                <dd className="text-[#C4CAD4]">{item.desc}</dd>
              </div>
            ))}
          </dl>
        </section>

        <CloudSyncCard
          heroPool={heroPool}
          draftHistory={draftHistory}
          onReplacePool={onReplacePool}
          onReplaceHistory={onReplaceHistory}
        />

        <section className="space-y-3 border-t border-[#222731] pt-4 text-xs leading-relaxed text-[#9A9FA9]">
          <div>
            <h2 className="font-display text-sm font-bold uppercase tracking-wide text-[#ECEEF2]">
              Disclaimer &amp; Kredit
            </h2>
            <p className="mt-1">
              Mobile Legends Plus adalah proyek fan-made gratis dan non-komersial (second-screen pasif tanpa menyentuh klien game). Tidak berafiliasi dengan Moonton.{' '}
              <strong className="text-[#ECEEF2]">Data from Rone Arena API. Game data © Moonton.</strong>
            </p>
          </div>
        </section>
      </div>

      {/* Kolom kanan: Panduan Cepat + Distribusi Hero per Role */}
      <div className="space-y-4 lg:col-span-5">
        <section className="overflow-hidden rounded-lg bg-[#15181E]">
          <div className="flex items-center gap-2 border-b border-[#222731] bg-[#12151B] px-4 py-2.5">
            <Zap className="h-4 w-4 text-[#E2B455]" aria-hidden="true" />
            <h2 className="font-display text-base font-bold uppercase tracking-wide text-white">
              Cara Cepat Saat Draft
            </h2>
          </div>
          <ol className="divide-y divide-[#20242E] px-4 text-xs leading-relaxed text-[#C4CAD4]">
            <li className="flex gap-3 py-3">
              <span className="font-display flex h-6 w-6 shrink-0 items-center justify-center rounded bg-[#E2B455]/18 text-sm font-bold text-[#E2B455]">
                1
              </span>
              <span>
                Pilih <strong className="text-white">Rank Tier</strong> dan <strong className="text-white">First / Second Pick</strong> — jumlah ban &amp; urutan giliran otomatis menyesuaikan.
              </span>
            </li>
            <li className="flex gap-3 py-3">
              <span className="font-display flex h-6 w-6 shrink-0 items-center justify-center rounded bg-[#4D93F6]/18 text-sm font-bold text-[#9CC0F8]">
                2
              </span>
              <span>
                Ketik nama/alias lalu tekan <strong className="text-white">Enter</strong> (atau tap chip di bar atas). Tab panel otomatis berpindah antara <strong className="text-white">Smart Ban</strong> &amp; <strong className="text-white">Pick</strong>.
              </span>
            </li>
            <li className="flex gap-3 py-3">
              <span className="font-display flex h-6 w-6 shrink-0 items-center justify-center rounded bg-[#4CC38A]/18 text-sm font-bold text-[#8CD5B2]">
                3
              </span>
              <span>
                Saat draft penuh, cek tab <strong className="text-white">Build</strong> untuk item adaptif dan <strong className="text-white">Gameplan</strong> untuk strategi Early/Mid/Late. Salah pilih? Tap <strong className="text-white">×</strong> langsung di slot.
              </span>
            </li>
          </ol>
        </section>

        <section className="overflow-hidden rounded-lg bg-[#15181E]">
          <div className="border-b border-[#222731] bg-[#12151B] px-4 py-2.5">
            <h2 className="font-display text-base font-bold uppercase tracking-wide text-white">
              Distribusi Hero per Role
            </h2>
          </div>
          <ul className="space-y-2.5 px-4 py-3">
            {roleBreakdown.map(({ role, total, pct }) => {
              const metaRole = ROLE_META[role] || ROLE_META.ALL
              const Icon = metaRole.icon
              return (
                <li key={role} className="grid grid-cols-[96px_1fr_32px] items-center gap-2 text-xs tabular-nums">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#ECEEF2]">
                    <Icon className={`h-3.5 w-3.5 ${metaRole.color}`} aria-hidden="true" />
                    {role}
                  </span>
                  <div className="h-2 overflow-hidden rounded-sm bg-[#222731]">
                    <div
                      className="meter-bar h-full bg-[#4D93F6]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="text-right font-bold text-[#9A9FA9]">{total}</span>
                </li>
              )
            })}
          </ul>
        </section>
      </div>
    </div>
  )
}
