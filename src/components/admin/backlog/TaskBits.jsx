import { isOverdue, fmtDue, isNonPortal, isTask, kindLabel } from './backlogModel'

// What an item is, before its title (Jake 2026-12-03): "Team request" (filed by
// anyone on the team), "Dev task" (Jake's or Paxton's own work) or "Non-portal
// task" (their work off the portal, 2026-12-15). Small capitals, not a tag; a Dev
// task in blue so they read apart on the board.
export function KindLabel({ request: r, size = 'sm' }) {
  return (
    <span style={{
      fontSize: size === 'md' ? '11.5px' : '11px', fontWeight: 800, letterSpacing: '0.6px', textTransform: 'uppercase',
      color: isTask(r) && !isNonPortal(r) ? 'var(--vfo-accent-text)' : 'var(--vfo-muted)', verticalAlign: 'middle',
      // The longest label wraps: a lane column is only ~130px wide at 1280.
      whiteSpace: isNonPortal(r) ? 'normal' : 'nowrap',
    }}>
      {kindLabel(r)}
    </span>
  )
}

// A task's due date: muted, red with "Overdue" once it has passed (until the
// task reaches Ready to announce or the archive). Text, not a chip, since
// 2026-12-03.
export function DueChip({ request: r, size = 'sm' }) {
  if (!r?.due_on) return null
  const late = isOverdue(r)
  return (
    <span title={late ? 'Past its due date' : 'Due date'} style={{
      fontSize: size === 'md' ? '14px' : '12.5px', fontWeight: late ? 700 : 600, whiteSpace: 'nowrap',
      color: late ? '#e74c3c' : 'var(--vfo-ink)',
    }}>
      {late ? `Overdue · ${fmtDue(r.due_on)}` : fmtDue(r.due_on)}
    </span>
  )
}
