import { Ban, Plus, Star, X } from 'lucide-react'
import { HeroAvatar } from './HeroAvatar'
import { LaneIcon } from './LaneIcon'

export function BanSlot({ slotIndex, side, hero, isNext, onClick, onClear }) {
  const sideLabel = side === 'ally' ? 'Tim' : 'Musuh'
  return (
    <div className="group relative">
      <button
        type="button"
        onClick={onClick}
        aria-label={`Ban ${sideLabel} ${slotIndex + 1}${hero ? `: ${hero.name}` : ' (kosong)'}`}
        className={`press-tactile relative flex h-11 w-full items-center justify-center overflow-hidden rounded border ${
          hero
            ? 'lock-flash-ban border-[#614C24] bg-[#1C1812]'
            : isNext
              ? 'anim-turn-pulse border-[#E2B455] bg-[#241E12] text-[#E2B455]'
              : 'border-[#252A34] bg-[#12141A] text-[#5C6372] hover:border-[#3E4656]'
        }`}
      >
        {hero ? (
          <span key={hero.slug} className="anim-lock-in relative h-full w-full">
            <HeroAvatar hero={hero} size="sm" className="h-full w-full rounded-none border-0 opacity-60 grayscale-[65%]" />
            <span className="absolute inset-0 flex items-center justify-center bg-black/35" aria-hidden="true">
              <Ban className="h-3.5 w-3.5 text-[#E2B455]" />
            </span>
          </span>
        ) : (
          <span className="font-display text-[11px] font-bold tracking-wider tabular-nums">
            B{slotIndex + 1}
          </span>
        )}
      </button>
      {hero && onClear && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onClear()
          }}
          aria-label={`Hapus ban ${hero.name}`}
          className="absolute -right-1.5 -top-1.5 z-20 flex h-6 w-6 items-center justify-center rounded-full border border-[#3E4656] bg-[#111318] text-[#C4CAD4] opacity-90 transition-opacity hover:border-[#E05263] hover:text-[#F4A6AF] focus:opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:focus:opacity-100"
        >
          <X className="h-3 w-3" aria-hidden="true" />
        </button>
      )}
    </div>
  )
}

