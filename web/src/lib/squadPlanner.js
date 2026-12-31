/**
 * Aplikasi ML Plus — Squad / Mabar Mode Planner (v0.4a)
 * 100% client-side, pure JS (tanpa dependency React/Supabase).
 *
 * Memungkinkan 2–5 pemain bertukar Hero Pool lewat kode/tautan ringkas
 * tanpa login, lalu mengoptimasi pembagian 5 lane unik + kombo sinergi tim.
 */

export const SQUAD_LANES = [
  { id: 'EXP Lane', shortLabel: 'EXP', code: 'e' },
  { id: 'Jungle', shortLabel: 'Jungle', code: 'j' },
  { id: 'Mid Lane', shortLabel: 'Mid', code: 'm' },
  { id: 'Gold Lane', shortLabel: 'Gold', code: 'g' },
  { id: 'Roam', shortLabel: 'Roam', code: 'r' },
]

const LANE_CODE_TO_ID = Object.fromEntries(SQUAD_LANES.map((l) => [l.code, l.id]))
const LANE_ID_TO_CODE = Object.fromEntries(SQUAD_LANES.map((l) => [l.id, l.code]))
const SQUAD_STORAGE_KEY = 'mlplus_squad_members_v1'
const INVITE_PREFIX = 'mlp1.'
const ROOM_PREFIX = 'mlr1.'
const MAX_SQUAD_MEMBERS = 5
const MAX_NAME_LENGTH = 24
const MAX_SLUGS_PER_LANE = 12

function bytesToBase64Url(bytes) {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i])
  }
  const b64 = typeof btoa === 'function'
    ? btoa(binary)
    : Buffer.from(bytes).toString('base64')
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function base64UrlToBytes(str) {
  if (!str || !/^[A-Za-z0-9\-_]+$/.test(str)) return null
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4)
  try {
    if (typeof atob === 'function') {
      const binary = atob(padded)
      const bytes = new Uint8Array(binary.length)
      for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i)
      }
      return bytes
    }
    return new Uint8Array(Buffer.from(padded, 'base64'))
  } catch {
    return null
  }
}

function encodeCompactObject(prefix, payload) {
  const json = JSON.stringify(payload)
  const bytes = new TextEncoder().encode(json)
  return `${prefix}${bytesToBase64Url(bytes)}`
}

