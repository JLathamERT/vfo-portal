import { useEffect, useMemo, useState } from 'react'
import { callApi } from '../../../lib/api'
import { formatDate } from '../../../lib/dates'
import { useIsPhone } from '../../../lib/useMediaQuery'
import { BackLink, PageHeading } from '../../shared/ProfileKit'
import SubTabs from '../../shared/SubTabs'
import NotReadyCard from '../../shared/NotReadyCard'
import ListTable, { ListName, ListText, LIST_PAGE_MAX_WIDTH, listSearchStyle } from '../../shared/ListTable'
import { SearchFilterSkeleton, Skeleton, TableSkeleton } from '../../shared/Skeleton'
import { SortSelect, useHeaderSort } from '../ListFilterButton'
import Tag from '../../shared/Tag'
import { AMBER } from '../../shared/statusColors'
import { useTimeOffStatus } from './useTimeOffStatus'
import { hoursAndDays } from './timeOffFormat'
import TimeOffPersonPage from './TimeOffPersonPage'
import TimeOffSettings from './TimeOffSettings'
import TimeOffTeamCalendar from './TimeOffTeamCalendar'

// More > Time Off (Workbench card "Team Time Off (PTO) tab", 2026-12-28). A Section
// page: the heading, the sub-tab pills, then the open tab. Managers (Jena and the
// superadmins) get Team, Calendar, My time off and Settings and land on Team; every
// other admin gets My time off and Calendar and lands on My time off. The server
// refuses every manager action to anyone else, whatever is drawn here.

const TAB_KEY = 'timeOffTab1'
const VIEW_KEY = 'timeOffTeamView1'

const MANAGER_TABS = [
  { key: 'team', label: 'Team' },
  { key: 'calendar', label: 'Calendar' },
  { key: 'mine', label: 'My time off' },
  { key: 'settings', label: 'Settings' },
]
const TEAM_TABS = [
  { key: 'mine', label: 'My time off' },
  { key: 'calendar', label: 'Calendar' },
]

export default function TimeOffPage({ link = null, onLinkUsed }) {
  const status = useTimeOffStatus()
  const tabs = status.isManager ? MANAGER_TABS : TEAM_TABS
  const [picked, setPicked] = useState(() => { try { return sessionStorage.getItem(TAB_KEY) || '' } catch { return '' } })
  const active = tabs.some(t => t.key === picked) ? picked : tabs[0].key
  // The person open on the Team tab: { email } from a row, { requestId } from a bell.
  const [open, setOpen] = useState(null)
  // A bell's request on My time off (an ordinary admin's answer or change bell).
  const [mineLink, setMineLink] = useState(null)
  function pick(key) {
    setPicked(key)
    try { sessionStorage.setItem(TAB_KEY, key) } catch { /* private mode */ }
  }

  // A Time Off bell (?tab=time_off&request=): managers get that person's page on the
  // Team tab, anyone else their own page. Waiting requests sit on top of the page.
  useEffect(() => {
    if (!link || !status.known || !status.enabled) return
    if (status.isManager) {
      pick('team')
      setOpen({ requestId: link.id, at: link.at })
    } else {
      pick('mine')
      setMineLink(link)
    }
    onLinkUsed?.()
  }, [link, status.known, status.enabled, status.isManager])

  return (
    <div style={{ padding: '24px', maxWidth: LIST_PAGE_MAX_WIDTH, margin: '0 auto' }}>
      <PageHeading eyebrow="More" title="Time Off" />
      {!status.known ? (
        <>
          <div style={{ display: 'flex', gap: '8px', marginBottom: '18px' }}>
            {[80, 90, 110, 90].map((w, i) => <Skeleton key={i} width={w} height={36} style={{ borderRadius: '99px' }} />)}
          </div>
          <TeamListSkeleton />
        </>
      ) : !status.enabled ? (
        <NotReadyCard title="Time Off is switched off">It can be turned on in More &gt; Feature Switches.</NotReadyCard>
      ) : (
        <>
          <SubTabs tabs={tabs} active={active} onChange={key => { setOpen(null); setMineLink(null); pick(key) }} />
          {active === 'team' && (open ? (
            <>
              <BackLink onClick={() => setOpen(null)}>Back to the team</BackLink>
              <TimeOffPersonPage key={open.email || `r${open.requestId}-${open.at}`} email={open.email || null} requestId={open.requestId || null} isManager />
            </>
          ) : <TeamList onOpen={email => setOpen({ email })} />)}
          {active === 'mine' && <TimeOffPersonPage key={mineLink ? `r${mineLink.id}-${mineLink.at}` : 'me'} requestId={mineLink?.id || null} isManager={status.isManager} />}
          {active === 'calendar' && <TimeOffTeamCalendar isManager={status.isManager} />}
          {active === 'settings' && <TimeOffSettings />}
        </>
      )}
    </div>
  )
}

