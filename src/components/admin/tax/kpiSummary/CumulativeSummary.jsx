import { Fragment, useEffect, useState } from 'react'
import ExpandChevron from '../../../shared/ExpandChevron'
import { btnSecondary, BTN_SMALL } from '../../../shared/buttonStyles'
import {
  PASS_GREEN_FROM, PASS_AMBER_FROM, RAG, ragFor, fmtPct, fmtDays, StatusDot,
  card, cardTitle, thStyle, num, footNote, toggleProps, toggleIn,
} from './shared'
import CaseList, { COLS, avgN, totalLabel, useCasesFor } from './CaseList'

// Cumulative Summary: the six step tiles, the average-days timeline, then one
// status table (a section per step). Compare teams repeats Count · % per team.
// A status row, a team's Count cell or a step tile opens the cases behind it
// (2026-12-14): a row's or cell's list under the row, a tile's in a card under
// the tiles, one tile at a time.

const BAR_BLUES = ['#002973', '#0a3f9e', '#125ecc', '#0a85e8', '#4a7fd4', '#7aa3e0']
const SEG_MIN = '78px'
// Table lines: a full grid inside each step, a heavier rule between steps.
const GRID = '1px solid var(--vfo-border-strong)'
const STEP_RULE = '2px solid var(--vfo-border-mid)'

// What the n beside each Avg counts: the legend line and every n= hover.
const N_HINT = 'n = cases used in the Avg: passed cases created on or after 12 Aug 2026 (not migrated) whose deposit is paid or not required. Older, migrated and awaiting-deposit cases still count in totals and % passed.'

// What each tile's big number counts (the step total, which carries into the next step).
const PASS_HINT = {
  1: 'Submitted',
  2: 'Completed – Yes',
  3: 'Yes – Paid, Yes – Payment Pending, Yes – Agreement Pending',
  4: 'Yes – Move to 5, Yes – Payment Pending',
  5: 'Yes – Paid, Yes – Payment Pending',
  6: 'Completed',
}

// Why a case is not in a step's Avg (the server's avg_reason), for the hover.
const REASON_HINT = {
  'No day counts': 'Created before 12 Aug 2026, migrated, or deposit not paid: the plan has no day counts',
  'Not passed': 'Did not pass this step',
  'Not finished': 'In the step total, but the step is not finished (payment or agreement pending)',
  'No day count': 'No day count for this step (a missing or out-of-order date)',
}

