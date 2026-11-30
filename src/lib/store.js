// One shared data store (localStorage) for the officials' dashboard and the simulated-call screen.
//
// The records are deliberately kept in SEPARATE collections:
//   updates     official information and decisions (only an official can add these)
//   statements  what the citizen said - recorded as their own words, pending official review,
//               never treated as an official update
//   calls       call attempts, outcomes, transcripts and auto-generated summaries
//   reminders   nudges sent to officials when an update is awaited
//   sms         SIMULATED start/end messages (nothing is ever sent from this prototype)
//   audit       a timestamped trail of every consequential event
import { DEMO_NOW, hoursSince, ymdOf } from './clock.js'
import { DESIGNATIONS } from './i18n.js'
import { DEPARTMENT, windowAt, windowById } from './policy.js'

export class BackendError extends Error {
  constructor(msg = 'Backend unavailable') {
    super(msg)
    this.name = 'BackendError'
  }
}

// The grievance records can be read but the officials' queue cannot be reached. Different from
// BackendError (records unreachable): the status is known, but a nudge was NOT delivered, so the
// app must never say that it was.
export class QueueError extends Error {
  constructor(msg = 'Officials queue unavailable') {
    super(msg)
    this.name = 'QueueError'
  }
}

// Reserved TLD (.invalid): this link can never resolve, so it can't be mistaken for a real one.
export const demoPortalLink = (id) => `https://grievance-portal.example.invalid/demo/${id}`

