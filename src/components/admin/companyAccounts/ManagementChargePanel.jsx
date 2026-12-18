import { useEffect, useMemo, useState } from 'react'
import { callApi, getSession } from '../../../lib/api'
import { formatDate } from '../../../lib/dates'
import { card, cardTitle, heroGradient } from '../KpiKit'
import { refreshBtnStyle, toolbarStyle, errorStyle } from '../accountingTable'
import { toggleIn } from '../tax/kpiSummary/shared'
import ExpandChevron from '../../shared/ExpandChevron'
import ListTable, { ListText, ONE_LINE } from '../../shared/ListTable'
import { MemberNameLink } from '../../shared/personLinks'
import Tag from '../../shared/Tag'
import { AccountingTableSkeleton } from '../../shared/Skeleton'
import { btnPrimary, BTN_SMALL, btnState } from '../../shared/buttonStyles'

// Company Accounts > Management Charge (Paul, 2026-12-18): the VFOS Management Charge to
// ERT. A management charge, not a licence: on the last day of each month the Active
// members of the charged types are counted, and on the 15th of the next month ERT sends
// VFO Services the count x $25. Each month opens to the members it counted. The server
// decides who counts (constants/vfos-management-charge.ts in the edge repo).

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const monthName = m => (m ? `${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}` : '')
const money = v => Number(v || 0).toLocaleString('en-US', { style: 'currency', currency: 'USD' })
const sendDayOf = (month, day) => `${month.slice(0, 8)}${String(day).padStart(2, '0')}`

// Status as words; a tag only where something needs looking at (TEAM_RULES §9).
function ChargeStatus({ c, sendDay }) {
  if (c.status === 'sent') return <ListText>Sent {formatDate(c.sent_at)}</ListText>
  if (c.status === 'none') return <ListText>Nothing to send</ListText>
  if (c.status === 'failed') return <Tag color="#c0392b">Failed, retrying nightly</Tag>
  if (c.status === 'awaiting_link') return <Tag color="#b45309">Waiting for VFO Services' Stripe link</Tag>
  return <ListText>Due {formatDate(sendDayOf(c.month, sendDay))}</ListText>
}

function MemberList({ members }) {
  const rows = useMemo(() => [...(members || [])].sort((a, b) => a.group.localeCompare(b.group) || a.name.localeCompare(b.name)), [members])
  const columns = [
    { key: 'member_number', label: 'Member', width: '96px', get: m => m.member_number, render: m => <ListText mono>{m.member_number}</ListText> },
    { key: 'name', label: 'Name', width: '1.4fr', get: m => m.name, render: m => <MemberNameLink memberNumber={m.member_number} style={{ fontWeight: 600, ...ONE_LINE }}>{m.name || `Member ${m.member_number}`}</MemberNameLink> },
    { key: 'group', label: 'Group', width: '120px', get: m => m.group, render: m => <ListText>{m.group}</ListText> },
    { key: 'member_type', label: 'Type', width: '1.4fr', get: m => m.member_type, render: m => <ListText style={ONE_LINE}>{m.member_type}</ListText> },
    { key: 'note', label: 'Standing', width: '110px', get: m => (m.suspended ? 'Suspended' : m.paused ? 'Paused' : ''), render: m => <ListText>{m.suspended ? 'Suspended' : m.paused ? 'Paused' : ''}</ListText> },
  ]
  return (
    <div style={{ padding: '6px 14px 16px 44px', background: 'var(--vfo-input)' }}>
      <ListTable dense columns={columns} rows={rows} rowKey={m => m.member_number} empty="No members were counted." minWidth="680px" />
    </div>
  )
}

function SentRows({ rows }) {
  const columns = [
    { key: 'sent_on', label: 'Sent', width: '96px', type: 'date', get: r => r.sent_on, render: r => <ListText>{formatDate(r.sent_on)}</ListText> },
    { key: 'name', label: 'Member', width: '1.4fr', get: r => r.name, render: r => <MemberNameLink memberNumber={r.member_number} style={{ fontWeight: 600, ...ONE_LINE }}>{r.name || `Member ${r.member_number}`}</MemberNameLink> },
    { key: 'period_label', label: 'For', width: '1fr', get: r => r.period_label, render: r => <ListText>{r.period_label}</ListText> },
    { key: 'transfer_id', label: 'Stripe transfer', width: '1.2fr', get: r => r.transfer_id, render: r => <ListText mono style={ONE_LINE}>{r.transfer_id}</ListText> },
    { key: 'amount', label: 'Amount', width: '100px', type: 'number', align: 'right', get: r => r.amount, render: r => <ListText>{money(r.amount)}</ListText> },
  ]
  return (
    <div style={{ padding: '6px 14px 16px 44px', background: 'var(--vfo-input)' }}>
      <ListTable dense columns={columns} rows={rows} rowKey={r => `${r.transfer_id}-${r.period_label}`} minWidth="680px" />
    </div>
  )
}

function NextCharge({ data }) {
  const n = data.next
  const groups = ['Advisors', 'Accountants', 'Corporate'].map(g => `${n.groups[g] || 0} ${g.toLowerCase()}`).join(' · ')
  return (
    <div style={{ background: heroGradient, color: '#fff', borderRadius: '14px', padding: '18px 22px', margin: '4px 0 16px', boxShadow: 'var(--vfo-shadow-card)' }}>
      <div style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '1px', textTransform: 'uppercase', opacity: 0.8 }}>Next charge · {monthName(n.month)}</div>
      <div style={{ fontSize: '26px', fontWeight: 800, margin: '4px 0 2px' }}>{money(n.amount)}</div>
      <div style={{ fontSize: '13px', opacity: 0.9 }}>
        {n.member_count} members at {money(data.rate)} if counted today ({groups}). Counted on {formatDate(n.counted_on)}, sent {formatDate(sendDayOf(n.month, data.send_day))}.
      </div>
    </div>
  )
}