export function CinematicPickSlot({ index, side, hero, stat, isPoolHero, isNext, onClick, onClear }) {
  const isAlly = side === 'ally'
  const sideLabel = isAlly ? 'Tim' : 'Musuh'
  const lane = hero?.lanes?.[0] || ''

  const borderClass = hero
    ? isAlly
      ? 'lock-flash-ally border-[#3360A8]'
      : 'lock-flash-enemy border-[#9E3644]'
    : isNext
      ? isAlly
        ? 'anim-turn-pulse border-[#4D93F6] bg-[#131C2B]'
        : 'anim-turn-pulse border-[#E05263] bg-[#241317]'
      : 'border-[#252A34] bg-[#12141A] hover:border-[#3D4555]'

  return (
    <div className="group relative">
      <button
        type="button"
        onClick={onClick}
        aria-label={`Pick ${sideLabel} ${index + 1}${hero ? `: ${hero.name}` : ' (kosong)'}`}
        className={`press-tactile relative flex h-[44px] w-full items-center overflow-hidden rounded-md border lg:h-[78px] ${
          isAlly ? 'text-left' : 'flex-row-reverse text-right'
        } ${borderClass}`}
      >
        {hero?.icon_url && (
          <img
            src={hero.icon_url}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover opacity-28 blur-md"
          />
        )}
        {hero && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 ${
              isAlly
                ? 'bg-gradient-to-r from-[#0F1B2E]/95 via-[#111722]/75 to-transparent'
                : 'bg-gradient-to-l from-[#2A1116]/95 via-[#1C1215]/75 to-transparent'
            }`}
          />
        )}

        {/* Portrait anchor */}
        <div
          className={`relative z-10 h-full w-[42px] shrink-0 overflow-hidden lg:w-[74px] ${
            hero ? (isAlly ? 'border-r border-[#3360A8]/50' : 'border-l border-[#9E3644]/50') : ''
          }`}
        >
          {hero ? (
            hero.icon_url ? (
              <img
                key={hero.slug}
                src={hero.icon_url}
                alt={hero.name}
                referrerPolicy="no-referrer"
                className="anim-lock-in h-full w-full object-cover object-top"
              />
            ) : (
              <HeroAvatar key={hero.slug} hero={hero} size="lg" className="anim-lock-in h-full w-full rounded-none border-0" />
            )
          ) : (
            <div
              className={`flex h-full w-full items-center justify-center ${
                isNext ? (isAlly ? 'text-[#4D93F6]' : 'text-[#E05263]') : 'text-[#555C6B]'
              }`}
            >
              <Plus className="h-4 w-4 lg:h-5 lg:w-5" aria-hidden="true" />
            </div>
          )}
        </div>

        {/* Text overlay */}
        <div
          className={`relative z-10 min-w-0 flex-1 py-0.5 lg:px-2.5 lg:py-1 ${
            hero ? (isAlly ? 'pl-2 pr-6' : 'pl-6 pr-2') : 'px-2'
          }`}
        >
          {hero ? (
            <>
              <div className={`flex min-w-0 items-center gap-1 ${isAlly ? '' : 'justify-end'}`}>
                {isPoolHero && isAlly && (
                  <span role="img" aria-label="Hero andalan" className="shrink-0">
                    <Star className="h-3 w-3 fill-[#E2B455] text-[#E2B455]" aria-hidden="true" />
                  </span>
                )}
                <span className="font-display min-w-0 truncate text-sm font-bold uppercase leading-none tracking-wide text-white lg:text-xl">
                  {hero.name}
                </span>
                {isPoolHero && !isAlly && (
                  <span role="img" aria-label="Hero andalan" className="shrink-0">
                    <Star className="h-3 w-3 fill-[#E2B455] text-[#E2B455]" aria-hidden="true" />
                  </span>
                )}
              </div>
              <div
                className={`mt-0.5 flex items-center gap-1 text-[10px] leading-none text-[#C4CAD4] lg:mt-1 lg:gap-1.5 lg:text-[11px] ${
                  isAlly ? '' : 'justify-end'
                }`}
              >
                {lane && <LaneIcon lane={lane} className="h-2.5 w-2.5 opacity-85 lg:h-3 lg:w-3" />}
                <span className="truncate">{lane.replace(' Lane', '') || hero.roles?.[0] || 'Flex'}</span>
                {stat?.win_rate != null && (
                  <span
                    className={`font-semibold tabular-nums ${
                      Number(stat.win_rate) >= 51 ? 'text-[#4CC38A]' : 'text-[#ECEEF2]'
                    }`}
                  >
                    {Number(stat.win_rate).toFixed(1)}%
                  </span>
                )}
              </div>
            </>
          ) : (
            <div className={isAlly ? '' : 'text-right'}>
              <p
                className={`font-display text-xs font-bold uppercase tracking-wider lg:text-sm ${
                  isNext ? 'text-white' : 'text-[#8F96A3]'
                }`}
              >
                {isNext ? 'Pilih Hero' : `Pick ${index + 1}`}
              </p>
              <p className="hidden text-[10px] text-[#8F96A3] lg:block">
                {isAlly ? 'Slot Tim' : 'Slot Musuh'}
              </p>
            </div>
          )}
        </div>
      </button>

      {hero && onClear && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onClear()
          }}
          aria-label={`Hapus ${hero.name} dari slot`}
          className={`absolute top-1 z-20 flex h-6 w-6 items-center justify-center rounded-full border border-[#3E4656] bg-[#0E1013]/90 text-[#C4CAD4] opacity-90 transition-opacity hover:border-[#E05263] hover:text-[#F4A6AF] focus:opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:focus:opacity-100 ${
            isAlly ? 'right-1' : 'left-1'
          }`}
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  )
}
