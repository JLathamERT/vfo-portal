import { useEffect, useMemo, useState } from 'react'
import Modal from '../shared/Modal'
import { btnPrimary, btnSecondary, btnOutline, BTN_SMALL, btnState } from '../shared/buttonStyles'
import { formatDateTime } from '../../lib/dates'
import { callApi } from '../../lib/api'
import { AccountingTableSkeleton } from '../shared/Skeleton'
import ExpandChevron from '../shared/ExpandChevron'
import { MemberNameLink } from '../shared/personLinks'
import { IS_STAGING } from '../../lib/environment'
import { money } from './specialistRevenueShared'
import { buildStatements, MONTHS } from './statementsShared'
import { statementHtml, statementSubject } from './statementHtml'
import { emptyRowStyle, errorStyle, headerRowStyle, refreshBtnStyle, rowStyle, selectStyle, tableStyle, totalsLabelStyle, totalsRowStyle, totalsSubStyle } from './accountingTable'

// Accounting → Statements (Portal 2027 piece 4, plan docs/plans/portal-2027/README.md):
// every member's revenue statement for a month, for each member with any activity that
// year, to look over before anything is sent. Open a row to see the statement exactly
// as it will be emailed. Nothing sends by itself: Send (one statement, inside its row)
// and Send all not yet sent (the month) are clicks, each confirmed first. Live: To the
// member, with the template's Cc and Bcc. Test site: the email guard sends it to whoever clicked, only.
// member_statement_sends remembers what went, so a member is not sent the same month
// twice by accident (Send again is its own deliberate click).
//
// Statements start with January 2027 on live (the first goes out early February); the
// test site also offers 2026, to have data to look at.

const FIRST_YEAR = IS_STAGING ? 2026 : 2027
const GRID = '1.6fr 130px 130px 130px 140px 120px'

export default function StatementsPanel() {
  if (!IS_STAGING && new Date().getFullYear() < 2027) {
    return (
      <Shell>
        <div style={tableStyle}><div style={emptyRowStyle}>Statements start with January 2027.</div></div>
      </Shell>
    )
  }
  return <Statements />
}

function Shell({ children }) {
  return (
    <div style={{ padding: '24px', maxWidth: '1100px', margin: '0 auto', fontFamily: 'Inter, sans-serif' }}>
      <div style={{ marginBottom: '18px' }}>
        <p style={{ fontSize: '12px', color: '#0a85e8', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '2px', margin: '0 0 6px' }}>Accounting</p>
        <h2 style={{ fontSize: '24px', fontWeight: 800, color: 'var(--vfo-heading)', margin: 0 }}>Statements</h2>
      </div>
      {children}
    </div>
  )
}

