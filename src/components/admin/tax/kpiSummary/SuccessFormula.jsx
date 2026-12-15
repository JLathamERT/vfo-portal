import { Fragment, useEffect, useState } from 'react'
import { fmtKpiMoney } from '../kpiFormat'
import ExpandChevron from '../../../shared/ExpandChevron'
import { ListText } from '../../../shared/ListTable'
import { LOW_N, fmtPct, fmtDays, card, cardTitle, heroGradient, thStyle, num, toggleProps, toggleIn } from './shared'
import CaseList, { COLS, avgN, totalLabel, useCasesFor, money as moneyCell } from './CaseList'

// Success Formula: the three headline figures (emphasised equally), then one
// table: a subtotal row per tax team, its planners under it, and an All row.
// Sorted by ROI success $, highest first (server side). The spec's VFOS / Direct
// split is left out for now (Paxton 2026-11-23). A team or planner row opens its
// cases with the inputs of each figure (2026-12-14), "Not allocated" included.

const money = (v) => (v === null || v === undefined ? '—' : fmtKpiMoney(Math.round(v)))
const days = (a) => (a && a.n > 0 ? fmtDays(a.avg) : '—')

function Headline({ m }) {
  const col = (i) => ({ minWidth: 0, ...(i > 0 ? { paddingLeft: '24px', borderLeft: '1px solid rgba(255,255,255,0.25)' } : {}) })
  const label = { fontSize: '11px', fontWeight: 800, letterSpacing: '1px', textTransform: 'uppercase', opacity: 0.75 }
  const big = { fontSize: '44px', fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1, marginTop: '10px', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }
  const sub = { fontSize: '12px', fontWeight: 600, opacity: 0.72, marginTop: '8px' }
  return (
    <div style={{ borderRadius: '16px', padding: '22px 26px', marginBottom: '12px', background: heroGradient, boxShadow: '0 14px 34px rgba(0,41,115,0.22)', color: '#ffffff' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '24px' }}>
        <div style={col(0)}>
          <div style={label}>Average ROI % Success</div>
          <div style={big}>{fmtPct(m.roi_pct)}</div>
          <div style={sub}>Step 3 Yes ÷ Step 2 total ({m.step3_total} of {m.step2_total})</div>
        </div>
        <div style={col(1)}>
          <div style={label}>Average ROI Success ($)</div>
          <div style={big}>{money(m.roi_dollars)}</div>
          <div style={sub}>Avg anticipated fee {money(m.avg_fee.n > 0 ? m.avg_fee.avg : null)} × {fmtPct(m.roi_pct)}</div>
        </div>
        <div style={col(2)}>
          <div style={label}>ROI Success ÷ Days to ROI Yes</div>
          <div style={big}>{money(m.roi_per_day)}</div>
          <div style={sub}>{money(m.roi_dollars)} ÷ {days(m.days_to_roi)} · quicker = higher</div>
        </div>
      </div>
      <div style={{ marginTop: '16px', paddingTop: '12px', borderTop: '1px solid rgba(255,255,255,0.2)', fontSize: '12px', fontWeight: 600, opacity: 0.72 }}>
        All {m.cases} cases in the filter · the same three figures are shaded in the table below
      </div>
    </div>
  )
}

// Table lines, as on the Cumulative Summary table.
const GRID = '1px solid var(--vfo-border-strong)'
const hl = { background: 'var(--vfo-accent-tint)', fontSize: '14px', fontWeight: 800, color: 'var(--vfo-heading)' }

const COLS_N = 8
const yes = (v) => <ListText>{v ? 'Yes' : null}</ListText>
const stepStatus = (n) => ({ key: `s${n}`, label: `Step ${n} status`, width: '1.2fr', get: (c) => c.steps[n - 1].status, render: (c) => <ListText style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'block' }}>{c.steps[n - 1].status}</ListText> })

