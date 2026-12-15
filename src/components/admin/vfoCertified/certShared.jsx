// VFO Certified Nominations (2026-12-15): what the list, form and detail share.

export const STATUS_LABEL = {
  awaiting_jena: 'Awaiting Jena',
  awaiting_votes: 'Awaiting executive vote',
  approved: 'Approved',
  not_approved: 'Not approved',
}
export const STATUS_ORDER = ['awaiting_jena', 'awaiting_votes', 'approved', 'not_approved']
export const OPEN_STATUSES = ['awaiting_jena', 'awaiting_votes']

const STATUS_COLOR = { approved: '#1b9254', not_approved: '#b23c30' }
const STATUS_TEXT = { approved: 'var(--vfo-success-text)', not_approved: '#b23c30' }

const dot = (color) => ({ width: '8px', height: '8px', borderRadius: '50%', flexShrink: 0, background: color, display: 'inline-block' })

// Approved green, Not approved red, still in progress blue (Client Overview's dots).
export function StatusCell({ status }) {
  const color = STATUS_COLOR[status] || '#125ecc'
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: STATUS_TEXT[status] || '#125ecc', fontWeight: 600 }}>
      <span style={dot(color)} />{STATUS_LABEL[status] || status}
    </span>
  )
}

export function typeLabel(category) {
  return category === 'accountant' ? 'Accountant' : category === 'advisor' ? 'Advisor' : ''
}

export function todayEt() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
}

export function pct(v) {
  if (v === null || v === undefined || v === '') return ''
  const n = Number(v)
  return Number.isFinite(n) ? `${Number.isInteger(n) ? n : Number(n.toFixed(2))}%` : ''
}
