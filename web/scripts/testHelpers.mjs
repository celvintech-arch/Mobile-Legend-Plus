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

console.log('PASS testHelpers: curveGeometry, matchupUtils, ocrParser, draftSimulator & draftHistory OK!')
