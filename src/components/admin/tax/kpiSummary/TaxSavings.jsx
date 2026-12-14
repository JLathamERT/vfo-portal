import { Fragment, useEffect, useState } from 'react'
import { fmtKpiMoney } from '../kpiFormat'
import ExpandChevron from '../../../shared/ExpandChevron'
import { useNavigate } from 'react-router-dom'
import { ClientNameLink, clientPagePath } from '../../../shared/personLinks'
import ListTable, { ListText, ONE_LINE } from '../../../shared/ListTable'
import Tag from '../../../shared/Tag'
import { LOW_N, RAG, fmtPct, card, cardTitle, heroGradient, thStyle, num, footNote } from './shared'

// Tax Savings (2026-12-14, Workbench card "Tax savings page"): each case's TPOM
// "What You Keep" figures, averaged per case. Headline (Success Formula's), one
// tile per tax team (Cumulative Summary's tile look), then the team → planner
// table, where a planner's Cases count opens their cases (Member Overview's
// pattern). Every figure is computed by tax_plan_kpi_summary_load
// (summary.savings, one block per "Cases that reached…" option).

export const REACHED_OPTIONS = [
  { key: 'all', label: 'All cases with a TPOM', phrase: 'have a TPOM' },
  { key: 'step3', label: 'Step 3: went to Step 3 (Pay)', phrase: 'reached Step 3' },
  { key: 'step4', label: 'Step 4: paid retainer at 3 and moved to 4 (G-tee refund offered)', phrase: 'reached Step 4' },
  { key: 'step5', label: 'Step 5: moved to education (No refund)', phrase: 'reached Step 5' },
  { key: 'step6', label: 'Step 6: moved to implementation', phrase: 'reached Step 6' },
]

const RED = RAG.red.text
const money = (v) => {
  if (v === null || v === undefined || !Number.isFinite(Number(v))) return '—'
  const r = Math.round(Number(v))
  return r < 0 ? `−${fmtKpiMoney(-r)}` : fmtKpiMoney(r)
}
const pct2 = (v) => (v === null || v === undefined || !Number.isFinite(Number(v)) ? '—' : `${Number(v).toFixed(2)}%`)
const risk = (v) => (v === null || v === undefined ? '—' : Number(v).toFixed(2))
const negStyle = (v) => (Number(v) < 0 ? { color: RED } : {})

function Headline({ m, option, excluded }) {
  const col = (i) => ({ minWidth: 0, ...(i > 0 ? { paddingLeft: '24px', borderLeft: '1px solid rgba(255,255,255,0.25)' } : {}) })
  const label = { fontSize: '11px', fontWeight: 800, letterSpacing: '1px', textTransform: 'uppercase', opacity: 0.75 }
  const big = { fontSize: '44px', fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1, marginTop: '10px', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }
  const sub = { fontSize: '12px', fontWeight: 600, opacity: 0.72, marginTop: '8px' }
  return (
    <div style={{ borderRadius: '16px', padding: '22px 26px', marginBottom: '12px', background: heroGradient, boxShadow: '0 14px 34px rgba(0,41,115,0.22)', color: '#ffffff' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '24px' }}>
        <div style={col(0)}>
          <div style={label}>Average Tax Benefit</div>
          <div style={big}>{money(m.avg_gross)}</div>
          <div style={sub}>per case · total {money(m.total_gross)}</div>
        </div>
        <div style={col(1)}>
          <div style={label}>Average Net Tax Benefit</div>
          <div style={big}>{money(m.avg_net)}</div>
          <div style={sub}>per case · total {money(m.total_net)}</div>
        </div>
        <div style={col(2)}>
          <div style={label}>Fee as % of Net Tax Benefit</div>
          <div style={big}>{fmtPct(m.fee_pct)}</div>
          <div style={sub}>avg fee {money(m.avg_fee)} · {money(m.total_fee)} ÷ {money(m.total_net)}</div>
        </div>
      </div>
      <div style={{ marginTop: '16px', paddingTop: '12px', borderTop: '1px solid rgba(255,255,255,0.2)', fontSize: '12px', fontWeight: 600, opacity: 0.72 }}>
        All {m.cases} cases that {option.phrase} · {excluded} {excluded === 1 ? 'case' : 'cases'} in the filter {excluded === 1 ? 'has' : 'have'} no TPOM figures · the same figures are shaded in the table below
      </div>
    </div>
  )
}

