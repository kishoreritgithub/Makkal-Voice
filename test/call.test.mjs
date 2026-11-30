// The phone-call model: outbound follow-up, inbound enquiry, citizen statements, resolution
// confirmation, working-day rules, call lifecycle and the separation of official vs citizen records.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createStore } from '../src/lib/store.js'
import { createDialog } from '../src/lib/dialog.js'
import {
  addWorkingDays, isWorkingDay, workingDaysBetween, withinReviewPeriod, eligibleOn, windowAt,
} from '../src/lib/policy.js'

const setup = () => {
  const store = createStore()
  return { store, dlg: createDialog({ store }) }
}
const texts = (t) => t.bubbles.map((b) => b.text)
const say = (dlg, text) => dlg.hear({ text, via: 'typed' })
const st = (store) => store.getState()
const grievance = (store, id) => st(store).complaints.find((c) => c.id === id)

// AI calls the citizen: generic greeting -> identity -> last-4 -> status
async function outbound(dlg, id, last4, lang) {
  dlg.startOutbound(id)
  if (lang) dlg.setLanguage(lang)
  await say(dlg, 'yes')
  return say(dlg, last4)
}

// ---------------------------------------------------------------- policy
test('working days: weekends and official holidays never count', () => {
  assert.equal(isWorkingDay('2026-11-26'), true) // Thursday
  assert.equal(isWorkingDay('2026-11-28'), false) // Saturday
  assert.equal(isWorkingDay('2026-11-29'), false) // Sunday
  assert.equal(isWorkingDay('2026-12-25'), false) // department holiday
  assert.equal(addWorkingDays('2026-11-25', 5), '2026-12-02') // skips Sat + Sun
  assert.equal(addWorkingDays('2026-12-24', 1), '2026-12-28') // skips the holiday and the weekend
  assert.equal(workingDaysBetween('2026-11-25', '2026-12-02'), 5)
})

test('review period: a grievance filed yesterday is not yet eligible for a routine status enquiry', () => {
  const { store } = setup()
  const fresh = grievance(store, 'TN-2026-07003')
  assert.equal(eligibleOn(fresh), '2026-12-02')
  assert.equal(withinReviewPeriod(fresh), true)
  assert.equal(withinReviewPeriod(grievance(store, 'TN-2026-04817')), false)
})

test('call windows: 10:15 falls in the 9-12 window', () => {
  assert.equal(windowAt('2026-11-26T10:15').id, 1)
  assert.equal(windowAt('2026-11-26T13:00').id, 2)
  assert.equal(windowAt('2026-11-26T18:30'), null)
})

// ---------------------------------------------------------------- outbound: opening and safety
test('outbound opening is generic: the grievance is not named until the person is verified', () => {
  const { dlg } = setup()
  const t = dlg.startOutbound('TN-2026-06102')
  assert.deepEqual(texts(t), [
    'Hello, this is Makkal Voice, calling about a grievance filed on the government portal.',
    'Am I speaking with the person who filed it?',
  ])
  const all = texts(t).join(' ').toLowerCase()
  assert.ok(!all.includes('pension') && !all.includes('06102'), 'nothing about the grievance before verification')
  assert.equal(t.ui.yesno, true)
})

test('outbound speaks in the language recorded on the grievance', () => {
  const { dlg } = setup()
  assert.equal(dlg.startOutbound('TN-2026-04817').lang, 'ta')
  assert.equal(dlg.startOutbound('TN-2026-03961').lang, 'hi')
  assert.equal(dlg.startOutbound('TN-2026-06102').lang, 'en')
})

test('wrong person: nothing is shared, the call ends, outcome is recorded as wrong_person', async () => {
  const { dlg } = setup()
  dlg.startOutbound('TN-2026-06102')
  const t = await say(dlg, 'no, wrong number')
  assert.deepEqual(texts(t), ["Sorry to disturb you. I can't share anything with anyone else. Goodbye."])
  assert.equal(t.listen, false)
  assert.equal(dlg.getReport().outcome, 'wrong_person')
  assert.equal(dlg.getReport().verified, false)
})

