import { Fragment, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import TokenShell from '../components/shared/TokenShell'
import { Skeleton } from '../components/shared/Skeleton'
import DayTimePicker, { daysChosen } from '../components/shared/DayTimePicker'
import { IconBadge } from '../components/shared/ProfileKit'
import { btnOutline, btnPrimary, btnSecondary, btnState } from '../components/shared/buttonStyles'
import { connectContext, goToGoogle, GOOGLE_TICK_HINT } from '../lib/calendarConnect'
import { browserZone, dateTile, groupByDay, MEETING_ZONES, whenText, zoneLabel, zoneLines } from '../lib/meetingTimes'

// /meeting-times?token= (2026-12-15): one person says which times suit them, with no
// login. Everyone but the client gives the hours they are free (mode "blocks"). If too few
// suit everybody, each is asked once more about only the times the others gave (mode
// "again"). The client, asked last, picks one of the few that already suit everyone else and
// confirms (mode "pick"), or checks all that suit when several clients share the meeting
// (mode "check"); &time= from an emailed button only ticks it, and &none=1 only opens the "None
// of these times work" form. Nothing is saved by opening
// the page, because mail scanners open every link (gotcha #665). Times show in this
// device's own zone, and can be changed.

const API_URL = import.meta.env.VITE_API_URL || 'https://ejpsprsmhpufwogbmxjv.supabase.co/functions/v1/vfo-admin-api'

async function post(action, payload) {
  const res = await fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...payload }) })
  return await res.json()
}

