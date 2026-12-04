import { useRef } from 'react'
import { departmentsText } from './portalDepartments'
import { isTask } from './backlogModel'
import ScorePill from './ScorePill'
import { DueChip, KindLabel } from './TaskBits'
import BigNewsBadge from './BigNewsBadge'
import { formatDate } from '../../../lib/dates'

// One request or task on the board: the title, then its key details as
// labelled lines of text (Jake 2026-12-03: "Requested by: Name", "Date
// requested: date", "Department: dep" — the page had too many tags). Only Big
// news stays a tag. The description and everything else live in the drawer.
export default function BacklogCard({ request: r, people, onOpen, draggable, onDragStart, onDragEnd, dragging, showDoneBy, footer }) {
  const task = isTask(r)
  const requestedFor = r.review_status === 'pending' && r.requested_assignee_admin_id != null
    ? people[r.requested_assignee_admin_id] : null
  const doneBy = showDoneBy && r.assignee_admin_id != null ? people[r.assignee_admin_id] : null
  // A task someone else gave you (Backlog 4c).
  const from = task && r.requester_admin_id !== r.assignee_admin_id
    ? (people[r.requester_admin_id] || 'a former admin') : null
  // Requests and tasks alike (Jake 2026-12-04): in Review on its way to Ready to
  // announce, in Ready to announce, or Big news anywhere.
  const needsWriteup = r.review_status === 'approved' && !r.archived_at && !String(r.announcement || '').trim()
    && (r.progress === 'done' || r.progress === 'ready_to_announce' || r.release_importance === 'big')
  const liveOn = r.progress === 'live' && r.live_at ? formatDate(String(r.live_at).slice(0, 10), '–') : null
  const departments = departmentsText(r.departments)
  // A press on a button inside never starts a drag of the card.
  const pressOnButton = useRef(false)
  return (
    <div
      data-request-id={r.id}
      draggable={draggable || undefined}
      onPointerDownCapture={(e) => { pressOnButton.current = !!e.target.closest?.('[data-no-drag]') }}
      onDragStart={draggable ? (e) => { if (pressOnButton.current) { e.preventDefault(); return } onDragStart?.(e, r) } : undefined}
      onDragEnd={draggable ? onDragEnd : undefined}
      onClick={() => onOpen(r)}
      onKeyDown={(e) => { if (e.key === 'Enter') onOpen(r) }}
      role="button"
      tabIndex={0}
      style={{
        background: 'var(--vfo-card)', border: '1px solid var(--vfo-border-soft)', borderRadius: '12px',
        boxShadow: '0 2px 8px rgba(20,45,95,0.06)', padding: '14px 15px', cursor: draggable ? 'grab' : 'pointer',
        opacity: dragging ? 0.45 : 1, minWidth: 0,
      }}
    >
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center', marginBottom: '5px' }}>
        <KindLabel request={r} />
        <BigNewsBadge request={r} />
      </div>
      <div style={{ fontSize: '16px', fontWeight: 700, color: 'var(--vfo-ink)', lineHeight: 1.35, letterSpacing: '-0.01em', overflowWrap: 'anywhere' }}>{r.title}</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', marginTop: '8px' }}>
        <Line label={task ? 'Added by' : 'Requested by'}>{r.requester_name || 'A former admin'}</Line>
        <Line label={task ? 'Date added' : 'Date requested'}>{formatDate(r.requested_on, '–')}</Line>
        {departments && <Line label="Department">{departments}</Line>}
        {!task && (
          <div style={{ fontSize: '12.5px', lineHeight: 1.45 }}>
            <span style={{ color: 'var(--vfo-muted)', fontWeight: 600 }}>Urgency: </span><ScorePill label="Urgency" value={r.urgency} numberOnly />
            <span style={{ color: 'var(--vfo-faint)' }}>{'  ·  '}</span>
            <span style={{ color: 'var(--vfo-muted)', fontWeight: 600 }}>Importance: </span><ScorePill label="Importance" value={r.importance} numberOnly />
          </div>
        )}
        {task && r.due_on && <Line label="Due"><DueChip request={r} /></Line>}
        {requestedFor && <Line label="Requested for">{requestedFor}</Line>}
        {from && <Line label="From">{from}</Line>}
        {doneBy && <Line label="Done by">{doneBy}</Line>}
        {liveOn && <Line label="Live">{liveOn}</Line>}
        {needsWriteup && <span style={{ fontSize: '12.5px', color: '#c98a14', fontWeight: 700 }}>Needs its write-up</span>}
      </div>
      {footer && <div onClick={(e) => e.stopPropagation()} style={{ marginTop: '10px' }}>{footer}</div>}
    </div>
  )
}

function Line({ label, children }) {
  return (
    <div style={{ fontSize: '12.5px', lineHeight: 1.45, overflowWrap: 'anywhere' }}>
      <span style={{ color: 'var(--vfo-muted)', fontWeight: 600 }}>{label}: </span>
      <span style={{ color: 'var(--vfo-ink)', fontWeight: 600 }}>{children}</span>
    </div>
  )
}