test('failed verification (two wrong last-4): refusal, nothing leaked, outcome verification_failed', async () => {
  const { dlg } = setup()
  dlg.startOutbound('TN-2026-06102')
  await say(dlg, 'yes')
  await say(dlg, '1111')
  const t = await say(dlg, '2222')
  assert.equal(texts(t)[0], "I can't share details without verification.")
  assert.equal(t.complaintId, null)
  assert.equal(dlg.getReport().outcome, 'verification_failed')
})

// ---------------------------------------------------------------- outbound: updates vs no update
test('outbound WITH an official update: says which grievance, then explains the update once', async () => {
  const { store, dlg } = setup()
  store.publishUpdate({ complaintId: 'TN-2026-06102', text: 'Pension file sent for approval', lang: 'en', assignedTo: 'po_pension' })
  const t = await outbound(dlg, 'TN-2026-06102', '6650')
  assert.deepEqual(texts(t), [
    'This is about your pension grievance, T N, 2026, 0 6 1 0 2.',
    'With the Pension Officer, Social Welfare. Last update 26 November.',
    'Latest official update, recorded 26 November: “Pension file sent for approval”',
    'Would you like to add anything for the officials, or ask me something?',
  ])
  assert.equal(dlg.getReport().updateTold, st(store).updates.at(-1).id)
  assert.ok(st(store).updates.at(-1).toldAt, 'the update is marked as told')
  // a second outbound call must not repeat it as if it were new
  const again = createDialog({ store })
  const t2 = await outbound(again, 'TN-2026-06102', '6650')
  assert.ok(texts(t2).includes('There is no new official update since 26 November.'))
  assert.ok(!texts(t2).join(' ').includes('Latest official update'))
})

test('outbound WITHOUT an official update: says so plainly, never implies one exists, nudges the officials', async () => {
  const { store, dlg } = setup()
  const before = st(store).reminders.length
  const t = await outbound(dlg, 'TN-2026-06102', '6650')
  assert.deepEqual(texts(t), [
    'This is about your pension grievance, T N, 2026, 0 6 1 0 2.',
    'Registered 15 November. Not yet given to an officer.',
    'There is no official update yet.',
    'I asked the responsible officials for an update at 10:15.',
    "I can't say when it will come.",
    'Would you like to add anything for the officials, or ask me something?',
  ])
  assert.ok(!texts(t).join(' ').includes('Latest official update'))
  const r = st(store).reminders
  assert.equal(r.length, before + 1)
  assert.equal(r.at(-1).kind, 'followup_no_update')
  assert.equal(dlg.getReport().nudged, true)
})

test('officials queue down: never claims a nudge that was not sent', async () => {
  const { store, dlg } = setup()
  store.setFlag('queueDown', true)
  const before = st(store).reminders.length
  const t = await outbound(dlg, 'TN-2026-06102', '6650')
  assert.ok(texts(t).includes("I couldn't reach the officials' queue, so no request was sent. Nothing has been asked of them yet."))
  assert.ok(!texts(t).join(' ').includes('I asked the responsible officials'))
  assert.equal(st(store).reminders.length, before)
  assert.equal(dlg.getReport().nudged, false)
})

test('official update is translated for the citizen, with the original kept', async () => {
  const { store, dlg } = setup()
  store.publishUpdate({ complaintId: 'TN-2026-04817', text: 'Work has started', lang: 'en' })
  const t = await outbound(dlg, 'TN-2026-04817', '4821') // Tamil grievance
  const upd = t.bubbles.find((b) => b.original)
  assert.ok(upd.text.includes('வேலை ஆரம்பிச்சாச்சு'))
  assert.deepEqual(upd.original, { text: 'Work has started', lang: 'en' })
})

