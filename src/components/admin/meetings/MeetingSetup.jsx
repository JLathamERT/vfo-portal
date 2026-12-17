import { useEffect, useRef, useState } from 'react'
import { callApi } from '../../../lib/api'
import { browserZone, MEETING_ZONES } from '../../../lib/meetingTimes'
import { BackLink, FormGrid, formInput, formLabel, PageHeading, ProfileCard } from '../../shared/ProfileKit'
import { btnOutline, btnPrimary, btnSecondary, btnState, BTN_SMALL } from '../../shared/buttonStyles'
import MeetingTimesPicker from './MeetingTimesPicker'

// More > Meetings > Set up a meeting (2026-12-15): what it is, who is in it, and the
// dates to look between. The portal finds the times (MeetingTimesPicker). The client is always asked last, and only with times that suit
// everyone else (Jake, 2026-12-15), so the form says who is asked when.

const LENGTHS = [15, 30, 45, 60, 90, 120]
const Req = () => <span style={{ color: '#d93025' }}> *</span>
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const keyOf = p => `${p.kind}|${p.kind === 'other' ? p.email.toLowerCase() : p.ref_id}`
const errorLine = { color: '#d93025', fontSize: '13px', fontWeight: 600 }

export default function MeetingSetup({ onBack, onCreated }) {
  const [title, setTitle] = useState('')
  const [minutes, setMinutes] = useState(60)
  // Whether Zoom can make a meeting for this admin: null until it has answered.
  const [zoom, setZoom] = useState(null)
  const [people, setPeople] = useState([])
  const [away, setAway] = useState(false) // setting it up for others
  // Emails show the times in this zone; every page shows them in the reader's own.
  const [timezone] = useState(() => { const here = browserZone(); return MEETING_ZONES.some(([key]) => key === here) ? here : 'America/New_York' })
  const [minDays, setMinDays] = useState(3)
  const [when, setWhen] = useState({ from: '', to: '', times: [], ready: false })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let gone = false
    callApi('meetings_zoom_check').then(r => { if (!gone) setZoom(r) }).catch(() => { if (!gone) setZoom({ ready: false, error: 'Zoom could not be checked' }) })
    return () => { gone = true }
  }, [])

  const clients = people.filter(p => p.kind === 'client' && !p.optional)
  const first = people.filter(p => p.kind !== 'client' && !p.optional)
  const ready = title.trim() && people.length >= (away ? 2 : 1) && when.ready
  const off = busy || !ready

  const add = p => setPeople(list => (list.some(x => keyOf(x) === keyOf(p)) ? list : [...list, { ...p, optional: false }]))
  const remove = p => setPeople(list => list.filter(x => keyOf(x) !== keyOf(p)))
  const setOptional = (p, optional) => setPeople(list => list.map(x => (keyOf(x) === keyOf(p) ? { ...x, optional } : x)))

  const search = { minutes, timezone, organiser_attends: !away, people: people.map(({ kind, ref_id, full_name, email, optional }) => ({ kind, ref_id, full_name, email, optional })) }

  async function create() {
    setBusy(true); setError('')
    try {
      const res = await callApi('meetings_create', {
        title, from: when.from, to: when.to, times: when.times, min_days: minDays, ...search,
      }, 1)
      onCreated(res)
    } catch (e) {
      setError(e?.message || 'The meeting could not be set up.')
      setBusy(false)
    }
  }

  return (
    <div style={{ maxWidth: '900px', margin: '0 auto' }}>
      <BackLink onClick={onBack} />
      <PageHeading eyebrow="Meetings" title="Set up a meeting" />

      <ProfileCard icon="calendar" title="The meeting">
        <FormGrid min={320}>
          <div style={{ gridColumn: '1 / -1' }}>
            <label style={formLabel} htmlFor="ms-title">Name<Req /></label>
            <input id="ms-title" value={title} maxLength={140} placeholder="Tax planning review" onChange={e => setTitle(e.target.value)} style={formInput} />
            <div style={{ fontSize: '12.5px', color: 'var(--vfo-muted)', marginTop: '5px' }}>Everyone invited sees this name, the client included.</div>
          </div>
          <div>
            <label style={formLabel} htmlFor="ms-length">Length</label>
            <select id="ms-length" value={minutes} onChange={e => setMinutes(Number(e.target.value))} style={formInput}>
              {LENGTHS.map(n => <option key={n} value={n}>{n} minutes</option>)}
            </select>
          </div>
          {/* One line whatever the answer, so nothing below it moves when Zoom replies. */}
          <div style={{ gridColumn: '1 / -1', fontSize: '13px', lineHeight: 1.5, color: zoom && !zoom.ready ? 'var(--vfo-gold-text)' : 'var(--vfo-muted)' }}>
            {!zoom ? 'Checking Zoom...' : zoom.ready ? 'The Zoom meeting is made under your Zoom email when a time is booked.' : `No Zoom link yet: ${zoom.error}. Set your Zoom email in Settings, or set the meeting up and add the link later.`}
          </div>
        </FormGrid>
      </ProfileCard>

      <ProfileCard icon="users" title="Who is in it" sub={away ? "You're setting this up for other people." : 'You are in it too.'}>
        <label style={{ display: 'flex', alignItems: 'center', gap: '9px', fontSize: '14px', color: 'var(--vfo-ink)', cursor: 'pointer', marginBottom: '16px' }}>
          <input type="checkbox" checked={away} onChange={e => setAway(e.target.checked)} style={{ accentColor: 'var(--vfo-primary)', cursor: 'pointer' }} />
          I'm not in this meeting
        </label>
        <PeoplePicker taken={people} onAdd={add} />
        {people.length > 0 && (
          <div style={{ marginTop: '16px', border: '1px solid var(--vfo-border-soft)', borderRadius: '12px' }}>
            {people.map((p, i) => (
              <div key={keyOf(p)} style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap', padding: '10px 14px', borderTop: i ? '1px solid var(--vfo-border-soft)' : 'none' }}>
                <div style={{ flex: 1, minWidth: '200px' }}>
                  <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--vfo-ink)' }}>{p.full_name}</div>
                  <div style={{ fontSize: '12px', color: 'var(--vfo-muted)', overflowWrap: 'anywhere' }}>{[p.detail, p.email].filter(Boolean).join(' · ')}</div>
                </div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '13px', color: 'var(--vfo-muted)', cursor: 'pointer' }}>
                  <input type="checkbox" checked={p.optional} onChange={e => setOptional(p, e.target.checked)} style={{ accentColor: 'var(--vfo-primary)', cursor: 'pointer' }} />
                  Optional
                </label>
                <button type="button" onClick={() => remove(p)} style={{ ...btnSecondary, ...BTN_SMALL }}>Remove</button>
              </div>
            ))}
          </div>
        )}
        {people.length > 0 && (
          <div style={{ fontSize: '13px', color: 'var(--vfo-muted)', lineHeight: 1.55, marginTop: '12px' }}>
            {clients.length === 0 && 'The earliest time that suits everyone is booked once they have all answered.'}
            {clients.length > 0 && first.length > 0 && 'The client is asked last, and only with times that suit everyone else.'}
            {clients.length > 0 && first.length === 0 && 'The client is asked straight away.'}
            {people.some(p => p.optional) && ' Optional people are invited, but nobody waits for them to answer.'}
          </div>
        )}
      </ProfileCard>

      <ProfileCard icon="history" title="When">
        <MeetingTimesPicker minDays={minDays} onMinDays={setMinDays} search={search} hasClient={clients.length > 0} onChange={setWhen} />
      </ProfileCard>

      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', paddingBottom: '24px' }}>
        <button type="button" onClick={create} disabled={off} style={btnState(btnPrimary, off)}>{busy ? 'Setting it up...' : 'Set up the meeting'}</button>
        <button type="button" onClick={onBack} disabled={busy} style={btnState(btnSecondary, busy)}>Cancel</button>
        {error && <span role="alert" style={errorLine}>{error}</span>}
      </div>
    </div>
  )
}

