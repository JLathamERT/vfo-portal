import { useCallback, useEffect, useState } from 'react'
import { callApi, getSession } from '../../lib/api'
import ListTable, { ListText } from '../shared/ListTable'
import { ListHeader } from '../shared/TrackKit'
import { TableSkeleton } from '../shared/Skeleton'
import ExpandChevron from '../shared/ExpandChevron'
import Modal, { fieldLabel, inputStyle, errorText } from '../shared/Modal'
import { MemberNameLink } from '../shared/personLinks'
import { btnPrimary, btnSecondary, btnOutline, BTN_SMALL, btnState } from '../shared/buttonStyles'
import { statusColor, AMBER } from '../shared/statusColors'
import { formatDateTime } from '../../lib/dates'
import { canSeeAdminTab } from './adminTabs'
import { memberTypeLabel } from '../shared/memberTypes'
import { useFlash } from '../../lib/flash'

// Member Profile > Introductions (admin view, 2026-12-07, backlog #79): the members
// this member introduced (their profile's "Introduced By" names this member) and the
// monthly introduction payments made to this member for each. "Pay" sends the
// payment by manual Stripe payment (member_introduction_pay), one per introduced
// member per month; it needs the Accounting grant, like the Accounting tool it uses.

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const money = n => (n == null || n === '' ? '—' : `$${Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`)
// "2026-12-01" (a DATE) -> "December 2026", read as stored (HOUSE_STYLE: a period keeps its month label).
const monthLabel = d => { const [y, m] = String(d || '').split('-'); return y && m ? `${MONTHS[Number(m) - 1]} ${y}` : '—' }
const thisMonth = () => { const n = new Date(); return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}` }

const STATUS = {
  sent: { label: 'Paid', color: '#1b9254' },
  recorded: { label: 'Recorded from the sheets', color: 'var(--vfo-muted)' },
  failed: { label: 'Failed', color: '#e74c3c' },
  pending: { label: 'Outcome unknown: check Stripe', color: AMBER },
}

export default function MemberIntroductionsTab({ member }) {
  const memberNumber = member?.plugin_member_number
  const canPay = canSeeAdminTab(getSession(), 'accounting')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [open, setOpen] = useState({})
  const [paying, setPaying] = useState(null)
  const [notice, setNotice] = useState('')
  useFlash(notice, () => setNotice(''))

  const load = useCallback(() => {
    if (!memberNumber) return Promise.resolve()
    setError('')
    return callApi('member_introductions_load', { member_number: memberNumber })
      .then(res => setData(res))
      .catch(err => setError(err?.message || 'Could not load introductions'))
  }, [memberNumber])

  useEffect(() => { setLoading(true); load().finally(() => setLoading(false)) }, [load])

  if (loading) return <TableSkeleton cols={[1.4, 1.4, 1, 1, 0.8]} rows={4} />

  const introductions = data?.introductions || []
  const introducer = data?.introducer
  const payBlock = !introducer ? '' : introducer.borrowed_from
    ? `${introducer.name}'s payouts use ${introducer.borrowed_from}'s Stripe account, so introduction payments can't be sent to them from here.`
    : !introducer.has_stripe_account ? `${introducer.name} has no Stripe Connect account yet, so introduction payments can't be sent.` : ''

  return (
    <div>
      <ListHeader title="Introductions" count={introductions.length} />
      {error && <div style={{ marginBottom: '12px', padding: '10px 14px', borderRadius: '8px', fontSize: '13px', background: 'rgba(231,76,60,0.1)', color: '#e74c3c', border: '1px solid rgba(231,76,60,0.3)' }}>{error}</div>}
      {notice && <div style={{ marginBottom: '12px', padding: '10px 14px', borderRadius: '8px', fontSize: '13px', background: 'var(--vfo-success-bg, rgba(27,146,84,0.1))', color: 'var(--vfo-success-text)', border: '1px solid rgba(27,146,84,0.3)' }}>{notice}</div>}
      {introductions.length > 0 && payBlock && canPay && (
        <div style={{ marginBottom: '12px', fontSize: '13px', color: AMBER, fontWeight: 600 }}>{payBlock}</div>
      )}
      <ListTable
        rows={introductions}
        rowKey={r => r.member_number}
        minWidth="760px"
        empty="Nobody's profile names this member as their introducer yet. Set it on the introduced member's Edit Profile, under Introductions."
        columns={[
          { key: 'name', label: 'Introduced', width: '1.4fr', get: r => r.name, render: r => (
            <span style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
              <ExpandChevron open={!!open[r.member_number]} onToggle={() => setOpen(o => ({ ...o, [r.member_number]: !o[r.member_number] }))} />
              <span style={{ minWidth: 0 }}>
                <ListText style={{ fontWeight: 600 }}><MemberNameLink memberNumber={r.member_number}>{r.name}</MemberNameLink></ListText>
                <span style={{ display: 'block', fontSize: '11px', color: 'var(--vfo-faint)' }}>{r.member_number}{r.member_type ? ` · ${memberTypeLabel(r.member_type)}` : ''}</span>
              </span>
            </span>
          ) },
          { key: 'type', label: 'Type', width: '1.4fr', get: r => r.introduction_type, render: r => <ListText>{r.introduction_type || '—'}</ListText> },
          { key: 'benefit', label: 'Benefit', width: '1fr', get: r => r.connection_type, render: r => <ListText>{r.connection_type || '—'}</ListText> },
          { key: 'status', label: 'Status', width: '0.8fr', get: r => r.elite_status, render: r => <ListText style={{ color: statusColor(r.elite_status) }}>{r.elite_status || '—'}</ListText> },
          { key: 'last', label: 'Last paid', width: '1fr', align: 'right', get: r => (r.payments.find(p => p.status === 'sent' || p.status === 'recorded') || {}).period_month || '', render: r => {
            const p = r.payments.find(x => x.status === 'sent' || x.status === 'recorded')
            return p ? <span style={{ textAlign: 'right' }}><ListText style={{ fontVariantNumeric: 'tabular-nums' }}>{money(p.amount)}</ListText><span style={{ display: 'block', fontSize: '11px', color: 'var(--vfo-faint)' }}>{monthLabel(p.period_month)}</span></span> : <ListText>—</ListText>
          } },
          ...(canPay ? [{ key: 'pay', label: '', width: '90px', align: 'right', render: r => (
            <button type="button" disabled={!!payBlock} title={payBlock || undefined}
              onClick={() => { setNotice(''); setPaying(r) }}
              style={btnState({ ...btnOutline, ...BTN_SMALL }, !!payBlock)}>Pay</button>
          ) }] : []),
        ]}
        renderExpanded={r => (open[r.member_number] ? <PaymentHistory payments={r.payments} /> : null)}
      />
      {paying && (
        <PayModal intro={paying} introducer={introducer} maxAmount={data?.max_amount}
          onClose={() => setPaying(null)}
          onPaid={res => { setPaying(null); setNotice(`${money(res.amount)} for ${res.month} sent to ${res.recipient_name || introducer?.name}${res.sandbox ? ' (sandbox)' : ''}.`); load() }} />
      )}
    </div>
  )
}