test('records outage mid-call: honest message, nothing shown or guessed', async () => {
  const { store, dlg } = setup()
  dlg.startOutbound('TN-2026-06102')
  await say(dlg, 'yes')
  store.setFlag('backendDown', true)
  const t = await say(dlg, '6650')
  assert.deepEqual(texts(t), ["I can't get the status right now."])
  assert.equal(t.unavailable, true)
  assert.equal(t.retry, true)
})

// ---------------------------------------------------------------- citizen statements
test('citizen statement: followed up, echoed, confirmed, recorded as PENDING REVIEW and never as an official update', async () => {
  const { store, dlg } = setup()
  await outbound(dlg, 'TN-2026-06102', '6650')
  const updatesBefore = st(store).updates.length
  const statusBefore = grievance(store, 'TN-2026-06102').status
  const lastUpdateBefore = grievance(store, 'TN-2026-06102').lastUpdate

  let t = await say(dlg, 'yes')
  assert.equal(texts(t)[0], 'Please tell me what you would like to add.')
  t = await say(dlg, 'My pension has not been paid for three months')
  assert.equal(texts(t)[0], 'Can you tell me the exact place, or any detail that will help the officials?') // relevant follow-up
  t = await say(dlg, 'The money did not reach my Indian Bank account')
  assert.match(texts(t)[0], /I understood: “My pension has not been paid for three months\. The money did not reach my Indian Bank account”\./)
  assert.match(texts(t)[1], /your own statement.*It is not an official update/)
  assert.equal(texts(t)[2], 'Is that correct?')
  assert.equal(st(store).statements.length, 1, 'nothing is saved before the citizen confirms') // seed has S-1 only

  t = await say(dlg, 'yes')
  assert.equal(texts(t)[0], 'Recorded. The officials will review it.')
  const s = st(store).statements.at(-1)
  assert.equal(s.review, 'pending')
  assert.equal(s.kind, 'additional')
  assert.equal(s.complaintId, 'TN-2026-06102')
  assert.match(s.text, /three months/)
  // separation of records: it is NOT an official update and changed nothing about the grievance
  assert.equal(st(store).updates.length, updatesBefore)
  assert.equal(grievance(store, 'TN-2026-06102').status, statusBefore)
  assert.equal(grievance(store, 'TN-2026-06102').lastUpdate, lastUpdateBefore)
  assert.ok(st(store).audit.some((a) => a.action.includes('Citizen statement recorded (pending official review)')))
  assert.deepEqual(dlg.getReport().statements, [s.id])
})

test('citizen says "that is not right" twice: the statement is dropped, not recorded', async () => {
  const { store, dlg } = setup()
  await outbound(dlg, 'TN-2026-06102', '6650')
  const n = st(store).statements.length
  await say(dlg, 'yes')
  await say(dlg, 'The bank sent the money to the wrong place')
  await say(dlg, 'no more detail')
  let t = await say(dlg, 'no')
  assert.equal(texts(t)[0], 'Okay, please tell me again.')
  await say(dlg, 'The bank sent the money to the wrong branch')
  await say(dlg, 'nothing')
  t = await say(dlg, 'no')
  assert.equal(texts(t)[0], 'Okay, I have not recorded it.')
  assert.equal(st(store).statements.length, n)
})

test('a long free sentence at "anything else?" is treated as a statement - and still needs confirmation', async () => {
  const { store, dlg } = setup()
  await outbound(dlg, 'TN-2026-06102', '6650')
  const n = st(store).statements.length
  const t = await say(dlg, 'The office never answers my calls about this')
  assert.equal(texts(t)[0], 'Can you tell me the exact place, or any detail that will help the officials?')
  assert.equal(st(store).statements.length, n)
})