function TeamTile({ team, allAvg }) {
  const m = team.metrics
  const diff = allAvg ? ((m.avg_net - allAvg) / Math.abs(allAvg)) * 100 : null
  const tone = diff === null ? RAG.none : m.avg_net >= allAvg ? RAG.green : RAG.red
  const sign = diff === null ? '' : diff >= 0 ? '+' : '−'
  const line = { display: 'flex', justifyContent: 'space-between', gap: '8px', fontSize: '11.5px', lineHeight: '17px', whiteSpace: 'nowrap' }
  const val = { fontWeight: 700, color: 'var(--vfo-ink)', overflow: 'hidden', textOverflow: 'ellipsis' }
  return (
    <div style={{ ...card, borderRadius: '12px', borderTop: `3px solid ${tone.rail}`, padding: '12px 14px', minWidth: 0 }}>
      <div style={{ fontSize: '10.5px', fontWeight: 800, letterSpacing: '0.6px', textTransform: 'uppercase', color: 'var(--vfo-muted)', lineHeight: '14px', height: '14px' }}>Tax team · {m.cases} {m.cases === 1 ? 'case' : 'cases'}</div>
      <div title={team.team} style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--vfo-ink)', lineHeight: '16px', height: '16px', marginTop: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{team.team}</div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', height: '28px', marginTop: '8px', whiteSpace: 'nowrap', overflow: 'hidden' }}>
        <span style={{ fontSize: '28px', fontWeight: 800, color: Number(m.avg_net) < 0 ? RED : 'var(--vfo-heading)', lineHeight: '28px', fontVariantNumeric: 'tabular-nums' }}>{money(m.avg_net)}</span>
        <span style={{ fontSize: '11.5px', fontWeight: 600, color: 'var(--vfo-muted)', overflow: 'hidden', textOverflow: 'ellipsis' }}>avg net tax benefit</span>
      </div>
      <div style={{ height: '22px', marginTop: '6px' }}>
        <span style={{ display: 'inline-block', padding: '3px 8px', borderRadius: '999px', fontSize: '11.5px', fontWeight: 700, color: tone.text, background: tone.bg, whiteSpace: 'nowrap' }}>
          {diff === null ? '—' : `${sign}${Math.abs(diff).toFixed(1)}% vs all-teams avg`}
        </span>
      </div>
      <div style={{ borderTop: '1px solid var(--vfo-border-soft)', marginTop: '8px', paddingTop: '8px' }}>
        <div style={line}><span style={{ color: 'var(--vfo-faint)' }}>Avg tax benefit</span><span style={val}>{money(m.avg_gross)}</span></div>
        <div style={line}><span style={{ color: 'var(--vfo-faint)' }}>Avg planning fee</span><span style={val}>{money(m.avg_fee)}</span></div>
        <div style={line}><span style={{ color: 'var(--vfo-faint)' }}>Fee % of net</span><span style={val}>{fmtPct(m.fee_pct)}</span></div>
        <div style={line}><span style={{ color: 'var(--vfo-faint)' }}>Avg cash outlay</span><span style={val}>{money(m.avg_outlay)}</span></div>
        <div style={line}><span style={{ color: 'var(--vfo-faint)' }}>Avg risk mindset</span><span style={val}>{risk(m.avg_risk)}</span></div>
      </div>
    </div>
  )
}

// Table lines, as on the Success Formula table.
const GRID = '1px solid var(--vfo-border-strong)'
const hl = { background: 'var(--vfo-accent-tint)', fontSize: '14px', fontWeight: 800, color: 'var(--vfo-heading)' }
// Fixed column widths and headers that wrap, so the ten columns fit the 1200px KPI
// page without a sideways scroll. The name column takes what is left.
const COL_WIDTHS = [null, '74px', '96px', '96px', '96px', '116px', '76px', '92px', '86px', '80px']
const COLS = COL_WIDTHS.length

