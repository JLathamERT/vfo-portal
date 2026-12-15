import { useCallback, useEffect, useState } from 'react'
import { callApi } from '../../../lib/api'
import { btnOutline, btnSecondary, btnState, BTN_SMALL } from '../../shared/buttonStyles'
import ListTable, { ListName, ListText } from '../../shared/ListTable'
import { PortalBacklogArchiveRowsSkeleton } from '../../shared/skeletons'
import { formatDateTime } from '../../../lib/dates'
import { parseColumn } from './backlogModel'

// Completed work (Jake 2026-12-15): the non-portal tasks Jake and Paxton have
// finished, newest first, with when each was added, started and completed. Only
// they can open it (the server refuses anyone else); the team's Archive never
// shows these. Put back returns one to the column it was completed from.
const startedAt = (r) => (r.events || []).find((e) => e.kind === 'moved' && parseColumn(e.to_value).progress === 'working')?.created_at || null

export default function CompletedWork({ people, reloadKey, busyId, onOpen, onPutBack, onBack, onLoaded }) {
  const [offset, setOffset] = useState(0)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setError('')
    try {
      const d = await callApi('portal_completed_work_load', { offset })
      if (d.error) throw new Error(d.error)
      setData(d)
      onLoaded?.(d.requests || [])
    } catch (e) {
      setError(e.message || 'Could not load the completed work')
    }
  }, [offset, onLoaded])
  useEffect(() => { load() }, [load, reloadKey])

  const total = data?.total || 0
  const pageSize = data?.page_size || 100
  const when = (v) => <ListText style={{ color: 'var(--vfo-muted)' }}>{formatDateTime(v, '–')}</ListText>
  const columns = [
    { key: 'title', label: 'Task', width: 'minmax(0, 1fr)', get: (r) => r.title, render: (r) => (
      <span style={{ display: 'block', minWidth: 0 }}>
        <ListName>{r.title}</ListName>
        {r.request_text && <span style={{ fontSize: '12.5px', color: 'var(--vfo-ink-soft)', marginTop: '3px', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', overflowWrap: 'anywhere' }}>{r.request_text}</span>}
      </span>
    ) },
    { key: 'who', label: 'Done by', width: '140px', get: (r) => people[r.assignee_admin_id] || '', render: (r) => <ListText>{people[r.assignee_admin_id] || 'A former admin'}</ListText> },
    { key: 'added', label: 'Added', width: '150px', type: 'date', get: (r) => r.created_at, render: (r) => when(r.created_at) },
    { key: 'started', label: 'Started', width: '150px', type: 'date', get: startedAt, render: (r) => when(startedAt(r)) },
    { key: 'completed', label: 'Completed', width: '150px', type: 'date', get: (r) => r.archived_at, render: (r) => when(r.archived_at) },
    { key: 'action', label: '', width: '90px', align: 'right', stop: true, render: (r) => (
      <button style={{ ...btnState(btnOutline, busyId === r.id), ...BTN_SMALL }} disabled={busyId === r.id} onClick={() => onPutBack(r)}>Put back</button>
    ) },
  ]

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap', marginBottom: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--vfo-muted)', textTransform: 'uppercase', letterSpacing: '0.8px' }}>Completed work</span>
          <span style={{ fontSize: '11px', fontWeight: 700, padding: '3px 10px', borderRadius: '999px', background: 'var(--vfo-tint)', border: '1px solid var(--vfo-border-chip)', color: 'var(--vfo-muted)' }}>{total}</span>
          <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--vfo-faint)' }}>Non-portal tasks. Only Jake and Paxton can see this list.</span>
        </div>
        <button style={btnSecondary} onClick={onBack}>Back to the board</button>
      </div>
      {error && <div style={{ color: '#e74c3c', fontSize: '13px', fontWeight: 600, marginBottom: '10px' }}>{error}</div>}
      {!data && !error && <PortalBacklogArchiveRowsSkeleton />}
      {data && <ListTable columns={columns} rows={data.requests || []} rowKey={(r) => r.id} onRowClick={(r) => onOpen(r)} minWidth="900px" empty="No completed non-portal tasks yet." />}
      {total > pageSize && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '12px', gap: '8px' }}>
          <button style={btnState(btnSecondary, offset === 0)} disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - pageSize))}>Newer</button>
          <span style={{ fontSize: '12px', color: 'var(--vfo-faint)' }}>{offset + 1}–{Math.min(total, offset + pageSize)} of {total}</span>
          <button style={btnState(btnSecondary, offset + pageSize >= total)} disabled={offset + pageSize >= total} onClick={() => setOffset(offset + pageSize)}>Older</button>
        </div>
      )}
    </div>
  )
}
