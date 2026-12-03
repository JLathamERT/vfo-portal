import { useMemo, useRef, useState } from 'react'
import { useMediaQuery } from '../../../lib/useMediaQuery'
import { btnSecondary } from '../../shared/buttonStyles'
import BacklogCard from './BacklogCard'
import ListTable from '../../shared/ListTable'
import { miniTabStyle } from '../../shared/SubTabs'
import ScorePill from './ScorePill'
import BigNewsBadge from './BigNewsBadge'
import { departmentsText } from './portalDepartments'
import { formatDate } from '../../../lib/dates'
import { LANE_COLUMNS, LIVE_BOARD_DAYS, PROGRESS_LABELS, bySortKey, isPool, liveWithin } from './backlogModel'

// The Tasks tab, per Paxton's sketch: Approved but unassigned on the left (a
// house-style list since Jake 2026-12-03; the lanes and pools stay cards), the
// superadmin lanes (To do / Working on / Review) stacked in the middle, then the
// shared Ready to announce and Live pools (Live: Backlog 5a) on the right. Below
// 1280px the tall columns sit above and below the lanes, Live under Ready to
// announce; below 768px one lane shows at a time.
//
// Dragging a card into another column lets the server place it by priority; a
// drag up or down inside one column saves that position. A drag from Ready to
// announce into Live asks for the announced date first (the panel's move).
const colKey = (progress, assignee) => `${progress}:${isPool(progress) ? '' : (assignee ?? '')}`

// `onAddTask(assigneeId)` (superadmins, Backlog 4b / 4c): a "+" on each lane's
// To do opens the task form with that lane picked. `onAnnounce(r)` opens Mark as
// announced on a Ready to announce card; `onArchive(r)` archives a Live one.
// No likes here (Jake 2026-12-03): they are for choosing what to approve, so
// they live on the Requests tab. Live shows its last 14 days; `onShowWhatsNew`
// opens What's new, which holds the older ones.
export default function BacklogBoard({ requests, assignees, people, canManage, onOpen, onMove, onResort, onAnnounce, onArchive, onAddTask, onShowWhatsNew }) {
  const wide = useMediaQuery('(min-width: 1280px)')
  const tablet = useMediaQuery('(min-width: 768px)')
  const [laneId, setLaneId] = useState(null)
  const [draggingId, setDraggingId] = useState(null)
  const [indicator, setIndicator] = useState(null) // { key, index }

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
  const footerBtn = { ...btnSecondary, padding: '5px 12px', fontSize: '12px' }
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

// `asList`: the cards are rows of a ListTable (Approved but unassigned, Jake
// 2026-12-03). A drop lands before the row under the pointer, and the column's
// border lights up instead of the between-cards line. `compact`: the narrow
// version. `after`: a line under the cards (Live's "older on What's new").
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

  const visible = cards.filter((c) => c.id !== draggingId)
  const line = <div style={{ height: '3px', borderRadius: '2px', background: 'var(--vfo-primary)', margin: '-3px 0' }} />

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
            <button type="button" onClick={onAdd} title="Add a dev task here" aria-label="Add a dev task here"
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
      {asList ? (
        // The dragged row stays on the page, dimmed, so its dragend still fires.
        <div ref={listRef} style={{ minWidth: 0 }}>
          <ListTable columns={listColumns(compact)} rows={cards} rowKey={(r) => r.id} empty="Nothing here"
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
      ) : (
        <div ref={listRef} style={{ display: 'flex', flexDirection: 'column', gap: '10px', minWidth: 0 }}>
          {visible.length === 0 && !over && <div style={{ fontSize: '13px', color: 'var(--vfo-faint)', padding: '8px 2px' }}>Nothing here</div>}
          {/* The dragged card stays on the page, only hidden: a drop outside every
              column still ends the drag on it (dragend), so it snaps back. Taking it
              off the page lost that event and the card vanished until a reload. */}
          {cards.map((r) => {
            const hidden = r.id === draggingId
            const i = hidden ? -1 : visible.indexOf(r)
            return (
              <div key={r.id} style={{ display: hidden ? 'none' : 'flex', flexDirection: 'column', gap: '10px' }}>
                {!hidden && over && indicator.index === i && line}
                <BacklogCard request={r} people={people} onOpen={onOpen} showDoneBy={showDoneBy}
                  draggable={canManage} onDragStart={startDrag} onDragEnd={endDrag}
                  footer={cardFooter ? cardFooter(r) : null} />
              </div>
            )
          })}
          {over && indicator.index >= visible.length && line}
        </div>
      )}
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
            <span style={{ fontWeight: 600, color: 'var(--vfo-ink)', overflowWrap: 'anywhere' }}>
              {r.release_importance === 'big' && <><BigNewsBadge request={r} />{' '}</>}{r.title}
            </span>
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
