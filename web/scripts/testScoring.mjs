import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { idbDelete, idbGet, idbSet, isValidMetaSnapshot } from '../src/lib/idbCache.js'
import { parsePostMatchText } from '../src/lib/ocrParser.js'
import {
  buildEffectiveStatsMap,
  buildMatchupIndex,
  classifyMetaSignal,
  computeDraftPrediction,
  computeTeamProfile,
  computeTierContext,
  detectDraftPhase,
  getDraftRecommendations,
  getSmartBanRecommendations,
  MATCHUP_PR_SHRINK_K,
  normalizeMatchupDelta,
} from '../src/lib/scoring.js'
import { getCuratedItems, isDeprecatedItem, LEGACY_ITEM_SLUGS } from '../src/lib/itemFilters.js'
import { getAdaptiveBuildAdvice, getHeroBaseBuildAdvice } from '../src/lib/adaptiveBuild.js'
import { buildDraftShareUrl, parseDraftFromSearch } from '../src/lib/draftShare.js'
import {
  chooseBotHero,
  DRAFT_FORMATS,
  getBanLimitForRank,
  getDraftFormatForRank,
  getNextDraftTurn,
  getNextSimStep,
  pickSampleDraft5v5,
} from '../src/lib/draftSimulator.js'
import { formatTagLabel, TAG_LABELS } from '../src/lib/tagLabels.js'
import { buildDraftCardFilename, buildDraftCardModel } from '../src/lib/draftCardExport.js'
import { computeMetaShifts } from '../src/lib/metaShifts.js'
import { runCalibrationBacktest } from './backtestDraft.mjs'
import { computeHistoryStats, exportDraftHistoryJson, importDraftHistoryJson, normalizeHistoryEntry } from '../src/lib/draftHistory.js'
import { computePersonalAnalytics } from '../src/lib/draftAnalytics.js'
import {
  buildSquadInviteUrl,
  decodeSquadInvite,
  decodeSquadRoom,
  encodeSquadInvite,
  encodeSquadRoom,
  optimizeSquadAssignments,
} from '../src/lib/squadPlanner.js'
import { computeGameplan, getRetributionDamage, RETRIBUTION_REFERENCE } from '../src/lib/gameplan.js'
import { computeTeamPowerCurve, summarizeHeroCurve } from '../src/lib/powerCurve.js'
import { assignOptimalLanes, buildLaneDuels } from '../src/lib/laneDuels.js'

// Dataset uji mengacu pada 12 hero seed di supabase/schema.sql
const HEROES = [
  { id: 1, slug: 'khufra', name: 'Khufra', roles: ['Tank'], lanes: ['Roam'], damage_type: 'physical', power_spike: 'mid', is_active: true },
  { id: 2, slug: 'tigreal', name: 'Tigreal', roles: ['Tank'], lanes: ['Roam'], damage_type: 'physical', power_spike: 'mid', is_active: true },
  { id: 3, slug: 'estes', name: 'Estes', roles: ['Support'], lanes: ['Roam'], damage_type: 'magic', power_spike: 'mid', is_active: true },
  { id: 4, slug: 'angela', name: 'Angela', roles: ['Support'], lanes: ['Roam', 'Mid Lane'], damage_type: 'magic', power_spike: 'mid', is_active: true },
  { id: 5, slug: 'ling', name: 'Ling', roles: ['Assassin'], lanes: ['Jungle'], damage_type: 'physical', power_spike: 'late', is_active: true },
  { id: 6, slug: 'fanny', name: 'Fanny', roles: ['Assassin'], lanes: ['Jungle'], damage_type: 'physical', power_spike: 'early', is_active: true },
  { id: 7, slug: 'yu-zhong', name: 'Yu Zhong', roles: ['Fighter'], lanes: ['EXP Lane'], damage_type: 'physical', power_spike: 'mid', is_active: true },
  { id: 8, slug: 'minsitthar', name: 'Minsitthar', roles: ['Fighter'], lanes: ['EXP Lane', 'Roam'], damage_type: 'physical', power_spike: 'mid', is_active: true },
  { id: 9, slug: 'lunox', name: 'Lunox', roles: ['Mage'], lanes: ['Mid Lane'], damage_type: 'magic', power_spike: 'mid', is_active: true },
  { id: 10, slug: 'xavier', name: 'Xavier', roles: ['Mage'], lanes: ['Mid Lane'], damage_type: 'magic', power_spike: 'late', is_active: true },
  { id: 11, slug: 'karrie', name: 'Karrie', roles: ['Marksman'], lanes: ['Gold Lane'], damage_type: 'mixed', power_spike: 'late', is_active: true },
  { id: 12, slug: 'brody', name: 'Brody', roles: ['Marksman'], lanes: ['Gold Lane'], damage_type: 'physical', power_spike: 'early', is_active: true },
]

const HERO_TAGS = [
  { hero_id: 1, tag: 'anti_dash', weight: 1.5 },
  { hero_id: 1, tag: 'cc', weight: 1.2 },
  { hero_id: 1, tag: 'initiator', weight: 1.2 },
  { hero_id: 1, tag: 'frontliner', weight: 1.2 },
  { hero_id: 2, tag: 'cc', weight: 1.4 },
  { hero_id: 2, tag: 'initiator', weight: 1.3 },
  { hero_id: 2, tag: 'frontliner', weight: 1.3 },
  { hero_id: 3, tag: 'regen', weight: 1.6 },
  { hero_id: 4, tag: 'shield', weight: 1.4 },
  { hero_id: 4, tag: 'regen', weight: 1.0 },
  { hero_id: 4, tag: 'cc', weight: 0.8 },
  { hero_id: 5, tag: 'dash', weight: 1.6 },
  { hero_id: 5, tag: 'burst', weight: 1.2 },
  { hero_id: 5, tag: 'late_scaler', weight: 1.1 },
  { hero_id: 6, tag: 'dash', weight: 1.8 },
  { hero_id: 6, tag: 'burst', weight: 1.4 },
  { hero_id: 6, tag: 'early_bully', weight: 1.3 },
  { hero_id: 7, tag: 'regen', weight: 1.3 },
  { hero_id: 7, tag: 'frontliner', weight: 1.1 },
  { hero_id: 8, tag: 'anti_dash', weight: 1.6 },
  { hero_id: 8, tag: 'cc', weight: 1.2 },
  { hero_id: 8, tag: 'frontliner', weight: 1.0 },
  { hero_id: 8, tag: 'flex', weight: 1.0 },
  { hero_id: 9, tag: 'burst', weight: 1.3 },
  { hero_id: 9, tag: 'anti_tank', weight: 1.4 },
  { hero_id: 10, tag: 'wave_clear', weight: 1.4 },
  { hero_id: 10, tag: 'cc', weight: 1.1 },
  { hero_id: 10, tag: 'late_scaler', weight: 1.3 },
  { hero_id: 11, tag: 'anti_tank', weight: 1.6 },
  { hero_id: 11, tag: 'dash', weight: 0.9 },
  { hero_id: 12, tag: 'burst', weight: 1.2 },
  { hero_id: 12, tag: 'early_bully', weight: 1.3 },
]

const HERO_STATS = [
  { hero_id: 1, rank_tier: 'all', time_window: '7d', win_rate: 51.0, pick_rate: 1.8, ban_rate: 12.0, trend_delta_ban: 0.5, sample_confidence: 0.69 },
  { hero_id: 2, rank_tier: 'all', time_window: '7d', win_rate: 50.5, pick_rate: 2.4, ban_rate: 8.0, trend_delta_ban: 0.0, sample_confidence: 0.75 },
  { hero_id: 3, rank_tier: 'all', time_window: '7d', win_rate: 50.8, pick_rate: 1.9, ban_rate: 25.0, trend_delta_ban: 1.2, sample_confidence: 0.70 },
  { hero_id: 4, rank_tier: 'all', time_window: '7d', win_rate: 51.2, pick_rate: 2.2, ban_rate: 18.0, trend_delta_ban: 0.4, sample_confidence: 0.73 },
  { hero_id: 5, rank_tier: 'all', time_window: '7d', win_rate: 49.8, pick_rate: 1.5, ban_rate: 30.0, trend_delta_ban: 2.5, sample_confidence: 0.65 },
  { hero_id: 6, rank_tier: 'all', time_window: '7d', win_rate: 48.5, pick_rate: 1.2, ban_rate: 45.0, trend_delta_ban: 3.1, sample_confidence: 0.60 },
  { hero_id: 7, rank_tier: 'all', time_window: '7d', win_rate: 51.4, pick_rate: 2.0, ban_rate: 10.0, trend_delta_ban: 0.0, sample_confidence: 0.71 },
  { hero_id: 8, rank_tier: 'all', time_window: '7d', win_rate: 52.0, pick_rate: 1.3, ban_rate: 9.0, trend_delta_ban: 0.0, sample_confidence: 0.62 },
  { hero_id: 9, rank_tier: 'all', time_window: '7d', win_rate: 50.9, pick_rate: 1.7, ban_rate: 14.0, trend_delta_ban: 0.3, sample_confidence: 0.68 },
  { hero_id: 10, rank_tier: 'all', time_window: '7d', win_rate: 55.2, pick_rate: 2.1, ban_rate: 22.0, trend_delta_ban: 3.2, sample_confidence: 0.72 },
  { hero_id: 11, rank_tier: 'all', time_window: '7d', win_rate: 50.2, pick_rate: 1.6, ban_rate: 5.0, trend_delta_ban: 0.0, sample_confidence: 0.67 },
  { hero_id: 12, rank_tier: 'all', time_window: '7d', win_rate: 50.6, pick_rate: 1.8, ban_rate: 4.0, trend_delta_ban: 0.0, sample_confidence: 0.69 },
]

const HERO_MATCHUPS = [
  { hero_id: 1, target_hero_id: 6, relation_type: 'counter', delta_score: 4.5, source: 'manual' },
  { hero_id: 1, target_hero_id: 5, relation_type: 'counter', delta_score: 3.5, source: 'manual' },
  { hero_id: 8, target_hero_id: 6, relation_type: 'counter', delta_score: 4.0, source: 'manual' },
  { hero_id: 8, target_hero_id: 5, relation_type: 'counter', delta_score: 3.5, source: 'manual' },
  { hero_id: 11, target_hero_id: 2, relation_type: 'counter', delta_score: 3.0, source: 'manual' },
  { hero_id: 9, target_hero_id: 2, relation_type: 'counter', delta_score: 2.8, source: 'manual' },
  { hero_id: 2, target_hero_id: 10, relation_type: 'synergy', delta_score: 3.2, source: 'manual' },
  { hero_id: 4, target_hero_id: 5, relation_type: 'synergy', delta_score: 3.8, source: 'manual' },
]

const ITEMS = [
  { id: 1, slug: 'dominance-ice', name: 'Dominance Ice', category: 'defense', tags: ['anti_heal', 'phys_def'], triggers: ['regen', 'shield', 'dps'], reason_template: 'Kurangi heal/shield musuh', icon_url: 'https://example.com/dominance-ice.png' },
  { id: 2, slug: 'glowing-wand', name: 'Glowing Wand', category: 'magic', tags: ['anti_heal', 'anti_tank'], triggers: ['regen', 'shield'], reason_template: 'Anti-heal magic damage' },
  { id: 3, slug: 'sea-halberd', name: 'Sea Halberd', category: 'attack', tags: ['anti_heal', 'anti_tank'], triggers: ['regen', 'shield'], reason_template: 'Anti-heal physical damage' },
  { id: 4, slug: 'athenas-shield', name: "Athena's Shield", category: 'defense', tags: ['magic_def'], triggers: ['burst'], reason_template: 'Redam burst magic' },
  { id: 5, slug: 'antique-cuirass', name: 'Antique Cuirass', category: 'defense', tags: ['phys_def'], triggers: ['burst'], reason_template: 'Redam physical skill burst' },
  { id: 6, slug: 'purify', name: 'Purify', category: 'battle_spell', tags: ['anti_cc'], triggers: ['cc'], reason_template: 'Lepas crowd control' },
  { id: 8, slug: 'malefic-roar', name: 'Malefic Roar', category: 'attack', tags: ['anti_tank'], triggers: ['frontliner'], reason_template: 'Tembus physical defense tank' },
  { id: 9, slug: 'tough-boots', name: 'Tough Boots', category: 'movement', tags: ['anti_cc', 'magic_def'], triggers: ['cc', 'magic'], reason_template: 'Kurangi durasi CC' },
  // Item dummy non-kurasi dengan default category='defense' — TIDAK boleh ikut tersarankan!
  { id: 7, slug: 'bud-of-hope', name: 'Bud of Hope', category: 'defense', tags: [], triggers: [], reason_template: null },
]

// Skenario 1: Musuh penuh dash (Fanny, Ling) -> Khufra & Minsitthar wajib Top 2
const s1 = getDraftRecommendations({
  heroes: HEROES,
  heroTags: HERO_TAGS,
  heroStats: HERO_STATS,
  heroMatchups: HERO_MATCHUPS,
  draft: { allyBans: [], enemyBans: [], allyPicks: ['brody'], enemyPicks: ['fanny', 'ling'] },
  rankTier: 'all',
  activeWindow: '7d',
  limit: 5,
})
const s1Top2 = s1.recommendations.slice(0, 2).map((r) => r.hero.slug)
assert.ok(s1Top2.includes('khufra') && s1Top2.includes('minsitthar'), `Skenario 1 gagal: top2=${s1Top2}`)
console.log(`PASS [1] Musuh dash (Fanny, Ling) -> Top 2: ${s1.recommendations.slice(0, 2).map((r) => `${r.hero.name} (${r.score})`).join(', ')}`)

// Skenario 2: Musuh penuh sustain/regen (Estes, Yu Zhong) -> Adaptive Build wajib flag anti_heal
const s2 = getAdaptiveBuildAdvice({
  heroes: HEROES,
  heroTags: HERO_TAGS,
  items: ITEMS,
  enemyPickSlugs: ['estes', 'yu-zhong'],
})
const s2AntiHeal = s2.flags.find((f) => f.id === 'anti_heal')
assert.ok(s2AntiHeal, 'Skenario 2 gagal: flag anti_heal tidak muncul')
assert.ok(s2AntiHeal.items.some((i) => i.slug === 'dominance-ice'))
assert.ok(s2AntiHeal.items.some((i) => i.slug === 'glowing-wand'))
assert.ok(s2AntiHeal.items.some((i) => i.slug === 'sea-halberd'))
assert.ok(!s2.flags.some((f) => f.items.some((i) => i.slug === 'bud-of-hope')), 'Item non-kurasi default defense tidak boleh muncul!')
console.log(`PASS [2] Musuh sustain (Estes, Yu Zhong) -> Flag: ${s2AntiHeal.title} [${s2AntiHeal.items.map((i) => i.name).join(', ')}]`)

// Skenario 3: Tim kurang magic damage & butuh Mid Lane -> Mage naik signifikan dibanding physical
const s3 = getDraftRecommendations({
  heroes: HEROES,
  heroTags: HERO_TAGS,
  heroStats: HERO_STATS,
  heroMatchups: HERO_MATCHUPS,
  draft: { allyBans: [], enemyBans: [], allyPicks: ['tigreal', 'brody', 'yu-zhong'], enemyPicks: ['fanny'] },
  targetLane: 'Mid Lane',
  rankTier: 'all',
  activeWindow: '7d',
  limit: 5,
})
const s3Top = s3.recommendations[0]
assert.ok(s3Top.hero.damage_type === 'magic' && s3Top.hero.lanes.includes('Mid Lane'), `Skenario 3 gagal: top=${s3Top.hero.name}`)
const physCheck = s3.recommendations.find((r) => r.hero.slug === 'karrie')
if (physCheck) {
  assert.ok(s3Top.score > physCheck.score, 'Mage harus lebih tinggi dari physical saat kurang magic Mid Lane')
}
console.log(`PASS [3] Tim kurang magic & Mid Lane -> #1: ${s3Top.hero.name} (${s3Top.score}) — ${s3Top.reasons.join(' • ')}`)

// Skenario 4: Musuh padat CC (Tigreal, Khufra) -> Adaptive Build sarankan Purify
const s4 = getAdaptiveBuildAdvice({
  heroes: HEROES,
  heroTags: HERO_TAGS,
  items: ITEMS,
  enemyPickSlugs: ['tigreal', 'khufra'],
})
const s4Cc = s4.flags.find((f) => f.id === 'anti_cc')
assert.ok(s4Cc && s4Cc.items.some((i) => i.slug === 'purify'), 'Skenario 4 gagal: saran Purify tidak muncul')
console.log(`PASS [4] Musuh padat CC (Tigreal, Khufra) -> Flag: ${s4Cc.title} [${s4Cc.items.map((i) => i.name).join(', ')}]`)

// Skenario 5: First Pick vs Last Pick -> Bobot dinamis mengubah urutan & fase
const s5First = getDraftRecommendations({
  heroes: HEROES,
  heroTags: HERO_TAGS,
  heroStats: HERO_STATS,
  heroMatchups: HERO_MATCHUPS,
  draft: { allyBans: [], enemyBans: [], allyPicks: [], enemyPicks: [] },
  rankTier: 'all',
  activeWindow: '7d',
  limit: 5,
})
const s5Last = getDraftRecommendations({
  heroes: HEROES,
  heroTags: HERO_TAGS,
  heroStats: HERO_STATS,
  heroMatchups: HERO_MATCHUPS,
  draft: { allyBans: [], enemyBans: [], allyPicks: ['brody', 'xavier'], enemyPicks: ['fanny', 'ling', 'tigreal'] },
  rankTier: 'all',
  activeWindow: '7d',
  limit: 5,
})
assert.equal(detectDraftPhase(0), 'first_pick')
assert.equal(detectDraftPhase(3), 'last_pick')
assert.equal(s5First.phase, 'first_pick')
assert.equal(s5Last.phase, 'last_pick')
assert.ok(s5First.weights.meta > s5Last.weights.meta, 'Bobot Meta harus lebih besar di First Pick')
assert.ok(s5Last.weights.counter > s5First.weights.counter, 'Bobot Counter harus lebih besar di Last Pick')
assert.notEqual(
  s5First.recommendations[0].hero.slug,
  s5Last.recommendations[0].hero.slug,
  'Urutan #1 First Pick dan Last Pick harus berubah!'
)
console.log(`PASS [5] First Pick #1: ${s5First.recommendations[0].hero.name} (meta=${s5First.weights.meta}) vs Last Pick #1: ${s5Last.recommendations[0].hero.name} (counter=${s5Last.weights.counter})`)

