import { useMemo, useRef, useState } from 'react'
import { Download, Search, Trash2, Upload, X } from 'lucide-react'
import { STANDARD_LANES, STANDARD_ROLES } from '../lib/dataCache'
import { exportHeroPoolJson, parseImportedHeroPool } from '../lib/heroPool'
import { HeroPortraitTile } from '../components/HeroPortraitTile'
import { LaneIcon } from '../components/LaneIcon'
import { PersonalStatsPanel } from '../components/PersonalStatsPanel'
import { SquadPanel } from '../components/SquadPanel'
import { ROLE_META } from '../components/RoleMeta'

export function HeroPoolPage({
  heroes,
  heroPool,
  heroPoolSlugs,
  onToggleHero,
  onToggleHeroLane = null,
  onReplacePool,
  onClearPool,
  heroStats = [],
  heroTags = [],
  heroMatchups = [],
  rankTier = 'all',
  patchId = '-',
  onLoadSquadToDraft,
  pendingSquadInvite = null,
  onConsumeSquadInvite = null,
  draftHistory = [],
  onAddHistoryEntry,
  onUpdateOutcome,
  onReplaceHistory,
  onDeleteHistoryEntry,
  activeSubTab = 'heroes',
  onSubTabChange = null,
}) {
  const [localSubTab, setLocalSubTab] = useState('heroes')
  const [activeRole, setActiveRole] = useState(STANDARD_ROLES[0])
  const [editingHeroSlug, setEditingHeroSlug] = useState(null)
  const [query, setQuery] = useState('')
  const [onlySelected, setOnlySelected] = useState(false)
  const [feedback, setFeedback] = useState(null)
  const fileInputRef = useRef(null)

  const currentSubTab = onSubTabChange ? activeSubTab : localSubTab
  const setSubTab = (tab) => {
    if (onSubTabChange) onSubTabChange(tab)
    else setLocalSubTab(tab)
  }

  const totalUnique = heroPoolSlugs.size
  const laneCoverage = useMemo(
    () =>
      STANDARD_LANES.map((lane) => ({
        lane,
        short: lane.replace(' Lane', ''),
        count: Array.isArray(heroPool?.[lane]) ? heroPool[lane].length : 0,
      })),
    [heroPool]
  )
  const editingHero = useMemo(
    () => (editingHeroSlug ? heroes.find((h) => h.slug === editingHeroSlug) : null),
    [editingHeroSlug, heroes]
  )

  const roleCounts = useMemo(() => {
    const map = {}
    for (const role of STANDARD_ROLES) {
      map[role] = { total: 0, selected: 0 }
    }
    for (const hero of heroes) {
      const roles = Array.isArray(hero.roles) ? hero.roles : []
      const isSelected = heroPoolSlugs.has(hero.slug)
      for (const role of STANDARD_ROLES) {
        if (roles.some((r) => r.toLowerCase() === role.toLowerCase())) {
          map[role].total += 1
          if (isSelected) map[role].selected += 1
        }
      }
    }
    return map
  }, [heroes, heroPoolSlugs])

  const selectedInRoleCount = roleCounts[activeRole]?.selected || 0

  const filteredHeroes = useMemo(() => {
    const q = query.trim().toLowerCase()
    const target = activeRole.toLowerCase()
    return heroes
      .filter((hero) => {
        const roles = Array.isArray(hero.roles) ? hero.roles : []
        if (!roles.some((r) => r.toLowerCase() === target)) return false
        if (onlySelected && !heroPoolSlugs.has(hero.slug)) return false
        if (!q) return true
        return (
          hero.name.toLowerCase().includes(q) ||
          hero.slug.toLowerCase().includes(q) ||
          (Array.isArray(hero.aliases) && hero.aliases.some((a) => a.toLowerCase().includes(q)))
        )
      })
      .sort((a, b) => {
        const aSel = heroPoolSlugs.has(a.slug) ? 0 : 1
        const bSel = heroPoolSlugs.has(b.slug) ? 0 : 1
        if (aSel !== bSel) return aSel - bSel
        return a.name.localeCompare(b.name)
      })
  }, [heroes, activeRole, query, onlySelected, heroPoolSlugs])

  function handleExport() {
    exportHeroPoolJson(heroPool)
    setFeedback({ type: 'success', text: 'Hero Pool diunduh sebagai JSON.' })
  }

  async function handleImportFile(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      const text = await file.text()
      const validSlugs = new Set(heroes.map((h) => h.slug))
      const { pool, importedCount } = parseImportedHeroPool(text, validSlugs)
      onReplacePool(pool)
      setFeedback({ type: 'success', text: `Berhasil impor ${importedCount} entri hero pool.` })
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'File JSON tidak dapat dibaca.' })
    }
  }

  return (
    <div className="anim-tab space-y-3">
      {/* Segmented Sub-Tab 3 Tombol Besar (tetap di dalam tab Pool) */}
      <div
        role="tablist"
        aria-label="Bagian halaman Pool"
        className="grid grid-cols-3 gap-1 rounded-lg border border-[#262B36] bg-[#12151B] p-1"
      >
        {[
          { id: 'heroes', label: 'Hero Saya', badge: totalUnique > 0 ? `${totalUnique}` : null },
          { id: 'riwayat', label: 'Riwayat & Scan', badge: draftHistory.length > 0 ? `${draftHistory.length}` : null },
          { id: 'mabar', label: 'Mabar / Squad', badge: null },
        ].map((tab) => {
          const isActive = currentSubTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setSubTab(tab.id)}
              className={`press-tactile flex min-h-11 items-center justify-center gap-1.5 rounded-md px-2 text-xs font-bold tracking-wide transition-colors sm:text-sm ${
                isActive
                  ? 'bg-[#1D2330] text-white shadow-sm ring-1 ring-[#E2B455]/65'
                  : 'text-[#9A9FA9] hover:bg-white/[0.03] hover:text-white'
              }`}
            >
              <span className="truncate">{tab.label}</span>
              {tab.badge && (
                <span className={`rounded px-1.5 py-px text-[10px] font-bold leading-none tabular-nums ${
                  isActive ? 'bg-[#E2B455]/25 text-[#F1D28A]' : 'bg-[#232732] text-[#B4BAC6]'
                }`}>
                  {tab.badge}
                </span>
              )}
            </button>
          )
        })}
      </div>

      {/* Sub-Tab 1: Hero Saya */}
      {currentSubTab === 'heroes' && (
        <div className="anim-tab space-y-3">
          <div className="space-y-2.5 border-b border-[#262B36] pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h1 className="font-display text-2xl font-bold uppercase tracking-wide text-white">
                  Hero Pool Pribadi
                </h1>
                <p className="text-xs text-[#A5ACB8]">
                  Ketuk portrait (kotak centang kanan atas) untuk menandai hero andalan — tersimpan lokal (<strong className="tabular-nums text-[#E2B455]">{totalUnique}</strong> hero).
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={handleExport}
                  className="press-tactile inline-flex min-h-10 items-center gap-1.5 rounded border border-[#2F3644] bg-[#15181E] px-3 text-xs font-semibold text-[#ECEEF2] hover:border-[#E2B455]"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Export Pool
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="press-tactile inline-flex min-h-10 items-center gap-1.5 rounded border border-[#2F3644] bg-[#15181E] px-3 text-xs font-semibold text-[#ECEEF2] hover:border-[#E2B455]"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  Import Pool
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={handleImportFile}
                  className="hidden"
                  aria-label="Pilih file JSON Hero Pool"
                />
                {totalUnique > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      onClearPool()
                      setFeedback({ type: 'success', text: 'Hero Pool dikosongkan.' })
                    }}
                    className="press-tactile inline-flex min-h-10 items-center gap-1.5 rounded border border-[#4A262D] bg-[#1B1315] px-3 text-xs font-semibold text-[#F08A95]"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Hapus
                  </button>
                )}
              </div>
            </div>

            {feedback && (
              <div
                role={feedback.type === 'error' ? 'alert' : 'status'}
                className={`flex items-center justify-between gap-2 rounded border px-3 py-2 text-xs ${
                  feedback.type === 'error'
                    ? 'border-[#562A32] bg-[#1D1316] text-[#F08A95]'
                    : 'border-[#284D3D] bg-[#121D18] text-[#8CD5B2]'
                }`}
              >
                <span>{feedback.text}</span>
                <button
                  type="button"
                  onClick={() => setFeedback(null)}
                  aria-label="Tutup pesan"
                  className="flex h-7 w-7 items-center justify-center"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            )}

            {/* Ringkasan cakupan 5 Lane (sinkron dengan Draft & Squad) */}
            <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
              <span className="font-semibold uppercase tracking-wider text-[#9A9FA9]">Cakupan Lane:</span>
              {laneCoverage.map((lc) => (
                <span
                  key={lc.lane}
                  className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-semibold tabular-nums ${
                    lc.count === 0
                      ? 'border-[#5B4922] bg-[#1F190D] text-[#F1D28A]'
                      : 'border-[#284D3D] bg-[#111D18] text-[#8CD5B2]'
                  }`}
                >
                  <LaneIcon lane={lc.lane} className="h-3 w-3" />
                  <span>{lc.short}</span>
                  <strong>{lc.count}</strong>
                </span>
              ))}
            </div>

            {/* Editor Multi-Lane Flex untuk hero yang baru ditandai */}
            {onToggleHeroLane && editingHero && heroPoolSlugs.has(editingHero.slug) && (
              <div className="flex flex-wrap items-center gap-1.5 rounded border border-[#2F3644] bg-[#12151B] px-2.5 py-2 text-[11px]">
                <span className="font-semibold text-[#ECEEF2]">
                  Lane <strong className="text-[#F1D28A]">{editingHero.name}</strong> (bisa lebih dari 1):
                </span>
                {STANDARD_LANES.map((lane) => {
                  const active = (heroPool?.[lane] || []).includes(editingHero.slug)
                  return (
                    <button
                      key={`fx-${lane}`}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onToggleHeroLane(editingHero, lane)}
                      className={`press-tactile rounded border px-2 py-0.5 text-[10px] font-semibold ${
                        active
                          ? 'border-[#4D93F6] bg-[#4D93F6]/22 text-[#9CC0F8]'
                          : 'border-[#272C37] bg-[#0E1013] text-[#9A9FA9] hover:text-white'
                      }`}
                    >
                      {lane.replace(' Lane', '')}
                    </button>
                  )
                })}
                <button
                  type="button"
                  onClick={() => {
                    onToggleHero(editingHero, activeRole)
                    setEditingHeroSlug(null)
                  }}
                  className="press-tactile rounded border border-[#562A32] bg-[#1D1316] px-2 py-0.5 text-[10px] font-semibold text-[#F4A6AF] hover:bg-[#E05263] hover:text-white"
                >
                  Hapus dari Pool
                </button>
                <button
                  type="button"
                  onClick={() => setEditingHeroSlug(null)}
                  aria-label="Tutup pengatur lane"
                  className="ml-auto flex h-6 w-6 items-center justify-center text-[#9A9FA9] hover:text-white"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex gap-1.5 overflow-x-auto pb-0.5" role="tablist" aria-label="Pilih role hero pool">
                {STANDARD_ROLES.map((role) => {
                  const { selected, total } = roleCounts[role] || { selected: 0, total: 0 }
                  const isActive = role === activeRole
                  const meta = ROLE_META[role]
                  const Icon = meta.icon
                  return (
                    <button
                      key={role}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setActiveRole(role)}
                      className={`press-tactile inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded border px-3 text-xs font-semibold ${
                        isActive
                          ? 'border-[#E2B455] bg-[#E2B455]/18 text-[#F1D28A]'
                          : 'border-[#262B36] bg-[#15181E] text-[#B4BAC6] hover:text-white'
                      }`}
                    >
                      <Icon className={`h-3.5 w-3.5 ${isActive ? 'text-[#E2B455]' : meta.color}`} aria-hidden="true" />
                      <span>{role}</span>
                      <span className="font-display text-xs tabular-nums">
                        <span className={selected > 0 ? 'text-[#F1D28A]' : 'text-[#A5ACB8]'}>{selected}</span>
                        <span className="text-[#8F96A3]">/{total}</span>
                      </span>
                    </button>
                  )
                })}
              </div>

              <div className="relative min-w-[180px] flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8F96A3]" aria-hidden="true" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={`Cari hero ${activeRole}...`}
                  aria-label={`Cari hero ${activeRole}`}
                  className="min-h-10 w-full rounded border border-[#2F3644] bg-[#15181E] pl-9 pr-3 text-xs text-[#ECEEF2] placeholder:text-[#8F96A3] focus:border-[#E2B455] focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={() => setOnlySelected((prev) => !prev)}
                aria-pressed={onlySelected}
                className={`press-tactile min-h-10 shrink-0 rounded border px-3 text-xs font-semibold ${
                  onlySelected
                    ? 'border-[#E2B455] bg-[#E2B455]/18 text-[#F1D28A]'
                    : 'border-[#2F3644] bg-[#15181E] text-[#B4BAC6]'
                }`}
              >
                Terpilih ({selectedInRoleCount})
              </button>
            </div>
          </div>

          {/* Portrait Grid */}
          {filteredHeroes.length === 0 ? (
            <p className="rounded-md border border-[#262B36] bg-[#15181E] px-4 py-12 text-center text-xs text-[#9A9FA9]">
              {onlySelected ? `Belum ada hero ${activeRole} ditandai.` : `Hero ${activeRole} tidak ditemukan.`}
            </p>
          ) : (
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-7 lg:grid-cols-9 xl:grid-cols-10">
              {filteredHeroes.map((hero) => (
                <HeroPortraitTile
                  key={`${activeRole}-${hero.slug}`}
                  hero={hero}
                  selected={heroPoolSlugs.has(hero.slug)}
                  showCheck
                  onClick={() => {
                    const wasSelected = heroPoolSlugs.has(hero.slug)
                    if (!wasSelected) {
                      onToggleHero(hero, activeRole)
                      if (onToggleHeroLane) setEditingHeroSlug(hero.slug)
                    } else if (onToggleHeroLane && editingHeroSlug !== hero.slug) {
                      // Hero sudah terpilih: buka editor multi-lane dulu agar tidak terhapus tidak sengaja
                      setEditingHeroSlug(hero.slug)
                    } else {
                      onToggleHero(hero, activeRole)
                      if (editingHeroSlug === hero.slug) setEditingHeroSlug(null)
                    }
                  }}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Sub-Tab 2: Riwayat & Scan */}
      {currentSubTab === 'riwayat' && (
        <div className="anim-tab">
          <PersonalStatsPanel
            heroes={heroes}
            heroPool={heroPool}
            draftHistory={draftHistory}
            rankTier={rankTier}
            patchId={patchId}
            alwaysOpen
            onAddHistoryEntry={onAddHistoryEntry}
            onUpdateOutcome={onUpdateOutcome}
            onReplaceHistory={onReplaceHistory}
            onDeleteHistoryEntry={onDeleteHistoryEntry}
            onQuickAddPoolHero={(hero) => hero && onToggleHero(hero, hero.roles?.[0])}
          />
        </div>
      )}

      {/* Sub-Tab 3: Mabar / Squad */}
      {currentSubTab === 'mabar' && (
        <div className="anim-tab">
          <SquadPanel
            heroes={heroes}
            heroPool={heroPool}
            heroStats={heroStats}
            heroTags={heroTags}
            heroMatchups={heroMatchups}
            rankTier={rankTier}
            alwaysOpen
            onLoadSquadToDraft={onLoadSquadToDraft}
            pendingSquadInvite={pendingSquadInvite}
            onConsumeSquadInvite={onConsumeSquadInvite}
          />
        </div>
      )}
    </div>
  )
}