// A team's or planner's cases: the inputs of ROI %, the fee, speed and days to ROI.
function RowCases({ cases, m, withPlanner }) {
  const rows = useCasesFor(cases, m.plan_ids)
  const columns = [
    COLS.client,
    ...(withPlanner ? [COLS.planner] : []),
    stepStatus(2), stepStatus(3),
    { key: 'in2', label: 'In Step 2 total', width: '0.8fr', align: 'center', get: (c) => (c.steps[1].in_total ? 1 : 0), render: (c) => yes(c.steps[1].in_total) },
    { key: 'in3', label: 'In Step 3 total', width: '0.8fr', align: 'center', get: (c) => (c.steps[2].in_total ? 1 : 0), render: (c) => yes(c.steps[2].in_total) },
    COLS.money('fee', 'Anticipated fee', (c) => (c.anticipated_fee > 0 ? c.anticipated_fee : null)),
    COLS.days('speed', 'Speed steps 2–4', (c) => c.speed_2_4),
    COLS.days('roi', 'Days to ROI Yes', (c) => c.days_to_roi),
  ]
  const footer = {
    client: totalLabel(rows.length),
    in2: m.step2_total,
    in3: `${m.step3_total} · ROI ${fmtPct(m.roi_pct)}`,
    fee: `Avg ${avgN(m.avg_fee, moneyCell)}`,
    speed: `Avg ${avgN(m.speed_2_4)}`,
    roi: `Avg ${avgN(m.days_to_roi)}`,
  }
  return <CaseList cases={rows} columns={columns} footer={footer} />
}

function Row({ name, m, kind, open, onToggle }) {
  const low = m.cases < LOW_N
  const sub = kind === 'team' || kind === 'all'
  const td = { padding: '7px 10px', borderTop: GRID, borderLeft: GRID, ...num }
  const lowColor = low ? { color: 'var(--vfo-faint)' } : {}
  const t = toggleProps({ count: m.plan_ids ? m.cases : 0, open, onToggle, base: sub ? 'var(--vfo-tint)' : 'var(--vfo-card)' })
  return (
    <tr {...t} title={t.title || (low ? `Low n: fewer than ${LOW_N} cases` : undefined)} style={{ color: low ? 'var(--vfo-faint)' : 'var(--vfo-ink)', background: sub ? 'var(--vfo-tint)' : undefined, fontWeight: sub ? 700 : 400, ...t.style }}>
      <td style={{ padding: '7px 16px', borderTop: kind === 'all' ? '2px solid var(--vfo-border-mid)' : GRID, paddingLeft: kind === 'planner' ? '34px' : '16px', fontWeight: kind === 'planner' ? 500 : 800, color: low ? undefined : kind === 'planner' ? 'var(--vfo-ink)' : 'var(--vfo-heading)', whiteSpace: 'nowrap' }}>{name}</td>
      <td style={td}>
        <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'flex-end', gap: '2px' }}>
          {m.cases}
          {t.onClick && <ExpandChevron open={open} style={{ width: '18px', height: '18px' }} />}
        </span>
      </td>
      <td style={td}>{days(m.speed_2_4)}</td>
      <td style={td}>{money(m.avg_fee.n > 0 ? m.avg_fee.avg : null)}</td>
      <td style={{ ...td, ...hl, ...lowColor, padding: '7px 12px' }}>{fmtPct(m.roi_pct)}</td>
      <td style={{ ...td, ...hl, ...lowColor, padding: '7px 12px' }}>{money(m.roi_dollars)}</td>
      <td style={td}>{days(m.days_to_roi)}</td>
      <td style={{ ...td, ...hl, ...lowColor, padding: '7px 16px' }}>{money(m.roi_per_day)}</td>
    </tr>
  )
}

// The opened list, a full-width row under the row it came from.
function ListRow({ cases, m, withPlanner }) {
  return (
    <tr>
      <td colSpan={COLS_N} style={{ padding: '8px 14px 14px 34px', background: 'var(--vfo-input)', borderTop: GRID }}>
        <RowCases cases={cases} m={m} withPlanner={withPlanner} />
      </td>
    </tr>
  )
}