// Skenario 6: Musuh tebal frontliner (Tigreal, Khufra, Yu Zhong) -> Adaptive Build wajib flag anti_tank
const s6 = getAdaptiveBuildAdvice({
  heroes: HEROES,
  heroTags: HERO_TAGS,
  items: ITEMS,
  enemyPickSlugs: ['tigreal', 'khufra', 'yu-zhong'],
})
const s6Tank = s6.flags.find((f) => f.id === 'anti_tank')
assert.ok(s6Tank && s6Tank.items.some((i) => i.slug === 'malefic-roar'), 'Skenario 6 gagal: flag anti_tank tidak muncul')
console.log(`PASS [6] Musuh tebal frontliner -> Flag: ${s6Tank.title} [${s6Tank.items.map((i) => i.name).join(', ')}]`)

// Skenario 7: Dominasi Magic Damage + CC (Lunox, Xavier, Estes) -> magic_def & Tough Boots/Purify
const s7 = getAdaptiveBuildAdvice({
  heroes: HEROES,
  heroTags: HERO_TAGS,
  items: ITEMS,
  enemyPickSlugs: ['lunox', 'xavier', 'estes'],
})
const s7Magic = s7.flags.find((f) => f.id === 'magic_def')
assert.ok(s7Magic && s7Magic.items.some((i) => i.slug === 'athenas-shield'), 'Skenario 7 gagal: magic_def tidak muncul')
console.log(`PASS [7] Dominasi Magic Damage -> Flag: ${s7Magic.title} [${s7Magic.items.map((i) => i.name).join(', ')}]`)

// Skenario 8: Synergy & power_spike -> Xavier dapat bonus sinergi bersama Tigreal
const s8 = getDraftRecommendations({
  heroes: HEROES,
  heroTags: HERO_TAGS,
  heroStats: HERO_STATS,
  heroMatchups: HERO_MATCHUPS,
  draft: { allyBans: [], enemyBans: [], allyPicks: ['tigreal'], enemyPicks: [] },
  rankTier: 'all',
  activeWindow: '7d',
  limit: 5,
})
const s8Xavier = s8.recommendations.find((r) => r.hero.slug === 'xavier')
assert.ok(s8Xavier && s8Xavier.components.synergy > 50, 'Skenario 8 gagal: bonus sinergi Xavier tidak aktif')
console.log(`PASS [8] Sinergi Tigreal -> Xavier synergy=${s8Xavier.components.synergy} (${s8Xavier.reasons.join(' • ')})`)

// Skenario 9: computeTeamProfile + icon_url diteruskan ke Adaptive Build
const teamA = computeTeamProfile({
  heroSlugs: ['tigreal', 'xavier', 'karrie', 'fanny'],
  heroes: HEROES,
  heroTags: HERO_TAGS,
})
assert.equal(teamA.count, 4)
assert.ok(teamA.cc > 0 && teamA.frontline > 0 && teamA.magicPct > 0 && teamA.physicalPct > 0)
const domIcon = s2AntiHeal.items.find((i) => i.slug === 'dominance-ice')?.icon_url
assert.equal(domIcon, 'https://example.com/dominance-ice.png', 'icon_url harus diteruskan ke Adaptive Build')
console.log(`PASS [9] TeamPowerMeter (early=${teamA.early}, late=${teamA.late}, cc=${teamA.cc}, front=${teamA.frontline}, M${teamA.magicPct}%/P${teamA.physicalPct}%) & item icon_url OK`)

// Bonus cek Smart Ban (Fanny & Ling mengancam pool/tim)
const banRecs = getSmartBanRecommendations({
  heroes: HEROES,
  heroMatchups: HERO_MATCHUPS,
  heroStats: HERO_STATS,
  draft: { allyBans: [], enemyBans: [], allyPicks: ['tigreal'], enemyPicks: [] },
  heroPool: { 'Gold Lane': ['karrie'] },
  rankTier: 'all',
  activeWindow: '7d',
  limit: 3,
})
assert.ok(banRecs.length === 3 && banRecs[0].hero.slug === 'fanny', `Smart Ban gagal: ${banRecs.map((b) => b.hero.slug)}`)
console.log(`PASS [Bonus] Smart Ban Top 3: ${banRecs.map((b) => `${b.hero.name} (${b.score})`).join(', ')}`)

// Skenario 10: computeDraftPrediction + Draft Grade + Gap Chips
const s10 = computeDraftPrediction({
  allyPickSlugs: ['khufra', 'brody', 'ling'],
  enemyPickSlugs: ['estes', 'fanny', 'ling'],
  heroes: HEROES,
  heroTags: HERO_TAGS,
  heroStats: HERO_STATS,
  heroMatchups: HERO_MATCHUPS,
  rankTier: 'all',
  activePatch: { id: '2.2.38', active_window: '7d' },
})
assert.ok(s10.ready && s10.bothPicked)
assert.equal(s10.bluePct + s10.redPct, 100, 'Persentase prediksi harus berjumlah 100')
assert.ok(['S', 'A', 'B', 'C'].includes(s10.blueGrade), `Grade biru tidak valid: ${s10.blueGrade}`)
assert.ok(s10.blueGaps.some((g) => g.text.includes('Magic')), 'Gap kurang magic damage harus terdeteksi')
assert.ok(s10.redGaps.some((g) => g.text.includes('Frontliner')), 'Gap tanpa frontliner musuh harus terdeteksi')
assert.ok(s10.blueGaps.length >= 2 && s10.blueGaps.every((g) => typeof g.tip === 'string' && g.tip.length > 0), 'Setiap chip gap harus memiliki tooltip tip')
console.log(`PASS [10] Prediksi Draft: Blue ${s10.bluePct}% (${s10.blueGrade}) vs Red ${s10.redPct}% (${s10.redGrade}) | Blue Gaps (${s10.blueGaps.length}): ${s10.blueGaps.map((g) => g.text).join(', ')} | Red Gaps (${s10.redGaps.length}): ${s10.redGaps.map((g) => g.text).join(', ')}`)

// Skenario 11: Share Draft URL roundtrip & validasi slug
const validSlugs = new Set(HEROES.map((h) => h.slug))
const shareUrl = buildDraftShareUrl({
  baseUrl: 'https://mlplus.example/',
  rankTier: 'mythic',
  draft: {
    allyBans: ['fanny', null, null, null, null],
    enemyBans: ['ling', null, null, null, null],
    allyPicks: ['khufra', 'xavier', null, null, null],
    enemyPicks: ['estes', null, null, null, null],
  },
})
const parsedShare = parseDraftFromSearch(new URL(shareUrl).search + '&ep=estes,hero-tidak-ada', validSlugs)
assert.equal(parsedShare.rankTier, 'mythic')
assert.equal(parsedShare.draft.allyPicks[0], 'khufra')
assert.equal(parsedShare.draft.allyPicks[1], 'xavier')
assert.equal(parsedShare.draft.allyBans[0], 'fanny')
assert.equal(parsedShare.draft.enemyPicks[1], null, 'Slug asing harus dibuang')
console.log(`PASS [11] Share URL roundtrip & sanitasi slug OK (${new URL(shareUrl).search})`)

// Skenario 12: Draft Simulator Ranked & MPL + Bot perspective
assert.equal(DRAFT_FORMATS.ranked.steps.length, 20)
assert.equal(DRAFT_FORMATS.mpl.steps.length, 20)
const simDraft = {
  allyBans: [null, null, null, null, null],
  enemyBans: [null, null, null, null, null],
  allyPicks: ['fanny', null, null, null, null],
  enemyPicks: [null, null, null, null, null],
}
const firstBanStep = getNextSimStep('mpl', simDraft)
assert.equal(firstBanStep.stepNumber, 1)
assert.equal(firstBanStep.group, 'allyBans')
const botPick = chooseBotHero({
  step: { group: 'enemyPicks', index: 0, side: 'enemy', type: 'pick', label: 'Pick Merah 1' },
  draft: simDraft,
  heroes: HEROES,
  heroTags: HERO_TAGS,
  heroStats: HERO_STATS,
  heroMatchups: HERO_MATCHUPS,
  rankTier: 'all',
  activePatch: { id: '2.2.38', active_window: '7d' },
  rng: () => 0,
})
assert.ok(botPick && botPick !== 'fanny', `Bot harus memilih hero valid non-duplikat (got ${botPick})`)
console.log(`PASS [12] Simulator (Ranked 20 / MPL 20) & Bot counter pick vs Fanny -> ${botPick}`)

// Skenario 13: Statistik pribadi dari riwayat draft
const hStats = computeHistoryStats([
  { result: 'win', allyPicks: ['khufra', 'xavier'], enemyPicks: ['fanny', 'estes'] },
  { result: 'win', allyPicks: ['khufra', 'karrie'], enemyPicks: ['ling'] },
  { result: 'loss', allyPicks: ['xavier'], enemyPicks: ['fanny'] },
  { result: 'pending', allyPicks: ['tigreal'], enemyPicks: ['brody'] },
])
assert.equal(hStats.total, 4)
assert.equal(hStats.finished, 3)
assert.equal(hStats.winRate, 67)
assert.equal(hStats.topAllies[0].slug, 'khufra')
assert.equal(hStats.topAllies[0].winRate, 100)
assert.equal(hStats.toughestEnemies[0].slug, 'fanny')
console.log(`PASS [13] History Stats: ${hStats.wins}W/${hStats.losses}L (${hStats.winRate}%) | Top: ${hStats.topAllies[0].slug} | Musuh tersulit: ${hStats.toughestEnemies[0].slug}`)

// Skenario 14: Gameplan vs Musuh (tempo, 3 fase, prioritas target, disiplin)
const gp = computeGameplan({
  allyPickSlugs: ['khufra', 'brody', 'xavier'],
  enemyPickSlugs: ['estes', 'fanny', 'tigreal'],
  heroes: HEROES,
  heroTags: HERO_TAGS,
})
assert.ok(gp.ready && gp.tempo && gp.phases.length === 3)
assert.ok(gp.targets.some((t) => t.hero.slug === 'estes'), 'Estes harus masuk prioritas target sustain')
assert.ok(gp.dosAndDonts.some((r) => r.text.includes('Estes') || r.text.includes('Anti-Heal')), 'Checklist disiplin harus menyebut anti-heal vs Estes')
console.log(`PASS [14] Gameplan: ${gp.tempo.badge} | Target: ${gp.targets.map((t) => t.hero.name).join(', ')} | Rules: ${gp.dosAndDonts.length}`)

// Skenario 15: Alur draft resmi Ranked (Epic 6 / Legend 8 2-2-2-2 / Mythic 10 semua ban dulu) + First/Second Pick
assert.equal(getBanLimitForRank('epic'), 3)
assert.equal(getBanLimitForRank('legend'), 4)
assert.equal(getBanLimitForRank('mythic'), 5)
const legendSteps = getDraftFormatForRank('legend', true).steps
assert.equal(legendSteps.length, 18)
assert.ok(legendSteps.slice(0, 8).every((s) => s.type === 'ban'), 'Legend: semua 8 ban harus sebelum pick')
assert.equal(legendSteps[0].label, 'Ban Tim 1')
assert.equal(legendSteps[2].label, 'Ban Musuh 1')
assert.equal(legendSteps[4].label, 'Ban Tim 3')
assert.equal(legendSteps[6].label, 'Ban Musuh 3')
assert.equal(legendSteps[8].type, 'pick')
const mythicSteps = getDraftFormatForRank('mythic', true).steps
assert.equal(mythicSteps.length, 20)
assert.ok(mythicSteps.slice(0, 10).every((s) => s.type === 'ban'), 'Mythic Ranked: semua 10 ban harus sebelum pick')
const mplSteps = DRAFT_FORMATS.mpl.steps
assert.equal(mplSteps[6].type, 'pick', 'MPL Turnamen: pick fase 1 setelah 6 ban')
assert.equal(mplSteps[12].type, 'ban', 'MPL Turnamen: ban fase 2 di tengah draft')
const secondPickBanFirst = getNextDraftTurn(
  { allyBans: [null, null, null, null, null], enemyBans: [null, null, null, null, null], allyPicks: [null, null, null, null, null], enemyPicks: [null, null, null, null, null] },
  'legend',
  null,
  false
)
assert.equal(secondPickBanFirst.label, 'Ban Tim 1', 'Second Pick: fase ban tetap mulai dari Ban Tim 1')
const secondPickFirstPick = getNextDraftTurn(
  { allyBans: ['fanny', 'ling', 'khufra', 'atlas', null], enemyBans: ['estes', 'tigreal', 'brody', 'karrie', null], allyPicks: [null, null, null, null, null], enemyPicks: [null, null, null, null, null] },
  'legend',
  null,
  false
)
assert.equal(secondPickFirstPick.label, 'Pick Musuh 1', 'Second Pick: fase pick harus mulai dari Pick Musuh 1')
const banAssassin = getSmartBanRecommendations({
  heroes: HEROES,
  heroMatchups: HERO_MATCHUPS,
  heroStats: HERO_STATS,
  draft: { allyBans: [], enemyBans: [], allyPicks: [], enemyPicks: [] },
  rankTier: 'all',
  activeWindow: '7d',
  targetRole: 'Assassin',
  limit: 12,
})
assert.ok(banAssassin.length > 0 && banAssassin.every((b) => b.hero.roles.includes('Assassin')))
console.log(`PASS [15] Alur Ranked (Legend 2-2-2-2->Pick, Mythic all-ban->Pick, MPL 2-fase, Second Pick) & Smart Ban Assassin OK`)

// Skenario 16: targetLane aktif memengaruhi ranking & Hero Pool spesifik-lane (100 vs 70)
const s16Pool = { 'EXP Lane': ['minsitthar'], Roam: [] }
const s16Exp = getDraftRecommendations({
  heroes: HEROES,
  heroTags: HERO_TAGS,
  heroStats: HERO_STATS,
  heroMatchups: HERO_MATCHUPS,
  draft: { allyBans: [], enemyBans: [], allyPicks: [], enemyPicks: ['fanny'] },
  heroPool: s16Pool,
  targetLane: 'EXP Lane',
  rankTier: 'all',
  activeWindow: '7d',
  limit: 12,
})
const s16Roam = getDraftRecommendations({
  heroes: HEROES,
  heroTags: HERO_TAGS,
  heroStats: HERO_STATS,
  heroMatchups: HERO_MATCHUPS,
  draft: { allyBans: [], enemyBans: [], allyPicks: [], enemyPicks: ['fanny'] },
  heroPool: s16Pool,
  targetLane: 'Roam',
  rankTier: 'all',
  activeWindow: '7d',
  limit: 12,
})
const minsiExp = s16Exp.recommendations.find((r) => r.hero.slug === 'minsitthar')
const minsiRoam = s16Roam.recommendations.find((r) => r.hero.slug === 'minsitthar')
assert.equal(minsiExp.components.comfort, 100, 'Pool di targetLane EXP Lane harus bernilai comfort=100')
assert.equal(minsiRoam.components.comfort, 70, 'Pool lintas lane saat targetLane=Roam harus bernilai comfort=70')
assert.ok(minsiExp.matchesTargetLane && s16Exp.recommendations[0].hero.lanes.includes('EXP Lane'))
assert.ok(minsiExp.score > minsiRoam.score, 'Skor Minsitthar harus lebih tinggi pada EXP Lane daripada Roam saat pool di EXP Lane')
console.log(`PASS [16] targetLane & Pool spesifik-lane OK (EXP comfort=${minsiExp.components.comfort}/skor=${minsiExp.score} vs Roam comfort=${minsiRoam.components.comfort}/skor=${minsiRoam.score})`)

// Skenario 17: Alert anti_heal mengarah ke item Anti-Heal (tidak memaksa Baxia)
const heroesWithBaxia = [
  ...HEROES,
  { id: 13, slug: 'baxia', name: 'Baxia', roles: ['Tank'], lanes: ['Jungle', 'Roam'], damage_type: 'magic', power_spike: 'early', is_active: true },
]
const tagsWithBaxia = [
  ...HERO_TAGS,
  { hero_id: 13, tag: 'anti_heal', weight: 1.0 },
  { hero_id: 13, tag: 'frontliner', weight: 1.0 },
]
const s17NoBaxia = computeDraftPrediction({
  allyPickSlugs: ['khufra', 'brody', 'xavier'],
  enemyPickSlugs: ['estes', 'yu-zhong'],
  heroes: heroesWithBaxia,
  heroTags: tagsWithBaxia,
  heroStats: HERO_STATS,
  heroMatchups: HERO_MATCHUPS,
  rankTier: 'all',
  activePatch: { id: '2.2.38', active_window: '7d' },
})
const s17WithBaxia = computeDraftPrediction({
  allyPickSlugs: ['baxia', 'brody', 'xavier'],
  enemyPickSlugs: ['estes', 'yu-zhong'],
  heroes: heroesWithBaxia,
  heroTags: tagsWithBaxia,
  heroStats: HERO_STATS,
  heroMatchups: HERO_MATCHUPS,
  rankTier: 'all',
  activePatch: { id: '2.2.38', active_window: '7d' },
})
const gapNoBaxia = s17NoBaxia.blueGaps.find((g) => g.text.includes('Item Anti-Heal'))
const gapWithBaxia = s17WithBaxia.blueGaps.find((g) => g.text.includes('Item Anti-Heal'))
assert.ok(gapNoBaxia && gapNoBaxia.tone === 'warn' && !gapNoBaxia.tip.includes('Baxia'), 'Alert anti_heal tanpa Baxia harus mengarah ke item, bukan memaksa Baxia')
assert.ok(gapWithBaxia && gapWithBaxia.tone === 'info', 'Tim dengan Baxia tetap diingatkan melengkapi item Anti-Heal (tone=info)')
const baxiaRec = getDraftRecommendations({
  heroes: heroesWithBaxia,
  heroTags: tagsWithBaxia,
  heroStats: HERO_STATS,
  heroMatchups: HERO_MATCHUPS,
  draft: { allyBans: [], enemyBans: [], allyPicks: [], enemyPicks: ['estes', 'yu-zhong'] },
  rankTier: 'all',
  activeWindow: '7d',
  limit: 13,
}).recommendations.find((r) => r.hero.slug === 'baxia')
assert.ok(baxiaRec.components.counter > 50, 'Baxia tetap mendapat bonus counter mekanik terhadap hero sustain')
console.log(`PASS [17] Anti-Heal tidak memaksa Baxia (${gapNoBaxia.text} [${gapNoBaxia.tone}] | Baxia counter=${baxiaRec.components.counter})`)

