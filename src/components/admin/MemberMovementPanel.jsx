import { useEffect, useMemo, useState } from 'react'
import { callApi } from '../../lib/api'
import { formatDate, isoDay } from '../../lib/dates'
import { card, cardTitle, heroGradient, thStyle, num, footNote } from './KpiKit'
import { MONTHS, selectStyle, refreshBtnStyle, toolbarStyle, errorStyle } from './accountingTable'
import { btnPrimary, btnSecondary, btnDanger, BTN_SMALL, btnState } from '../shared/buttonStyles'
import { MemberNameLink } from '../shared/personLinks'
import { isGoneStatus } from '../../lib/memberDiscussing'
import { memberTypeLabel } from '../shared/memberTypes'

// The Advisor / Accountant Movement sub-tab (2026-12-04): the monthly member
// report from the team's month-end email. For the picked month (or a whole year):
// the total on the first day, who joined, who was lost or removed, who moved
// between member types, the total on the last day, and every renewal, itemised.
//
// Everything is rebuilt from the member list the page already has (join_date,
// leave_date, elite_status, member_type) and member_type_history, read through
// member_movement_load with the renewals. A member's type on a past day is their
// type now, with every later history row undone. The counted pool is the same as
// the Count sub-tab's (VFO Reconciliation / Team Member stay out).
//
// Still discussing (2026-12-11, Jake + Paul): a Lost / Removed member the team is
// still talking to counts as Lost / Removed as usual, and also in Still discussing
// when their window (discussing_from to discussing_until) is open at the period's close. A member who
// came back (returned_on, left_status) stays gone from leave_date to returned_on, so
// the months they were away never change.

// Which rows sit in which part of the table, and the ladder that says whether a
// move between two types is an upgrade or a downgrade (lowest first, Jake
// 2026-12-04). A move with a type off the ladder is listed as another change.
const LAYOUT = {
  advisor: {
    full: ['implementation', 'catalyst', 'accelerator', 'fusion', 'corporate'],
    notFull: ['financial'],
    ladder: ['financial', 'corporate', 'implementation', 'catalyst', 'accelerator', 'fusion'],
  },
  accountant: {
    full: ['impl_ft', 'vfo_ft', 'plus', 'advanced'],
    notFull: ['vfo_associate'],
    ladder: ['vfo_associate', 'impl_ft', 'vfo_ft', 'plus', 'advanced'],
  },
}

const COLS = [
  { key: 'opening', label: 'Opening' },
  { key: 'joined', label: 'New' },
  { key: 'lost', label: 'Lost' },
  { key: 'removed', label: 'Removed' },
  { key: 'discussing', label: 'Still discussing' },
  { key: 'moved', label: 'Up / Downgrade' },
  { key: 'closing', label: 'Closing' },
  { key: 'net', label: 'Movement' },
]

const pad = (n) => String(n).padStart(2, '0')
const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
const dayBefore = (iso) => {
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d - 1))
  return dt.toISOString().slice(0, 10)
}
const lastDayOf = (year, month) => `${year}-${pad(month + 1)}-${pad(new Date(Date.UTC(year, month + 1, 0)).getUTCDate())}`
const signed = (n) => (n > 0 ? `+${n}` : n < 0 ? `${n}` : '0')
const isGone = (m) => isGoneStatus(m.elite_status)
// When a member was off the books: from their leave date (none = always) to the day
// they came back (none = still gone), and what they left as.
const goneSpan = (m) => {
  if (isGone(m)) return { from: m.leave_date || null, to: null, status: m.elite_status }
  if (m.returned_on && m.leave_date) return { from: m.leave_date, to: m.returned_on, status: m.left_status === 'Removed' ? 'Removed' : 'Lost' }
  return null
}

function defaultPeriod() {
  const t = todayIso()
  let year = Number(t.slice(0, 4))
  let month = Number(t.slice(5, 7)) - 2
  if (month < 0) { month = 11; year -= 1 }
  return { year, month }
}

