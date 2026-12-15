import { useMemo, useRef, useState } from 'react'
import useDragAutoScroll from './useDragAutoScroll'
import { useMediaQuery } from '../../../lib/useMediaQuery'
import { btnOutline, BTN_SMALL } from '../../shared/buttonStyles'
import ListTable from '../../shared/ListTable'
import { miniTabStyle } from '../../shared/SubTabs'
import ScorePill from './ScorePill'
import { BigNewsLabel } from './BigNewsBadge'
import { DueChip, KindLabel } from './TaskBits'
import { departmentsText } from './portalDepartments'
import { formatDate } from '../../../lib/dates'
import { LANE_COLUMNS, LIVE_BOARD_DAYS, PROGRESS_LABELS, bySortKey, isNonPortal, isPool, isTask, liveWithin } from './backlogModel'

// The Tasks tab, per Paxton's sketch: Approved but unassigned on the left (a
// house-style list since Jake 2026-12-03; every other column the same list rows
// since Jake 2026-12-08, the big cards piled up), the
// superadmin lanes (To do / Working on / Review) stacked in the middle, then the
// shared Ready to announce and Live pools (Live: Backlog 5a) on the right. Below
// 1280px the tall columns sit above and below the lanes, Live under Ready to
// announce; below 768px one lane shows at a time.
//
// Dragging a card into another column lets the server place it by priority; a
// drag up or down inside one column saves that position. A drag from Ready to
// announce into Live asks for the announced date first (the panel's move). The
// page scrolls by itself while a drag is near the top or bottom of the screen
// (useDragAutoScroll, Jake 2026-12-15), so a row far down the list reaches a lane.
const colKey = (progress, assignee) => `${progress}:${isPool(progress) ? '' : (assignee ?? '')}`