function decodeCompactObject(rawInput, expectedPrefix, queryParamKey) {
  if (typeof rawInput !== 'string') return null
  let token = rawInput.trim()
  if (!token) return null

  // Terima baik full URL (?sq=... / ?sr=...) maupun kode mentah
  if (token.includes('://') || token.includes('?')) {
    try {
      const url = token.includes('://') ? new URL(token) : new URL(`https://x/${token.startsWith('?') ? token : `?${token}`}`)
      const fromParam = url.searchParams.get(queryParamKey)
      if (!fromParam) return null
      token = fromParam.trim()
    } catch {
      return null
    }
  }

  if (!token.startsWith(expectedPrefix)) return null
  const b64Part = token.slice(expectedPrefix.length)
  if (!b64Part || b64Part.length > 6000) return null

  const bytes = base64UrlToBytes(b64Part)
  if (!bytes) return null

  try {
    const json = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    const parsed = JSON.parse(json)
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

function createEmptySquadPool() {
  return SQUAD_LANES.reduce((acc, l) => {
    acc[l.id] = []
    return acc
  }, {})
}

function sanitizeName(name, fallback = 'Pemain') {
  const cleaned = String(name || '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, MAX_NAME_LENGTH)
  return cleaned || fallback
}

function sanitizeSlugList(list, validSlugsSet = null) {
  if (!Array.isArray(list)) return []
  const seen = new Set()
  const out = []
  for (const item of list) {
    if (typeof item !== 'string') continue
    const slug = item.trim().toLowerCase()
    if (!slug || seen.has(slug) || !/^[a-z0-9-]+$/.test(slug)) continue
    if (validSlugsSet && !validSlugsSet.has(slug)) continue
    seen.add(slug)
    out.push(slug)
    if (out.length >= MAX_SLUGS_PER_LANE) break
  }
  return out
}

function normalizeSquadLane(raw) {
  const s = String(raw || '').trim().toLowerCase()
  if (LANE_CODE_TO_ID[s]) return LANE_CODE_TO_ID[s]
  if (s.includes('exp')) return 'EXP Lane'
  if (s.includes('jungle')) return 'Jungle'
  if (s.includes('mid')) return 'Mid Lane'
  if (s.includes('gold')) return 'Gold Lane'
  if (s.includes('roam')) return 'Roam'
  return null
}

function compactMember(member) {
  const p = {}
  for (const l of SQUAD_LANES) {
    const list = sanitizeSlugList(member?.pool?.[l.id])
    if (list.length > 0) p[l.code] = list
  }
  const f = (Array.isArray(member?.preferredLanes) ? member.preferredLanes : [])
    .map(normalizeSquadLane)
    .filter(Boolean)
    .map((laneId) => LANE_ID_TO_CODE[laneId])
    .filter(Boolean)

  const out = { n: sanitizeName(member?.name), p }
  if (f.length > 0) out.f = [...new Set(f)].slice(0, 3)
  return out
}

function expandMember(raw, validSlugsSet = null, idx = 0) {
  if (!raw || typeof raw !== 'object' || !raw.p || typeof raw.p !== 'object') return null
  const pool = createEmptySquadPool()
  let totalHeroes = 0
  for (const l of SQUAD_LANES) {
    const list = sanitizeSlugList(raw.p[l.code] || raw.p[l.id], validSlugsSet)
    pool[l.id] = list
    totalHeroes += list.length
  }
  if (totalHeroes === 0 && !raw.n) return null

  const preferredLanes = (Array.isArray(raw.f) ? raw.f : [])
    .map(normalizeSquadLane)
    .filter(Boolean)

  return {
    id: `m-${Date.now().toString(36)}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    name: sanitizeName(raw.n, `Teman ${idx + 1}`),
    pool,
    preferredLanes: [...new Set(preferredLanes)].slice(0, 3),
  }
}

export function encodeSquadInvite(member) {
  return encodeCompactObject(INVITE_PREFIX, compactMember(member))
}

export function decodeSquadInvite(rawInput, validSlugsSet = null) {
  const obj = decodeCompactObject(rawInput, INVITE_PREFIX, 'sq')
  if (!obj) return null
  return expandMember(obj, validSlugsSet, 0)
}

export function buildSquadInviteUrl(member, baseUrl) {
  const originUrl =
    baseUrl ||
    (typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : 'https://localhost/')
  const code = encodeSquadInvite(member)
  return `${originUrl}?sq=${encodeURIComponent(code)}`
}

export function encodeSquadRoom(members = []) {
  const list = (Array.isArray(members) ? members : []).slice(0, MAX_SQUAD_MEMBERS).map(compactMember)
  return encodeCompactObject(ROOM_PREFIX, { m: list })
}

export function decodeSquadRoom(rawInput, validSlugsSet = null) {
  const obj = decodeCompactObject(rawInput, ROOM_PREFIX, 'sr')
  if (!obj || !Array.isArray(obj.m)) return null
  const out = obj.m
    .slice(0, MAX_SQUAD_MEMBERS)
    .map((item, idx) => expandMember(item, validSlugsSet, idx))
    .filter(Boolean)
  return out.length > 0 ? out : null
}

export function loadSquadMembers() {
  try {
    const raw = localStorage.getItem(SQUAD_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .slice(0, MAX_SQUAD_MEMBERS - 1)
      .filter((m) => m && typeof m === 'object' && m.id && m.pool)
      .map((m, idx) => ({
        id: String(m.id),
        name: sanitizeName(m.name, `Teman ${idx + 1}`),
        pool: SQUAD_LANES.reduce((acc, l) => {
          acc[l.id] = sanitizeSlugList(m.pool[l.id])
          return acc
        }, {}),
        preferredLanes: (Array.isArray(m.preferredLanes) ? m.preferredLanes : [])
          .map(normalizeSquadLane)
          .filter(Boolean),
      }))
  } catch {
    return []
  }
}

export function saveSquadMembers(members) {
  try {
    localStorage.setItem(
      SQUAD_STORAGE_KEY,
      JSON.stringify((Array.isArray(members) ? members : []).slice(0, MAX_SQUAD_MEMBERS - 1))
    )
    return true
  } catch {
    return false
  }
}

function buildStatMap(heroStats = [], rankTier = 'all', activeWindow = '7d') {
  const rankCandidates = rankTier !== 'all' ? [rankTier, 'all'] : ['all']
  for (const tier of rankCandidates) {
    const map = new Map()
    for (const row of heroStats) {
      if (row.rank_tier !== tier) continue
      const prev = map.get(row.hero_id)
      // Prioritaskan window aktif (default 7d) agar baris 15d tidak menimpa statistik utama
      if (!prev || (row.time_window === activeWindow && prev.time_window !== activeWindow)) {
        map.set(row.hero_id, row)
      }
    }
    if (map.size > 0) return map
  }
  return new Map()
}

function buildSynergyMap(matchups = [], rankTier = 'all') {
  const tierPrio = (tier) => {
    const t = tier || 'all'
    if (t === rankTier) return 3
    if (t === 'mythic' && ['honor', 'glory', 'immortal'].includes(rankTier)) return 2
    if (t === 'all') return 1
    return 0
  }
  const map = new Map()
  for (const m of matchups) {
    if (m.relation_type !== 'synergy' || m.hero_id == null || m.target_hero_id == null) continue
    const tRank = tierPrio(m.rank_tier)
    if (tRank === 0) continue
    const a = Math.min(m.hero_id, m.target_hero_id)
    const b = Math.max(m.hero_id, m.target_hero_id)
    const key = `${a}:${b}`
    const sourcePrio = m.source === 'manual' ? 3 : m.source === 'hybrid' ? 2 : 1
    const prev = map.get(key)
    const score = Number(m.delta_score) || 0
    if (
      !prev ||
      sourcePrio > prev.sourcePrio ||
      (sourcePrio === prev.sourcePrio && tRank > prev.tRank) ||
      (sourcePrio === prev.sourcePrio && tRank === prev.tRank && score > prev.score)
    ) {
      map.set(key, { score, sourcePrio, tRank })
    }
  }
  return map
}

function getSynergyDelta(synergyMap, idA, idB) {
  if (idA == null || idB == null || idA === idB) return 0
  const a = Math.min(idA, idB)
  const b = Math.max(idA, idB)
  return synergyMap.get(`${a}:${b}`)?.score || 0
}

function buildTagSetMap(heroTags = []) {
  const map = new Map()
  for (const row of heroTags) {
    if (!row || row.hero_id == null || !row.tag) continue
    if (!map.has(row.hero_id)) map.set(row.hero_id, new Set())
    map.get(row.hero_id).add(String(row.tag).trim().toLowerCase())
  }
  return map
}

function heroMetaScore(hero, statMap) {
  const stat = statMap.get(hero.id)
  if (!stat) return 0
  const wr = stat.win_rate != null ? Number(stat.win_rate) : 50
  const pr = stat.pick_rate != null ? Number(stat.pick_rate) : 0
  const br = stat.ban_rate != null ? Number(stat.ban_rate) : 0
  return (wr - 50) * 1.4 + Math.min(br, 50) * 0.12 + Math.min(pr, 4) * 0.8
}

function heroMatchesLane(hero, laneId) {
  const lanes = Array.isArray(hero?.lanes) ? hero.lanes : []
  return lanes.some((l) => normalizeSquadLane(l) === laneId)
}

function flattenPoolSlugs(pool) {
  const set = new Set()
  if (!pool || typeof pool !== 'object') return set
  for (const list of Object.values(pool)) {
    if (!Array.isArray(list)) continue
    for (const s of list) set.add(s)
  }
  return set
}

/**
 * Optimasi pembagian 5 lane unik & kombo hero terbaik (pool + preferensi + meta + sinergi + balance).
 */
export function optimizeSquadAssignments(
  members = [],
  { heroesBySlug = new Map(), heroStats = [], heroTags = [], matchups = [], rankTier = 'all', activeWindow = '7d' } = {}
) {
  const lookup =
    heroesBySlug instanceof Map
      ? heroesBySlug
      : new Map(Object.entries(heroesBySlug || {}))

  const squad = (Array.isArray(members) ? members : []).slice(0, MAX_SQUAD_MEMBERS)
  if (squad.length === 0) {
    return {
      assignments: SQUAD_LANES.map((l) => ({
        lane: l.id,
        shortLabel: l.shortLabel,
        member: null,
        hero: null,
        inPool: false,
        reasons: [],
        synergyWith: [],
        openSlot: true,
      })),
      openLanes: SQUAD_LANES.map((l) => ({ lane: l.id, shortLabel: l.shortLabel })),
      uncoveredPoolLanes: [],
      allyPickSlugs: [null, null, null, null, null],
      summary: {
        playerCount: 0,
        coveredLanes: 0,
        synergyPairs: 0,
        magicCount: 0,
        physicalCount: 0,
        hasFrontliner: false,
        ccCount: 0,
        totalScore: 0,
      },
    }
  }

  const allHeroes = [...lookup.values()].filter((h) => h && h.is_active !== false)
  const statMap = buildStatMap(heroStats, rankTier, activeWindow)
  const synergyMap = buildSynergyMap(matchups, rankTier)
  const tagMap = buildTagSetMap(heroTags)

  // --- Tahap 1: Backtracking pembagian lane unik optimal (matrix precomputed) ---
  const laneIds = SQUAD_LANES.map((l) => l.id)
  const memberFlexLanes = squad.map((member) => {
    const laneSet = new Set()
    for (const s of flattenPoolSlugs(member.pool)) {
      const h = lookup.get(s)
      if (!h) continue
      for (const l of h.lanes || []) {
        const norm = normalizeSquadLane(l)
        if (norm) laneSet.add(norm)
      }
    }
    return laneSet
  })
  const memberPrefs = squad.map((member) =>
    (Array.isArray(member.preferredLanes) ? member.preferredLanes : [])
      .map(normalizeSquadLane)
      .filter(Boolean)
  )
  const laneScoreMatrix = squad.map((member, mIdx) =>
    laneIds.map((laneId) => {
      let score = 0
      const lanePool = Array.isArray(member.pool?.[laneId])
        ? member.pool[laneId].filter((s) => lookup.has(s))
        : []
      if (lanePool.length > 0) {
        score += 10 + Math.min(lanePool.length, 4)
      } else if (memberFlexLanes[mIdx].has(laneId)) {
        score += 6
      }
      const prefIdx = memberPrefs[mIdx].indexOf(laneId)
      if (prefIdx === 0) score += 12
      else if (prefIdx > 0) score += Math.max(4, 9 - prefIdx * 2)
      return score
    })
  )

  let bestLaneScore = -Infinity
  let bestLaneAssign = null

  function scoreMemberLane(_member, laneId) {
    const mIdx = squad.indexOf(_member)
    const lIdx = laneIds.indexOf(laneId)
    return mIdx >= 0 && lIdx >= 0 ? laneScoreMatrix[mIdx][lIdx] : 0
  }

  function searchLanes(idx, usedMask, current, total) {
    if (idx === squad.length) {
      if (total > bestLaneScore) {
        bestLaneScore = total
        bestLaneAssign = [...current]
      }
      return
    }
    for (let li = 0; li < laneIds.length; li += 1) {
      if (usedMask & (1 << li)) continue
      const laneId = laneIds[li]
      current[idx] = laneId
      searchLanes(idx + 1, usedMask | (1 << li), current, total + scoreMemberLane(squad[idx], laneId))
    }
  }

  searchLanes(0, 0, new Array(squad.length), 0)

  const memberByLane = new Map()
  for (let i = 0; i < squad.length; i += 1) {
    memberByLane.set(bestLaneAssign[i], squad[i])
  }

  // --- Tahap 2: Kandidat hero per slot (maks 5 per pemain agar search <1ms) ---
  const filledLanes = SQUAD_LANES.filter((l) => memberByLane.has(l.id))
  const candidatesPerSlot = filledLanes.map((l) => {
    const member = memberByLane.get(l.id)
    const directPool = (Array.isArray(member.pool?.[l.id]) ? member.pool[l.id] : [])
      .map((s) => lookup.get(s))
      .filter(Boolean)
      .map((h) => ({ hero: h, inPool: true, poolRank: 2, meta: heroMetaScore(h, statMap) }))

    const directIds = new Set(directPool.map((c) => c.hero.id))
    const flexPool = [...flattenPoolSlugs(member.pool)]
      .map((s) => lookup.get(s))
      .filter((h) => h && !directIds.has(h.id) && heroMatchesLane(h, l.id))
      .map((h) => ({ hero: h, inPool: true, poolRank: 1, meta: heroMetaScore(h, statMap) }))

    let combined = [...directPool, ...flexPool]
      .sort((a, b) => (b.poolRank !== a.poolRank ? b.poolRank - a.poolRank : b.meta - a.meta))
      .slice(0, 5)

    if (combined.length === 0) {
      combined = allHeroes
        .filter((h) => heroMatchesLane(h, l.id))
        .map((h) => ({ hero: h, inPool: false, poolRank: 0, meta: heroMetaScore(h, statMap) }))
        .sort((a, b) => b.meta - a.meta)
        .slice(0, 5)
    }

    if (combined.length === 0) {
      combined = allHeroes
        .map((h) => ({ hero: h, inPool: false, poolRank: 0, meta: heroMetaScore(h, statMap) }))
        .sort((a, b) => b.meta - a.meta)
        .slice(0, 3)
    }

    return combined
  })

  let bestComboScore = -Infinity
  let bestCombo = null

  function evaluateCombo(chosen) {
    let score = 0
    let magic = 0
    let physical = 0
    let front = 0
    let cc = 0
    let synergyPairs = 0

    for (let i = 0; i < chosen.length; i += 1) {
      const c = chosen[i]
      score += c.poolRank === 2 ? 18 : c.poolRank === 1 ? 12 : 0
      score += c.meta

      const h = c.hero
      const roles = (h.roles || []).map((r) => r.toLowerCase())
      const dt = (h.damage_type || '').toLowerCase()
      const tags = tagMap.get(h.id) || new Set()
      if (dt === 'magic' || roles.includes('mage')) magic += 1
      else if (dt === 'mixed') {
        magic += 0.5
        physical += 0.5
      } else physical += 1

      if (roles.includes('tank') || tags.has('frontliner') || tags.has('initiator')) front += 1
      if (tags.has('cc') || tags.has('hard_cc') || tags.has('aoe_cc') || tags.has('suppression')) cc += 1

      for (let j = i + 1; j < chosen.length; j += 1) {
        const syn = getSynergyDelta(synergyMap, h.id, chosen[j].hero.id)
        if (syn > 0) {
          score += syn * 1.6
          synergyPairs += 1
        }
      }
    }

    if (chosen.length >= 2 && magic > 0 && physical > 0) score += 10
    if (front > 0) score += 8
    if (cc >= 2) score += 6
    return { score, magic, physical, front, cc, synergyPairs }
  }

  function searchHeroes(idx, usedHeroIds, chosen) {
    if (idx === candidatesPerSlot.length) {
      const res = evaluateCombo(chosen)
      if (res.score > bestComboScore) {
        bestComboScore = res.score
        bestCombo = { chosen: [...chosen], ...res }
      }
      return
    }
    const cands = candidatesPerSlot[idx]
    let pickedAny = false
    for (const cand of cands) {
      if (usedHeroIds.has(cand.hero.id)) continue
      pickedAny = true
      usedHeroIds.add(cand.hero.id)
      chosen[idx] = cand
      searchHeroes(idx + 1, usedHeroIds, chosen)
      usedHeroIds.delete(cand.hero.id)
    }
    if (!pickedAny) {
      const fallback = allHeroes.find((h) => !usedHeroIds.has(h.id))
      if (fallback) {
        const cand = { hero: fallback, inPool: false, poolRank: 0, meta: heroMetaScore(fallback, statMap) }
        usedHeroIds.add(fallback.id)
        chosen[idx] = cand
        searchHeroes(idx + 1, usedHeroIds, chosen)
        usedHeroIds.delete(fallback.id)
      }
    }
  }

  searchHeroes(0, new Set(), new Array(filledLanes.length))

  const chosenByLane = new Map()
  if (bestCombo) {
    for (let i = 0; i < filledLanes.length; i += 1) {
      chosenByLane.set(filledLanes[i].id, bestCombo.chosen[i])
    }
  }

  const openLanes = []
  const uncoveredPoolLanes = []
  const assignments = SQUAD_LANES.map((l) => {
    const member = memberByLane.get(l.id) || null
    const pick = chosenByLane.get(l.id) || null
    if (!member || !pick) {
      openLanes.push({ lane: l.id, shortLabel: l.shortLabel })
      return {
        lane: l.id,
        shortLabel: l.shortLabel,
        member: null,
        hero: null,
        inPool: false,
        reasons: [],
        synergyWith: [],
        openSlot: true,
      }
    }

    if (!pick.inPool) uncoveredPoolLanes.push(l.id)
    const reasons = []
    if (pick.inPool) reasons.push(pick.poolRank === 2 ? 'Pool' : 'Flex')
    else reasons.push('Luar Pool')

    const synergyWith = []
    for (const other of bestCombo.chosen) {
      if (other.hero.id === pick.hero.id) continue
      const syn = getSynergyDelta(synergyMap, pick.hero.id, other.hero.id)
      if (syn > 0) synergyWith.push(other.hero.name)
    }
    if (synergyWith.length > 0) {
      reasons.push(`Sinergi ${synergyWith[0]}`)
    } else if (pick.meta >= 1.5) {
      reasons.push('Meta')
    }

    return {
      lane: l.id,
      shortLabel: l.shortLabel,
      member,
      hero: pick.hero,
      inPool: pick.inPool,
      reasons: reasons.slice(0, 2),
      synergyWith,
      openSlot: false,
    }
  })

  return {
    assignments,
    openLanes,
    uncoveredPoolLanes,
    allyPickSlugs: assignments.map((a) => a.hero?.slug || null),
    summary: {
      playerCount: squad.length,
      coveredLanes: filledLanes.length,
      synergyPairs: bestCombo?.synergyPairs || 0,
      magicCount: bestCombo?.magic || 0,
      physicalCount: bestCombo?.physical || 0,
      hasFrontliner: (bestCombo?.front || 0) > 0,
      ccCount: bestCombo?.cc || 0,
      totalScore: bestCombo ? Number(bestCombo.score.toFixed(1)) : 0,
    },
  }
}