export default function MemberMovementPanel({ pool: countPool, families, typeToFamily, category, nounTitle }) {
  const layout = LAYOUT[category]
  // Only the types in the table count (Jake 2026-12-04): Legacy TBM, Survey, FAC
  // Historic and any other type are left out. `pool` = counted today (the renewals
  // and the member picker); the report itself judges each member on each day.
  const counted = useMemo(() => new Set([...layout.full, ...layout.notFull]), [layout])
  const pool = useMemo(() => countPool.filter((m) => counted.has(typeToFamily[m.member_type])), [countPool, counted, typeToFamily])
  // The picked period is kept for the session (Back from a member returns to it).
  const periodKey = `adminMovementPeriod:${category}`
  const [{ year, month }, setPeriodState] = useState(() => {
    try { const p = JSON.parse(sessionStorage.getItem(periodKey) || 'null'); if (p && Number.isInteger(p.year) && Number.isInteger(p.month)) return p } catch { /* none */ }
    return defaultPeriod()
  })
  const setPeriod = (fn) => setPeriodState((p) => { const n = fn(p); try { sessionStorage.setItem(periodKey, JSON.stringify(n)) } catch { /* private mode */ } return n })
  const origin = `${category}_kpis`
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let live = true
    setLoading(true)
    setError('')
    callApi('member_movement_load')
      .then((res) => { if (!live) return; if (res?.error) setError(res.error); else setData(res) })
      .catch((e) => { if (live) setError(e?.data?.error || e?.message || 'Unknown error') })
      .finally(() => { if (live) setLoading(false) })
    return () => { live = false }
  }, [reloadKey])

  const today = todayIso()
  const start = month >= 0 ? `${year}-${pad(month + 1)}-01` : `${year}-01-01`
  const end = month >= 0 ? lastDayOf(year, month) : `${year}-12-31`
  const closeDay = end < today ? end : today
  const openDay = dayBefore(start)
  const future = start > today
  const periodLabel = month >= 0 ? `${MONTHS[month]} ${year}` : `${year}`

  const years = useMemo(() => {
    const ty = Number(today.slice(0, 4))
    const out = []
    for (let y = ty; y >= 2026; y--) out.push(y)
    return out
  }, [today])

  // Each member's type-history rows, newest first, as calendar days.
  const historyOf = useMemo(() => {
    const map = {}
    for (const h of data?.type_history || []) {
      const k = String(h.member_number)
      ;(map[k] = map[k] || []).push({ ...h, day: isoDay(h.changed_at) })
    }
    Object.values(map).forEach((rows) => rows.sort((a, b) => String(b.changed_at).localeCompare(String(a.changed_at))))
    return map
  }, [data])
  const historyFrom = useMemo(() => {
    const days = (data?.type_history || []).map((h) => isoDay(h.changed_at)).filter(Boolean).sort()
    return days[0] || null
  }, [data])

  const report = useMemo(() => {
    if (!data || future) return null
    const typeAt = (m, day) => {
      let t = m.member_type || null
      for (const h of historyOf[String(m.plugin_member_number)] || []) {
        if (h.day > day) t = h.old_type || null
        else break
      }
      return t
    }
    const famOf = (type) => typeToFamily[type] || 'other'
    const goneAt = (span, day) => !!span && (!span.from || span.from <= day) && (!span.to || day < span.to)
    const inAt = (m, day) => (!m.join_date || m.join_date <= day) && !goneAt(goneSpan(m), day)
    // Inside the discussing window on that day (opened on or before it, last sign-in
    // day on or after it) and not back yet. A window opened and switched off on the
    // same day never counts.
    const discussingAt = (m, span, day) => {
      if (!span || !m.discussing_from || !m.discussing_until) return false
      return String(m.discussing_from).slice(0, 10) <= day && String(m.discussing_until).slice(0, 10) >= day && goneAt(span, day)
    }
    const inPeriod = (d) => !!d && d >= start && d <= closeDay

    const counts = {}
    const bump = (fam, col, by = 1) => { (counts[fam] = counts[fam] || {})[col] = (counts[fam][col] || 0) + by }
    const lists = { joined: [], lost: [], removed: [], discussing: [], up: [], down: [], other: [] }
    const rank = (fam) => layout.ladder.indexOf(fam)

    // On the books AND of a counted type on that day. Moving into or out of the
    // counted types is a type change (Up / Downgrade), listed under other changes.
    const countedAt = (m, day) => inAt(m, day) && counted.has(famOf(typeAt(m, day)))
    for (const m of countPool) {
      const was = countedAt(m, openDay)
      const is = countedAt(m, closeDay)
      const span = goneSpan(m)
      const left = !!span && inPeriod(span.from)
      const leftCol = span?.status === 'Removed' ? 'removed' : 'lost'
      // Counted in Lost / Removed this period, and still discussing at its close.
      const markLeft = (fam, type) => {
        bump(fam, leftCol)
        const talking = discussingAt(m, span, closeDay)
        lists[leftCol].push({ m, fam, detail: `${memberTypeLabel(type) || '—'} · Left ${formatDate(span?.from, '—')}${talking ? ' · Still discussing' : ''}` })
        if (talking) {
          bump(fam, 'discussing')
          lists.discussing.push({ m, fam, detail: `${leftCol === 'removed' ? 'Removed' : 'Lost'} ${formatDate(span?.from, '—')} · Can sign in until ${formatDate(m.discussing_until)}` })
        }
      }
      if (was) {
        const tOpen = typeAt(m, openDay)
        bump(famOf(tOpen), 'opening')
        if (is) {
          const tClose = typeAt(m, closeDay)
          bump(famOf(tClose), 'closing')
          if (famOf(tOpen) !== famOf(tClose)) {
            bump(famOf(tOpen), 'moved', -1)
            bump(famOf(tClose), 'moved', 1)
            const a = rank(famOf(tOpen)); const b = rank(famOf(tClose))
            const kind = a < 0 || b < 0 ? 'other' : b > a ? 'up' : 'down'
            lists[kind].push({ m, fam: famOf(tOpen), detail: `${memberTypeLabel(tOpen) || '—'} → ${memberTypeLabel(tClose) || '—'}` })
          }
        } else if (inAt(m, closeDay)) {
          bump(famOf(tOpen), 'moved', -1)
          lists.other.push({ m, fam: famOf(tOpen), detail: `${memberTypeLabel(tOpen) || '—'} → ${memberTypeLabel(typeAt(m, closeDay)) || '—'} (Not counted)` })
        } else {
          markLeft(famOf(tOpen), typeAt(m, dayBefore(span?.from || closeDay)))
        }
      } else if (is) {
        const tClose = typeAt(m, closeDay)
        bump(famOf(tClose), 'closing')
        if (inAt(m, openDay)) {
          bump(famOf(tClose), 'moved', 1)
          lists.other.push({ m, fam: famOf(tClose), detail: `${memberTypeLabel(typeAt(m, openDay)) || '—'} (Not counted) → ${memberTypeLabel(tClose) || '—'}` })
        } else {
          bump(famOf(tClose), 'joined')
          const back = inPeriod(m.returned_on)
          lists.joined.push({ m, fam: famOf(tClose), detail: back ? `${memberTypeLabel(tClose) || '—'} · Came back ${formatDate(m.returned_on)}` : `${memberTypeLabel(tClose) || '—'} · Joined ${formatDate(m.join_date, '—')}` })
        }
      } else if (inPeriod(m.join_date) && left && counted.has(famOf(typeAt(m, m.join_date)))) {
        const tJoin = typeAt(m, m.join_date)
        bump(famOf(tJoin), 'joined')
        lists.joined.push({ m, fam: famOf(tJoin), detail: `${tJoin || '—'} · Joined ${formatDate(m.join_date, '—')}` })
        markLeft(famOf(tJoin), tJoin)
      }
    }

    const rowOf = (fam) => {
      const c = counts[fam] || {}
      const r = { key: fam, label: families.find((f) => f.key === fam)?.label || 'Other' }
      COLS.forEach(({ key }) => { r[key] = c[key] || 0 })
      r.net = r.closing - r.opening
      return r
    }
    const sum = (rows, label, key) => {
      const r = { key, label }
      COLS.forEach(({ key: k }) => { r[k] = rows.reduce((a, x) => a + x[k], 0) })
      return r
    }
    const fullRows = layout.full.map(rowOf)
    const notFullRows = layout.notFull.map(rowOf)
    const groups = [
      { key: 'full', title: `Full Members - ${nounTitle}`, rows: fullRows, total: sum(fullRows, 'Total Full Members', 'full-total') },
      { key: 'notFull', title: `Limited Members - ${nounTitle}`, rows: notFullRows, total: sum(notFullRows, 'Total Limited Members', 'nf-total') },
    ]
    const grand = sum(groups.map((g) => g.total), `All ${nounTitle.toLowerCase()}`, 'grand')
    // The lists follow the table's row order (Implementation first), then name.
    const order = [...layout.full, ...layout.notFull]
    const at = (fam) => { const i = order.indexOf(fam); return i < 0 ? order.length : i }
    const byRow = (a, b) => at(a.fam) - at(b.fam) || (a.m.name || '').localeCompare(b.m.name || '')
    Object.values(lists).forEach((l) => l.sort(byRow))
    return { groups, grand, full: groups[0].total, lists }
  }, [data, future, historyOf, typeToFamily, countPool, counted, openDay, closeDay, start, families, layout, nounTitle])

  const poolNumbers = useMemo(() => new Set(pool.map((m) => String(m.plugin_member_number))), [pool])
  const memberByNumber = useMemo(() => {
    const map = {}
    pool.forEach((m) => { map[String(m.plugin_member_number)] = m })
    return map
  }, [pool])
  const renewals = useMemo(() => {
    if (!data || future) return []
    const inP = (d) => !!d && d >= start && d <= closeDay
    const portal = (data.portal_renewals || [])
      .filter((r) => poolNumbers.has(String(r.member_number)) && inP(String(r.renewed_on).slice(0, 10)))
      .map((r) => ({ key: `p-${r.plan_id}-${r.renewed_on}`, number: String(r.member_number), day: String(r.renewed_on).slice(0, 10), how: r.how }))
    const manual = (data.manual_renewals || [])
      .filter((r) => poolNumbers.has(String(r.member_number)) && inP(String(r.renewed_on).slice(0, 10)))
      .map((r) => ({ key: `m-${r.id}`, id: r.id, number: String(r.member_number), day: String(r.renewed_on).slice(0, 10), how: r.note ? `Added by hand · ${r.note}` : 'Added by hand', by: r.created_by }))
    const order = [...layout.full, ...layout.notFull]
    const at = (n) => { const i = order.indexOf(typeToFamily[memberByNumber[n]?.member_type]); return i < 0 ? order.length : i }
    const nameOf = (n) => memberByNumber[n]?.name || n
    return [...portal, ...manual].sort((a, b) => at(a.number) - at(b.number) || nameOf(a.number).localeCompare(nameOf(b.number)) || a.day.localeCompare(b.day))
  }, [data, future, poolNumbers, memberByNumber, typeToFamily, layout, start, closeDay])

  const onAdded = (row) => setData((d) => ({ ...d, manual_renewals: [...(d?.manual_renewals || []), row] }))
  const onRemoved = (id) => setData((d) => ({ ...d, manual_renewals: (d?.manual_renewals || []).filter((r) => r.id !== id) }))

  return (
    <div>
      <div style={toolbarStyle}>
        <div style={{ fontSize: '20px', fontWeight: 800, color: 'var(--vfo-heading)', marginRight: '6px' }}>
          {nounTitle.replace(/s$/, '')} Movement
          <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--vfo-muted)', marginLeft: '6px' }}>· {periodLabel}</span>
        </div>
        <select style={selectStyle} value={year} aria-label="Year" onChange={(e) => setPeriod((p) => ({ ...p, year: Number(e.target.value) }))}>
          {years.map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
        <select style={selectStyle} value={month} aria-label="Month" onChange={(e) => setPeriod((p) => ({ ...p, month: Number(e.target.value) }))}>
          <option value={-1}>All months</option>
          {MONTHS.map((m, i) => <option key={m} value={i}>{m}</option>)}
        </select>
        <div style={{ flex: '1 1 auto' }} />
        <button type="button" onClick={() => setReloadKey((k) => k + 1)} disabled={loading} style={{ ...refreshBtnStyle, opacity: loading ? 0.6 : 1 }}>Refresh</button>
      </div>

      {error ? (
        <div style={errorStyle}>Could not load the movements: {error}</div>
      ) : loading && !data ? (
        <div style={{ ...card, padding: '40px', textAlign: 'center', color: 'var(--vfo-faint)', fontSize: '13px' }}>Loading the movements…</div>
      ) : future ? (
        <div style={{ ...card, padding: '40px', textAlign: 'center', color: 'var(--vfo-faint)', fontSize: '13px' }}>{periodLabel} has not started yet.</div>
      ) : report ? (
        <div style={{ opacity: loading ? 0.55 : 1, transition: 'opacity .15s' }}>
          <Headline report={report} renewed={renewals.length} openDay={openDay} closeDay={closeDay} end={end} nounTitle={nounTitle} />
          <MovementTable report={report} start={start} closeDay={closeDay} end={end} historyFrom={historyFrom} />
          <Itemised report={report} renewals={renewals} memberByNumber={memberByNumber} pool={pool} origin={origin}
            start={start} closeDay={closeDay} onAdded={onAdded} onRemoved={onRemoved} />
        </div>
      ) : null}
    </div>
  )
}

