// The charge schedule of a recurring VFO Specialist Revenue plan: monthly on its
// charge day, or quarterly on its charge day in the months of its quarter cycle
// (1 = Jan/Apr/Jul/Oct, 2 = Feb/May/Aug/Nov, 3 = Mar/Jun/Sep/Dec; Portal Backlog #49).
// The backend's copy of these rules is utils/recurring-schedule.ts and the first-charge
// rule is actions/specialist-revenue/recurring-checkout.ts (edge repo): keep them in step.
import { ordinal } from './ordinal'

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

export const QUARTER_CYCLES = [
  { value: 1, label: 'January, April, July, October' },
  { value: 2, label: 'February, May, August, November' },
  { value: 3, label: 'March, June, September, December' },
]

export function isQuarterly(plan) {
  return plan?.billing_interval === 'quarter'
}

/** Month indexes (0-11) of a quarter cycle. */
export function cycleMonthIndexes(cycle) {
  const first = Math.min(Math.max(Math.trunc(Number(cycle)) || 1, 1), 3) - 1
  return [first, first + 3, first + 6, first + 9]
}

/** ['January', 'April', 'July', 'October'] or, short, ['Jan', 'Apr', 'Jul', 'Oct']. */
export function cycleMonths(cycle, short = false) {
  return cycleMonthIndexes(cycle).map(m => (short ? MONTHS[m].slice(0, 3) : MONTHS[m]))
}

/** "January, April, July and October" */
export function joinMonths(names, last = 'and') {
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} ${last} ${names[names.length - 1]}` : (names[0] || '')
}

/** "the 5th of each month" / "the 5th of January, April, July and October" */
export function scheduleText(interval, cycle, day) {
  const d = ordinal(Number(day) || 1)
  return interval === 'quarter' ? `the ${d} of ${joinMonths(cycleMonths(cycle))}` : `the ${d} of each month`
}

/**
 * The next `n` charge dates if setup finished at `now`, by the checkout's rule: a
 * charge day counts when its 1pm Eastern (17:00 UTC) is at least 2 hours away.
 * Returns calendar dates as 'YYYY-MM-DD'.
 */
export function nextChargeDates(interval, cycle, day, n = 4, now = new Date()) {
  const chargeDay = Number(day) || 1
  const months = interval === 'quarter' ? cycleMonthIndexes(cycle) : null
  const minTime = now.getTime() + 2 * 3600 * 1000
  let y = now.getUTCFullYear()
  let m = now.getUTCMonth()
  const out = []
  for (let guard = 0; out.length < n && guard < 60; guard++) {
    if (!months || months.includes(m)) {
      const occ = Date.UTC(y, m, chargeDay, 17, 0, 0)
      if (out.length > 0 || occ >= minTime) {
        out.push(`${y}-${String(m + 1).padStart(2, '0')}-${String(chargeDay).padStart(2, '0')}`)
      }
    }
    m += 1
    if (m > 11) { m = 0; y += 1 }
  }
  return out
}

/** 'YYYY-MM-DD' → "January 5, 2027" */
export function longDate(iso) {
  const [y, m, d] = String(iso || '').slice(0, 10).split('-').map(Number)
  if (!y || !m || !d) return ''
  return `${MONTHS[m - 1]} ${d}, ${y}`
}
