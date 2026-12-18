import { useState } from 'react'
import { callApi } from '../../lib/api'
import { btnPrimary, btnState } from '../shared/buttonStyles'
import { useFlash } from '../../lib/flash'

// Admin "Send account-setup email" button — emails a /set-password link so the
// person chooses their own passcode. Used in the member, specialist, tax planner
// and client Settings tabs. MANUAL_login_setup is in Send mode on both sites, so it
// goes at once (it said "drafted" until 2026-12-03).
export default function SendSetupEmailButton({ loginType, subjectId, hint }) {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null) // { ok, text }
  useFlash(msg, () => setMsg(null), m => m?.ok)

  async function send() {
    setBusy(true); setMsg(null)
    try {
      const d = await callApi('send_login_setup_email', { login_type: loginType, subject_id: subjectId })
      if (d.success) setMsg({ ok: true, text: `Setup email sent to ${d.email}.` })
      else setMsg({ ok: false, text: d.error || 'Could not send the email.' })
    } catch (e) { setMsg({ ok: false, text: e.message || 'Could not send the email.' }) }
    setBusy(false)
  }

  return (
    <div>
      <button onClick={send} disabled={busy} style={btnState(btnPrimary, busy)}>
        {busy ? 'Sending…' : 'Send account-setup email'}
      </button>
      {hint && <p style={{ fontSize: '12px', color: 'var(--vfo-muted)', marginTop: '10px', marginBottom: 0 }}>{hint}</p>}
      {msg && <p style={{ fontSize: '13px', marginTop: '10px', marginBottom: 0, color: msg.ok ? '#1f9d55' : '#d93025' }}>{msg.text}</p>}
    </div>
  )
}
