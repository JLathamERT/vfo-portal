// The charge schedule of a recurring VFO Specialist Revenue plan: monthly on its
// charge day, or quarterly on its charge day in the months of its quarter cycle
// (1 = Jan/Apr/Jul/Oct, 2 = Feb/May/Aug/Nov, 3 = Mar/Jun/Sep/Dec; Portal Backlog #49).
// Since 2026-12-22 the admin picks the FIRST charge month (this month to 12 ahead) and the
// plan repeats every 3 months from it; the server stores first_charge_on.
// The backend's copy of these rules is utils/recurring-schedule.ts and the first-charge
// rule is actions/specialist-revenue/recurring-checkout.ts (edge repo): keep them in step.
import { ordinal } from './ordinal'

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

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

/** The quarter cycle (1-3) whose months include month index m (0-11). */
export function cycleOfMonth(m) {
  return (Number(m) % 3) + 1
}

/** 'YYYY-MM' of the month `now` is in (the admin's own calendar). */
export function currentMonthKey(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

/** This month and the next 12, as [{ value: 'YYYY-MM', label: 'December 2026' }]. */
export function firstMonthOptions(now = new Date()) {
  const out = []
  let y = now.getFullYear()
  let m = now.getMonth()
  for (let i = 0; i < 13; i++) {
    out.push({ value: `${y}-${String(m + 1).padStart(2, '0')}`, label: `${MONTHS[m]} ${y}` })
    m += 1
    if (m > 11) { m = 0; y += 1 }
  }
  return out
}

/** 'YYYY-MM-DD' moved on by n months (the charge day is 1-20, so it always exists). */
function addMonths(iso, n) {
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number)
  const abs = y * 12 + (m - 1) + n
  return `${Math.floor(abs / 12)}-${String((abs % 12) + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

/**
 * The first charge of a quarterly plan starting in `monthKey` ('YYYY-MM') on `day`: that
 * date, or 3, 6... months on while its 1pm Eastern (17:00 UTC) is less than 2 hours away.
 * The backend's firstQuarterlyCharge (utils/recurring-schedule.ts) is the same rule.
 */
export function firstQuarterlyCharge(monthKey, day, now = new Date()) {
  const [y, m] = String(monthKey || '').split('-').map(Number)
  const d = Number(day) || 1
  if (!y || !m) return null
  const minTime = now.getTime() + 2 * 3600 * 1000
  let iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
  for (let guard = 0; guard < 400; guard++) {
    const [yy, mm] = iso.split('-').map(Number)
    if (Date.UTC(yy, mm - 1, d, 17, 0, 0) >= minTime) break
    iso = addMonths(iso, 3)
  }
  return iso
}

/** `n` quarterly charge dates from the first one: ['2027-03-01', '2027-06-01', ...]. */
export function quarterlyDatesFrom(firstIso, n = 4) {
  return firstIso ? Array.from({ length: n }, (_, i) => addMonths(firstIso, i * 3)) : []
}