export const SEED = () => ({
  seq: 20,
  complaints: [
    {
      id: 'TN-2026-04817', type: 'water', mobile: '9840004821', lang: 'ta',
      filed: '2026-10-12', status: 'in_progress', assignedTo: DESIGNATIONS.ae_water,
      lastUpdate: '2026-11-02', completedOn: null, resolvedOn: null,
      note: { text: 'Assigned to Assistant Engineer, Water Supply', lang: 'en' },
      followUp: { date: '2026-11-26', windowId: 1, state: 'scheduled', attempts: 0 },
    },
    {
      id: 'TN-2026-05230', type: 'streetlight', mobile: '9840004821', lang: 'ta',
      filed: '2026-11-03', status: 'in_progress', assignedTo: DESIGNATIONS.je_light,
      lastUpdate: '2026-11-05', completedOn: null, resolvedOn: null,
      note: { text: 'Assigned to Junior Engineer, Street Lighting', lang: 'en' },
      followUp: { date: '2026-11-27', windowId: 1, state: 'scheduled', attempts: 0 },
    },
    {
      // Officials recorded the work as complete; the citizen has NOT yet confirmed, so it is not closed.
      id: 'TN-2026-03961', type: 'garbage', mobile: '9840001177', lang: 'hi',
      filed: '2026-11-02', status: 'awaiting_confirmation', assignedTo: DESIGNATIONS.si_waste,
      lastUpdate: '2026-11-18', completedOn: '2026-11-18', resolvedOn: null,
      note: { text: 'Collection restored', lang: 'en' },
      followUp: { date: '2026-11-26', windowId: 1, state: 'scheduled', attempts: 0 },
    },
    {
      id: 'TN-2026-06102', type: 'pension', mobile: '9840006650', lang: 'en',
      filed: '2026-11-15', status: 'received', assignedTo: null,
      lastUpdate: null, completedOn: null, resolvedOn: null, note: null,
      followUp: null,
    },
    {
      // Filed yesterday: still inside the review period, so a routine status enquiry is not yet eligible.
      id: 'TN-2026-07003', type: 'drainage', mobile: '9840007003', lang: 'ta',
      filed: '2026-11-25', status: 'received', assignedTo: null,
      lastUpdate: null, completedOn: null, resolvedOn: null, note: null,
      followUp: null,
    },
  ],
  // official information (assignment events are records, not "updates" to explain on a call)
  updates: [
    { id: 'U-1', n: 1, complaintId: 'TN-2026-04817', kind: 'assignment', text: 'Assigned to Assistant Engineer, Water Supply', lang: 'en', at: '2026-11-02T11:00', by: 'Demo Officer', toldAt: null },
    { id: 'U-2', n: 2, complaintId: 'TN-2026-05230', kind: 'assignment', text: 'Assigned to Junior Engineer, Street Lighting', lang: 'en', at: '2026-11-05T11:00', by: 'Demo Officer', toldAt: null },
    { id: 'U-3', n: 3, complaintId: 'TN-2026-03961', kind: 'completion', text: 'Collection restored', lang: 'en', at: '2026-11-18T16:30', by: 'Demo Officer', toldAt: null },
  ],
  // the citizen's own words, from an earlier simulated call: pending official review
  statements: [
    {
      id: 'S-1', complaintId: 'TN-2026-05230', kind: 'additional', callId: 'C-1', lang: 'en', at: '2026-11-24T10:08',
      text: 'The light near the temple is still not working and it is very dark at night.',
      summary: 'The light near the temple is still not working and it is very dark at night.',
      review: 'pending', reviewedAt: null, reviewedBy: null, reviewNote: null,
    },
  ],
  calls: [
    {
      id: 'C-1', complaintId: 'TN-2026-05230', direction: 'outbound', lang: 'ta', windowId: 1,
      startedAt: '2026-11-24T10:05', endedAt: '2026-11-24T10:09', durationS: 212, outcome: 'completed',
      transcript: [
        { role: 'bot', text: 'Hello, this is Makkal Voice calling about your street light grievance.', lang: 'en' },
        { role: 'user', text: 'Yes, this is me.', lang: 'en' },
        { role: 'bot', text: 'There is no official update yet. I have asked the officials for one.', lang: 'en' },
        { role: 'user', text: 'The light near the temple is still not working and it is very dark at night.', lang: 'en' },
      ],
      summary: 'Outbound call, 3 min 32 s. Identity verified. No official update to tell. Officials nudged. 1 citizen statement recorded (pending official review).',
      synthetic: true,
    },
  ],
  reminders: [
    {
      id: 'R-1', complaintId: 'TN-2026-05230', at: '2026-11-25T10:15', lang: 'ta',
      question: 'Follow-up call: no official update yet', kind: 'followup_no_update', answered: false,
    },
  ],
  sms: [
    { id: 'M-1', complaintId: 'TN-2026-05230', kind: 'start', at: '2026-11-24T10:00', simulated: true, link: demoPortalLink('TN-2026-05230') },
  ],
  audit: [
    { id: 'A-1', n: 1, at: '2026-11-24T10:00', actor: 'system', action: 'Follow-up workflow started; start SMS simulated', complaintId: 'TN-2026-05230', detail: 'SIMULATED - nothing was sent' },
    { id: 'A-2', n: 2, at: '2026-11-24T10:05', actor: 'ai', action: 'Outbound follow-up call started (simulated)', complaintId: 'TN-2026-05230', detail: 'window 9:00 AM - 12:00 PM, attempt 1' },
    { id: 'A-3', n: 3, at: '2026-11-24T10:08', actor: 'ai', action: 'Citizen statement recorded (pending official review)', complaintId: 'TN-2026-05230', detail: 'S-1' },
    { id: 'A-4', n: 4, at: '2026-11-24T10:09', actor: 'ai', action: 'Call ended: completed', complaintId: 'TN-2026-05230', detail: 'C-1, 212 s' },
    { id: 'A-5', n: 5, at: '2026-11-25T10:15', actor: 'ai', action: 'Officials nudged: no official update', complaintId: 'TN-2026-05230', detail: 'R-1' },
  ],
})

function memoryStorage() {
  const m = new Map()
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
  }
}

