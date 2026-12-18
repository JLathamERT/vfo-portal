import { useEffect, useMemo, useState } from 'react'
import { callApi } from '../../../lib/api'
import { formatDate } from '../../../lib/dates'
import { useIsPhone } from '../../../lib/useMediaQuery'
import { card, heroGradient, thStyle, num, footNote } from '../KpiKit'
import { MONTHS, periodLabelOf, selectStyle, refreshBtnStyle, toolbarStyle, errorStyle } from '../accountingTable'
import { toggleIn } from '../tax/kpiSummary/shared'
import { MiniTabs, miniTabStyle } from '../../shared/SubTabs'
import ExpandChevron from '../../shared/ExpandChevron'
import ListTable, { ListText, ONE_LINE } from '../../shared/ListTable'
import { ClientNameLink, MemberNameLink, SpecialistNameLink } from '../../shared/personLinks'
import Tag from '../../shared/Tag'
import { AccountingTableSkeleton } from '../../shared/Skeleton'
import { btnOutline, btnSecondary, btnDanger, BTN_SMALL } from '../../shared/buttonStyles'
import { VIEWS, CO_LABEL, STATES, SECTIONS, buildStatement, inMonth, entriesTotal, sectionOfLine } from './plLines'
import { EntryModal, RemoveEntryModal, sectionCompanies } from './EntryModal'
import { FLASH_MS } from '../../../lib/flash'

// Company Accounts > Profit & Loss (2026-12-17, Portal Backlog #95): one company at a
// time (or both), the picked month beside the year to date, laid out as the accountant's
// spreadsheet. Every figure opens to who it is made of. The server decides what counts
// and when (utils/profit-loss.ts); this page only adds the entries up.

const PERIOD_KEY = 'adminCompanyAccountsPeriod'

// Money out is in brackets and red, money in is blue (the accountant's sheet).
const fmtMoney = v => {
  const n = Math.round(Number(v || 0) * 100) / 100
  const s = Math.abs(n).toLocaleString('en-US', { style: 'currency', currency: 'USD' })
  return n < 0 ? `(${s})` : s
}
const RED = '#c0392b'
const moneyColor = v => (v < 0 ? RED : 'var(--vfo-primary)')

function Money({ value, plain = false, style }) {
  if (!value) return <span style={{ color: plain ? 'inherit' : 'var(--vfo-faint)', ...style }}>{plain ? '$0.00' : '—'}</span>
  return <span style={{ color: plain ? 'inherit' : moneyColor(value), ...style }}>{fmtMoney(value)}</span>
}

function EntryName({ e }) {
  const style = { fontWeight: 600, ...ONE_LINE }
  if (e.clientId) return <ClientNameLink clientId={e.clientId} program={e.program || 1} style={style}>{e.name}</ClientNameLink>
  if (e.memberNumber) return <MemberNameLink memberNumber={e.memberNumber} style={style}>{e.name}</MemberNameLink>
  if (e.expertId) return <SpecialistNameLink expertId={e.expertId} style={style}>{e.name}</SpecialistNameLink>
  return <span style={style}>{e.name || '—'}</span>
}

// A hand entry's status names who typed it, so it is never read as a portal payment (Jake, 2026-12-18).
const stateOf = e => (e.hand ? { label: e.hand.by ? `Entered by ${e.hand.by}` : STATES.entered.label, color: STATES.entered.color } : STATES[e.state])

