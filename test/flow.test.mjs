import test from 'node:test'
import assert from 'node:assert/strict'
import { createStore } from '../src/lib/store.js'
import { createDialog } from '../src/lib/dialog.js'
import { extractDigits, parseComplaintId } from '../src/lib/digits.js'
import { yesNo, detectLanguage, langCommand } from '../src/lib/intents.js'
import { lex } from '../src/lib/i18n.js'

const setup = () => {
  const store = createStore()
  const dlg = createDialog({ store })
  return { store, dlg }
}
const texts = (turn) => turn.bubbles.map((b) => b.text)
const joined = (turn) => texts(turn).join(' | ')
const say = (dlg, text, via = 'typed') => dlg.hear({ text, via })

async function login(dlg, id, last4, lang = 'en') {
  dlg.start(lang)
  await say(dlg, `TN 2026 ${id}`)
  await say(dlg, 'yes')
  return say(dlg, last4)
}

test('digits: any language, double/triple, native script', () => {
  assert.equal(extractDigits('TN 2026 04817'), '202604817')
  assert.equal(extractDigits('naalu ettu'), '48')
  assert.equal(extractDigits('char'), '4')
  assert.equal(extractDigits('double zero'), '00')
  assert.equal(extractDigits('triple five'), '555')
  assert.equal(extractDigits('நான்கு எட்டு'), '48')
  assert.equal(extractDigits('चार आठ'), '48')
  assert.equal(extractDigits('tn2026-04817'), '202604817')
  assert.equal(parseComplaintId('202604817'), 'TN-2026-04817')
  assert.equal(parseComplaintId('123'), null)
})

test('yes / no across accents and languages', () => {
  for (const w of ['aama', 'seri', 'haan', 'ji', 'ok', 'yes', 'ஆமா', 'हाँ']) assert.equal(yesNo(w), 'yes', w)
  for (const w of ['illa', 'venaam', 'nahi', 'no', 'இல்ல', 'नहीं']) assert.equal(yesNo(w), 'no', w)
  assert.equal(yesNo('nahi ji'), 'no') // weak "ji" must not flip a clear no
  assert.equal(yesNo('blah'), null)
})

test('language detection and explicit switch commands', () => {
  assert.equal(detectLanguage('status enna aachu'), 'ta')
  assert.equal(detectLanguage('mera complaint status kya hai'), 'hi')
  assert.equal(detectLanguage('what is the status of my complaint'), 'en')
  assert.equal(detectLanguage('04817'), null)
  assert.equal(detectLanguage('yes'), null)
  assert.equal(langCommand('Tamil-la pesunga'), 'ta')
  assert.equal(langCommand('English please'), 'en')
  assert.equal(langCommand('हिंदी में बोलिए'), 'hi')
  assert.equal(langCommand('my complaint is about the tamil nadu water board and the pipes are broken'), null)
})

test('greeting: Tamil line, then Hindi + English invitations', () => {
  const { dlg } = setup()
  const t = dlg.start()
  assert.equal(t.bubbles[0].text, 'வணக்கம்! உங்க complaint number சொல்லுங்க.')
  assert.deepEqual(t.speak.map((s) => s.lang), ['ta', 'hi', 'en'])
  assert.match(t.bubbles[1].text, /Hindi mein bhi bol sakte hain\. English is fine too\./)
  assert.equal(t.ui.expect, 'digits')
})

test('records unreachable after verification: nothing is shown or invented', async () => {
  const { store, dlg } = setup()
  await login(dlg, '04817', '4821')
  store.setFlag('backendDown', true)
  const t = await say(dlg, "what's the status?")
  assert.deepEqual(texts(t), ["I can't get the status right now."])
  assert.equal(t.unavailable, true)
  assert.equal(t.complaintId, null, 'the card must not keep showing a status we can no longer confirm')
  assert.equal(t.retry, true)
  assert.ok(!/nudged|resolved|update/i.test(texts(t).join(' ')))
})

test('"pending" is its own thing: policy helper', async () => {
  const { isUpdatePending } = await import('../src/lib/policy.js')
  const base = { status: 'in_progress', filed: '2026-10-12', lastUpdate: '2026-11-02' }
  assert.equal(isUpdatePending(base), true) // 24 days
  assert.equal(isUpdatePending({ ...base, lastUpdate: '2026-11-20' }), false) // 6 days
  assert.equal(isUpdatePending({ ...base, lastUpdate: '2026-11-19' }), false) // exactly 7 days is not "over"
  assert.equal(isUpdatePending({ ...base, lastUpdate: '2026-11-18' }), true) // 8 days
  assert.equal(isUpdatePending({ ...base, status: 'resolved' }), false)
  assert.equal(isUpdatePending({ status: 'received', filed: '2026-11-15', lastUpdate: null }), true)
  assert.equal(isUpdatePending(null), false)
})

test('two wrong last-4 answers: refusal, nothing leaked, can start again', async () => {
  const { dlg } = setup()
  dlg.start('en')
  await say(dlg, 'TN 2026 04817')
  await say(dlg, 'yes')
  let t = await say(dlg, '1111')
  assert.equal(texts(t)[0], "That doesn't match. Please say it again.")
  t = await say(dlg, '2222')
  assert.equal(texts(t)[0], "I can't share details without verification.")
  assert.equal(t.complaintId, null)
  assert.equal(t.ui.restart, true)
  t = await say(dlg, 'hello')
  assert.match(texts(t).join(' '), /start again/i)
})

