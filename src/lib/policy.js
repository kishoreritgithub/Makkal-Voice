// Department rules. There is no live grievance system behind Makkal Voice, so the synthetic
// data and this file define them. Real departments configure their own values; nothing here is a
// claim about any real department's service levels.
import { DEMO_NOW, daysSince, ymdOf } from './clock.js'

export const OVERDUE_DAYS = 7

// "Update pending": not closed, and the last official update (or filing date, if none) is older
// than OVERDUE_DAYS calendar days.
export const isUpdatePending = (c, now = DEMO_NOW) =>
  !!c && c.status !== 'resolved' && c.status !== 'awaiting_confirmation' &&
  daysSince(c.lastUpdate || c.filed, now) > OVERDUE_DAYS

export const DEPARTMENT = {
  name: 'Demo Municipal Department (synthetic)',
  minWorkingDays: 5, // a routine status enquiry becomes eligible after this many working days
  maxWorkingDays: 21, // target ceiling for resolution
  workingWeekdays: [1, 2, 3, 4, 5], // Mon-Fri (0 = Sunday)
  holidays: ['2026-12-25'], // official off-days (synthetic)
  // outbound follow-up calling windows: one attempt in each
  callWindows: [
    { id: 1, from: '09:00', to: '12:00', label: '9:00 AM – 12:00 PM' },
    { id: 2, from: '12:00', to: '15:00', label: '12:00 PM – 3:00 PM' },
    { id: 3, from: '15:00', to: '18:00', label: '3:00 PM – 6:00 PM' },
  ],
}

const dayOfWeek = (ymd) => {
  const [y, m, d] = ymd.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay()
}
const addDays = (ymd, n) => {
  const [y, m, d] = ymd.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

export const isWorkingDay = (ymd, dept = DEPARTMENT) =>
  dept.workingWeekdays.includes(dayOfWeek(ymd)) && !dept.holidays.includes(ymd)

/** The date that is `n` WORKING days after `ymd` (off-days never count). */
export function addWorkingDays(ymd, n, dept = DEPARTMENT) {
  let cur = ymd
  let left = n
  while (left > 0) {
    cur = addDays(cur, 1)
    if (isWorkingDay(cur, dept)) left--
  }
  return cur
}

/** Working days elapsed after `fromYmd`, up to and including `toYmd`. */
export function workingDaysBetween(fromYmd, toYmd, dept = DEPARTMENT) {
  let n = 0
  for (let cur = addDays(fromYmd, 1); cur <= toYmd; cur = addDays(cur, 1)) if (isWorkingDay(cur, dept)) n++
  return n
}

export const nextWorkingDay = (ymd, dept = DEPARTMENT) => addWorkingDays(ymd, 1, dept)

// ---- review period: before this date a routine status enquiry is not yet eligible
export const eligibleOn = (c, dept = DEPARTMENT) => addWorkingDays(c.filed, dept.minWorkingDays, dept)
export const withinReviewPeriod = (c, now = DEMO_NOW, dept = DEPARTMENT) =>
  !!c && c.status !== 'resolved' && ymdOf(now) < eligibleOn(c, dept)
export const workingDaysWaiting = (c, now = DEMO_NOW, dept = DEPARTMENT) =>
  workingDaysBetween(c.filed, ymdOf(now), dept)

// ---- call windows
export function windowAt(nowIso = DEMO_NOW, dept = DEPARTMENT) {
  const hm = nowIso.slice(11, 16)
  return dept.callWindows.find((w) => hm >= w.from && hm < w.to) || null
}
export const windowById = (id, dept = DEPARTMENT) => dept.callWindows.find((w) => w.id === id) || null