export function createStore(storage = memoryStorage(), { browser = false } = {}) {
  const KEY = 'mv_store_v2'
  const FLAGS = 'mv_flags_v2'
  const listeners = new Set()
  let lastRaw = null
  let pollTimer = null

  const read = () => {
    let raw = storage.getItem(KEY)
    if (!raw) {
      storage.setItem(KEY, JSON.stringify(SEED()))
      raw = storage.getItem(KEY)
    }
    lastRaw = raw
    return JSON.parse(raw)
  }
  const notify = () => listeners.forEach((fn) => fn())
  const write = (state) => {
    const raw = JSON.stringify(state)
    storage.setItem(KEY, raw)
    lastRaw = raw
    notify()
  }
  const flags = () => JSON.parse(storage.getItem(FLAGS) || '{}')
  const guard = () => {
    if (flags().backendDown) throw new BackendError('Simulated grievance-records outage')
  }
  const nextId = (st, prefix) => {
    st.seq = (st.seq || 0) + 1
    return { id: `${prefix}-${st.seq}`, n: st.seq }
  }
  const log = (st, { actor, action, complaintId = null, detail = '', at = DEMO_NOW }) => {
    const { id, n } = nextId(st, 'A')
    st.audit.push({ id, n, at, actor, action, complaintId, detail })
  }
  const findC = (st, id) => {
    const c = st.complaints.find((x) => x.id === id)
    if (!c) throw new Error(`Unknown grievance ${id}`)
    return c
  }

  function startSync() {
    if (!browser || pollTimer) return
    window.addEventListener('storage', (e) => {
      if (e.key === KEY || e.key === FLAGS) {
        lastRaw = storage.getItem(KEY)
        notify()
      }
    })
    pollTimer = setInterval(() => {
      const raw = storage.getItem(KEY)
      if (raw !== lastRaw) {
        lastRaw = raw
        notify()
      }
    }, 2000)
  }

  const api = {
    getState: read,
    subscribe(fn) {
      listeners.add(fn)
      startSync()
      return () => listeners.delete(fn)
    },
    reset() {
      storage.removeItem(KEY)
      read()
      notify()
    },

    // ---- lookups used by the call engine (throw BackendError when the outage switch is on) ----
    findComplaint(id) {
      guard()
      return read().complaints.find((c) => c.id === id) || null
    },
    findComplaintsByMobile(mobile) {
      guard()
      return read().complaints.filter((c) => c.mobile === mobile)
    },
    getComplaint(id) {
      guard()
      const c = read().complaints.find((x) => x.id === id)
      if (!c) throw new BackendError('Grievance missing')
      return c
    },
    peekComplaint: (id) => read().complaints.find((c) => c.id === id) || null, // UI only, never throws
    officialUpdatesFor(complaintId) {
      guard()
      return read().updates.filter((u) => u.complaintId === complaintId).sort((a, b) => a.n - b.n)
    },

    // ---- nudges to officials ----
    recentReminder(complaintId, now = DEMO_NOW) {
      guard()
      return (
        read()
          .reminders.filter((r) => r.complaintId === complaintId && !r.answered)
          .filter((r) => hoursSince(r.at, now) < 48)
          .sort((a, b) => (a.at < b.at ? 1 : -1))[0] || null
      )
    },
    lastReminderFor: (complaintId) =>
      read().reminders.filter((r) => r.complaintId === complaintId).sort((a, b) => (a.at < b.at ? 1 : -1))[0] || null,
    // Either lands in the officials' queue (and returns the record) or throws; callers may only
    // announce a nudge after this returns.
    addReminder({ complaintId, lang, question, kind = 'overdue', at = DEMO_NOW }) {
      guard()
      if (flags().queueDown) throw new QueueError('Simulated officials-queue outage')
      const st = read()
      const r = { id: `R-${nextId(st, 'R').n}`, complaintId, at, lang, question, kind, answered: false }
      st.reminders.push(r)
      log(st, { actor: 'ai', action: 'Officials nudged: update awaited', complaintId, detail: r.id, at })
      write(st)
      return r
    },

    // ---- official actions (always an authorised official; the dashboard confirms before calling) ----
    publishUpdate({ complaintId, text, lang, by = 'Demo Officer', assignedTo }) {
      const st = read()
      const c = findC(st, complaintId)
      const { id, n } = nextId(st, 'U')
      const u = { id, n, complaintId, kind: 'update', text, lang, at: DEMO_NOW, by, toldAt: null }
      st.updates.push(u)
      c.lastUpdate = ymdOf(DEMO_NOW)
      c.note = { text, lang }
      if (assignedTo && DESIGNATIONS[assignedTo]) c.assignedTo = DESIGNATIONS[assignedTo]
      if (c.status === 'received' && c.assignedTo) c.status = 'in_progress'
      st.reminders.forEach((r) => {
        if (r.complaintId === complaintId && !r.answered) {
          r.answered = true
          r.answeredAt = DEMO_NOW
          r.updateId = u.id
        }
      })
      log(st, { actor: `official:${by}`, action: 'Official update published', complaintId, detail: `${u.id}: ${text}` })
      write(st)
      return u
    },
    // The ONLY way work gets marked complete. It does not close the grievance: the citizen must
    // confirm on a call (confirmResolution).
    markComplete({ complaintId, text, lang, by = 'Demo Officer' }) {
      const st = read()
      const c = findC(st, complaintId)
      const { id, n } = nextId(st, 'U')
      st.updates.push({ id, n, complaintId, kind: 'completion', text, lang, at: DEMO_NOW, by, toldAt: null })
      c.status = 'awaiting_confirmation'
      c.completedOn = ymdOf(DEMO_NOW)
      c.lastUpdate = ymdOf(DEMO_NOW)
      c.note = { text, lang }
      if (c.followUp) c.followUp = { ...c.followUp, date: ymdOf(DEMO_NOW), state: 'scheduled' }
      log(st, { actor: `official:${by}`, action: 'Work marked complete; awaiting citizen confirmation', complaintId, detail: `${id}: ${text}` })
      write(st)
      return c
    },
    scheduleFollowUp({ complaintId, date, windowId = 1, by = 'Demo Officer' }) {
      const st = read()
      const c = findC(st, complaintId)
      c.followUp = { date, windowId, state: 'scheduled', attempts: 0 }
      const hadStart = st.sms.some((m) => m.complaintId === complaintId && m.kind === 'start')
      if (!hadStart) {
        const m = nextId(st, 'M')
        st.sms.push({ id: m.id, complaintId, kind: 'start', at: DEMO_NOW, simulated: true, link: demoPortalLink(complaintId) })
        log(st, { actor: 'system', action: 'Follow-up workflow started; start SMS simulated', complaintId, detail: 'SIMULATED - nothing was sent' })
      }
      log(st, { actor: `official:${by}`, action: 'Follow-up scheduled', complaintId, detail: `${date}, ${windowById(windowId)?.label}` })
      write(st)
      return c
    },
    reviewStatement({ id, by = 'Demo Officer', note = null }) {
      const st = read()
      const s = st.statements.find((x) => x.id === id)
      if (!s) throw new Error('Unknown statement')
      s.review = 'reviewed'
      s.reviewedAt = DEMO_NOW
      s.reviewedBy = by
      s.reviewNote = note
      log(st, { actor: `official:${by}`, action: 'Citizen statement reviewed', complaintId: s.complaintId, detail: id })
      write(st)
      return s
    },

    // ---- written by the call engine ----
    // The citizen's own words. They are NOT an official update and change nothing about the status.
    addStatement({ complaintId, text, lang, callId = null, kind = 'additional', summary = null }) {
      const st = read()
      findC(st, complaintId)
      const { id } = nextId(st, 'S')
      const s = {
        id, complaintId, kind, callId, lang, at: DEMO_NOW, text, summary: summary || text,
        review: 'pending', reviewedAt: null, reviewedBy: null, reviewNote: null,
      }
      st.statements.push(s)
      log(st, {
        actor: 'ai',
        action: kind === 'unresolved'
          ? 'Citizen says the issue is NOT resolved: sent for official review (grievance stays open)'
          : 'Citizen statement recorded (pending official review)',
        complaintId, detail: id,
      })
      write(st)
      return s
    },
    // Closing requires BOTH: an official marked it complete (status awaiting_confirmation) and the
    // citizen explicitly confirmed. Anything else leaves it open.
    confirmResolution({ complaintId, callId = null }) {
      const st = read()
      const c = findC(st, complaintId)
      if (c.status !== 'awaiting_confirmation') throw new Error('Not awaiting confirmation: an official must mark the work complete first')
      c.status = 'resolved'
      c.resolvedOn = ymdOf(DEMO_NOW)
      const m = nextId(st, 'M')
      st.sms.push({ id: m.id, complaintId, kind: 'end', at: DEMO_NOW, simulated: true, link: demoPortalLink(complaintId) })
      log(st, { actor: 'ai', action: 'Citizen explicitly confirmed resolution; grievance closed; end SMS simulated', complaintId, detail: callId || '' })
      write(st)
      return c
    },
    markUpdateTold(updateId, callId = null) {
      const st = read()
      const u = st.updates.find((x) => x.id === updateId)
      if (!u || u.toldAt) return u || null
      u.toldAt = DEMO_NOW
      u.toldCallId = callId
      log(st, { actor: 'ai', action: 'Official update explained to the citizen', complaintId: u.complaintId, detail: updateId })
      write(st)
      return u
    },
    startCall({ complaintId, direction, lang }) {
      const st = read()
      const c = findC(st, complaintId)
      const win = windowAt(DEMO_NOW)
      const { id } = nextId(st, 'C')
      const call = {
        id, complaintId, direction, lang, windowId: win ? win.id : null, startedAt: DEMO_NOW, endedAt: null,
        durationS: 0, outcome: 'in_progress', transcript: [], summary: null, synthetic: true,
      }
      st.calls.push(call)
      log(st, {
        actor: 'ai',
        action: `${direction === 'outbound' ? 'Outbound follow-up' : 'Inbound'} call started (simulated)`,
        complaintId,
        detail: direction === 'outbound' ? `${win ? win.label : 'outside windows'}, attempt ${(c.followUp?.attempts || 0) + 1}` : '',
      })
      write(st)
      return call
    },
    endCall(id, { outcome, durationS = 0, transcript = [], summary = null }) {
      const st = read()
      const call = st.calls.find((x) => x.id === id)
      if (!call) throw new Error('Unknown call')
      Object.assign(call, { endedAt: DEMO_NOW, durationS, outcome, transcript, summary })
      const c = findC(st, call.complaintId)
      if (call.direction === 'outbound' && c.followUp) {
        const f = c.followUp
        if (outcome === 'no_answer') {
          f.attempts = (f.attempts || 0) + 1
          const max = DEPARTMENT.callWindows.length
          if (f.attempts >= max) {
            f.state = 'exhausted'
            log(st, { actor: 'system', action: 'All call attempts used: escalated to an official', complaintId: c.id, detail: `${f.attempts} attempts` })
          } else {
            f.state = 'retry'
            f.windowId = Math.min(max, (f.windowId || call.windowId || 1) + 1) // next window, same day
          }
        } else if (outcome === 'completed') {
          f.state = 'done'
        } else {
          f.state = 'needs_attention'
        }
      }
      log(st, { actor: 'ai', action: `Call ended: ${outcome.replace(/_/g, ' ')}`, complaintId: call.complaintId, detail: `${id}, ${durationS} s` })
      write(st)
      return call
    },

    // ---- demo switches ----
    getFlags: flags,
    setFlag(name, value) {
      const f = flags()
      f[name] = value
      storage.setItem(FLAGS, JSON.stringify(f))
      notify()
    },
  }
  return api
}

export const store = createStore(
  typeof localStorage !== 'undefined' ? localStorage : undefined,
  { browser: typeof window !== 'undefined' },
)
