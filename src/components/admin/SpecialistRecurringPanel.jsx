import { useState, useLayoutEffect } from 'react'
import { callApi, getLastSeen, setLastSeen } from '../../lib/api'
import { money, StatusPill, RecipientName } from './specialistRevenueShared'
import { AccountingRowsSkeleton } from '../shared/Skeleton'
import { SpecialistNameLink } from '../shared/personLinks'
import { cardFrame } from '../shared/ProfileKit'
import { errorStyle, innerTotalsStyle, refreshBtnStyle, toolbarStyle } from './accountingTable'
import { CARD_FEE_COL, CARD_FEE_LABEL, CardFeeCell } from './cardFeeColumn'
import { paymentStatusLabel } from '../../lib/paymentStatusLabel'
import { btnDanger, btnState } from '../shared/buttonStyles'
import ExpandChevron from '../shared/ExpandChevron'
import { formatDate, isoDay } from '../../lib/dates'
import { cycleMonths, firstQuarterlyCharge, isQuarterly, joinMonths, longDate } from '../../lib/recurringSchedule'

// Accounting → VFO Specialist Recurring Revenue Payments. Lists every recurring
// plan (setup_pending / active / canceled) built from the Payment Input form's
// "Recurring monthly" or "Recurring quarterly" method. Laid out exactly like
// Accounting > Members > Advisor Membership Fees (Jake 2026-12-08): a card per plan
// that opens to its schedule — every payment so far (the specialist_revenue_requests
// rows tagged with the plan), then the next one coming up — then its recipient split
// and Cancel. A quarterly plan's periods are 3-month ranges (Portal Backlog #49).

