/**
 * Deteksi hero yang mengalami pergeseran meta terbesar (Rising / Falling)
 * berdasarkan `trend_delta_ban` & `trend_delta_pick` pada rank tier aktif.
 * Pure JS (tanpa dependency React).
 */

const MIN_SHIFT_CONFIDENCE = 0.25

function computeShiftScore(stat) {
  if (!stat) return 0
  const dBan = stat.trend_delta_ban != null ? Number(stat.trend_delta_ban) : 0
  const dPick = stat.trend_delta_pick != null ? Number(stat.trend_delta_pick) : 0
  const safeBan = Number.isFinite(dBan) ? dBan : 0
  const safePick = Number.isFinite(dPick) ? dPick : 0
  // Skala pick rate lebih kecil (~0.2-2%) dibanding ban rate (~2-15%)
  return safeBan + safePick * 4.5
}

export function computeMetaShifts(heroes = [], statsByHeroId = new Map(), { limit = 4 } = {}) {
  const rows = []
  for (const hero of heroes) {
    if (!hero || hero.is_active === false) continue
    const stat = statsByHeroId.get(hero.id)
    if (!stat) continue
    const pr = stat.pick_rate != null ? Number(stat.pick_rate) : 0
    const conf =
      stat.sample_confidence != null
        ? Number(stat.sample_confidence)
        : pr / (pr + 0.8)
    if (conf < MIN_SHIFT_CONFIDENCE) continue

    const dBan = stat.trend_delta_ban != null && Number.isFinite(Number(stat.trend_delta_ban))
      ? Number(stat.trend_delta_ban)
      : 0
    const dPick = stat.trend_delta_pick != null && Number.isFinite(Number(stat.trend_delta_pick))
      ? Number(stat.trend_delta_pick)
      : 0
    const score = computeShiftScore(stat)
    if (Math.abs(score) < 0.8) continue

    rows.push({
      hero,
      stat,
      trendBan: dBan,
      trendPick: dPick,
      score: Number(score.toFixed(2)),
    })
  }

  const rising = rows
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)

  const falling = rows
    .filter((r) => r.score < 0)
    .sort((a, b) => a.score - b.score)
    .slice(0, limit)

  return { rising, falling }
}