// Test site only: run the nightly pass as if today were another day.
function TestRun({ onDone }) {
  const [day, setDay] = useState('2026-12-31')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState('')
  const run = async () => {
    setBusy(true)
    setResult('')
    try {
      const res = await callApi('company_accounts_mgmt_charge_run', { today: day })
      if (res?.error) setResult(res.error)
      else {
        const s = res.summary || {}
        setResult(`Counted: ${s.counted ? monthName(s.counted) : 'nothing new'} · sent ${s.sent} · failed ${s.failed} · waiting for the Stripe link ${s.awaiting_link}`)
        onDone()
      }
    } catch (e) {
      setResult(e?.data?.error || e?.message || 'Unknown error')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div style={{ ...card, padding: '14px 18px', marginTop: '16px', fontSize: '12.5px', color: 'var(--vfo-muted)' }}>
      <div style={{ ...cardTitle, marginBottom: '6px' }}>Test site only</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
        Run the charge as if today were
        <input type="date" value={day} onChange={e => setDay(e.target.value)} style={{ padding: '6px 8px', borderRadius: '8px', border: '1px solid var(--vfo-border-strong)', fontFamily: 'Inter, sans-serif' }} />
        <button type="button" disabled={busy || !day} onClick={run} style={btnState({ ...btnPrimary, ...BTN_SMALL }, busy || !day)}>{busy ? 'Running...' : 'Run'}</button>
      </div>
      <div style={{ marginTop: '6px' }}>The last day of a month runs the month-end count for the next month. Any other day runs the nightly job: a missed count, and from the 15th the transfer.</div>
      {result && <div style={{ marginTop: '8px', color: 'var(--vfo-ink)' }}>{result}</div>}
    </div>
  )
}

export default function ManagementChargePanel() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [reloadKey, setReloadKey] = useState(0)
  const [open, setOpen] = useState(() => new Set())
  const session = getSession()

  useEffect(() => {
    let live = true
    setLoading(true)
    setError('')
    callApi('company_accounts_portal_licences_load', {})
      .then(res => { if (!live) return; if (res?.error) setError(res.error); else setData(res) })
      .catch(e => { if (live) setError(e?.data?.error || e?.message || 'Unknown error') })
      .finally(() => { if (live) setLoading(false) })
    return () => { live = false }
  }, [reloadKey])

  const months = useMemo(() => {
    if (!data) return []
    const charges = data.charges.map(c => ({ ...c, id: `c-${c.id}`, kind: 'charge' }))
    const perPayment = data.per_payment.map(p => ({ ...p, id: `p-${p.month}`, kind: 'per_payment' }))
    return [...charges, ...perPayment]
  }, [data])

  const columns = [
    { key: 'month', label: 'Month', width: '1.2fr', get: r => r.month, render: r => (
      <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <ExpandChevron open={open.has(r.id)} />
        <span style={{ fontWeight: 600 }}>{monthName(r.month)}</span>
      </span>
    ) },
    { key: 'basis', label: 'Based on', width: '1.3fr', get: r => (r.kind === 'charge' ? r.counted_on : ''), render: r => (
      <ListText>{r.kind === 'charge' ? `Members at ${formatDate(r.counted_on)}` : '$25 sent with each payment'}</ListText>
    ) },
    { key: 'count', label: 'Members', width: '90px', type: 'number', align: 'center', get: r => (r.kind === 'charge' ? r.member_count : r.count), render: r => <ListText>{r.kind === 'charge' ? r.member_count : r.count}</ListText> },
    { key: 'amount', label: 'Amount', width: '110px', type: 'number', align: 'right', get: r => Number(r.amount), render: r => <ListText style={{ fontWeight: 600 }}>{money(r.amount)}</ListText> },
    { key: 'gap', label: '', width: '28px', render: () => null },
    { key: 'status', label: 'Status', width: '1.3fr', get: r => r.status || 'sent', render: r => (r.kind === 'charge' ? <ChargeStatus c={r} sendDay={data.send_day} /> : <ListText>Sent</ListText>) },
    { key: 'transfer', label: 'Stripe transfer', width: '1.4fr', get: r => r.transfer_id || '', render: r => <ListText mono style={ONE_LINE}>{r.kind === 'charge' ? (r.transfer_id || '—') : 'One per payment'}</ListText> },
  ]

  return (
    <div>
      <div style={toolbarStyle}>
        <div style={{ flex: '1 1 auto' }} />
        <button type="button" onClick={() => setReloadKey(k => k + 1)} disabled={loading} style={{ ...refreshBtnStyle, opacity: loading ? 0.6 : 1 }}>Refresh</button>
      </div>
      {error ? (
        <div style={errorStyle}>Could not load the management charge: {error}</div>
      ) : !data ? (
        <AccountingTableSkeleton cols="1.3fr 1.5fr 100px 120px 1.4fr 1.3fr" rows={6} />
      ) : (
        <div style={{ opacity: loading ? 0.55 : 1, transition: 'opacity .15s' }}>
          <NextCharge data={data} />
          <ListTable columns={columns} rows={months} rowKey={r => r.id} minWidth="820px"
            empty="Nothing charged yet. The first count is on 31 December 2026, for January 2027."
            onRowClick={r => setOpen(s => toggleIn(s, r.id))}
            renderExpanded={r => (open.has(r.id) ? (r.kind === 'charge' ? <MemberList members={r.members} /> : <SentRows rows={r.rows} />) : null)} />
          {data.test_site && session?.is_superadmin && <TestRun onDone={() => setReloadKey(k => k + 1)} />}
        </div>
      )}
    </div>
  )
}
