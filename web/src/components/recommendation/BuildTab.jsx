import { AlertTriangle, ShieldAlert } from 'lucide-react'
import { HeroAvatar } from '../HeroAvatar'
import { ItemBadge } from '../ItemBadge'

export function BuildTab({
  buildAdvice,
  allyHeroes,
  effectiveBuildHeroSlug,
  onPickBuildHero,
  baneBuildVariant,
  onChangeBaneVariant,
}) {
  return (
    <div className="anim-tab">
      {buildAdvice.enemyCount === 0 ? (
        <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
          <ShieldAlert className="h-6 w-6 text-[#676E7D]" aria-hidden="true" />
          <p className="text-xs text-[#9A9FA9]">
            Pilih minimal 1 hero di sisi <strong className="text-[#E05263]">Musuh</strong> untuk mengaktifkan saran item adaptif.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#232732]">
          {allyHeroes.length > 0 && (
            <div className="space-y-1.5 bg-[#12151B] px-3 py-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#9A9FA9]">
                  Build untuk:{' '}
                  <strong className="text-white">
                    {buildAdvice.recipient?.name || 'Semua Role'}
                  </strong>{' '}
                  {buildAdvice.recipient?.label && buildAdvice.recipient?.slug && (
                    <span className="rounded bg-[#E2B455]/15 px-1.5 py-0.5 text-[9px] font-semibold text-[#F1D28A]">
                      {buildAdvice.recipient.label}
                    </span>
                  )}
                  {buildAdvice.recipient?.supportsBuildVariant && (
                    <span
                      role="group"
                      aria-label="Varian build Bane"
                      className="ml-1 inline-flex overflow-hidden rounded border border-[#2F3644] bg-[#0E1013]"
                    >
                      {['magic', 'physical'].map((variant) => {
                        const active = baneBuildVariant === variant
                        return (
                          <button
                            key={variant}
                            type="button"
                            aria-pressed={active}
                            onClick={() => onChangeBaneVariant(variant)}
                            className={`px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide transition-colors ${
                              active
                                ? variant === 'magic'
                                  ? 'bg-[#8F70D6] text-white'
                                  : 'bg-[#E2B455] text-[#0E1013]'
                                : 'text-[#9A9FA9] hover:text-white'
                            }`}
                          >
                            {variant === 'magic' ? 'Magic' : 'Physical'}
                          </button>
                        )
                      })}
                    </span>
                  )}
                </span>
                <div className="flex items-center gap-1 overflow-x-auto" role="tablist" aria-label="Pilih hero untuk saran build">
                  {allyHeroes.map((h) => {
                    const active = effectiveBuildHeroSlug === h.slug
                    return (
                      <button
                        key={`bh-${h.slug}`}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        title={`Build ${h.name}`}
                        aria-label={`Build ${h.name}`}
                        onClick={() => onPickBuildHero(h.slug)}
                        className={`press-tactile relative rounded p-0.5 transition-colors ${
                          active
                            ? 'bg-[#E2B455]/25 ring-1 ring-[#E2B455]'
                            : 'opacity-65 hover:opacity-100'
                        }`}
                      >
                        <HeroAvatar hero={h} size="xs" className="h-6 w-6 rounded-sm border-0" />
                      </button>
                    )
                  })}
                </div>
              </div>
              {buildAdvice.recipient?.overrideNote && (
                <p className="rounded border border-[#5B4922] bg-[#1F190D] px-2 py-1 text-[10px] leading-snug text-[#F1D28A]">
                  {buildAdvice.recipient.overrideNote}
                </p>
              )}
            </div>
          )}

          {(buildAdvice.damageSplit.magicPct > 0 || buildAdvice.damageSplit.physicalPct > 0) && (
            <div className="space-y-1.5 bg-[#12151B] px-3 py-2.5">
              <div className="flex items-center justify-between text-[11px] font-bold tabular-nums">
                <span className="text-[#C6B3F2]">MAGIC {buildAdvice.damageSplit.magicPct}%</span>
                <span className="text-[#E2B455]">PHYSICAL {buildAdvice.damageSplit.physicalPct}%</span>
              </div>
              <div className="flex h-2.5 overflow-hidden rounded-sm bg-[#232732]">
                <div className="bg-[#8F70D6] transition-all" style={{ width: `${buildAdvice.damageSplit.magicPct}%` }} />
                <div className="bg-[#E2B455] transition-all" style={{ width: `${buildAdvice.damageSplit.physicalPct}%` }} />
              </div>
            </div>
          )}

          {(buildAdvice.boots || buildAdvice.spells?.length > 0 || buildAdvice.emblems?.length > 0) && (
            <div className="space-y-2.5 bg-[#12151B]/60 px-3 py-2.5">
              <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#9A9FA9]">
                <span className="rounded bg-[#1B2332] px-1.5 py-0.5 text-[#9CC0F8]">1. Sepatu</span>
                <span>→</span>
                <span className="rounded bg-[#241316] px-1.5 py-0.5 text-[#F4A6AF]">2. Counter &amp; Bertahan</span>
                <span className="ml-auto text-[9px] font-normal normal-case text-[#9A9FA9]">
                  Lengkapi sisa slot dengan item core hero kamu · ketuk item untuk alasan
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {buildAdvice.boots && (
                  <div className="space-y-1.5">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-[#9A9FA9]">
                      Rekomendasi Sepatu
                    </span>
                    <ItemBadge item={buildAdvice.boots} />
                  </div>
                )}
                {buildAdvice.spells?.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-[#9A9FA9]">
                      Battle Spell
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {buildAdvice.spells.map((it) => (
                        <ItemBadge key={`sp-${it.slug}`} item={it} />
                      ))}
                    </div>
                  </div>
                )}
                {buildAdvice.emblems?.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-[#9A9FA9]">
                      Emblem Talent
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {buildAdvice.emblems.map((it) => (
                        <ItemBadge key={`em-${it.slug}`} item={it} />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {buildAdvice.flags.length === 0 ? (
            <p className="px-4 py-6 text-xs text-[#9A9FA9]">
              Belum ada flag build khusus untuk komposisi musuh saat ini.
            </p>
          ) : (
            buildAdvice.flags.map((flag) => (
              <div key={flag.id} className="space-y-2 px-3 py-3">
                <div className="flex items-center gap-2">
                  <AlertTriangle
                    className={`h-4 w-4 shrink-0 ${
                      flag.severity === 'high'
                        ? 'text-[#E05263]'
                        : flag.severity === 'medium'
                          ? 'text-[#E2B455]'
                          : 'text-[#4D93F6]'
                    }`}
                    aria-hidden="true"
                  />
                  <h3 className="font-display text-base font-bold uppercase tracking-wide text-white">
                    {flag.title}
                  </h3>
                </div>
                <p className="pl-6 text-[11px] text-[#9A9FA9]">{flag.reason}</p>
                {flag.items.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5 pl-6">
                    {flag.items.map((it) => (
                      <ItemBadge key={it.slug} item={it} />
                    ))}
                  </div>
                ) : (
                  flag.fallbackRule && (
                    <p className="pl-6 text-[11px] text-[#9A9FA9]">{flag.fallbackRule}</p>
                  )
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  )
}