function Headline({ report, renewed, openDay, closeDay, end, nounTitle }) {
  const g = report.grand
  const f = report.full
  const figure = (label, value, sub) => (
    <div style={{ minWidth: '150px' }}>
      <div style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '0.6px', textTransform: 'uppercase', opacity: 0.7 }}>{label}</div>
      <div style={{ fontSize: '40px', fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1.05, marginTop: '6px', fontVariantNumeric: 'tabular-nums' }}>{value}</div>
      <div style={{ fontSize: '12px', fontWeight: 600, opacity: 0.75, marginTop: '4px' }}>{sub}</div>
    </div>
  )
  return (
    <div style={{ borderRadius: '16px', padding: '22px 26px', background: heroGradient, boxShadow: '0 14px 34px rgba(0,41,115,0.22)', color: '#ffffff', display: 'flex', gap: '40px', flexWrap: 'wrap', marginBottom: '12px' }}>
      {figure(`At close of ${formatDate(openDay)}`, g.opening, `${f.opening} Full Members`)}
      {figure('Movement', signed(g.net), `${signed(f.net)} Full Members · ${g.joined} New · ${g.lost + g.removed} Lost or Removed${g.discussing ? ` (${g.discussing} still discussing)` : ''} · ${renewed} Renewed`)}
      {figure(closeDay < end ? `Today, ${formatDate(closeDay)}` : `At close of ${formatDate(closeDay)}`, g.closing, `${f.closing} Full Members`)}
      <div style={{ alignSelf: 'flex-end', marginLeft: 'auto', fontSize: '12px', fontWeight: 600, opacity: 0.7 }}>All {nounTitle.toLowerCase()}, as counted on the Count sub-tab</div>
    </div>
  )
}