export default function SuccessFormula({ data }) {
  const s = data.summary.success
  const [open, setOpen] = useState(() => new Set())
  // A Refresh or a filter change starts with every list closed.
  useEffect(() => { setOpen(new Set()) }, [data])
  const toggle = (key) => setOpen((prev) => toggleIn(prev, key))
  // Not allocated leads the table (Paxton 2026-12-15); the rest keep the server's ROI $ order.
  const teams = [...s.teams].sort((a, b) => (b.team === 'Not allocated') - (a.team === 'Not allocated'))
  const hlHead = { background: 'var(--vfo-accent-tint)', color: 'var(--vfo-accent-text)' }
  const th = { ...thStyle, borderLeft: GRID, borderBottom: '2px solid var(--vfo-border-mid)' }
  return (
    <div>
      <Headline m={s.headline} />
      <div style={{ background: 'var(--vfo-tint)', border: '1px solid var(--vfo-border-soft)', borderRadius: '12px', padding: '10px 14px', fontSize: '12.5px', color: 'var(--vfo-muted)', marginBottom: '12px', lineHeight: 1.5 }}>
        <b style={{ color: 'var(--vfo-ink)' }}>ROI success $</b> = avg anticipated fee × ROI % success (a Yes at Step 3 ÷ the Step 2 total). <b style={{ color: 'var(--vfo-ink)' }}>ROI $ per day</b> = ROI success $ ÷ days to ROI Yes, so quicker teams score higher. Rows are sorted by ROI success $, highest first, with Not allocated always at the top. Rows with fewer than {LOW_N} cases are greyed out.
      </div>
      <div style={{ ...card, overflow: 'hidden' }}>
        <div style={{ ...cardTitle, padding: '11px 16px', borderBottom: '1px solid var(--vfo-border-soft)' }}>By tax team and planner</div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px', minWidth: '860px' }}>
            <thead>
              <tr>
                <th style={{ ...th, borderLeft: 'none', textAlign: 'left', padding: '8px 16px' }}>Team · Planner</th>
                <th style={{ ...th, textAlign: 'right' }}>Cases</th>
                <th style={{ ...th, textAlign: 'right' }} title="Mean of Step 2 + Step 3 + Step 4 days, over cases that passed Step 4">Speed steps 2–4</th>
                <th style={{ ...th, textAlign: 'right' }}>Avg anticipated fee</th>
                <th style={{ ...th, ...hlHead, textAlign: 'right' }}>ROI % success</th>
                <th style={{ ...th, ...hlHead, textAlign: 'right' }}>ROI success $</th>
                <th style={{ ...th, textAlign: 'right' }}>Days to ROI Yes</th>
                <th style={{ ...th, ...hlHead, textAlign: 'right', padding: '8px 16px' }}>ROI $ / day</th>
              </tr>
            </thead>
            <tbody>
              {teams.map((t) => {
                const teamKey = `team|${t.team}`
                return (
                  <Fragment key={t.team}>
                    <Row name={t.team} m={t.metrics} kind="team" open={open.has(teamKey)} onToggle={() => toggle(teamKey)} />
                    {open.has(teamKey) && <ListRow cases={data.cases} m={t.metrics} withPlanner />}
                    {t.team !== 'Not allocated' && t.planners.map((pl) => {
                      const key = `${t.team}|${pl.planner_id ?? 'none'}`
                      return (
                        <Fragment key={key}>
                          <Row name={pl.planner_name} m={pl.metrics} kind="planner" open={open.has(key)} onToggle={() => toggle(key)} />
                          {open.has(key) && <ListRow cases={data.cases} m={pl.metrics} />}
                        </Fragment>
                      )
                    })}
                  </Fragment>
                )
              })}
              <Row name="All tax teams" m={s.headline} kind="all" />
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
