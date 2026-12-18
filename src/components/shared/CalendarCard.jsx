import { useEffect, useState } from 'react'
import { callApi } from '../../lib/api'
import { connectMyCalendar, GOOGLE_TICK_HINT, knownCalendar, loadMyCalendar } from '../../lib/calendarConnect'
import { browserZone, MEETING_ZONES, zoneLabel } from '../../lib/meetingTimes'
import { btnPrimary, btnSecondary, btnState } from './buttonStyles'
import { FormGrid, formInput, formLabel, ProfileCard } from './ProfileKit'
import { Skeleton } from './Skeleton'
import { useFlash } from '../../lib/flash'

// "My calendar" in every portal's Settings but the client's (2026-12-15): connect a
// Google calendar once, so the portal finds meeting times by itself. Not drawn while
// connecting is switched off (the server's `available`). The portal asks for it when it
// opens (usePreloadMyCalendar), so it is here from the first paint and nothing pops in.

const HOURS = Array.from({ length: 31 }, (_, i) => 6 * 60 + i * 30) // 6:00 AM to 9:00 PM
const pad = n => String(n).padStart(2, '0')
const value = mins => `${pad(Math.floor(mins / 60))}:${pad(mins % 60)}`
const label = mins => `${((Math.floor(mins / 60) + 11) % 12) + 1}:${pad(mins % 60)} ${mins >= 720 ? 'PM' : 'AM'}`

const INFO = [{ points: [
  'The portal sees when you are busy. It never sees what a meeting is, who is in it or where.',
  'Keep using your own booking link as usual. Meetings booked here go into the same calendar, so your link stops offering those times.',
  'You can disconnect at any time.',
] }]

const hoursOf = res => res?.connection ? { hours_from: res.connection.hours_from, hours_to: res.connection.hours_to, timezone: res.connection.timezone } : null

export default function CalendarCard() {
  const [data, setData] = useState(knownCalendar)
  const [hours, setHours] = useState(() => hoursOf(knownCalendar()))
  const [knewAtOnce] = useState(() => !!knownCalendar())
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState(null)
  useFlash(message, () => setMessage(null), m => !!m?.text && !m.bad)

  async function load() {
    try {
      const res = await loadMyCalendar()
      setData(res)
      setHours(hoursOf(res))
    } catch (e) { setMessage({ bad: true, text: e?.message || 'Your calendar could not be loaded.' }) }
  }
  useEffect(() => { load() }, [])

  if (knewAtOnce && !data.available) return null
  const c = data?.connection
  const changed = c && hours && ['hours_from', 'hours_to', 'timezone'].some(k => hours[k] !== c[k])
  const zones = !hours || MEETING_ZONES.some(([k]) => k === hours.timezone) ? MEETING_ZONES : [[hours.timezone, zoneLabel(hours.timezone)], ...MEETING_ZONES]

  async function run(what, fn, done) {
    setBusy(what); setMessage(null)
    try {
      await fn()
      if (done) { setMessage({ text: done }); await load() }
    } catch (e) { setMessage({ bad: true, text: e?.message || 'That did not work.' }) }
    setBusy('')
  }
  const connect = () => run('connect', connectMyCalendar)

  return (
    <ProfileCard icon="calendar" title="My calendar" sub="Connect your calendar once and you won't be asked which times suit you." info={INFO}>
      {!data && !message && (
        <div aria-hidden="true">
          <Skeleton width="46%" height={14} style={{ marginBottom: '16px' }} />
          <FormGrid min={170}>{[0, 1, 2].map(i => <Skeleton key={i} width="100%" height={60} />)}</FormGrid>
          <Skeleton width={136} height={36} style={{ marginTop: '16px' }} />
        </div>
      )}
      {data && !data.available && <div style={{ fontSize: '14px', color: 'var(--vfo-muted)' }}>Connecting a calendar isn't available yet.</div>}
      {data?.available && !c && (
        <>
          <button type="button" disabled={!!busy} onClick={connect} style={btnState(btnPrimary, !!busy)}>{busy ? 'Opening Google...' : 'Connect my Google calendar'}</button>
          <div style={{ fontSize: '13px', color: 'var(--vfo-muted)', lineHeight: 1.5, marginTop: '10px' }}>{GOOGLE_TICK_HINT}</div>
        </>
      )}
      {c?.status === 'broken' && (
        <>
          <div style={{ fontSize: '14px', color: 'var(--vfo-gold-text)', fontWeight: 600, marginBottom: '12px' }}>Google has ended the connection to {c.account_email || 'your calendar'}. Connect it again to carry on.</div>
          <button type="button" disabled={!!busy} onClick={connect} style={btnState(btnPrimary, !!busy)}>{busy ? 'Opening Google...' : 'Connect it again'}</button>
        </>
      )}
      {c?.status === 'connected' && hours && (
        <>
          <div style={{ fontSize: '14px', color: 'var(--vfo-ink)', marginBottom: '16px', overflowWrap: 'anywhere' }}>Connected to <strong>{c.account_email || 'your Google calendar'}</strong></div>
          <FormGrid min={170}>
            {[['hours_from', 'Meetings from'], ['hours_to', 'Until']].map(([k, text]) => (
              <div key={k}>
                <label style={formLabel} htmlFor={`cal-${k}`}>{text}</label>
                <select id={`cal-${k}`} value={hours[k]} onChange={e => setHours(h => ({ ...h, [k]: e.target.value }))} style={formInput}>
                  {HOURS.map(m => <option key={m} value={value(m)}>{label(m)}</option>)}
                </select>
              </div>
            ))}
            <div>
              <label style={formLabel} htmlFor="cal-zone">Time zone</label>
              <select id="cal-zone" value={hours.timezone || browserZone()} onChange={e => setHours(h => ({ ...h, timezone: e.target.value }))} style={formInput}>
                {zones.map(([k, text]) => <option key={k} value={k}>{text}</option>)}
              </select>
            </div>
          </FormGrid>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '16px' }}>
            <button type="button" disabled={!changed || !!busy} onClick={() => run('save', () => callApi('calendar_save_hours', hours, 1), 'Your hours are saved.')} style={btnState(btnPrimary, !changed || !!busy)}>{busy === 'save' ? 'Saving...' : 'Save my hours'}</button>
            <button type="button" disabled={!!busy} onClick={() => run('disconnect', () => callApi('calendar_disconnect', {}, 1), 'Your calendar is disconnected.')} style={btnState(btnSecondary, !!busy)}>{busy === 'disconnect' ? 'Disconnecting...' : 'Disconnect'}</button>
          </div>
        </>
      )}
      {message && <div role={message.bad ? 'alert' : 'status'} style={{ fontSize: '13px', fontWeight: 500, marginTop: '12px', color: message.bad ? '#d93025' : 'var(--vfo-success-text)' }}>{message.text}</div>}
    </ProfileCard>
  )
}