const names = list => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`)
const heading = { fontSize: '22px', fontWeight: 800, color: 'var(--vfo-heading)', letterSpacing: '-0.01em', lineHeight: 1.25, margin: '0 0 8px' }
const line = { fontSize: '14.5px', color: 'var(--vfo-muted)', lineHeight: 1.6, margin: 0 }
const field = { width: '100%', boxSizing: 'border-box', padding: '10px 13px', borderRadius: '10px', border: '1px solid var(--vfo-border-strong)', background: 'var(--vfo-input)', fontSize: '16px', fontFamily: 'Inter, sans-serif', color: 'var(--vfo-ink)' }

export default function MeetingTimesPage() {
  const [params] = useSearchParams()
  const token = params.get('token') || ''
  const [page, setPage] = useState(null)
  const [error, setError] = useState('')
  const [fatal, setFatal] = useState('')
  const [zone, setZone] = useState(browserZone)
  const [chosen, setChosen] = useState([])
  const [noneOpen, setNoneOpen] = useState(params.get('none') === '1')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [changing, setChanging] = useState(false)

  // The page as the server now has it. After an error what was chosen stays, less any time
  // that has gone; otherwise it starts from the answer already saved.
  function show(d, emailed = null) {
    setPage(d)
    const open = d.times.filter(t => !t.gone)
    const ids = open.map(t => t.id)
    const keep = now => now.filter(id => ids.includes(id))
    if (d.mode === 'pick') setChosen(now => (ids.includes(emailed) ? [emailed] : keep(now)))
    else setChosen(now => (d.error ? keep(now) : open.filter(t => t.chosen).map(t => t.id)))
  }

  useEffect(() => {
    let gone = false
    post('meeting_page_load', { meeting_token: token })
      .then(d => {
        if (gone) return
        if (!d.times) setFatal(d.error || 'This link is no longer valid.')
        else show(d, Number(params.get('time')) || null)
      })
      .catch(() => { if (!gone) setFatal('We could not open this page. Please check your connection and try again.') })
    return () => { gone = true }
  }, [token]) // eslint-disable-line react-hooks/exhaustive-deps

  async function answer(payload) {
    setBusy(true); setError('')
    try {
      const d = await post('meeting_page_answer', { meeting_token: token, ...payload })
      if (d.times) {
        show(d)
        if (!d.error) { setChanging(false); setNoneOpen(false); window.scrollTo(0, 0) }
      }
      if (d.error) setError(d.error)
    } catch {
      setError('We could not save that. Please check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  async function connect() {
    setBusy(true); setError('')
    try {
      const d = await post('meeting_page_connect', { meeting_token: token, ...connectContext() })
      if (d.url) { goToGoogle(d.url); return }
      setError(d.error || 'Your calendar could not be connected.')
    } catch {
      setError('We could not reach Google. Please try again.')
    }
    setBusy(false)
  }

  if (params.get('disconnect') === '1') return <DisconnectCalendar token={token} />
  if (fatal) return <Message icon="alert" tone="gold" title="This page can't be opened">{fatal}</Message>
  if (!page) {
    return (
      <TokenShell>
        <Skeleton width="70%" height={24} style={{ marginBottom: '12px' }} />
        <Skeleton width="90%" height={14} style={{ marginBottom: '26px' }} />
        {[0, 1, 2, 3].map(i => <Skeleton key={i} width="100%" height={48} style={{ marginBottom: '10px' }} />)}
      </TokenShell>
    )
  }

  if (page.status === 'booked') {
    return (
      <Message icon="calendar" title="Your meeting is booked">
        <strong style={{ color: 'var(--vfo-ink)' }}>{whenText(page.start_at, zone)}</strong><br />
        {zoneLabel(zone)}, {page.minutes} minutes<br /><br />
        {page.title}, with {names(page.with)}. A calendar invite is on its way to your email.
        {page.join_link && <><br /><br /><a href={page.join_link} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--vfo-link)', fontWeight: 600 }}>Video link for the meeting</a></>}
      </Message>
    )
  }
  if (page.status === 'cancelled') return <Message icon="calendar" title="This meeting was cancelled">There is nothing you need to do.</Message>
  if (page.status === 'waiting') {
    return page.none_suit
      ? <Message icon="calendar" title="Thank you for letting us know">{page.mode === 'pick' ? "We'll contact you to find another time that works." : "We'll look for other times and be in touch."}</Message>
      : <Message icon="calendar" title="Thank you, there's nothing to do right now">{page.from_calendar && 'We read your free times from your calendar. '}We're finding a time for {page.title}. You'll get a calendar invite once it's booked.</Message>
  }
  const pick = page.mode === 'pick', again = page.mode === 'again', onCalendar = again || page.mode === 'blocks'
  // Days to choose from, or times already set (Jake, 2026-12-16).
  const offered = page.mode === 'blocks' ? 'days' : 'times'
  // Answered already and still waiting for others: they can change it until then.
  if (!pick && !again && page.answered && !changing) {
    return (
      <Message icon="calendar" title="Thank you, your times are saved">
        {page.from_calendar && 'We read your free times from your calendar. '}You'll get a calendar invite once everyone has answered.
        <div style={{ marginTop: '20px' }}><button type="button" onClick={() => setChanging(true)} style={btnSecondary}>Change my times</button></div>
      </Message>
    )
  }

  const enough = chosen.length > 0 && daysChosen(page.times, chosen, zone) >= page.days_needed
  const off = busy || !enough
  const days = onCalendar ? [] : groupByDay(page.times, zone)
  const anyLeft = page.times.some(t => !t.gone)
  const choose = id => { setError(''); setChosen(now => (pick ? [id] : now.includes(id) ? now.filter(x => x !== id) : [...now, id])) }
  const send = () => answer({ time_ids: chosen, again, timezone: zone })
  const others = [...new Set(page.times.flatMap(t => t.works_for || []))]
  const needed = page.days_needed > 1 ? `Choose at least ${page.days_needed} days` : 'Choose a time above'
  const zones = MEETING_ZONES.some(([key]) => key === zone) ? MEETING_ZONES : [[zone, zoneLabel(zone)], ...MEETING_ZONES]
  const picking = page.times.find(t => t.id === chosen[0])

  return (
    <TokenShell maxWidth={onCalendar && !noneOpen ? 720 : 560}>
      <h1 style={heading}>{noneOpen ? `None of these ${offered} work?` : pick ? 'Choose a time for your meeting' : again ? 'Can you make any of these times?' : onCalendar ? 'When are you free?' : 'Which times suit you?'}</h1>
      <p style={line}>
        {noneOpen
          ? "Let us know and we'll contact you to find another time."
          : pick ? 'Choose the time that suits you best.' : again ? `${names(others)} ${others.length === 1 ? 'is' : 'are'} free at some times you didn't choose. Tell us any you could do. The hours you gave before are still saved.` : <>{page.organiser} is arranging a meeting with {names(['you', ...page.with.filter(n => n !== page.organiser)])}. {onCalendar ? 'The more hours you give, the easier it is to find a time.' : 'Check every time you could make.'}</>}
      </p>
      <div style={{ borderTop: '1px solid var(--vfo-border)', marginTop: '20px', paddingTop: '20px' }}>
        <div style={{ fontSize: '19px', fontWeight: 700, color: 'var(--vfo-ink)', lineHeight: 1.3, marginBottom: '8px', overflowWrap: 'anywhere' }}>{page.title}</div>
        {[['Length', `${page.minutes} minutes`], ['Where', 'Zoom'], ['With', names(page.with)]].map(([label, value]) => (
          <div key={label} style={{ display: 'flex', gap: '14px', fontSize: '14px', lineHeight: 1.6 }}>
            <span style={{ width: '50px', flexShrink: 0, color: 'var(--vfo-muted)' }}>{label}</span>
            <span style={{ color: 'var(--vfo-ink)', minWidth: 0 }}>{value}</span>
          </div>
        ))}
      </div>

      {!noneOpen && page.can_connect && (
        <div style={{ background: 'var(--vfo-tint)', borderRadius: '12px', padding: '14px 16px', marginTop: '18px' }}>
          <div style={{ fontSize: '14px', color: 'var(--vfo-ink)', lineHeight: 1.55, marginBottom: '10px' }}><strong>Use Google Calendar?</strong> Connect it once and we'll find the times for you, now and next time. We only see when you're busy, never what your meetings are. {GOOGLE_TICK_HINT}</div>
          <button type="button" disabled={busy} onClick={connect} style={btnState(btnOutline, busy)}>Connect my Google calendar</button>
        </div>
      )}

      {!noneOpen && <label style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px', fontSize: '13px', color: 'var(--vfo-muted)', margin: '18px 0 16px' }}>
        {onCalendar ? 'Times are in' : 'Your time zone'}
        <select value={zone} onChange={e => setZone(e.target.value)} style={{ padding: '6px 8px', borderRadius: '8px', border: '1px solid var(--vfo-border-strong)', background: 'var(--vfo-card)', color: 'var(--vfo-ink)', fontSize: '13px', fontFamily: 'Inter, sans-serif' }}>
          {zones.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>}

      {!noneOpen && !anyLeft && <p style={{ ...line, margin: '18px 0' }}>None of these times are available any more. Let us know below and we'll find new ones.</p>}
      {!noneOpen && days.map(({ day, times }) => (
        <div key={day} role="group" aria-label={day} style={{ borderTop: '1px solid var(--vfo-border)', padding: '16px 0 8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '10px' }}>
            <DateTile iso={times[0].start_at} zone={zone} faded={times.every(t => t.gone)} />
            <div style={{ fontSize: '15.5px', fontWeight: 700, color: 'var(--vfo-ink)' }}>{day}</div>
          </div>
          {times.map(t => {
            const on = chosen.includes(t.id)
            if (t.gone) return (
              <div key={t.id} style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '4px 12px', padding: '13px 14px', marginBottom: '8px', borderRadius: '10px', fontSize: '15px', fontWeight: 600, border: '1px solid var(--vfo-border-soft)', background: 'var(--vfo-tint)' }}>
                <span aria-hidden="true" style={{ width: '18px', height: '18px', borderRadius: '50%', border: '1px solid var(--vfo-border-mid)', boxSizing: 'border-box', margin: '3px 3px 0 5px', flexShrink: 0, opacity: 0.6 }} />
                <ZoneLines iso={t.start_at} minutes={page.minutes} zone={zone} gone />
                <span style={{ color: '#d93025', fontSize: '13px', marginLeft: 'auto' }}>Time no longer available</span>
              </div>
            )
            return (
              <label key={t.id} style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '13px 14px', marginBottom: '8px', borderRadius: '10px', cursor: 'pointer', fontSize: '15px', fontWeight: 600, color: 'var(--vfo-ink)', border: `1px solid ${on ? 'var(--vfo-primary)' : 'var(--vfo-border-strong)'}`, background: on ? 'var(--vfo-accent-tint)' : 'var(--vfo-card)' }}>
                <input type={pick ? 'radio' : 'checkbox'} name="meeting-time" checked={on} onChange={() => choose(t.id)} style={{ width: '18px', height: '18px', accentColor: 'var(--vfo-primary)', flexShrink: 0 }} />
                <ZoneLines iso={t.start_at} minutes={page.minutes} zone={zone} />
              </label>
            )
          })}
        </div>
      ))}

      {!noneOpen && onCalendar && anyLeft && (
        <div style={{ borderTop: '1px solid var(--vfo-border)', paddingTop: '18px' }}>
          <DayTimePicker times={page.times} minutes={page.minutes} chosen={chosen} zone={zone} minDays={page.days_needed} whole={again} keepHours={!page.answered} onChange={ids => { setError(''); setChosen(ids) }} />
        </div>
      )}

      {error && <div role="alert" style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', borderRadius: '10px', padding: '11px 14px', fontSize: '13.5px', marginTop: '14px' }}>{error}</div>}

      {!noneOpen && (
        <div style={{ marginTop: '20px' }}>
          {anyLeft && (
            <button type="button" disabled={off} onClick={send} style={{ ...btnState(btnPrimary, off), width: '100%', padding: '13px 18px', fontSize: '15px', whiteSpace: 'normal', lineHeight: 1.35 }}>
              {busy ? (pick ? 'Booking...' : 'Saving...') : pick ? (picking ? `Confirm ${whenText(picking.start_at, zone)} ${zoneLabel(zone)}` : 'Choose a time above') : enough ? (onCalendar && !again ? 'Send my times' : 'Send my answer') : again ? 'Choose the times you can make' : needed}
            </button>
          )}
          <button type="button" disabled={busy} onClick={() => (again ? answer({ again, none: true }) : setNoneOpen(true))} style={{ ...btnState(btnOutline, busy), width: '100%', padding: '11px 18px', marginTop: '10px' }}>None of these {offered} work for me</button>
        </div>
      )}
      {noneOpen && (
        <div style={{ marginTop: '20px' }}>
          <label htmlFor="mt-note" style={{ display: 'block', fontSize: '13.5px', fontWeight: 600, color: 'var(--vfo-ink)', marginBottom: '6px' }}>When would work better? (optional)</label>
          <textarea id="mt-note" rows={3} maxLength={500} value={note} onChange={e => setNote(e.target.value)} placeholder="Afternoons, or any day after the 20th" style={{ ...field, resize: 'vertical' }} />
          <div style={{ display: 'flex', gap: '10px', marginTop: '12px' }}>
            <button type="button" disabled={busy} onClick={() => answer({ none: true, note })} style={{ ...btnState(btnPrimary, busy), flex: 1 }}>{busy ? 'Sending...' : 'Let us know'}</button>
            <button type="button" disabled={busy} onClick={() => setNoneOpen(false)} style={{ ...btnState(btnSecondary, busy), flex: 1 }}>See the {offered}</button>
          </div>
        </div>
      )}
    </TokenShell>
  )
}

