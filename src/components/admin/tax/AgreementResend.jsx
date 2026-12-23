import { useEffect, useState } from 'react'
import { callApi } from '../../../lib/api'
import { btnStep, btnState } from '../../shared/buttonStyles'

// Shown under "Engagement agreement created and sent for signing" when the agreement
// out for signature can no longer be signed (BoldSign says it expired, was declined or
// was withdrawn). Re-send makes a new one with the same terms and emails it.
// Tax (TaxPrioritiesTab) and MAP 1 (ClientTrackViewV2) both use it: the caller names
// the row's "sent" and "signed" fields, the status action and the send action, each
// with its body. The status action may answer `mode: 'draft'` when the email it sends
// is set to Draft.
const WORDS = { expired: 'Agreement expired', declined: 'Agreement declined', revoked: 'Agreement withdrawn' }

export default function AgreementResend({ row, sentField, signedField, statusAction, statusBody, sendAction, sendBody, onSent }) {
  const [ended, setEnded] = useState(null)
  const [mode, setMode] = useState(null)
  const [busy, setBusy] = useState(false)

  const waiting = row?.[sentField] === 'Yes' && !!row?.boldsign_doc_id && row?.[signedField] !== 'Yes'
  const statusKey = JSON.stringify(statusBody || {})
  useEffect(() => {
    setEnded(null)
    setMode(null)
    if (!waiting) return
    let on = true
    callApi(statusAction, statusBody)
      .then(res => { if (on) { setEnded(res?.ended || null); setMode(res?.mode || null) } })
      .catch(err => console.error(`${statusAction} failed`, err))
    return () => { on = false }
  }, [statusAction, statusKey, row?.boldsign_doc_id, waiting])

  if (!waiting || !ended) return null

  async function resend() {
    if (busy) return
    const ask = mode === 'draft'
      ? 'Make a new agreement?\n\nA new copy with the same fees is made for signing, and the old one stays closed. Its email is set to Draft: a new draft is made in Gmail, and nobody gets it until someone opens it and presses Send.'
      : 'Send a new agreement?\n\nA new copy with the same fees is emailed for signing, and the old one stays closed.'
    if (!window.confirm(ask)) return
    setBusy(true)
    try {
      const res = await callApi(sendAction, { ...sendBody, resend: true })
      if (!res?.signing_link) alert('The agreement was sent, but its signing link could not be read, so the email has no signing button. Please tell the portal team.')
      setEnded(null)
      await onSent?.()
    } catch (err) {
      alert('Re-send failed: ' + (err?.message || 'unknown error'))
    } finally { setBusy(false) }
  }

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '5px 0', borderBottom: '1px solid var(--vfo-border-soft)', flexWrap: 'wrap' }}>
      <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: 'transparent', flexShrink: 0, border: '1px solid var(--vfo-border-mid)' }} />
      <span className="vfo-substepname" style={{ fontSize: '12px', color: 'var(--vfo-ink)' }}>{WORDS[ended]}</span>
      <button type="button" disabled={busy} onClick={resend} style={{ ...btnState(btnStep, busy), marginLeft: 'auto' }}>
        {busy ? 'Sending…' : 'Re-send agreement'}
      </button>
    </div>
  )
}
