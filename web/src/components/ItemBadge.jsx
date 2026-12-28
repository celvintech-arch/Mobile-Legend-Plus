import { useEffect, useState } from 'react'

const ITEM_FRAME = {
  attack: 'border-[#9E3F3F] bg-[#211314] text-[#F4B4B8]',
  magic: 'border-[#5D4696] bg-[#191426] text-[#D0C1F7]',
  defense: 'border-[#3B628F] bg-[#121B26] text-[#B7D5F7]',
  movement: 'border-[#397A5C] bg-[#11201A] text-[#A8E3C6]',
  battle_spell: 'border-[#8E7134] bg-[#201A0F] text-[#F1D28A]',
  emblem: 'border-[#6A5A3E] bg-[#1C1812] text-[#E6D1AA]',
}

export function ItemBadge({ item }) {
  const [imgFailed, setImgFailed] = useState(false)

  useEffect(() => {
    setImgFailed(false)
  }, [item?.icon_url])

  const frameStyle = ITEM_FRAME[item?.category] || ITEM_FRAME.defense

  return (
    <span
      title={item?.note || item?.name}
      className={`inline-flex items-center gap-1.5 rounded border py-1 pl-1 pr-2 text-[11px] font-semibold ${frameStyle}`}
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
          onError={() => setImgFailed(true)}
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
    </span>
  )
}