// Type-ahead over everyone in the portal, and a way to add someone who isn't.
function PeoplePicker({ taken, onAdd }) {
  const [q, setQ] = useState('')
  const [found, setFound] = useState([])
  const [open, setOpen] = useState(false)
  const [searching, setSearching] = useState(false)
  const [error, setError] = useState('')
  const [other, setOther] = useState(null) // null | { full_name, email }
  const seq = useRef(0)
  const typed = q.trim().length >= 2

  useEffect(() => {
    const mine = ++seq.current
    if (!typed) { setFound([]); setSearching(false); setError(''); return undefined }
    setSearching(true)
    const t = setTimeout(async () => {
      try {
        const res = await callApi('meetings_people_search', { q })
        if (mine === seq.current) { setFound(res.people || []); setError('') }
      } catch (e) {
        if (mine === seq.current) { setFound([]); setError(e?.message || 'The search failed.') }
      } finally {
        if (mine === seq.current) setSearching(false)
      }
    }, 250)
    return () => clearTimeout(t)
  }, [q, typed])

  const takenKeys = new Set(taken.map(keyOf))
  const list = found.filter(p => !takenKeys.has(keyOf(p)))
  const pick = p => { onAdd(p); setQ(''); setOpen(false) }
  const otherReady = other && other.full_name.trim() && EMAIL.test(other.email.trim())
  const note = { padding: '10px 14px', fontSize: '12.5px', color: 'var(--vfo-muted)' }

  return (
    <div>
      <label style={formLabel} htmlFor="ms-people">Add people<Req /></label>
      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
        <div style={{ position: 'relative', flex: 1, minWidth: '240px' }}>
          <input id="ms-people" value={q} autoComplete="off" placeholder="Search clients, members, tax planners, specialists or the team"
            onChange={e => { setQ(e.target.value); setOpen(true) }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)} style={formInput} />
          {open && typed && (
            <div style={{ position: 'absolute', zIndex: 20, left: 0, right: 0, top: 'calc(100% + 4px)', maxHeight: '300px', overflowY: 'auto', background: 'var(--vfo-card)', border: '1px solid var(--vfo-border-strong)', borderRadius: '10px', boxShadow: 'var(--vfo-shadow-card)' }}>
              {searching && list.length === 0 && <div style={note}>Searching...</div>}
              {!searching && !error && list.length === 0 && <div style={note}>Nobody found with that name.</div>}
              {error && <div style={{ ...note, color: '#d93025' }}>{error}</div>}
              {list.map(p => (
                <button key={keyOf(p)} type="button" onMouseDown={e => e.preventDefault()} onClick={() => pick(p)} disabled={!p.email}
                  style={{ display: 'block', width: '100%', textAlign: 'left', padding: '9px 14px', border: 'none', background: 'transparent', cursor: p.email ? 'pointer' : 'not-allowed', fontFamily: 'Inter, sans-serif', opacity: p.email ? 1 : 0.55 }}>
                  <div style={{ fontSize: '13.5px', fontWeight: 600, color: 'var(--vfo-ink)' }}>{p.full_name}</div>
                  <div style={{ fontSize: '12px', color: 'var(--vfo-muted)' }}>{p.detail} · {p.email || 'no email on file'}</div>
                </button>
              ))}
            </div>
          )}
        </div>
        {!other && <button type="button" onClick={() => setOther({ full_name: '', email: '' })} style={btnOutline}>Someone else</button>}
      </div>
      {other && (
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: '10px', flexWrap: 'wrap', marginTop: '12px' }}>
          <div style={{ flex: 1, minWidth: '180px' }}>
            <label style={formLabel} htmlFor="ms-other-name">Full name</label>
            <input id="ms-other-name" value={other.full_name} onChange={e => setOther(o => ({ ...o, full_name: e.target.value }))} style={formInput} />
          </div>
          <div style={{ flex: 1, minWidth: '200px' }}>
            <label style={formLabel} htmlFor="ms-other-email">Email</label>
            <input id="ms-other-email" type="email" value={other.email} onChange={e => setOther(o => ({ ...o, email: e.target.value }))} style={formInput} />
          </div>
          <button type="button" disabled={!otherReady} style={btnState(btnOutline, !otherReady)}
            onClick={() => { onAdd({ kind: 'other', ref_id: '', full_name: other.full_name.trim(), email: other.email.trim(), detail: 'Not in the portal' }); setOther(null) }}>Add</button>
          <button type="button" onClick={() => setOther(null)} style={btnSecondary}>Cancel</button>
        </div>
      )}
    </div>
  )
}
