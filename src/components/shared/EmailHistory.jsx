import { useEffect, useMemo, useRef, useState } from 'react'
import { callApi } from '../../lib/api'
import { formatDateTime } from '../../lib/dates'
import ListTable, { ListName, ListText, listSearchStyle } from './ListTable'
import ListFilterButton, { useHeaderSort } from '../admin/ListFilterButton'
import { ListHeader } from './TrackKit'
import { ListHeaderSkeleton, SearchFilterSkeleton, TableSkeleton } from './skeletons'
import { pipelineLabel } from './notificationPipeline'
import { ClientNameLink, MemberNameLink } from './personLinks'
import { btnOutline, btnState, BTN_SMALL } from './buttonStyles'
import Tag from './Tag'
import EmailViewer from './EmailViewer'

// Email history (2026-12-23, Portal Backlog #56): a list of saved emails, admin side.
//   scope="member" memberNumber   Profile ▾ Emails on a member
//   scope="client" clientId       Profile ▾ Emails on a client
//   scope="all" tab               More ▾ Sent Emails (tab: all | no_match | drafts)
// The server sorts, searches and filters the whole history (emails_list) and sends
// 100 rows at a time with "Show more", so the table never re-sorts only what is
// loaded (ListTable `presorted`). A row opens the email (EmailViewer).

const NO_MATCH_AMBER = '#8a5a00'
const DRAFT_AMBER = '#8a5a00'
const PROGRAM_NAMES = { PARTNERSHIP_FAST_TRACK: 'Partnership Fast Track', MEMBER_MEMBERSHIP_FEES: 'Membership fees', SDP_ATSG: 'SDP ATSG', VFO_CERTIFIED: 'VFO Certified', VFO_SPECIALIST_REVENUE: 'Specialist revenue' }
const programName = p => PROGRAM_NAMES[p] || pipelineLabel(p)
const STATUS_WORDS = { sent: 'Sent', draft: 'Draft', discarded: 'Discarded' }
const HAND = 'Written by hand in Gmail'

const clip = (
  <svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <path d="M21 11l-9 9a5 5 0 0 1-7-7l9-9a3.5 3.5 0 0 1 5 5l-9 9a2 2 0 0 1-3-3l8-8" />
  </svg>
)

function DateCell({ row }) {
  const [day, ...time] = formatDateTime(row.at).split(' ')
  return (
    <span style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
      <ListText style={{ fontWeight: 600 }}>{day}</ListText>
      <span style={{ fontSize: '11px', color: 'var(--vfo-muted)' }}>{row.status === 'sent' ? time.join(' ') : 'Not sent'}</span>
    </span>
  )
}

function FiledUnder({ people }) {
  if (!people?.length) return <Tag color={NO_MATCH_AMBER}>No match</Tag>
  const shown = people.slice(0, 2)
  return (
    <span style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0, fontSize: '12px' }}>
      {shown.map(p => (
        <span key={`${p.type}:${p.member_number ?? p.client_id}`} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {p.type === 'member'
            ? <MemberNameLink memberNumber={p.member_number} style={{ fontWeight: 600 }}>{p.name}</MemberNameLink>
            : <ClientNameLink clientId={p.client_id} style={{ fontWeight: 600 }}>{p.name}</ClientNameLink>}
        </span>
      ))}
      {people.length > 2 && <span style={{ color: 'var(--vfo-muted)' }}>and {people.length - 2} more</span>}
    </span>
  )
}

export function EmailHistorySkeleton({ all = false }) {
  return (
    <div>
      <ListHeaderSkeleton width={120} />
      <SearchFilterSkeleton boxes={[84]} height={40} />
      <TableSkeleton cols={all ? '120px 2.2fr 1.2fr 1.2fr 1.3fr 80px' : '120px 2.4fr 1.2fr 1.2fr 60px 80px'} rows={6} minWidth="860px" pad="11px 18px" twoLine />
    </div>
  )
}

