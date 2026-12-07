import { useEffect, useMemo, useState } from 'react'
import { callApi } from '../../lib/api'
import { MiniTabs } from '../shared/SubTabs'
import { AccountingTableSkeleton } from '../shared/Skeleton'
import { Switch } from '../shared/ProfileKit'
import { MemberNameLink } from '../shared/personLinks'
import { leadMemberNumberOf } from '../shared/corporateMember'
import { IS_STAGING } from '../../lib/environment'
import { money, requestDate, isInterCompanyRequest } from './specialistRevenueShared'
import { clearedPayments, inPeriod } from './holisticShared'
import { clearedTaxPayments } from './taxShared'
import { emptyRowStyle, errorStyle, headerRowStyle, refreshBtnStyle, rowStyle, selectStyle, tableStyle, totalsLabelStyle, totalsRowStyle, totalsSubStyle } from './accountingTable'

// More ▾ → Leaderboards (Portal 2027 piece 3, Jake 2026-12-07): the sheets' member
// ranking boards (Revenue, Deals, Specialist Count), admins with the Accounting grant only (the boards read the same three
// Accounting loads the Revenue pages do, through the same calculations, so a board
// always agrees with Specialist / Holistic / Tax Revenue, refunds included).
//
// Counted from 1 January 2027: the portal does not hold all of 2026 (the sheet import
// was cancelled, plan decision 21). The test site also offers 2026, to have data to
// look at. Elite Resource Team (11111) is on every board, like the sheets.
//
// Per member, for the year (or one month):
//   VFO Specialists  member share of every received / recorded specialist payment
//                    (Money Mapping included), inter-company transfers left out as on
//                    Specialist Revenue; a No Rebate line's tracked share is its own column
//   Holistic / Tax   the member share of every cleared payment on those Revenue pages
//                    (Money Mapping included), refunds taking it back off
//   Deals            specialist deals as entered; holistic / tax: each payment in counts
//                    1 and each refund -1 (as the sheets did)
//   Specialists      how many different specialists the member had a deal or a share with
// The toggle adds corporate members (-C / -FC) into their lead, or shows them apart, on
// every board.

const FIRST_YEAR = IS_STAGING ? 2026 : 2027
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
// Three boards (Jake 2026-12-07): the sheets' "Combined" boards were only the Total
// column of these, ranked the same, so they are not repeated.
const BOARDS = [
  { key: 'revenue', label: 'Revenue' },
  { key: 'deals', label: 'Deals' },
  { key: 'specialist_count', label: 'Specialist Count' },
]
const num = v => Number(v) || 0
const count = n => (Number(n) || 0).toLocaleString('en-US')

// Live, before 2027: no boards at all, only the start date (Jake 2026-12-07). The test
// site always shows them (with 2026), to have data to look at.
export default function LeaderboardsPanel(props) {
  if (!IS_STAGING && new Date().getFullYear() < 2027) {
    return (
      <div style={{ padding: '24px', maxWidth: '1100px', margin: '0 auto', fontFamily: 'Inter, sans-serif' }}>
        <div style={{ marginBottom: '18px' }}>
          <p style={{ fontSize: '12px', color: '#0a85e8', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '2px', margin: '0 0 6px' }}>Members</p>
          <h2 style={{ fontSize: '24px', fontWeight: 800, color: 'var(--vfo-heading)', margin: 0 }}>Leaderboards</h2>
        </div>
        <div style={tableStyle}>
          <div style={emptyRowStyle}>Portal leaderboard count starts in 2027.</div>
        </div>
      </div>
    )
  }
  return <Boards {...props} />
}

