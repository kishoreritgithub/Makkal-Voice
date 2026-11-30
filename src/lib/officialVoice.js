// Voice commands for OFFICIALS on the dashboard. Pure parsing, no side effects:
//   read / search / navigate  -> executed straight away
//   anything that changes a record (publish, schedule, review, mark complete) -> the dashboard
//   shows a confirmation first, so a misheard command can never silently save or close anything.
import { extractDigits } from './digits.js'

export const COMMAND_HELP = [
  '“Find grievance 04817”',
  '“Show overdue complaints” · “awaiting confirmation” · “needs review” · “follow-ups due” · “show all”',
  '“Start a follow-up call for 05230”',
  '“Schedule another follow-up tomorrow”',
  '“Dictate a note” (then edit it, review, confirm)',
  '“Confirm” / “Cancel” for the box on screen',
]

export function parseOfficialCommand(text) {
  const t = (text || '').toLowerCase().trim()
  if (!t) return { type: 'none' }
  const words = t.split(/\s+/)

  // a bare yes/no only answers the confirmation box
  if (words.length <= 3 && /^(confirm|yes|yeah|yep|go ahead|do it|save it|publish it|okay|ok)\b/.test(t)) return { type: 'confirm' }
  if (words.length <= 3 && /^(cancel|no|nope|stop|never ?mind|discard|don'?t)\b/.test(t)) return { type: 'cancel' }

  const digits = extractDigits(text)
  const id = digits.length >= 5 ? `TN-2026-${digits.slice(-5)}` : null

  if (/\bschedule\b|\banother follow[- ]?up\b|\bset (a )?follow[- ]?up\b/.test(t)) {
    const when = /next week/.test(t) ? 'next_week' : /today/.test(t) ? 'today' : 'tomorrow'
    return { type: 'schedule', id, when }
  }
  if (/\b(start|make|place|begin|do)\b.*\bcall\b|\bfollow[- ]?up call\b|\bcall the citizen\b/.test(t)) return { type: 'call', id }
  if (/\b(dictate|take (a )?note|write (a )?note|add (a )?note|note down)\b/.test(t)) return { type: 'dictate' }

  if (/overdue|waiting too long|delayed|update awaited|no update/.test(t)) return { type: 'filter', filter: 'overdue' }
  if (/(awaiting|pending|waiting for).*(confirmation|citizen)|confirmation/.test(t)) return { type: 'filter', filter: 'confirm' }
  if (/needs? review|pending review|citizen statements?|citizen says|unresolved|to review/.test(t)) return { type: 'filter', filter: 'review' }
  if (/follow[- ]?ups? (due|today)|due today|calls? due/.test(t)) return { type: 'filter', filter: 'due' }
  if (/\b(show|list)\b.*\b(all|everything)\b|^all\b|clear (the )?filter/.test(t)) return { type: 'filter', filter: 'all' }

  if (id && /\b(find|open|show|go to|search|look up|pull up|grievance|complaint|case)\b/.test(t)) return { type: 'find', id }
  return { type: 'unknown' }
}