function MovementTable({ report, start, closeDay, end, historyFrom }) {
  const td = { padding: '9px 14px', borderTop: '1px solid var(--vfo-border-soft)' }
  const hl = { background: 'var(--vfo-tint)' }
  // mode: 'row' | 'total' (a group's total, tinted with a blue rule) | 'grand'
  // (the all-members line, solid navy, the strongest on the page).
  const cell = (r, key, mode) => {
    const v = r[key]
    const strong = mode !== 'row'
    const shown = key === 'moved' || key === 'net' ? (v === 0 ? '—' : signed(v)) : key === 'opening' || key === 'closing' ? v : (v === 0 ? '—' : key === 'joined' ? `+${v}` : key === 'discussing' ? v : `-${v}`)
    const color = mode === 'grand' ? '#ffffff'
      : key === 'net' || key === 'moved' ? (v > 0 ? 'var(--vfo-success-text)' : v < 0 ? '#c0392b' : 'var(--vfo-muted)') : (strong ? 'var(--vfo-heading)' : 'var(--vfo-ink)')
    return <td key={key} style={{ ...td, ...num, ...(key === 'net' && mode === 'row' ? hl : {}), ...TOTAL_CELL[mode], color, fontWeight: strong || key === 'net' ? 800 : 500 }}>{shown}</td>
  }
  const TOTAL_CELL = {
    row: {},
    total: { background: 'rgba(18,94,204,0.12)', borderTop: '2px solid #125ecc', fontSize: '13.5px', padding: '11px 14px' },
    grand: { background: '#002973', borderTop: 'none', fontSize: '15px', padding: '14px 14px' },
  }
  const totalRow = (r, grand) => {
    const mode = grand ? 'grand' : 'total'
    return (
      <tr key={r.key}>
        <td style={{ ...td, ...TOTAL_CELL[mode], fontWeight: 800, color: grand ? '#ffffff' : 'var(--vfo-heading)', textTransform: grand ? 'uppercase' : 'none', letterSpacing: grand ? '0.6px' : 0 }}>{r.label}</td>
        {COLS.map(({ key }) => cell(r, key, mode))}
      </tr>
    )
  }
  return (
    <div style={{ ...card, overflow: 'hidden' }}>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', minWidth: '760px' }}>
          <thead>
            <tr>
              <th style={{ ...thStyle, textAlign: 'left', padding: '8px 14px' }}>Member type</th>
              {COLS.map(({ key, label }) => (
                <th key={key} style={{ ...thStyle, textAlign: 'right', padding: '8px 14px', ...(key === 'net' ? { color: 'var(--vfo-heading)' } : {}) }}>
                  {key === 'opening' ? `${label} ${formatDate(dayBefore(start))}` : key === 'closing' ? `${label} ${formatDate(closeDay)}` : label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {report.groups.map((g, i) => [
              ...(i > 0 ? [<tr key={`${g.key}-gap`} aria-hidden="true"><td colSpan={COLS.length + 1} style={{ height: '14px', padding: 0, background: 'var(--vfo-page, #f4f7fd)' }} /></tr>] : []),
              <tr key={`${g.key}-h`}>
                <td colSpan={COLS.length + 1} style={{ ...cardTitle, padding: '10px 14px', fontSize: '11.5px', color: '#ffffff', background: heroGradient }}>{g.title}</td>
              </tr>,
              ...g.rows.map((r) => (
                <tr key={r.key}>
                  <td style={{ ...td, fontWeight: 600, color: 'var(--vfo-ink)', paddingLeft: '24px' }}>{r.label}</td>
                  {COLS.map(({ key }) => cell(r, key, 'row'))}
                </tr>
              )),
              totalRow(g.total, false),
            ])}
            <tr aria-hidden="true"><td colSpan={COLS.length + 1} style={{ height: '14px', padding: 0, background: 'var(--vfo-page, #f4f7fd)' }} /></tr>
            {totalRow(report.grand, true)}
          </tbody>
        </table>
      </div>
      <div style={footNote}>
        <span>Opening = members on the books at the close of the day before the period. Closing = at the close of {closeDay < end ? 'today' : 'the last day'}.</span>
        <span>New = joined in the period · Lost / Removed = left in the period (the member's status and leave date) · Up / Downgrade = moved between rows.</span>
        <span>Still discussing = of those Lost / Removed, the ones the team is still talking to about another membership at the close (they can sign in for 15 days, then are switched off). Not added to the totals.</span>
        {historyFrom && start < historyFrom && <span>Type changes are recorded from {formatDate(historyFrom)}, so any before then are not shown.</span>}
      </div>
    </div>
  )
}

function Itemised({ report, renewals, memberByNumber, pool, origin, start, closeDay, onAdded, onRemoved }) {
  const { lists } = report
  const sections = [
    { key: 'joined', title: 'New members', rows: lists.joined },
    { key: 'lost', title: 'Non-renewals (Lost)', rows: lists.lost },
    { key: 'removed', title: 'Removed', rows: lists.removed },
    ...(lists.discussing.length ? [{ key: 'discussing', title: 'Still discussing options', rows: lists.discussing }] : []),
    { key: 'up', title: 'Upgrades', rows: lists.up },
    { key: 'down', title: 'Downgrades', rows: lists.down },
    ...(lists.other.length ? [{ key: 'other', title: 'Moved into or out of the counted types', rows: lists.other }] : []),
  ]
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(460px, 1fr))', gap: '12px', marginTop: '12px' }}>
      {sections.slice(0, 1).map((s) => <ListCard key={s.key} title={s.title} rows={s.rows} origin={origin} />)}
      <RenewalsCard renewals={renewals} memberByNumber={memberByNumber} pool={pool} origin={origin} start={start} closeDay={closeDay} onAdded={onAdded} onRemoved={onRemoved} />
      {sections.slice(1).map((s) => <ListCard key={s.key} title={s.title} rows={s.rows} origin={origin} />)}
    </div>
  )
}

function CardShell({ title, count, children }) {
  return (
    <div style={{ ...card, overflow: 'hidden', alignSelf: 'start' }}>
      <div style={{ ...cardTitle, padding: '11px 16px', borderBottom: '1px solid var(--vfo-border-soft)', display: 'flex', alignItems: 'center', gap: '8px' }}>
        {title}
        <span style={{ marginLeft: 'auto', fontSize: '13px', fontWeight: 800, color: 'var(--vfo-heading)', fontVariantNumeric: 'tabular-nums', letterSpacing: 0 }}>{count}</span>
      </div>
      {children}
    </div>
  )
}

function PersonRow({ number, name, detail, action, origin }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '9px 16px', borderTop: '1px solid var(--vfo-tint)', fontSize: '13px' }}>
      <span style={{ minWidth: '120px', flexShrink: 0 }}>
        <MemberNameLink memberNumber={number} origin={origin} style={{ fontSize: '13px', fontWeight: 600 }}>{name || number}</MemberNameLink>
      </span>
      <span style={{ flex: 1, minWidth: 0, color: 'var(--vfo-muted)', fontSize: '12px' }}>{detail}</span>
      {action}
    </div>
  )
}