// What one figure is made of: the month's entries, or the year's so far.
function Entries({ row, month, year, showCompany, actions }) {
  const isPhone = useIsPhone()
  const [ytd, setYtd] = useState(false)
  const monthly = inMonth(row.entries, month)
  const wide = month < 0 || ytd || monthly.length === 0
  const shown = wide ? row.entries : monthly
  const list = useMemo(() => shown.map((e, i) => ({ ...e, id: i })).sort((a, b) => b.day.localeCompare(a.day)), [shown])
  const columns = [
    { key: 'day', label: 'Date', width: '92px', type: 'date', get: e => e.day, render: e => <ListText>{formatDate(e.day)}</ListText> },
    { key: 'name', label: 'Name', width: '1.3fr', get: e => e.name, render: e => <EntryName e={e} /> },
    { key: 'detail', label: 'For', width: '1.6fr', get: e => e.detail, render: e => <ListText style={ONE_LINE}>{e.detail}</ListText> },
    ...(showCompany ? [{ key: 'co', label: 'Company', width: '104px', get: e => CO_LABEL[e.co], render: e => <ListText>{CO_LABEL[e.co]}</ListText> }] : []),
    { key: 'state', label: 'Status', width: '170px', get: e => stateOf(e)?.label, render: e => (stateOf(e) ? <Tag color={stateOf(e).color}>{stateOf(e).label}</Tag> : null) },
    { key: 'amount', label: 'Amount', width: '128px', type: 'number', align: 'right', get: e => e.amount, render: e => <Money value={e.amount} style={{ fontWeight: 600 }} /> },
    // A hand entry is changed or removed where it shows.
    ...(list.some(e => e.hand) ? [{ key: 'act', label: '', width: '140px', align: 'right', stop: true, render: e => (e.hand ? (
      <span style={{ display: 'inline-flex', gap: '6px' }}>
        <button type="button" onClick={() => actions.onEdit(e)} style={{ ...btnSecondary, ...BTN_SMALL }}>Edit</button>
        <button type="button" onClick={() => actions.onRemove(e)} style={{ ...btnDanger, ...BTN_SMALL }}>Remove</button>
      </span>
    ) : null) }] : []),
  ]
  const monthLabel = month >= 0 ? `${MONTHS[month]} (${monthly.length})` : ''
  return (
    <div style={{ padding: isPhone ? '6px 10px 14px' : '6px 14px 16px 44px', background: 'var(--vfo-input)' }}>
      {month >= 0 && (
        <div style={{ display: 'flex', gap: '6px', margin: '4px 0 8px' }}>
          <button type="button" aria-pressed={!wide} disabled={monthly.length === 0} onClick={() => setYtd(false)}
            style={{ ...miniTabStyle(!wide), padding: '5px 12px', fontSize: '12px', opacity: monthly.length === 0 ? 0.5 : 1 }}>{monthLabel}</button>
          <button type="button" aria-pressed={wide} onClick={() => setYtd(true)}
            style={{ ...miniTabStyle(wide), padding: '5px 12px', fontSize: '12px' }}>{year} to date ({row.entries.length})</button>
        </div>
      )}
      <ListTable dense columns={columns} rows={list} rowKey={e => e.id} empty="Nothing for this period." minWidth="760px"
        style={{ fontVariantNumeric: 'tabular-nums' }}
        footer={{ day: 'Total', name: `${list.length} ${list.length === 1 ? 'entry' : 'entries'}`, amount: <Money value={entriesTotal(shown)} /> }} />
    </div>
  )
}

const cell = { padding: '9px 14px', fontSize: '13px', color: 'var(--vfo-ink)', borderBottom: '1px solid var(--vfo-border-soft)' }
const totalCell = { ...cell, fontWeight: 800, color: 'var(--vfo-heading)', background: 'var(--vfo-accent-tint)', borderTop: '2px solid #125ecc' }

