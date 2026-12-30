/**
 * Label ramah pemain untuk 23 kamus tag mekanik standar (supabase/schema.sql & scoring.js).
 */
export const TAG_LABELS = {
  anti_dash: 'Anti-Dash',
  anti_heal: 'Anti-Heal',
  anti_tank: 'Anti-Tank',
  aoe_burst: 'Burst Area',
  aoe_cc: 'CC Area',
  burst: 'Burst Tinggi',
  cc: 'Crowd Control',
  dash: 'Dash Lincah',
  dps: 'DPS Berkelanjutan',
  early_bully: 'Kuat Early',
  flex: 'Fleksibel',
  frontliner: 'Frontliner',
  hard_cc: 'Hard CC',
  high_mobility: 'Mobilitas Tinggi',
  initiator: 'Inisiator',
  late_scaler: 'Scaling Late',
  poke: 'Poke / Cicil',
  regen: 'Regen HP',
  shield: 'Shield Tebal',
  split_push: 'Split Push',
  suppression: 'Suppression',
  sustain: 'Sustain',
  wave_clear: 'Wave Clear',
}

export function formatTagLabel(tag) {
  const key = String(tag || '').trim().toLowerCase()
  if (TAG_LABELS[key]) return TAG_LABELS[key]
  return key
    .split('_')
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(' ')
}