// The list columns for step n. `steps` is indexed 0-5 for Steps 1-6.
function stepColumns(n) {
  const st = (c) => c.steps[n - 1]
  return [
    COLS.client, COLS.team, COLS.planner, COLS.created,
    { key: 'status', label: `Step ${n} status`, width: '1.3fr', get: (c) => st(c).status, render: (c) => (
      <span title={st(c).status} style={{ display: 'flex', alignItems: 'center', fontSize: '12px', minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden' }}><StatusDot status={st(c).bucket} /><span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{st(c).status}</span></span>
    ) },
    COLS.days('days', `Step ${n} days`, (c) => st(c).days),
    { key: 'counted', label: 'Counted in Avg', width: '1.1fr', get: (c) => (st(c).counted_in_avg ? 'Yes' : `No · ${st(c).avg_reason}`), render: (c) => (
      st(c).counted_in_avg
        ? <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--vfo-success-text)' }}>Yes</span>
        : <span title={REASON_HINT[st(c).avg_reason]} style={{ fontSize: '12px', color: 'var(--vfo-muted)', whiteSpace: 'nowrap' }}>No · {st(c).avg_reason}</span>
    ) },
    COLS.days('cum', 'Cumulative days', (c) => st(c).cum_days),
  ]
}

// The cases behind one figure of step n, with the server's Avg / Cumulative for them.
function StepCases({ cases, n, planIds, avg, cum }) {
  const rows = useCasesFor(cases, planIds)
  const footer = { client: totalLabel(rows.length), days: `Avg ${avgN(avg)}`, cum: `Avg ${fmtDays(cum?.avg)}` }
  return <CaseList cases={rows} columns={stepColumns(n)} footer={footer} />
}

function StepTile({ step, open, onToggle }) {
  const rag = RAG[ragFor(step.denom > 0 ? step.pass_pct : null)]
  const passLabel = step.number === 1 ? 'of cases' : 'passed'
  const line = { display: 'flex', justifyContent: 'space-between', gap: '8px', fontSize: '11.5px', lineHeight: '17px', whiteSpace: 'nowrap' }
  const t = toggleProps({ count: step.total, open, onToggle, base: 'var(--vfo-card)' })
  return (
    <div {...t} role={t.onClick ? 'button' : undefined} aria-expanded={t.onClick ? open : undefined}
      style={{ ...card, borderRadius: '12px', borderTop: `3px solid ${rag.rail}`, padding: '12px 14px', minWidth: 0, ...t.style, outline: open ? '2px solid var(--vfo-primary)' : 'none', outlineOffset: '-1px' }}>
      <div style={{ fontSize: '10.5px', fontWeight: 800, letterSpacing: '0.6px', textTransform: 'uppercase', color: 'var(--vfo-muted)', lineHeight: '14px', height: '14px' }}>Step {step.number}</div>
      <div title={step.name} style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--vfo-ink)', lineHeight: '16px', height: '16px', marginTop: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{step.name}</div>
      {/* The label wraps to a second line beside a wide number instead of being cut off. */}
      <div title={`Cases counted: ${PASS_HINT[step.number]}`} style={{ display: 'flex', alignItems: 'flex-end', gap: '6px', height: '28px', marginTop: '8px', overflow: 'hidden' }}>
        <span style={{ fontSize: '28px', fontWeight: 800, color: 'var(--vfo-heading)', lineHeight: '28px', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{step.total}</span>
        <span style={{ fontSize: '11.5px', fontWeight: 600, color: 'var(--vfo-muted)', lineHeight: '13px', paddingBottom: '3px' }}>{step.number === 1 ? 'cases submitted' : 'cases passed'}</span>
        {t.onClick && <ExpandChevron open={open} style={{ width: '16px', height: '16px', marginLeft: 'auto' }} />}
      </div>
      <div style={{ height: '22px', marginTop: '6px' }}>
        <span style={{ display: 'inline-block', padding: '3px 8px', borderRadius: '999px', fontSize: '11.5px', fontWeight: 700, color: rag.text, background: rag.bg, whiteSpace: 'nowrap' }}>
          {step.denom > 0 ? `${fmtPct(step.pass_pct)} ${passLabel}` : '—'}
        </span>
      </div>
      <div style={{ borderTop: '1px solid var(--vfo-border-soft)', marginTop: '8px', paddingTop: '8px' }}>
        <div style={line}><span style={{ color: 'var(--vfo-faint)' }}>Avg</span><span title={N_HINT} style={{ fontWeight: 700, color: 'var(--vfo-ink)', overflow: 'hidden', textOverflow: 'ellipsis' }}>{step.avg_days.n > 0 ? `${fmtDays(step.avg_days.avg)} · n=${step.avg_days.n}` : '—'}</span></div>
        <div style={line}><span style={{ color: 'var(--vfo-faint)' }}>Cum.</span><span style={{ fontWeight: 700, color: 'var(--vfo-ink)' }}>{fmtDays(step.avg_cum_days.avg)}</span></div>
        <div style={line}><span style={{ color: 'var(--vfo-faint)' }}>Cum. %</span><span style={{ fontWeight: 700, color: 'var(--vfo-ink)' }}>{fmtPct(step.pct_step2)}</span></div>
      </div>
    </div>
  )
}

function Timeline({ steps }) {
  const parts = steps.map((s) => ({ n: s.number, name: s.name, d: s.avg_days.avg }))
  const total = parts.reduce((a, p) => a + (p.d || 0), 0)
  return (
    <div style={{ ...card, padding: '14px 18px', marginTop: '12px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
        <span style={cardTitle}>Average days per step</span>
        <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--vfo-muted)' }}>{total > 0 ? `${total.toFixed(1)} d plan start → implementation` : 'No finished steps with day counts yet'}</span>
      </div>
      {total > 0 && (
        <>
          {/* Widths follow the days, but every step keeps room for its own label
              (SEG_MIN), so a short step still shows its days. */}
          <div style={{ display: 'flex', height: '26px', borderRadius: '8px', overflow: 'hidden', marginTop: '10px', gap: '2px' }}>
            {parts.map((p, i) => p.d > 0 && (
              <div key={p.n} title={`Step ${p.n} ${p.name}: ${p.d.toFixed(1)} days`} style={{ flex: `${p.d} 1 0`, minWidth: SEG_MIN, background: BAR_BLUES[i], color: '#ffffff', fontSize: '11px', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                {p.d.toFixed(1)} d
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', marginTop: '6px', gap: '2px', fontSize: '11px', color: 'var(--vfo-muted)' }}>
            {parts.map((p) => p.d > 0 && (
              <div key={p.n} title={`Step ${p.n} ${p.name}`} style={{ flex: `${p.d} 1 0`, minWidth: SEG_MIN, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>Step {p.n} · {p.name}</div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

const chip = { padding: '4px 10px', borderRadius: '8px', background: 'var(--vfo-tint)', color: 'var(--vfo-muted)', fontSize: '12px', fontWeight: 600, whiteSpace: 'nowrap' }
const chipB = { fontWeight: 800, color: 'var(--vfo-ink)' }

export default function CumulativeSummary({ data, compare }) {
  const all = data.summary.cumulative.all
  const teams = compare ? data.summary.cumulative.by_team : []
  const columns = [{ key: 'All', label: 'All', cum: all }, ...teams.map((t) => ({ key: t.team, label: t.team, cum: t }))]
  const span = 2 + columns.length
  const strat = all.steps[5]?.strategies || {}
  const cellBase = { padding: '6px 12px', borderLeft: GRID, borderTop: GRID, ...num }
  // Open lists: `${step}|${status}|${column}` in the table, one step for the tiles.
  const [open, setOpen] = useState(() => new Set())
  const [tile, setTile] = useState(null)
  // A Refresh or a filter change (new data), or Compare teams, closes every list.
  useEffect(() => { setOpen(new Set()); setTile(null) }, [data, compare])
  const toggle = (key) => setOpen((prev) => toggleIn(prev, key))
  const rowOf = (col, n, status) => col.cum.steps[n - 1]?.rows.find((r) => r.status === status)

  const countCell = (step, status, col, i) => {
    const row = rowOf(col, step.number, status)
    const key = `${step.number}|${status}|${col.key}`
    const isOpen = open.has(key)
    const t = toggleProps({ count: row?.plan_ids ? row.count : 0, open: isOpen, onToggle: () => toggle(key), base: i > 0 ? 'var(--vfo-tint)' : 'transparent' })
    return (
      <td key={col.key} {...t} style={{ ...cellBase, background: i > 0 ? 'var(--vfo-tint)' : undefined, ...t.style }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'flex-end' }}>
          <b style={{ fontWeight: 700, display: 'inline-block', minWidth: '24px' }}>{row ? row.count : 0}</b>
          <span style={{ display: 'inline-block', minWidth: '46px', marginLeft: '6px', color: 'var(--vfo-muted)' }}>{row ? fmtPct(row.pct_prev) : '—'}</span>
          <span style={{ display: 'inline-flex', width: '16px' }}>{t.onClick && <ExpandChevron open={isOpen} style={{ width: '16px', height: '16px' }} />}</span>
        </span>
      </td>
    )
  }
  const tileStep = tile ? all.steps[tile - 1] : null

  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: '10px' }}>
        {all.steps.map((s) => <StepTile key={s.number} step={s} open={tile === s.number} onToggle={s.plan_ids ? () => setTile((v) => (v === s.number ? null : s.number)) : null} />)}
      </div>
      {tileStep && (
        <div style={{ ...card, marginTop: '10px', padding: '12px 14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '10px' }}>
            <span style={cardTitle}>Step {tileStep.number} · {tileStep.name} · the {tileStep.total} {tileStep.total === 1 ? 'case' : 'cases'} in the step total</span>
            <div style={{ flex: '1 1 auto' }} />
            <button onClick={() => setTile(null)} style={{ ...btnSecondary, ...BTN_SMALL }}>Close</button>
          </div>
          <StepCases cases={data.cases} n={tileStep.number} planIds={tileStep.plan_ids} avg={tileStep.avg_days} cum={tileStep.avg_cum_days} />
        </div>
      )}
      <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', marginTop: '8px', fontSize: '11.5px', color: 'var(--vfo-muted)' }}>
        <span><span style={{ display: 'inline-block', width: '8px', height: '8px', borderRadius: '50%', background: RAG.green.rail, marginRight: '5px' }} />% passed {PASS_GREEN_FROM}% or more</span>
        <span><span style={{ display: 'inline-block', width: '8px', height: '8px', borderRadius: '50%', background: RAG.amber.rail, marginRight: '5px' }} />{PASS_AMBER_FROM}% to under {PASS_GREEN_FROM}%</span>
        <span><span style={{ display: 'inline-block', width: '8px', height: '8px', borderRadius: '50%', background: RAG.red.rail, marginRight: '5px' }} />below {PASS_AMBER_FROM}%</span>
        <span style={{ color: 'var(--vfo-faint)' }}>Step 1 is % of Total Cases; Steps 2-6 are % of the previous step's total</span>
      </div>
      <div style={{ marginTop: '4px', fontSize: '11.5px', color: 'var(--vfo-faint)', lineHeight: 1.5 }}>
        <b style={{ fontWeight: 800 }}>n</b>{N_HINT.slice(1)}
      </div>

      <Timeline steps={all.steps} />

      <div style={{ ...card, overflow: 'hidden', marginTop: '12px' }}>
        <div style={{ overflowX: 'auto' }}>
          {/* Sized so All + three teams fit a 1024px screen; more teams scroll
              inside this card, never the page. */}
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px', minWidth: `${320 + columns.length * 112}px` }}>
            <thead>
              <tr>
                <th style={{ ...thStyle, textAlign: 'left', padding: '9px 16px', verticalAlign: 'bottom', borderBottom: STEP_RULE }}>Step · Status</th>
                {columns.map((c) => (
                  <th key={c.key} style={{ ...thStyle, textAlign: 'right', whiteSpace: 'normal', minWidth: '104px', maxWidth: '150px', verticalAlign: 'bottom', borderLeft: GRID, borderBottom: STEP_RULE }}>
                    {c.label}
                    <div style={{ fontWeight: 600, textTransform: 'none', letterSpacing: 0, color: 'var(--vfo-faint)', whiteSpace: 'nowrap' }}>Count · %</div>
                  </th>
                ))}
                <th style={{ ...thStyle, textAlign: 'right', whiteSpace: 'normal', width: '96px', verticalAlign: 'bottom', borderLeft: GRID, borderBottom: STEP_RULE, padding: '9px 16px' }}>% of Step 2 total</th>
              </tr>
            </thead>
            <tbody>
              <tr style={{ background: 'var(--vfo-accent-tint)' }}>
                <td title="Plans that have passed Step 1 (Diagnostic)" style={{ padding: '9px 16px', fontWeight: 800, color: 'var(--vfo-heading)' }}>Total Cases</td>
                {columns.map((c) => <td key={c.key} style={{ ...cellBase, borderTop: 'none', padding: '9px 12px', fontWeight: 800 }}>{c.cum.total_cases}</td>)}
                <td style={{ borderLeft: GRID }} />
              </tr>
              {all.steps.map((s) => (
                <Fragment key={s.number}>
                  <tr>
                    <td colSpan={span} style={{ padding: '14px 16px 8px', borderTop: STEP_RULE, borderBottom: '2px solid var(--vfo-primary)' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: 800, color: 'var(--vfo-heading)' }}>
                        <span style={{ display: 'inline-flex', width: '22px', height: '22px', borderRadius: '50%', background: 'var(--vfo-primary)', color: '#ffffff', fontSize: '11px', alignItems: 'center', justifyContent: 'center' }}>{s.number}</span>
                        Step {s.number} · {s.name}
                      </span>
                    </td>
                  </tr>
                  {s.rows.map((r, ri) => {
                    // The row label opens the All list, as the All cell does.
                    const allKey = `${s.number}|${r.status}|All`
                    const label = toggleProps({ count: r.plan_ids ? r.count : 0, open: open.has(allKey), onToggle: () => toggle(allKey) })
                    const opened = columns.filter((c) => open.has(`${s.number}|${r.status}|${c.key}`))
                    return (
                      <Fragment key={r.status}>
                        <tr style={{ color: r.count === 0 ? 'var(--vfo-faint)' : 'var(--vfo-ink)', background: ri % 2 === 1 ? 'rgba(18,94,204,0.035)' : undefined }}>
                          <td {...label} style={{ padding: '6px 16px 6px 46px', whiteSpace: 'nowrap', borderTop: GRID, ...label.style }}><StatusDot status={r.status} />{s.number === 1 ? 'Total Submitted' : r.status}</td>
                          {columns.map((c, i) => countCell(s, r.status, c, i))}
                          <td style={{ ...cellBase, padding: '6px 16px', color: 'var(--vfo-muted)' }}>{s.number >= 2 ? fmtPct(r.pct_step2) : ''}</td>
                        </tr>
                        {opened.map((c) => {
                          const cr = rowOf(c, s.number, r.status)
                          return (
                            <tr key={`list-${c.key}`}>
                              <td colSpan={span} style={{ padding: '8px 14px 14px 46px', background: 'var(--vfo-input)', borderTop: GRID }}>
                                <div style={{ fontSize: '11px', fontWeight: 800, letterSpacing: '0.5px', textTransform: 'uppercase', color: 'var(--vfo-muted)', marginBottom: '6px' }}>
                                  Step {s.number} · {s.number === 1 ? 'Total Submitted' : r.status} · {c.key === 'All' ? 'all teams' : c.label}
                                </div>
                                <StepCases cases={data.cases} n={s.number} planIds={cr?.plan_ids} avg={cr?.avg_days} cum={cr?.avg_cum_days} />
                              </td>
                            </tr>
                          )
                        })}
                      </Fragment>
                    )
                  })}
                  <tr style={{ background: 'var(--vfo-tint)' }}>
                    <td colSpan={span} style={{ padding: '7px 16px 9px 46px', borderTop: GRID }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '12px', fontWeight: 800, color: 'var(--vfo-heading)' }}>Step {s.number} total</span>
                        <div style={{ flex: '1 1 auto' }} />
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                          <span style={{ ...chip, background: 'var(--vfo-accent-tint)', color: 'var(--vfo-accent-text)' }}>
                            Total <b style={{ fontWeight: 800 }}>{s.total}</b> · {fmtPct(s.pass_pct)} of {s.number === 1 ? 'cases' : `Step ${s.number - 1}`}
                          </span>
                          <span title={N_HINT} style={chip}>Avg <b style={chipB}>{fmtDays(s.avg_days.avg)}</b> <span style={{ color: 'var(--vfo-faint)' }}>n={s.avg_days.n}</span></span>
                          <span style={chip}>Cumulative <b style={chipB}>{fmtDays(s.avg_cum_days.avg)}</b></span>
                        </div>
                      </div>
                    </td>
                  </tr>
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
        <div style={footNote}>
          <span>{all.no_day_counts} {all.no_day_counts === 1 ? 'case' : 'cases'} without day counts left out of time averages</span>
          <span>Step 6 strategies: Completed {strat.Completed || 0} · Still in Process {strat['Still in Process'] || 0} · Stop {strat.Stop || 0} · N/A {strat['N/A'] || 0}</span>
          <span>% = of the previous step's total · Avg = passed cases only · Cumulative = plan start → end of step</span>
        </div>
      </div>
    </div>
  )
}