function Statement({ statement, month, year, showCompany, open, onToggle, canAdd, onAdd, actions }) {
  const isPhone = useIsPhone()
  const colWidth = isPhone ? '108px' : '190px'
  const figurePad = isPhone ? { paddingLeft: '4px', paddingRight: '10px', fontSize: '12px' } : null
  const monthly = month >= 0
  const cols = monthly ? 3 : 2
  const figures = (f, style, plain = false) => (
    <>
      {monthly && <td style={{ ...style, ...num, ...figurePad }}><Money value={f.period} plain={plain} /></td>}
      <td style={{ ...style, ...num, ...figurePad }}><Money value={f.ytd} plain={plain} /></td>
    </>
  )
  const lineRow = (l) => {
    const has = l.entries.length > 0
    const isOpen = has && open.has(l.key)
    const rest = isOpen ? 'var(--vfo-accent-tint)' : 'transparent'
    return [
      <tr key={l.key} onClick={has ? () => onToggle(l.key) : undefined} title={has ? (isOpen ? 'Hide details' : `Show what this is made of (${l.entries.length})`) : undefined}
        onMouseEnter={has ? e => { e.currentTarget.style.background = 'var(--vfo-accent-tint)' } : undefined}
        onMouseLeave={has ? e => { e.currentTarget.style.background = rest } : undefined}
        style={{ background: rest, cursor: has ? 'pointer' : 'default', transition: 'background 120ms ease' }}>
        <td style={{ ...cell, padding: '3px 14px' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            {has ? <ExpandChevron open={isOpen} onToggle={() => onToggle(l.key)} /> : <span style={{ width: '28px', height: '28px', flexShrink: 0 }} />}
            {l.label}
          </span>
        </td>
        {figures(l.figure, cell)}
      </tr>,
      isOpen && <tr key={`${l.key}-open`}><td colSpan={cols} style={{ padding: 0, borderBottom: '1px solid var(--vfo-border-soft)' }}><Entries row={l} month={month} year={year} showCompany={showCompany} actions={actions} /></td></tr>,
    ]
  }
  return (
    <div style={{ ...card, overflow: 'hidden' }}>
      <div>
        <table style={{ width: '100%', tableLayout: 'fixed', borderCollapse: 'collapse', fontVariantNumeric: 'tabular-nums' }}>
          <colgroup><col />{monthly && <col style={{ width: colWidth }} />}<col style={{ width: colWidth }} /></colgroup>
          <thead>
            <tr>
              <th style={{ ...thStyle, padding: '10px 14px', textAlign: 'left' }}>Line</th>
              {monthly && <th style={{ ...thStyle, padding: '10px 14px', textAlign: 'right', ...figurePad, fontSize: '10.5px', whiteSpace: 'normal' }}>{MONTHS[month]} {year}</th>}
              <th style={{ ...thStyle, padding: '10px 14px', textAlign: 'right', ...figurePad, fontSize: '10.5px', whiteSpace: 'normal' }}>{monthly ? `${year} to date` : `${year}`}</th>
            </tr>
          </thead>
          <tbody>
            {statement.sections.map(s => [
              <tr key={`${s.key}-band`}>
                <td colSpan={cols} style={{ padding: canAdd(s.key) ? '6px 14px 6px 18px' : '10px 18px', background: heroGradient, color: '#ffffff', fontSize: '13px', fontWeight: 800, letterSpacing: '0.8px', textTransform: 'uppercase' }}>
                  <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                    {s.title}
                    {/* Money outside the portal goes in where it shows (Jake, 2026-12-18). */}
                    {canAdd(s.key) && (
                      <button type="button" onClick={() => onAdd(s.key)} title={`Add money made outside the portal to ${s.title}`}
                        style={{ ...btnOutline, ...BTN_SMALL, textTransform: 'none', letterSpacing: 0 }}>+ Add entry</button>
                    )}
                  </span>
                </td>
              </tr>,
              ...s.blocks.map(b => [
                b.title && (
                  <tr key={`${s.key}-${b.key}-title`}>
                    <td colSpan={cols} style={{ ...cell, padding: '12px 18px 6px', fontSize: '11px', fontWeight: 800, letterSpacing: '0.6px', textTransform: 'uppercase', color: 'var(--vfo-muted)' }}>{b.title}</td>
                  </tr>
                ),
                ...b.lines.map(lineRow),
                b.total && (
                  <tr key={`${s.key}-${b.key}-total`}>
                    <td style={{ ...cell, paddingLeft: '46px', fontWeight: 700, background: 'var(--vfo-tint)' }}>{b.total}</td>
                    {figures(b.figure, { ...cell, fontWeight: 700, background: 'var(--vfo-tint)' })}
                  </tr>
                ),
              ]),
              s.total && (
                <tr key={`${s.key}-total`}>
                  <td style={{ ...totalCell, paddingLeft: '18px' }}>{s.total}</td>
                  {figures(s.figure, totalCell)}
                </tr>
              ),
              <tr key={`${s.key}-gap`} aria-hidden="true"><td colSpan={cols} style={{ height: '12px', padding: 0, background: 'var(--vfo-page)' }} /></tr>,
            ])}
            <tr>
              <td style={{ padding: '15px 18px', background: '#002973', color: '#ffffff', fontSize: '14px', fontWeight: 800, letterSpacing: '0.6px', textTransform: 'uppercase' }}>Total activity net revenue</td>
              {figures(statement.net, { padding: '15px 14px', background: '#002973', color: '#ffffff', fontSize: '15px', fontWeight: 800 }, true)}
            </tr>
          </tbody>
        </table>
      </div>
      <div style={footNote}>
        <span>A payment counts in the month it was made, even while it is still clearing.</span>
        <span>Shares come off with their income, sent or not.</span>
        <span>Tax deposits and retainers count once they are approved.</span>
      </div>
    </div>
  )
}

function Headline({ statement, view, month, year }) {
  const figure = (label, value, sub) => (
    <div style={{ minWidth: '200px' }}>
      <div style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '0.6px', textTransform: 'uppercase', opacity: 0.7 }}>{label}</div>
      <div style={{ fontSize: '34px', fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1.1, marginTop: '6px', fontVariantNumeric: 'tabular-nums' }}>{fmtMoney(value)}</div>
      {sub && <div style={{ fontSize: '12px', fontWeight: 600, opacity: 0.78, marginTop: '4px', fontVariantNumeric: 'tabular-nums' }}>{sub}</div>}
    </div>
  )
  const split = k => (statement.perCompany.length > 1 ? statement.perCompany.map(c => `${CO_LABEL[c.co]} ${fmtMoney(c[k])}`).join(' · ') : null)
  return (
    <div style={{ borderRadius: '16px', padding: '22px 26px', background: heroGradient, boxShadow: '0 14px 34px rgba(0,41,115,0.22)', color: '#ffffff', display: 'flex', gap: '48px', flexWrap: 'wrap', marginBottom: '14px' }}>
      {month >= 0 && figure(`${view.label} net · ${periodLabelOf(year, month)}`, statement.net.period, split('period'))}
      {figure(`${view.label} net · ${year}${month >= 0 ? ' to date' : ''}`, statement.net.ytd, split('ytd'))}
    </div>
  )
}