// Skenario 18: Adaptive Build v2 Role/Hero-Aware (Marksman vs Mage vs Roamer vs Marcel + anti_burst + Spell/Emblem)
const V2_HEROES = [
  ...HEROES,
  { id: 15, slug: 'marcel', name: 'Marcel', roles: ['Support'], lanes: ['Roam'], damage_type: 'physical', power_spike: 'mid', is_active: true },
  { id: 20, slug: 'miya', name: 'Miya', roles: ['Marksman'], lanes: ['Gold Lane'], damage_type: 'physical', power_spike: 'late', is_active: true },
]
const V2_TAGS = [
  ...HERO_TAGS,
  { hero_id: 15, tag: 'cc', weight: 1.3 },
  { hero_id: 15, tag: 'initiator', weight: 1.1 },
  { hero_id: 20, tag: 'dps', weight: 1.4 },
  { hero_id: 20, tag: 'late_scaler', weight: 1.3 },
]
const V2_ITEMS = [
  ...ITEMS,
  { id: 10, slug: 'wind-of-nature', name: 'Wind of Nature', category: 'attack', tags: ['anti_burst', 'phys_def'], triggers: ['physical', 'burst'], reason_template: 'Kebal physical MM' },
  { id: 11, slug: 'rose-gold-meteor', name: 'Rose Gold Meteor', category: 'attack', tags: ['magic_def', 'shield', 'anti_burst'], triggers: ['magic', 'burst'], reason_template: 'Shield anti-burst magic' },
  { id: 12, slug: 'blood-wings', name: 'Blood Wings', category: 'magic', tags: ['shield', 'anti_burst'], triggers: ['burst'], reason_template: 'Shield mage' },
  { id: 13, slug: 'winter-crown', name: 'Winter Crown', category: 'magic', tags: ['anti_burst'], triggers: ['burst'], reason_template: 'Freeze anti-burst' },
  { id: 14, slug: 'immortality', name: 'Immortality', category: 'defense', tags: ['anti_burst'], triggers: ['burst'], reason_template: 'Revive late game' },
  { id: 15, slug: 'queens-wings', name: "Queen's Wings", category: 'defense', tags: ['anti_burst', 'sustain'], triggers: ['burst'], reason_template: 'Damage reduction' },
  { id: 16, slug: 'thunder-belt', name: 'Thunder Belt', category: 'defense', tags: ['phys_def', 'magic_def', 'sustain'], triggers: ['physical', 'magic'], reason_template: 'Hybrid defense' },
  { id: 17, slug: 'blade-armor', name: 'Blade Armor', category: 'defense', tags: ['phys_def'], triggers: ['physical'], reason_template: 'Anti-crit/basic attack' },
  { id: 18, slug: 'radiant-armor', name: 'Radiant Armor', category: 'defense', tags: ['magic_def'], triggers: ['dps', 'poke'], reason_template: 'Anti-magic DPS/poke' },
  { id: 19, slug: 'divine-glaive', name: 'Divine Glaive', category: 'magic', tags: ['anti_tank'], triggers: ['frontliner'], reason_template: 'Magic pen' },
  { id: 20, slug: 'aegis', name: 'Aegis', category: 'battle_spell', tags: ['anti_burst', 'shield'], triggers: ['burst'], reason_template: 'Shield spell' },
  { id: 21, slug: 'vengeance', name: 'Vengeance', category: 'battle_spell', tags: ['anti_burst'], triggers: ['burst', 'physical'], reason_template: 'Reflect burst' },
]
const heavyThreatEnemies = ['fanny', 'ling', 'lunox', 'miya', 'estes']
const bMm = getAdaptiveBuildAdvice({ heroes: V2_HEROES, heroTags: V2_TAGS, items: V2_ITEMS, enemyPickSlugs: heavyThreatEnemies, selectedHeroSlug: 'karrie' })
const bMage = getAdaptiveBuildAdvice({ heroes: V2_HEROES, heroTags: V2_TAGS, items: V2_ITEMS, enemyPickSlugs: heavyThreatEnemies, selectedHeroSlug: 'xavier' })
const bTank = getAdaptiveBuildAdvice({ heroes: V2_HEROES, heroTags: V2_TAGS, items: V2_ITEMS, enemyPickSlugs: heavyThreatEnemies, selectedHeroSlug: 'tigreal' })
const bMarcel = getAdaptiveBuildAdvice({ heroes: V2_HEROES, heroTags: V2_TAGS, items: V2_ITEMS, enemyPickSlugs: heavyThreatEnemies, selectedHeroSlug: 'marcel' })

const mmBurst = bMm.flags.find((f) => f.id === 'anti_burst')?.items.map((i) => i.slug) || []
const mageBurst = bMage.flags.find((f) => f.id === 'anti_burst')?.items.map((i) => i.slug) || []
const tankBurst = bTank.flags.find((f) => f.id === 'anti_burst')?.items.map((i) => i.slug) || []
const marcelAllItems = bMarcel.flags.flatMap((f) => f.items.map((i) => i.slug))

assert.ok(mmBurst.includes('wind-of-nature') && !mmBurst.includes('blood-wings'), `MM anti_burst salah: ${mmBurst}`)
assert.ok(mageBurst.includes('winter-crown') && mageBurst.includes('blood-wings') && !mageBurst.includes('wind-of-nature'), `Mage anti_burst salah: ${mageBurst}`)
assert.ok(tankBurst.includes('immortality') && !tankBurst.includes('wind-of-nature') && !tankBurst.includes('winter-crown'), `Tank anti_burst salah: ${tankBurst}`)
assert.ok(
  !marcelAllItems.includes('sea-halberd') &&
  !marcelAllItems.includes('malefic-roar') &&
  !marcelAllItems.includes('wind-of-nature') &&
  !marcelAllItems.includes('rose-gold-meteor') &&
  bMarcel.recipient.overrideNote,
  `Marcel override tidak aktif: ${marcelAllItems}`
)
assert.ok(bMm.spells.length > 0 && bMm.emblems.length > 0, 'Battle Spell & Emblem Talent wajib ada')
assert.ok(bMarcel.spells.some((s) => s.slug === 'vengeance'), 'Marcel vs burst wajib sarankan Vengeance')
assert.ok(bMm.spells.some((s) => s.slug === 'aegis' || s.slug === 'purify'), 'MM vs burst wajib sarankan Aegis/Purify')
console.log(`PASS [18] Adaptive Build v2 OK (MM: ${mmBurst[0]} | Mage: ${mageBurst[0]} | Tank: ${tankBurst[0]} | Marcel spell: ${bMarcel.spells[0].name})`)

// Skenario 19: buildStatsMap tidak bergantung urutan row & buildMatchupIndex dedup manual vs stats
const statsOrderA = [
  { hero_id: 1, rank_tier: 'all', time_window: '30d', win_rate: 40.0, pick_rate: 2.0, ban_rate: 1.0, sample_confidence: 0.9 },
  { hero_id: 1, rank_tier: 'all', time_window: '7d', win_rate: 60.0, pick_rate: 2.0, ban_rate: 1.0, sample_confidence: 0.9 },
]
const statsOrderB = [...statsOrderA].reverse()
const rOrderA = getDraftRecommendations({
  heroes: HEROES,
  heroTags: HERO_TAGS,
  heroStats: statsOrderA,
  heroMatchups: HERO_MATCHUPS,
  draft: { allyBans: [], enemyBans: [], allyPicks: [], enemyPicks: [] },
  rankTier: 'all',
  activeWindow: '7d',
  limit: 12,
}).recommendations.find((r) => r.hero.id === 1)
const rOrderB = getDraftRecommendations({
  heroes: HEROES,
  heroTags: HERO_TAGS,
  heroStats: statsOrderB,
  heroMatchups: HERO_MATCHUPS,
  draft: { allyBans: [], enemyBans: [], allyPicks: [], enemyPicks: [] },
  rankTier: 'all',
  activeWindow: '7d',
  limit: 12,
}).recommendations.find((r) => r.hero.id === 1)
assert.equal(rOrderA.stat.time_window, '7d', 'activeWindow 7d harus selalu menang walau muncul belakangan')
assert.equal(rOrderA.components.meta, rOrderB.components.meta, 'Skor meta tidak boleh bergantung urutan row heroStats')
// Uji deduplikasi synergyCount (21 duplikat dari 1 pasangan yang sama -> tetap < 20 -> limitedSynergyData=true)
const dupMatchups = Array.from({ length: 11 }, (_, i) => [
  { hero_id: 2, target_hero_id: 10, relation_type: 'synergy', delta_score: 2.0, source: i === 0 ? 'manual' : 'stats' },
]).flat()
const dupRes = getDraftRecommendations({
  heroes: HEROES,
  heroTags: HERO_TAGS,
  heroStats: HERO_STATS,
  heroMatchups: dupMatchups,
  draft: { allyBans: [], enemyBans: [], allyPicks: ['tigreal'], enemyPicks: [] },
  rankTier: 'all',
  activeWindow: '7d',
  limit: 5,
})
assert.equal(dupRes.limitedSynergyData, true, 'synergyCount harus dihitung setelah deduplikasi pasangan')
console.log(`PASS [19] buildStatsMap order-independent (${rOrderA.stat.time_window}, meta=${rOrderA.components.meta}) & synergyCount dedup OK`)

// Skenario 20: Batch 7 items (chastise-pauldron dps, fleeting-time ult_cdr) & 3 hero mixed (Karrie, Edith, Bane)
const V3_HEROES = [
  ...V2_HEROES,
  { id: 36, slug: 'edith', name: 'Edith', roles: ['Tank', 'Marksman'], lanes: ['EXP Lane'], damage_type: 'mixed', power_spike: 'mid', is_active: true },
  { id: 136, slug: 'bane', name: 'Bane', roles: ['Fighter', 'Mage'], lanes: ['Jungle', 'EXP Lane'], damage_type: 'mixed', power_spike: 'mid', is_active: true },
  { id: 140, slug: 'angela', name: 'Angela', roles: ['Support'], lanes: ['Roam'], damage_type: 'magic', power_spike: 'mid', is_active: true },
  { id: 141, slug: 'claude', name: 'Claude', roles: ['Marksman'], lanes: ['Gold Lane'], damage_type: 'physical', power_spike: 'late', is_active: true },
]
const V3_TAGS = [
  ...V2_TAGS,
  { hero_id: 141, tag: 'dps', weight: 1.4 },
  { hero_id: 141, tag: 'dash', weight: 1.3 },
]
const V3_ITEMS = [
  ...V2_ITEMS,
  { id: 22, slug: 'chastise-pauldron', name: 'Chastise Pauldron', category: 'defense', tags: ['phys_def', 'anti_burst', 'sustain'], triggers: ['physical', 'dps', 'burst'], reason_template: 'Tekan attack speed' },
  { id: 23, slug: 'fleeting-time', name: 'Fleeting Time', category: 'defense', tags: ['ult_cdr'], triggers: [], reason_template: 'Pangkas CD ultimate' },
]
const dpsEnemies = ['miya', 'claude', 'karrie', 'estes']
const bTankVsDps = getAdaptiveBuildAdvice({ heroes: V3_HEROES, heroTags: V3_TAGS, items: V3_ITEMS, enemyPickSlugs: dpsEnemies, selectedHeroSlug: 'tigreal' })
const bMmVsDps = getAdaptiveBuildAdvice({ heroes: V3_HEROES, heroTags: V3_TAGS, items: V3_ITEMS, enemyPickSlugs: dpsEnemies, selectedHeroSlug: 'karrie' })
const bEdith = getAdaptiveBuildAdvice({ heroes: V3_HEROES, heroTags: V3_TAGS, items: V3_ITEMS, enemyPickSlugs: dpsEnemies, selectedHeroSlug: 'edith' })
const bBane = getAdaptiveBuildAdvice({ heroes: V3_HEROES, heroTags: V3_TAGS, items: V3_ITEMS, enemyPickSlugs: ['miya', 'claude', 'fanny', 'estes'], selectedHeroSlug: 'bane' })

const tankPhys = bTankVsDps.flags.find((f) => f.id === 'phys_def')
const mmAll = bMmVsDps.flags.flatMap((f) => f.items.map((i) => i.slug))
const edithAll = bEdith.flags.flatMap((f) => f.items.map((i) => i.slug))
const baneAll = bBane.flags.flatMap((f) => f.items.map((i) => i.slug))

assert.ok(tankPhys && tankPhys.title.includes('Attack Speed') && tankPhys.items.some((i) => i.slug === 'chastise-pauldron'), `Chastise Pauldron harus muncul untuk Tank vs DPS: ${tankPhys?.items.map((i) => i.slug)}`)
assert.ok(!mmAll.includes('chastise-pauldron') && !mmAll.includes('fleeting-time') && !mmAll.includes('blood-wings'), `Karrie mixed MM mendapat item melenceng: ${mmAll}`)
assert.ok(!edithAll.includes('wind-of-nature') && !edithAll.includes('blood-wings') && edithAll.includes('chastise-pauldron'), `Edith mixed Tank harus fokus defense: ${edithAll}`)
assert.ok(!baneAll.includes('sea-halberd') && !baneAll.includes('wind-of-nature') && !baneAll.includes('chastise-pauldron'), `Bane mixed Fighter/Mage tidak boleh campur physical/tank-only: ${baneAll}`)
assert.ok(bTankVsDps.flags.some((f) => f.id === 'ult_cdr' && f.items.some((i) => i.slug === 'fleeting-time')), 'Tigreal (ult-reliant) harus dapat Fleeting Time')
assert.ok(!bMmVsDps.flags.some((f) => f.id === 'ult_cdr'), 'Karrie (non-ult-reliant) tidak boleh dapat Fleeting Time')
assert.ok(!bBane.flags.some((f) => f.id === 'ult_cdr'), 'Bane (non-ult-reliant) tidak boleh dapat Fleeting Time')
console.log(`PASS [20] Batch 7 (Chastise Pauldron vs DPS, Fleeting Time ult_cdr hanya ult-reliant) & 3 hero mixed (Karrie/Edith/Bane) OK`)

// Skenario 21: classifyMetaSignal (Trap Pick, Hidden Gem, sampel kecil tidak dilabeli palsu)
const tierStatsSample = [
  { win_rate: 48.0, pick_rate: 0.4, ban_rate: 2.0 },
  { win_rate: 49.0, pick_rate: 0.5, ban_rate: 4.0 },
  { win_rate: 50.0, pick_rate: 0.65, ban_rate: 6.0 },
  { win_rate: 51.0, pick_rate: 0.9, ban_rate: 10.0 },
  { win_rate: 52.5, pick_rate: 1.4, ban_rate: 16.0 },
]
const tierCtx = computeTierContext(tierStatsSample)
const trapHero = classifyMetaSignal(
  { win_rate: 46.8, pick_rate: 1.5, ban_rate: 6.0, sample_confidence: 0.65 },
  tierCtx
)
const gemHero = classifyMetaSignal(
  { win_rate: 53.8, pick_rate: 0.5, ban_rate: 2.0, sample_confidence: 0.42 },
  tierCtx
)
const tinySampleHero = classifyMetaSignal(
  { win_rate: 62.0, pick_rate: 0.12, ban_rate: 0.5, sample_confidence: 0.13 },
  tierCtx
)
const neutralHero = classifyMetaSignal(
  { win_rate: 50.2, pick_rate: 0.8, ban_rate: 5.0, sample_confidence: 0.5 },
  tierCtx
)
assert.equal(trapHero?.id, 'trap_pick', `Harus Trap Pick, dapat: ${JSON.stringify(trapHero)}`)
assert.equal(gemHero?.id, 'hidden_gem', `Harus Hidden Gem, dapat: ${JSON.stringify(gemHero)}`)
assert.equal(tinySampleHero, null, 'Sampel kecil tidak boleh dilabeli Hidden Gem palsu')
assert.equal(neutralHero, null, 'Hero netral tidak boleh dapat label sinyal')
// Relatif antar-tier: WR 47.0% di tier avgWr=48.7% (Glory) bukan Trap Pick
const gloryCtx = { count: 134, avgWr: 48.75, wrP25: 46.12, wrP75: 51.63, prMedian: 0.58, prP75: 1.06, brP75: 15 }
assert.equal(
  classifyMetaSignal({ win_rate: 47.0, pick_rate: 1.2, ban_rate: 4.0, sample_confidence: 0.6 }, gloryCtx),
  null,
  'Threshold Trap Pick harus relatif terhadap rata-rata tier (Glory avg 48.75%)'
)
console.log(`PASS [21] classifyMetaSignal OK (${trapHero.label} | ${gemHero.label} | tinySample=null | relatif antar-tier OK)`)

// Skenario 22: Retribution cheat-sheet & konteks Patch 2.2.38 di gameplan.js
assert.equal(getRetributionDamage(2), 1400)
assert.equal(getRetributionDamage(5), 2000)
assert.equal(getRetributionDamage(8), 2600)
assert.equal(getRetributionDamage(10), 3000)
assert.equal(getRetributionDamage(12), 3400)
assert.equal(getRetributionDamage(15), 4000)
assert.equal(RETRIBUTION_REFERENCE.length, 6)
const gp2238 = computeGameplan({
  allyPickSlugs: ['tigreal', 'xavier', 'karrie'],
  enemyPickSlugs: ['fanny', 'estes', 'brody'],
  heroes: HEROES,
  heroTags: HERO_TAGS,
})
const allGpText = [
  gp2238.tempo.summary,
  ...gp2238.phases.flatMap((p) => p.points),
  ...gp2238.dosAndDonts.map((d) => d.text),
  ...gp2238.patchNotes,
].join(' ')
assert.equal(gp2238.patchId, '2.2.38')
assert.ok(allGpText.includes('+20%'), 'Harus memuat risiko early invade +20% damage defensif')
assert.ok(allGpText.includes('EXP Lane'), 'Harus menyebut konteks EXP Lane 2.2.38')
assert.ok(allGpText.includes('Golden Turret') || allGpText.includes('Hybrid Defense'), 'Harus menyebut Golden Turret Hybrid Defense')
assert.ok(allGpText.includes('18'), 'Harus menyebut respawn time <18 menit')
console.log(`PASS [22] Gameplan Patch 2.2.38 & Retribution cheat-sheet (2m=1400..15m=4000) OK`)

