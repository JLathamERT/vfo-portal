import { useEffect, useState } from 'react'
import { callApi } from '../../lib/api'
import { formatDate } from '../../lib/dates'
import Modal, { errorText, fieldLabel, inputStyle } from '../shared/Modal'
import { btnPrimary, btnSecondary, btnState } from '../shared/buttonStyles'

// One "Paused" (Issue #743): the profile's Paused switch, for a member whose
// membership the portal bills. Pausing is never "payouts only" here: the months
// picked stop the membership payments (membership_pause, the same action as
// Accounting > Members > Pause Membership Payments), and the server marks the
// member Paused until the payments start again, which holds their payouts.
export default function PauseMemberModal({ fullName, firstName, standing, onClose, onPaused }) {
  const [months, setMonths] = useState('1')
  const [preview, setPreview] = useState(null)
  const [previewBusy, setPreviewBusy] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const monthsNum = /^\d+$/.test(String(months).trim()) ? Number(String(months).trim()) : NaN
  const monthsValid = Number.isInteger(monthsNum) && monthsNum >= 1 && monthsNum <= 12

  // The dry run gives the dates the pop-up shows, the same maths as the commit.
  useEffect(() => {
    if (!monthsValid) { setPreview(null); return }
    let live = true
    setPreviewBusy(true); setErr('')
    const t = setTimeout(() => {
      callApi('membership_pause', { plan_id: standing.plan_id, months: monthsNum, preview: true })
        .then(res => { if (live) setPreview(res) })
        .catch(e => { if (live) { setPreview(null); setErr(e.message) } })
        .finally(() => { if (live) setPreviewBusy(false) })
    }, 250)
    return () => { live = false; clearTimeout(t) }
  }, [monthsValid, monthsNum, standing.plan_id])

  async function pause() {
    if (!monthsValid || !preview || busy) return
    setBusy(true); setErr('')
    try {
      const res = await callApi('membership_pause', { plan_id: standing.plan_id, months: monthsNum })
      onPaused(res)
    } catch (e) { setErr(e.message) }
    finally { setBusy(false) }
  }

  const amount = Number(standing.amount_per_pull) > 0
    ? ` of $${Number(standing.amount_per_pull).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}/${standing.frequency === 'monthly' ? 'month' : 'year'}`
    : ''
  const blocked = busy || !monthsValid || !preview || previewBusy
  const plural = monthsNum === 1 ? '' : 's'

  return (
    <Modal title={`Pause ${fullName}`} onClose={() => { if (!busy) onClose() }}
      footer={<>
        <button type="button" style={btnSecondary} disabled={busy} onClick={onClose}>Cancel</button>
        <button type="button" style={btnState(btnPrimary, blocked)} disabled={blocked} onClick={pause}>
          {busy ? 'Pausing…' : monthsValid ? `Pause for ${monthsNum} month${plural}` : 'Pause'}
        </button>
      </>}>
      <div style={{ fontSize: '14px', color: 'var(--vfo-ink-2)', lineHeight: 1.5 }}>
        Pausing stops {firstName}'s membership payments{amount} and holds their revenue share payouts. It ends by itself when the payments start again.
      </div>
      <div style={{ marginTop: '16px', maxWidth: '220px' }}>
        <label style={fieldLabel}>For how many months? <span style={{ color: '#d93025' }}>*</span></label>
        <input type="number" min="1" max="12" step="1" value={months} onChange={e => setMonths(e.target.value)} style={inputStyle} />
      </div>
      {!monthsValid && <div style={errorText}>Enter a whole number of months from 1 to 12.</div>}
      {monthsValid && preview && (
        <div style={{ marginTop: '14px', paddingTop: '12px', borderTop: '1px solid var(--vfo-border-soft)', fontSize: '13.5px', color: 'var(--vfo-ink-2)', lineHeight: 1.6, opacity: previewBusy ? 0.55 : 1 }}>
          <div style={{ fontWeight: 700, color: 'var(--vfo-ink)' }}>Paused until {formatDate(preview.paused_until, '—')}</div>
          <div>
            {!preview.resume_due_date && 'No more payments are due this membership year. '}
            Renewal moves to {formatDate(preview.new_renewal_date, '—')}.
          </div>
        </div>
      )}
      {monthsValid && previewBusy && !preview && (
        <div style={{ marginTop: '14px', fontSize: '12.5px', color: 'var(--vfo-faint)' }}>Working out the dates…</div>
      )}
      {err && <div style={errorText}>{err}</div>}
    </Modal>
  )
}