// What the statement does not hold yet, so nobody reads the net as the final profit.
function NotYet({ year }) {
  return (
    <div style={{ ...card, padding: '14px 18px', marginTop: '14px', fontSize: '12.5px', lineHeight: 1.6, color: 'var(--vfo-muted)' }}>
      <strong style={{ color: 'var(--vfo-ink)' }}>Not in these figures yet:</strong> what Stripe charges us, money outside the portal that nobody has added
      with a section's Add entry, commissions, wages and overheads. Rebates and credit notes are left out until year end.
      {year === 2026 && <><br /><strong style={{ color: 'var(--vfo-ink)' }}>2026 is not complete:</strong> payments taken before they moved into the portal are missing.</>}
    </div>
  )
}

function storedPeriod() {
  try {
    const p = JSON.parse(sessionStorage.getItem(PERIOD_KEY) || 'null')
    if (p && Number.isInteger(p.year) && Number.isInteger(p.month)) return { view: 'ERT', ...p }
  } catch { /* none */ }
  const now = new Date()
  return { year: now.getFullYear(), month: now.getMonth(), view: 'ERT' }
}

export default function ProfitLossPanel() {
  // Kept for the session, so Back from a profile lands on the same figures.
  const [{ year, month, view }, setPicked] = useState(storedPeriod)
  const pick = change => setPicked(p => {
    const next = { ...p, ...change }
    try { sessionStorage.setItem(PERIOD_KEY, JSON.stringify(next)) } catch { /* private mode */ }
    return next
  })
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [reloadKey, setReloadKey] = useState(0)
  const [open, setOpen] = useState(() => new Set())
  // A section's Add button: { section } to add, { entry } to change; removing = the entry.
  const [editing, setEditing] = useState(null)
  const [removing, setRemoving] = useState(null)
  const [notice, setNotice] = useState('')
  // The green line after an add, change or removal goes by itself after 5 seconds (Jake, 2026-12-18).
  useEffect(() => {
    if (!notice) return undefined
    const t = setTimeout(() => setNotice(''), FLASH_MS)
    return () => clearTimeout(t)
  }, [notice])

  useEffect(() => {
    let live = true
    setLoading(true)
    setError('')
    callApi('company_accounts_pl_load', { year })
      .then(res => { if (!live) return; if (res?.error) setError(res.error); else setData(res) })
      .catch(e => { if (live) setError(e?.data?.error || e?.message || 'Unknown error') })
      .finally(() => { if (live) setLoading(false) })
    return () => { live = false }
  }, [year, reloadKey])

  const ready = data && data.year === year
  const statement = useMemo(() => (ready ? buildStatement(data.entries, view, month) : null), [ready, data, view, month])
  const current = VIEWS.find(v => v.key === view) || VIEWS[0]
  const years = data?.years || [year]
  const sectionByKey = key => SECTIONS.find(s => s.key === key) || null
  const canAdd = key => !!(ready && sectionByKey(key) && sectionCompanies(sectionByKey(key), current.co, data.entry_lines).length)
  const done = text => { setEditing(null); setRemoving(null); setNotice(text); setReloadKey(k => k + 1) }
  const actions = {
    onEdit: e => { setNotice(''); setEditing({ entry: e, section: sectionOfLine(e.line) }) },
    onRemove: e => { setNotice(''); setRemoving(e) },
  }

  return (
    <div>
      <div style={toolbarStyle}>
        <select style={selectStyle} value={year} aria-label="Year" onChange={e => pick({ year: Number(e.target.value) })}>
          {years.map(y => <option key={y} value={y}>{y}</option>)}
        </select>
        <select style={selectStyle} value={month} aria-label="Month" onChange={e => pick({ month: Number(e.target.value) })}>
          <option value={-1}>All months</option>
          {MONTHS.map((m, i) => <option key={m} value={i}>{m}</option>)}
        </select>
        <div style={{ flex: '1 1 auto' }} />
        <button type="button" onClick={() => setReloadKey(k => k + 1)} disabled={loading} style={{ ...refreshBtnStyle, opacity: loading ? 0.6 : 1 }}>Refresh</button>
      </div>

      {/* One company or both: mini-tabs, as "By specialist / By member" (HOUSE_STYLE §5). */}
      <MiniTabs tabs={VIEWS} active={view} onChange={key => pick({ view: key })} />

      {error ? (
        <div style={errorStyle}>Could not load the Profit &amp; Loss: {error}</div>
      ) : !statement ? (
        <AccountingTableSkeleton cols="1fr 190px 190px" rows={12} />
      ) : (
        <div style={{ opacity: loading ? 0.55 : 1, transition: 'opacity .15s' }}>
          <Headline statement={statement} view={current} month={month} year={year} />
          {notice && (
            <div style={{ fontSize: '12.5px', padding: '9px 12px', borderRadius: '8px', marginBottom: '12px', lineHeight: 1.5, color: '#166534', border: '1px solid #bbf7d0', background: '#f0fdf4' }}>{notice}</div>
          )}
          <Statement statement={statement} month={month} year={year} showCompany={view === 'ALL'} open={open} onToggle={k => setOpen(s => toggleIn(s, k))}
            canAdd={canAdd} onAdd={key => { setNotice(''); setEditing({ section: sectionByKey(key) }) }} actions={actions} />
          <NotYet year={year} />
        </div>
      )}
      {editing && ready && (
        <EntryModal section={editing.section} entry={editing.entry || null} viewCos={current.co} entryLines={data.entry_lines}
          limits={{ firstDay: data.entry_first_day, today: data.today, year }} onClose={() => setEditing(null)} onSaved={done} />
      )}
      {removing && <RemoveEntryModal entry={removing} onClose={() => setRemoving(null)} onRemoved={done} />}
    </div>
  )
}
