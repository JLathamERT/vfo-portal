import { useEffect, useMemo, useRef, useState } from 'react'
import { callApi } from '../../../lib/api'
import { connectMyCalendar, GOOGLE_TICK_HINT, knownCalendar } from '../../../lib/calendarConnect'
import { zoneLabel } from '../../../lib/meetingTimes'
import DayTimePicker, { daysChosen } from '../../shared/DayTimePicker'
import { FormGrid, formInput, formLabel } from '../../shared/ProfileKit'
import { btnOutline, BTN_SMALL } from '../../shared/buttonStyles'
import { Skeleton } from '../../shared/Skeleton'

// When to meet (2026-12-15): the organiser only says which dates to look between. The
// portal reads every connected calendar and finds the times; anyone not connected is
// asked. The one case with boxes to tick is an organiser who is in the meeting and has
// not connected their own calendar, because nobody else can answer for them.
//
// `search` = what the times depend on ({ minutes, timezone, people, organiser_attends }).
// `minDays` = how many days anyone who is asked has to offer; with `onMinDays` the
// organizer sets it here.
// Lifts { from, to, times, ready } through `onChange`.

const pad = n => String(n).padStart(2, '0')
const daysFromNow = n => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
const names = list => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`)
const text = { fontSize: '13.5px', color: 'var(--vfo-ink)', lineHeight: 1.6 }

const asTimes = res => res.slots.map(iso => ({ id: iso, start_at: iso }))
const DAY_CHOICES = [1, 2, 3, 4, 5, 6, 7, 8, 10]

export default function MeetingTimesPicker({ search, hasClient, minDays, onMinDays, onChange }) {
  const [range, setRange] = useState(() => ({ from: daysFromNow(2), to: daysFromNow(15) }))
  const [found, setFound] = useState(null)
  const [chosen, setChosen] = useState([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [connecting, setConnecting] = useState(false)
  const seq = useRef(0)
  const key = JSON.stringify([range, search])

  // Looks again by itself whenever the dates, the length or the people change.
  useEffect(() => {
    const mine = ++seq.current
    setBusy(true); setError('')
    onChange({ ...range, times: [], ready: false })
    const t = setTimeout(async () => {
      try {
        const res = await callApi('meetings_find_times', { ...range, ...search })
        if (mine !== seq.current) return
        setFound(res)
        pick([], res)
      } catch (e) {
        if (mine === seq.current) { setFound(null); setError(e?.message || 'The times could not be found.') }
      } finally {
        if (mine === seq.current) setBusy(false)
      }
    }, 350)
    return () => clearTimeout(t)
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps

  const needed = res => Math.min(minDays, daysChosen(asTimes(res), res.slots, search.timezone))
  const slots = useMemo(() => (found ? asTimes(found) : []), [found])
  function pick(times, res = found) {
    setChosen(times)
    onChange({ ...range, times, ready: !res.problem && (!res.i_tick || daysChosen(asTimes(res), times, search.timezone) >= needed(res)) })
  }
  // A different minimum can make the days already chosen enough, or not.
  useEffect(() => { if (found) pick(chosen) }, [minDays]) // eslint-disable-line react-hooks/exhaustive-deps
  async function connect() {
    setConnecting(true)
    try { await connectMyCalendar() } catch (e) { setError(e?.message || 'Your calendar could not be connected.'); setConnecting(false) }
  }

  // The first look draws the shape of what is coming (the boxes to tick only when they
  // will be needed); a later one keeps what is there, faded, so nothing jumps.
  const willTick = search.organiser_attends && knownCalendar()?.connection?.status !== 'connected'
  const first = busy && !found
  const faded = { opacity: busy ? 0.45 : 1, transition: 'opacity 0.15s' }
  const read = found ? [...(found.meRead ? ['you'] : []), ...found.read] : []
  return (
    <div>
      <FormGrid min={200}>
        <div>
          <label style={formLabel} htmlFor="mt-from">Find a time between</label>
          <input id="mt-from" type="date" value={range.from} min={daysFromNow(1)} onChange={e => e.target.value && setRange(r => ({ from: e.target.value, to: r.to < e.target.value ? e.target.value : r.to }))} style={formInput} />
        </div>
        <div>
          <label style={formLabel} htmlFor="mt-to">And</label>
          <input id="mt-to" type="date" value={range.to} min={range.from} onChange={e => e.target.value && setRange(r => ({ ...r, to: e.target.value }))} style={formInput} />
        </div>
        {onMinDays && (
          <div>
            <label style={formLabel} htmlFor="mt-days">Days each person has to offer</label>
            <select id="mt-days" value={minDays} onChange={e => onMinDays(Number(e.target.value))} style={formInput}>
              {DAY_CHOICES.map(n => <option key={n} value={n}>At least {n} {n === 1 ? 'day' : 'days'}</option>)}
            </select>
          </div>
        )}
      </FormGrid>

      <div aria-live="polite" style={{ marginTop: '16px', minHeight: '44px', ...faded, opacity: first ? 1 : faded.opacity }}>
        {first && <><Skeleton width="62%" height={14} style={{ marginBottom: '9px' }} /><Skeleton width="44%" height={14} /></>}
        {!busy && error && <div style={{ ...text, color: '#d93025', fontWeight: 600 }}>{error}</div>}
        {!error && found?.problem && <div style={{ ...text, color: 'var(--vfo-gold-text)', fontWeight: 600 }}>{found.problem}</div>}
        {!error && found && !found.problem && (
          <div style={text}>
            {read.length > 0 && <div>Calendars read for {names(read)}: {found.slots.length} {found.slots.length === 1 ? 'time is' : 'times are'} free.</div>}
            {found.ask.length > 0 && <div>{names(found.ask)} {found.ask.length === 1 ? "hasn't" : "haven't"} connected a calendar, so {found.ask.length === 1 ? "they'll" : "they'll each"} be asked which times suit them.</div>}
            {found.i_tick && <div>Choose your own times below.</div>}
            {found.ask.length === 0 && !found.i_tick && hasClient && <div>The client will be asked straight away.</div>}
          </div>
        )}
      </div>

      {first && willTick && <><Skeleton width="100%" height={90} style={{ margin: '14px 0 12px' }} /><Skeleton width="100%" height={350} /></>}
      {!error && found && !found.problem && found.i_tick && (
        <div style={{ marginTop: '14px', ...faded, pointerEvents: busy ? 'none' : 'auto' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap', padding: '12px 14px', borderRadius: '12px', background: 'var(--vfo-tint)', marginBottom: '12px' }}>
            <span style={{ ...text, flex: '1 1 260px' }}>Your calendar isn't connected, so choose the times that suit you. Connect it once and you won't have to do this again. {GOOGLE_TICK_HINT}</span>
            <button type="button" disabled={connecting} onClick={connect} style={{ ...btnOutline, ...BTN_SMALL }}>{connecting ? 'Opening Google...' : 'Connect my calendar'}</button>
          </div>
          <DayTimePicker times={slots} minutes={search.minutes} chosen={chosen} zone={search.timezone} minDays={needed(found)} onChange={ids => pick(ids)} />
          <div style={{ fontSize: '12.5px', color: 'var(--vfo-muted)', marginTop: '12px' }}>Times are in {zoneLabel(search.timezone)}.</div>
        </div>
      )}
    </div>
  )
}