// &disconnect=1, from the email saying a calendar was connected: opening it does nothing until
// the button is pressed. Afterwards they give their own times, if the meeting still needs them.
function DisconnectCalendar({ token }) {
  const [state, setState] = useState({})
  async function go() {
    setState({ busy: true })
    try {
      const d = await post('meeting_page_disconnect', { meeting_token: token })
      setState(d.ok ? { done: true, choose: d.choose } : { error: d.error || 'Your calendar could not be disconnected.' })
    } catch {
      setState({ error: 'We could not do that. Please check your connection and try again.' })
    }
  }
  if (state.done) {
    return (
      <Message icon="calendar" title="Your calendar is disconnected">
        {state.choose ? "We still need to know when you're free for this meeting." : "Any meeting already arranged keeps its time. If that time doesn't suit you, please contact your VFO Services team."}
        {state.choose && <div style={{ marginTop: '20px' }}><button type="button" onClick={() => window.location.assign(`/meeting-times?token=${token}`)} style={btnPrimary}>Choose my times</button></div>}
      </Message>
    )
  }
  return (
    <Message icon="calendar" title="Disconnect your Google calendar?">
      We'll stop finding meeting times from it, and ask you when you're free instead.
      <div style={{ marginTop: '20px' }}><button type="button" disabled={!!state.busy} onClick={go} style={btnState(btnPrimary, !!state.busy)}>{state.busy ? 'Disconnecting...' : 'Disconnect this calendar'}</button></div>
      {state.error && <div role="alert" style={{ color: '#d93025', fontSize: '13.5px', marginTop: '14px' }}>{state.error}</div>}
    </Message>
  )
}

