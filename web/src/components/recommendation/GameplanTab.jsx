import { CheckCircle2, Compass, Crosshair, XCircle } from 'lucide-react'
import { HeroAvatar } from '../HeroAvatar'

const TARGET_BADGE_STYLE = {
  danger: 'bg-[#E05263]/20 text-[#F4A6AF] border border-[#E05263]/40',
  warn: 'bg-[#E2B455]/18 text-[#F1D28A] border border-[#E2B455]/35',
  info: 'bg-[#4D93F6]/18 text-[#9CC0F8] border border-[#4D93F6]/35',
}

const TEMPO_STYLE = {
  gold: 'border-[#5B4922] bg-[#1F190D] text-[#F1D28A]',
  blue: 'border-[#2D456B] bg-[#121A26] text-[#9CC0F8]',
  green: 'border-[#284D3D] bg-[#111D18] text-[#8CD5B2]',
  info: 'border-[#2F3644] bg-[#141820] text-[#ECEEF2]',
}

export function GameplanTab({ gameplan, onSelectHeroDetail }) {
  return (
    <div className="anim-tab">
      {!gameplan.ready ? (
        <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
          <Compass className="h-6 w-6 text-[#676E7D]" aria-hidden="true" />
          <p className="text-xs text-[#9A9FA9]">
            Isi minimal 1 hero <strong className="text-[#E05263]">Musuh</strong> untuk membuka panduan gameplay melawan mereka.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#232732]">
          <div className={`space-y-1 border-b border-[#232732] px-3 py-3 ${TEMPO_STYLE[gameplan.tempo.tone] || TEMPO_STYLE.info}`}>
            <div className="flex items-center gap-2">
              <Compass className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="font-display text-sm font-bold uppercase tracking-wider">
                Tempo: {gameplan.tempo.badge}
              </span>
            </div>
            <p className="pl-6 text-[11px] leading-relaxed text-[#ECEEF2]/90">
              {gameplan.tempo.summary}
            </p>
          </div>

          {gameplan.targets.length > 0 && (
            <div className="space-y-2 px-3 py-3">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#E05263]">
                <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Prioritas Target Musuh</span>
              </div>
              <div className="space-y-1.5">
                {gameplan.targets.map((t) => (
                  <button
                    key={t.hero.id}
                    type="button"
                    onClick={() => onSelectHeroDetail?.(t.hero)}
                    className="flex w-full items-center gap-2.5 rounded border border-[#262B36] bg-[#12151B] px-2.5 py-2 text-left transition-colors hover:border-[#E05263]/60"
                  >
                    <HeroAvatar hero={t.hero} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-display text-sm font-bold uppercase tracking-wide text-white">
                          {t.hero.name}
                        </span>
                        <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          TARGET_BADGE_STYLE[t.tone] || TARGET_BADGE_STYLE.info
                        }`}>
                          {t.label}
                        </span>
                      </div>
                      <p className="text-[11px] leading-snug text-[#9A9FA9]">{t.note}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-2 px-3 py-3 sm:grid-cols-3">
            {gameplan.phases.map((p) => (
              <div
                key={p.id}
                className="space-y-1.5 rounded border border-[#262B36] bg-[#12151B] p-2.5"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-display text-sm font-bold uppercase tracking-wide text-[#E2B455]">
                    {p.title}
                  </span>
                  <span className="text-[10px] font-semibold text-[#676E7D] tabular-nums">
                    {p.time}
                  </span>
                </div>
                <ul className="space-y-1 text-[11px] leading-relaxed text-[#C4CAD4]">
                  {p.points.map((pt) => (
                    <li key={pt} className="flex items-start gap-1.5">
                      <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#E2B455]" aria-hidden="true" />
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="space-y-1.5 px-3 py-3">
            <span className="block text-[10px] font-bold uppercase tracking-wider text-[#9A9FA9]">
              Disiplin &amp; Waspada
            </span>
            <ul className="space-y-1.5">
              {gameplan.dosAndDonts.map((rule) => (
                <li
                  key={rule.text}
                  className={`flex items-start gap-2 rounded border px-2.5 py-1.5 text-[11px] leading-snug ${
                    rule.type === 'dont'
                      ? 'border-[#4A262D] bg-[#1D1316] text-[#F4B4BC]'
                      : 'border-[#284D3D] bg-[#111D18] text-[#A8E3C6]'
                  }`}
                >
                  {rule.type === 'dont' ? (
                    <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E05263]" aria-hidden="true" />
                  ) : (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#4CC38A]" aria-hidden="true" />
                  )}
                  <span>{rule.text}</span>
                </li>
              ))}
            </ul>
          </div>

          {gameplan.retributionRef?.length > 0 && (
            <details className="group bg-[#12151B] px-3 py-2 text-[10px] text-[#9A9FA9]">
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-2 gap-y-1 font-semibold text-[#C4CAD4] hover:text-white">
                <span className="font-display rounded bg-[#E2B455]/18 px-1.5 py-px text-[9px] font-bold uppercase tracking-wider text-[#F1D28A]">
                  Retri {gameplan.patchId}
                </span>
                {gameplan.isNotesStale && (
                  <span className="rounded bg-[#262B36] px-1.5 py-px text-[9px] font-medium text-[#A5ACB8]">
                    Referensi {gameplan.notesPatchId}
                  </span>
                )}
                <span className="tabular-nums">
                  {gameplan.retributionRef
                    .map((r) => `${r.minute}m=${r.damage}`)
                    .join(' · ')}
                </span>
                <span className="ml-auto text-[9px] text-[#676E7D] group-open:hidden">
                  + Makro
                </span>
                <span className="ml-auto hidden text-[9px] text-[#676E7D] group-open:inline">
                  − Tutup
                </span>
              </summary>
              {gameplan.patchNotes?.length > 0 && (
                <ul className="mt-2 space-y-1 border-t border-[#222731] pt-2 text-[10px] leading-snug text-[#9A9FA9]">
                  {gameplan.patchNotes.map((note) => (
                    <li key={note} className="flex items-start gap-1.5">
                      <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#E2B455]" aria-hidden="true" />
                      <span>{note}</span>
                    </li>
                  ))}
                </ul>
              )}
            </details>
          )}
        </div>
      )}
    </div>
  )
}