const card = { ...cardFrame, borderRadius: '14px' }
const input = { width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--vfo-border-strong)', background: 'var(--vfo-card)', fontSize: '13px', color: 'var(--vfo-ink)', fontFamily: 'Inter, sans-serif', outline: 'none' }
const label = { fontSize: '10.5px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '1px', color: 'var(--vfo-muted)', marginBottom: '5px' }

function ordinal(n) {
  const v = Number(n) || 0
  const s = ['th', 'st', 'nd', 'rd']
  const m = v % 100
  return `${v}${s[(m - 20) % 10] || s[m] || s[0]}`
}

// "bank" reads better than the stored "ach" in the payment column.
function methodWord(t) {
  return t === 'ach' ? 'bank' : t
}

function fmtMonthYear(dateIso) {
  const [y, m] = dateIso.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
}

// A quarterly charge covers its own month and the two after it: "Jan 2027 – Mar 2027".
function fmtQuarterRange(dateIso) {
  const [y, m] = dateIso.split('-').map(Number)
  const endM = m + 2
  const end = `${endM > 12 ? y + 1 : y}-${String(((endM - 1) % 12) + 1).padStart(2, '0')}`
  return `${fmtMonthYear(dateIso)} – ${fmtMonthYear(end)}`
}

const PLAN_STATUS = {
  setup_pending: { label: 'Setup pending', color: '#0095ff' },
  active: { label: 'Active', color: '#16a34a' },
  canceled: { label: 'Canceled', color: '#8a94a6' },
}

// Row status, the Membership Fees SCHED_STATUS words and colours.
const SCHED_STATUS = {
  scheduled: { label: 'Scheduled', color: '#5b6b8c' },
  processing: { label: 'Clearing', color: '#e06717' },
  received: { label: 'Cleared', color: '#16a34a' },
  failed: { label: 'Payment failed', color: '#ef4444' },
}

export default function SpecialistRecurringPanel({ embedded = false }) {
  const [plans, setPlans] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')

  // Re-open draws the last plans at once, refreshes behind them.
  useLayoutEffect(() => {
    const snap = getLastSeen('specialistrecurring:')
    if (snap) { setPlans(snap.plans || []); setLoading(false) }
    load(!!snap)
  }, [])

  async function load(quiet = false) {
    if (quiet !== true) { setLoading(true); setError('') }
    try {
      const res = await callApi('specialist_revenue_recurring_load')
      if (res?.error) { if (quiet === true) console.error(res.error); else setError(res.error); return }
      setPlans(res.plans || [])
      setLastSeen('specialistrecurring:', res)
    } catch (e) {
      if (quiet === true) console.error(e)
      else setError(e?.message || 'Failed to load')
    } finally {
      setLoading(false)
    }
  }

  const filtered = plans.filter(p => {
    if (statusFilter !== 'all' && p.status !== statusFilter) return false
    if (!query.trim()) return true
    return (p.specialist_name || '').toLowerCase().includes(query.trim().toLowerCase())
  })

  const wrap = embedded ? { fontFamily: 'Inter, sans-serif' } : { padding: '24px', maxWidth: '1200px', margin: '0 auto', fontFamily: 'Inter, sans-serif' }

  return (
    <div style={wrap}>
      {!embedded && (
        <div style={{ marginBottom: '18px' }}>
          <p style={{ fontSize: '12px', color: '#0a85e8', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '2px', margin: '0 0 6px' }}>Accounting</p>
          <h2 style={{ fontSize: '24px', fontWeight: 800, color: 'var(--vfo-heading)', margin: 0 }}>VFO Specialist Recurring Revenue Payments</h2>
        </div>
      )}

      {loading && <AccountingRowsSkeleton search={260} boxes={[210]} blocks={[110, 110, 80]} pill={150} />}
      {error && <div style={errorStyle}>{error}</div>}

      {!loading && !error && (
        <>
          <div style={toolbarStyle}>
            <button type="button" onClick={() => load()} style={refreshBtnStyle}>Refresh</button>
          </div>
          <div style={{ display: 'flex', gap: '10px', marginBottom: '14px', flexWrap: 'wrap', alignItems: 'center' }}>
            <input type="search" name="search" autoComplete="off" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search specialist…"
              style={{ ...input, width: '260px' }} />
            <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} style={{ ...input, width: '210px' }}>
              <option value="all">All statuses</option>
              <option value="setup_pending">Setup pending</option>
              <option value="active">Active</option>
              <option value="canceled">Canceled</option>
            </select>
            <span style={{ fontSize: '12px', color: 'var(--vfo-faint)' }}>{filtered.length} plan{filtered.length === 1 ? '' : 's'}</span>
          </div>

          {filtered.length === 0 && (
            <div style={{ ...card, textAlign: 'center', padding: '40px', color: 'var(--vfo-faint)', fontSize: '14px' }}>
              {plans.length === 0 ? 'No recurring plans yet.' : 'No recurring plans match.'}
            </div>
          )}
          {filtered.map(p => <PlanCard key={p.id} plan={p} onChanged={load} />)}
        </>
      )}
    </div>
  )
}

