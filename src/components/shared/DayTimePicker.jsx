import { useLayoutEffect, useRef, useState } from 'react'
import { blocksOf, groupByDay, timeText, zoneLabel } from '../../lib/meetingTimes'
import { useIsPhone } from '../../lib/useMediaQuery'
import TimeDropdown from './TimeDropdown'

// Saying when you are free (2026-12-16, Jake: "just do a normal format"), laid out like
// Calendly's availability: every day on offer is a row, all on screen at once. Check a day
// and set from and to; the + adds a second stretch to the same day. Any time of
// day can be set: the first day only starts from 9:00 AM to 5:00 PM, and the next ones from
// what was last set. A meeting can start anywhere it still
// fits inside the hours. Used on the emailed /meeting-times page and by an organizer whose
// own calendar isn't connected.
//
// times: [{ id, start_at, works_for? }], the starts on offer; chosen: ids; onChange(ids).
// Days and times are in `zone`. Keep `times` the same array between renders (useMemo).
// works_for = who else has said they are free then, shown on the day's row. `whole`: a day
// always opens on everything on offer, for times somebody else has already narrowed down.
// `keepHours`: after a change of zone 9:00 AM to 5:00 PM is still 9:00 AM to 5:00 PM, now on
// the new zone's clock. Without it the moments stay put and the hours shown move.

const NINE = 9 * 60, FIVE = 17 * 60
const keyIn = (ms, zone) => new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms))
const inWords = (key, options) => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...options }).format(new Date(`${key}T00:00:00Z`))
const clock = (ms, zone) => timeText(new Date(ms).toISOString(), zone)
const minsOf = (ms, zone) => { const [, h, m, half] = clock(ms, zone).match(/(\d+):(\d+)\s(AM|PM)/); return (h % 12 + (half === 'PM' ? 12 : 0)) * 60 + Number(m) }
const ms = t => Date.parse(t.start_at)
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

/** How many different days these chosen times fall on. */
export const daysChosen = (times, chosen, zone) => {
  const on = new Set(chosen)
  return new Set(times.filter(t => on.has(t.id)).map(t => keyIn(ms(t), zone))).size
}

// blocks: [{ from, to }]. A start counts when the whole meeting fits inside one.
const idsIn = (times, blocks, length) => times.filter(t => blocks.some(b => ms(t) >= b.from && ms(t) + length <= b.to)).map(t => t.id)
// Each day by itself, so a block always belongs to the day it is listed under.
function blocksFrom(times, chosen, minutes, zone) {
  const on = new Set(chosen)
  return groupByDay(times.filter(t => on.has(t.id)), zone).flatMap(d => blocksOf(d.times.map(ms), minutes))
}
const weekend = key => [0, 6].includes(new Date(`${key}T00:00:00Z`).getUTCDay())