function PaymentHistory({ payments }) {
  if (!payments.length) return <div style={{ padding: '12px 18px 16px 52px', fontSize: '12.5px', color: 'var(--vfo-faint)' }}>No introduction payments yet.</div>
  return (
    <div style={{ padding: '4px 18px 16px 52px' }}>
      <ListTable dense rows={payments} rowKey={p => p.id} minWidth="560px"
        columns={[
          { key: 'month', label: 'Month', width: '1fr', get: p => p.period_month, render: p => <ListText>{monthLabel(p.period_month)}</ListText> },
          { key: 'amount', label: 'Amount', width: '0.8fr', align: 'right', get: p => Number(p.amount), render: p => <ListText style={{ fontVariantNumeric: 'tabular-nums' }}>{money(p.amount)}</ListText> },
          { key: 'status', label: 'Status', width: '1.4fr', render: p => {
            const s = STATUS[p.status] || { label: p.status, color: 'var(--vfo-muted)' }
            return <span style={{ minWidth: 0 }}><ListText style={{ color: s.color, fontWeight: 600 }}>{s.label}{p.sandbox ? ' (sandbox)' : ''}</ListText>{p.error && p.status !== 'sent' && <span style={{ display: 'block', fontSize: '11px', color: 'var(--vfo-faint)' }}>{p.error}</span>}</span>
          } },
          { key: 'when', label: 'Paid', width: '1.1fr', get: p => p.paid_at || p.created_at, render: p => <ListText>{p.paid_at ? formatDateTime(p.paid_at) : '—'}</ListText> },
        ]} />
    </div>
  )
}