// Skenario 23: computeTeamPowerCurve (fallback glory->mythic->all, delta relatif, timingVerdict)
const makeTimeline = (vals) => [
  { min: 10, max: 12, wr: vals[0] },
  { min: 12, max: 14, wr: vals[1] },
  { min: 14, max: 16, wr: vals[2] },
  { min: 16, max: 18, wr: vals[3] },
  { min: 18, max: 20, wr: vals[4] },
  { min: 20, max: null, wr: vals[5] },
]
const tlStats = [
  // Hanya ada di 'mythic' dan 'all' (tidak ada di 'glory' -> uji fallback)
  { hero_id: 6, rank_tier: 'mythic', time_window: '7d', win_rate: 51.0, timeline_total_wr: 51.0, timeline_wr: makeTimeline([55.0, 53.5, 51.0, 49.5, 48.0, 46.5]) },
  { hero_id: 10, rank_tier: 'mythic', time_window: '7d', win_rate: 51.0, timeline_total_wr: 51.0, timeline_wr: makeTimeline([47.5, 49.0, 51.0, 52.5, 54.0, 55.5]) },
  { hero_id: 6, rank_tier: 'all', time_window: '7d', win_rate: 50.0, timeline_total_wr: 50.0, timeline_wr: makeTimeline([53.0, 52.0, 50.0, 49.0, 48.0, 47.0]) },
  { hero_id: 10, rank_tier: 'all', time_window: '7d', win_rate: 50.0, timeline_total_wr: 50.0, timeline_wr: makeTimeline([48.0, 49.0, 50.0, 51.0, 52.0, 53.0]) },
]
const curveGlory = computeTeamPowerCurve({
  heroes: HEROES,
  heroStats: tlStats,
  allyPickSlugs: ['fanny'],
  enemyPickSlugs: ['xavier'],
  rankTier: 'glory',
  activeWindow: '7d',
})
assert.equal(curveGlory.ready, true)
assert.equal(curveGlory.curveSourceTier, 'mythic', 'glory tanpa timeline wajib fallback ke mythic')
assert.equal(curveGlory.isFallbackTier, true)
assert.equal(curveGlory.points.length, 6)
assert.equal(curveGlory.points[0].allyDelta, 4.0, 'Delta relatif titik 10-12m Fanny harus +4.0')
assert.equal(curveGlory.points[5].enemyDelta, 4.5, 'Delta relatif titik 20+m Xavier harus +4.5')
assert.ok(curveGlory.timingVerdict.includes('Tim unggul') && curveGlory.timingVerdict.includes('Musuh unggul'), `timingVerdict tidak sesuai: ${curveGlory.timingVerdict}`)
// Uji fallback kedua: tanpa mythic -> jatuh ke 'all'
const curveAllFallback = computeTeamPowerCurve({
  heroes: HEROES,
  heroStats: tlStats.filter((s) => s.rank_tier === 'all'),
  allyPickSlugs: ['fanny'],
  enemyPickSlugs: ['xavier'],
  rankTier: 'glory',
  activeWindow: '7d',
})
assert.equal(curveAllFallback.curveSourceTier, 'all', 'Harus fallback ke all bila glory & mythic kosong')
console.log(`PASS [23] Power Curve OK (fallback glory->${curveGlory.curveSourceTier}->${curveAllFallback.curveSourceTier} | "${curveGlory.timingVerdict}")`)

// Skenario 24: assignOptimalLanes (flex & duplikat lane utama -> 5 lane unik)
const heroesBySlug = new Map(HEROES.map((h) => [h.slug, h]))
const flexAssigned = assignOptimalLanes(['khufra', 'tigreal', 'minsitthar', 'angela', 'ling'], heroesBySlug)
// khufra (Roam), tigreal (Roam), minsitthar (EXP/Roam), angela (Roam/Mid), ling (Jungle)
const assignedLaneNames = [...flexAssigned.keys()]
assert.equal(new Set(assignedLaneNames).size, 5, 'Semua 5 hero wajib menempati 5 lane unik tanpa duplikasi')
assert.equal(flexAssigned.get('Jungle')?.slug, 'ling')
assert.equal(flexAssigned.get('Mid Lane')?.slug, 'angela', 'Angela (Roam/Mid) harus mengisi Mid Lane')
assert.equal(flexAssigned.get('EXP Lane')?.slug, 'minsitthar', 'Minsitthar (EXP/Roam) harus mengisi EXP Lane')
console.log(`PASS [24] assignOptimalLanes flex OK (5 lane unik: ${assignedLaneNames.join(', ')})`)

// Skenario 25: buildLaneDuels (counter matchup & tag mekanik menghasilkan status Unggul/Waspada)
const duels = buildLaneDuels({
  heroes: HEROES,
  heroTags: HERO_TAGS,
  heroStats: HERO_STATS,
  matchups: HERO_MATCHUPS,
  allyPickSlugs: ['yu-zhong', 'khufra', 'xavier', 'karrie', 'tigreal'],
  enemyPickSlugs: ['minsitthar', 'fanny', 'lunox', 'brody', 'estes'],
  rankTier: 'all',
})
assert.equal(duels.length, 5)
const jgDuel = duels.find((d) => d.lane === 'Jungle')
const expDuel = duels.find((d) => d.lane === 'EXP Lane')
assert.ok(jgDuel && jgDuel.ally && jgDuel.enemy)
assert.equal(jgDuel.status, 'advantage', `Khufra vs Fanny di Jungle harus Unggul, dapat: ${jgDuel.status} (${jgDuel.delta})`)
assert.ok(expDuel && typeof expDuel.tactic === 'string' && expDuel.tactic.length > 0)
const duelsRev = buildLaneDuels({
  heroes: HEROES,
  heroTags: HERO_TAGS,
  heroStats: HERO_STATS,
  matchups: HERO_MATCHUPS,
  allyPickSlugs: ['yu-zhong', 'fanny', 'xavier', 'karrie', 'tigreal'],
  enemyPickSlugs: ['minsitthar', 'khufra', 'lunox', 'brody', 'estes'],
  rankTier: 'all',
})
assert.equal(duelsRev.find((d) => d.lane === 'Jungle')?.status, 'warning', 'Fanny vs Khufra harus Waspada')
console.log(`PASS [25] buildLaneDuels OK (JG: ${jgDuel.ally.name} vs ${jgDuel.enemy.name} -> ${jgDuel.statusLabel} ${jgDuel.delta} | rev: Waspada)`)

// Skenario 26: Backward-compat draftHistory + export/import JSON + guard JSON rusak
const legacyEntry = {
  id: 'legacy-1',
  createdAt: '2026-12-20T10:00:00.000Z',
  patchId: '2.2.38',
  rankTier: 'mythic',
  result: 'win',
  allyPicks: ['khufra', 'xavier'],
  enemyPicks: ['fanny', 'estes'],
}
const normalizedLegacy = normalizeHistoryEntry(legacyEntry)
assert.equal(normalizedLegacy.outcome, 'win', 'Entry lama result=win wajib terbaca sebagai outcome=win')
assert.equal(normalizedLegacy.playedHeroSlug, null)
assert.equal(normalizedLegacy.playedLane, null)
assert.equal(normalizedLegacy.nemesisHeroSlug, null)
assert.equal(normalizedLegacy.predictedWinPct, null)

const exported = exportDraftHistoryJson([normalizedLegacy])
const corruptImport = importDraftHistoryJson('{bukan json', [normalizedLegacy])
assert.equal(corruptImport.ok, false)
assert.equal(corruptImport.entries.length, 1, 'JSON rusak tidak boleh menghapus riwayat lama')
const validImport = importDraftHistoryJson(exported, [normalizedLegacy])
assert.equal(validImport.ok, true)
assert.equal(validImport.entries.length, 1, 'Import id duplikat harus ter-deduplikasi')
const mergedImport = importDraftHistoryJson(
  JSON.stringify([
    {
      id: 'new-2',
      createdAt: '2026-12-21T10:00:00.000Z',
      patchId: '2.2.38',
      rankTier: 'legend',
      outcome: 'loss',
      playedLane: 'exp lane',
      predictedWinPct: 120,
      allyPicks: ['yu-zhong'],
      enemyPicks: ['fanny'],
    },
  ]),
  [normalizedLegacy]
)
assert.equal(mergedImport.entries.length, 2)
assert.equal(mergedImport.entries[0].playedLane, 'EXP Lane', 'Lane wajib dinormalisasi ke kanonik EXP Lane')
assert.equal(mergedImport.entries[0].predictedWinPct, 100, 'predictedWinPct wajib di-clamp 0..100')
console.log(`PASS [26] draftHistory backward-compat & safe JSON export/import OK`)

// Skenario 27: computePersonalAnalytics (kalibrasi <5 vs >=5, Nemesis min 2, tiltAlert=3L, saran Pool)
const mkMatch = (id, ts, outcome, opts = {}) => ({
  id,
  createdAt: ts,
  outcomeUpdatedAt: ts,
  patchId: '2.2.38',
  rankTier: 'mythic',
  outcome,
  playedHeroSlug: opts.played || null,
  playedLane: opts.lane || null,
  nemesisHeroSlug: opts.nemesis || null,
  predictedWinPct: opts.pred ?? null,
  allyPicks: opts.ally || [],
  enemyPicks: opts.enemy || [],
})
// Guard < 5 prediksi non-netral
const smallPred = computePersonalAnalytics(
  [
    mkMatch('a1', '2026-12-25T10:00:00Z', 'win', { pred: 65 }),
    mkMatch('a2', '2026-12-25T11:00:00Z', 'loss', { pred: 40 }),
    mkMatch('a3', '2026-12-25T12:00:00Z', 'win', { pred: 50 }), // netral
  ],
  { heroPool: {}, heroesBySlug }
)
assert.equal(smallPred.evaluatedPredictions, 2)
assert.equal(smallPred.predictionAccuracyReady, false)
assert.equal(smallPred.predictionAccuracyPct, null, 'Akurasi prediksi tidak boleh aktif sebelum >= 5 sampel')

// Sampel lengkap: 3 kalah beruntun (tiltAlert), 5+ prediksi non-netral, Nemesis >=2, saran Pool
const fullEntries = [
  mkMatch('m1', '2026-12-25T10:00:00Z', 'win', { played: 'lunox', lane: 'Mid Lane', pred: 62, enemy: ['tigreal'] }),
  mkMatch('m2', '2026-12-25T11:00:00Z', 'win', { played: 'lunox', lane: 'Mid Lane', pred: 58, enemy: ['brody'] }),
  mkMatch('m3', '2026-12-25T12:00:00Z', 'win', { played: 'lunox', lane: 'Mid Lane', pred: 60, enemy: ['estes'] }),
  mkMatch('m4', '2026-12-25T13:00:00Z', 'loss', { played: 'brody', lane: 'Gold Lane', pred: 42, enemy: ['fanny', 'ling'], nemesis: 'fanny' }),
  mkMatch('m5', '2026-12-25T14:00:00Z', 'loss', { played: 'brody', lane: 'Gold Lane', pred: 61, enemy: ['fanny', 'khufra'], nemesis: 'fanny' }),
  mkMatch('m6', '2026-12-25T15:00:00Z', 'loss', { played: 'brody', lane: 'Gold Lane', pred: 38, enemy: ['ling'] }),
]
const pa = computePersonalAnalytics(fullEntries, {
  heroPool: { 'Gold Lane': ['brody'] },
  heroesBySlug,
})
assert.equal(pa.tiltAlert, true, '3 kalah beruntun wajib memicu tiltAlert')
assert.equal(pa.currentStreak.type, 'loss')
assert.equal(pa.currentStreak.count, 3)
assert.equal(pa.predictionAccuracyReady, true)
assert.equal(pa.predictionAccuracyPct, 83, `Prediksi benar 5/6 = 83%, dapat: ${pa.predictionAccuracyPct}`)
assert.equal(pa.nemesisList[0].slug, 'fanny', 'Fanny muncul 2x sebagai nemesis manual (bobot 1.5x)')
assert.equal(pa.nemesisList[0].score, 3.0)
assert.ok(pa.nemesisList.every((n) => n.appearances >= 2))
assert.ok(!pa.nemesisList.some((n) => n.slug === 'khufra'), 'Hero musuh yg hanya 1x kalah tidak boleh masuk Nemesis')
assert.ok(pa.poolSuggestions.addToPool.some((h) => h.slug === 'lunox'), 'Lunox 3W-0L di luar pool harus disarankan masuk Pool')
assert.ok(pa.poolSuggestions.reviewFromPool.some((h) => h.slug === 'brody'), 'Brody 0W-3L di dalam pool harus disarankan ditinjau')
console.log(`PASS [27] computePersonalAnalytics OK (tiltAlert=true | akurasi=${pa.predictionAccuracyPct}% | nemesis=${pa.nemesisList[0].slug} | add=${pa.poolSuggestions.addToPool[0].slug}, rev=${pa.poolSuggestions.reviewFromPool[0].slug})`)

// Skenario 28: encodeSquadInvite/decodeSquadInvite & encodeSquadRoom round-trip + guard kode rusak
const sampleMember = {
  id: 'm1',
  name: 'Raka',
  pool: {
    'EXP Lane': ['yu-zhong', 'minsitthar'],
    Jungle: ['ling', 'fanny'],
    'Mid Lane': [],
    'Gold Lane': [],
    Roam: ['khufra'],
  },
  preferredLanes: ['Jungle', 'EXP Lane'],
}
const inviteCode = encodeSquadInvite(sampleMember)
const inviteUrl = buildSquadInviteUrl(sampleMember, 'https://mlplus.example/')
const decodedFromCode = decodeSquadInvite(inviteCode, validSlugs)
const decodedFromUrl = decodeSquadInvite(inviteUrl, validSlugs)
assert.ok(decodedFromCode && decodedFromUrl)
assert.equal(decodedFromCode.name, 'Raka')
assert.deepEqual(decodedFromCode.pool.Jungle, ['ling', 'fanny'])
assert.deepEqual(decodedFromCode.preferredLanes, ['Jungle', 'EXP Lane'])
assert.equal(decodedFromUrl.name, 'Raka')
assert.equal(decodeSquadInvite('bukan-kode-valid', validSlugs), null)
assert.equal(decodeSquadInvite('mlp1.!!!rusak!!!', validSlugs), null)
assert.equal(decodeSquadInvite(inviteCode.slice(0, 12), validSlugs), null, 'Kode terpotong wajib ditolak')

const roomCode = encodeSquadRoom([sampleMember, { name: 'Dina', pool: { Roam: ['angela'] }, preferredLanes: ['Roam'] }])
const decodedRoom = decodeSquadRoom(roomCode, validSlugs)
assert.equal(decodedRoom?.length, 2)
assert.equal(decodedRoom[1].name, 'Dina')
console.log(`PASS [28] Squad invite & room encode/decode round-trip + corrupt guard OK (${inviteCode.length} chars)`)

// Skenario 29: optimizeSquadAssignments (5 pemain unik + sinergi, & 3 pemain -> 2 lane terbuka)
const fiveSquad = [
  { id: 'p1', name: 'Aji', pool: { 'EXP Lane': ['yu-zhong', 'minsitthar'] }, preferredLanes: ['EXP Lane'] },
  { id: 'p2', name: 'Bima', pool: { Jungle: ['ling', 'fanny'] }, preferredLanes: ['Jungle'] },
  { id: 'p3', name: 'Citra', pool: { 'Mid Lane': ['xavier', 'lunox'] }, preferredLanes: ['Mid Lane'] },
  { id: 'p4', name: 'Dina', pool: { 'Gold Lane': ['karrie', 'brody'] }, preferredLanes: ['Gold Lane'] },
  { id: 'p5', name: 'Eko', pool: { Roam: ['tigreal', 'angela', 'khufra'] }, preferredLanes: ['Roam'] },
]
const strongSynergies = [
  { hero_id: 2, target_hero_id: 10, relation_type: 'synergy', delta_score: 6.0, source: 'manual' }, // tigreal + xavier
  { hero_id: 4, target_hero_id: 5, relation_type: 'synergy', delta_score: 3.5, source: 'manual' },  // angela + ling
]
const plan5 = optimizeSquadAssignments(fiveSquad, {
  heroesBySlug,
  heroStats: HERO_STATS,
  heroTags: HERO_TAGS,
  matchups: strongSynergies,
  rankTier: 'all',
})
assert.equal(plan5.openLanes.length, 0, '5 pemain harus mengisi seluruh 5 lane')
assert.equal(new Set(plan5.assignments.map((a) => a.member?.id)).size, 5, 'Tiap pemain harus mendapat lane unik')
assert.equal(new Set(plan5.assignments.map((a) => a.hero?.slug)).size, 5, 'Tidak boleh ada hero duplikat')
assert.ok(plan5.summary.synergyPairs >= 1, 'Optimizer harus menemukan pasangan sinergi')
const midPick = plan5.assignments.find((a) => a.lane === 'Mid Lane')?.hero?.slug
const roamPick = plan5.assignments.find((a) => a.lane === 'Roam')?.hero?.slug
assert.ok(midPick === 'xavier' && roamPick === 'tigreal', `Sinergi Tigreal+Xavier harus terpilih (got ${roamPick}+${midPick})`)

const threeSquad = fiveSquad.slice(0, 3)
const plan3 = optimizeSquadAssignments(threeSquad, {
  heroesBySlug,
  heroStats: HERO_STATS,
  heroTags: HERO_TAGS,
  matchups: strongSynergies,
  rankTier: 'all',
})
assert.equal(plan3.openLanes.length, 2, '3 pemain harus melaporkan 2 lane terbuka')
assert.equal(plan3.summary.coveredLanes, 3)
console.log(`PASS [29] optimizeSquadAssignments OK (5p: ${roamPick}+${midPick}, syn=${plan5.summary.synergyPairs} | 3p: open=${plan3.openLanes.map((l) => l.shortLabel).join(',')})`)