function Statements() {
  const now = new Date()
  // Default: last month, the one whose statements go out now.
  const last = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  const startYear = Math.max(last.getFullYear(), FIRST_YEAR)
  const lastYear = Math.max(now.getFullYear(), FIRST_YEAR)
  const years = Array.from({ length: lastYear - FIRST_YEAR + 1 }, (_, i) => lastYear - i)
  const [year, setYear] = useState(startYear)
  const [month, setMonth] = useState(last.getFullYear() === startYear ? last.getMonth() : 0)
  const [loads, setLoads] = useState(null)
  const [extra, setExtra] = useState({})   // year -> member_statements_load
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [open, setOpen] = useState(null)
  const [sends, setSends] = useState({})      // member -> send log row, for this month
  const [sendAll, setSendAll] = useState(null) // null | 'confirm' | { done, total, failed }

  async function load() {
    setLoading(true); setError('')
    try {
      const [spec, hol, tax, st] = await Promise.all([
        callApi('specialist_revenue_load'), callApi('holistic_planning_load'), callApi('tax_planning_load'),
        callApi('member_statements_load', { year }),
      ])
      const err = spec?.error || hol?.error || tax?.error || st?.error
      if (err) { setError(err); return }
      setLoads({ requests: spec.requests || [], holistic: hol.rows || [], tax: tax.rows || [] })
      setExtra(e => ({ ...e, [year]: st }))
    } catch (e) {
      setError(e?.message || 'Failed to load')
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { load() }, [])
  // Another year needs its own introduction payments.
  useEffect(() => {
    if (!loads || extra[year]) return
    callApi('member_statements_load', { year }).then(st => {
      if (st?.error) setError(st.error); else setExtra(e => ({ ...e, [year]: st }))
    }).catch(e => setError(e?.message || 'Failed to load'))
  }, [year, loads])

  const statements = useMemo(() => {
    const st = extra[year]
    if (!loads || !st) return []
    return buildStatements({ ...loads, members: st.members || [], introductions: st.introductions || [], year, month, includeSandbox: IS_STAGING })
  }, [loads, extra, year, month])

  // The month's send log.
  async function loadSends() {
    try {
      const res = await callApi('member_statement_sends_load', { year, month: month + 1 })
      if (!res?.error) setSends(Object.fromEntries((res.sends || []).map(r => [r.member_number, r])))
    } catch { /* the Sent column stays empty; Send still refuses a duplicate */ }
  }
  useEffect(() => { setSends({}); loadSends() }, [year, month])

  async function sendOne(st, resend = false) {
    const res = await callApi('member_statement_send', { member_number: st.member, year, month: month + 1, html: statementHtml(st), resend })
    if (res?.error) throw new Error(res.error)
    setSends(s => ({ ...s, [st.member]: { member_number: st.member, status: res.status, sent_to: res.sent_to, sent_at: res.sent_at, send_count: res.send_count } }))
    return res
  }
  const unsent = statements.filter(st => sends[st.member]?.status !== 'sent')
  async function runSendAll() {
    const list = unsent.slice()
    let done = 0, failed = 0
    setSendAll({ done, total: list.length, failed })
    for (const st of list) {
      try { await sendOne(st) } catch { failed++ }
      done++
      setSendAll({ done, total: list.length, failed })
    }
  }

  const total = k => statements.reduce((s, x) => s + (k === 'month' ? x.monthShare : x.summary[k]), 0)
  const right = { textAlign: 'right' }
  const dim = v => (v ? null : { color: '#c7d0de' })
  const show = v => (v ? money(v) : '—')

  return (
    <Shell>
      <div style={{ display: 'flex', gap: '12px', alignItems: 'center', marginBottom: '18px', flexWrap: 'wrap' }}>
        <select style={selectStyle} value={year} onChange={e => { setYear(Number(e.target.value)); setOpen(null) }}>
          {years.map(y => <option key={y} value={y}>{y}</option>)}
        </select>
        <select style={selectStyle} value={month} onChange={e => { setMonth(Number(e.target.value)); setOpen(null) }}>
          {MONTHS.map((m, i) => <option key={m} value={i}>{m}</option>)}
        </select>
        <button onClick={load} style={refreshBtnStyle}>Refresh</button>
        <button onClick={() => setSendAll('confirm')} disabled={loading || !unsent.length || (sendAll && sendAll !== 'confirm' && sendAll.done < sendAll.total)} style={btnState(btnPrimary, loading || !unsent.length)}>
          Send all not yet sent ({unsent.length})
        </button>
        {IS_STAGING && <span style={{ fontSize: '12px', color: 'var(--vfo-muted)' }}>Test site: every statement is emailed to you only.</span>}
        {sendAll && sendAll !== 'confirm' && (
          <span style={{ fontSize: '12px', color: sendAll.failed ? '#e74c3c' : 'var(--vfo-muted)' }}>
            {sendAll.done < sendAll.total ? `Sending ${sendAll.done + 1} of ${sendAll.total}…` : `Sent ${sendAll.total - sendAll.failed} of ${sendAll.total}${sendAll.failed ? ` · ${sendAll.failed} failed: open them to see why` : ''}`}
          </span>
        )}
      </div>
      {loading && <AccountingTableSkeleton cols={GRID} />}
      {error && <div style={errorStyle}>{error}</div>}
      {!loading && !error && (
        <div style={tableStyle}>
          <div style={{ ...headerRowStyle, gridTemplateColumns: GRID }}>
            <span>Member</span><span style={right}>{MONTHS[month]} share</span><span style={right}>Year to date share</span>
            <span style={right}>Accreditation rebate</span><span style={right}>Accreditation credit note</span><span style={right}>Sent</span>
          </div>
          <div style={{ ...totalsRowStyle, gridTemplateColumns: GRID }}>
            <span style={totalsLabelStyle}>Totals<span style={totalsSubStyle}>{MONTHS[month]} {year} · {statements.length} statement{statements.length === 1 ? '' : 's'}</span></span>
            <span style={right}>{show(total('month'))}</span><span style={right}>{show(total('memberShare'))}</span>
            <span style={right}>{show(total('rebate'))}</span><span style={right}>{show(total('creditNote'))}</span>
            <span style={right}>{statements.length - unsent.length} of {statements.length}</span>
          </div>
          {statements.length === 0 && <div style={emptyRowStyle}>No member has any activity in {year} up to {MONTHS[month]}.</div>}
          {statements.map(st => (
            <div key={st.member}>
              <div onClick={() => setOpen(o => (o === st.member ? null : st.member))} style={{ ...rowStyle, gridTemplateColumns: GRID, cursor: 'pointer' }}>
                <span style={{ fontWeight: 600, minWidth: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <ExpandChevron open={open === st.member} style={{ margin: '-6px -4px -6px -8px' }} />
                  <span style={{ minWidth: 0 }}>
                    <MemberNameLink memberNumber={st.member}>{st.name}</MemberNameLink>
                    <span style={{ color: 'var(--vfo-faint)', fontWeight: 400 }}> · {st.member}{st.isMoneyMapping ? ' · Money Mapping' : ''}</span>
                  </span>
                </span>
                <span style={{ ...right, ...dim(st.monthShare) }}>{show(st.monthShare)}</span>
                <span style={{ ...right, ...dim(st.summary.memberShare) }}>{show(st.summary.memberShare)}</span>
                <span style={{ ...right, ...dim(st.summary.rebate) }}>{show(st.summary.rebate)}</span>
                <span style={{ ...right, ...dim(st.summary.creditNote) }}>{show(st.summary.creditNote)}</span>
                <SentCell row={sends[st.member]} />
              </div>
              {open === st.member && <StatementPreview st={st} sent={sends[st.member]} onSend={resend => sendOne(st, resend)} />}
            </div>
          ))}
        </div>
      )}
      {sendAll === 'confirm' && (
        <Modal title={`Send ${unsent.length} statement${unsent.length === 1 ? '' : 's'}?`} onClose={() => setSendAll(null)}>
          <p style={{ fontSize: '13px', color: 'var(--vfo-ink-2)', lineHeight: 1.6, margin: '0 0 16px' }}>
            Every {MONTHS[month]} {year} statement not yet sent goes out now, each to its member, with the statement email's Cc and Bcc.
            {IS_STAGING ? ' On the test site they all come to you, and nobody else.' : ''} Statements already sent are skipped.
          </p>
          <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
            <button onClick={() => setSendAll(null)} style={btnSecondary}>Cancel</button>
            <button onClick={runSendAll} style={btnPrimary}>Send {unsent.length}</button>
          </div>
        </Modal>
      )}
    </Shell>
  )
}

function SentCell({ row }) {
  const base = { textAlign: 'right', fontSize: '12px' }
  if (!row) return <span style={{ ...base, color: '#c7d0de' }}>—</span>
  if (row.status === 'failed') return <span style={{ ...base, color: '#e74c3c', fontWeight: 600 }}>Failed</span>
  if (row.status === 'draft') return <span style={{ ...base, color: '#e06717' }}>In Drafts</span>
  return <span style={{ ...base, color: '#1b9254', fontWeight: 600 }}>Sent<span style={{ display: 'block', fontWeight: 400, color: 'var(--vfo-faint)', fontSize: '10.5px' }}>{formatDateTime(row.sent_at)}</span></span>
}

// The statement exactly as it would be emailed, in a sealed frame so its own styles
// stay its own.
function StatementPreview({ st, sent, onSend }) {
  const html = useMemo(() => statementHtml(st), [st])
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const already = sent?.status === 'sent'
  async function go() {
    setBusy(true); setError('')
    try { await onSend(already); setConfirm(false) } catch (e) { setError(e?.message || 'Not sent') } finally { setBusy(false) }
  }
  return (
    <div style={{ background: 'var(--vfo-input)', borderTop: '1px solid var(--vfo-border-soft)', padding: '14px 18px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '8px', flexWrap: 'wrap' }}>
        <span style={{ fontSize: '12px', color: 'var(--vfo-muted)' }}>Subject: <strong>{statementSubject(st)}</strong></span>
        <button onClick={() => setConfirm(true)} style={{ ...(already ? btnOutline : btnPrimary), ...BTN_SMALL }}>{already ? 'Send again' : 'Send statement'}</button>
        {sent && <span style={{ fontSize: '12px', color: 'var(--vfo-muted)' }}>{sent.status === 'sent' ? `Sent ${formatDateTime(sent.sent_at)} to ${sent.sent_to}${sent.send_count > 1 ? ` (${sent.send_count} times)` : ''}` : sent.status === 'draft' ? 'Left in Gmail Drafts (the template is set to Draft)' : `Not sent: ${sent.error || 'Gmail refused it'}`}</span>}
      </div>
      {confirm && (
        <Modal title={already ? 'Send this statement again?' : 'Send this statement?'} onClose={() => !busy && setConfirm(false)}>
          <p style={{ fontSize: '13px', color: 'var(--vfo-ink-2)', lineHeight: 1.6, margin: '0 0 12px' }}>
            {st.monthName} {st.year} statement for {st.name}, to their email, with the statement email's Cc and Bcc.{IS_STAGING ? ' On the test site it comes to you, and nobody else.' : ''}
            {already ? ' It was already sent once.' : ''}
          </p>
          {error && <div style={{ color: '#e74c3c', fontSize: '12px', marginBottom: '10px' }}>{error}</div>}
          <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
            <button onClick={() => setConfirm(false)} disabled={busy} style={btnState(btnSecondary, busy)}>Cancel</button>
            <button onClick={go} disabled={busy} style={btnState(btnPrimary, busy)}>{busy ? 'Sending…' : 'Send'}</button>
          </div>
        </Modal>
      )}
      <iframe title={`Statement ${st.member}`} srcDoc={html} sandbox="" style={{ width: '100%', height: '760px', border: '1px solid var(--vfo-border-soft)', borderRadius: '10px', background: '#fff' }} />
    </div>
  )
}