function Boards({ allMembers = [] }) {
  const now = new Date()
  const lastYear = Math.max(now.getFullYear(), FIRST_YEAR)
  const years = Array.from({ length: lastYear - FIRST_YEAR + 1 }, (_, i) => lastYear - i)
  const [year, setYear] = useState(lastYear)
  const [month, setMonth] = useState(-1) // -1 = the whole year to date
  const [board, setBoard] = useState('revenue')
  const [combine, setCombine] = useState(true)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  async function load() {
    setLoading(true); setError('')
    try {
      const [spec, hol, tax] = await Promise.all([
        callApi('specialist_revenue_load'), callApi('holistic_planning_load'), callApi('tax_planning_load'),
      ])
      const err = spec?.error || hol?.error || tax?.error
      if (err) { setError(err); return }
      setData({ requests: spec.requests || [], holistic: hol.rows || [], tax: tax.rows || [] })
    } catch (e) {
      setError(e?.message || 'Failed to load')
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { load() }, [])

  const memberByNo = useMemo(() => {
    const m = {}
    for (const x of allMembers) m[String(x.plugin_member_number || x.member_number || '')] = x
    return m
  }, [allMembers])

  // A board row's member: No Rebate numbers (-NRA / -NRB) are always the member
  // themself; a corporate member is their lead when the toggle says so.
  const keyOf = (raw) => {
    const n = String(raw || '').trim().replace(/-NR[AB]$/, '')
    if (!combine) return n
    return leadMemberNumberOf(memberByNo[n]) || n
  }

  const rows = useMemo(() => {
    if (!data) return []
    const t = {}
    const row = (raw) => {
      const k = keyOf(raw)
      if (!k) return null
      return t[k] || (t[k] = { member: k, vfo: 0, noRebate: 0, holistic: 0, tax: 0, specDeals: 0, svcDeals: 0, specialists: new Set() })
    }
    for (const r of data.requests) {
      if (isInterCompanyRequest(r)) continue
      if (!IS_STAGING && r.sandbox) continue
      if (r.payment_status !== 'received' && r.payment_status !== 'recorded') continue
      if (!inPeriod(requestDate(r), year, month)) continue
      for (const l of r.lines || []) {
        if (l.recipient_type === 'specialist' || !l.member_number) continue
        const x = row(l.member_number); if (!x) continue
        if (l.no_rebate) x.noRebate += num(l.no_rebate_member_share)
        else x.vfo += num(l.member_share)
        x.specDeals += num(l.deals)
        if (r.expert_id && (num(l.deals) || num(l.member_share) || num(l.ert_share) || num(l.vfos_share))) x.specialists.add(r.expert_id)
      }
    }
    for (const [list, field] of [[clearedPayments(data.holistic), 'holistic'], [clearedTaxPayments(data.tax), 'tax']]) {
      for (const p of list) {
        if (!p.memberNumber || !inPeriod(p.clearedAt, year, month)) continue
        const x = row(p.memberNumber); if (!x) continue
        x[field] += num(p.member)
        x.svcDeals += p.amount > 0 ? 1 : p.amount < 0 ? -1 : 0
      }
    }
    return Object.values(t).map(x => {
      const m = memberByNo[x.member]
      return {
        ...x,
        name: m ? `${m.first_name || ''} ${m.last_name || ''}`.trim() || x.member : x.member,
        revenue: x.vfo + x.noRebate + x.holistic + x.tax,
        deals: x.specDeals + x.svcDeals,
        specialistCount: x.specialists.size,
      }
    })
  }, [data, year, month, combine, memberByNo])

  const metric = { revenue: 'revenue', deals: 'deals', specialist_count: 'specialistCount' }[board]
  const ranked = useMemo(() => rows
    .filter(r => (metric === 'revenue' ? Math.abs(r.revenue) >= 0.005 : r[metric] !== 0) || r.member === '11111')
    .sort((a, b) => (b[metric] - a[metric]) || a.name.localeCompare(b.name))
    .map((r, i) => ({ ...r, position: i + 1 })), [rows, metric])
  const total = k => ranked.reduce((s, r) => s + r[k], 0)
  const periodLabel = month >= 0 ? `${MONTHS[month]} ${year}` : `${year} to date`
  // The Totals row (Accounting house style: totals above the data).
  const totalsRow = {
    vfo: total('vfo'), noRebate: total('noRebate'), holistic: total('holistic'), tax: total('tax'),
    revenue: total('revenue'), specDeals: total('specDeals'), svcDeals: total('svcDeals'), deals: total('deals'),
    // Different specialists across every member, not the sum of the members' counts.
    specialistCount: new Set(ranked.flatMap(r => [...r.specialists])).size,
  }

  // Columns: label, width, alignment and the value drawn. The table itself is the
  // Accounting revenue pages' own (accountingTable.js): header row, Totals row above the
  // data, then the members in rank order.
  const moneyCol = (key, label) => ({ key, label, width: '130px', right: true, show: v => (v ? money(v) : '—') })
  const countCol = (key, label) => ({ key, label, width: '120px', right: true, show: v => (v ? count(v) : '—') })
  const columns = {
    revenue: [moneyCol('vfo', 'VFO Specialists'), moneyCol('noRebate', 'No Rebate'), moneyCol('holistic', 'Holistic'), moneyCol('tax', 'Tax Planning'), moneyCol('revenue', 'Total')],
    deals: [countCol('specDeals', 'VFO Specialists'), countCol('svcDeals', 'VFO Services'), countCol('deals', 'Total')],
    specialist_count: [countCol('specialistCount', 'Specialists')],
  }[board]
  const grid = `56px 1.6fr ${columns.map(c => c.width).join(' ')}`
  const lastKey = columns[columns.length - 1].key
  const right = { textAlign: 'right' }
  const dim = { color: '#c7d0de' }

  return (
    <div style={{ padding: '24px', maxWidth: '1100px', margin: '0 auto', fontFamily: 'Inter, sans-serif' }}>
      <div style={{ marginBottom: '18px' }}>
        <p style={{ fontSize: '12px', color: '#0a85e8', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '2px', margin: '0 0 6px' }}>Members</p>
        <h2 style={{ fontSize: '24px', fontWeight: 800, color: 'var(--vfo-heading)', margin: 0 }}>Leaderboards</h2>
      </div>
      <div style={{ display: 'flex', gap: '12px', alignItems: 'center', marginBottom: '18px', flexWrap: 'wrap' }}>
        <select style={selectStyle} value={year} onChange={e => setYear(Number(e.target.value))}>
          {years.map(y => <option key={y} value={y}>{y}</option>)}
        </select>
        <select style={selectStyle} value={month} onChange={e => setMonth(Number(e.target.value))}>
          <option value={-1}>Year to date</option>
          {MONTHS.map((m, i) => <option key={m} value={i}>{m}</option>)}
        </select>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: 'var(--vfo-ink-2)' }}>
          <Switch on={combine} onClick={() => setCombine(c => !c)} label="Combine corporate members with their lead member" />
          Combine corporate members with their lead member
        </span>
        <button onClick={load} style={refreshBtnStyle}>Refresh</button>
      </div>
      <MiniTabs tabs={BOARDS} active={board} onChange={setBoard} />
      {loading && <AccountingTableSkeleton cols={grid} />}
      {error && <div style={errorStyle}>{error}</div>}
      {!loading && !error && (
        <div style={tableStyle}>
          <div style={{ ...headerRowStyle, gridTemplateColumns: grid }}>
            <span>#</span><span>Member</span>
            {columns.map(c => <span key={c.key} style={right}>{c.label}</span>)}
          </div>
          <div style={{ ...totalsRowStyle, gridTemplateColumns: grid }}>
            <span />
            <span style={totalsLabelStyle}>Totals<span style={totalsSubStyle}>{periodLabel} · {ranked.length} member{ranked.length === 1 ? '' : 's'}</span></span>
            {columns.map(c => <span key={c.key} style={right}>{c.show(totalsRow[c.key])}</span>)}
          </div>
          {ranked.length === 0 && (
            <div style={emptyRowStyle}>{year < 2027 || (year === now.getFullYear() && month > now.getMonth()) ? 'Nothing yet for this period.' : 'No revenue or deals in this period.'}</div>
          )}
          {ranked.map(r => (
            <div key={r.member} style={{ ...rowStyle, gridTemplateColumns: grid }}>
              <span style={{ fontWeight: 700, color: 'var(--vfo-muted)' }}>{r.position}</span>
              <span style={{ fontWeight: 600, minWidth: 0 }}>
                <MemberNameLink memberNumber={r.member}>{r.name}</MemberNameLink>
                <span style={{ color: 'var(--vfo-faint)', fontWeight: 400 }}> · {r.member}</span>
              </span>
              {columns.map(c => (
                <span key={c.key} style={{ ...right, ...(r[c.key] ? null : dim), ...(c.key === lastKey ? { fontWeight: 700 } : null) }}>{c.show(r[c.key])}</span>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
