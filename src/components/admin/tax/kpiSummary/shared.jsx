import { KPI_TONES } from '../../KpiKit'

// Shared bits for the Tax Planning KPI Summary sub-tabs (Tax Planner KPIs).
// Every figure is computed by tax_plan_kpi_summary_load; these only format.

// % passed colours on the step tiles (spec Behaviour 11; still open for Jake).
export const PASS_GREEN_FROM = 70
export const PASS_AMBER_FROM = 40
// A Success Formula row with fewer cases than this is muted ("low n").
export const LOW_N = 3

// The "Cases that reached…" picker (Tax Savings 2026-12-14; on every summary
// sub-tab since 2026-12-15, Portal Backlog #101). A step option is that step's
// total on the Cumulative Summary; the handler applies it.
export const REACHED_OPTIONS = [
  { key: 'all', label: 'All cases with a TPOM', phrase: 'have a TPOM' },
  { key: 'step3', label: 'Step 3: went to Step 3 (Pay)', phrase: 'reached Step 3' },
  { key: 'step4', label: 'Step 4: paid retainer at 3 and moved to 4 (G-tee refund offered)', phrase: 'reached Step 4' },
  { key: 'step5', label: 'Step 5: moved to education (No refund)', phrase: 'reached Step 5' },
  { key: 'step6', label: 'Step 6: moved to implementation', phrase: 'reached Step 6' },
]
// Off Tax Savings, "All" is every case in the filter, TPOM or not.
export const reachedOptionsFor = (tab) => (tab === 'savings'
  ? REACHED_OPTIONS
  : REACHED_OPTIONS.map((o) => (o.key === 'all' ? { ...o, label: 'All cases' } : o)))

export const RAG = KPI_TONES
export const ragFor = (p) => (p === null || p === undefined ? 'none' : p >= PASS_GREEN_FROM ? 'green' : p >= PASS_AMBER_FROM ? 'amber' : 'red')

export const fmtPct = (v) => (v === null || v === undefined || !Number.isFinite(Number(v)) ? '—' : `${Number(v).toFixed(1)}%`)
export const fmtDays = (v) => (v === null || v === undefined || !Number.isFinite(Number(v)) ? '—' : `${Number(v).toFixed(1)} d`)

// Status dot colours in the step table: a Yes is green, waiting amber, a stop red.
const DOT = { green: KPI_TONES.green.rail, amber: KPI_TONES.amber.rail, red: KPI_TONES.red.rail, grey: '#8a9bbd' }
export function statusTone(status) {
  if (status === 'Stop' || status === 'Completed – No') return 'red'
  if (status === 'Not Decided') return 'grey'
  if (status === 'Still in Process' || status === 'Pending') return 'amber'
  return 'green'
}
export function StatusDot({ status }) {
  return <span aria-hidden="true" style={{ display: 'inline-block', width: '8px', height: '8px', borderRadius: '50%', marginRight: '8px', background: DOT[statusTone(status)], flexShrink: 0 }} />
}

// A row (or cell) that opens its cases (Tax Savings' planner rows, HOUSE_STYLE §4):
// the pointer, the accent tint on hover and while open, and a hover title. Nothing
// when there is nothing to open. `base` is the background it rests on.
export function toggleProps({ count, open, onToggle, base = 'transparent' }) {
  if (!onToggle || !(count > 0)) return { style: {} }
  const rest = open ? 'var(--vfo-accent-tint)' : base
  return {
    onClick: (e) => { e.stopPropagation(); onToggle() },
    onMouseEnter: (e) => { e.currentTarget.style.background = 'var(--vfo-accent-tint)' },
    onMouseLeave: (e) => { e.currentTarget.style.background = rest },
    title: open ? 'Hide cases' : `Show cases (${count})`,
    style: { cursor: 'pointer', background: rest, transition: 'background 120ms ease' },
  }
}

// Opened lists, keyed by what opened them; reset with the data.
export const toggleIn = (set, key) => {
  const next = new Set(set)
  if (next.has(key)) next.delete(key)
  else next.add(key)
  return next
}

// The table pieces moved to KpiKit.jsx (HOUSE_STYLE §4) when the Movement page
// became the second detailed KPI page; re-exported so these imports stay.
export { card, cardTitle, heroGradient, thStyle, num, footNote } from '../../KpiKit'
