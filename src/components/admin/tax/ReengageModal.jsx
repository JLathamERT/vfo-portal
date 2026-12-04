import { useEffect, useState } from 'react'
import { callApi } from '../../../lib/api'
import Modal, { errorText, fieldLabel, inputStyle } from '../../shared/Modal'
import { btnPrimary, btnSecondary, btnState } from '../../shared/buttonStyles'
import { formatDate } from '../../../lib/dates'

// Re-engage a refunded tax plan (2026-12-04, tax_plan_reengage). The team enters
// the new fee; the client (the member on a member-pays plan) is emailed a payment
// request. Once the retainer has cleared the plan carries on from Client decision
// 1 by itself, revenue shares included. Admins only.

const usd = (n) => `$${(Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const digits = (raw) => {
  const cleaned = String(raw ?? '').replace(/[^0-9.]/g, '')
  const [whole, ...rest] = cleaned.split('.')
  return rest.length ? `${whole}.${rest.join('').slice(0, 2)}` : whole
}
const cents = (s) => (s === '' || s == null || isNaN(Number(s)) ? NaN : Math.round(Number(s) * 100))
const plain = (html) => String(html || '')
  .replace(/<br\s*\/?>/gi, '\n').replace(/<a [^>]*>([^<]*)<\/a>/gi, '[$1 button]').replace(/<[^>]+>/g, '')
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")

const SHARES = [
  ['member_share', 'Member'],
  ['tax_planner_share', 'Tax planner'],
  ['strategic_partner_share', 'Strategic partner'],
  ['vfos_share', 'VFO Services'],
]

// One row of boxes. The boxes sit on the same line whatever their labels: each
// cell pins its box to the bottom, so a label that wraps to two lines only pushes
// its own label up.
const row = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '12px', alignItems: 'end' }
const readBox = { ...inputStyle, background: 'var(--vfo-tint)', fontWeight: 600, minHeight: '38px' }
const hint = { fontSize: '11.5px', color: 'var(--vfo-faint)', marginTop: '6px', lineHeight: 1.5 }
const shownUsd = (v) => (v == null || v === '' ? '—' : usd(v))

function Cell({ label, htmlFor, children }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', minWidth: 0 }}>
      <label style={{ ...fieldLabel, fontSize: '11px' }} htmlFor={htmlFor}>{label}</label>
      {children}
    </div>
  )
}

export default function ReengageModal({ plan, clientName, onClose, onDone }) {
  const [fee, setFee] = useState('')
  const [preview, setPreview] = useState(null)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  // One figure, as on the Tax 3 pricing step: the total, or on a member-paying
  // classic plan the client's price (gross), of which we request 2/3. The server
  // works out the fee, the 50/50 retainer / implementation and the shares.
  const gross = plan.member_paying_on_behalf === true && plan.tax_route !== 'direct'
  const fc = cents(fee)
  const valid = Number.isFinite(fc) && fc > 0

  useEffect(() => {
    setPreview(null)
    if (!valid) return
    let on = true
    setLoading(true); setError('')
    const t = setTimeout(() => {
      callApi('tax_plan_reengage', { tax_plan_id: plan.id, preview: true, fee: fc / 100 })
        .then(res => { if (on) setPreview(res) })
        .catch(err => { if (on) setError(err.message || 'Could not work out the new fee') })
        .finally(() => { if (on) setLoading(false) })
    }, 400)
    return () => { on = false; clearTimeout(t) }
  }, [plan.id, fc])

  const cannot = !valid || !preview || loading || saving

  async function send() {
    if (cannot) return
    if (!confirm(`Re-engage at ${usd(preview.total_fee)} and send the payment request?\n\nThe plan goes back in progress with the new fee, and the payment request is emailed now. Once the retainer has cleared, the revenue shares are paid and the plan carries on from Client decision 1.`)) return
    setSaving(true); setError('')
    try {
      await callApi('tax_plan_reengage', { tax_plan_id: plan.id, fee: fc / 100 })
      onDone()
      onClose()
    } catch (err) {
      setError(err.message || 'The plan was not re-engaged')
      setSaving(false)
      if (/re-engaged, but/i.test(err.message || '')) onDone()
    }
  }

  const shares = preview?.shares || {}
  const positive = (v) => Number(String(v ?? '').replace(/[$,]/g, '')) > 0
  const shown = SHARES.filter(([k]) => positive(plan[k]) || positive(shares[k]))
  const email = preview?.email

  return (
    <Modal title={`Re-engage${clientName ? ` - ${clientName}` : ''}`} onClose={() => { if (!saving) onClose() }} width={620}
      footer={<>
        <button style={btnState(btnSecondary, saving)} disabled={saving} onClick={onClose}>Cancel</button>
        <button style={btnState(btnPrimary, cannot)} disabled={cannot} onClick={send}>{saving ? 'Sending…' : 'Re-engage and send payment request'}</button>
      </>}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div style={{ fontSize: '13px', color: 'var(--vfo-muted)', lineHeight: 1.5 }}>
          The client was refunded {usd(plan.refund_amount)}{plan.refund_date ? ` on ${formatDate(plan.refund_date)}` : ''} and wants to continue on this plan. Enter the new fee. Their earlier payment and refund stay in Payments.
        </div>

        <div>
          <div style={fieldLabel}>Fee</div>
          <div style={row}>
            <Cell label={gross ? "Client's price (gross)" : 'Total fee'} htmlFor="reengage-fee">
              <input id="reengage-fee" inputMode="decimal" autoComplete="off" value={fee} onChange={e => setFee(digits(e.target.value))} placeholder="0.00" style={inputStyle} />
            </Cell>
            {gross && <Cell label="Requested from the member"><div style={readBox}>{shownUsd(preview?.total_fee)}</div></Cell>}
            <Cell label="Retainer (paid now)"><div style={readBox}>{shownUsd(preview?.retainer_amount)}</div></Cell>
            <Cell label="Implementation (later)"><div style={readBox}>{shownUsd(preview?.implementation_amount)}</div></Cell>
          </div>
          <div style={hint}>
            {gross
              ? (preview?.member_keeps != null ? `The member keeps ${usd(preview.member_keeps)} (1/3). We request the other 2/3, split 50/50 between the retainer and the implementation fee.` : 'The full price the client is paying. The member keeps 1/3; we request the other 2/3, split 50/50 between the retainer and the implementation fee.')
              : 'Split 50/50 between the retainer now and the implementation fee later.'}
          </div>
        </div>

        {shown.length > 0 && (
          <div>
            <div style={fieldLabel}>Revenue split (of the whole fee)</div>
            <div style={row}>
              {shown.map(([k, label]) => (
                <Cell key={k} label={label}><div style={readBox}>{shownUsd(preview ? shares[k] : null)}</div></Cell>
              ))}
            </div>
            <div style={hint}>
              {loading ? 'Working out the split…' : `Was ${shown.map(([k, label]) => `${label} ${usd(plan[k])}`).join(', ')}. ${gross ? 'Member paying: 50% tax planner, 50% VFO Services, as on the pricing step.' : 'Each share moves with the total, like Amend fee.'} Paid once the retainer has cleared.`}
            </div>
          </div>
        )}

        {email && (
          <div>
            <div style={fieldLabel}>Payment request email</div>
            <div style={{ border: '1px solid var(--vfo-border-soft)', borderRadius: '10px', overflow: 'hidden' }}>
              <div style={{ background: 'var(--vfo-tint)', padding: '10px 14px', fontSize: '12px', color: 'var(--vfo-muted)', lineHeight: 1.6, overflowWrap: 'anywhere' }}>
                <div>To: {(email.to || []).join(', ')}</div>
                {(email.cc || []).length > 0 && <div>Cc: {email.cc.join(', ')}</div>}
                <div style={{ color: 'var(--vfo-ink)', fontWeight: 600 }}>{email.subject}</div>
              </div>
              <div style={{ padding: '14px', fontSize: '13px', color: 'var(--vfo-ink)', lineHeight: 1.6, whiteSpace: 'pre-line' }}>{plain(email.body).trim()}</div>
            </div>
          </div>
        )}

        {error && <div style={{ ...errorText, marginTop: 0 }}>{error}</div>}
      </div>
    </Modal>
  )
}