test('no ID: mobile route -> OTP 1234 -> pick -> status', async () => {
  const { dlg } = setup()
  dlg.start('en')
  await say(dlg, 'TN 2026 99999')
  let t = await say(dlg, 'yes')
  assert.match(texts(t)[0], /I can't find that number\. Say your registered mobile number\./)
  t = await say(dlg, '9840004821')
  assert.equal(t.ui.demoOtp, '1234')
  t = await say(dlg, 'one two three four')
  assert.equal(texts(t)[0], 'You have two: water, 12 October; street light, 3 November. Which one?')
  assert.equal(t.ui.choices.length, 2)
  t = await say(dlg, 'the street light one')
  assert.match(texts(t)[0], /Junior Engineer, Street Lighting/)
})

test('mobile route: wrong OTP twice locks', async () => {
  const { dlg } = setup()
  dlg.start('en')
  await say(dlg, 'TN 2026 99999')
  await say(dlg, 'yes')
  await say(dlg, '9840004821')
  await say(dlg, '1111')
  const t = await say(dlg, '2222')
  assert.equal(texts(t)[0], "I can't share details without verification.")
})

test('misheard ID: say again, then three digits at a time, then keypad; never a dead end', async () => {
  const { dlg } = setup()
  dlg.start('en')
  let t = await say(dlg, '')
  assert.equal(texts(t)[0], "I didn't catch that. Please say it again.")
  assert.equal(texts(t)[1], 'Three digits at a time. First three?')
  assert.equal(t.ui.keypad, false)
  t = await say(dlg, 'banana')
  assert.equal(texts(t)[0], "I didn't catch that. Please say it again.")
  assert.equal(t.ui.keypad, true, 'second failure shows the keypad')
  // chunked entry still works: 202 604 817
  t = await say(dlg, '202')
  assert.equal(texts(t)[0], 'Next three?')
  t = await say(dlg, '604')
  assert.equal(texts(t)[0], 'Last three?')
  t = await say(dlg, '817')
  assert.equal(texts(t)[0], 'T N, 2026, 0 4 8 1 7. Correct?')
  // keypad submit
  const t2 = await dlg.hear({ text: '202604817', via: 'keypad' })
  assert.ok(t2.bubbles.length)
})

test('misheard yes/no: re-asks, then shows Yes/No buttons', async () => {
  const { dlg } = setup()
  dlg.start('en')
  await say(dlg, 'TN 2026 04817')
  let t = await say(dlg, 'mumble')
  assert.equal(texts(t)[0], "I didn't catch that. Please say it again.")
  t = await say(dlg, 'mumble')
  assert.equal(t.ui.yesno, true)
  assert.match(texts(t).join(' '), /use the buttons/i)
})

test('silence: re-ask once, shorter; then "Tap the mic when ready."', () => {
  const { dlg } = setup()
  dlg.start('en')
  let t = dlg.silence()
  assert.equal(texts(t)[0], 'Complaint number, please.')
  assert.equal(t.listen, true)
  t = dlg.silence()
  assert.equal(texts(t)[0], 'Tap the mic when ready.')
  assert.equal(t.listen, false)
})

test('backend error: honest message, no guess, retry works once it is back', async () => {
  const { store, dlg } = setup()
  dlg.start('en')
  await say(dlg, 'TN 2026 04817')
  store.setFlag('backendDown', true)
  let t = await say(dlg, 'yes')
  assert.deepEqual(texts(t), ["I can't get the status right now."])
  assert.equal(t.retry, true)
  store.setFlag('backendDown', false)
  t = await dlg.retry()
  assert.equal(texts(t)[0], 'Say the last four digits of your registered mobile.')
})

test('unclear intent offers Status / nudge / something else (spoken + buttons)', async () => {
  const { dlg } = setup()
  await login(dlg, '04817', '4821')
  let t = await say(dlg, 'banana pancakes')
  assert.equal(texts(t)[0], 'Status, nudge, or something else?')
  assert.deepEqual(t.ui.choices.map((c) => c.id), ['status', 'remind', 'other'])
  t = await dlg.choose('status')
  assert.match(texts(t)[0], /Assistant Engineer/)
})

test('language: instant on command, after two turns otherwise (never on one)', async () => {
  const { dlg } = setup()
  dlg.start()
  await say(dlg, 'TN 2026 04817 aama') // Tamil, fine
  assert.equal(dlg.state.lang, 'ta')
  await say(dlg, 'ok') // neutral: carries no language signal
  await say(dlg, 'mera number char aath do ek')
  assert.equal(dlg.state.lang, 'ta', 'one Hindi turn is not enough')
  await say(dlg, 'mera complaint kya hai')
  assert.equal(dlg.state.lang, 'hi', 'second Hindi turn switches')
  const t = await say(dlg, 'English please')
  assert.equal(dlg.state.lang, 'en')
  assert.match(texts(t)[0], /English/)
})

test('repeat / slowly work any time', async () => {
  const { dlg } = setup()
  dlg.start('en')
  await say(dlg, 'TN 2026 04817')
  let t = await say(dlg, 'repeat')
  assert.equal(texts(t)[0], 'T N, 2026, 0 4 8 1 7. Correct?')
  assert.equal(t.rate, 0.9)
  t = await say(dlg, 'slowly please')
  assert.equal(t.rate, 0.7)
  assert.equal(dlg.getRate(), 0.7)
})

test('lexicon swaps to the user\'s English word', () => {
  assert.equal(lex('ta', {}).status, 'நிலைமை')
  assert.equal(lex('ta', { status: true }).status, 'status')
  assert.equal(lex('hi', { officer: true }).officer, 'officer')
})
