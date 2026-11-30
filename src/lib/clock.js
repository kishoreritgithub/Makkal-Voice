// Fixed demo clock so every status line ("24 days", "10:15", "yesterday") is reproducible.
export const DEMO_NOW = '2026-11-26T10:15'

const dayNum = (ymd) => {
  const [y, m, d] = ymd.slice(0, 10).split('-').map(Number)
  return Date.UTC(y, m - 1, d) / 86400000
}
const minuteNum = (iso) => {
  const [date, time = '00:00'] = iso.split('T')
  const [h, mi] = time.split(':').map(Number)
  return dayNum(date) * 1440 + h * 60 + mi
}

export const ymdOf = (iso = DEMO_NOW) => iso.slice(0, 10)
export const hhmm = (iso) => iso.slice(11, 16)
export const daysBetween = (fromYmd, toYmd) => Math.round(dayNum(toYmd) - dayNum(fromYmd))
export const daysSince = (ymd, now = DEMO_NOW) => daysBetween(ymd, ymdOf(now))
export const hoursSince = (iso, now = DEMO_NOW) => (minuteNum(now) - minuteNum(iso)) / 60
export const calendarDaysAgo = (iso, now = DEMO_NOW) => daysBetween(ymdOf(iso), ymdOf(now))
