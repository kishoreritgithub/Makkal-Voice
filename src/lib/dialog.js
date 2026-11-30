// The voice-flow engine. Pure logic: no DOM, no audio. Feed it what the user said (text +
// optional language), get back a "turn": what to show, what to speak, what input to expect.
//
// Rules this file enforces:
//  * every spoken status line is a fixed template filled from stored fields
//  * the (optional) LLM can only label an intent or translate an officer note
//  * when an update is pending the app nudges the support team itself (no "shall I?"), and says
//    "I nudged them" only AFTER the store confirms the nudge was saved; if the support-team
//    queue can't be reached it says so instead
//  * "pending update" (support team hasn't replied) and "can't access / can't confirm"
//    (records unreachable, or the caller isn't verified) are different outcomes with different words
//  * details are only released after verification (last-4 of mobile, or OTP)
//  * nothing outside follow-up: no new complaints, no reopening, no "not fixed" reports
import { DEMO_NOW, hhmm, calendarDaysAgo, daysSince } from './clock.js'
import { BackendError, QueueError } from './store.js'
import { OVERDUE_DAYS, isUpdatePending, withinReviewPeriod, eligibleOn } from './policy.js'
import { strings, lex, fmtDate, TYPES, spokenId, GREET_EXTRA_LANGS, ordinalWord } from './i18n.js'
import { extractDigits, parseComplaintId, normalizeMobile } from './digits.js'
import {
  yesNo, detectLanguage, langCommand, usedEnglishWords, globalIntent, topicIntent,
} from './intents.js'
import { translateNote } from './translate.js'

export const DEMO_OTP = '1234'
export { OVERDUE_DAYS }
export const RATE_NORMAL = 0.9
export const RATE_SLOW = 0.7

const TYPE_WORDS = {
  water: /water|thanni|thanneer|\bneer\b|paani|\bpani\b|குடிநீர்|தண்ணீர்|தண்ணி|पानी|जल/i,
  streetlight: /street|light|vilakku|batti|bijli|விளக்கு|லைட்|தெரு|लाइट|बत्ती|स्ट्रीट|रोशनी/i,
  garbage: /garbage|kuppai|kachra|trash|waste|குப்பை|कचरा|कूड़ा/i,
  pension: /pension|பென்ஷன்|ஓய்வூதியம்|पेंशन/i,
}
const FIRST = /\b(first|1st|pehla|pehli|mudhal|mudal)\b|முதல்|முதலாவது|पहला|पहली/i
const SECOND = /\b(second|2nd|dusra|dusri)\b|இரண்டாவது|ரெண்டாவது|दूसरा|दूसरी/i
const YESNO_STEPS = ['id_confirm', 'ob_identity', 'resolution', 'statement_confirm']
const DIGIT_STEPS = ['id', 'mobile', 'otp', 'verify']
const FREE_STEPS = ['statement', 'statement_more']
const clip = (text, n = 220) => (text.length > n ? `${text.slice(0, n).trim()}…` : text)

// "repeat", "slowly please", "say that again" are SHORT commands. A long descriptive sentence that merely
// contains "again" or "slow" ("the pipe is leaking again", "the water flow is very slow") is the citizen
// telling us something, and must never be hijacked as a command.
const COMMAND_PREFIX = /^(please|can you|could you|would you|kindly|say|speak|repeat|once more|one more time|sorry)\b/i
const looksLikeCommand = (text) => {
  const n = text.trim().split(/\s+/).length
  return n <= 4 || (n <= 8 && COMMAND_PREFIX.test(text.trim()))
}

// What happened on the call, as facts. The call summary is generated from THIS, never from free text.
const newReport = () => ({
  identity: null, // 'yes' | 'no'
  verified: false,
  updateTold: null, // id of the official update that was explained
  noUpdateTold: false, // the citizen was told there is no new official update
  nudged: false, // officials were nudged on this call
  reviewPeriodTold: false,
  statements: [], // ids of citizen statements recorded (pending official review)
  resolution: null, // 'confirmed' | 'unresolved' | 'ambiguous'
  outcome: null, // 'wrong_person' | 'verification_failed' (set by the engine); otherwise the UI decides
})