// Skenario 30: Presisi hero mixed (Bane variant magic vs physical, Edith override defense->Magic Power)
const V4_ITEMS = [
  ...V3_ITEMS,
  { id: 24, slug: 'oracle', name: 'Oracle', category: 'defense', tags: ['magic_def', 'sustain'], triggers: ['magic', 'regen', 'shield'], reason_template: 'Perkuat shield/regen & magic def' },
]
const baneMagic = getAdaptiveBuildAdvice({
  heroes: V3_HEROES,
  heroTags: V3_TAGS,
  items: V4_ITEMS,
  enemyPickSlugs: ['tigreal', 'khufra', 'estes', 'lunox'],
  selectedHeroSlug: 'bane',
  buildVariant: 'magic',
})
const banePhys = getAdaptiveBuildAdvice({
  heroes: V3_HEROES,
  heroTags: V3_TAGS,
  items: V4_ITEMS,
  enemyPickSlugs: ['tigreal', 'khufra', 'estes', 'lunox'],
  selectedHeroSlug: 'bane',
  buildVariant: 'physical',
})
const baneMagicItems = baneMagic.flags.flatMap((f) => f.items.map((i) => i.slug))
const banePhysItems = banePhys.flags.flatMap((f) => f.items.map((i) => i.slug))
assert.equal(baneMagic.recipient.buildVariant, 'magic')
assert.equal(baneMagic.recipient.supportsBuildVariant, true)
assert.ok(baneMagicItems.includes('glowing-wand') && !baneMagicItems.includes('sea-halberd') && !baneMagicItems.includes('malefic-roar'), `Bane magic salah: ${baneMagicItems}`)
assert.equal(banePhys.recipient.buildVariant, 'physical')
assert.ok(banePhysItems.includes('sea-halberd') && banePhysItems.includes('malefic-roar') && !banePhysItems.includes('blood-wings') && !banePhysItems.includes('divine-glaive'), `Bane physical salah: ${banePhysItems}`)

const edithAdvice = getAdaptiveBuildAdvice({
  heroes: V3_HEROES,
  heroTags: V3_TAGS,
  items: V4_ITEMS,
  enemyPickSlugs: ['miya', 'claude', 'lunox', 'xavier', 'estes'],
  selectedHeroSlug: 'edith',
})
const edithItems = edithAdvice.flags.flatMap((f) => f.items.map((i) => i.slug))
const edithMagicFirst = edithAdvice.flags.find((f) => f.id === 'magic_def')?.items.map((i) => i.slug) || []
assert.ok(edithAdvice.recipient.overrideNote?.includes('3.5 Magic Power'), 'Edith wajib menampilkan overrideNote 3.5 Magic Power')
assert.ok(edithMagicFirst.includes('oracle') && edithItems.includes('thunder-belt'), `Edith harus memprioritaskan oracle & thunder-belt: ${edithItems}`)
assert.ok(!edithItems.includes('blood-wings') && !edithItems.includes('divine-glaive') && !edithItems.includes('glowing-wand'), `Edith tidak boleh dapat item flat magic power: ${edithItems}`)
console.log(`PASS [30] Mixed precision OK (Bane magic/physical terpisah bersih | Edith override Oracle & Thunder Belt)`)

// Skenario 31: idbCache fallback aman di Node (tanpa indexedDB) & validasi kontrak snapshot
assert.equal(await idbGet('mlplus_meta_cache_v1'), null)
assert.equal(await idbSet('mlplus_meta_cache_v1', { patch: { id: '2.2.38' }, heroes: [] }), false)
assert.equal(await idbDelete('mlplus_meta_cache_v1'), false)
assert.equal(isValidMetaSnapshot(null), false)
assert.equal(isValidMetaSnapshot({ patch: { id: '2.2.38' } }), false)
assert.equal(isValidMetaSnapshot({ patch: { id: '2.2.38' }, heroes: [] }), true)
console.log(`PASS [31] idbCache Node fallback & validasi kontrak snapshot OK`)

// Skenario 32: Anti-drift kamus 23 tag antara supabase/schema.sql dan web/src/lib/scoring.js
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const schemaSql = fs.readFileSync(path.resolve(__dirname, '../../supabase/schema.sql'), 'utf-8')
const scoringSrc = fs.readFileSync(path.resolve(__dirname, '../src/lib/scoring.js'), 'utf-8')
const commentMatch = schemaSql.match(/Referensi kamus 23 tag standar[\s\S]*?-- -+/i)
assert.ok(commentMatch, 'Blok komentar kamus 23 tag di schema.sql harus ditemukan')
const schemaTags = new Set(
  commentMatch[0]
    .split('\n')
    .slice(1, -1)
    .join(' ')
    .replace(/--/g, ' ')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => /^[a-z_]+$/.test(s))
)
const EXPECTED_ACTIVE_TAGS = [
  'anti_dash', 'anti_heal', 'anti_tank', 'aoe_burst', 'aoe_cc', 'burst', 'cc', 'dash',
  'dps', 'early_bully', 'flex', 'frontliner', 'hard_cc', 'high_mobility', 'initiator',
  'late_scaler', 'poke', 'regen', 'shield', 'split_push', 'suppression', 'sustain', 'wave_clear',
]
for (const tag of EXPECTED_ACTIVE_TAGS) {
  assert.ok(scoringSrc.includes(`'${tag}'`), `Tag '${tag}' harus dipakai di scoring.js`)
  assert.ok(schemaTags.has(tag), `Tag '${tag}' hilang dari komentar kamus schema.sql`)
}
assert.equal(schemaTags.size, EXPECTED_ACTIVE_TAGS.length, `Jumlah tag schema.sql (${schemaTags.size}) != ${EXPECTED_ACTIVE_TAGS.length}`)
console.log(`PASS [32] Anti-drift kamus tag OK (${schemaTags.size}/23 cocok 1:1 antara schema.sql & scoring.js)`)

// Skenario 33: parsePostMatchText (VICTORY, noise V1CTORY, DEFEAT, durasi, skor, KDA, teks kosong/acak)
const pWin = parsePostMatchText('23:59\nVICTORY\n28 - 19\nDuration 14:32\n9/2/11', {
  headerText: 'VICTORY\n28 - 19\nDuration 14:32',
  bodyText: '9/2/11 MVP',
  lineConfidences: [92, 88],
})
assert.equal(pWin.outcome, 'win')
assert.equal(pWin.durationLabel, '14:32', 'Harus memilih Duration 14:32, bukan jam HP 23:59')
assert.equal(pWin.durationSec, 14 * 60 + 32)
assert.equal(pWin.teamScore, 28)
assert.equal(pWin.enemyScore, 19)
assert.equal(pWin.kda, '9/2/11')
assert.equal(pWin.needsReview, false)

const pFuzzyWin = parsePostMatchText('V1CTORY\n16:10\n12/4/8')
assert.equal(pFuzzyWin.outcome, 'win', 'Varian OCR V1CTORY harus terbaca win')
assert.equal(pFuzzyWin.durationLabel, '16:10')
assert.equal(pFuzzyWin.kda, '12/4/8')

const pDefeat = parsePostMatchText('DEFEAT\n15 24\nDuration 18:05\n3/7/6', { lineConfidences: [90] })
assert.equal(pDefeat.outcome, 'loss')
assert.equal(pDefeat.teamScore, 15)
assert.equal(pDefeat.enemyScore, 24)

const pNoise = parsePostMatchText('asdfghjkl 12345 ???')
assert.equal(pNoise.outcome, null)
assert.equal(pNoise.needsReview, true, 'Teks acak wajib memicu needsReview=true')
const pEmpty = parsePostMatchText('')
assert.equal(pEmpty.needsReview, true)
assert.equal(pEmpty.confidence, 0)
console.log(`PASS [33] parsePostMatchText OK (VICTORY conf=${pWin.confidence}%, V1CTORY=win, DEFEAT=loss, noise->needsReview)`)

// Skenario 34: Backward-compatibility draftHistory untuk field OCR opsional (tanpa dataURL/gambar)
const ocrNorm = normalizeHistoryEntry({
  id: 'ocr-1',
  createdAt: '2026-12-30T08:00:00Z',
  outcome: 'win',
  durationLabel: '14:32',
  scoreText: '28-19',
  kdaText: '9/2/11',
  source: 'ocr',
})
assert.equal(ocrNorm.source, 'ocr')
assert.equal(ocrNorm.durationLabel, '14:32')
assert.equal(ocrNorm.scoreText, '28-19')
assert.equal(ocrNorm.kdaText, '9/2/11')
assert.equal(normalizedLegacy.source, 'manual', 'Entry lama default source=manual')
assert.equal(normalizedLegacy.durationLabel, null)
assert.equal(normalizedLegacy.kdaText, null)
console.log(`PASS [34] draftHistory OCR optional fields backward-compat OK`)

// Skenario 35: Regression guard timingVerdict — diff absolut negatif tidak boleh diklaim "Unggul" walau deltaDiff positif
const negAbsPosDeltaStats = [
  // Tim (id 6): WR absolut 49.0..47.0, baseline sangat rendah 44.0 => delta +5.0..+3.0 (deltaDiff positif)
  { hero_id: 6, rank_tier: 'mythic', time_window: '7d', win_rate: 44.0, timeline_total_wr: 44.0, timeline_wr: makeTimeline([49.0, 48.5, 48.0, 47.5, 47.2, 47.0]) },
  // Musuh (id 10): WR absolut 51.0..52.5, baseline tinggi 54.0 => delta -3.0..-1.5 (lebih tinggi absolut!)
  { hero_id: 10, rank_tier: 'mythic', time_window: '7d', win_rate: 54.0, timeline_total_wr: 54.0, timeline_wr: makeTimeline([51.0, 51.2, 51.5, 52.0, 52.2, 52.5]) },
]
const curveNegAbs = computeTeamPowerCurve({
  heroes: HEROES,
  heroStats: negAbsPosDeltaStats,
  allyPickSlugs: ['fanny'],
  enemyPickSlugs: ['xavier'],
  rankTier: 'mythic',
  activeWindow: '7d',
})
assert.ok(curveNegAbs.points.every((p) => p.diff < 0 && p.deltaDiff > 0), 'Fixture harus punya diff < 0 & deltaDiff > 0 di semua titik')
assert.ok(!curveNegAbs.timingVerdict.includes('Tim unggul') && !curveNegAbs.timingVerdict.startsWith('Unggul'), `Verdict tidak boleh klaim Tim unggul saat garis absolut di bawah: "${curveNegAbs.timingVerdict}"`)
assert.ok(curveNegAbs.timingVerdict.includes('Musuh unggul'), `Verdict harus mencerminkan Musuh unggul absolut: "${curveNegAbs.timingVerdict}"`)
console.log(`PASS [35] timingVerdict absolut guard OK ("${curveNegAbs.timingVerdict}")`)

// Skenario 36: Kalibrasi computeDraftPrediction — selisih moderat tidak melompat ke 75%/25%
const modStats = [
  { hero_id: 1, rank_tier: 'all', time_window: '7d', win_rate: 54.0, pick_rate: 2.5, ban_rate: 10.0, sample_confidence: 0.9 },
  { hero_id: 2, rank_tier: 'all', time_window: '7d', win_rate: 53.5, pick_rate: 2.0, ban_rate: 8.0, sample_confidence: 0.9 },
  { hero_id: 10, rank_tier: 'all', time_window: '7d', win_rate: 48.0, pick_rate: 2.0, ban_rate: 2.0, sample_confidence: 0.9 },
  { hero_id: 11, rank_tier: 'all', time_window: '7d', win_rate: 48.5, pick_rate: 2.0, ban_rate: 2.0, sample_confidence: 0.9 },
]
const modPred = computeDraftPrediction({
  allyPickSlugs: ['khufra', 'tigreal'],
  enemyPickSlugs: ['xavier', 'lunox'],
  heroes: HEROES,
  heroTags: HERO_TAGS,
  heroStats: modStats,
  heroMatchups: [],
  rankTier: 'all',
  activePatch: { active_window: '7d' },
})
const scoreDiff = modPred.blueScore - modPred.redScore
assert.ok(scoreDiff > 0 && scoreDiff < 12, `Fixture harus punya selisih moderat, dapat: ${scoreDiff}`)
assert.ok(modPred.bluePct < 70 && modPred.bluePct > 50, `Selisih moderat (${scoreDiff}) tidak boleh melompat >=70%: dapat ${modPred.bluePct}%`)
console.log(`PASS [36] computeDraftPrediction kalibrasi landai OK (diff=${scoreDiff.toFixed(1)} -> ${modPred.bluePct}%/${modPred.redPct}% "${modPred.advantageLabel}")`)

// Skenario 37: skipBans mode & pickSampleDraft5v5 (5v5 tanpa duplikat)
const emptyDraft = {
  allyBans: [null, null, null, null, null],
  enemyBans: [null, null, null, null, null],
  allyPicks: [null, null, null, null, null],
  enemyPicks: [null, null, null, null, null],
}
const turnSkipBans = getNextDraftTurn(emptyDraft, 'mythic', null, true, true)
assert.equal(turnSkipBans.type, 'pick', 'skipBans=true harus langsung arahkan ke Pick')
assert.equal(turnSkipBans.phaseStepNumber, 1)
assert.equal(turnSkipBans.phaseTotalSteps, 10)
const sample5v5 = pickSampleDraft5v5({ heroes: HEROES, heroStats: HERO_STATS, rankTier: 'all', activeWindow: '7d' })
const samplePicked = [...sample5v5.allyPicks, ...sample5v5.enemyPicks].filter(Boolean)
assert.equal(samplePicked.length, 10, 'Sample draft harus mengisi 5v5 penuh (10 hero)')
assert.equal(new Set(samplePicked).size, 10, 'Sample draft tidak boleh memiliki hero duplikat')
console.log(`PASS [37] skipBans (${turnSkipBans.label} ${turnSkipBans.phaseStepNumber}/${turnSkipBans.phaseTotalSteps}) & pickSampleDraft5v5 (10 unik) OK`)

// Skenario 38: formatTagLabel ramah pemain untuk seluruh 23 kamus tag standar
for (const tag of EXPECTED_ACTIVE_TAGS) {
  assert.ok(TAG_LABELS[tag], `Label manusia hilang untuk tag '${tag}'`)
  assert.ok(!formatTagLabel(tag).includes('_'), `Label '${tag}' masih mengandung underscore`)
}
assert.equal(formatTagLabel('anti_dash'), 'Anti-Dash')
assert.equal(formatTagLabel('aoe_burst'), 'Burst Area')
console.log(`PASS [38] formatTagLabel ramah pemain OK (23/23 tag terpetakan)`)

// Skenario 39: Rekomendasi sepatu (boots) eksplisit di Adaptive Build v2
const bootsVsCc = getAdaptiveBuildAdvice({
  heroes: V3_HEROES,
  heroTags: V3_TAGS,
  items: V4_ITEMS,
  enemyPickSlugs: ['tigreal', 'khufra'],
  selectedHeroSlug: 'karrie',
})
const bootsVsPhys = getAdaptiveBuildAdvice({
  heroes: V3_HEROES,
  heroTags: V3_TAGS,
  items: V4_ITEMS,
  enemyPickSlugs: ['miya', 'claude'],
  selectedHeroSlug: 'tigreal',
})
assert.equal(bootsVsCc.boots?.slug, 'tough-boots', `Vs CC harus Tough Boots, dapat: ${bootsVsCc.boots?.slug}`)
assert.equal(bootsVsPhys.boots?.slug, 'warrior-boots', `Vs Phys DPS harus Warrior Boots, dapat: ${bootsVsPhys.boots?.slug}`)
console.log(`PASS [39] Adaptive Build boots OK (vs CC: ${bootsVsCc.boots.name} | vs Phys: ${bootsVsPhys.boots.name})`)

// Skenario 40: Penalti duplikasi lane saat targetLane='ALL'
const dupLaneHeroes = [
  { id: 201, slug: 'roam-a', name: 'Roam A', roles: ['Tank'], lanes: ['Roam'], damage_type: 'physical', power_spike: 'mid', is_active: true },
  { id: 202, slug: 'roam-b', name: 'Roam B', roles: ['Tank'], lanes: ['Roam'], damage_type: 'physical', power_spike: 'mid', is_active: true },
  { id: 203, slug: 'mid-a', name: 'Mid A', roles: ['Mage'], lanes: ['Mid Lane'], damage_type: 'magic', power_spike: 'mid', is_active: true },
  { id: 204, slug: 'gold-a', name: 'Gold A', roles: ['Marksman'], lanes: ['Gold Lane'], damage_type: 'physical', power_spike: 'late', is_active: true },
]
const dupLaneStats = dupLaneHeroes.map((h) => ({
  hero_id: h.id, rank_tier: 'all', time_window: '7d', win_rate: 51.0, pick_rate: 1.5, ban_rate: 5.0, sample_confidence: 0.9,
}))
const dupLaneRecs = getDraftRecommendations({
  heroes: dupLaneHeroes,
  heroTags: [],
  heroStats: dupLaneStats,
  heroMatchups: [],
  draft: { allyBans: [], enemyBans: [], allyPicks: ['roam-a', 'mid-a'], enemyPicks: [] },
  rankTier: 'all',
  targetLane: 'ALL',
  limit: 5,
}).recommendations
const roamBScore = dupLaneRecs.find((r) => r.hero.slug === 'roam-b').components.balance
const goldAScore = dupLaneRecs.find((r) => r.hero.slug === 'gold-a').components.balance
assert.ok(roamBScore < goldAScore, `Duplikat Roam (${roamBScore}) harus lebih rendah dari Gold Lane kosong (${goldAScore})`)
console.log(`PASS [40] Penalti duplikasi lane OK (roam-b=${roamBScore} < gold-a=${goldAScore})`)

// Skenario 41: Meta soft-cap memisahkan S+ vs S (tidak jenuh di plafon 100)
const metaSepHeroes = [
  { id: 301, slug: 's-plus', name: 'S Plus', roles: ['Assassin'], lanes: ['Jungle'], damage_type: 'physical', power_spike: 'early', is_active: true },
  { id: 302, slug: 's-tier', name: 'S Tier', roles: ['Assassin'], lanes: ['Jungle'], damage_type: 'physical', power_spike: 'early', is_active: true },
]
const metaSepStats = [
  { hero_id: 301, rank_tier: 'all', time_window: '7d', win_rate: 56.0, pick_rate: 3.5, ban_rate: 55.0, sample_confidence: 0.95 },
  { hero_id: 302, rank_tier: 'all', time_window: '7d', win_rate: 54.0, pick_rate: 2.5, ban_rate: 30.0, sample_confidence: 0.95 },
]
const metaSepRecs = getDraftRecommendations({
  heroes: metaSepHeroes,
  heroTags: [],
  heroStats: metaSepStats,
  heroMatchups: [],
  draft: { allyBans: [], enemyBans: [], allyPicks: [], enemyPicks: [] },
  rankTier: 'all',
  limit: 5,
}).recommendations
const sPlusMeta = metaSepRecs.find((r) => r.hero.slug === 's-plus').components.meta
const sTierMeta = metaSepRecs.find((r) => r.hero.slug === 's-tier').components.meta
assert.ok(sPlusMeta > sTierMeta && sPlusMeta < 96, `S+ (${sPlusMeta}) harus > S (${sTierMeta}) dan tidak jenuh di 100`)
console.log(`PASS [41] Meta soft-cap OK (S+=${sPlusMeta} > S=${sTierMeta}, tidak mentok 100)`)

