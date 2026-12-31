/**
 * Builder geometri SVG bersama untuk grafik kurva win-rate durasi pertandingan
 * (dipakai TeamPowerMeter, HeroDetailModal, dan HeroCompareModal).
 */
export function buildCurveGeometry(
  seriesList,
  {
    pointCount,
    width = 280,
    height = 84,
    padL = 26,
    padR = 10,
    padT = 8,
    padB = 18,
    minFloor = 48,
    maxCeil = 52,
    padY = 0.8,
  }
) {
  const values = []
  for (const vals of seriesList) {
    for (const v of vals) {
      if (v != null && Number.isFinite(v)) values.push(v)
    }
  }
  if (values.length < 2 || pointCount < 2) return null

  const innerW = width - padL - padR
  const innerH = height - padT - padB
  const minY = Math.floor(Math.min(...values, minFloor) - padY)
  const maxY = Math.ceil(Math.max(...values, maxCeil) + padY)
  const spanY = Math.max(2, maxY - minY)

  const xOf = (idx) => padL + (idx / Math.max(1, pointCount - 1)) * innerW
  const yOf = (val) => padT + (1 - (val - minY) / spanY) * innerH

  const polylines = seriesList.map((vals) =>
    vals
      .map((v, idx) => (v != null && Number.isFinite(v) ? `${xOf(idx).toFixed(1)},${yOf(v).toFixed(1)}` : null))
      .filter(Boolean)
      .join(' ')
  )

  const midY = yOf(50)
  return {
    W: width,
    H: height,
    padL,
    padR,
    padT,
    padB,
    innerW,
    innerH,
    minY,
    maxY,
    xOf,
    yOf,
    polylines,
    midY,
    showMid: midY >= padT && midY <= padT + innerH,
  }
}