export function createDialog({ store, remote = null, now = DEMO_NOW } = {}) {
  const fresh = () => ({
    step: 'idle', lang: 'ta', turns: 0, cand: { lang: null, count: 0 }, used: {},
    fail: 0, silence: 0, chunk: false, buf: '', candidateId: null, pendingId: null,
    complaintId: null, verified: false, route: null, mobile: null, pickList: [],
    mismatch: 0, otpTries: 0, mobileTries: 0, assist: false, slow: false,
    lastTurn: null, lastQuestion: null, lastInput: null,
    mode: 'inbound', // 'outbound' = the AI calls the citizen; 'inbound' = the citizen calls in
    callId: null, report: newReport(), stmtKind: 'additional', stmtDraft: null, stmtRetried: false,
  })
  let s = fresh()

  const T = () => strings(s.lang)
  const W = () => lex(s.lang, s.used)
  const translate = (note, to) => translateNote(note, to, { remote })

  // ---------- turn plumbing ----------
  const newOut = () => ({ bubbles: [], speak: [], listen: true, rate: undefined, retry: false })

  function say(out, text, o = {}) {
    const lang = o.lang || s.lang
    out.bubbles.push({
      role: 'bot', text, lang,
      original: o.original || null, untranslated: !!o.untranslated,
    })
    out.speak.push(...(o.segments || [{ text, lang }]))
  }

  function setStep(step) {
    s.step = step
    s.fail = 0
    s.silence = 0
    s.assist = false
  }

  function uiFor() {
    const ui = { expect: 'free', kind: null, keypad: false, yesno: false, choices: null, restart: false, demoOtp: null }
    const step = s.step
    if (DIGIT_STEPS.includes(step)) {
      ui.expect = 'digits'
      ui.kind = { id: 'id', mobile: 'mobile', otp: 'otp', verify: 'last4' }[step]
      ui.keypad = s.assist
      if (step === 'otp') ui.demoOtp = DEMO_OTP
    } else if (YESNO_STEPS.includes(step)) {
      ui.expect = 'yesno'
      ui.yesno = true
    } else if (step === 'pick') {
      ui.expect = 'choice'
      ui.choices = s.pickList.map((id) => {
        const c = store.peekComplaint(id)
        return { id, label: `${TYPES[c.type].short[s.lang]}, ${fmtDate(c.filed, s.lang)}` }
      })
    } else if (step === 'clarify') {
      ui.expect = 'choice'
      ui.choices = [{ id: 'status' }, { id: 'remind' }, { id: 'other' }]
    } else if (step === 'locked') {
      ui.restart = true
    }
    return ui
  }

  function finish(out) {
    out.lang = s.lang
    out.step = s.step
    out.complaintId = s.verified ? s.complaintId : null
    out.ui = uiFor()
    if (s.step === 'locked' || s.step === 'done') out.listen = false
    if (out.bubbles.length && !out.isRepeat) {
      s.lastTurn = { bubbles: out.bubbles.map((b) => ({ ...b })), speak: [...out.speak] }
    }
    return out
  }

  // ---------- prompts (also used for repeat / language switch / silence re-ask) ----------
  function chunkPrompt() {
    const t = T()
    if (s.buf.length === 0) return t.threeDigits()
    return s.buf.length < 6 ? t.nextThree() : t.lastThree()
  }
  function pickLine() {
    const t = T()
    const list = s.pickList
      .map((id) => {
        const c = store.peekComplaint(id)
        return `${TYPES[c.type].short[s.lang]}, ${fmtDate(c.filed, s.lang)}`
      })
      .join('; ')
    return t.pick({ n: ordinalWord[s.lang][s.pickList.length] || s.pickList.length, list })
  }
  function prompt(step, short = false) {
    const t = T()
    const w = W()
    switch (step) {
      case 'id': return [s.chunk ? chunkPrompt() : short ? t.askIdShort({}, w) : t.askId({}, w)]
      case 'id_confirm': return [t.readId({ spoken: spokenId(s.candidateId) })]
      case 'mobile': return [short ? t.askMobileShort() : t.askMobile()]
      case 'otp': return [short ? t.askOtpShort() : t.askOtp()]
      case 'pick': return [short ? t.pickShort() : pickLine()]
      case 'verify': return [short ? t.askLast4Short() : s.mode === 'outbound' ? t.obAskLast4() : t.askLast4()]
      case 'ob_identity': return [short ? t.obIdentityShort() : t.obIdentity()]
      case 'resolution': return [short ? t.resolutionAskShort() : t.resolutionAsk()]
      case 'statement': return [s.stmtKind === 'unresolved' ? t.unresolvedAsk() : t.stmtAsk()]
      case 'statement_more': return [t.stmtMore()]
      case 'statement_confirm': return [t.stmtCorrect()]
      case 'anything': return [short ? t.askAddShort() : t.askAdd()]
      case 'clarify': return [t.clarify()]
      default: return []
    }
  }

  // ---------- language handling ----------
  function setLang(l) {
    s.lang = l
    s.cand = { lang: null, count: 0 }
  }
  function trackLanguage(text) {
    const sig = detectLanguage(text)
    if (!sig) return
    if (s.turns === 0) return setLang(sig) // first utterance: mirror the user right away
    if (sig === s.lang) {
      s.cand = { lang: null, count: 0 }
      return
    }
    s.cand = s.cand.lang === sig ? { lang: sig, count: s.cand.count + 1 } : { lang: sig, count: 1 }
    if (s.cand.count >= 2) setLang(sig) // two turns in a new language -> switch
  }
  function languageTurn(out, lang) {
    setLang(lang)
    say(out, T().langSwitched())
    prompt(s.step).forEach((l) => say(out, l))
    return finish(out)
  }

  // ---------- failure handling ("never dead-end") ----------
  function failStep(out) {
    s.fail++
    const t = T()
    const step = s.step
    say(out, t.didnt())
    if (step === 'id') {
      if (!s.chunk) { s.chunk = true; s.buf = '' }
      if (s.fail >= 2) { s.assist = true; say(out, t.useKeypad()) }
      else say(out, chunkPrompt())
    } else if (DIGIT_STEPS.includes(step)) {
      if (s.fail >= 2) { s.assist = true; say(out, t.useKeypad()) }
    } else if (YESNO_STEPS.includes(step)) {
      if (s.fail >= 2) { s.assist = true; say(out, t.useButtons()) }
      else prompt(step, true).forEach((l) => say(out, l))
    } else if (step === 'pick' || step === 'clarify') {
      if (s.fail >= 2) say(out, t.useButtons())
      else prompt(step, true).forEach((l) => say(out, l))
    } else if (FREE_STEPS.includes(step)) {
      // nothing usable was heard: ask once more, then drop it rather than record guesswork
      if (s.fail >= 2) { say(out, t.stmtDiscard()); setStep('anything'); say(out, t.askAdd()) }
      else prompt(step).forEach((l) => say(out, l))
    } else if (s.fail >= 2) {
      setStep('clarify')
      say(out, t.clarify())
    }
    return finish(out)
  }

  function lock(out) {
    say(out, T().refuse())
    s.report.outcome = 'verification_failed'
    setStep('locked')
    out.listen = false
    return finish(out)
  }

  // The records could not be reached. Say so and show nothing: the screen must not keep
  // displaying a status the app can no longer confirm.
  function backendFail(out) {
    out.bubbles = []
    out.speak = []
    say(out, T().backend())
    out.retry = true
    out.listen = false
    const turn = finish(out)
    turn.complaintId = null
    turn.unavailable = true
    return turn
  }

  // ---------- steps ----------
  function confirmId(out, id) {
    s.candidateId = id
    setStep('id_confirm')
    say(out, T().readId({ spoken: spokenId(id) }))
    return finish(out)
  }

  function stepId(out, text) {
    const digits = extractDigits(text)
    if (!digits) return failStep(out)
    const direct = digits.length === 5 || digits.length === 9 ? parseComplaintId(digits) : null
    if (!s.chunk || (s.buf === '' && direct)) {
      return direct ? confirmId(out, direct) : failStep(out)
    }
    s.buf += digits
    if (s.buf.length >= 9) {
      const id = parseComplaintId(s.buf.slice(0, 9))
      s.buf = ''
      return id ? confirmId(out, id) : failStep(out)
    }
    s.fail = 0
    say(out, chunkPrompt())
    return finish(out)
  }

  function stepIdConfirm(out, text) {
    const yn = yesNo(text)
    const d = extractDigits(text)
    const said = d.length === 9 || d.length === 5 ? parseComplaintId(d) : null
    const confirmed = yn === 'yes' || (said && said === s.candidateId)
    if (confirmed) {
      const c = store.findComplaint(s.candidateId)
      if (!c) {
        s.route = 'mobile'
        setStep('mobile')
        say(out, T().idNotFound())
      } else {
        s.route = 'id'
        s.pendingId = c.id
        setStep('verify')
        say(out, T().askLast4())
      }
      return finish(out)
    }
    if (said) return confirmId(out, said)
    if (yn === 'no') {
      s.chunk = false
      s.buf = ''
      setStep('id')
      say(out, T().idRetry())
      say(out, T().askId({}, W()))
      return finish(out)
    }
    return failStep(out)
  }

  function stepMobile(out, text) {
    const d = extractDigits(text)
    if (!d) return failStep(out)
    if (d.length === 9 && parseComplaintId(d)) return confirmId(out, parseComplaintId(d)) // they gave the ID after all
    const m = normalizeMobile(d)
    if (!m) return failStep(out)
    const list = store.findComplaintsByMobile(m)
    if (!list.length) {
      s.mobileTries++
      s.fail = 0
      say(out, T().mobileNotFound())
      if (s.mobileTries >= 2) { s.assist = true; say(out, T().useKeypad()) }
      return finish(out)
    }
    s.mobile = m
    setStep('otp')
    say(out, T().askOtp())
    return finish(out)
  }

  async function stepOtp(out, text) {
    const d = extractDigits(text)
    if (d.length !== 4) return failStep(out)
    if (d !== DEMO_OTP) {
      s.otpTries++
      if (s.otpTries >= 2) return lock(out)
      say(out, T().otpWrong())
      return finish(out)
    }
    const list = store.findComplaintsByMobile(s.mobile)
    s.route = 'mobile'
    if (list.length === 1) return deliverStatus(out, list[0].id)
    s.pickList = list.map((c) => c.id)
    setStep('pick')
    say(out, pickLine())
    return finish(out)
  }

  function pickFrom(text) {
    const list = s.pickList.map((id) => store.peekComplaint(id))
    const byType = list.filter((c) => TYPE_WORDS[c.type] && TYPE_WORDS[c.type].test(text))
    if (byType.length === 1) return byType[0]
    const d = extractDigits(text)
    if (d === '1' || FIRST.test(text)) return list[0]
    if (d === '2' || SECOND.test(text)) return list[1]
    return null
  }

  async function stepPick(out, text) {
    const c = pickFrom(text)
    return c ? deliverStatus(out, c.id) : failStep(out)
  }

  async function stepVerify(out, text) {
    let d = extractDigits(text)
    if (d.length === 10) d = d.slice(-4)
    if (d.length !== 4) return failStep(out)
    const c = store.getComplaint(s.pendingId)
    if (c.mobile.endsWith(d)) return deliverStatus(out, c.id)
    s.mismatch++
    if (s.mismatch >= 2) return lock(out)
    say(out, T().mismatch())
    return finish(out)
  }

  async function deliverStatus(out, id) {
    const c = store.getComplaint(id)
    const t = T()
    const w = W()
    s.complaintId = c.id
    s.verified = true
    s.lastQuestion = s.lastQuestion || 'Asked for status update'
    s.report.verified = true
    const date = (ymd) => fmtDate(ymd, s.lang)
    // verified now, so it is safe to say which grievance this call is about
    if (s.mode === 'outbound') say(out, t.obRef({ type: TYPES[c.type].short[s.lang], spoken: spokenId(c.id) }, w))

    // Closed: BOTH an official marked it complete AND the citizen confirmed. Only then is it "resolved".
    if (c.status === 'resolved') {
      say(out, t.closedLine({ date: date(c.resolvedOn || c.lastUpdate || c.filed) }))
      setStep('anything')
      say(out, t.askAdd())
      return finish(out)
    }

    // Officials say the work is complete. It is NOT closed until the citizen explicitly confirms.
    if (c.status === 'awaiting_confirmation') return askResolution(out, c)

    // Inbound only: the department's minimum waiting period has not elapsed, so a routine status
    // enquiry is not eligible yet. Say so, say when it becomes eligible - and still take their input.
    if (s.mode === 'inbound' && withinReviewPeriod(c, now)) {
      say(out, t.withinReview({ date: date(eligibleOn(c)) }))
      say(out, t.canAddInfo())
      s.report.reviewPeriodTold = true
      setStep('anything')
      say(out, t.askAdd())
      return finish(out)
    }

    say(out, c.assignedTo
      ? t.statusAssigned({ officer: c.assignedTo[s.lang], date: date(c.lastUpdate || c.filed) }, w)
      : t.statusReceived({ date: date(c.filed) }, w))

    await officialUpdateSection(out, c)
    setStep('anything')
    say(out, t.askAdd())
    return finish(out)
  }

  // Tells the citizen the latest OFFICIAL update, or says plainly that there is none and nudges the
  // officials. It never implies an update exists when none has been recorded.
  async function officialUpdateSection(out, c) {
    const t = T()
    const date = (ymd) => fmtDate(ymd, s.lang)
    const ups = store.officialUpdatesFor(c.id).filter((u) => u.kind === 'update')
    const latest = ups[ups.length - 1] || null
    // outbound: explain an update once; inbound: the citizen asked, so always share the latest
    if (latest && (s.mode === 'inbound' || !latest.toldAt)) {
      const tr = await translate({ text: latest.text, lang: latest.lang }, s.lang)
      const head = t.officialUpdateHead({ date: date(latest.at.slice(0, 10)) })
      say(out, `${head} “${tr.text}”`, {
        segments: [{ text: head, lang: s.lang }, { text: tr.text, lang: tr.lang }],
        original: { text: latest.text, lang: latest.lang },
        untranslated: !tr.translated,
      })
      store.markUpdateTold(latest.id, s.callId)
      s.report.updateTold = latest.id
      return
    }
    say(out, latest ? t.noNewUpdate({ date: date(latest.at.slice(0, 10)) }) : t.noOfficialUpdate())
    s.report.noUpdateTold = true
    // At a follow-up call (or when it has waited too long) the officials are asked for an update.
    const recent = store.recentReminder(c.id, now)
    if (recent) say(out, nudgedBeforeLine(recent))
    else if (s.mode === 'outbound' || isUpdatePending(c, now)) sendNudge(out, c)
  }

  // ---- resolution: official marked complete -> ask the citizen to confirm; never close on our own
  async function askResolution(out, c) {
    const t = T()
    const date = fmtDate(c.completedOn || c.lastUpdate || c.filed, s.lang)
    const head = t.completionHead({ date })
    if (c.note) {
      const tr = await translate(c.note, s.lang)
      say(out, `${head} “${tr.text}”`, {
        segments: [{ text: head, lang: s.lang }, { text: tr.text, lang: tr.lang }],
        original: { text: c.note.text, lang: c.note.lang },
        untranslated: !tr.translated,
      })
    } else say(out, head)
    setStep('resolution')
    say(out, t.resolutionAsk())
    return finish(out)
  }

  function stepResolution(out, text) {
    const t = T()
    const yn = yesNo(text)
    if (yn === 'yes') {
      store.confirmResolution({ complaintId: s.complaintId, callId: s.callId })
      s.report.resolution = 'confirmed'
      say(out, t.resolutionThanks())
      setStep('anything')
      say(out, t.askAddShort())
      return finish(out)
    }
    if (yn === 'no') {
      s.report.resolution = 'unresolved'
      s.stmtKind = 'unresolved'
      s.stmtRetried = false
      setStep('statement')
      say(out, t.unresolvedAsk())
      return finish(out)
    }
    // Unclear answer: ask again; after repeated unclear answers leave it awaiting confirmation.
    if (s.fail >= 2) {
      s.report.resolution = 'ambiguous'
      say(out, t.leaveOpen())
      setStep('anything')
      say(out, t.askAddShort())
      return finish(out)
    }
    return failStep(out)
  }

  // ---- outbound opening: is this the right person?
  function stepObIdentity(out, text) {
    const yn = yesNo(text)
    if (yn === 'yes') {
      s.report.identity = 'yes'
      setStep('verify')
      say(out, T().obAskLast4())
      return finish(out)
    }
    if (yn === 'no') {
      s.report.identity = 'no'
      s.report.outcome = 'wrong_person'
      say(out, T().obWrongPerson()) // nothing about the grievance is shared with anyone else
      setStep('done')
      out.listen = false
      return finish(out)
    }
    return failStep(out)
  }

  // ---- citizen statements: their own words, echoed back, confirmed, recorded as PENDING REVIEW
  function beginStatement(out, kind = 'additional') {
    s.stmtKind = kind
    s.stmtDraft = null
    s.stmtRetried = false
    setStep('statement')
    say(out, T().stmtAsk())
    return finish(out)
  }

  function stepStatement(out, text) {
    const clean = text.trim()
    if (clean.length < 3) return failStep(out)
    s.stmtDraft = clean
    if (s.stmtKind === 'unresolved') return askStatementConfirm(out) // they already explained at length
    setStep('statement_more') // one relevant follow-up question
    say(out, T().stmtMore())
    return finish(out)
  }

  function stepStatementMore(out, text) {
    const yn = yesNo(text)
    const done = yn === 'no' || topicIntent(text) === 'done'
    if (!done && text.trim().length >= 3) {
      const first = s.stmtDraft.replace(/\s+$/, '')
      s.stmtDraft = `${first}${/[.!?।]$/.test(first) ? '' : '.'} ${text.trim()}`
    }
    return askStatementConfirm(out)
  }

  function askStatementConfirm(out) {
    const t = T()
    setStep('statement_confirm')
    say(out, t.stmtHeard({ text: clip(s.stmtDraft) }))
    say(out, t.stmtNote())
    say(out, t.stmtCorrect())
    return finish(out)
  }

  function stepStatementConfirm(out, text) {
    const t = T()
    const yn = yesNo(text)
    if (yn === 'yes') {
      const st = store.addStatement({
        complaintId: s.complaintId, text: s.stmtDraft, lang: s.lang, callId: s.callId, kind: s.stmtKind,
        summary: clip(s.stmtDraft, 160),
      })
      s.report.statements.push(st.id)
      say(out, s.stmtKind === 'unresolved' ? t.unresolvedSaved() : t.stmtSaved())
      s.stmtDraft = null
      setStep('anything')
      say(out, t.anything())
      return finish(out)
    }
    if (yn === 'no') {
      if (!s.stmtRetried) {
        s.stmtRetried = true
        setStep('statement')
        say(out, t.stmtRetry())
        return finish(out)
      }
      s.stmtDraft = null
      say(out, t.stmtDiscard())
      setStep('anything')
      say(out, t.askAddShort())
      return finish(out)
    }
    return failStep(out)
  }

  const nudgedBeforeLine = (r) =>
    T().nudgedBefore({ when: calendarDaysAgo(r.at, now) === 0 ? 'today' : 'yesterday', time: hhmm(r.at) })

  // Initiates the nudge. The support-team queue is written FIRST; the "I nudged them" line is
  // only created after that write returned. If the queue is unreachable we say exactly that and
  // never claim a nudge. Returns 'sent' | 'failed'. (Records being unreachable throws
  // BackendError, which hear()/choose() turn into the "can't get the status" turn.)
  function sendNudge(out, c) {
    const t = T()
    try {
      store.addReminder({
        complaintId: c.id,
        lang: s.lang,
        question: s.mode === 'outbound' ? 'Follow-up call: no official update yet' : s.lastQuestion || 'Asked for status update',
        kind: s.mode === 'outbound' ? 'followup_no_update' : 'overdue',
        at: now,
      })
    } catch (e) {
      if (e instanceof QueueError) {
        say(out, t.nudgeFailed())
        return 'failed'
      }
      throw e
    }
    s.report.nudged = true
    say(out, t.nudgeSent({ time: hhmm(now) }))
    say(out, t.awaitedNoDate())
    return 'sent'
  }

  // The citizen asked for a nudge in so many words. Same rules as the automatic one: only for a
  // pending update, never twice inside the 48 h window, and only claimed once actually sent.
  function remindRequest(out) {
    const t = T()
    const c = store.getComplaint(s.complaintId)
    const recent = store.recentReminder(c.id, now)
    if (c.status === 'resolved') {
      say(out, t.resolvedNoNudge({ date: fmtDate(c.resolvedOn || c.lastUpdate || c.filed, s.lang) }))
    } else if (recent) {
      say(out, nudgedBeforeLine(recent))
    } else if (!isUpdatePending(c, now)) {
      say(out, t.notOverdue({ date: fmtDate(c.lastUpdate || c.filed, s.lang) }))
    } else {
      sendNudge(out, c)
    }
    setStep('anything')
    say(out, t.anythingShort())
    return finish(out)
  }

  async function stepAnything(out, text) {
    const t = T()
    if (!s.verified || !s.complaintId) {
      setStep('id')
      say(out, t.askId({}, W()))
      return finish(out)
    }
    const yn = yesNo(text)
    let intent = topicIntent(text)
    if (!intent) intent = yn === 'no' ? 'done' : yn === 'yes' ? 'yes' : null
    if (!intent && remote && remote.intent && text) {
      try { intent = await remote.intent(text, s.lang) } catch { /* rules only */ }
      if (!['status', 'remind', 'who', 'when', 'new_complaint', 'done'].includes(intent)) intent = null
    }
    const c = store.getComplaint(s.complaintId)
    switch (intent) {
      case 'who':
        s.lastQuestion = text
        say(out, c.assignedTo ? t.who({ officer: c.assignedTo[s.lang] }) : t.whoNone())
        break
      case 'when':
        s.lastQuestion = text
        say(out, t.when())
        break
      case 'status':
        s.lastQuestion = text
        return deliverStatus(out, c.id)
      case 'remind':
        s.lastQuestion = text
        return remindRequest(out)
      case 'new_complaint':
        say(out, t.newComplaint())
        break
      case 'done':
        say(out, t.thanks())
        setStep('done')
        out.listen = false
        return finish(out)
      case 'add':
      case 'yes':
        return beginStatement(out, 'additional')
      default:
        // A longer free sentence during a call is most likely something they want to tell the
        // officials. It still goes through "I understood... is that correct?" before anything is saved.
        if (s.step !== 'clarify' && text.trim().split(/\s+/).length >= 5) {
          s.stmtKind = 'additional'
          s.stmtRetried = false
          return stepStatement(out, text)
        }
        if (s.step === 'clarify') return failStep(out)
        setStep('clarify')
        say(out, t.clarify())
        return finish(out)
    }
    setStep('anything')
    say(out, t.anythingShort())
    return finish(out)
  }

  // ---------- global commands ----------
  function repeatTurn(out, slow) {
    if (slow) s.slow = true
    out.isRepeat = true
    out.rate = s.slow ? RATE_SLOW : RATE_NORMAL
    if (s.lastTurn) {
      out.bubbles = s.lastTurn.bubbles.map((b) => ({ ...b }))
      out.speak = [...s.lastTurn.speak]
    } else {
      prompt(s.step).forEach((l) => say(out, l))
    }
    return finish(out)
  }

  function restartTurn(out) {
    // an outbound call can't "start over" as an inbound one: just say the current question again
    if (s.mode === 'outbound') return repeatTurn(out, false)
    const keep = { lang: s.lang, used: s.used, slow: s.slow, turns: s.turns }
    s = { ...fresh(), ...keep }
    setStep('id')
    say(out, T().restart())
    say(out, T().askId({}, W()))
    return finish(out)
  }

  async function route(out, text) {
    switch (s.step) {
      case 'id': return stepId(out, text)
      case 'id_confirm': return stepIdConfirm(out, text)
      case 'mobile': return stepMobile(out, text)
      case 'otp': return stepOtp(out, text)
      case 'pick': return stepPick(out, text)
      case 'verify': return stepVerify(out, text)
      case 'ob_identity': return stepObIdentity(out, text)
      case 'resolution': return stepResolution(out, text)
      case 'statement': return stepStatement(out, text)
      case 'statement_more': return stepStatementMore(out, text)
      case 'statement_confirm': return stepStatementConfirm(out, text)
      case 'locked': return restartTurn(out)
      default: return stepAnything(out, text) // anything, clarify, done
    }
  }

  // ---------- public API ----------
  const api = {
    get state() { return s },
    getRate: () => (s.slow ? RATE_SLOW : RATE_NORMAL),
    noisyLine: () => ({ text: T().noisy(), lang: s.lang }),

    /** Inbound call: the citizen rang in. The AI greets and asks for the grievance reference. */
    start(lang, callId = null) {
      const keep = { slow: s.slow, used: s.used }
      s = { ...fresh(), ...keep, lang: lang || s.lang, mode: 'inbound', callId }
      setStep('id')
      const out = newOut()
      const t = T()
      say(out, t.greet())
      const [l1, l2] = GREET_EXTRA_LANGS[s.lang]
      const extra = t.greetExtra()
      say(out, extra.join(' '), { segments: [{ text: extra[0], lang: l1 }, { text: extra[1], lang: l2 }] })
      return finish(out)
    },

    /**
     * Outbound follow-up: the AI calls the citizen about a grievance the system already knows.
     * The language is the one recorded on the grievance. Nothing is shared until identity is
     * confirmed and the last four digits of the registered mobile are verified.
     */
    startOutbound(complaintId, callId = null) {
      const c = store.peekComplaint(complaintId)
      if (!c) throw new Error(`Unknown grievance ${complaintId}`)
      const keep = { slow: s.slow, used: s.used }
      s = { ...fresh(), ...keep, lang: c.lang || 'ta', mode: 'outbound', callId, pendingId: c.id }
      setStep('ob_identity')
      const out = newOut()
      const t = T()
      say(out, t.obGreet()) // generic: the grievance is not named until the person is verified
      say(out, t.obIdentity())
      return finish(out)
    },

    /** Facts about the call so far (used for the call outcome and the auto-generated summary). */
    getReport: () => ({
      ...s.report, mode: s.mode, lang: s.lang, complaintId: s.verified ? s.complaintId : null,
      step: s.step, callId: s.callId,
    }),

    /** input: { text, language?: 'ta-IN'|..., via?: 'voice'|'typed'|'keypad'|'button' } */
    async hear(input) {
      if (s.step === 'idle') return api.start()
      s.lastInput = input
      const out = newOut()
      try {
        const text = (input.text || '').trim()
        const via = input.via || 'voice'
        s.silence = 0
        if (via === 'voice' || via === 'typed') {
          const lc = text ? langCommand(text) : null
          if (lc) { s.turns++; return languageTurn(out, lc) }
          trackLanguage(text)
          Object.assign(s.used, usedEnglishWords(text))
        }
        s.turns++
        if (text && (via === 'voice' || via === 'typed') && looksLikeCommand(text)) {
          const g = globalIntent(text)
          // "nudge them again" / "remind again" is a nudge request, not "say that again"
          if (g === 'repeat' && topicIntent(text) !== 'remind') return repeatTurn(out, false)
          if (g === 'slow') return repeatTurn(out, true)
          if (g === 'restart') return restartTurn(out)
        }
        if (!text) return failStep(out)
        return await route(out, text)
      } catch (e) {
        if (e instanceof BackendError) return backendFail(out)
        throw e
      }
    },

    retry: () => (s.lastInput ? api.hear(s.lastInput) : null),

    /** Button taps: pick a complaint, or answer the "status / reminder / something else" prompt. */
    async choose(optionId) {
      const out = newOut()
      try {
        if (s.step === 'pick' && s.pickList.includes(optionId)) return await deliverStatus(out, optionId)
        if (s.step === 'clarify') {
          if (optionId === 'status') return await deliverStatus(out, s.complaintId)
          if (optionId === 'remind') return remindRequest(out)
          setStep('anything')
          say(out, T().other())
          say(out, T().anythingShort())
          return finish(out)
        }
        return null
      } catch (e) {
        if (e instanceof BackendError) return backendFail(out)
        throw e
      }
    },

    /** The mic stayed quiet for 6 s. First time: re-ask shorter. Second time: hand control back. */
    silence() {
      const out = newOut()
      s.silence++
      const lines = s.silence === 1 ? prompt(s.step, true) : []
      if (lines.length) lines.forEach((l) => say(out, l))
      else { say(out, T().tapMic()); out.listen = false }
      return finish(out)
    },

    repeat: () => repeatTurn(newOut(), false),

    /** Language chip tapped. Returns a turn (re-asks in the new language) once a session is running. */
    setLanguage(lang) {
      if (s.step === 'idle') { setLang(lang); return null }
      return languageTurn(newOut(), lang)
    },

  }
  return api
}