// Skenario 42: Smart Ban v2 meredam Trap Pick (ban tinggi tapi WR rendah)
const banHeroes = [
  { id: 401, slug: 'trap-ban', name: 'Trap Ban', roles: ['Assassin'], lanes: ['Jungle'], damage_type: 'physical', power_spike: 'early', is_active: true },
  { id: 402, slug: 'lethal-ban', name: 'Lethal Ban', roles: ['Mage'], lanes: ['Mid Lane'], damage_type: 'magic', power_spike: 'mid', is_active: true },
]
const banStats = [
  { hero_id: 401, rank_tier: 'all', time_window: '7d', win_rate: 45.5, pick_rate: 2.0, ban_rate: 58.0, sample_confidence: 0.9 },
  { hero_id: 402, rank_tier: 'all', time_window: '7d', win_rate: 55.5, pick_rate: 2.0, ban_rate: 48.0, sample_confidence: 0.9 },
]
const smartBanV2 = getSmartBanRecommendations({
  heroes: banHeroes,
  heroMatchups: [],
  heroStats: banStats,
  draft: { allyBans: [], enemyBans: [], allyPicks: [], enemyPicks: [] },
  rankTier: 'all',
  limit: 5,
})
assert.equal(smartBanV2[0].hero.slug, 'lethal-ban', `Hero WR 55.5% harus di atas Trap Pick WR 45.5%, dapat: ${smartBanV2[0].hero.slug}`)
console.log(`PASS [42] Smart Ban v2 redam Trap Pick OK (#1 ${smartBanV2[0].hero.name} ${smartBanV2[0].score} > ${smartBanV2[1].hero.name} ${smartBanV2[1].score})`)

// Skenario 43: Anti double-counting counter — counter 3 musuh harus > counter 1 musuh
const c1 = getDraftRecommendations({
  heroes: HEROES,
  heroTags: HERO_TAGS,
  heroStats: HERO_STATS,
  heroMatchups: HERO_MATCHUPS,
  draft: { allyBans: [], enemyBans: [], allyPicks: [], enemyPicks: ['fanny'] },
  rankTier: 'all',
  limit: 12,
}).recommendations.find((r) => r.hero.slug === 'khufra').components.counter
const c3 = getDraftRecommendations({
  heroes: HEROES,
  heroTags: HERO_TAGS,
  heroStats: HERO_STATS,
  heroMatchups: HERO_MATCHUPS,
  draft: { allyBans: [], enemyBans: [], allyPicks: [], enemyPicks: ['fanny', 'ling', 'karrie'] },
  rankTier: 'all',
  limit: 12,
}).recommendations.find((r) => r.hero.slug === 'khufra').components.counter
assert.ok(c3 > c1 && c3 < 98, `Counter 3 musuh (${c3}) harus > counter 1 musuh (${c1}) dan tidak mentok 100`)
console.log(`PASS [43] Counter monotonicity OK (vs 1=${c1} < vs 3=${c3}, anti-ceiling)`)

// Skenario 44: summarizeHeroCurve (peak/weak bucket & fallback glory->mythic)
const fannySummary = summarizeHeroCurve(6, tlStats, 'glory', '7d')
assert.ok(fannySummary, 'summarizeHeroCurve harus mengembalikan data')
assert.equal(fannySummary.tier, 'mythic')
assert.equal(fannySummary.isFallbackTier, true)
assert.equal(fannySummary.peakBucket.min, 10)
assert.equal(fannySummary.weakBucket.min, 20)
assert.ok(fannySummary.summaryText.includes('Puncak') && fannySummary.summaryText.includes('Lemah'))
console.log(`PASS [44] summarizeHeroCurve OK (${fannySummary.summaryText})`)

// Skenario 45: buildLaneDuels activeWindow order-independence & timelineEdge
const duelTlStats = [
  { hero_id: 6, rank_tier: 'mythic', time_window: '30d', win_rate: 42.0, timeline_wr: makeTimeline([45, 45, 45, 45, 45, 45]) },
  { hero_id: 6, rank_tier: 'mythic', time_window: '7d', win_rate: 51.0, timeline_wr: makeTimeline([55.0, 53.5, 51.0, 49.5, 48.0, 46.5]) },
  { hero_id: 5, rank_tier: 'mythic', time_window: '7d', win_rate: 50.0, timeline_wr: makeTimeline([47.5, 49.0, 51.0, 52.5, 54.0, 55.5]) },
]
const dOrderA = buildLaneDuels({
  heroes: HEROES,
  heroTags: HERO_TAGS,
  heroStats: duelTlStats,
  matchups: [],
  allyPickSlugs: ['fanny'],
  enemyPickSlugs: ['ling'],
  rankTier: 'mythic',
  activeWindow: '7d',
}).find((d) => d.lane === 'Jungle')
const dOrderB = buildLaneDuels({
  heroes: HEROES,
  heroTags: HERO_TAGS,
  heroStats: [...duelTlStats].reverse(),
  matchups: [],
  allyPickSlugs: ['fanny'],
  enemyPickSlugs: ['ling'],
  rankTier: 'mythic',
  activeWindow: '7d',
}).find((d) => d.lane === 'Jungle')
assert.equal(dOrderA.delta, dOrderB.delta, 'buildLaneDuels tidak boleh bergantung urutan row heroStats')
assert.equal(dOrderA.timelineEdge, 'Kuat 10–14m', `Harus mendeteksi Kuat 10–14m, dapat: ${dOrderA.timelineEdge}`)
console.log(`PASS [45] buildLaneDuels activeWindow & timelineEdge OK (${dOrderA.timelineEdge}, delta=${dOrderA.delta})`)

// Skenario 46: getHeroBaseBuildAdvice (magic-boots untuk assassin, override Marcel/Edith)
const assassinBase = getHeroBaseBuildAdvice({
  hero: { id: 6, slug: 'fanny', name: 'Fanny', roles: ['Assassin'], damage_type: 'physical' },
  items: [{ slug: 'magic-boots', name: 'Magic Boots', category: 'movement', icon_url: 'https://example.com/magic-boots.png', reason_template: 'CDR' }],
})
assert.equal(assassinBase.boots.slug, 'magic-boots', 'Assassin default harus magic-boots (bukan magic-shoes)')
assert.equal(assassinBase.boots.icon_url, 'https://example.com/magic-boots.png', 'Harus mewarisi icon_url dari DB')
const edithBase = getHeroBaseBuildAdvice({
  hero: { id: 36, slug: 'edith', name: 'Edith', roles: ['Tank', 'Marksman'], damage_type: 'mixed' },
  items: V4_ITEMS,
})
assert.ok(edithBase.overrideNote?.includes('3.5 Magic Power'))
console.log(`PASS [46] getHeroBaseBuildAdvice OK (assassin=${assassinBase.boots.slug} + icon_url | Edith override OK)`)

// Skenario 47: normalizeMatchupDelta simetris (outlier stats 10.13 tidak mengalahkan manual 4.2)
const statsOutlier = normalizeMatchupDelta(10.13, 'stats')
const manualCurated = normalizeMatchupDelta(4.2, 'manual')
assert.ok(manualCurated > statsOutlier, `manual 4.2 (${manualCurated.toFixed(2)}) harus > outlier stats 10.13 (${statsOutlier.toFixed(2)})`)
assert.equal(normalizeMatchupDelta(-10.13, 'stats'), -statsOutlier, 'Normalisasi negatif stats harus simetris')
assert.equal(normalizeMatchupDelta(-4.2, 'manual'), -manualCurated, 'Normalisasi negatif manual harus simetris')
console.log(`PASS [47] normalizeMatchupDelta simetris OK (manual 4.2=${manualCurated.toFixed(2)} > stats 10.13=${statsOutlier.toFixed(2)})`)

// Skenario 48: isDeprecatedItem & getCuratedItems mengecualikan 7 removed/discarded + item jungle/roam mask lama
const deprecatedSlugs = [
  'allow-throw', 'ares-crown-removed', 'evil-hunter-removed', 'goldshine-hammer-removed',
  'greedy-crusher-removed', 'throw-forbidden', 'twilight-armor-discarded',
  'raptor-machete', 'courage-mask', 'beast-killer', 'shadow-mask',
]
for (const slug of deprecatedSlugs) {
  assert.equal(isDeprecatedItem({ slug, tags: ['anti_heal'] }), true, `${slug} wajib terdeteksi deprecated`)
}
assert.equal(LEGACY_ITEM_SLUGS.size, 15, 'LEGACY_ITEM_SLUGS harus memuat 7 removed + 8 mask/jungle lama')
const filteredCurated = getCuratedItems([
  { slug: 'ares-crown-removed', tags: ['anti_tank'] },
  { slug: 'raptor-machete', tags: ['phys_def'] },
  { slug: 'dominance-ice', tags: ['anti_heal'] },
])
assert.deepEqual(filteredCurated.map((i) => i.slug), ['dominance-ice'])
console.log(`PASS [48] isDeprecatedItem & LEGACY_ITEM_SLUGS OK (${LEGACY_ITEM_SLUGS.size} slug terkunci)`)

// Skenario 49: Offline sanity check Batch 9 SQL (moskov/melissa dps, transaksi, execute) & normalisasi laneDuels
const batch9Sql = fs.readFileSync(path.resolve(__dirname, '../../supabase/seed_curated_meta_batch9_v15.sql'), 'utf-8')
assert.ok(batch9Sql.includes('BEGIN;') && batch9Sql.includes('COMMIT;'), 'Batch 9 SQL wajib dalam transaksi')
assert.ok(batch9Sql.includes("('moskov', 'dps', 1.40)"), 'Moskov wajib mendapat tag dps:1.40')
assert.ok(batch9Sql.includes("('melissa', 'dps', 1.40)"), 'Melissa wajib mendapat tag dps:1.40')
assert.ok(!batch9Sql.includes("('diggie', 'anti_dash'"), 'Diggie tidak boleh diberi tag anti_dash')
assert.ok(!batch9Sql.includes("('zhuxin', 'sustain'"), 'Zhuxin tidak boleh diberi tag sustain')
// Cek laneDuels memakai normalizeMatchupDelta sehingga stats ekstrem tidak mengalahkan manual 4.2
const duelStatsOutlier = buildLaneDuels({
  heroes: HEROES,
  heroTags: [],
  heroStats: [],
  matchups: [{ hero_id: 6, target_hero_id: 5, relation_type: 'counter', delta_score: 10.13, source: 'stats' }],
  allyPickSlugs: ['fanny'],
  enemyPickSlugs: ['ling'],
  rankTier: 'all',
}).find((d) => d.lane === 'Jungle')
const duelManual = buildLaneDuels({
  heroes: HEROES,
  heroTags: [],
  heroStats: [],
  matchups: [{ hero_id: 6, target_hero_id: 5, relation_type: 'counter', delta_score: 4.2, source: 'manual' }],
  allyPickSlugs: ['fanny'],
  enemyPickSlugs: ['ling'],
  rankTier: 'all',
}).find((d) => d.lane === 'Jungle')
assert.ok(duelManual.delta > duelStatsOutlier.delta, `laneDuels manual (${duelManual.delta}) harus > stats outlier (${duelStatsOutlier.delta})`)
console.log(`PASS [49] Batch 9 SQL sanity & laneDuels normalization OK (manual=${duelManual.delta} > stats10=${duelStatsOutlier.delta})`)

// Skenario 50: Offline anti-drift Batch 10 SQL & paritas 15 slug LEGACY_ITEM_SLUGS (JS vs Python)
const batch10Sql = fs.readFileSync(path.resolve(__dirname, '../../supabase/seed_curated_meta_batch10_complete.sql'), 'utf-8')
assert.ok(batch10Sql.includes('BEGIN;') && batch10Sql.includes('COMMIT;'), 'Batch 10 SQL wajib dalam transaksi')
assert.ok(batch10Sql.includes('ON CONFLICT (patch_id, hero_id, target_hero_id, relation_type, source) DO UPDATE'), 'Batch 10 SQL wajib memakai ON CONFLICT idempotent')
assert.ok(batch10Sql.includes('UPDATE public.items') && batch10Sql.includes('SET is_active = false'), 'Batch 10 SQL wajib menonaktifkan item legacy tanpa DELETE')
assert.ok(!/DELETE\s+FROM\s+public\.items/i.test(batch10Sql), 'Batch 10 SQL tidak boleh menghapus baris items')

