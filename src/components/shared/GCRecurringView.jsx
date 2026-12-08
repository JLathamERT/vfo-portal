import { useState, useLayoutEffect } from 'react'
import { callApi, getLastSeen, setLastSeen } from '../../lib/api'
import { useIsPhone } from '../../lib/useMediaQuery'
import { formatDate, isoDay } from '../../lib/dates'
import { AccountingRowsSkeleton, RowCardsSkeleton } from './Skeleton'
import ExpandChevron from './ExpandChevron'
import Tag from './Tag'
import { cardFrame } from './ProfileKit'
import { MemberNameLink } from './personLinks'
import { gcActorLabel } from './GCMarketplaceViews'
import { errorStyle, innerTotalsStyle, refreshBtnStyle, toolbarStyle } from '../admin/accountingTable'

// Growth Credits > Recurring (2026-12-08, Portal Backlog #81): every monthly or
// yearly service, laid out exactly like Accounting > Members > Advisor Membership
// Fees (Jake 2026-12-08): one card per service that opens to its schedule — every
// charge taken, then the next one coming up. One component for the member's own
// portal and the admin member profile (memberNumber) and the admin Growth Credits
// page (all: every member, with search and a status filter). View only: Cancel and
// Edit date stay on the Services tab.
//
// A subscription stores only its NEXT charge (gc_subscriptions.next_charge_date),
// so that is the one row shown ahead (Jake 2026-12-08: up to the next renewal).

const card = { ...cardFrame, borderRadius: '14px' }
const input = { width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--vfo-border-strong)', background: 'var(--vfo-card)', fontSize: '13px', color: 'var(--vfo-ink)', fontFamily: 'Inter, sans-serif', outline: 'none' }

const NOUN = { monthly: 'month', yearly: 'year' }
const ADVERB = { monthly: 'Monthly', yearly: 'Yearly' }
const creditWord = n => (Number(n) === 1 ? 'credit' : 'credits')
const credits = n => `${n} ${creditWord(n)}`

// Card status, the Membership Fees PLAN_STATUS colours.
const PLAN_STATUS = {
  active: { label: 'Active', color: '#16a34a' },
  on_hold: { label: 'On hold', color: '#e06717' },
  paused: { label: 'Paused', color: '#b45309' },
  cancelled: { label: 'Canceled', color: '#8a94a6' },
}
// Row status, the Membership Fees SCHED_STATUS colours.
const ROW_STATUS = {
  taken: { label: 'Taken', color: '#16a34a' },
  refunded: { label: 'Refunded', color: '#0095ff' },
  scheduled: { label: 'Scheduled', color: '#5b6b8c' },
  on_hold: { label: 'On hold - needs credits', color: '#ef4444' },
  paused: { label: 'Paused', color: '#b45309' },
}
const PAID_TINT = 'rgba(22,163,74,0.07)'
const MISSED_TINT = 'rgba(239,68,68,0.07)'
const PAUSE_TINT = 'rgba(180,83,9,0.06)'

