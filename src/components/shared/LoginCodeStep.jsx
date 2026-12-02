import { useState } from 'react'
import { btnPrimary, btnState } from './buttonStyles'
import { SettingRow, Switch } from './ProfileKit'

// Step 2 of the admin and tax planner sign-in (2026-12-02): after a correct
// passcode the server emails a 6-digit code. The code box is the decision pages'
// (DecisionCodeCard); the trust choice is the Form page's SettingRow + Switch.
//
// onVerify(code, trust) resolves on success (the page has moved on) or throws
// with the message to show. onResend() signs in again with the passcode already
// typed, which emails a new code. onBack() returns to the passcode step.
export default function LoginCodeStep({ maskedEmail, expiresMinutes = 15, onVerify, onResend, onBack }) {
  const [code, setCode] = useState('')
  const [trust, setTrust] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [info, setInfo] = useState('')

  async function submit(e) {
    e.preventDefault()
    if (code.length !== 6 || busy) return
    setBusy(true)
    setErr('')
    setInfo('')
    try {
      await onVerify(code, trust)
    } catch (ex) {
      setErr(ex.message || 'That code did not work. Please try again.')
      setBusy(false)
    }
  }

  async function resend() {
    if (busy) return
    setBusy(true)
    setErr('')
    setInfo('')
    try {
      await onResend()
      setCode('')
      setInfo('A new code has been sent.')
    } catch (ex) {
      setErr(ex.message || 'We could not send a new code.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <p style={{ color: 'var(--vfo-muted)', fontSize: '14px', lineHeight: 1.6, margin: 0 }}>
        We have emailed a 6-digit sign-in code to{maskedEmail ? <> <strong style={{ color: 'var(--vfo-ink)' }}>{maskedEmail}</strong></> : ' your email address'}. Enter it below to finish signing in.
      </p>
      <input
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
        placeholder="000000"
        aria-label="Sign-in code"
        autoFocus
        style={codeInputStyle}
      />
      <SettingRow title="Trust this device for 30 days" hint="Skip the emailed code on this browser. Only turn this on for your own computer.">
        <Switch on={trust} onClick={() => setTrust(t => !t)} label="Trust this device for 30 days" disabled={busy} />
      </SettingRow>
      {err && <p style={{ color: '#d93025', fontWeight: 600, fontSize: '13px', margin: 0 }}>{err}</p>}
      {info && !err && <p style={{ color: 'var(--vfo-muted)', fontSize: '13px', margin: 0 }}>{info}</p>}
      <button type="submit" disabled={busy || code.length !== 6} style={{ ...btnState(btnPrimary, busy || code.length !== 6), padding: '13px', fontSize: '15px', marginTop: '4px' }}>
        {busy ? 'Checking...' : 'Verify and sign in'}
      </button>
      <p style={{ color: 'var(--vfo-muted)', fontSize: '13px', margin: 0, textAlign: 'center', lineHeight: 1.6 }}>
        The code expires in {expiresMinutes} minutes.{' '}
        <button type="button" onClick={resend} disabled={busy} style={linkStyle}>Send a new code</button>
      </p>
      <p style={{ color: 'var(--vfo-muted)', fontSize: '13px', margin: 0, textAlign: 'center', cursor: 'pointer' }} onClick={() => !busy && onBack()}>← Back to sign in</p>
    </form>
  )
}

const codeInputStyle = { alignSelf: 'center', width: '220px', maxWidth: '100%', boxSizing: 'border-box', textAlign: 'center', fontSize: '28px', letterSpacing: '8px', fontWeight: 700, padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--vfo-border-strong)', background: 'var(--vfo-input)', color: 'var(--vfo-ink)', fontFamily: 'inherit' }
const linkStyle = { background: 'none', border: 'none', padding: 0, color: '#0a85e8', fontWeight: 600, cursor: 'pointer', fontSize: '13px', fontFamily: 'inherit' }
