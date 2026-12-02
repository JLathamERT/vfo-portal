import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import VfoWordmark from '../components/shared/VfoWordmark'
import MemberEvents from '../components/member/MemberEvents'
import { btnPrimary, btnState } from '../components/shared/buttonStyles'
import { callApi } from '../lib/api'
import { useIsPhone } from '../lib/useMediaQuery'
import { ErrorLine, EVENT_KEYFRAMES, EventBand, EventFacts, EV, evInput, evLabel } from '../components/events/EventParts'

// The Fusion registration page (2026-12-02): /events/fusion, a link the team posts where
// only Fusion members read it, for members who come free but have no portal sign-in yet.
// Without a token: the member types their email and the server emails a link to it if it
// is a free membership's (events_fusion_request_link, always the same answer). With
// ?t=<token>: that member's free registration, the portal tab's own form (MemberEvents
// in token mode). The /events page's layout.

const RETRY_MS = [1500, 3000, 6000, 10000]

export default function EventsFusionPage() {
  const isPhone = useIsPhone()
  const [params] = useSearchParams()
  const token = params.get('t') || ''
  const [tokenError, setTokenError] = useState('')
  const [event, setEvent] = useState(undefined) // undefined = no answer yet
  const [missed, setMissed] = useState(0)

  useEffect(() => {
    if (event !== undefined) return
    let live = true
    callApi('events_public_load', {}, 1).then(r => { if (live) setEvent(r?.event || null) })
      .catch(() => { if (live) setTimeout(() => live && setMissed(m => m + 1), RETRY_MS[Math.min(missed, RETRY_MS.length - 1)]) })
    return () => { live = false }
  }, [missed, event])
  useEffect(() => { document.title = event ? `${event.name} | Fusion Members | VFO` : 'Events | VFO' }, [event])

  const header = <div style={{ height: '58px', display: 'flex', alignItems: 'center', justifyContent: 'center', borderBottom: '1px solid rgba(255,255,255,0.08)' }}><VfoWordmark size={17} light /></div>
  const page = (children) => (
    <div style={{ minHeight: '100vh', background: 'var(--vfo-page)', fontFamily: 'Inter, sans-serif', color: 'var(--vfo-ink)' }}>
      <style>{EVENT_KEYFRAMES}</style>
      {children}
    </div>
  )

  // The emailed link: the registration itself, under a slim band (the form brings its own).
  if (token && !tokenError) {
    return page(<>
      <EventBand>{header}</EventBand>
      <div style={{ maxWidth: '820px', margin: '0 auto', padding: `${isPhone ? '18px' : '28px'} ${isPhone ? 'var(--vfo-gutter)' : '24px'} 48px` }}>
        <MemberEvents token={token} onTokenError={setTokenError} />
      </div>
    </>)
  }

  const loading = event === undefined
  return page(<>
    <EventBand>
      {header}
      <div style={{ maxWidth: '920px', margin: '0 auto', padding: isPhone ? '36px var(--vfo-gutter) 44px' : '64px 24px 72px', textAlign: 'center' }}>
        {loading ? (
          <div role="status" aria-label="Loading" className="vfo-ev-anim" style={{ width: '30px', height: '30px', margin: '0 auto', borderRadius: '50%', border: '3px solid rgba(255,138,90,0.25)', borderTopColor: EV.orange, animation: 'vfoEvSpin 0.8s linear infinite' }} />
        ) : event ? <EventFacts event={event} big /> : (
          <h1 style={{ fontSize: isPhone ? '30px' : '44px', fontWeight: 900, letterSpacing: '-0.03em', lineHeight: 1.05, margin: '6px 0 0' }}>Events</h1>
        )}
      </div>
    </EventBand>
    {!loading && (
      <div className="vfo-ev-anim" style={{ animation: 'vfoEvIn 0.45s ease-out', maxWidth: '820px', margin: isPhone ? '-18px auto 0' : '-34px auto 0', padding: `0 ${isPhone ? 'var(--vfo-gutter)' : '24px'} 48px`, position: 'relative' }}>
        {event ? <LinkRequest event={event} tokenError={tokenError} /> : (
          <div style={card}>
            <h2 style={{ fontSize: '20px', fontWeight: 800, textAlign: 'center', margin: '0 0 8px' }}>There are no events open right now</h2>
            <p style={{ fontSize: '14px', color: 'var(--vfo-muted)', textAlign: 'center', margin: 0 }}>Upcoming events will appear here.</p>
          </div>
        )}
      </div>
    )}
  </>)
}

