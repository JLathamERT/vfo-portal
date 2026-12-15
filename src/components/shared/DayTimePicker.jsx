import { useEffect, useState } from 'react'
import { groupByDay, timeText } from '../../lib/meetingTimes'
import { useIsPhone } from '../../lib/useMediaQuery'
import TimeDropdown from './TimeDropdown'

// Saying when you could meet (2026-12-15, Jake): click the days you are free on a
// calendar, then pick a start for each from a dropdown like Zoom's; the end is worked out
// from the meeting's length. A day can have several starts, or All day for any of them. A
// new day opens on the start of the day before it. At least `minDays` days. Used on the
// emailed /meeting-times page and by an organizer whose own calendar isn't connected.
//
// times: [{ id, start_at }], the start times on offer; chosen: ids; onChange(ids). Days
// and times are in `zone`. Keep `times` the same array between renders (useMemo).

const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const keyIn = (ms, zone) => new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms))
const addDays = (key, n) => { const d = new Date(`${key}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
const weekday = key => new Date(`${key}T00:00:00Z`).getUTCDay()
const inWords = (key, options) => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...options }).format(new Date(`${key}T00:00:00Z`))
const clock = (ms, zone) => timeText(new Date(ms).toISOString(), zone)
const ms = t => Date.parse(t.start_at)

/** How many different days these chosen times fall on. */
export const daysChosen = (times, chosen, zone) => {
  const on = new Set(chosen)
  return new Set(times.filter(t => on.has(t.id)).map(t => keyIn(ms(t), zone))).size
}

// rows: { day, from } for one start, { day, all: true } for any start that day.
const idsIn = (times, rows, zone) => times.filter(t => rows.some(r => (r.all ? keyIn(ms(t), zone) === r.day : ms(t) === r.from))).map(t => t.id)

// Times answered before, put back as rows.
function rowsOf(times, chosen, zone) {
  const on = new Set(chosen)
  return groupByDay(times, zone).flatMap(({ times: own }) => {
    const day = keyIn(ms(own[0]), zone)
    const picked = own.filter(t => on.has(t.id))
    return picked.length === own.length && own.length > 1 ? [{ day, all: true }] : picked.map(t => ({ day, from: ms(t) }))
  })
}

export default function DayTimePicker({ times, chosen, onChange, zone, minDays, minutes }) {
  const isPhone = useIsPhone()
  const length = minutes * 60000
  const [rows, setRows] = useState(() => rowsOf(times, chosen, zone))
  // Other dates, people or length: what was picked is matched to the new times.
  useEffect(() => { if (rows.length) onChange(idsIn(times, rows, zone)) }, [times]) // eslint-disable-line react-hooks/exhaustive-deps
  // Another time zone can put a start on a different day.
  useEffect(() => { setRows(now => (now.length ? rowsOf(times, idsIn(times, now, zone), zone) : now)) }, [zone]) // eslint-disable-line react-hooks/exhaustive-deps

  const days = groupByDay(times, zone).map(d => ({ key: keyIn(ms(d.times[0]), zone), starts: d.times.map(ms) }))
  if (!days.length) return null
  const byKey = Object.fromEntries(days.map(d => [d.key, d]))
  const of = d => rows.filter(r => r.day === d.key).sort((a, b) => (a.from || 0) - (b.from || 0))
  const picked = days.filter(d => of(d).length)
  const done = daysChosen(times, chosen, zone)
  const enough = done >= minDays

  function save(next) {
    setRows(next)
    onChange(idsIn(times, next, zone))
  }
  const others = d => rows.filter(r => r.day !== d.key)
  // The start on this day nearest a clock time, leaving out ones already used.
  function nearest(d, time, used = []) {
    const mins = label => { const [, h, m, half] = label.match(/(\d+):(\d+) (AM|PM)/); return (h % 12 + (half === 'PM' ? 12 : 0)) * 60 + Number(m) }
    const free = d.starts.filter(q => !used.includes(q))
    return free.reduce((best, q) => (best === undefined || Math.abs(mins(clock(q, zone)) - mins(time)) < Math.abs(mins(clock(best, zone)) - mins(time)) ? q : best), undefined)
  }
  function oneStart(d) {
    const timed = rows.filter(r => r.from && r.day !== d.key).sort((a, b) => a.from - b.from)
    const before = timed.filter(r => r.day < d.key).pop() || timed[0]
    return { day: d.key, from: nearest(d, before ? clock(before.from, zone) : '9:00 AM') }
  }
  const toggleDay = d => save(of(d).length ? others(d) : [...rows, oneStart(d)])
  function addRow(d) {
    const own = of(d)
    const from = nearest(d, clock(own[own.length - 1].from + length, zone), own.map(r => r.from))
    if (from !== undefined) save([...rows, { day: d.key, from }])
  }

  // Whole weeks, Sunday to Saturday, from the first day asked about to the last.
  const first = addDays(days[0].key, -weekday(days[0].key))
  const last = addDays(days[days.length - 1].key, 6 - weekday(days[days.length - 1].key))
  const cells = []
  for (let k = first; k <= last; k = addDays(k, 1)) cells.push(k)
  const months = [...new Set(days.map(d => inWords(d.key, { month: 'long' })))].join(' and ')

  const heading = { fontSize: '14.5px', fontWeight: 700, color: 'var(--vfo-ink)' }
  const textButton = { border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', fontFamily: 'Inter, sans-serif', fontSize: '13px', fontWeight: 600, color: 'var(--vfo-link)' }
  return (
    <div>
      <div role="status" style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap', marginBottom: '14px' }}>
        <span style={{ fontSize: '14px', color: 'var(--vfo-muted)' }}>Click at least {minDays} {minDays === 1 ? 'day' : 'days'} you're free, then set your start times.</span>
        <span style={{ fontSize: '14px', fontWeight: 700, color: enough ? 'var(--vfo-success-text)' : 'var(--vfo-ink)' }}>{enough ? `${done} ${done === 1 ? 'day' : 'days'} chosen` : `${done} of ${minDays} days`}</span>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: isPhone ? '1fr' : 'minmax(0, 1fr) minmax(0, 1fr)', gap: isPhone ? '22px' : '30px' }}>
        <div>
          <div style={{ ...heading, marginBottom: '10px' }}>{months}</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: '4px' }}>
            {WEEK.map(d => <div key={d} aria-hidden="true" style={{ textAlign: 'center', fontSize: '11px', fontWeight: 700, color: 'var(--vfo-faint)', paddingBottom: '4px' }}>{d}</div>)}
            {cells.map((k, i) => {
              const d = byKey[k]
              const number = Number(k.slice(8))
              if (!d) return <div key={k} aria-hidden="true" style={{ height: '44px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '14px', color: 'var(--vfo-faint)', opacity: 0.45 }}>{number}</div>
              const on = rows.some(r => r.day === k)
              return (
                <button key={k} type="button" onClick={() => toggleDay(d)} aria-pressed={on} aria-label={inWords(k, { weekday: 'long', month: 'long', day: 'numeric' })}
                  style={{ height: '44px', padding: 0, borderRadius: '8px', cursor: 'pointer', fontFamily: 'Inter, sans-serif', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box', border: `1px solid ${on ? '#125ecc' : 'var(--vfo-border-strong)'}`, background: on ? '#125ecc' : 'var(--vfo-card)', color: on ? '#fff' : 'var(--vfo-ink)' }}>
                  <span style={{ fontSize: '15px', fontWeight: 700, lineHeight: 1.15 }}>{number}</span>
                  {/* The month is named where it starts, as on a wall calendar. */}
                  {i > 0 && number === 1 && <span style={{ fontSize: '10px', lineHeight: 1.1 }}>{inWords(k, { month: 'short' })}</span>}
                </button>
              )
            })}
          </div>
        </div>

        <div>
          <div style={{ ...heading, marginBottom: '10px' }}>Your times</div>
          {!picked.length && <div style={{ fontSize: '14px', color: 'var(--vfo-faint)', lineHeight: 1.55 }}>Click a day on the calendar and its times show here.</div>}
          {picked.map((d, n) => {
            const own = of(d)
            const all = !!own[0].all
            const used = own.map(r => r.from)
            return (
              <div key={d.key} style={{ borderTop: n ? '1px solid var(--vfo-border)' : 'none', padding: n ? '13px 0' : '0 0 13px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', marginBottom: '8px' }}>
                  <span style={{ fontSize: '14px', fontWeight: 700, color: 'var(--vfo-ink)' }}>{inWords(d.key, { weekday: 'long', month: 'short', day: 'numeric' })}</span>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', color: 'var(--vfo-ink)', cursor: 'pointer', whiteSpace: 'nowrap' }}>
                    <input type="checkbox" checked={all} onChange={() => save([...others(d), all ? oneStart(d) : { day: d.key, all: true }])} style={{ width: '15px', height: '15px', margin: 0, accentColor: 'var(--vfo-primary)' }} />
                    All day
                  </label>
                </div>
                {all && (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '9px', minHeight: '38px' }}>
                    <span style={{ fontSize: '14px', color: 'var(--vfo-muted)' }}>Any time that day</span>
                    <Remove onClick={() => save(others(d))} label={`Remove ${inWords(d.key, { month: 'long', day: 'numeric' })}`} />
                  </div>
                )}
                {!all && own.map(r => (
                  <div key={r.from} style={{ display: 'flex', alignItems: 'center', gap: '9px', marginBottom: '7px' }}>
                    <TimeDropdown label="Start" value={r.from} options={d.starts.filter(q => q === r.from || !used.includes(q)).map(q => ({ value: q, label: clock(q, zone) }))} onChange={from => save(rows.map(x => (x === r ? { ...x, from } : x)))} />
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="var(--vfo-muted)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }} role="img" aria-label="to"><path d="M4 12h16M14 6l6 6-6 6" /></svg>
                    <span style={{ flex: '1 1 0', minWidth: 0, maxWidth: '116px', boxSizing: 'border-box', padding: '10px 4px', textAlign: 'center', fontSize: '14px', fontWeight: 600, whiteSpace: 'nowrap', color: 'var(--vfo-muted)', background: 'var(--vfo-tint)', borderRadius: '10px' }}>{clock(r.from + length, zone)}</span>
                    <Remove onClick={() => save(rows.filter(x => x !== r))} label={`Remove ${clock(r.from, zone)} on ${inWords(d.key, { month: 'long', day: 'numeric' })}`} />
                  </div>
                ))}
                {!all && own.length < d.starts.length && <button type="button" onClick={() => addRow(d)} style={textButton}>Add another time</button>}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

function Remove({ onClick, label }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title="Remove"
      style={{ border: 'none', background: 'transparent', color: 'var(--vfo-muted)', fontSize: '20px', lineHeight: 1, width: '30px', height: '34px', padding: 0, cursor: 'pointer', flexShrink: 0 }}>×</button>
  )
}
