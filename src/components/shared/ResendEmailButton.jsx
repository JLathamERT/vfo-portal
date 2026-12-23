import { useCallback, useEffect, useRef, useState } from 'react'
import { callApi } from '../../lib/api'
import { useFlash } from '../../lib/flash'
import Modal from './Modal'
import { btnPrimary, btnSecondary, btnStep, btnState } from './buttonStyles'

// Re-send client emails (2026-12-22, Portal Backlog #20). The small "Re-send email"
// button on the client-email step a case is at, and its "Are you sure?" pop-up.
// The backend decides which emails can be re-sent now (client_email_resend_options,
// utils/client-email-resend.ts); a tracker draws a button only for what it returns.
// Admins call the plain actions; a member on their own Direct tax plan calls the
// tax_direct_ twins with tax_plan_id. Nothing shows while the switch is off.

// A step that keeps only a day (a tracker step's completed date) comes back as midnight
// UTC: show it as that calendar day, as the tracker row does, not a day early in US time.
const DAY_ONLY = /^\d{4}-\d{2}-\d{2}(T00:00:00(\.0+)?(Z|\+00(:?00)?))?$/
const fmtDay = (iso) => {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const dayOnly = DAY_ONLY.test(String(iso))
  return d.toLocaleDateString('en-US', { month: '2-digit', day: '2-digit', year: 'numeric', ...(dayOnly ? { timeZone: 'UTC' } : {}) })
}

/**
 * The re-send options of one case. `enabled` false (a tax planner, a client, a member
 * who does not run the case) loads nothing. `refreshKey` reloads them: pass anything
 * that changes when a step is saved. A failed load shows no buttons and never blocks
 * the page.
 */
export function useResendOptions({ scope, scopeId, direct = false, enabled = true, refreshKey = '' }) {
  const [options, setOptions] = useState([])
  const seq = useRef(0)
  const load = useCallback(async () => {
    const mine = ++seq.current
    if (!enabled || !scopeId) { setOptions([]); return }
    try {
      const res = direct
        ? await callApi('tax_direct_email_resend_options', { tax_plan_id: scopeId })
        : await callApi('client_email_resend_options', { scope, scope_id: scopeId })
      if (mine === seq.current) setOptions(Array.isArray(res?.options) ? res.options : [])
    } catch (err) {
      console.error('client_email_resend_options failed', err)
      if (mine === seq.current) setOptions([])
    }
  }, [scope, scopeId, direct, enabled])
  useEffect(() => { load() }, [load, refreshKey])
  const resend = useCallback((emailKey) => direct
    ? callApi('tax_direct_email_resend', { tax_plan_id: scopeId, email_key: emailKey })
    : callApi('client_email_resend', { scope, scope_id: scopeId, email_key: emailKey }), [scope, scopeId, direct])
  const byKey = (key) => options.find(o => o.email_key === key) || null
  return { options, byKey, reload: load, resend }
}

/** The button for one option from useResendOptions. `onDone` runs after the pop-up closes on a send or a refusal. */
export default function ResendEmailButton({ option, resend, onDone }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [movedOn, setMovedOn] = useState(false)
  const [done, setDone] = useState(null)
  useFlash(done, () => setDone(null))

  if (!option) return null
  const draft = option.mode === 'draft'
  const title = option.last_resent_at
    ? `Last re-sent ${fmtDay(option.last_resent_at)}${option.last_resent_by ? ` by ${option.last_resent_by}` : ''}`
    : 'Send this email to the client again'

  const close = () => {
    if (busy) return
    const refresh = movedOn
    setOpen(false); setError(null); setMovedOn(false)
    if (refresh) onDone?.()
  }

  async function confirm() {
    if (busy) return
    setBusy(true); setError(null)
    try {
      const res = await resend(option.email_key)
      setOpen(false)
      setDone(res?.mode === 'draft' ? 'Email drafted' : 'Email sent')
      onDone?.()
    } catch (err) {
      const msg = err?.message || 'The email could not be re-sent.'
      setError(msg)
      // The case moved on while the page was open: nothing was sent, and the row
      // refreshes when the pop-up closes.
      if (err?.data?.moved_on) setMovedOn(true)
    } finally { setBusy(false) }
  }

  const row = (label, value) => (
    <div style={{ display: 'flex', gap: '12px', fontSize: '13px', padding: '4px 0' }}>
      <span style={{ width: '90px', flexShrink: 0, color: 'var(--vfo-muted)', fontWeight: 600 }}>{label}</span>
      <span style={{ color: 'var(--vfo-ink)', minWidth: 0, overflowWrap: 'anywhere' }}>{value || '—'}</span>
    </div>
  )

  return (
    <>
      {done
        ? <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--vfo-success-text-2)', fontFamily: 'Inter, sans-serif', whiteSpace: 'nowrap' }}>✓ {done}</span>
        : <button type="button" title={title} onClick={(e) => { e.stopPropagation(); setOpen(true) }} style={btnStep}>Re-send email</button>}
      {open && (
        <Modal title="Re-send this email?" onClose={close} width={500}
          footer={movedOn
            ? <button type="button" onClick={close} style={btnSecondary}>Close</button>
            : <>
                <button type="button" onClick={close} disabled={busy} style={btnState(btnSecondary, busy)}>Cancel</button>
                <button type="button" onClick={confirm} disabled={busy} style={btnState(btnPrimary, busy)}>
                  {busy ? (draft ? 'Drafting…' : 'Sending…') : (draft ? 'Create new draft' : 'Re-send email')}
                </button>
              </>}>
          <div onClick={(e) => e.stopPropagation()}>
            {row('Email', option.step)}
            {row('Subject', option.subject)}
            {row('To', (option.to || []).join(', '))}
            {(option.cc || []).length > 0 && row('Cc', option.cc.join(', '))}
            {row('First sent', fmtDay(option.first_sent_at))}
            {option.last_resent_at && row('Last re-sent', `${fmtDay(option.last_resent_at)}${option.last_resent_by ? ` by ${option.last_resent_by}` : ''}`)}
            <p style={{ fontSize: '13px', color: 'var(--vfo-muted)', lineHeight: 1.5, margin: '12px 0 0' }}>
              {draft
                ? 'This email is set to Draft. A new draft is made in Gmail, and the client gets nothing until someone opens it and presses Send.'
                : 'This goes to the client straight away, with the same wording, links and attachments as before. Nothing else about the case changes.'}
            </p>
            {error && <div style={{ fontSize: '12.5px', color: '#e74c3c', fontWeight: 600, marginTop: '10px' }}>{movedOn ? `Nothing was sent. ${error}` : error}</div>}
          </div>
        </Modal>
      )}
    </>
  )
}