function PlanCard({ plan, onChanged }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const meta = PLAN_STATUS[plan.status] || { label: paymentStatusLabel(plan.status), color: '#6b7280' }
  const lines = plan.lines || []
  const payments = plan.payments || []
  const canceled = plan.status === 'canceled'
  const pending = plan.status === 'setup_pending'
  const clearedCount = payments.filter(r => r.payment_status === 'received').length
  const failedCount = payments.filter(r => r.payment_status === 'failed').length
  const quarterly = isQuarterly(plan)
  const periodOf = quarterly ? fmtQuarterRange : fmtMonthYear
  const shortMonths = quarterly ? cycleMonths(plan.quarter_cycle, true).join(', ') : ''

  async function cancel(e) {
    e.stopPropagation()
    if (!window.confirm(`Cancel this recurring plan? Future ${quarterly ? 'quarterly' : 'monthly'} charges stop immediately. A payment already in progress will still complete and pay out.`)) return
    setBusy(true); setMsg('')
    try {
      const res = await callApi('specialist_revenue_recurring_cancel', { plan_id: plan.id })
      if (res?.ok) { onChanged?.() }
      else setMsg(res?.error || 'Could not cancel the plan.')
    } catch (err) {
      setMsg(err?.message || 'Could not cancel the plan.')
    } finally {
      setBusy(false)
    }
  }

  // Every payment so far, oldest first, then the one coming up.
  const sched = payments.map(r => {
    const due = isoDay(r.created_at)
    return {
      key: `r${r.id}`,
      period: due ? periodOf(due) : '—',
      due,
      amount: Number(r.gross_amount) || 0,
      fee: r.payment_status === 'received' ? r.card_processing_fee : 0,
      status: r.payment_status,
      payment: r.payment_status === 'received' || r.payment_status === 'processing'
        ? [formatDate(r.payment_made_at || r.payment_completed_at, ''), `${methodWord(r.payment_method_type) || 'card / bank'}${r.acct_last4 ? ` ••${r.acct_last4}` : ''}`].filter(Boolean).join(' · ')
        : '—',
    }
  })
  if (plan.status === 'active' && plan.next_billing_date) {
    sched.push({
      key: 'next',
      period: periodOf(String(plan.next_billing_date).slice(0, 10)),
      due: plan.next_billing_date,
      amount: Number(plan.monthly_amount) || 0,
      fee: 0,
      status: 'scheduled',
      payment: '—',
    })
  }
  const pastRows = sched.filter(r => r.key !== 'next')

  // Even columns that spread with the card, so the middle ones never bunch up
  // (Jake 2026-12-08, as on Growth Credits > Recurring).
  const grid = `minmax(120px, 1.2fr) minmax(90px, 1fr) minmax(90px, 1fr) minmax(${CARD_FEE_COL}, 0.9fr) minmax(130px, 1.2fr) minmax(150px, 1.4fr)`
  const splitGrid = 'minmax(160px, 1.6fr) minmax(80px, 1fr) minmax(80px, 1fr) minmax(80px, 1fr) minmax(50px, 0.6fr) minmax(140px, 1.4fr)'

  return (
    <div style={{ ...card, marginBottom: '10px', overflow: 'hidden', opacity: canceled ? 0.7 : 1 }}>
      <div onClick={() => setOpen(o => !o)} style={{ display: 'flex', alignItems: 'center', gap: '14px', padding: '14px 18px', cursor: 'pointer' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--vfo-ink)', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <SpecialistNameLink expertId={plan.expert_id}>{plan.specialist_name || '—'}</SpecialistNameLink>
            {plan.sandbox && <StatusPill label="Sandbox" color="#6b7280" />}
          </div>
          <div style={{ fontSize: '12px', color: 'var(--vfo-muted)', marginTop: '2px' }}>
            {lines.length} recipient{lines.length === 1 ? '' : 's'}
            {quarterly
              ? ` · Quarterly (${money(plan.monthly_amount)}/qtr on the ${ordinal(plan.charge_day)} of ${shortMonths})`
              : ` · Monthly (${money(plan.monthly_amount)}/mo on the ${ordinal(plan.charge_day)})`}
            {plan.payment_method_type ? ` · ${plan.payment_method_type === 'ach' ? 'ACH' : 'Card'}${plan.acct_last4 ? ` ••${plan.acct_last4}` : ''}` : ''}
            {plan.activated_at ? ` · Activated ${formatDate(plan.activated_at, '—')}` : ''}
            {plan.canceled_at ? ` · Canceled ${formatDate(plan.canceled_at, '—')}` : ''}
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--vfo-heading)' }}>{money(plan.monthly_amount)}</div>
          <div style={{ fontSize: '11px', color: 'var(--vfo-faint)' }}>{quarterly ? 'per quarter' : 'per month'}</div>
        </div>
        <div style={{ textAlign: 'right', width: '110px' }}>
          <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--vfo-ink-2)' }}>
            {canceled ? formatDate(plan.canceled_at, '—') : plan.status === 'active' ? formatDate(plan.next_billing_date, '—') : '—'}
          </div>
          <div style={{ fontSize: '11px', color: 'var(--vfo-faint)' }}>{canceled ? 'canceled' : 'next payment'}</div>
        </div>
        <div style={{ textAlign: 'right', width: '80px' }}>
          <div style={{ fontSize: '13px', fontWeight: 600, color: failedCount ? '#ef4444' : 'var(--vfo-ink-2)' }}>{pastRows.length ? `${clearedCount}/${pastRows.length}` : '—'}</div>
          <div style={{ fontSize: '11px', color: 'var(--vfo-faint)' }}>paid</div>
        </div>
        <div style={{ width: '170px', textAlign: 'right' }}>
          <StatusPill label={meta.label} color={meta.color} />
        </div>
        <ExpandChevron open={open} />
      </div>

      {open && (
        <div style={{ background: 'var(--vfo-input)', borderTop: '1px solid var(--vfo-border-soft)', padding: '14px 18px' }}>
          {pending ? (
            <div style={{ fontSize: '13px', color: 'var(--vfo-muted)', padding: '4px 0 10px' }}>
              Awaiting the specialist's bank setup — the {quarterly ? 'payment' : 'month-by-month'} schedule appears once the plan is active.
              {quarterly && plan.first_charge_on ? ` First charge ${longDate(firstQuarterlyCharge(String(plan.first_charge_on).slice(0, 7), plan.charge_day))} if set up before then.` : ''}
            </div>
          ) : (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: grid, gap: '20px', padding: '0 0 8px', fontSize: '10.5px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '1px', color: 'var(--vfo-muted)' }}>
                <div>Period</div><div>Due date</div><div style={{ textAlign: 'right' }}>Amount</div><div style={{ textAlign: 'right' }}>{CARD_FEE_LABEL}</div><div>Status</div><div style={{ textAlign: 'right' }}>Payment</div>
              </div>
              <div style={{ ...innerTotalsStyle, gridTemplateColumns: grid, gap: '20px', padding: '8px 6px', margin: '0 -6px', borderBottom: '2px solid var(--vfo-border)' }}>
                <div>Totals</div>
                <div />
                <div style={{ textAlign: 'right' }}>{money(sched.reduce((s, r) => s + r.amount, 0))}</div>
                <div style={{ textAlign: 'right' }}>{pastRows.some(r => Number(r.fee) > 0) ? money(pastRows.reduce((s, r) => s + (Number(r.fee) || 0), 0)) : '—'}</div>
                <div style={{ color: 'var(--vfo-success-text-2)' }}>{money(pastRows.filter(r => r.status === 'received').reduce((s, r) => s + r.amount, 0))} cleared</div>
                <div />
              </div>
              {sched.length === 0 && (
                <div style={{ fontSize: '13px', color: 'var(--vfo-muted)', padding: '12px 0 4px' }}>No payments yet.</div>
              )}
              {sched.map(r => {
                const sMeta = SCHED_STATUS[r.status] || { label: paymentStatusLabel(r.status), color: '#6b7280' }
                const rowBg = r.status === 'received' ? 'rgba(22,163,74,0.07)' : r.status === 'failed' ? 'rgba(239,68,68,0.07)' : 'transparent'
                return (
                  <div key={r.key} style={{ display: 'grid', gridTemplateColumns: grid, gap: '20px', alignItems: 'center', padding: '9px 6px', margin: '0 -6px', borderTop: '1px solid var(--vfo-tint)', fontSize: '13px', color: 'var(--vfo-ink-2)', background: rowBg, borderRadius: '6px' }}>
                    <div style={{ fontWeight: 600 }}>{r.period}</div>
                    <div>{formatDate(r.due, '—')}</div>
                    <div style={{ fontWeight: 600, textAlign: 'right', color: 'var(--vfo-ink)' }}>{money(r.amount)}</div>
                    <div style={{ textAlign: 'right' }}><CardFeeCell fee={r.fee} /></div>
                    <div><StatusPill label={sMeta.label} color={sMeta.color} /></div>
                    <div style={{ textAlign: 'right', fontSize: '11.5px', color: 'var(--vfo-muted)' }}>{r.payment}</div>
                  </div>
                )
              })}
              {plan.status === 'active' && (
                <div style={{ marginTop: '8px', fontSize: '12px', color: 'var(--vfo-faint)' }}>
                  {quarterly
                    ? `Bills quarterly on the ${ordinal(plan.charge_day)} of ${joinMonths(cycleMonths(plan.quarter_cycle))} until the plan is canceled.`
                    : `Bills monthly on the ${ordinal(plan.charge_day)} until the plan is canceled.`}
                </div>
              )}
            </>
          )}

          <div style={{ marginTop: '14px', paddingTop: '12px', borderTop: '1px solid var(--vfo-border-soft)' }}>
            <div style={{ ...label, marginBottom: '8px' }}>Recipient split</div>
            <div style={{ display: 'grid', gridTemplateColumns: splitGrid, gap: '20px', padding: '0 0 8px', fontSize: '10.5px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '1px', color: 'var(--vfo-muted)' }}>
              <div>Recipient</div><div style={{ textAlign: 'right' }}>ERT $</div><div style={{ textAlign: 'right' }}>VFOS $</div><div style={{ textAlign: 'right' }}>Member $</div><div style={{ textAlign: 'right' }}>Deals</div><div>Transaction details</div>
            </div>
            <div style={{ ...innerTotalsStyle, gridTemplateColumns: splitGrid, gap: '20px', borderBottom: '2px solid var(--vfo-border)' }}>
              <div>Totals</div>
              <div style={{ textAlign: 'right' }}>{money(plan.total_ert_share)}</div>
              <div style={{ textAlign: 'right' }}>{money(plan.total_vfos_share)}</div>
              <div style={{ textAlign: 'right' }}>{money(plan.total_member_share)}</div>
              <div style={{ textAlign: 'right' }}>{plan.total_deals || 0}</div>
              <div />
            </div>
            {lines.map((line, i) => (
              <div key={line.id || i} style={{ display: 'grid', gridTemplateColumns: splitGrid, gap: '20px', alignItems: 'center', padding: '9px 0', borderTop: '1px solid var(--vfo-tint)', fontSize: '13px', color: 'var(--vfo-ink-2)' }}>
                <div>
                  <div style={{ fontWeight: 600 }}><RecipientName line={line} /></div>
                  <div style={{ fontSize: '11px', color: 'var(--vfo-faint)' }}>{line.recipient_type === 'specialist' ? 'Specialist' : (line.member_number || 'Member')} · {line.revenue_decision || 'Revenue Share'}</div>
                </div>
                <div style={{ textAlign: 'right' }}>{money(line.ert_share)}</div>
                <div style={{ textAlign: 'right' }}>{money(line.vfos_share)}</div>
                <div style={{ textAlign: 'right' }}>{money(line.member_share)}</div>
                <div style={{ textAlign: 'right' }}>{line.deals || 0}</div>
                <div style={{ color: 'var(--vfo-muted)' }}>{line.transaction_details || '—'}</div>
              </div>
            ))}
          </div>

          {!canceled && (
            <div style={{ marginTop: '14px', display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'flex-start' }}>
              <button type="button" disabled={busy} onClick={cancel} style={btnState(btnDanger, busy)}>
                {busy ? 'Canceling…' : 'Cancel recurring plan'}
              </button>
              {msg && <div style={{ fontSize: '12.5px', color: '#b91c1c' }}>{msg}</div>}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