function LinkRequest({ event, tokenError }) {
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState('')

  async function submit(e) {
    e.preventDefault()
    if (!/^[^\s@,;<>()"]+@[^\s@,;<>()"]+\.[^\s@,;<>()"]+$/.test(email.trim())) { setError('Please enter a valid email address.'); return }
    setBusy(true); setError('')
    try {
      const res = await callApi('events_fusion_request_link', { email: email.trim() }, 1)
      setSent(res?.message || "We've sent you a link. Please check your inbox.")
    } catch (err) { setError(err?.message || 'Your link could not be sent. Please try again.') }
    finally { setBusy(false) }
  }

  return (
    <form onSubmit={submit} style={card} noValidate>
      <div style={{ fontSize: '18px', fontWeight: 800, marginBottom: '10px' }}>Fusion member registration</div>
      {tokenError && <div style={{ marginBottom: '14px' }}><ErrorLine>{tokenError}</ErrorLine></div>}
      {!sent && <p style={helpText}>Your membership includes complimentary registration for the {event.name}: for you, your corporate members and up to {event.free_guests} guests. Enter the email address on your membership and we'll email you a link to register. You don't need to sign in.</p>}
      {sent ? (
        <>
          <div role="status" style={{ display: 'flex', gap: '14px', alignItems: 'flex-start', padding: '10px 0 8px' }}>
            <div style={{ width: '40px', height: '40px', borderRadius: '50%', background: 'rgba(18,94,204,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#125ecc" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></svg>
            </div>
            <div>
              <div style={{ fontSize: '15px', fontWeight: 800, color: 'var(--vfo-ink)', marginBottom: '4px' }}>Check your inbox</div>
              <div style={{ fontSize: '13.5px', color: 'var(--vfo-muted)', lineHeight: 1.55 }}>{sent}</div>
            </div>
          </div>
          <p style={{ ...helpText, margin: '18px 0 0' }}>Didn't get it within a few minutes? Check your spam folder, <button type="button" onClick={() => { setSent(''); setEmail('') }} style={{ background: 'none', border: 'none', padding: 0, font: 'inherit', color: 'var(--vfo-link)', fontWeight: 600, cursor: 'pointer' }}>try the email on your membership</button>, or contact us at <a href="mailto:support@elitert.com" style={{ color: 'var(--vfo-link)', fontWeight: 600 }}>support@elitert.com</a>.</p>
        </>
      ) : (
        <div style={{ display: 'grid', gap: '14px', maxWidth: '420px' }}>
          <div>
            <label style={evLabel} htmlFor="fusion-email">Your email <span style={{ color: '#d93025' }}>*</span></label>
            <input id="fusion-email" type="email" name="email" autoComplete="email" value={email} onChange={e => { setEmail(e.target.value); setError('') }} style={evInput} />
          </div>
          <ErrorLine>{error}</ErrorLine>
          <div><button type="submit" disabled={busy} style={btnState({ ...btnPrimary, padding: '12px 24px', fontSize: '14px', borderRadius: '10px' }, busy)}>{busy ? 'Sending...' : 'Email me my link'}</button></div>
        </div>
      )}
      <p style={{ ...helpText, margin: '18px 0 0' }}>Already signed in to your VFO portal before? You can also register on the <a href="/member/login?next=%2Fmember%3Ftab%3Devents" style={{ color: 'var(--vfo-link)', fontWeight: 600, whiteSpace: 'nowrap' }}>Events tab</a>. Not a Fusion member? Tickets are on the <a href="/events" style={{ color: 'var(--vfo-link)', fontWeight: 600, whiteSpace: 'nowrap' }}>events page</a>.</p>
    </form>
  )
}

const card = { background: 'var(--vfo-card)', border: '1px solid var(--vfo-border-soft)', borderRadius: '18px', boxShadow: 'var(--vfo-shadow-card)', padding: 'var(--vfo-card-pad)' }
const helpText = { fontSize: '13px', color: 'var(--vfo-muted)', lineHeight: 1.55, margin: '0 0 16px' }