export default function DayTimePicker({ times, chosen, onChange, zone, minDays, minutes, whole = false, keepHours = false }) {
  const isPhone = useIsPhone()
  const length = minutes * 60000
  const [blocks, setBlocks] = useState(() => blocksFrom(times, chosen, minutes, zone))
  const lastSet = useRef(null)
  const shownIn = useRef(zone)
  const allDays = groupByDay(times, zone).map(d => ({ key: keyIn(ms(d.times[0]), zone), times: d.times, starts: d.times.map(ms) }))
  // Midnight on Monday in one zone is still Sunday in the next: those few hours are no day of their own.
  const days = whole ? allDays : allDays.filter(d => !weekend(d.key))
  const dayOf = b => keyIn(b.from, zone)
  const of = d => blocks.filter(b => dayOf(b) === d.key).sort((a, b) => a.from - b.from)
  const others = d => blocks.filter(b => dayOf(b) !== d.key)
  const picked = days.filter(d => of(d).length)
  const least = Math.max(1, minDays)

  // Other dates, people or length, or another zone: what was picked is matched to the new days.
  // Before the screen is drawn, so the hours never show on the wrong clock for a moment.
  useLayoutEffect(() => {
    const was = shownIn.current
    shownIn.current = zone
    if (!blocks.length) return
    if (!keepHours || whole || was === zone) { save(blocksFrom(times, idsIn(times, blocks, length), minutes, zone)); return }
    save(blocks.flatMap(b => {
      const d = days.find(x => x.key === keyIn(b.from, was))
      return d ? fit(d, ...hoursOf(b, was)) : []
    }))
  }, [times, zone]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!days.length) return null

  function save(next) {
    setBlocks(next)
    onChange(idsIn(times, next, length))
  }
  // A block as minutes past midnight: [from, to].
  function hoursOf(b, z) { const from = minsOf(b.from, z); return [from, from + (b.to - b.from) / 60000] }
  // These hours of this day, as far as it has them.
  function fit(d, from, to) {
    const inside = d.starts.filter(s => minsOf(s, zone) >= from && minsOf(s, zone) + minutes <= to)
    return inside.length ? [{ from: inside[0], to: inside[inside.length - 1] + length }] : []
  }
  function opening(d) {
    const all = blocksOf(d.starts, minutes)
    if (whole) return all
    const model = picked.find(p => p.key === lastSet.current) || picked[picked.length - 1]
    const hours = model ? of(model).map(b => hoursOf(b, zone)) : [[NINE, FIVE]]
    const copied = hours.flatMap(h => fit(d, ...h))
    return copied.length ? copied : all
  }
  const toggleDay = d => save(of(d).length ? others(d) : [...blocks, ...opening(d)])
  // Where a block on this day can start and end without running into its others.
  const startsFor = (d, b) => d.starts.filter(s => of(d).every(o => o === b || s + length <= o.from || s >= o.to))
  function endsFor(d, b) {
    const next = Math.min(...of(d).filter(o => o.from > b.from).map(o => o.from))
    return d.starts.filter(s => s >= b.from && s + length <= next).map(s => s + length)
  }
  function change(d, b, to) { lastSet.current = d.key; save(blocks.map(x => (x === b ? to : x))) }
  function setStart(d, b, from) {
    const ends = endsFor(d, { ...b, from })
    change(d, b, { from, to: ends.includes(b.to) ? b.to : ends[0] })
  }
  function addBlock(d) {
    const own = of(d), open = startsFor(d, null), end = own[own.length - 1].to
    const from = open.find(s => s >= end + 60 * 60000) ?? open.find(s => s >= end) ?? open[0]
    lastSet.current = d.key
    save([...blocks, { from, to: from + length }])
  }
  // Who else is free that day, and when.
  function othersOn(d) {
    const who = [...new Set(d.times.flatMap(t => t.works_for || []))]
    return who.map(name => `${name} is free ${blocksOf(d.times.filter(t => t.works_for?.includes(name)).map(ms), minutes).map(b => `${clock(b.from, zone)} to ${clock(b.to, zone)}`).join(', ')}`)
  }

  const iconButton = { border: 'none', background: 'transparent', color: 'var(--vfo-muted)', fontSize: '20px', lineHeight: 1, width: '30px', height: '34px', padding: 0, cursor: 'pointer', flexShrink: 0, fontFamily: 'Inter, sans-serif' }
  return (
    <div>
      <div role="status" style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '6px 16px', flexWrap: 'wrap', marginBottom: '12px' }}>
        <span style={{ fontSize: '14px', color: 'var(--vfo-muted)', lineHeight: 1.5 }}>{whole ? 'Check the days you could do, then set the hours that work.' : `Check at least ${plural(least, 'day')} and set the hours you're free.`} We'll book {minutes} minutes somewhere in them.</span>
        {minDays > 0 && <span style={{ fontSize: '14px', fontWeight: 700, color: picked.length >= least ? 'var(--vfo-success-text)' : 'var(--vfo-ink)' }}>{picked.length >= least ? `${plural(picked.length, 'day')} chosen` : `${picked.length} of ${plural(least, 'day')}`}</span>}
      </div>

      {days.map(d => {
        const own = of(d), on = own.length > 0
        const name = inWords(d.key, { weekday: 'long', month: 'long', day: 'numeric' })
        return (
          <div key={d.key} style={{ display: 'flex', flexDirection: isPhone ? 'column' : 'row', gap: isPhone ? '0' : '16px', borderTop: '1px solid var(--vfo-border)', padding: '9px 0' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '12px', width: isPhone ? '100%' : '190px', height: '40px', flexShrink: 0, cursor: 'pointer' }}>
              <input type="checkbox" checked={on} onChange={() => toggleDay(d)} aria-label={name} style={{ width: '18px', height: '18px', accentColor: 'var(--vfo-primary)', flexShrink: 0, margin: 0 }} />
              <span>
                <span style={{ display: 'block', fontSize: '14.5px', fontWeight: 700, lineHeight: 1.3, color: 'var(--vfo-ink)' }}>{inWords(d.key, { weekday: 'short', month: 'short', day: 'numeric' })}</span>
                {on && <span style={{ display: 'block', fontSize: '12px', lineHeight: 1.3, color: 'var(--vfo-muted)' }}>{zoneLabel(zone)}</span>}
              </span>
            </label>
            <div style={{ flex: 1, minWidth: 0, paddingLeft: isPhone ? '30px' : 0 }}>
              {!on && !isPhone && <div style={{ fontSize: '14px', lineHeight: '40px', color: 'var(--vfo-faint)' }}>Not free</div>}
              {own.map((b, n) => (
                <div key={n} style={{ display: 'flex', alignItems: 'center', gap: '9px', minHeight: '40px', marginBottom: n < own.length - 1 ? '6px' : 0 }}>
                  <TimeDropdown label={`${name}, free from`} value={b.from} options={startsFor(d, b).map(q => ({ value: q, label: clock(q, zone) }))} onChange={from => setStart(d, b, from)} />
                  <span style={{ fontSize: '14px', color: 'var(--vfo-muted)' }}>to</span>
                  <TimeDropdown label={`${name}, free until`} value={b.to} options={endsFor(d, b).map(q => ({ value: q, label: clock(q, zone) }))} onChange={to => change(d, b, { ...b, to })} />
                  {own.length > 1 && <button type="button" onClick={() => save(blocks.filter(x => x !== b))} aria-label={`Remove ${clock(b.from, zone)} to ${clock(b.to, zone)} on ${name}`} title="Remove these hours" style={iconButton}>×</button>}
                  {n === own.length - 1 && startsFor(d, null).length > 0 && <button type="button" onClick={() => addBlock(d)} aria-label={`Add more hours on ${name}`} title="Add more hours on this day" style={iconButton}>+</button>}
                  {n < own.length - 1 && <span aria-hidden="true" style={{ width: '30px', flexShrink: 0 }} />}
                </div>
              ))}
              {!whole && othersOn(d).map(text => <div key={text} style={{ fontSize: '13px', color: 'var(--vfo-success-text)', lineHeight: 1.45, padding: '2px 0 4px' }}>{text}</div>)}
            </div>
          </div>
        )
      })}
    </div>
  )
}
