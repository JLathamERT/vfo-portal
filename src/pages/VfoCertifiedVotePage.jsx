import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import TokenShell from '../components/shared/TokenShell'
import { formatDate } from '../lib/dates'

// The emailed Vote Yes / Vote No link for a VFO Certified nomination (2026-12-15).
// Opening it records the vote at once: no sign-in and no confirm click (the spec's
// one-click design, kept by Paxton 2026-12-15). The server reads everything from
// the token; this page only shows the answer. One call per page open, even under
// React StrictMode's double effect (the ref). A link from an earlier round of the
// vote answers 'superseded' and records nothing (round 2 updates, 2026-12-16).

const API_URL = import.meta.env.VITE_API_URL || 'https://ejpsprsmhpufwogbmxjv.supabase.co/functions/v1/vfo-admin-api'
const WORD = { yes: 'Yes', no: 'No' }

function Mark({ kind }) {
  const color = kind === 'ok' ? '#1b9254' : kind === 'bad' ? '#b23c30' : '#125ecc'
  const path = kind === 'ok' ? 'M5 12.5l4.5 4.5L19 7.5' : kind === 'bad' ? 'M12 7v6M12 16.5v.5' : 'M12 11v6M12 7.5v.5'
  return (
    <div style={{ width: '64px', height: '64px', borderRadius: '50%', background: `${color}1f`, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px' }}>
      <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path} /></svg>
    </div>
  )
}

function view(res) {
  const who = res.member_name || 'this member'
  const portal = res.nomination_id ? `/admin?tab=vfo_certified&nomination=${res.nomination_id}` : '/admin?tab=vfo_certified'
  switch (res.state) {
    case 'recorded':
      return { kind: 'ok', title: 'Vote recorded', message: `Thanks ${res.voter_first || ''}, your ${WORD[res.vote]} vote for ${who}'s VFO Certified nomination is recorded.`.replace('Thanks ,', 'Thanks,') }
    case 'already':
      return { kind: 'info', title: 'Already voted', message: `You already voted ${WORD[res.vote] || ''} on ${formatDate(res.voted_at) || 'an earlier date'} for ${who}'s VFO Certified nomination. Nothing has changed.` }
    case 'closed':
      return { kind: 'info', title: 'Voting has closed', message: `Voting on ${who}'s VFO Certified nomination has closed. Nothing has changed.` }
    case 'superseded':
      return { kind: 'info', title: 'A newer vote has started', message: 'Please use the links in the latest email. Nothing was recorded from this link.', link: portal }
    case 'expired':
      return { kind: 'bad', title: 'This link has expired', message: 'Vote links work for 30 days. You can still vote in the portal.', link: portal }
    case 'busy':
      return { kind: 'bad', title: 'Too many tries', message: res.error || 'Please wait a few minutes and try again.' }
    case 'invalid':
      return { kind: 'bad', title: "This link isn't valid", message: 'Check that you opened the whole link from the email, or vote in the portal.', link: '/admin?tab=vfo_certified' }
    default:
      return { kind: 'bad', title: 'Something went wrong', message: res.error || 'Your vote was not recorded. Please try the link again in a few minutes.' }
  }
}

export default function VfoCertifiedVotePage() {
  const [searchParams] = useSearchParams()
  const [res, setRes] = useState(null)
  const sent = useRef(false)

  useEffect(() => {
    if (sent.current) return
    sent.current = true
    const t = searchParams.get('t') || ''
    const v = searchParams.get('v') || ''
    if (!t || (v !== 'yes' && v !== 'no')) { setRes({ state: 'invalid' }); return }
    ;(async () => {
      try {
        const r = await fetch(API_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'vfo_certified_vote_by_token', t, v }),
        })
        const data = await r.json().catch(() => ({}))
        setRes(data && data.state ? data : { state: 'error' })
      } catch {
        setRes({ state: 'error', error: 'Unable to connect. Please check your connection and try the link again.' })
      }
    })()
  }, [])

  if (!res) {
    return (
      <TokenShell maxWidth={520}>
        <div style={{ textAlign: 'center', padding: '12px 0' }}>
          <Mark kind="info" />
          <h1 style={titleStyle}>Recording your vote...</h1>
          <p style={messageStyle}>Please keep this page open.</p>
        </div>
      </TokenShell>
    )
  }

  const v = view(res)
  return (
    <TokenShell maxWidth={520}>
      <div style={{ textAlign: 'center', padding: '12px 0' }}>
        <Mark kind={v.kind} />
        <h1 style={titleStyle}>{v.title}</h1>
        <p style={messageStyle}>{v.message}</p>
        {v.link && (
          <a href={v.link} style={{ display: 'inline-block', marginTop: '20px', padding: '10px 22px', borderRadius: '10px', background: 'linear-gradient(135deg, #125ecc 0%, #0a85e8 100%)', color: '#fff', fontWeight: 600, fontSize: '14px', textDecoration: 'none' }}>Open the portal</a>
        )}
      </div>
    </TokenShell>
  )
}

const titleStyle = { fontSize: '22px', fontWeight: 700, color: 'var(--vfo-ink)', margin: '0 0 10px' }
const messageStyle = { fontSize: '15px', color: 'var(--vfo-muted)', lineHeight: 1.6, margin: 0 }
