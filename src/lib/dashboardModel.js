// Pure helpers for the officials' dashboard (no React): filters, derived flags, display mappings.
import { DEMO_NOW, ymdOf } from './clock.js'
import { fmtDate } from './i18n.js'
import { isUpdatePending } from './policy.js'

export const OFFICIAL = 'Demo Officer'
export const TODAY = ymdOf(DEMO_NOW)

export const FILTERS = [
  { value: 'all', label: 'All grievances' },
  { value: 'due', label: 'Follow-ups due' },
  { value: 'review', label: 'Needs review' },
  { value: 'confirm', label: 'Awaiting citizen' },
  { value: 'overdue', label: 'Update awaited' },
]

export const STATUS_SHORT = {
  received: 'Received',
  in_progress: 'In progress',
  awaiting_confirmation: 'Awaiting citizen',
  resolved: 'Resolved',
}
// StatusDot variants / Token colors per status
export const STATUS_DOT = { received: 'neutral', in_progress: 'warning', awaiting_confirmation: 'accent', resolved: 'success' }
export const STATUS_TOKEN = { received: 'blue', in_progress: 'orange', awaiting_confirmation: 'purple', resolved: 'green' }
export const OUTCOME_TOKEN = {
  completed: 'green', no_answer: 'gray', dropped: 'gray', wrong_person: 'red', verification_failed: 'red', in_progress: 'blue',
}
export const FOLLOWUP_TOKEN = { scheduled: 'blue', retry: 'blue', done: 'green', exhausted: 'red', needs_attention: 'red' }
export const KIND_TOKEN = { update: 'blue', assignment: 'gray', completion: 'purple' }

export const when = (iso) => `${fmtDate(iso.slice(0, 10), 'en')}, ${iso.slice(11, 16)}`

export const dueFollowUp = (c) =>
  !!c.followUp && ['scheduled', 'retry'].includes(c.followUp.state) && c.followUp.date <= TODAY

export const pendingStatements = (st, id) => st.statements.filter((s) => s.complaintId === id && s.review === 'pending')

export function matches(filter, c, st) {
  if (filter === 'due') return dueFollowUp(c)
  if (filter === 'review') return pendingStatements(st, c.id).length > 0
  if (filter === 'confirm') return c.status === 'awaiting_confirmation'
  if (filter === 'overdue') return isUpdatePending(c)
  return true
}

export const filterCounts = (st) => Object.fromEntries(FILTERS.map((f) => [f.value, st.complaints.filter((c) => matches(f.value, c, st)).length]))
