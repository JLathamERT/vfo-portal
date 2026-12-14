import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { fmtKpiMoney } from '../kpiFormat'
import { ClientNameLink, clientPagePath } from '../../../shared/personLinks'
import ListTable, { ListText, ONE_LINE } from '../../../shared/ListTable'
import { fmtDays, fmtPct } from './shared'

// The cases behind one KPI figure, opened under the row, tile or fee it came from
// (Workbench card "Case drill-downs on the Tax Planner KPI sub-tabs", 2026-12-14).
// The server sends each figure's plan_ids and each case's inputs, so a list is a
// filter of data.cases and never re-derives a rule. The dense ListTable, as Tax
// Savings' planner cases: the client's NAME opens the profile, the ROW opens the
// tax plan (#632). `footer` is the total row; it reads the server's figures.

export const money = (v) => (v === null || v === undefined || !Number.isFinite(Number(v)) ? '—' : fmtKpiMoney(Math.round(Number(v))))
export const avgN = (a, fmt = fmtDays) => (a && a.n > 0 ? `${fmt(a.avg)} · n=${a.n}` : '—')

// The cases with these plan ids, in the server's order (newest plan first).
export function useCasesFor(cases, planIds) {
  return useMemo(() => {
    const ids = new Set(planIds || [])
    return (cases || []).filter((c) => ids.has(c.plan_id))
  }, [cases, planIds])
}

const text = (get) => ({ get, render: (c) => <ListText style={ONE_LINE}>{get(c)}</ListText> })
const number = (get, fmt) => ({ type: 'number', align: 'right', get, render: (c) => <ListText>{get(c) === null || get(c) === undefined ? null : fmt(get(c))}</ListText> })

export const COLS = {
  client: { key: 'client', label: 'Client', width: '1.6fr', get: (c) => c.client_name, render: (c) => (
    <ClientNameLink clientId={c.client_id} program={c.program_id || 4} style={{ fontWeight: 600, ...ONE_LINE }}>{c.client_name || '—'}</ClientNameLink>
  ) },
  team: { key: 'team', label: 'Team', width: '1.3fr', ...text((c) => c.team) },
  planner: { key: 'planner', label: 'Planner', width: '1.1fr', ...text((c) => c.tax_planner_name) },
  created: { key: 'created', label: 'Plan created', width: '0.9fr', type: 'date', get: (c) => c.created_date, render: (c) => <ListText>{c.created_date}</ListText> },
  money: (key, label, get, width = '0.9fr') => ({ key, label, width, ...number(get, money) }),
  days: (key, label, get, width = '0.8fr') => ({ key, label, width, ...number(get, fmtDays) }),
  pct: (key, label, get, width = '0.8fr') => ({ key, label, width, ...number(get, fmtPct) }),
}

// "Total · 12 cases" in the first column of a total row.
export const totalLabel = (n) => `Total · ${n} ${n === 1 ? 'case' : 'cases'}`

export default function CaseList({ cases, columns, footer }) {
  const navigate = useNavigate()
  const openPlan = (c) => navigate(clientPagePath(c.client_id, { program: c.program_id || 4, tab: 'tax', plan: c.plan_id }))
  return (
    <ListTable dense columns={columns} rows={cases} rowKey={(c) => c.plan_id} onRowClick={openPlan}
      footer={footer} empty="No cases." style={{ fontVariantNumeric: 'tabular-nums' }} />
  )
}