function TeamListSkeleton() {
  return (
    <>
      <SearchFilterSkeleton boxes={[150]} height={38} />
      <TableSkeleton cols="minmax(220px, 1.4fr) 1fr 1fr 140px" rows={6} pad="13px 18px" />
    </>
  )
}

const SORT_OPTIONS = [
  { value: 'az', label: 'Name: A to Z' },
  { value: 'za', label: 'Name: Z to A' },
  { value: 'pto', label: 'PTO left: Least' },
  { value: 'next', label: 'Next day off: Soonest' },
]

function readView(fallback) {
  try {
    const v = JSON.parse(sessionStorage.getItem(VIEW_KEY) || 'null')
    return v && typeof v === 'object' ? { ...fallback, ...v } : fallback
  } catch { return fallback }
}

// The managers' Team list: one row per admin login. A row opens that person's page;
// the tag marks the one thing that needs Jena.
function TeamList({ onOpen }) {
  const isPhone = useIsPhone()
  const [people, setPeople] = useState([])
  const [year, setYear] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [initialView] = useState(() => readView({ search: '', sort: 'az', colSort: null }))
  const [search, setSearch] = useState(initialView.search)
  const [sort, setSort] = useState(initialView.sort)
  const headerSort = useHeaderSort(initialView.colSort)

  useEffect(() => {
    let live = true
    callApi('time_off_list', {}).then(data => {
      if (!live) return
      if (data?.error) throw new Error(data.error)
      setPeople(data.people || [])
      setYear(data.year ?? null)
      setError('')
    }).catch(err => { if (live) setError(err.message || 'Could not load the team') })
      .finally(() => { if (live) setLoading(false) })
    return () => { live = false }
  }, [])

  useEffect(() => {
    try { sessionStorage.setItem(VIEW_KEY, JSON.stringify({ search, sort, colSort: headerSort.sort })) } catch { /* private mode */ }
  }, [search, sort, headerSort.sort])

  const q = search.trim().toLowerCase()
  const rows = useMemo(() => {
    const list = people.filter(p => !q || p.name.toLowerCase().includes(q) || p.email.includes(q))
    const byName = (a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase())
    const num = v => (v == null ? Infinity : v)
    switch (sort) {
      case 'za': return list.sort((a, b) => byName(b, a))
      case 'pto': return list.sort((a, b) => num(a.pto_left) - num(b.pto_left) || byName(a, b))
      case 'next': return list.sort((a, b) => String(a.next_day_off || '9999').localeCompare(String(b.next_day_off || '9999')) || byName(a, b))
      default: return list.sort(byName)
    }
  }, [people, q, sort])

  if (loading) return <TeamListSkeleton />

  const columns = [
    { key: 'name', label: 'Name', width: 'minmax(220px, 1.4fr)', get: p => p.name, render: p => (
      <span style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flexWrap: 'wrap' }}>
        <ListName>{p.name}</ListName>
        {p.waiting > 0 && <Tag color={AMBER}>{p.waiting} waiting</Tag>}
        {p.sick_to_confirm > 0 && <Tag color={AMBER}>Sick day to confirm</Tag>}
      </span>
    ) },
    // The hours are this year's when it is open, else the next open year's: the header says which.
    { key: 'pto', label: year ? `PTO left in ${year}` : 'PTO left', width: '1fr', type: 'number', get: p => p.pto_left ?? -Infinity, render: p => <ListText>{p.pto_left == null ? '—' : hoursAndDays(p.pto_left)}</ListText> },
    { key: 'sick', label: year ? `Sick leave left in ${year}` : 'Sick leave left', width: '1fr', type: 'number', get: p => p.sick_left ?? -Infinity, render: p => <ListText>{p.sick_left == null ? '—' : hoursAndDays(p.sick_left)}</ListText> },
    { key: 'next', label: 'Next day off', width: '140px', type: 'date', get: p => p.next_day_off || '', render: p => <ListText>{formatDate(p.next_day_off, '—')}</ListText> },
  ]

  return (
    <>
      {error && <div style={{ fontSize: '13px', color: '#d93025', marginBottom: '12px' }}>{error}</div>}
      <div style={{ display: 'flex', gap: '10px', marginBottom: '16px', flexWrap: 'wrap', alignItems: 'center' }}>
        <input type="search" name="search" autoComplete="off" placeholder="Search by name or email..." value={search} onChange={e => setSearch(e.target.value)} style={{ ...listSearchStyle, flex: isPhone ? '1 1 100%' : 1, minWidth: isPhone ? 0 : '240px' }} />
        <SortSelect value={sort} onChange={v => { setSort(v); headerSort.reset() }} options={SORT_OPTIONS} />
      </div>
      <ListTable
        columns={columns}
        rows={rows}
        rowKey={p => p.email}
        onRowClick={p => onOpen(p.email)}
        headerSort={headerSort}
        minWidth="760px"
        empty={people.length === 0 ? 'No admin logins yet.' : 'Nobody matches the search.'}
      />
    </>
  )
}
