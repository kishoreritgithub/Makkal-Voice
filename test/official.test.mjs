import test from 'node:test'
import assert from 'node:assert/strict'
import { parseOfficialCommand as p } from '../src/lib/officialVoice.js'
import { buildSummary, outcomeOf } from '../src/lib/callSummary.js'

test('official voice: find, filter, call, schedule, dictate', () => {
  assert.deepEqual(p('Find grievance 04817'), { type: 'find', id: 'TN-2026-04817' })
  assert.deepEqual(p('find grievance zero four eight one seven'), { type: 'find', id: 'TN-2026-04817' })
  assert.deepEqual(p('open complaint TN 2026 05230'), { type: 'find', id: 'TN-2026-05230' })
  assert.deepEqual(p('Show me overdue complaints'), { type: 'filter', filter: 'overdue' })
  assert.deepEqual(p('show complaints awaiting confirmation'), { type: 'filter', filter: 'confirm' })
  assert.deepEqual(p('which ones need review'), { type: 'filter', filter: 'review' })
  assert.deepEqual(p('follow-ups due today'), { type: 'filter', filter: 'due' })
  assert.deepEqual(p('show all'), { type: 'filter', filter: 'all' })
  assert.deepEqual(p('Start a follow-up call for 04817'), { type: 'call', id: 'TN-2026-04817' })
  assert.deepEqual(p('start the call'), { type: 'call', id: null })
  assert.deepEqual(p('Schedule another follow-up tomorrow'), { type: 'schedule', id: null, when: 'tomorrow' })
  assert.deepEqual(p('schedule a follow-up call for 05230 next week'), { type: 'schedule', id: 'TN-2026-05230', when: 'next_week' })
  assert.deepEqual(p('dictate a note'), { type: 'dictate' })
})

test('official voice: confirm / cancel only when it is the whole utterance; garbage is unknown, never an action', () => {
  assert.deepEqual(p('confirm'), { type: 'confirm' })
  assert.deepEqual(p('yes go ahead'), { type: 'confirm' })
  assert.deepEqual(p('cancel'), { type: 'cancel' })
  assert.deepEqual(p('no'), { type: 'cancel' })
  assert.deepEqual(p('the weather is nice today'), { type: 'unknown' })
  assert.deepEqual(p('close the grievance 04817'), { type: 'find', id: 'TN-2026-04817' }) // opens it - never closes anything
  assert.deepEqual(p(''), { type: 'none' })
})

test('call summary comes from recorded facts only', () => {
  const report = {
    lang: 'ta', identity: 'yes', verified: true, updateTold: 'U-21', noUpdateTold: false, nudged: false,
    reviewPeriodTold: false, statements: ['S-22'], resolution: null, outcome: null,
  }
  assert.equal(outcomeOf(report), 'completed')
  const s = buildSummary({ direction: 'outbound', durationS: 95, report, outcome: 'completed' })
  assert.equal(
    s,
    'Outbound follow-up call, 1 min 35 s, Tamil. Identity verified. Explained official update U-21. 1 citizen statement recorded (S-22), pending official review.',
  )
  // hanging up before anything was said is "ended early", not "completed"
  assert.equal(outcomeOf({ ...report, updateTold: null, statements: [] }), 'dropped')
  assert.equal(outcomeOf({ ...report, outcome: 'wrong_person' }), 'wrong_person')
  const w = buildSummary({ direction: 'outbound', durationS: 10, report: { ...report, identity: 'no', verified: false, updateTold: null, statements: [] }, outcome: 'wrong_person' })
  assert.match(w, /Wrong person answered; nothing about the grievance was shared\./)
  assert.match(buildSummary({ direction: 'outbound', durationS: 0, report, outcome: 'no_answer' }), /did not answer\.$/)
})