test('a sentence that merely CONTAINS "again" or "slow" is a statement, not a repeat/slow command', async () => {
  const { store, dlg } = setup()
  await outbound(dlg, 'TN-2026-06102', '6650')
  await say(dlg, 'yes')
  let t = await say(dlg, 'The pipe near the school gate is leaking again since two days')
  assert.equal(texts(t)[0], 'Can you tell me the exact place, or any detail that will help the officials?', 'moved on, did not repeat')
  assert.equal(t.rate, undefined)
  t = await say(dlg, 'no')
  assert.match(texts(t)[0], /leaking again since two days/)
  // same at "anything else?": a long sentence about slowness is not the "slowly" command
  const { dlg: d2 } = setup()
  await outbound(d2, 'TN-2026-06102', '6650')
  const t2 = await say(d2, 'The water flow in my street has become very slow')
  assert.equal(texts(t2)[0], 'Can you tell me the exact place, or any detail that will help the officials?')
  assert.equal(d2.getRate(), 0.9, 'slow mode was not switched on')
  // ...while the real commands still work
  assert.equal((await say(d2, 'say that again please')).rate, 0.9)
  assert.equal((await say(d2, 'slowly')).rate, 0.7)
  void store
})

test('"when will it finish?" is answered only from records: no date is promised', async () => {
  const { dlg } = setup()
  await outbound(dlg, 'TN-2026-06102', '6650')
  const t = await say(dlg, 'when will it finish?')
  assert.equal(texts(t)[0], "No date given yet. I can't promise one.")
})

test('goodbye ends the call (no further listening)', async () => {
  const { dlg } = setup()
  await outbound(dlg, 'TN-2026-06102', '6650')
  const t = await say(dlg, 'no thanks')
  assert.equal(texts(t)[0], 'Thank you for your time. Goodbye.')
  assert.equal(t.listen, false)
})

// ---------------------------------------------------------------- resolution confirmation
test('only an official can mark work complete; that does not close the grievance', () => {
  const { store } = setup()
  assert.throws(() => store.confirmResolution({ complaintId: 'TN-2026-04817' }), /Not awaiting confirmation/)
  const c = store.markComplete({ complaintId: 'TN-2026-04817', text: 'Pipe repaired', lang: 'en' })
  assert.equal(c.status, 'awaiting_confirmation')
  assert.equal(c.resolvedOn, null)
  assert.equal(c.completedOn, '2026-11-26')
})

