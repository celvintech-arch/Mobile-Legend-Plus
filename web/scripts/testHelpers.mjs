/**
 * Unit test fokus untuk helper baru & perbaikan regresi hasil audit:
 * curveGeometry, matchupUtils, ocrParser (phone clock + dedup), dan draftSimulator (ban phase total).
 */
import assert from 'node:assert/strict'
import { buildCurveGeometry } from '../src/lib/curveGeometry.js'
import { dedupMatchupsByOther, getInitials } from '../src/lib/matchupUtils.js'
import { parsePostMatchText } from '../src/lib/ocrParser.js'
import { getNextDraftTurn } from '../src/lib/draftSimulator.js'
import { applyDraftOutcomePatch } from '../src/lib/draftHistory.js'
import { computeGameplan } from '../src/lib/gameplan.js'
import { addLineupPreset, removeLineupPreset } from '../src/lib/lineupPresets.js'
import { runCalibrationBacktest } from '../src/lib/calibration.js'
import { detectHeroFromText } from '../src/lib/ocrParser.js'
import { buildLaneDuels } from '../src/lib/laneDuels.js'

// 1. curveGeometry
const geo = buildCurveGeometry([[48, 50, 54], [52, 49, 47]], { pointCount: 3 })
assert.ok(geo && geo.polylines.length === 2)
assert.equal(geo.showMid, true)
assert.equal(buildCurveGeometry([[50]], { pointCount: 1 }), null)

// 2. matchupUtils
assert.equal(getInitials('Yu Zhong'), 'YZ')
assert.equal(getInitials('Fanny'), 'FA')
const deduped = dedupMatchupsByOther(
  [
    { hero_id: 1, target_hero_id: 2, source: 'stats', rank_tier: 'all', delta_score: 9.0 },
    { hero_id: 1, target_hero_id: 2, source: 'manual', rank_tier: 'all', delta_score: 3.5 },
  ],
  (m) => m.target_hero_id,
  'mythic'
)
assert.equal(deduped.length, 1)
assert.equal(deduped[0].source, 'manual')

// 3. ocrParser phone clock penalty vs duration
const parsedClock = parsePostMatchText('', {
  headerText: '22:15\nVICTORY\nDuration 12:34',
  bodyText: '28 19\n7/2/10',
})
assert.equal(parsedClock.outcome, 'win')
assert.equal(parsedClock.durationLabel, '12:34')

// 4. draftSimulator phaseTotalSteps during ban phase
const emptyDraft = {
  allyBans: [null, null, null, null, null],
  enemyBans: [null, null, null, null, null],
  allyPicks: [null, null, null, null, null],
  enemyPicks: [null, null, null, null, null],
}
const turn = getNextDraftTurn(emptyDraft, 'mythic', 'ranked', true, false)
assert.equal(turn.type, 'ban')
assert.equal(turn.phaseTotalSteps, 10, `phaseTotalSteps ban harus 10, dapat ${turn.phaseTotalSteps}`)

// 5. applyDraftOutcomePatch cannot overwrite id
const patched = applyDraftOutcomePatch(
  [{ id: 'draft-1', createdAt: '2026-12-30T00:00:00.000Z', outcome: null, allyPicks: [], enemyPicks: [] }],
  'draft-1',
  { id: 'hacked', outcome: 'win' }
)
assert.equal(patched[0].id, 'draft-1')
assert.equal(patched[0].outcome, 'win')

// 6. gameplan dynamic DB patch notes
const dynamicGp = computeGameplan({
  allyPickSlugs: ['khufra'],
  enemyPickSlugs: ['fanny'],
  heroes: [
    { id: 1, slug: 'khufra', name: 'Khufra', roles: ['Tank'], lanes: ['Roam'], damage_type: 'physical', power_spike: 'mid' },
    { id: 2, slug: 'fanny', name: 'Fanny', roles: ['Assassin'], lanes: ['Jungle'], damage_type: 'physical', power_spike: 'early' },
  ],
  heroTags: [],
  activePatch: { id: '2.2.99', gameplan_notes: ['Catatan patch terbaru dari DB'] },
})
assert.equal(dynamicGp.isNotesStale, false)
assert.equal(dynamicGp.notesPatchId, '2.2.99')
assert.equal(dynamicGp.patchNotes[0], 'Catatan patch terbaru dari DB')

// 7. lineupPresets CRUD
const pList = addLineupPreset([], 'Trio Mid', ['tigreal', 'xavier', 'fanny'])
assert.equal(pList.length, 1)
assert.equal(pList[0].allyPicks.length, 5)
const pListDedup = addLineupPreset(pList, 'trio mid', ['khufra', 'lunox'])
assert.equal(pListDedup.length, 1)
assert.equal(pListDedup[0].allyPicks[0], 'khufra')
assert.equal(removeLineupPreset(pListDedup, pListDedup[0].id).length, 0)

// 8. calibration helper shared math
const cal = runCalibrationBacktest([
  { id: '1', outcome: 'win', predictedWinPct: 68 },
  { id: '2', outcome: 'loss', predictedWinPct: 35 },
])
assert.equal(cal.ready, true)
assert.equal(cal.count, 2)

// 9. detectHeroFromText (longest match & aliases)
const detHeroes = [
  { slug: 'yu-zhong', name: 'Yu Zhong', aliases: ['yz'] },
  { slug: 'fanny', name: 'Fanny', aliases: [] },
]
assert.equal(detectHeroFromText('MVP Yu Zhong 8/1/7', detHeroes), 'yu-zhong')
assert.equal(detectHeroFromText('Victory random text', detHeroes), null)

// 10. laneDuels manual laneOverrides swaps heroes cleanly
const ovDuels = buildLaneDuels({
  heroes: [
    { id: 1, slug: 'julian', name: 'Julian', roles: ['Fighter'], lanes: ['Jungle', 'EXP Lane'], damage_type: 'magic', power_spike: 'mid' },
    { id: 2, slug: 'khufra', name: 'Khufra', roles: ['Tank'], lanes: ['Roam'], damage_type: 'physical', power_spike: 'mid' },
  ],
  allyPickSlugs: ['julian', 'khufra'],
  enemyPickSlugs: [],
  laneOverrides: { ally: { 'EXP Lane': 'julian' } },
})
const expDuel = ovDuels.find((d) => d.lane === 'EXP Lane')
assert.equal(expDuel.ally?.slug, 'julian')

console.log('PASS testHelpers: semua 10 skenario helper & fitur baru OK!')
