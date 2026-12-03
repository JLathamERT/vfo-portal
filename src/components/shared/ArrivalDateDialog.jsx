import { useState } from 'react'
import { btnPrimary, btnSecondary, btnState } from './buttonStyles'
import Modal, { errorText, fieldLabel, inputStyle } from './Modal'

// The day a check or bank transfer arrived (plan: docs/plans/accounting-payment-month,
// step 3). Accounting files the payment in that day's month, so it is asked at Check
// cleared / Mark payment received: today by default, never a future day.
export function etTodayIso() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
}

export default function ArrivalDateDialog({ title, children, confirmLabel, busyLabel, initialDate, hint, onConfirm, onClose }) {
  const today = etTodayIso()
  const [day, setDay] = useState(initialDate && initialDate <= today ? initialDate : today)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const ok = /^\d{4}-\d{2}-\d{2}$/.test(day) && day <= today && !busy

  const submit = async () => {
    if (!ok) return
    setBusy(true); setError('')
    try { await onConfirm(day) } catch (e) { setError(e?.message || String(e)); setBusy(false) }
  }

  return (
    <Modal title={title} onClose={() => { if (!busy) onClose() }}
      footer={(
        <>
          <button style={btnState(btnSecondary, busy)} disabled={busy} onClick={onClose}>Cancel</button>
          <button style={btnState(btnPrimary, !ok)} disabled={!ok} onClick={submit}>{busy ? (busyLabel || 'Working…') : confirmLabel}</button>
        </>
      )}>
      {children && <div style={{ fontSize: '13px', color: 'var(--vfo-muted)', marginBottom: '14px', lineHeight: 1.5 }}>{children}</div>}
      <label style={fieldLabel} htmlFor="arrival-date">Date the money arrived <span style={{ color: '#d93025' }}>*</span></label>
      <input id="arrival-date" type="date" value={day} max={today} onChange={(e) => setDay(e.target.value)} style={{ ...inputStyle, maxWidth: '200px' }} />
      <div style={{ fontSize: '12px', color: 'var(--vfo-faint)', marginTop: '6px' }}>Accounting files the payment in this month.</div>
      {hint && <div style={{ fontSize: '12.5px', color: 'var(--vfo-muted)', marginTop: '10px' }}>{hint}</div>}
      {error && <div style={errorText}>{error}</div>}
    </Modal>
  )
}