export default function EmailHistory({ scope, memberNumber, clientId, tab = 'all', title = 'Emails' }) {
  const all = scope === 'all'
  const [data, setData] = useState(null)        // { rows, total, has_more, pipelines, last_check_at }
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [moreBusy, setMoreBusy] = useState(false)
  const [search, setSearch] = useState('')
  const [term, setTerm] = useState('')
  const [filter, setFilter] = useState({})
  const [pipelines, setPipelines] = useState([])
  const [open, setOpen] = useState(null)
  const headerSort = useHeaderSort({ key: 'at', dir: 'desc' })
  const sort = headerSort.sort || { key: 'at', dir: 'desc' }
  const reqRef = useRef(0)

  useEffect(() => {
    const t = setTimeout(() => setTerm(search.trim()), 300)
    return () => clearTimeout(t)
  }, [search])

  const labelToPipe = useMemo(() => Object.fromEntries(pipelines.map(p => [programName(p), p])), [pipelines])
  const groups = [
    ...(!all ? [{ key: 'role', label: 'On the email as', options: ['To', 'Cc'] }] : []),
    { key: 'status', label: 'Status', options: tab === 'drafts' ? ['Draft', 'Discarded'] : ['Sent', 'Draft'] },
    ...(pipelines.length ? [{ key: 'program', label: 'Program', options: pipelines.map(programName) }] : []),
    { key: 'hand', label: 'Written by hand', options: [HAND] },
  ].map(g => ({ ...g, get: () => null }))

  const serverFilter = useMemo(() => {
    const one = (k) => (filter[k]?.length === 1 ? filter[k][0].toLowerCase() : null)
    return {
      role: one('role'),
      status: one('status'),
      pipelines: (filter.program || []).map(l => labelToPipe[l]).filter(Boolean),
      hand: (filter.hand || []).length > 0,
    }
  }, [filter, labelToPipe])

  const request = (offset) => callApi('emails_list', {
    scope, member_number: memberNumber, client_id: clientId, tab,
    search: term, filter: serverFilter, sort, offset,
  })

  useEffect(() => {
    if (scope === 'member' && !memberNumber) return
    if (scope === 'client' && !clientId) return
    const id = ++reqRef.current
    setBusy(true); setError('')
    request(0)
      .then(res => {
        if (id !== reqRef.current) return
        if (res?.error) { setError(res.error); return }
        setData(res)
        if (res?.pipelines) setPipelines(res.pipelines)
      })
      .catch(err => { if (id === reqRef.current) setError(err?.message || 'The emails could not be loaded.') })
      .finally(() => { if (id === reqRef.current) setBusy(false) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, memberNumber, clientId, tab, term, JSON.stringify(serverFilter), sort.key, sort.dir])

  async function showMore() {
    if (!data || moreBusy) return
    const id = reqRef.current
    setMoreBusy(true)
    try {
      const res = await request(data.rows.length)
      if (id !== reqRef.current) return
      if (res?.error) setError(res.error)
      else setData(d => ({ ...d, rows: [...d.rows, ...(res.rows || [])], total: res.total, has_more: res.has_more }))
    } catch (err) { setError(err?.message || 'More emails could not be loaded.') }
    finally { setMoreBusy(false) }
  }

  if (!data && !error) return <EmailHistorySkeleton all={all} />

  const rows = data?.rows || []
  const filtered = !!term || Object.values(filter).some(v => v?.length)
  const columns = [
    { key: 'at', label: 'Date sent', width: '120px', get: r => r.at, type: 'date', render: r => <DateCell row={r} /> },
    { key: 'subject', label: 'Subject', width: all ? '2.2fr' : '2.4fr', render: r => (
      <ListName sub={[r.hand ? HAND : null, !all && r.roles?.length === 1 && r.roles[0] === 'cc' ? 'Copied on it' : null].filter(Boolean).join(' · ') || null}>{r.subject}</ListName>
    ) },
    { key: 'to', label: 'To', width: '1.2fr', get: r => r.to?.[0] || '', render: r => <ListText>{r.to?.join(', ')}</ListText> },
    { key: 'cc', label: 'Cc', width: '1.2fr', get: r => r.cc?.[0] || '', render: r => <ListText>{r.cc?.join(', ')}</ListText> },
    ...(all
      ? [{ key: 'filed', label: 'Filed under', width: '1.3fr', stop: true, render: r => <FiledUnder people={r.filed_under} /> }]
      : [{ key: 'files', label: 'Files', width: '60px', render: r => (r.files
          ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '12px', color: 'var(--vfo-muted)' }}>{clip}{r.files}</span>
          : <ListText />) }]),
    { key: 'status', label: 'Status', width: '80px', render: r => (r.status === 'draft'
      ? <Tag color={DRAFT_AMBER}>Draft</Tag>
      : <ListText style={r.status === 'discarded' ? { color: 'var(--vfo-muted)' } : undefined}>{STATUS_WORDS[r.status] || r.status}</ListText>) },
  ]

  const emptyLine = filtered ? 'No emails match the current search or filters.'
    : all && tab === 'no_match' ? 'Every saved email is filed under a member or client.'
    : all && tab === 'drafts' ? 'No drafts are waiting to be sent.'
    : all ? 'No emails saved yet. Every email the portal sends is saved here from now on.'
    : 'No emails saved yet. Emails sent to or copying them are saved here from now on.'

  return (
    <div>
      <ListHeader title={title} count={data?.total ?? 0} />
      {error && (
        <div style={{ marginBottom: '12px', padding: '10px 14px', borderRadius: '8px', fontSize: '13px', background: 'rgba(231,76,60,0.1)', color: '#e74c3c', border: '1px solid rgba(231,76,60,0.3)' }}>{error}</div>
      )}
      <div style={{ display: 'flex', gap: '10px', marginBottom: '16px', flexWrap: 'wrap' }}>
        <input type="search" name="search" autoComplete="off" placeholder="Search subject, To or Cc..." style={listSearchStyle} value={search} onChange={e => setSearch(e.target.value)} />
        <ListFilterButton groups={groups} value={filter} onChange={setFilter} />
      </div>
      <div style={{ opacity: busy ? 0.55 : 1, transition: 'opacity 0.15s' }}>
        <ListTable
          rows={rows}
          rowKey={r => r.id}
          presorted
          headerSort={headerSort}
          minWidth="860px"
          empty={emptyLine}
          onRowClick={r => setOpen([{ id: r.id, subject: r.subject, status: r.status, at: r.at }])}
          columns={columns}
        />
      </div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', marginTop: '12px', flexWrap: 'wrap', fontSize: '12.5px', color: 'var(--vfo-muted)' }}>
        <span>
          {all && tab === 'no_match' ? '"No match" means nobody on To or Cc is a member or client. Only the team can see these.'
            : 'Newest first. Click Date sent, To or Cc to sort. Click a row to open the email.'}
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          {all && data?.last_check_at && <span>Checked for new sent mail {formatDateTime(data.last_check_at)}</span>}
          {data?.has_more && (
            <button type="button" onClick={showMore} disabled={moreBusy} style={btnState({ ...btnOutline, ...BTN_SMALL }, moreBusy)}>
              {moreBusy ? 'Loading…' : `Show more (${rows.length} of ${data.total})`}
            </button>
          )}
        </span>
      </div>
      {open && <EmailViewer items={open} onClose={() => setOpen(null)} />}
    </div>
  )
}