// One time, a line per zone: the zone, then its start and end. The reader's own stands out.
function ZoneLines({ iso, minutes, zone, gone }) {
  return (
    <span style={{ display: 'grid', gridTemplateColumns: 'max-content 1fr', gap: '2px 12px', fontSize: '14.5px', lineHeight: 1.45, minWidth: 0 }}>
      {zoneLines(iso, minutes, zone).map(({ label, text, own }) => (
        <Fragment key={label}>
          <span style={{ color: gone ? 'var(--vfo-faint)' : 'var(--vfo-muted)', fontWeight: 400 }}>{label}</span>
          <span style={{ color: gone ? 'var(--vfo-faint)' : 'var(--vfo-ink)', fontWeight: own ? 600 : 400, textDecoration: gone ? 'line-through' : 'none' }}>{text}</span>
        </Fragment>
      ))}
    </span>
  )
}

// A page off a desk calendar, the same as in the email (utils/meeting-email.ts).
function DateTile({ iso, zone, faded }) {
  const { month, day } = dateTile(iso, zone)
  return (
    <div aria-hidden="true" style={{ width: '50px', height: '53px', flexShrink: 0, boxSizing: 'border-box', border: '1px solid var(--vfo-border-strong)', borderRadius: '7px', overflow: 'hidden', textAlign: 'center', background: 'var(--vfo-card)', opacity: faded ? 0.45 : 1 }}>
      <div style={{ background: '#125ecc', color: '#fff', fontSize: '11px', fontWeight: 700, letterSpacing: '1px', lineHeight: '18px' }}>{month}</div>
      <div style={{ color: 'var(--vfo-ink)', fontSize: '21px', lineHeight: '33px' }}>{day}</div>
    </div>
  )
}

function Message({ icon, tone = 'blue', title, children }) {
  return (
    <TokenShell maxWidth={520}>
      <div style={{ textAlign: 'center', padding: '8px 0' }}>
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '18px' }}><IconBadge icon={icon} tone={tone} size={52} /></div>
        <h1 style={heading}>{title}</h1>
        <div style={line}>{children}</div>
      </div>
    </TokenShell>
  )
}