// `onAddTask(assigneeId)` (superadmins, Backlog 4b / 4c): a "+" on each lane's
// To do opens the task form with that lane picked. `onAnnounce(r)` opens Mark as
// announced on a Ready to announce card; `onArchive(r)` archives a Live one;
// `onComplete(r)` finishes a non-portal task (Jake 2026-12-15).
// No likes here (Jake 2026-12-03): they are for choosing what to approve, so
// they live on the Requests tab. Live shows its last 14 days; `onShowWhatsNew`
// opens What's new, which holds the older ones.
export default function BacklogBoard({ requests, assignees, people, canManage, onOpen, onMove, onResort, onAnnounce, onArchive, onComplete, onAddTask, onShowWhatsNew }) {
  const wide = useMediaQuery('(min-width: 1280px)')
  const tablet = useMediaQuery('(min-width: 768px)')
  const [laneId, setLaneId] = useState(null)
  const [draggingId, setDraggingId] = useState(null)
  const [indicator, setIndicator] = useState(null) // { key, index }
  useDragAutoScroll(draggingId != null)

  const columns = useMemo(() => {
    const out = {}
    for (const r of requests) {
      if (r.review_status !== 'approved' || r.archived_at) continue
      const k = colKey(r.progress, r.assignee_admin_id)
      ;(out[k] ||= []).push(r)
    }
    for (const k of Object.keys(out)) out[k].sort(bySortKey)
    return out
  }, [requests])

  const liveKey = colKey('live', null)
  const allLive = columns[liveKey] || []
  const recentLive = allLive.filter((r) => liveWithin(r, LIVE_BOARD_DAYS))
  const olderLive = allLive.length - recentLive.length
  // What a column shows: Live only its recent cards, so a drag there places
  // among those.
  const shown = (key) => (key === liveKey ? recentLive : (columns[key] || []))

  const dragged = draggingId != null ? requests.find((r) => r.id === draggingId) : null

  const drop = (progress, assignee, index) => {
    if (!dragged) return
    const key = colKey(progress, assignee)
    const fromKey = colKey(dragged.progress, dragged.assignee_admin_id)
    if (key !== fromKey) {
      if (progress !== 'todo' && !isPool(progress) && assignee == null) return
      onMove(dragged, progress, assignee, {})
      return
    }
    const others = shown(key).filter((r) => r.id !== dragged.id)
    const was = shown(key).findIndex((r) => r.id === dragged.id)
    if (index === was) return
    if (index < others.length) onMove(dragged, progress, assignee, { before_id: others[index].id })
    else if (others.length) onMove(dragged, progress, assignee, { after_id: others[others.length - 1].id })
  }

  const columnProps = (progress, assignee, title, extra = {}) => {
    const key = colKey(progress, assignee)
    return {
      key, colId: key, title, cards: shown(key), people, canManage, onOpen,
      draggingId, setDraggingId, indicator, setIndicator,
      onDropAt: (index) => drop(progress, assignee, index),
      onResort: canManage ? () => onResort(progress, assignee) : null,
      ...extra,
    }
  }

  // At 1280px and up Approved but unassigned is two columns wide, so the board's
  // two ends match: it is as wide as Ready to announce + Live together (Paxton
  // 2026-11-23). It is a list (Jake 2026-12-03); in that narrow column the
  // departments sit under the title and the score headers shorten.
  const unassigned = <Column {...columnProps('todo', null, 'Approved but unassigned')} tall={wide} asList compact={wide} />
  const footerBtn = { ...btnOutline, ...BTN_SMALL }
  const ready = (
    <Column {...columnProps('ready_to_announce', null, 'Ready to announce')} tall={wide} showDoneBy
      cardFooter={canManage ? (r) => (
        <button style={footerBtn} onClick={() => onAnnounce(r)}>Mark as announced</button>
      ) : null} />
  )
  const live = (
    <Column {...columnProps('live', null, 'Live')} tall={wide} showDoneBy
      after={olderLive > 0 && onShowWhatsNew ? (
        <button type="button" onClick={onShowWhatsNew} title={`Live for more than ${LIVE_BOARD_DAYS} days`}
          style={{ ...sortLink, alignSelf: 'flex-start', padding: '2px' }}>
          {olderLive} older on What's new
        </button>
      ) : null}
      cardFooter={canManage ? (r) => (
        <button style={footerBtn} onClick={() => onArchive(r)}>Archive</button>
      ) : null} />
  )

  const activeLane = assignees.find((a) => a.admin_id === laneId) || assignees[0]
  const lanes = (tablet ? assignees : (activeLane ? [activeLane] : [])).map((a) => (
    <div key={a.admin_id} style={{ background: 'var(--vfo-tint)', border: '1px solid var(--vfo-border-soft)', borderRadius: '14px', padding: '12px', minWidth: 0 }}>
      {tablet && <div style={{ fontSize: '15px', fontWeight: 800, color: 'var(--vfo-ink)', margin: '2px 4px 12px' }}>{a.name}</div>}
      <div style={{ display: 'grid', gridTemplateColumns: tablet ? 'repeat(3, minmax(0, 1fr))' : 'minmax(0, 1fr)', gap: '12px' }}>
        {LANE_COLUMNS.map((p) => (
          <Column {...columnProps(p, a.admin_id, PROGRESS_LABELS[p])} inLane
            cardFooter={canManage ? (r) => (isNonPortal(r) ? <button style={footerBtn} onClick={() => onComplete(r)}>Complete</button> : null) : null}
            onAdd={p === 'todo' && onAddTask ? () => onAddTask(a.admin_id) : null} />
        ))}
      </div>
    </div>
  ))

  const lanePicker = !tablet && assignees.length > 1 && (
    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
      {assignees.map((a) => {
        const sel = activeLane?.admin_id === a.admin_id
        return (
          <button key={a.admin_id} type="button" onClick={() => setLaneId(a.admin_id)} aria-pressed={sel} style={miniTabStyle(sel)}>
            {a.name}
          </button>
        )
      })}
    </div>
  )

  if (wide) {
    return (
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 3fr) minmax(0, 1fr) minmax(0, 1fr)', gap: '16px', alignItems: 'stretch' }}>
        {unassigned}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', minWidth: 0 }}>{lanes}</div>
        {ready}
        {live}
      </div>
    )
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', minWidth: 0 }}>
      {unassigned}
      {lanePicker}
      {lanes}
      {ready}
      {live}
    </div>
  )
}

const sortLink = { background: 'transparent', border: 'none', padding: 0, fontSize: '12px', fontWeight: 700, color: 'var(--vfo-link)', cursor: 'pointer', fontFamily: 'Inter, sans-serif' }

