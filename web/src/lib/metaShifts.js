/**
 * Deteksi hero yang mengalami pergeseran meta terbesar (Rising / Falling)
 * berdasarkan `trend_delta_ban` & `trend_delta_pick` pada rank tier aktif.
 * Pure JS (tanpa dependency React).
 */

const MIN_SHIFT_CONFIDENCE = 0.25

function parseFiniteDelta(val) {
  if (val == null) return 0
  const n = Number(val)
  return Number.isFinite(n) ? n : 0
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

    const dBan = parseFiniteDelta(stat.trend_delta_ban)
    const dPick = parseFiniteDelta(stat.trend_delta_pick)
    // Skala pick rate lebih kecil (~0.2-2%) dibanding ban rate (~2-15%)
    const score = dBan + dPick * 4.5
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