function Row({ name, m, kind, open, onToggle }) {
  const low = m.cases < LOW_N
  const sub = kind === 'team' || kind === 'all'
  const td = { padding: '8px 10px', borderTop: GRID, borderLeft: GRID, ...num }
  const lowColor = low ? { color: 'var(--vfo-faint)' } : {}
  const base = open ? 'var(--vfo-accent-tint)' : sub ? 'var(--vfo-tint)' : 'var(--vfo-card)'
  // A planner row opens its cases: the whole row is the target and lifts on hover
  // (Member Overview's opened rows), the ▼ beside the count shows the state.
  const clickable = onToggle && m.cases > 0
  const hover = clickable ? {
    onClick: onToggle,
    onMouseEnter: (e) => { e.currentTarget.style.background = 'var(--vfo-accent-tint)' },
    onMouseLeave: (e) => { e.currentTarget.style.background = base },
  } : {}
  return (
    <tr {...hover} title={clickable ? (open ? 'Hide cases' : `Show cases (${m.cases})`) : low ? `Low n: fewer than ${LOW_N} cases` : undefined}
      style={{ color: low ? 'var(--vfo-faint)' : 'var(--vfo-ink)', background: base, fontWeight: sub ? 700 : 400, cursor: clickable ? 'pointer' : undefined, transition: 'background 120ms ease' }}>
      <td title={name} style={{ padding: '8px 12px', borderTop: kind === 'all' ? '2px solid var(--vfo-border-mid)' : GRID, paddingLeft: kind === 'planner' ? '28px' : '14px', fontWeight: kind === 'planner' ? 600 : 800, color: low ? undefined : kind === 'planner' ? 'var(--vfo-ink)' : 'var(--vfo-heading)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{name}</td>
      <td style={td}>
        <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'flex-end', gap: '2px' }}>
          {m.cases}
          {clickable && <ExpandChevron open={open} style={{ width: '18px', height: '18px' }} />}
        </span>
      </td>
      <td style={td}>{money(m.avg_no_plan)}</td>
      <td style={td}>{money(m.avg_with_plan)}</td>
      <td style={td}>{money(m.avg_gross)}</td>
      <td style={{ ...td, ...hl, ...lowColor, ...negStyle(m.avg_net) }}>{money(m.avg_net)}</td>
      <td style={td}>{risk(m.avg_risk)}</td>
      <td style={td}>{money(m.avg_outlay)}</td>
      <td style={td}>{money(m.avg_fee)}</td>
      <td style={{ ...td, ...hl, ...lowColor, paddingRight: '14px' }}>{fmtPct(m.fee_pct)}</td>
    </tr>
  )
}

