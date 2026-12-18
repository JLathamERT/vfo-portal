import { useEffect, useState } from 'react'
import { callApi } from '../../lib/api'
import { knownCalendar, loadMyCalendar } from '../../lib/calendarConnect'
import { btnPrimary, btnState } from '../shared/buttonStyles'
import { formInput, formLabel, ProfileCard } from '../shared/ProfileKit'
import { useFlash } from '../../lib/flash'

// "My Zoom" in an admin's Settings, under My calendar (2026-12-16, Jake): the email they
// use for Zoom, set once, because it can differ from their portal one. Meetings they set
// up are made under it. It comes with My calendar's answer, which the portal asks for when
// it opens, so the card is here from the first paint; no answer (meetings Off) = no card.

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const norm = v => v.trim().toLowerCase()

export default function ZoomCard() {
  const [saved, setSaved] = useState(() => knownCalendar()?.zoom_email || '')
  const [email, setEmail] = useState(saved)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(null)
  useFlash(message, () => setMessage(null), m => !!m?.text && !m.bad)

  useEffect(() => {
    loadMyCalendar().then(res => {
      const now = res?.zoom_email || ''
      setSaved(now)
      setEmail(typed => (typed === saved ? now : typed))
    }).catch(() => { /* My calendar says so */ })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  if (!saved) return null
  const off = busy || !EMAIL.test(email.trim()) || norm(email) === norm(saved)

  async function save(e) {
    e.preventDefault()
    if (off) return
    setBusy(true); setMessage(null)
    try {
      const res = await callApi('meetings_zoom_save', { email }, 1)
      setSaved(res.email)
      setEmail(res.email)
      setMessage({ text: 'Your Zoom email is saved.' })
      loadMyCalendar().catch(() => { /* asked again next time */ })
    } catch (err) { setMessage({ bad: true, text: err?.message || 'Your Zoom email could not be saved.' }) }
    setBusy(false)
  }

  return (
    <ProfileCard icon="video" title="My Zoom" sub="Meetings you set up in the portal are made under this Zoom email.">
      <form onSubmit={save}>
        <label style={formLabel} htmlFor="my-zoom">Zoom email</label>
        <input id="my-zoom" type="email" value={email} maxLength={200} onChange={e => { setEmail(e.target.value); setMessage(null) }} style={formInput} />
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap', marginTop: '16px' }}>
          <button type="submit" disabled={off} style={btnState(btnPrimary, off)}>{busy ? 'Checking with Zoom...' : 'Save my Zoom email'}</button>
          {message && <span role={message.bad ? 'alert' : 'status'} style={{ fontSize: '13px', fontWeight: 500, color: message.bad ? '#d93025' : 'var(--vfo-success-text)' }}>{message.text}</span>}
        </div>
      </form>
    </ProfileCard>
  )
}
