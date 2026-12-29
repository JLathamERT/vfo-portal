// Team Time Off: how hours are written everywhere (spec Behaviour 5). A day is always
// 8 hours; days are rounded to two decimals with no trailing zeros, and a negative
// balance keeps its minus sign: "120 hours (15 days)", "12 hours (1.5 days)",
// "1 hour (0.13 days)", "-4 hours (-0.5 days)".

export const HOURS_PER_DAY = 8

export function daysText(hours) {
  const days = Math.round((Number(hours) / HOURS_PER_DAY) * 100) / 100
  return `${days} ${Math.abs(days) === 1 ? 'day' : 'days'}`
}

export function hoursText(hours) {
  const h = Number(hours) || 0
  return `${h} ${Math.abs(h) === 1 ? 'hour' : 'hours'}`
}

export function hoursAndDays(hours) {
  return `${hoursText(hours)} (${daysText(hours)})`
}