const emptyLine = (text) => <div style={{ padding: '14px 16px', fontSize: '12.5px', color: 'var(--vfo-faint)', fontStyle: 'italic' }}>{text}</div>

function ListCard({ title, rows, origin }) {
  return (
    <CardShell title={title} count={rows.length}>
      {rows.length === 0 ? emptyLine('None in this period.') : rows.map(({ m, detail }, i) => (
        <PersonRow key={`${m.plugin_member_number}-${i}`} number={m.plugin_member_number} name={m.name} detail={detail} origin={origin} />
      ))}
    </CardShell>
  )
}

function RenewalsCard({ renewals, memberByNumber, pool, origin, start, closeDay, onAdded, onRemoved }) {
  const [adding, setAdding] = useState(false)
  const [who, setWho] = useState('')
  const [day, setDay] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [removing, setRemoving] = useState(null)

  const options = useMemo(() => pool
    .filter((m) => !isGone(m))
    .slice()
    .sort((a, b) => (a.name || '').localeCompare(b.name || ''))
    .map((m) => ({ number: String(m.plugin_member_number), label: `${m.plugin_member_number} - ${m.name || ''}` })), [pool])
  const pickedNumber = (options.find((o) => o.label === who) || options.find((o) => o.number === who.trim()))?.number || ''

  const open = () => { setAdding(true); setErr(''); setWho(''); setNote(''); setDay(start <= closeDay ? start : '') }
  const save = async () => {
    if (!pickedNumber) { setErr('Pick a member from the list.'); return }
    if (!day) { setErr('Enter the renewal date.'); return }
    setBusy(true); setErr('')
    try {
      const res = await callApi('member_manual_renewal_add', { member_number: pickedNumber, renewed_on: day, note })
      if (res?.error) { setErr(res.error); return }
      onAdded(res.renewal)
      setAdding(false)
    } catch (e) {
      setErr(e?.data?.error || e?.message || 'Could not add the renewal.')
    } finally { setBusy(false) }
  }
  const remove = async (r) => {
    if (!window.confirm(`Remove the renewal for ${memberByNumber[r.number]?.name || r.number} on ${formatDate(r.day)}?`)) return
    setRemoving(r.id)
    try {
      const res = await callApi('member_manual_renewal_remove', { id: r.id })
      if (res?.error) { window.alert(res.error); return }
      onRemoved(r.id)
    } catch (e) {
      window.alert(e?.data?.error || e?.message || 'Could not remove the renewal.')
    } finally { setRemoving(null) }
  }
  const input = { ...selectStyle, minWidth: 0 }

  return (
    <CardShell title="Renewals" count={renewals.length}>
      {renewals.length === 0 && !adding && emptyLine('None in this period.')}
      {renewals.map((r) => (
        <PersonRow key={r.key} number={r.number} name={memberByNumber[r.number]?.name} origin={origin}
          detail={`${formatDate(r.day)} · ${r.how}`}
          action={r.id ? (
            <button type="button" style={btnState({ ...btnDanger, ...BTN_SMALL }, removing === r.id)} disabled={removing === r.id} onClick={() => remove(r)}>Remove</button>
          ) : null} />
      ))}
      <div style={{ padding: '10px 16px 14px', borderTop: '1px solid var(--vfo-tint)' }}>
        {adding ? (
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <input list="movement-renewal-members" value={who} onChange={(e) => setWho(e.target.value)} placeholder="Member name or number" aria-label="Member" style={{ ...input, flex: '1 1 200px' }} />
            <datalist id="movement-renewal-members">
              {options.map((o) => <option key={o.number} value={o.label} />)}
            </datalist>
            <input type="date" value={day} onChange={(e) => setDay(e.target.value)} aria-label="Renewal date" style={input} />
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (optional)" aria-label="Note" maxLength={500} style={{ ...input, flex: '1 1 160px' }} />
            <button type="button" onClick={save} disabled={busy} style={btnState({ ...btnPrimary, ...BTN_SMALL }, busy)}>Add renewal</button>
            <button type="button" onClick={() => setAdding(false)} disabled={busy} style={{ ...btnSecondary, ...BTN_SMALL }}>Cancel</button>
            {err && <div style={{ flexBasis: '100%', fontSize: '12px', color: '#c0392b' }}>{err}</div>}
          </div>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <button type="button" onClick={open} style={{ ...btnPrimary, ...BTN_SMALL }}>Add a renewal</button>
            <span style={{ fontSize: '11.5px', color: 'var(--vfo-faint)' }}>For a renewal outside the portal, such as a member still billed on the old system.</span>
          </div>
        )}
      </div>
    </CardShell>
  )
}
