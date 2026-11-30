// The call outcome and the auto-generated summary are built from the engine's recorded FACTS
// (what was told, what was saved), never from free text, so a summary can't invent anything.
import { LANGS } from './i18n.js'

export const OUTCOMES = {
  completed: 'Completed',
  no_answer: 'No answer',
  wrong_person: 'Wrong person',
  verification_failed: 'Verification failed',
  dropped: 'Ended early',
  in_progress: 'In progress',
}

/** Outcome of a call that connected. */
export function outcomeOf(report) {
  if (report.outcome) return report.outcome // 'wrong_person' | 'verification_failed'
  const did =
    report.updateTold || report.noUpdateTold || report.reviewPeriodTold || report.resolution || report.statements.length
  return report.verified && did ? 'completed' : 'dropped'
}

const mmss = (s) => `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`

export function buildSummary({ direction, durationS, report, outcome }) {
  const parts = [
    `${direction === 'outbound' ? 'Outbound follow-up' : 'Inbound'} call, ${mmss(durationS)}, ${LANGS[report.lang].english}.`,
  ]
  if (outcome === 'no_answer') return `${parts[0]} The citizen did not answer.`
  if (report.identity === 'no') parts.push('Wrong person answered; nothing about the grievance was shared.')
  else if (!report.verified) parts.push('Identity was not verified; nothing about the grievance was shared.')
  else {
    parts.push('Identity verified.')
    if (report.reviewPeriodTold) parts.push('Explained that the grievance is still in its review period.')
    if (report.updateTold) parts.push(`Explained official update ${report.updateTold}.`)
    if (report.noUpdateTold) parts.push('Told the citizen there is no new official update.')
    if (report.nudged) parts.push('Officials were nudged for an update.')
    if (report.resolution === 'confirmed') parts.push('Citizen explicitly confirmed the issue is resolved; grievance closed.')
    if (report.resolution === 'unresolved') parts.push('Citizen says the issue is NOT resolved; explanation sent for official review and the grievance stays open.')
    if (report.resolution === 'ambiguous') parts.push('Resolution answer was unclear; left awaiting confirmation.')
    if (report.statements.length) {
      parts.push(`${report.statements.length} citizen statement${report.statements.length > 1 ? 's' : ''} recorded (${report.statements.join(', ')}), pending official review.`)
    }
  }
  if (outcome === 'dropped') parts.push('The call ended before it was completed.')
  return parts.join(' ')
}