function addMonthsIso(dateIso, months) {
  let [y, m, d] = dateIso.split('-').map(Number)
  m += months
  while (m > 12) { m -= 12; y++ }
  while (m < 1) { m += 12; y-- }
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

function fmtMonthYear(dateIso) {
  const [y, m] = dateIso.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
}

// The period a charge pays for: its month, or the twelve months from it.
function periodOf(dateIso, interval) {
  if (!dateIso) return '—'
  return interval === 'yearly'
    ? `${fmtMonthYear(dateIso)} – ${fmtMonthYear(addMonthsIso(dateIso, 11))}`
    : fmtMonthYear(dateIso)
}

// What the daily charge (actions/gc/recurring-sweep.ts) will do with the row next.
function stateOf(sub) {
  const svc = sub.gc_services || {}
  if (sub.status === 'cancelled') return 'cancelled'
  if (svc.active === false || !NOUN[svc.billing_interval]) return 'paused'
  return sub.status === 'on_hold' ? 'on_hold' : 'active'
}

function chargeKind(tx) {
  if (tx.type === 'refunded') return 'Refund'
  if (tx.actor_role === 'system' || / \(renewal\)$/.test(tx.description || '')) return 'Renewal'
  return 'First charge'
}

export default function GCRecurringView({ memberNumber, all = false, balance = null }) {
  const cacheKey = all ? 'gcrecurring:all' : `gcrecurring:${memberNumber}`
  const [subs, setSubs] = useState(null)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')

  useLayoutEffect(() => {
    const snap = getLastSeen(cacheKey)
    if (snap) setSubs(snap.subscriptions || [])
    load(!!snap)
  }, [cacheKey])

  async function load(quiet = false) {
    if (quiet !== true) setError('')
    try {
      const res = all
        ? await callApi('gc_recurring_load')
        : await callApi('gc_load_subscriptions', { member_number: memberNumber })
      if (res?.error) { if (quiet === true) console.error(res.error); else setError(res.error); return }
      setSubs(res.subscriptions || [])
      setLastSeen(cacheKey, res)
    } catch (e) {
      if (quiet === true) console.error(e)
      else setError(e?.message || 'Failed to load')
    }
  }

  // Live first, soonest charge first; canceled last.
  const rows = [...(subs || [])].sort((a, b) => {
    const ac = a.status === 'cancelled', bc = b.status === 'cancelled'
    if (ac !== bc) return ac ? 1 : -1
    return String(a.next_charge_date || '').localeCompare(String(b.next_charge_date || ''))
  })
  const filtered = rows.filter(s => {
    if (statusFilter !== 'all' && stateOf(s) !== statusFilter) return false
    if (!query.trim()) return true
    const q = query.trim().toLowerCase()
    return (s.member_name || '').toLowerCase().includes(q) || String(s.member_number || '').toLowerCase().includes(q)
      || (s.gc_services?.name || '').toLowerCase().includes(q)
  })

  return (
    <div style={{ fontFamily: 'Inter, sans-serif' }}>
      {subs === null && !error && (all
        ? <AccountingRowsSkeleton search={260} boxes={[210]} blocks={[110, 110, 80]} pill={150} />
        : <RowCardsSkeleton rows={2} blocks={[90, 110, 80]} pill={150} />)}
      {error && <div style={{ ...errorStyle, marginBottom: '14px' }}>{error}</div>}

      {subs !== null && all && (
        <>
          <div style={toolbarStyle}>
            <button type="button" onClick={() => load()} style={refreshBtnStyle}>Refresh</button>
          </div>
          <div style={{ display: 'flex', gap: '10px', marginBottom: '14px', flexWrap: 'wrap', alignItems: 'center' }}>
            <input type="search" name="search" autoComplete="off" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search name, number or service…"
              style={{ ...input, width: '260px' }} />
            <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} style={{ ...input, width: '210px' }}>
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="on_hold">On hold</option>
              <option value="paused">Paused</option>
              <option value="cancelled">Canceled</option>
            </select>
            <span style={{ fontSize: '12px', color: 'var(--vfo-faint)' }}>{filtered.length} service{filtered.length === 1 ? '' : 's'}</span>
          </div>
        </>
      )}

      {subs !== null && filtered.length === 0 && (
        <div style={{ ...card, textAlign: 'center', padding: '40px', color: 'var(--vfo-faint)', fontSize: '14px' }}>
          {rows.length === 0
            ? (all ? 'No recurring services yet.' : 'No recurring services yet. A service billed every month or year shows here once it is redeemed.')
            : 'No recurring services match.'}
        </div>
      )}
      {subs !== null && filtered.map(s => (
        <SubCard key={s.id} sub={s} all={all} balance={all ? s.balance : balance} />
      ))}
    </div>
  )
}