function PayModal({ intro, introducer, maxAmount, onClose, onPaid }) {
  const [month, setMonth] = useState(thisMonth())
  const [amount, setAmount] = useState(intro.last_amount != null ? String(intro.last_amount) : '')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const value = Math.round((parseFloat(String(amount).replace(/[,$]/g, '')) || 0) * 100) / 100
  const paidThatMonth = intro.payments.find(p => String(p.period_month).slice(0, 7) === month && p.status !== 'failed')
  const tooBig = maxAmount && value > maxAmount
  const ready = value > 0 && !tooBig && /^\d{4}-\d{2}$/.test(month) && month <= thisMonth() && !paidThatMonth && !busy

  async function pay() {
    if (!ready) return
    setBusy(true); setErr('')
    try {
      const res = await callApi('member_introduction_pay', { introduced_member_number: intro.member_number, month, amount: value })
      if (res?.error) { setErr(res.error); return }
      onPaid(res)
    } catch (e) {
      setErr(e?.message || 'The payment could not be sent')
    } finally {
      setBusy(false)
    }
  }

  const [y, m] = month.split('-')
  return (
    <Modal title="Pay this introducer?" onClose={() => { if (!busy) onClose() }}
      footer={<>
        <button type="button" onClick={onClose} disabled={busy} style={btnState(btnSecondary, busy)}>Cancel</button>
        <button type="button" onClick={pay} disabled={!ready} style={btnState(btnPrimary, !ready)}>{busy ? 'Sending…' : `Pay ${money(value || 0)}`}</button>
      </>}>
      <p style={{ fontSize: '14px', color: 'var(--vfo-ink)', margin: '0 0 14px', lineHeight: 1.5 }}>
        Pay <strong>{introducer?.name}</strong> for introducing <strong>{intro.name}</strong>{y && m ? <> for <strong>{MONTHS[Number(m) - 1]} {y}</strong></> : null}?
      </p>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
        <div>
          <label style={fieldLabel}>Month<span style={{ color: '#d93025' }}> *</span></label>
          <input type="month" value={month} max={thisMonth()} onChange={e => setMonth(e.target.value)} style={inputStyle} />
        </div>
        <div>
          <label style={fieldLabel}>Amount<span style={{ color: '#d93025' }}> *</span></label>
          <input inputMode="decimal" placeholder="0.00" value={amount} onChange={e => setAmount(e.target.value)} style={inputStyle} />
        </div>
      </div>
      {paidThatMonth && <div style={errorText}>{monthLabel(paidThatMonth.period_month)} already has a payment for {intro.name}.</div>}
      {tooBig && <div style={errorText}>The most one payment can be is {money(maxAmount)}.</div>}
      <p style={{ fontSize: '12.5px', color: 'var(--vfo-muted)', margin: '14px 0 0', lineHeight: 1.5 }}>
        The money is sent by Stripe straight away from the VFO Services balance, and {introducer?.name} gets the usual payment confirmation email.
      </p>
      {err && <div style={errorText}>{err}</div>}
    </Modal>
  )
}