// Every column is a ListTable (Approved but unassigned since Jake 2026-12-03,
// the rest since 2026-12-08). A drop lands before the row under the pointer, and
// the column's border lights up. `asList`: Approved but unassigned's columns
// (`compact`: its narrow version); every other column is one Request column
// with the scores on the row (`narrowColumns`), as they are ~130px wide at 1280.
// `after`: a line under the rows (Live's "older on What's new").
function Column({ colId, title, cards, people, canManage, onOpen, draggingId, setDraggingId, indicator, setIndicator, onDropAt, onResort, tall, inLane, showDoneBy, cardFooter, onAdd, asList, compact, after }) {
  const listRef = useRef(null)
  const over = indicator?.key === colId

  const indexAt = (clientY) => {
    const els = [...(listRef.current?.querySelectorAll('[data-request-id]') || [])]
      .filter((el) => Number(el.dataset.requestId) !== draggingId)
    const i = els.findIndex((el) => {
      const b = el.getBoundingClientRect()
      return clientY < b.top + b.height / 2
    })
    return i === -1 ? els.length : i
  }

  const dropProps = canManage ? {
    onDragOver: (e) => {
      if (draggingId == null) return
      e.preventDefault()
      const index = indexAt(e.clientY)
      if (!over || indicator.index !== index) setIndicator({ key: colId, index })
    },
    onDragLeave: (e) => { if (!e.currentTarget.contains(e.relatedTarget)) setIndicator(null) },
    onDrop: (e) => {
      e.preventDefault()
      const index = indexAt(e.clientY)
      setIndicator(null)
      onDropAt(index)
      setDraggingId(null)
    },
  } : {}

  const startDrag = (e, req) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(req.id)); setTimeout(() => setDraggingId(req.id), 0) }
  const endDrag = () => { setDraggingId(null); setIndicator(null) }

  return (
    <div {...dropProps}
      style={{
        background: inLane ? 'var(--vfo-card)' : 'var(--vfo-tint)', border: `1px solid ${over ? 'var(--vfo-primary)' : 'var(--vfo-border-soft)'}`,
        borderRadius: '12px', padding: '12px', display: 'flex', flexDirection: 'column', gap: '10px', minWidth: 0,
        minHeight: tall ? '100%' : '90px', boxSizing: 'border-box',
      }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', flexWrap: 'wrap' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', minWidth: 0 }}>
          <span style={{ fontSize: '12.5px', fontWeight: 800, color: 'var(--vfo-muted)', textTransform: 'uppercase', letterSpacing: '0.6px' }}>{title}</span>
          <span style={{ fontSize: '12px', fontWeight: 700, padding: '1px 9px', borderRadius: '999px', background: 'var(--vfo-card)', border: '1px solid var(--vfo-border-chip)', color: 'var(--vfo-muted)' }}>{cards.length}</span>
          {onAdd && (
            <button type="button" onClick={onAdd} title="Add a task here" aria-label="Add a task here"
              style={{ width: '24px', height: '24px', borderRadius: '6px', border: '1px solid var(--vfo-border-strong)', background: 'var(--vfo-card)', color: 'var(--vfo-link)', fontSize: '16px', fontWeight: 700, lineHeight: 1, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 0, fontFamily: 'Inter, sans-serif' }}>
              +
            </button>
          )}
        </span>
        {onResort && cards.length > 1 && (
          <button onClick={onResort} title="Put this column back in urgency + importance order" style={sortLink}>
            Sort by priority
          </button>
        )}
      </div>
      {/* The dragged row stays on the page, dimmed, so its dragend still fires. */}
      <div ref={listRef} style={{ minWidth: 0 }}>
        <ListTable columns={asList ? listColumns(compact) : narrowColumns(people, showDoneBy, cardFooter)} rows={cards} rowKey={(r) => r.id} empty="Nothing here"
          hideHeader={!asList}
          onRowClick={(r) => onOpen(r)}
          rowProps={(r) => ({
            'data-request-id': r.id,
            ...(canManage ? {
              draggable: true,
              onDragStart: (e) => startDrag(e, r),
              onDragEnd: endDrag,
              style: { cursor: 'grab', opacity: r.id === draggingId ? 0.4 : 1 },
            } : null),
          })} />
      </div>
      {after}
    </div>
  )
}

// Approved but unassigned's columns: the card's key details (title, who asked
// and when, departments, urgency, importance). No header sort: the order is the
// column's priority order, which a drag changes.
const faint = { color: 'var(--vfo-faint)' }
function listColumns(compact) {
  // Departments as words (Jake 2026-12-03: too many tags).
  const chips = (r) => ((r.departments || []).length
    ? <span style={{ fontSize: '12px', color: 'var(--vfo-ink)', overflowWrap: 'anywhere' }}>{departmentsText(r.departments)}</span>
    : null)
  const score = (label, v) => (v == null ? <span style={faint}>–</span> : <ScorePill label={label} value={v} numberOnly />)
  return [
    {
      key: 'title', label: 'Request', width: 'minmax(0, 1fr)',
      render: (r) => (
        <span style={{ display: 'flex', flexDirection: 'column', gap: '6px', minWidth: 0 }}>
          {/* Dark text, not link blue: it isn't a link (Jake 2026-12-03). */}
          <span style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
            <RowLabels request={r} />
            <span style={{ fontWeight: 600, color: 'var(--vfo-ink)', overflowWrap: 'anywhere' }}>{r.title}</span>
            <span style={{ fontSize: '11px', color: 'var(--vfo-muted)' }}>{r.requester_name} · {formatDate(r.requested_on, '–')}</span>
          </span>
          {compact && (r.departments || []).length > 0 && (
            <span style={{ fontSize: '11px', color: 'var(--vfo-muted)' }}>Department: <span style={{ color: 'var(--vfo-ink)', fontWeight: 600 }}>{departmentsText(r.departments)}</span></span>
          )}
        </span>
      ),
    },
    ...(compact ? [] : [{ key: 'departments', label: 'Departments', width: 'minmax(140px, 0.8fr)', render: (r) => chips(r) || <span style={faint}>–</span> }]),
    { key: 'urgency', label: compact ? <span title="Urgency">Urg.</span> : 'Urgency', width: compact ? '40px' : '80px', align: 'center', render: (r) => score('Urgency', r.urgency) },
    { key: 'importance', label: compact ? <span title="Importance">Imp.</span> : 'Importance', width: compact ? '40px' : '90px', align: 'center', render: (r) => score('Importance', r.importance) },
  ]
}