// A team's (or every team's, or an opened planner's) totals, straight under its
// averages row (Paxton 2026-12-14). Every case has all four Assess figures, so a column's total is its
// average × cases; the backend sends gross, net and fee totals directly. Risk and
// Fee % are ratios, so they have no total.
function TotalRow({ m, kind }) {
  const tot = (avg) => (avg === null || avg === undefined ? null : avg * m.cases)
  const td = { padding: '5px 10px', borderTop: '1px dashed var(--vfo-border-soft)', borderLeft: GRID, ...num, fontSize: '12px' }
  const hlTot = { background: 'var(--vfo-accent-tint)', fontWeight: 800, color: 'var(--vfo-heading)' }
  return (
    <tr style={{ background: 'var(--vfo-tint)', color: 'var(--vfo-muted)', fontWeight: 600 }}>
      <td style={{ padding: '5px 12px', paddingLeft: kind === 'planner' ? '28px' : '14px', borderTop: '1px dashed var(--vfo-border-soft)', fontSize: '11px', fontWeight: 800, letterSpacing: '0.5px', textTransform: 'uppercase', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
        {kind === 'all' ? 'All teams total' : kind === 'planner' ? 'Planner total' : 'Team total'}
      </td>
      <td style={td} />
      <td style={td}>{money(tot(m.avg_no_plan))}</td>
      <td style={td}>{money(tot(m.avg_with_plan))}</td>
      <td style={td}>{money(m.total_gross)}</td>
      <td style={{ ...td, ...hlTot, ...negStyle(m.total_net) }}>{money(m.total_net)}</td>
      <td style={td} />
      <td style={td}>{money(tot(m.avg_outlay))}</td>
      <td style={td}>{money(m.total_fee)}</td>
      <td style={{ ...td, ...hlTot, paddingRight: '14px' }} />
    </tr>
  )
}

// A planner's cases, opened under their row: the dense ListTable (Member Overview's
// opened rows). Headers sort; the client's NAME opens their profile and the ROW
// opens the tax plan (#632, Client Overview's rule).
function PlannerCases({ cases }) {
  const navigate = useNavigate()
  const n = (get) => ({ type: 'number', align: 'right', get })
  const columns = [
    { key: 'client', label: 'Client', width: '1.7fr', get: (c) => c.client_name, render: (c) => (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
        <ClientNameLink clientId={c.client_id} program={c.program_id || 4} style={{ fontWeight: 600, ...ONE_LINE }}>{c.client_name || '—'}</ClientNameLink>
        {c.two_year && <Tag color="#5b6b8c">2-yr</Tag>}
      </span>
    ) },
    { key: 'no_plan', label: 'Tax No Plan', width: '1fr', ...n((c) => c.figures.no_plan), render: (c) => money(c.figures.no_plan) },
    { key: 'with_plan', label: 'Tax With Plan', width: '1fr', ...n((c) => c.figures.with_plan), render: (c) => money(c.figures.with_plan) },
    { key: 'gross', label: 'Tax Benefit', width: '1fr', ...n((c) => c.figures.gross), render: (c) => money(c.figures.gross) },
    { key: 'net', label: 'Net Benefit', width: '1fr', ...n((c) => c.figures.net), render: (c) => <b style={{ fontWeight: 700, color: Number(c.figures.net) < 0 ? RED : 'var(--vfo-heading)' }}>{money(c.figures.net)}</b> },
    { key: 'risk', label: 'Risk', width: '0.6fr', ...n((c) => c.figures.risk), render: (c) => <ListText>{c.figures.risk}</ListText> },
    { key: 'outlay', label: 'Cash Outlay', width: '1fr', ...n((c) => c.figures.outlay), render: (c) => money(c.figures.outlay) },
    { key: 'fee', label: 'Fee', width: '0.9fr', ...n((c) => c.figures.fee), render: (c) => money(c.figures.fee) },
    { key: 'fee_pct', label: 'Fee % Net', width: '0.8fr', ...n((c) => c.figures.fee_pct), render: (c) => pct2(c.figures.fee_pct) },
  ]
  const openPlan = (c) => navigate(clientPagePath(c.client_id, { program: c.program_id || 4, tab: 'tax', plan: c.plan_id }))
  return (
    <ListTable dense columns={columns} rows={cases} rowKey={(c) => c.plan_id} onRowClick={openPlan}
      style={{ fontVariantNumeric: 'tabular-nums' }} />
  )
}

export default function TaxSavings({ data, reached }) {
  const s = data.summary.savings?.[reached]
  const option = REACHED_OPTIONS.find((o) => o.key === reached) || REACHED_OPTIONS[0]
  const [open, setOpen] = useState(() => new Set())
  // A Refresh, a filter change or another option starts with every planner closed.
  useEffect(() => { setOpen(new Set()) }, [data, reached])
  if (!s) return null

  const toggle = (key) => setOpen((prev) => {
    const next = new Set(prev)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    return next
  })
  const hlHead = { background: 'var(--vfo-accent-tint)', color: 'var(--vfo-accent-text)' }
  const th = { ...thStyle, padding: '8px 10px', borderLeft: GRID, borderBottom: '2px solid var(--vfo-border-mid)', textAlign: 'right', whiteSpace: 'normal', lineHeight: '14px', verticalAlign: 'bottom' }
  const allAvg = s.headline.avg_net

  return (
    <div>
      <Headline m={s.headline} option={option} excluded={s.excluded_no_tpom} />
      <div style={{ background: 'var(--vfo-tint)', border: '1px solid var(--vfo-border-soft)', borderRadius: '12px', padding: '10px 14px', fontSize: '12.5px', color: 'var(--vfo-muted)', marginBottom: '12px', lineHeight: 1.5 }}>
        Figures are each plan's TPOM <b style={{ color: 'var(--vfo-ink)' }}>What You Keep</b> numbers from its Assess form. <b style={{ color: 'var(--vfo-ink)' }}>Net tax benefit</b> = total tax benefit − cash outlay − planning fee (the TPOM fee). <b style={{ color: 'var(--vfo-ink)' }}>Fee % of net</b> = total fees ÷ total net, over cases with a positive net. Two-year plans add Year 1 and Year 2, with the fee counted once. Rows with fewer than {LOW_N} cases are greyed out.
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '10px' }}>
        {s.teams.map((t) => <TeamTile key={t.team} team={t} allAvg={allAvg} />)}
      </div>
      <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', marginTop: '8px', marginBottom: '12px', fontSize: '11.5px', color: 'var(--vfo-muted)' }}>
        <span><span style={{ display: 'inline-block', width: '8px', height: '8px', borderRadius: '50%', background: RAG.green.rail, marginRight: '5px' }} />Avg net at or above the all-teams average</span>
        <span><span style={{ display: 'inline-block', width: '8px', height: '8px', borderRadius: '50%', background: RAG.red.rail, marginRight: '5px' }} />below it</span>
        <span style={{ color: 'var(--vfo-faint)' }}>All-teams average net tax benefit: {money(allAvg)}</span>
      </div>

      <div style={{ ...card, overflow: 'hidden' }}>
        <div style={{ ...cardTitle, padding: '11px 16px', borderBottom: '1px solid var(--vfo-border-soft)' }}>By tax team and planner · average per case, with team totals</div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px', tableLayout: 'fixed' }}>
            <colgroup>
              {COL_WIDTHS.map((w, i) => <col key={i} style={w ? { width: w } : undefined} />)}
            </colgroup>
            <thead>
              <tr>
                <th style={{ ...th, borderLeft: 'none', textAlign: 'left', padding: '8px 14px' }}>Team · Planner</th>
                <th style={th}>Cases</th>
                <th style={th}>Total Tax No Plan</th>
                <th style={th}>Tax With Plan</th>
                <th style={th}>Total Tax Benefit</th>
                <th style={{ ...th, ...hlHead }}>Net Tax Benefit</th>
                <th style={th} title="Average 1-5 risk grade, over cases with a grade">Tax Risk Mindset</th>
                <th style={th}>Cash Outlay</th>
                <th style={th}>Planning Fee</th>
                <th style={{ ...th, ...hlHead, paddingRight: '14px' }}>Fee % of Net</th>
              </tr>
            </thead>
            <tbody>
              {s.teams.map((t) => (
                <Fragment key={t.team}>
                  <Row name={t.team} m={t.metrics} kind="team" />
                  <TotalRow m={t.metrics} kind="team" />
                  {t.planners.map((pl) => {
                    const key = `${t.team}|${pl.planner_id ?? 'none'}`
                    const isOpen = open.has(key)
                    return (
                      <Fragment key={key}>
                        <Row name={pl.planner_name} m={pl.metrics} kind="planner" open={isOpen} onToggle={() => toggle(key)} />
                        {isOpen && <TotalRow m={pl.metrics} kind="planner" />}
                        {isOpen && (
                          <tr>
                            <td colSpan={COLS} style={{ padding: '8px 14px 14px 28px', background: 'var(--vfo-input)', borderTop: GRID }}>
                              <PlannerCases cases={pl.cases} />
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    )
                  })}
                </Fragment>
              ))}
              <Row name="All tax teams" m={s.headline} kind="all" />
              <TotalRow m={s.headline} kind="all" />
            </tbody>
          </table>
        </div>
        <div style={footNote}>
          <span>Every dollar column is an average per case, except the total rows, which add up the cases (a planner's shows when their row is open); rows are sorted by average net tax benefit, highest first.</span>
          <span>Risk mindset averages the cases with a graded risk profile.</span>
          <span>The planning fee is the TPOM fee; later fee changes are not included.</span>
        </div>
      </div>
    </div>
  )
}
