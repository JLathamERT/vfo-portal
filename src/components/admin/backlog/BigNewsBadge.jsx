import { hexA } from '../KpiKit'

// Release importance (Backlog 5b): the gold "Big news" badge, the one tag the
// Portal Backlog keeps everywhere (Jake 2026-12-03).
export const GOLD = '#c98a14'

export default function BigNewsBadge({ request: r, size = 'sm' }) {
  if (r?.release_importance !== 'big') return null
  const big = size === 'md'
  return (
    <span title="Release importance: Big news" style={{
      display: 'inline-flex', alignItems: 'center', borderRadius: '999px', whiteSpace: 'nowrap', verticalAlign: 'middle',
      padding: big ? '3px 10px' : '2px 8px', fontSize: big ? '11.5px' : '11px', fontWeight: 800, letterSpacing: '0.3px', lineHeight: 1.4,
      background: hexA(GOLD, 0.16), border: `1px solid ${hexA(GOLD, 0.6)}`, color: 'var(--vfo-gold-text)',
    }}>
      Big news
    </span>
  )
}

// The Tasks board and What's new cards showed every level as a pill (Paxton
// 2026-11-23); since Jake 2026-12-03 (too many tags) only Big news is a tag, and
// Normal and Minor show nothing there (the drawer's Announcement card names the
// level, and What's new still mutes a Minor card).
export function ReleaseImportancePill({ request: r }) {
  return <BigNewsBadge request={r} />
}

// The Tasks board's list rows (Jake 2026-12-08: the pill squeezed in beside the
// title looked messy there): BIG NEWS in gold small capitals on the line above
// the title, written like DEV TASK, not a tag.
export function BigNewsLabel({ request: r }) {
  if (r?.release_importance !== 'big') return null
  return (
    <span title="Release importance: Big news" style={{
      fontSize: '11px', fontWeight: 800, letterSpacing: '0.6px', textTransform: 'uppercase', whiteSpace: 'nowrap', color: 'var(--vfo-gold-text)',
    }}>
      Big news
    </span>
  )
}