const b10Pairs = [...batch10Sql.matchAll(/^\s*\('([a-z0-9-]+)',\s*'([a-z0-9-]+)',\s*'(counter|synergy)',/gm)]
assert.ok(b10Pairs.length >= 42, `Batch 10 minimal 2 matchup/hero (dapat ${b10Pairs.length})`)
const b10KeySet = new Set()
const b10CounterSet = new Set()
for (const [, h, t, rel] of b10Pairs) {
  assert.notEqual(h, t, `Self-matchup terdeteksi: ${h}`)
  const k = `${h}|${t}|${rel}`
  assert.equal(b10KeySet.has(k), false, `Duplikat pasangan manual di Batch 10: ${k}`)
  b10KeySet.add(k)
  if (rel === 'counter') b10CounterSet.add(`${h}|${t}`)
}
for (const pair of b10CounterSet) {
  const [h, t] = pair.split('|')
  assert.equal(b10CounterSet.has(`${t}|${h}`), false, `Kontradiksi counter di Batch 10: ${h} <-> ${t}`)
}

const syncPySrc = fs.readFileSync(path.resolve(__dirname, '../../sync/sync_data.py'), 'utf-8')
const pyLegacyBlock = syncPySrc.match(/LEGACY_ITEM_SLUGS\s*=\s*frozenset\(\{([\s\S]*?)\}\)/)
assert.ok(pyLegacyBlock, 'Konstanta LEGACY_ITEM_SLUGS tidak ditemukan di sync/sync_data.py')
const pyLegacySlugs = new Set([...pyLegacyBlock[1].matchAll(/"([a-z0-9-]+)"/g)].map((m) => m[1]))
assert.equal(pyLegacySlugs.size, 15, `Python LEGACY_ITEM_SLUGS harus berisi 15 slug (dapat ${pyLegacySlugs.size})`)
assert.deepEqual([...pyLegacySlugs].sort(), [...LEGACY_ITEM_SLUGS].sort(), 'LEGACY_ITEM_SLUGS antara itemFilters.js dan sync_data.py tidak sinkron!')
for (const slug of LEGACY_ITEM_SLUGS) {
  assert.ok(batch10Sql.includes(`'${slug}'`), `Slug legacy '${slug}' hilang dari UPDATE Batch 10 SQL`)
}
console.log(`PASS [50] Batch 10 SQL (${b10Pairs.length} pasangan, 0 duplikat/kontradiksi) & paritas 15 LEGACY_ITEM_SLUGS (JS==Py==SQL) OK`)

// Skenario 51: Empirical Bayes Shrinkage berbasis pick_rate pada normalizeMatchupDelta
assert.equal(MATCHUP_PR_SHRINK_K, 0.30, 'MATCHUP_PR_SHRINK_K harus 0.30')
const rarePair = normalizeMatchupDelta(9.46, 'stats', { heroPickRate: 0.07, targetPickRate: 0.20 })
const metaPair = normalizeMatchupDelta(3.50, 'stats', { heroPickRate: 3.04, targetPickRate: 1.95 })
const nullFallback = normalizeMatchupDelta(3.50, 'stats', null)
const manualNoShrink = normalizeMatchupDelta(3.50, 'manual', { heroPickRate: 0.07, targetPickRate: 0.20 })
assert.ok(rarePair < 1.8, `Pasangan langka baxia(0.07)x diggie(0.20) raw=+9.46 harus < 1.8, dapat ${rarePair.toFixed(3)}`)
assert.ok(metaPair > 2.2, `Pasangan meta xavier(3.04)x lesley(1.95) raw=+3.50 harus > 2.2, dapat ${metaPair.toFixed(3)}`)
assert.equal(normalizeMatchupDelta(-9.46, 'stats', { heroPickRate: 0.07, targetPickRate: 0.20 }), -rarePair, 'Shrinkage harus simetris untuk nilai negatif')
assert.equal(nullFallback, normalizeMatchupDelta(3.50, 'stats'), 'Fallback pick_rate null harus shrink=1.0')
assert.equal(manualNoShrink, 3.50 * 1.15, 'source=manual tidak boleh terkena shrinkage')
console.log(`PASS [51] Empirical Bayes shrinkage OK (rare=${rarePair.toFixed(2)} < 1.8 | meta=${metaPair.toFixed(2)} > 2.2 | null=1.0)`)

// Skenario 52: Anti double-counting (tagMult=0.10 untuk manual, alasan mekanik tetap muncul)
const dcManual = getDraftRecommendations({
  heroes: HEROES,
  heroTags: [
    { hero_id: 1, tag: 'anti_dash', weight: 1.5 },
    { hero_id: 1, tag: 'cc', weight: 1.2 },
    { hero_id: 6, tag: 'dash', weight: 1.5 },
  ],
  heroStats: HERO_STATS,
  heroMatchups: [{ hero_id: 1, target_hero_id: 6, relation_type: 'counter', delta_score: 4.0, source: 'manual' }],
  draft: { allyBans: [], enemyBans: [], allyPicks: [], enemyPicks: ['fanny'] },
  rankTier: 'all',
  activeWindow: '7d',
  limit: 12,
}).recommendations.find((r) => r.hero.slug === 'khufra')
const dcNoTag = getDraftRecommendations({
  heroes: HEROES,
  heroTags: [],
  heroStats: HERO_STATS,
  heroMatchups: [{ hero_id: 1, target_hero_id: 6, relation_type: 'counter', delta_score: 4.0, source: 'manual' }],
  draft: { allyBans: [], enemyBans: [], allyPicks: [], enemyPicks: ['fanny'] },
  rankTier: 'all',
  activeWindow: '7d',
  limit: 12,
}).recommendations.find((r) => r.hero.slug === 'khufra')
// Dengan tagMult=0.10, tambahan tag di atas manual counter 4.0 harus kecil (<= 5 poin komponen counter)
const tagLift = dcManual.components.counter - dcNoTag.components.counter
assert.ok(tagLift >= 0 && tagLift <= 5.0, `Tambahan tag di atas manual harus teredam (dapat +${tagLift.toFixed(1)})`)
assert.ok(dcManual.reasons.some((t) => /Anti-dash/i.test(t)), 'Alasan mekanik Anti-dash harus tetap tampil!')
console.log(`PASS [52] Anti double-counting OK (tagLift=+${tagLift.toFixed(1)} di atas manual, alasan Anti-dash tetap tampil)`)

// Skenario 53: Blind-Pick Exposure Penalty (aktif di first_pick, 0 di last_pick)
const expMatchups = [
  { hero_id: 1, target_hero_id: 6, relation_type: 'counter', delta_score: 4.5, source: 'manual' },
  { hero_id: 8, target_hero_id: 6, relation_type: 'counter', delta_score: 4.2, source: 'manual' },
  { hero_id: 2, target_hero_id: 6, relation_type: 'counter', delta_score: 3.8, source: 'manual' },
]
const expFirst = getDraftRecommendations({
  heroes: HEROES,
  heroTags: HERO_TAGS,
  heroStats: HERO_STATS,
  heroMatchups: expMatchups,
  draft: { allyBans: [], enemyBans: [], allyPicks: [], enemyPicks: [] },
  rankTier: 'all',
  activeWindow: '7d',
  limit: 12,
}).recommendations.find((r) => r.hero.slug === 'fanny')
const expLast = getDraftRecommendations({
  heroes: HEROES,
  heroTags: HERO_TAGS,
  heroStats: HERO_STATS,
  heroMatchups: expMatchups,
  draft: { allyBans: [], enemyBans: [], allyPicks: [], enemyPicks: ['estes', 'brody', 'karrie'] },
  rankTier: 'all',
  activeWindow: '7d',
  limit: 12,
}).recommendations.find((r) => r.hero.slug === 'fanny')
assert.ok(expFirst.exposurePenalty >= 3.0 && expFirst.exposurePenalty <= 6.0, `Exposure first_pick harus 3..6, dapat ${expFirst.exposurePenalty}`)
assert.ok(expFirst.reasons.some((t) => /Rawan counter:/i.test(t)), 'Harus ada alasan Rawan counter saat penalti >= 3.0')
assert.equal(expLast.exposurePenalty, 0, 'Exposure di last_pick harus 0')
console.log(`PASS [53] Blind-Pick Exposure Penalty OK (first_pick=-${expFirst.exposurePenalty} | last_pick=0)`)

// Skenario 54: Sanity Batch 11 SQL offline & smoke adaptiveBuild.js bebas bocor lintas role/tipe
const batch11Sql = fs.readFileSync(path.resolve(__dirname, '../../supabase/seed_curated_meta_batch11_v17a.sql'), 'utf-8')
assert.ok(batch11Sql.includes('BEGIN;') && batch11Sql.includes('COMMIT;'), 'Batch 11 SQL wajib dalam transaksi')
assert.ok(batch11Sql.includes('ON CONFLICT (patch_id, hero_id, target_hero_id, relation_type, source) DO UPDATE'))
for (const pair of ["('belerick', 'lesley')", "('khufra', 'martis')", "('diggie', 'helcurt')", "('diggie', 'yin')", "('belerick', 'beatrix')"]) {
  assert.ok(batch11Sql.includes(pair), `Penghapusan konflik lama ${pair} tidak ditemukan`)
}
assert.ok(batch11Sql.includes("('lesley', 'belerick', 'counter', 3.00"))
for (const hero of ['balmond', 'martis', 'thamuz']) {
  assert.ok(batch11Sql.includes(`('${hero}', 'anti_tank'`), `${hero} wajib mendapat tag anti_tank`)
}
const b11Items = [
  ...V4_ITEMS,
  { id: 81, slug: 'flask-of-the-oasis', name: 'Flask of the Oasis', category: 'defense', tags: ['anti_burst', 'sustain'], triggers: ['burst'] },
  { id: 138, slug: 'war-axe', name: 'War Axe', category: 'attack', tags: ['sustain', 'anti_tank'], triggers: ['frontliner'] },
  { id: 101, slug: 'endless-battle', name: 'Endless Battle', category: 'attack', tags: ['sustain', 'anti_tank'], triggers: ['frontliner'] },
  { id: 142, slug: 'corrosion-scythe', name: 'Corrosion Scythe', category: 'attack', tags: ['dps', 'anti_dash'], triggers: ['dps', 'dash'] },
  { id: 143, slug: 'golden-staff', name: 'Golden Staff', category: 'attack', tags: ['dps', 'anti_tank'], triggers: ['frontliner', 'dps'] },
  { id: 103, slug: 'haas-claws', name: 'Haas Claws', category: 'attack', tags: ['sustain', 'dps'], triggers: ['dps'] },
  { id: 97, slug: 'blade-of-despair', name: 'Blade of Despair', category: 'attack', tags: ['burst'], triggers: [] },
  { id: 137, slug: 'sky-piercer', name: 'Sky Piercer', category: 'attack', tags: ['burst'], triggers: ['sustain'] },
  { id: 88, slug: 'ice-queen-wand', name: 'Ice Queen Wand', category: 'magic', tags: ['anti_dash', 'sustain'], triggers: ['dash'] },
  { id: 132, slug: 'enchanted-talisman', name: 'Enchanted Talisman', category: 'magic', tags: ['ult_cdr', 'sustain'], triggers: [] },
  { id: 87, slug: 'concentrated-energy', name: 'Concentrated Energy', category: 'magic', tags: ['sustain'], triggers: [] },
  { id: 90, slug: 'holy-crystal', name: 'Holy Crystal', category: 'magic', tags: ['burst'], triggers: [] },
]
const atkSlugs = new Set(['war-axe', 'endless-battle', 'corrosion-scythe', 'golden-staff', 'haas-claws', 'blade-of-despair', 'sky-piercer'])
const magSlugs = new Set(['ice-queen-wand', 'enchanted-talisman', 'concentrated-energy', 'holy-crystal'])
const allFlagSlugs = (adv) => adv.flags.flatMap((f) => f.items.map((i) => i.slug))
const tankAdv = getAdaptiveBuildAdvice({ heroes: HEROES, heroTags: HERO_TAGS, items: b11Items, enemyPickSlugs: ['tigreal', 'khufra', 'fanny', 'ling'], selectedHeroSlug: 'tigreal' })
const mmAdv = getAdaptiveBuildAdvice({ heroes: HEROES, heroTags: HERO_TAGS, items: b11Items, enemyPickSlugs: ['tigreal', 'khufra', 'fanny', 'ling'], selectedHeroSlug: 'brody' })
const mageAdv = getAdaptiveBuildAdvice({ heroes: HEROES, heroTags: HERO_TAGS, items: b11Items, enemyPickSlugs: ['tigreal', 'khufra', 'fanny', 'ling'], selectedHeroSlug: 'xavier' })
const supAdv = getAdaptiveBuildAdvice({ heroes: HEROES, heroTags: HERO_TAGS, items: b11Items, enemyPickSlugs: ['tigreal', 'khufra', 'fanny', 'ling'], selectedHeroSlug: 'angela' })
const ftrAdv = getAdaptiveBuildAdvice({ heroes: HEROES, heroTags: HERO_TAGS, items: b11Items, enemyPickSlugs: ['tigreal', 'khufra', 'fanny', 'ling'], selectedHeroSlug: 'yu-zhong' })
const assAdv = getAdaptiveBuildAdvice({ heroes: HEROES, heroTags: HERO_TAGS, items: b11Items, enemyPickSlugs: ['tigreal', 'khufra', 'fanny', 'ling'], selectedHeroSlug: 'fanny' })
const karAdv = getAdaptiveBuildAdvice({ heroes: HEROES, heroTags: HERO_TAGS, items: b11Items, enemyPickSlugs: ['tigreal', 'khufra', 'fanny', 'ling'], selectedHeroSlug: 'karrie' })
assert.ok(!allFlagSlugs(tankAdv).some((s) => atkSlugs.has(s) || magSlugs.has(s)), 'Tank tidak boleh dapat item attack/magic baru')
assert.ok(!allFlagSlugs(tankAdv).includes('flask-of-the-oasis'), 'Tank murni (Tigreal) tidak boleh dapat Flask of the Oasis')
assert.ok(!allFlagSlugs(supAdv).some((s) => atkSlugs.has(s) || magSlugs.has(s)), 'Support tidak boleh dapat item attack/magic baru')
assert.ok(allFlagSlugs(supAdv).includes('flask-of-the-oasis'), 'Support healer/shield (Angela) tetap harus bisa dapat Flask of the Oasis')
assert.ok(!allFlagSlugs(mmAdv).some((s) => magSlugs.has(s) || s === 'flask-of-the-oasis'), 'MM tidak boleh dapat item magic baru / Flask')
assert.ok(!allFlagSlugs(ftrAdv).some((s) => magSlugs.has(s) || s === 'flask-of-the-oasis'), 'Fighter phys tidak boleh dapat item magic baru / Flask')
assert.ok(!allFlagSlugs(assAdv).some((s) => magSlugs.has(s) || s === 'flask-of-the-oasis'), 'Assassin phys tidak boleh dapat item magic baru / Flask')
assert.ok(!allFlagSlugs(karAdv).some((s) => magSlugs.has(s) || s === 'flask-of-the-oasis'), 'Karrie (mixed/phys) tidak boleh dapat item magic baru / Flask')
assert.ok(!allFlagSlugs(mageAdv).some((s) => atkSlugs.has(s) || s === 'flask-of-the-oasis'), 'Mage tidak boleh dapat item attack baru / Flask')
console.log('PASS [54] Batch 11 SQL sanity & adaptiveBuild smoke (0 leak termasuk Flask di Tank/Support/MM/Mage/Fighter/Assassin/Karrie) OK')

// Skenario 55: buildMatchupIndex rank-stratified (manual > exact rankTier > mythic > all)
const rsMatchups = [
  { hero_id: 1, target_hero_id: 6, relation_type: 'counter', delta_score: 2.5, source: 'stats', rank_tier: 'all' },
  { hero_id: 1, target_hero_id: 6, relation_type: 'counter', delta_score: 3.8, source: 'stats', rank_tier: 'mythic' },
  { hero_id: 1, target_hero_id: 5, relation_type: 'counter', delta_score: 2.0, source: 'stats', rank_tier: 'all' },
  { hero_id: 1, target_hero_id: 5, relation_type: 'counter', delta_score: 3.1, source: 'stats', rank_tier: 'mythic' },
  { hero_id: 1, target_hero_id: 5, relation_type: 'counter', delta_score: 4.5, source: 'manual', rank_tier: 'all' },
]
const idxMyth = buildMatchupIndex(rsMatchups, { rankTier: 'mythic' })
const idxGlory = buildMatchupIndex(rsMatchups, { rankTier: 'glory' })
const idxAll = buildMatchupIndex(rsMatchups, { rankTier: 'all' })
assert.equal(idxMyth.bestByPair.get('1:6:counter').delta_score, 3.8, 'Mythic harus memilih stats mythic')
assert.equal(idxMyth.bestByPair.get('1:6:counter').rank_tier, 'mythic')
assert.equal(idxGlory.bestByPair.get('1:6:counter').rank_tier, 'mythic', 'Glory harus fallback ke mythic > all')
assert.equal(idxAll.bestByPair.get('1:6:counter').delta_score, 2.5, 'All harus memilih stats all')
assert.equal(idxMyth.bestByPair.get('1:5:counter').source, 'manual', 'Manual (rank_tier=all) harus selalu mengalahkan stats mythic')
console.log('PASS [55] buildMatchupIndex rank-stratified OK (manual > mythic > all, fallback glory->mythic)')

// Skenario 56: normalizeMatchupDelta memakai pick_rate tier 'mythic' saat membaca stats mythic & 'all' saat stats all
const tierPrStats = [
  { hero_id: 5, rank_tier: 'all', time_window: '7d', win_rate: 50, pick_rate: 0.10, ban_rate: 1 },
  { hero_id: 6, rank_tier: 'all', time_window: '7d', win_rate: 50, pick_rate: 0.10, ban_rate: 1 },
  { hero_id: 5, rank_tier: 'mythic', time_window: '7d', win_rate: 50, pick_rate: 2.50, ban_rate: 1 },
  { hero_id: 6, rank_tier: 'mythic', time_window: '7d', win_rate: 50, pick_rate: 2.50, ban_rate: 1 },
]
const duelTierAll = buildLaneDuels({
  heroes: HEROES,
  heroTags: [],
  heroStats: tierPrStats,
  matchups: [{ hero_id: 5, target_hero_id: 6, relation_type: 'counter', delta_score: 4.0, source: 'stats', rank_tier: 'all' }],
  allyPickSlugs: ['ling'],
  enemyPickSlugs: ['fanny'],
  rankTier: 'all',
  activeWindow: '7d',
}).find((d) => d.lane === 'Jungle')
const duelTierMyth = buildLaneDuels({
  heroes: HEROES,
  heroTags: [],
  heroStats: tierPrStats,
  matchups: [{ hero_id: 5, target_hero_id: 6, relation_type: 'counter', delta_score: 4.0, source: 'stats', rank_tier: 'mythic' }],
  allyPickSlugs: ['ling'],
  enemyPickSlugs: ['fanny'],
  rankTier: 'mythic',
  activeWindow: '7d',
}).find((d) => d.lane === 'Jungle')
assert.ok(duelTierMyth.delta > duelTierAll.delta, `Mythic PR tinggi (${duelTierMyth.delta}) harus lebih tajam dari All PR rendah (${duelTierAll.delta})`)
console.log(`PASS [56] Tier-matched EB shrinkage OK (mythic=${duelTierMyth.delta} > all=${duelTierAll.delta})`)

// Skenario 57 & 58: Low-Pick Stabilization (7d+15d) & window isolation (15d sebelum 7d tetap pilih 7d)
const blendStats = [
  // Sengaja taruh 15d SEBELUM 7d untuk menguji window isolation
  { hero_id: 1, rank_tier: 'all', time_window: '15d', win_rate: 60.0, pick_rate: 0.20, ban_rate: 12.0, sample_confidence: 0.30 },
  { hero_id: 1, rank_tier: 'all', time_window: '7d', win_rate: 52.0, pick_rate: 0.20, ban_rate: 20.0, sample_confidence: 0.20 },
  { hero_id: 2, rank_tier: 'all', time_window: '15d', win_rate: 60.0, pick_rate: 1.50, ban_rate: 8.0, sample_confidence: 0.65 },
  { hero_id: 2, rank_tier: 'all', time_window: '7d', win_rate: 50.0, pick_rate: 1.50, ban_rate: 9.0, sample_confidence: 0.65 },
]
const mapYoungPatch = buildEffectiveStatsMap(blendStats, 'all', '7d', {
  releaseDate: '2026-12-25',
  referenceDate: '2026-12-30T00:00:00Z',
})
const mapOldPatch = buildEffectiveStatsMap(blendStats, 'all', '7d', {
  releaseDate: '2026-12-16',
  referenceDate: '2026-12-30T00:00:00Z',
})
assert.equal(mapYoungPatch.get(1).win_rate, 52.0, 'Patch umur 5 hari tidak boleh mengaktifkan blend 15d')
assert.equal(Boolean(mapYoungPatch.get(1).isStabilized15d), false)
assert.equal(mapOldPatch.get(1).isStabilized15d, true, 'Patch umur 14 hari + pr=0.20% wajib ter-stabilisasi 15d')
assert.ok(mapOldPatch.get(1).win_rate > 52.0 && mapOldPatch.get(1).win_rate < 60.0, `WR harus ter-blend 7d+15d, dapat ${mapOldPatch.get(1).win_rate}`)
assert.equal(mapOldPatch.get(1).ban_rate, 20.0, 'ban_rate harian harus tetap responsif (tidak ikut ter-blend)')
assert.equal(mapOldPatch.get(2).win_rate, 50.0, 'Hero pr>=0.35% tidak boleh ter-blend')
assert.equal(Boolean(mapOldPatch.get(2).isStabilized15d), false)
console.log(`PASS [57] Low-pick 7d+15d blending OK (pr=0.20%: 52.0 -> ${mapOldPatch.get(1).win_rate} | pr=1.50%: 50.0 | patch 5d=off)`)
console.log('PASS [58] Window isolation OK (15d sebelum 7d tetap memilih row 7d)')

// Skenario 59: Multi-lane powerCurve memilih kurva sesuai lane hasil assignOptimalLanes + fallback timeline_wr
const flexHeroes = [
  { id: 101, slug: 'julian', name: 'Julian', roles: ['Fighter', 'Mage'], lanes: ['Jungle', 'EXP Lane'], damage_type: 'magic', power_spike: 'mid', is_active: true },
  { id: 102, slug: 'fanny', name: 'Fanny', roles: ['Assassin'], lanes: ['Jungle'], damage_type: 'physical', power_spike: 'early', is_active: true },
  { id: 103, slug: 'brody', name: 'Brody', roles: ['Marksman'], lanes: ['Gold Lane'], damage_type: 'physical', power_spike: 'early', is_active: true },
]
const flexStats = [
  {
    hero_id: 101,
    rank_tier: 'mythic',
    time_window: '7d',
    timeline_lane: 'jungle',
    timeline_total_wr: 50.0,
    timeline_wr: [{ min: 10, max: 12, wr: 54.0 }, { min: 12, max: 14, wr: 52.0 }, { min: 20, max: null, wr: 49.0 }],
    timeline_wr_by_lane: {
      jungle: { total_wr: 50.0, buckets: [{ min: 10, max: 12, wr: 54.0 }, { min: 12, max: 14, wr: 52.0 }, { min: 20, max: null, wr: 49.0 }] },
      exp: { total_wr: 47.0, buckets: [{ min: 10, max: 12, wr: 46.0 }, { min: 12, max: 14, wr: 45.5 }, { min: 20, max: null, wr: 50.0 }] },
    },
  },
  {
    hero_id: 102,
    rank_tier: 'mythic',
    time_window: '7d',
    timeline_lane: 'jungle',
    timeline_total_wr: 50.0,
    timeline_wr: [{ min: 10, max: 12, wr: 50.0 }, { min: 12, max: 14, wr: 50.0 }, { min: 20, max: null, wr: 50.0 }],
  },
  {
    hero_id: 103,
    rank_tier: 'mythic',
    time_window: '7d',
    timeline_lane: 'gold',
    timeline_total_wr: 50.0,
    timeline_wr: [{ min: 10, max: 12, wr: 50.0 }, { min: 12, max: 14, wr: 50.0 }, { min: 20, max: null, wr: 50.0 }],
  },
]
const curveJg = computeTeamPowerCurve({
  heroes: flexHeroes,
  heroStats: flexStats,
  allyPickSlugs: ['julian'],
  enemyPickSlugs: ['brody'],
  rankTier: 'mythic',
  activeWindow: '7d',
})
const curveExp = computeTeamPowerCurve({
  heroes: flexHeroes,
  heroStats: flexStats,
  allyPickSlugs: ['julian', 'fanny'], // Fanny ambil Jungle -> Julian bergeser ke EXP Lane!
  enemyPickSlugs: ['brody'],
  rankTier: 'mythic',
  activeWindow: '7d',
})
assert.ok(curveJg.points[0].allyWr === 54.0, `Julian Jungle 10-12m harus 54.0%, dapat ${curveJg.points[0].allyWr}`)
assert.ok(curveExp.points[0].allyWr < 50.0, `Julian EXP (bersama Fanny Jungle) 10-12m harus < 50.0%, dapat ${curveExp.points[0].allyWr}`)
console.log(`PASS [59] Multi-lane powerCurve OK (Julian JG 10-12m=${curveJg.points[0].allyWr}% vs Julian EXP=${curveExp.points[0].allyWr}%)`)

// Skenario 60: logit_v3 simetris (50%/50% tim identik), modelVersion & rentang realistis
const symPred = computeDraftPrediction({
  allyPickSlugs: ['khufra', 'xavier'],
  enemyPickSlugs: ['khufra', 'xavier'],
  heroes: HEROES,
  heroTags: HERO_TAGS,
  heroStats: HERO_STATS,
  heroMatchups: HERO_MATCHUPS,
  rankTier: 'all',
  activePatch: { active_window: '7d' },
})
assert.equal(symPred.modelVersion, 'logit_v3')
assert.equal(symPred.logOddsDelta, 0)
assert.equal(symPred.bluePct, 50)
assert.equal(symPred.redPct, 50)
console.log(`PASS [60] Log-Odds v3 simetris OK (model=${symPred.modelVersion}, dL=${symPred.logOddsDelta}, ${symPred.bluePct}%/${symPred.redPct}%)`)

// Skenario 61: draftAnalytics Brier Score, Log-Loss, calibrationGap & guard <10 vs >=10 sampel
const sampleMatches = Array.from({ length: 10 }, (_, idx) => ({
  id: `cal-${idx}`,
  createdAt: new Date(2026, 11, idx + 1).toISOString(),
  outcomeUpdatedAt: new Date(2026, 11, idx + 1).toISOString(),
  outcome: idx < 7 ? 'win' : 'loss',
  predictedWinPct: idx < 7 ? 65 : 35,
  allyPicks: ['khufra'],
  enemyPicks: ['fanny'],
}))
const calFew = computePersonalAnalytics(sampleMatches.slice(0, 6))
assert.equal(calFew.calibrationMetricsReady, false, 'Kurang dari 10 sampel tidak boleh mengaktifkan Brier/Log-Loss')
assert.equal(calFew.brierScore, null)
const calFull = computePersonalAnalytics(sampleMatches)
assert.equal(calFull.calibrationMetricsReady, true)
assert.ok(calFull.brierScore > 0 && calFull.brierScore < 0.25, `Prediksi bagus harus BS < 0.25, dapat ${calFull.brierScore}`)
assert.ok(calFull.logLoss > 0 && calFull.logLoss < 0.693, `Prediksi bagus harus LL < 0.693, dapat ${calFull.logLoss}`)
const highBkt = calFull.predictionBuckets.find((b) => b.id === 'high')
assert.equal(highBkt.avgPredictedPct, 65)
assert.equal(highBkt.winRate, 100)
assert.equal(highBkt.calibrationGap, 35)
console.log(`PASS [61] draftAnalytics calibration OK (BS=${calFull.brierScore}, LL=${calFull.logLoss}, gap=+${highBkt.calibrationGap}pp)`)

// Skenario 62 & 63: timeline_wr_by_lane di summarizeHeroCurve & buildLaneDuels
const sumJg = summarizeHeroCurve(101, flexStats, 'mythic', '7d', 'jungle')
const sumExp = summarizeHeroCurve(101, flexStats, 'mythic', '7d', 'exp')
assert.deepEqual(sumJg.availableLanes.sort(), ['exp', 'jungle'])
assert.equal(sumJg.selectedLane, 'jungle')
assert.equal(sumJg.peakBucket.wr, 54.0)
assert.equal(sumExp.selectedLane, 'exp')
assert.equal(sumExp.peakBucket.wr, 50.0)
console.log(`PASS [62] summarizeHeroCurve multi-lane OK (JG peak=${sumJg.peakBucket.wr}% | EXP peak=${sumExp.peakBucket.wr}%)`)

const duelFlexStats = [
  ...flexStats,
  {
    hero_id: 104,
    rank_tier: 'mythic',
    time_window: '7d',
    timeline_lane: 'exp',
    timeline_total_wr: 50.0,
    timeline_wr: [{ min: 10, max: 12, wr: 50.0 }, { min: 12, max: 14, wr: 50.0 }, { min: 20, max: null, wr: 50.0 }],
  },
]
const duelFlexHeroes = [
  ...flexHeroes,
  { id: 104, slug: 'yu-zhong', name: 'Yu Zhong', roles: ['Fighter'], lanes: ['EXP Lane'], damage_type: 'physical', power_spike: 'mid', is_active: true },
]
const duelAsJg = buildLaneDuels({
  heroes: duelFlexHeroes,
  heroTags: [],
  heroStats: duelFlexStats,
  matchups: [],
  allyPickSlugs: ['julian'],
  enemyPickSlugs: ['fanny'],
  rankTier: 'mythic',
  activeWindow: '7d',
}).find((d) => d.lane === 'Jungle')
const duelAsExp = buildLaneDuels({
  heroes: duelFlexHeroes,
  heroTags: [],
  heroStats: duelFlexStats,
  matchups: [],
  allyPickSlugs: ['julian', 'fanny'], // Julian tergeser ke EXP Lane
  enemyPickSlugs: ['yu-zhong'],
  rankTier: 'mythic',
  activeWindow: '7d',
}).find((d) => d.lane === 'EXP Lane')
assert.ok(duelAsJg.delta > duelAsExp.delta, `Duel Julian Jungle (${duelAsJg.delta}) harus memakai kurva JG lebih tinggi dari kurva EXP (${duelAsExp.delta})`)
console.log(`PASS [63] buildLaneDuels multi-lane timeline_wr_by_lane OK (JG=${duelAsJg.delta} > EXP=${duelAsExp.delta})`)

// Skenario 64: Aturan MLBB ban lintas tim — hero yg sudah di-ban musuh masih boleh di-ban tim kita (tapi tidak dobel 1 tim / tidak yg sudah di-pick)
const crossBanAllow = getSmartBanRecommendations({
  heroes: HEROES,
  heroMatchups: HERO_MATCHUPS,
  heroStats: HERO_STATS,
  draft: { allyBans: ['tigreal'], enemyBans: ['fanny'], allyPicks: ['brody'], enemyPicks: ['ling'] },
  rankTier: 'all',
  activeWindow: '7d',
  allowCrossTeamBan: true,
  limit: 12,
}).map((b) => b.hero.slug)
assert.ok(crossBanAllow.includes('fanny'), 'Hero yang sudah di-ban musuh (Fanny) harus tetap bisa di-ban tim kita')
assert.ok(!crossBanAllow.includes('tigreal'), 'Hero yang sudah di-ban tim kita sendiri tidak boleh dobel')
assert.ok(!crossBanAllow.includes('brody') && !crossBanAllow.includes('ling'), 'Hero yang sudah di-pick tidak boleh muncul di Smart Ban')
const crossBanDeny = getSmartBanRecommendations({
  heroes: HEROES,
  heroMatchups: HERO_MATCHUPS,
  heroStats: HERO_STATS,
  draft: { allyBans: [], enemyBans: ['fanny'], allyPicks: [], enemyPicks: [] },
  rankTier: 'all',
  activeWindow: '7d',
  allowCrossTeamBan: false,
  limit: 12,
}).map((b) => b.hero.slug)
assert.ok(!crossBanDeny.includes('fanny'), 'allowCrossTeamBan=false tetap harus menyembunyikan ban musuh')
console.log('PASS [64] Ban lintas tim MLBB OK (double-ban beda tim diizinkan, duplikat 1 tim & pick diblok)')

// Skenario 65: Smart Ban memakai buildEffectiveStatsMap (stabilisasi 7d+15d untuk pr < 0.35% saat umur patch >= 12 hari)
const sbStableHeroes = [
  { id: 901, slug: 'low-pick-surge', name: 'LowPick', roles: ['Mage'], lanes: ['Mid Lane'], damage_type: 'magic', power_spike: 'mid', is_active: true },
]
const sbStableStats = [
  { hero_id: 901, rank_tier: 'all', time_window: '7d', win_rate: 44.0, pick_rate: 0.2, ban_rate: 12.0, trend_delta_ban: 0, sample_confidence: 0.2 },
  { hero_id: 901, rank_tier: 'all', time_window: '15d', win_rate: 56.0, pick_rate: 0.22, ban_rate: 12.0, trend_delta_ban: 0, sample_confidence: 0.25 },
]
const sbOldPatch = getSmartBanRecommendations({
  heroes: sbStableHeroes,
  heroMatchups: [],
  heroStats: sbStableStats,
  draft: { allyBans: [], enemyBans: [], allyPicks: [], enemyPicks: [] },
  rankTier: 'all',
  activeWindow: '7d',
  releaseDate: '2020-01-01', // > 12 hari -> stabilisasi 15d aktif
})
const sbFreshPatch = getSmartBanRecommendations({
  heroes: sbStableHeroes,
  heroMatchups: [],
  heroStats: sbStableStats,
  draft: { allyBans: [], enemyBans: [], allyPicks: [], enemyPicks: [] },
  rankTier: 'all',
  activeWindow: '7d',
  releaseDate: new Date().toISOString().slice(0, 10), // 0 hari -> stabilisasi mati
})
assert.ok(sbOldPatch[0].stat.isStabilized15d === true, 'Smart Ban harus menstabilkan hero pr<0.35% saat umur patch >= 12 hari')
assert.ok(sbOldPatch[0].score > sbFreshPatch[0].score, `Skor Smart Ban pasca-stabilisasi (${sbOldPatch[0].score}) harus > skor 7d mentah rendah (${sbFreshPatch[0].score})`)
console.log(`PASS [65] Smart Ban 15d stabilization OK (old=${sbOldPatch[0].score} > fresh=${sbFreshPatch[0].score})`)

// Skenario 66: computeDraftPrediction membaca timeline_wr_by_lane sesuai lane optimal (isolasi 2v1 dengan 2nd hero stats/tags identik)
const isoHeroes = [
  ...duelFlexHeroes,
  { id: 105, slug: 'roam-neutral', name: 'RoamNeutral', roles: ['Fighter'], lanes: ['Roam'], damage_type: 'physical', power_spike: 'mid', is_active: true },
  { id: 106, slug: 'jg-neutral', name: 'JgNeutral', roles: ['Fighter'], lanes: ['Jungle'], damage_type: 'physical', power_spike: 'mid', is_active: true },
]
const neutralTl = [{ min: 10, max: 12, wr: 50.0 }, { min: 12, max: 14, wr: 50.0 }, { min: 20, max: null, wr: 50.0 }]
const isoStats = [
  ...duelFlexStats,
  { hero_id: 105, rank_tier: 'mythic', time_window: '7d', win_rate: 50.0, pick_rate: 1.0, ban_rate: 1.0, timeline_lane: 'roam', timeline_total_wr: 50.0, timeline_wr: neutralTl },
  { hero_id: 106, rank_tier: 'mythic', time_window: '7d', win_rate: 50.0, pick_rate: 1.0, ban_rate: 1.0, timeline_lane: 'jungle', timeline_total_wr: 50.0, timeline_wr: neutralTl },
]
const predAsJg = computeDraftPrediction({
  allyPickSlugs: ['julian', 'roam-neutral'], // Julian tetap di Jungle (54% peak)
  enemyPickSlugs: ['yu-zhong'],
  heroes: isoHeroes,
  heroTags: [],
  heroStats: isoStats,
  heroMatchups: [],
  rankTier: 'mythic',
  activePatch: { id: '2.2.38', active_window: '7d' },
})
const predAsExp = computeDraftPrediction({
  allyPickSlugs: ['julian', 'jg-neutral'], // Julian tergeser ke EXP Lane (50% peak)
  enemyPickSlugs: ['yu-zhong'],
  heroes: isoHeroes,
  heroTags: [],
  heroStats: isoStats,
  heroMatchups: [],
  rankTier: 'mythic',
  activePatch: { id: '2.2.38', active_window: '7d' },
})
assert.ok(Number.isFinite(predAsJg.logOddsDelta) && Number.isFinite(predAsExp.logOddsDelta))
assert.ok(predAsJg.logOddsDelta > predAsExp.logOddsDelta, `logOddsDelta JG (${predAsJg.logOddsDelta}) harus > EXP (${predAsExp.logOddsDelta})`)
console.log(`PASS [66] computeDraftPrediction multi-lane timeline_wr_by_lane OK (dL JG=${predAsJg.logOddsDelta} > EXP=${predAsExp.logOddsDelta})`)

// Skenario 67: computeGameplan mendeteksi catatan makro stale saat patch aktif berbeda dari 2.2.38
const gpCurrent = computeGameplan({
  allyPickSlugs: ['brody'],
  enemyPickSlugs: ['ling'],
  heroes: HEROES,
  heroTags: HERO_TAGS,
  activePatch: { id: '2.2.38' },
})
const gpNew = computeGameplan({
  allyPickSlugs: ['brody'],
  enemyPickSlugs: ['ling'],
  heroes: HEROES,
  heroTags: HERO_TAGS,
  activePatch: { id: '2.2.40' },
})
assert.equal(gpCurrent.isNotesStale, false)
assert.equal(gpCurrent.patchId, '2.2.38')
assert.equal(gpNew.isNotesStale, true)
assert.equal(gpNew.patchId, '2.2.40')
assert.equal(gpNew.notesPatchId, '2.2.38')
console.log(`PASS [67] computeGameplan patch staleness guard OK (active=${gpNew.patchId}, notes=${gpNew.notesPatchId}, stale=${gpNew.isNotesStale})`)

// Skenario 68: buildDraftCardModel & filename sanitizer untuk ekspor PNG 5v5
const cardHeroesBySlug = new Map(HEROES.map((h) => [h.slug, h]))
const cardModel = buildDraftCardModel({
  draft: { allyPicks: ['brody', 'tigreal', 'xavier', 'khufra', 'minsitthar'], enemyPicks: ['fanny', 'ling', 'estes', 'yu-zhong', 'lunox'] },
  heroesBySlug: cardHeroesBySlug,
  prediction: { bluePct: 57.4, redPct: 42.6, blueGrade: 'A', redGrade: 'B', advantageLabel: 'Tim Sedikit Unggul' },
  powerCurve: { ready: true, timingVerdict: 'Tim unggul 10–14m' },
  rankTier: 'mythic',
  patchId: '2.2.38',
})
assert.equal(cardModel.bluePct, 57)
assert.equal(cardModel.redPct, 43)
assert.equal(cardModel.rankLabel, 'MYTHIC')
assert.equal(cardModel.allyHeroes.length, 5)
assert.equal(cardModel.enemyHeroes.length, 5)
assert.equal(cardModel.timingVerdict, 'Tim unggul 10–14m')
assert.equal(buildDraftCardFilename({ patchId: '2.2/38', rankTier: 'glory' }), 'mlplus-draft-glory-2.238.png')
console.log(`PASS [68] draftCardExport model & filename OK (${cardModel.filename})`)

// Skenario 69: computeMetaShifts (Rising/Falling + guard sample_confidence < 0.25)
const shiftHeroes = [
  { id: 1, slug: 'up-big', name: 'UpBig', is_active: true },
  { id: 2, slug: 'down-big', name: 'DownBig', is_active: true },
  { id: 3, slug: 'tiny-noise', name: 'TinyNoise', is_active: true },
  { id: 4, slug: 'flat', name: 'Flat', is_active: true },
]
const shiftStats = new Map([
  [1, { trend_delta_ban: 6.2, trend_delta_pick: 0.4, pick_rate: 1.5, sample_confidence: 0.65 }],
  [2, { trend_delta_ban: -5.0, trend_delta_pick: -0.3, pick_rate: 1.2, sample_confidence: 0.6 }],
  [3, { trend_delta_ban: 12.0, trend_delta_pick: 0.8, pick_rate: 0.1, sample_confidence: 0.1 }], // diabaikan
  [4, { trend_delta_ban: 0.2, trend_delta_pick: 0.05, pick_rate: 1.0, sample_confidence: 0.55 }], // diabaikan (< 0.8)
])
const shifts = computeMetaShifts(shiftHeroes, shiftStats, { limit: 4 })
assert.deepEqual(shifts.rising.map((r) => r.hero.slug), ['up-big'])
assert.deepEqual(shifts.falling.map((r) => r.hero.slug), ['down-big'])
console.log(`PASS [69] computeMetaShifts OK (rising=${shifts.rising[0].hero.name} +${shifts.rising[0].score} | falling=${shifts.falling[0].hero.name} ${shifts.falling[0].score})`)

// Skenario 70: runCalibrationBacktest mengevaluasi Brier, Log-Loss, buckets & temp sweep
const btEntries = [
  { id: 'b1', predictedWinPct: 65, outcome: 'win' },
  { id: 'b2', predictedWinPct: 62, outcome: 'win' },
  { id: 'b3', predictedWinPct: 58, outcome: 'win' },
  { id: 'b4', predictedWinPct: 50, outcome: 'loss' },
  { id: 'b5', predictedWinPct: 38, outcome: 'loss' },
  { id: 'b6', predictedWinPct: 35, outcome: 'loss' },
]
const bt = runCalibrationBacktest(btEntries)
assert.equal(bt.ready, true)
assert.equal(bt.count, 6)
assert.ok(bt.baseline.brierScore >= 0 && bt.baseline.brierScore < 0.25)
assert.ok(bt.bestByLogLoss.logLoss <= bt.baseline.logLoss)
assert.equal(bt.buckets.find((b) => b.id === 'high')?.actualWrPct, 100)
assert.equal(bt.buckets.find((b) => b.id === 'low')?.actualWrPct, 0)
console.log(`PASS [70] runCalibrationBacktest OK (BS=${bt.baseline.brierScore} | LL=${bt.baseline.logLoss} -> best T=${bt.bestByLogLoss.temp})`)

console.log('\nSEMUA 70 SKENARIO (+ BONUS SMART BAN) LULUS!')