test('citizen explicitly confirms -> resolved, end SMS is SIMULATED (never claimed delivered)', async () => {
  const { store, dlg } = setup()
  const t0 = await outbound(dlg, 'TN-2026-03961', '1177', 'en')
  assert.ok(texts(t0).includes('The officials have recorded that the work is complete, on 18 November. Their note: “Collection restored”'))
  assert.equal(texts(t0).at(-1), 'Has the issue actually been resolved?')
  assert.equal(grievance(store, 'TN-2026-03961').status, 'awaiting_confirmation', 'not closed by the official alone')

  const t = await say(dlg, 'yes')
  assert.equal(texts(t)[0], 'Thank you for confirming. I will record the grievance as resolved.')
  const g = grievance(store, 'TN-2026-03961')
  assert.equal(g.status, 'resolved')
  assert.equal(g.resolvedOn, '2026-11-26')
  const sms = st(store).sms.at(-1)
  assert.equal(sms.kind, 'end')
  assert.equal(sms.simulated, true)
  assert.match(sms.link, /^https:\/\/grievance-portal\.example\.invalid\//) // reserved TLD: can never be a real link
  assert.ok(st(store).audit.some((a) => a.action.includes('Citizen explicitly confirmed resolution')))
  assert.equal(dlg.getReport().resolution, 'confirmed')
})

test('citizen says it is NOT resolved: explanation recorded for review, grievance stays open', async () => {
  const { store, dlg } = setup()
  await outbound(dlg, 'TN-2026-03961', '1177', 'en')
  let t = await say(dlg, 'no')
  assert.match(texts(t)[0], /^I'm sorry to hear that\. Please tell me what is still not resolved\./)
  t = await say(dlg, 'The garbage is still piling up near the school gate')
  assert.match(texts(t)[0], /piling up near the school gate/)
  t = await say(dlg, 'yes')
  assert.equal(texts(t)[0], 'Recorded. The grievance stays open for the officials to review.')
  const s = st(store).statements.at(-1)
  assert.equal(s.kind, 'unresolved')
  assert.equal(s.review, 'pending')
  const g = grievance(store, 'TN-2026-03961')
  assert.equal(g.status, 'awaiting_confirmation')
  assert.equal(g.resolvedOn, null)
  assert.ok(st(store).audit.some((a) => a.action.includes('NOT resolved')))
  assert.equal(dlg.getReport().resolution, 'unresolved')
})

test('ambiguous answers: left awaiting confirmation, never closed', async () => {
  const { store, dlg } = setup()
  await outbound(dlg, 'TN-2026-03961', '1177', 'en')
  await say(dlg, 'maybe')
  await say(dlg, 'hmm')
  const t = await say(dlg, 'dunno')
  assert.equal(texts(t)[0], "I'll leave it open for now. The officials will follow up.")
  assert.equal(grievance(store, 'TN-2026-03961').status, 'awaiting_confirmation')
  assert.equal(dlg.getReport().resolution, 'ambiguous')
})

test('resolution confirmation also works in Hindi (the grievance language) with the note translated', async () => {
  const { dlg } = setup()
  const t = await outbound(dlg, 'TN-2026-03961', '1177')
  const note = t.bubbles.find((b) => b.original)
  assert.ok(note.text.includes('कचरा उठाने का काम फिर शुरू हो गया है'))
  assert.equal(texts(t).at(-1), 'क्या समस्या सच में हल हो गई है?')
})

// ---------------------------------------------------------------- inbound
test('inbound inside the review period: says when a status enquiry becomes eligible, still takes input, no nudge', async () => {
  const { store, dlg } = setup()
  const reminders = st(store).reminders.length
  dlg.start('en')
  await say(dlg, 'TN 2026 07003')
  await say(dlg, 'yes')
  const t = await say(dlg, '7003')
  assert.deepEqual(texts(t), [
    'Your grievance is still within its review period. A routine status enquiry becomes possible on 2 December.',
    'You can still tell me anything you would like to add, and I will record it for the officials.',
    'Would you like to add anything for the officials, or ask me something?',
  ])
  assert.equal(st(store).reminders.length, reminders, 'no nudge during the review period')
  // ...and they can still add information during this early period
  let t2 = await say(dlg, 'yes')
  assert.equal(texts(t2)[0], 'Please tell me what you would like to add.')
})

test('inbound after the review period with no official update: says so and nudges the officials', async () => {
  const { store, dlg } = setup()
  dlg.start('en')
  await say(dlg, 'TN 2026 04817')
  await say(dlg, 'yes')
  const t = await say(dlg, '4821')
  assert.deepEqual(texts(t).slice(0, 4), [
    'With the Assistant Engineer, Water Supply. Last update 2 November.',
    'There is no official update yet.',
    'I asked the responsible officials for an update at 10:15.',
    "I can't say when it will come.",
  ])
  assert.equal(st(store).reminders.at(-1).complaintId, 'TN-2026-04817')
})

test('inbound shares the latest official update when there is one', async () => {
  const { store, dlg } = setup()
  store.publishUpdate({ complaintId: 'TN-2026-04817', text: 'Material has been ordered', lang: 'en' })
  dlg.start('en')
  await say(dlg, 'TN 2026 04817')
  await say(dlg, 'yes')
  const t = await say(dlg, '4821')
  assert.ok(texts(t).includes('Latest official update, recorded 26 November: “Material has been ordered”'))
})

test('closed grievance: says it was confirmed resolved, does not reopen or nudge', async () => {
  const { store, dlg } = setup()
  store.markComplete({ complaintId: 'TN-2026-04817', text: 'Pipe repaired', lang: 'en' })
  store.confirmResolution({ complaintId: 'TN-2026-04817' })
  dlg.start('en')
  await say(dlg, 'TN 2026 04817')
  await say(dlg, 'yes')
  const t = await say(dlg, '4821')
  assert.equal(texts(t)[0], 'This grievance was confirmed resolved on 26 November.')
})

// ---------------------------------------------------------------- store: lifecycle + audit
test('official actions: update clears nudges, are audited, and carry the official as actor', () => {
  const { store } = setup()
  store.addReminder({ complaintId: 'TN-2026-04817', lang: 'ta', question: 'q', kind: 'overdue' })
  store.publishUpdate({ complaintId: 'TN-2026-04817', text: 'Work has started', lang: 'en', by: 'Demo Officer' })
  assert.ok(st(store).reminders.filter((r) => r.complaintId === 'TN-2026-04817').every((r) => r.answered))
  const a = st(store).audit.at(-1)
  assert.equal(a.actor, 'official:Demo Officer')
  assert.match(a.action, /Official update published/)
})

test('call attempts: no-answer retries in the next window, then escalates after all three windows', () => {
  const { store } = setup()
  const noAnswer = () => {
    const c = store.startCall({ complaintId: 'TN-2026-04817', direction: 'outbound', lang: 'ta' })
    store.endCall(c.id, { outcome: 'no_answer', durationS: 20, transcript: [] })
    return grievance(store, 'TN-2026-04817').followUp
  }
  let f = noAnswer()
  assert.deepEqual([f.state, f.attempts, f.windowId], ['retry', 1, 2])
  f = noAnswer()
  assert.deepEqual([f.state, f.attempts, f.windowId], ['retry', 2, 3])
  f = noAnswer()
  assert.deepEqual([f.state, f.attempts], ['exhausted', 3])
  assert.ok(st(store).audit.some((a) => a.action.includes('escalated to an official')))
})

test('completed call closes the follow-up; wrong person / failed verification need attention', () => {
  const { store } = setup()
  const run = (id, outcome) => {
    const c = store.startCall({ complaintId: id, direction: 'outbound', lang: 'ta' })
    store.endCall(c.id, { outcome, durationS: 60, transcript: [{ role: 'bot', text: 'x', lang: 'en' }], summary: 's' })
    return grievance(store, id).followUp.state
  }
  assert.equal(run('TN-2026-04817', 'completed'), 'done')
  assert.equal(run('TN-2026-05230', 'wrong_person'), 'needs_attention')
  assert.equal(st(store).calls.at(-1).transcript.length, 1)
})

test('scheduling a follow-up starts the workflow with a SIMULATED start SMS (once)', () => {
  const { store } = setup()
  store.scheduleFollowUp({ complaintId: 'TN-2026-06102', date: '2026-11-27', windowId: 2 })
  store.scheduleFollowUp({ complaintId: 'TN-2026-06102', date: '2026-11-30', windowId: 1 })
  const sms = st(store).sms.filter((m) => m.complaintId === 'TN-2026-06102')
  assert.equal(sms.length, 1)
  assert.equal(sms[0].kind, 'start')
  assert.equal(sms[0].simulated, true)
  assert.deepEqual(grievance(store, 'TN-2026-06102').followUp, { date: '2026-11-30', windowId: 1, state: 'scheduled', attempts: 0 })
})

test('reviewing a citizen statement marks it reviewed and audits who did it', () => {
  const { store } = setup()
  store.reviewStatement({ id: 'S-1', by: 'Demo Officer', note: 'Sent to JE' })
  const s = st(store).statements.find((x) => x.id === 'S-1')
  assert.equal(s.review, 'reviewed')
  assert.equal(s.reviewedBy, 'Demo Officer')
  assert.equal(st(store).audit.at(-1).actor, 'official:Demo Officer')
})
