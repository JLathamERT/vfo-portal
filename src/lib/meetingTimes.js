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
/** "Tuesday, January 12 at 10:00 AM" */
export const whenText = (iso, zone) => `${dayText(iso, zone)} at ${timeText(iso, zone)}`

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
