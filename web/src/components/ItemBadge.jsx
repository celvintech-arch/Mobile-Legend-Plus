import { useState } from 'react'

const ITEM_FRAME = {
  attack: 'border-[#9E3F3F] bg-[#211314] text-[#F4B4B8]',
  magic: 'border-[#5D4696] bg-[#191426] text-[#D0C1F7]',
  defense: 'border-[#3B628F] bg-[#121B26] text-[#B7D5F7]',
  movement: 'border-[#397A5C] bg-[#11201A] text-[#A8E3C6]',
  battle_spell: 'border-[#8E7134] bg-[#201A0F] text-[#F1D28A]',
  emblem: 'border-[#6A5A3E] bg-[#1C1812] text-[#E6D1AA]',
}

export function ItemBadge({ item }) {
  const itemKey = `${item?.slug || ''}:${item?.icon_url || ''}`
  const [failedKey, setFailedKey] = useState(null)
  const [openKey, setOpenKey] = useState(null)
  const imgFailed = failedKey === itemKey
  const open = openKey === itemKey

  const frameStyle = ITEM_FRAME[item?.category] || ITEM_FRAME.defense
  const hasNote = Boolean(item?.note && item.note !== item.name)

  return (
    <span className="inline-flex max-w-full flex-col items-start gap-1">
      <button
        type="button"
        onClick={() => hasNote && setOpenKey((v) => (v === itemKey ? null : itemKey))}
        aria-expanded={hasNote ? open : undefined}
        title={item?.note || item?.name}
        className={`press-tactile inline-flex items-center gap-1.5 rounded border py-1 pl-1 pr-2 text-left text-[11px] font-semibold ${
          hasNote ? 'cursor-pointer hover:brightness-110' : 'cursor-default'
        } ${open ? 'ring-1 ring-[#E2B455]/75' : ''} ${frameStyle}`}
      >
        {item?.icon_url && !imgFailed ? (
          <img
            src={item.icon_url}
            alt={item.name}
            width={24}
            height={24}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setFailedKey(itemKey)}
            className="h-6 w-6 shrink-0 rounded-sm bg-black/40 object-cover"
          />
        ) : (
          <span
            className="font-display flex h-6 w-6 shrink-0 items-center justify-center rounded-sm bg-black/35 text-[10px] font-bold"
            aria-hidden="true"
          >
            {(item?.name || '?').slice(0, 2).toUpperCase()}
          </span>
        )}
        <span className="truncate">{item?.name}</span>
      </button>
      {open && hasNote && (
        <span
          role="note"
          className="max-w-[260px] rounded border border-[#2F3644] bg-[#0E1013] px-2 py-1 text-[10px] font-normal leading-snug text-[#D6DBE4]"
        >
          {item.note}
        </span>
      )}
    </span>
  )
}
