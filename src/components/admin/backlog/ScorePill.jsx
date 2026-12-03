// Urgency / importance as text (Jake 2026-12-03: too many tags; it was a pill):
// the number in its colour on one scale for both, low to high like a traffic
// light (Jake 2026-12-03): green 1, olive 2, amber 3, orange 4, red 5, and a
// dash when unset. Darker shades than the pure colours so they read as text.
// `numberOnly` drops the label (a table column already names it).
const SCORE_COLORS = { 1: 'var(--vfo-success-text)', 2: '#7c9a14', 3: '#c98a14', 4: '#e06717', 5: '#e02f1f' }

export default function ScorePill({ label, value, size = 'sm', numberOnly = false }) {
  const color = SCORE_COLORS[value] || 'var(--vfo-faint)'
  return (
    <span title={`${label}: ${value ?? 'not set'} of 5`}
      style={{ fontSize: size === 'md' ? '14px' : '12.5px', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
      {numberOnly ? null : <span style={{ color: 'var(--vfo-muted)', fontWeight: 600 }}>{label} </span>}
      <span style={{ fontWeight: 800, color }}>{value ?? '–'}</span>
    </span>
  )
}
