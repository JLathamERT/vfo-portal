// How a scheduled meeting's times read on screen (2026-12-15). Every time arrives as
// a moment (ISO); the zone it is shown in is always given, never the browser's by
// accident. The zones match MEETING_TIMEZONES in the backend's utils/meeting-times.ts.

export const MEETING_ZONES = [
  ['America/New_York', 'Eastern Time'],
  ['America/Chicago', 'Central Time'],
  ['America/Denver', 'Mountain Time'],
  ['America/Phoenix', 'Arizona Time'],
  ['America/Los_Angeles', 'Pacific Time'],
  ['America/Anchorage', 'Alaska Time'],
  ['Pacific/Honolulu', 'Hawaii Time'],
]

// Starts are offered every quarter hour (SLOT_STEP_MINUTES in the backend's utils/meeting-times.ts).
const STEP_MS = 15 * 60000

/** Starts (ms) as the blocks of time they fill: [{ from, to }], `to` being when the last one ends. */
export function blocksOf(starts, minutes) {
  const blocks = []
  let last = -Infinity
  for (const at of [...starts].sort((a, b) => a - b)) {
    if (at - last > STEP_MS) blocks.push({ from: at, to: 0 })
    blocks[blocks.length - 1].to = at + minutes * 60000
    last = at
  }
  return blocks
}

/** The zone this browser is set to, or Eastern when it won't say. */
export function browserZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/New_York'
  } catch {
    return 'America/New_York'
  }
}

/** "Eastern Time"; a zone outside our list by its own name ("London", "India Standard Time"). */
export function zoneLabel(zone) {
  const ours = MEETING_ZONES.find(([key]) => key === zone)
  if (ours) return ours[1]
  try {
    const part = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'longGeneric' }).formatToParts(new Date()).find(p => p.type === 'timeZoneName')
    if (part?.value) return part.value
  } catch { /* an old browser: the zone's own name below */ }
  return String(zone).split('/').pop().replace(/_/g, ' ')
}

const fmt = (iso, timeZone, options) => new Intl.DateTimeFormat('en-US', { timeZone, ...options }).format(new Date(iso)).replace(/ /g, ' ')

/** "Tuesday, January 12" */
export const dayText = (iso, zone) => fmt(iso, zone, { weekday: 'long', month: 'long', day: 'numeric' })
/** A calendar tile's two lines: { month: 'DEC', day: '17' } */
export const dateTile = (iso, zone) => ({ month: fmt(iso, zone, { month: 'short' }).toUpperCase(), day: fmt(iso, zone, { day: 'numeric' }) })
/** "10:00 AM" */
export const timeText = (iso, zone) => fmt(iso, zone, { hour: 'numeric', minute: '2-digit' })
/** The day and time a zone's clock shows, as form fields hold them: { day: '2026-12-22', time: '14:30' } */
export function clockAt(iso, zone) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(iso))
  const p = Object.fromEntries(parts.map(x => [x.type, x.value]))
  return { day: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` }
}
/** "Tuesday, January 12 at 10:00 AM" */
export const whenText = (iso, zone) => `${dayText(iso, zone)} at ${timeText(iso, zone)}`

/**
 * A time as a client reads it, one line per zone with its start and end, the same as in the
 * email (Jake, 2026-12-17): Eastern and Pacific always, after the reader's own zone when it is neither.
 * [{ label: 'Eastern', text: '1:00 PM to 2:00 PM', own: true }]
 */
export function zoneLines(iso, minutes, zone) {
  const end = new Date(Date.parse(iso) + minutes * 60000).toISOString()
  const day = z => fmt(iso, z, { month: 'short', day: 'numeric' })
  const lines = ['America/New_York', 'America/Los_Angeles'].map(z => [zoneLabel(z), z])
  const own = zoneLabel(zone)
  if (!lines.some(([label]) => label === own)) lines.unshift([own, zone])
  return lines.map(([label, z]) => ({
    label: label.replace(/ Time$/, ''),
    text: `${day(z) === day(zone) ? '' : `${day(z)}, `}${timeText(iso, z)} to ${timeText(end, z)}`,
    own: label === own,
  }))
}

/** [{ day: 'Tuesday, January 12', times: [item] }] in time order. `get(item)` is its moment. */
export function groupByDay(items, zone, get = t => t.start_at) {
  const days = []
  for (const item of [...items].sort((a, b) => Date.parse(get(a)) - Date.parse(get(b)))) {
    const day = dayText(get(item), zone)
    if (days[days.length - 1]?.day !== day) days.push({ day, times: [] })
    days[days.length - 1].times.push(item)
  }
  return days
}