function SubCard({ sub, all, balance }) {
  const isPhone = useIsPhone()
  const [open, setOpen] = useState(false)
  const svc = sub.gc_services || {}
  const cost = Number(svc.credit_cost) || 0
  const interval = svc.billing_interval
  const state = stateOf(sub)
  const meta = PLAN_STATUS[state]
  const closed = state === 'cancelled'
  // On hold already says the credits ran short, so no second tag there (one tag a row).
  const short = state === 'active' && balance != null && Number(balance) < cost
  const charges = sub.charges || []
  const takenCount = charges.filter(c => c.type !== 'refunded').length
  const net = charges.reduce((t, c) => t + (Number(c.amount) || 0), 0)
  const takenTotal = -charges.filter(c => c.type !== 'refunded').reduce((t, c) => t + (Number(c.amount) || 0), 0)

  // History oldest first, then the one charge coming up (none once canceled).
  const sched = charges.map(c => ({
    key: `c${c.id}`,
    period: periodOf(isoDay(c.created_at), interval),
    date: c.created_at,
    kind: chargeKind(c),
    amount: Number(c.amount) || 0,
    balanceAfter: c.balance_after,
    status: c.type === 'refunded' ? 'refunded' : 'taken',
    by: gcActorLabel(c),
  }))
  if (!closed && sub.next_charge_date) {
    sched.push({
      key: 'next',
      period: periodOf(sub.next_charge_date, interval),
      date: sub.next_charge_date,
      kind: 'Renewal',
      amount: -cost,
      balanceAfter: null,
      status: state === 'paused' ? 'paused' : state === 'on_hold' ? 'on_hold' : 'scheduled',
      by: state === 'paused' ? 'Not charged while the service is off' : state === 'on_hold' ? 'Taken once credits are added' : `${credits(cost)} at today's price`,
    })
  }

  const title = all
    ? <MemberNameLink memberNumber={sub.member_number}>{sub.member_name || sub.member_number}</MemberNameLink>
    : (svc.name || 'Service')
  const subLine = [
    all ? sub.member_number : null,
    all ? (svc.name || 'Service') : null,
    NOUN[interval] ? `${ADVERB[interval]} (${credits(cost)}/${NOUN[interval] === 'month' ? 'mo' : 'yr'})` : credits(cost),
    `Started ${formatDate(sub.created_at, '—')}`,
    sub.cancelled_at ? `Canceled ${formatDate(sub.cancelled_at, '—')}` : null,
    all ? `Balance ${balance ?? 0}` : null,
  ].filter(Boolean).join(' · ')

  const nextText = closed ? '—' : formatDate(sub.next_charge_date, '—')
  // Even columns that spread with the page (1500 on Growth Credits, 980 in the
  // portal), so the middle ones never bunch up (Jake 2026-12-08).
  const grid = 'minmax(150px, 1.3fr) minmax(90px, 1fr) minmax(70px, 0.8fr) minmax(90px, 0.9fr) minmax(150px, 1.2fr) minmax(150px, 1.3fr)'
  const rowBg = r => (r.status === 'taken' ? PAID_TINT : r.status === 'on_hold' ? MISSED_TINT : r.status === 'paused' ? PAUSE_TINT : 'transparent')
  const amountText = r => `${r.amount > 0 ? '+' : ''}${r.amount}`

  return (
    <div style={{ ...card, marginBottom: '10px', overflow: 'hidden', opacity: closed ? 0.7 : 1 }}>
      <div onClick={() => setOpen(o => !o)} style={{ display: 'flex', alignItems: 'center', gap: isPhone ? '10px' : '14px', padding: isPhone ? '12px 14px' : '14px 18px', cursor: 'pointer' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--vfo-ink)', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {title}
            {short && <Tag color="#ef4444">Not enough credits</Tag>}
          </div>
          <div style={{ fontSize: '12px', color: 'var(--vfo-muted)', marginTop: '2px' }}>{subLine}</div>
          {isPhone && (
            <div style={{ fontSize: '12px', color: 'var(--vfo-ink-2)', marginTop: '4px' }}>
              {closed ? `${takenCount} taken` : `Next charge ${nextText} · ${takenCount} taken`}
            </div>
          )}
        </div>
        {!isPhone && (
          <>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--vfo-heading)' }}>{credits(cost)}</div>
              <div style={{ fontSize: '11px', color: 'var(--vfo-faint)' }}>{NOUN[interval] ? `per ${NOUN[interval]}` : 'once'}</div>
            </div>
            <div style={{ textAlign: 'right', width: '110px' }}>
              <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--vfo-ink-2)' }}>{closed ? formatDate(sub.cancelled_at, '—') : nextText}</div>
              <div style={{ fontSize: '11px', color: 'var(--vfo-faint)' }}>{closed ? 'canceled' : 'next charge'}</div>
            </div>
            <div style={{ textAlign: 'right', width: '80px' }}>
              <div style={{ fontSize: '13px', fontWeight: 600, color: state === 'on_hold' ? '#ef4444' : 'var(--vfo-ink-2)' }}>{takenCount}</div>
              <div style={{ fontSize: '11px', color: 'var(--vfo-faint)' }}>taken</div>
            </div>
          </>
        )}
        <div style={{ width: isPhone ? 'auto' : '170px', textAlign: 'right' }}>
          <Tag color={meta.color}>{meta.label}</Tag>
        </div>
        <ExpandChevron open={open} />
      </div>

      {open && (
        <div style={{ background: 'var(--vfo-input)', borderTop: '1px solid var(--vfo-border-soft)', padding: isPhone ? '12px 14px' : '14px 18px' }}>
          {!isPhone && (
            <div style={{ display: 'grid', gridTemplateColumns: grid, gap: '20px', padding: '0 0 8px', fontSize: '10.5px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '1px', color: 'var(--vfo-muted)' }}>
              <div>Period</div><div>Date</div><div style={{ textAlign: 'right' }}>Credits</div><div style={{ textAlign: 'right' }}>Balance after</div><div>Status</div><div style={{ textAlign: 'right' }}>By</div>
            </div>
          )}
          <div style={{ ...innerTotalsStyle, gridTemplateColumns: isPhone ? '1fr auto' : grid, gap: isPhone ? '10px' : '20px', padding: '8px 6px', margin: '0 -6px', borderBottom: '2px solid var(--vfo-border)' }}>
            <div>Totals</div>
            {!isPhone && <div />}
            {!isPhone && <div style={{ textAlign: 'right' }}>{`${net > 0 ? '+' : ''}${net}`}</div>}
            {!isPhone && <div />}
            <div style={{ color: 'var(--vfo-success-text-2)', textAlign: isPhone ? 'right' : 'left' }}>{credits(takenTotal)} taken</div>
            {!isPhone && <div />}
          </div>
          {sched.length === 0 && (
            <div style={{ fontSize: '13px', color: 'var(--vfo-muted)', padding: '12px 0 4px' }}>No charges recorded for this service.</div>
          )}
          {sched.map(r => {
            const sMeta = ROW_STATUS[r.status]
            const future = r.key === 'next'
            return isPhone ? (
              <div key={r.key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', padding: '9px 6px', margin: '0 -6px', borderTop: '1px solid var(--vfo-tint)', fontSize: '13px', color: 'var(--vfo-ink-2)', background: rowBg(r), borderRadius: '6px' }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 600 }}>{r.period}</div>
                  <div style={{ fontSize: '11.5px', color: 'var(--vfo-muted)' }}>{formatDate(r.date, '—')} · {r.kind}{!future && r.by !== '—' ? ` · ${r.by}` : ''}</div>
                </div>
                <div style={{ flexShrink: 0, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px' }}>
                  <span style={{ fontWeight: 600, color: future ? 'var(--vfo-ink-2)' : r.amount > 0 ? 'var(--vfo-success-text)' : '#d93025' }}>{amountText(r)}</span>
                  <Tag color={sMeta.color}>{sMeta.label}</Tag>
                </div>
              </div>
            ) : (
              <div key={r.key} style={{ display: 'grid', gridTemplateColumns: grid, gap: '20px', alignItems: 'center', padding: '9px 6px', margin: '0 -6px', borderTop: '1px solid var(--vfo-tint)', fontSize: '13px', color: 'var(--vfo-ink-2)', background: rowBg(r), borderRadius: '6px' }}>
                <div style={{ fontWeight: 600 }}>{r.period}<div style={{ fontSize: '10.5px', fontWeight: 500, color: 'var(--vfo-faint)' }}>{r.kind}</div></div>
                <div>{formatDate(r.date, '—')}</div>
                <div style={{ fontWeight: 600, textAlign: 'right', color: future ? 'var(--vfo-ink)' : r.amount > 0 ? 'var(--vfo-success-text)' : '#d93025' }}>{amountText(r)}</div>
                <div style={{ textAlign: 'right', color: r.balanceAfter == null ? 'var(--vfo-faint)' : 'var(--vfo-ink-2)' }}>{r.balanceAfter == null ? '—' : r.balanceAfter}</div>
                <div><Tag color={sMeta.color}>{sMeta.label}</Tag></div>
                <div style={{ textAlign: 'right', fontSize: '11.5px', color: 'var(--vfo-muted)' }}>{r.by}</div>
              </div>
            )
          })}
          {!closed && interval && (
            <div style={{ marginTop: '8px', fontSize: '12px', color: 'var(--vfo-faint)' }}>
              Takes {credits(cost)} every {NOUN[interval]} from the credit balance until it is canceled.
            </div>
          )}
        </div>
      )}
    </div>
  )
}