// The lanes, Ready to announce and Live (Jake 2026-12-08): the same row as
// Approved but unassigned, in one column. Under the title and "requester · date"
// sit the department, then Urg. / Imp. (a task: its due date), then whatever this
// column needs: From (a task someone else gave you), Done by and Live (the
// pools), the amber "Needs its write-up", and the row's button.
const small = { fontSize: '11px', color: 'var(--vfo-muted)', overflowWrap: 'anywhere' }
const strong = { color: 'var(--vfo-ink)', fontWeight: 600 }
function narrowColumns(people, showDoneBy, cardFooter) {
  return [{
    key: 'title', label: 'Request', width: 'minmax(0, 1fr)',
    render: (r) => {
      const task = isTask(r)
      const from = task && r.requester_admin_id !== r.assignee_admin_id ? (people[r.requester_admin_id] || 'a former admin') : null
      const doneBy = showDoneBy && r.assignee_admin_id != null ? people[r.assignee_admin_id] : null
      const liveOn = r.progress === 'live' && r.live_at ? formatDate(String(r.live_at).slice(0, 10), '–') : null
      // Requests and dev tasks alike (Jake 2026-12-04): in Ready to announce, or Big
      // news anywhere. Not in Review any more (2026-12-15): most items go straight
      // to Live, which needs none.
      const needsWriteup = !isNonPortal(r) && !String(r.announcement || '').trim()
        && (r.progress === 'ready_to_announce' || r.release_importance === 'big')
      const footer = cardFooter ? cardFooter(r) : null
      return (
        <span style={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0 }}>
          <span style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
            <RowLabels request={r} />
            <span style={{ fontWeight: 600, color: 'var(--vfo-ink)', overflowWrap: 'anywhere' }}>{r.title}</span>
            <span style={small}>{r.requester_name || 'A former admin'} · {formatDate(r.requested_on, '–')}</span>
          </span>
          {(r.departments || []).length > 0 && (
            <span style={small}>Department: <span style={strong}>{departmentsText(r.departments)}</span></span>
          )}
          {task
            ? (r.due_on && <span style={small}>Due: <DueChip request={r} /></span>)
            : (
              <span style={small}>
                Urg. <ScorePill label="Urgency" value={r.urgency} numberOnly />
                <span style={{ color: 'var(--vfo-faint)' }}>{'  ·  '}</span>
                Imp. <ScorePill label="Importance" value={r.importance} numberOnly />
              </span>
            )}
          {from && <span style={small}>From: <span style={strong}>{from}</span></span>}
          {doneBy && <span style={small}>Done by: <span style={strong}>{doneBy}</span></span>}
          {liveOn && <span style={small}>Live: <span style={strong}>{liveOn}</span></span>}
          {needsWriteup && <span style={{ fontSize: '11px', color: '#c98a14', fontWeight: 700 }}>Needs its write-up</span>}
          {footer && <span onClick={(e) => e.stopPropagation()} draggable onDragStart={(e) => { e.preventDefault(); e.stopPropagation() }} style={{ marginTop: '2px', cursor: 'default' }}>{footer}</span>}
        </span>
      )
    },
  }]
}

// The line above a row's title: DEV TASK or NON-PORTAL TASK, and BIG NEWS, small
// capitals, nothing at all for a plain request.
function RowLabels({ request: r }) {
  const task = isTask(r)
  const big = r.release_importance === 'big'
  if (!task && !big) return null
  return (
    <span style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0 6px', lineHeight: 1.3 }}>
      {task && <KindLabel request={r} />}
      {task && big && <span style={{ fontSize: '11px', color: 'var(--vfo-faint)' }}>·</span>}
      <BigNewsLabel request={r} />
    </span>
  )
}
