import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import TokenShell from '../components/shared/TokenShell'
import { IconBadge } from '../components/shared/ProfileKit'
import { btnPrimary } from '../components/shared/buttonStyles'
import { claimConnectState } from '../lib/calendarConnect'

// /calendar-connected?state=&code= (2026-12-15): where Google sends someone back after
// "Connect my calendar". It hands Google's one-time code to the server, once, and only
// when this tab is the one that started it (lib/calendarConnect.js).

const API_URL = import.meta.env.VITE_API_URL || 'https://ejpsprsmhpufwogbmxjv.supabase.co/functions/v1/vfo-admin-api'

export default function CalendarConnectedPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [result, setResult] = useState(null)
  const sent = useRef(false)

  useEffect(() => {
    if (sent.current) return
    sent.current = true
    const state = params.get('state')
    // The code is used once: it never stays in the address bar or the history.
    window.history.replaceState(null, '', '/calendar-connected')
    if (!claimConnectState(state)) { setResult({ error: 'This page has expired. Please connect your calendar again.' }); return }
    fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'calendar_connect_finish', state, code: params.get('code') || '' }) })
      .then(r => r.json())
      .then(setResult)
      .catch(() => setResult({ error: 'We could not finish connecting. Please check your connection and try again.' }))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const bad = !!result?.error
  const title = !result ? 'Connecting your calendar' : bad ? "Your calendar isn't connected" : 'Your calendar is connected'
  return (
    <TokenShell maxWidth={520}>
      <div role="status" style={{ textAlign: 'center', padding: '8px 0' }}>
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '18px' }}><IconBadge icon={bad ? 'alert' : 'calendar'} tone={bad ? 'gold' : 'blue'} size={52} /></div>
        <h1 style={{ fontSize: '22px', fontWeight: 800, color: 'var(--vfo-heading)', letterSpacing: '-0.01em', lineHeight: 1.25, margin: '0 0 8px' }}>{title}</h1>
        <div style={{ fontSize: '14.5px', color: 'var(--vfo-muted)', lineHeight: 1.6 }}>
          {!result && 'This takes a few seconds.'}
          {bad && result.error}
          {result && !bad && <>The portal can now see when <strong style={{ color: 'var(--vfo-ink)', overflowWrap: 'anywhere' }}>{result.account_email || 'your Google calendar'}</strong> is busy, so it can find meeting times by itself. It never sees what your meetings are.</>}
        </div>
        {result?.return_to && <button type="button" onClick={() => navigate(result.return_to)} style={{ ...btnPrimary, marginTop: '22px' }}>{bad ? 'Go back' : 'Continue'}</button>}
      </div>
    </TokenShell>
  )
}
