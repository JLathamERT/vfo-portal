import { useEffect, useMemo, useState } from 'react'
import { callApi } from '../../lib/api'
import { formatDate } from '../../lib/dates'
import { useIsPhone } from '../../lib/useMediaQuery'
import { btnPrimary } from '../shared/buttonStyles'
import { PageHeading } from '../shared/ProfileKit'
import ListTable, { ListName, ListText, ONE_LINE, listSearchStyle } from '../shared/ListTable'
import { AdvisorOnboardingListSkeleton } from '../shared/Skeleton'
import ListFilterButton, { matchesFilter, SortSelect, useHeaderSort } from './ListFilterButton'
import NominationForm from './vfoCertified/NominationForm'
import NominationDetail from './vfoCertified/NominationDetail'
import { STATUS_LABEL, STATUS_ORDER, StatusCell, typeLabel } from './vfoCertified/certShared'

// More > VFO Certified Nominations (Workbench card "VFO Certification Nomination
// Form", Jake 2026-12-15). Laid out like Advisor Onboarding: the Start button on
// top, the form opening under it, every nomination listed below. A row opens the
// nomination; a bell (?tab=vfo_certified&nomination=<id>) opens it straight away.
// The list carries no votes for anyone: the detail asks the server, which sends
// each person only what they may see.

const VIEW_KEY = 'vfoCertifiedListView1'
const SORT_OPTIONS = [
  { value: 'newest', label: 'Nominated: Newest' },
  { value: 'oldest', label: 'Nominated: Oldest' },
  { value: 'az', label: 'Member: A to Z' },
  { value: 'za', label: 'Member: Z to A' },
]

function readView(fallback) {
  try {
    const v = JSON.parse(sessionStorage.getItem(VIEW_KEY) || 'null')
    return v && typeof v === 'object' ? { ...fallback, ...v } : fallback
  } catch { return fallback }
}

export default function VfoCertifiedNominations({ link, onLinkUsed }) {
  const isPhone = useIsPhone()
  const [nominations, setNominations] = useState([])
  const [msmNames, setMsmNames] = useState([])
  const [defaultMsm, setDefaultMsm] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showNew, setShowNew] = useState(false)
  const [openId, setOpenId] = useState(null)

  async function loadList() {
    try {
      const data = await callApi('vfo_certified_list', {})
      setNominations(data.nominations || [])
      setMsmNames(data.msm_names || [])
      setDefaultMsm(data.default_msm || null)
      setError('')
    } catch (err) {
      setError(err.message || 'Could not load the nominations')
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { loadList() }, [])

  // A bell: open that nomination once, then hand the link back.
  useEffect(() => {
    if (!link?.id) return
    setOpenId(link.id)
    setShowNew(false)
    onLinkUsed?.()
  }, [link])

  const defaultView = { search: '', filter: {}, sort: 'newest', colSort: null }
  const [initialView] = useState(() => readView(defaultView))
  const [search, setSearch] = useState(initialView.search)
  const [listFilter, setListFilter] = useState(initialView.filter || {})
  const [listSort, setListSort] = useState(initialView.sort)
  const headerSort = useHeaderSort(initialView.colSort)
  useEffect(() => {
    try { sessionStorage.setItem(VIEW_KEY, JSON.stringify({ search, filter: listFilter, sort: listSort, colSort: headerSort.sort })) } catch { /* private mode */ }
  }, [search, listFilter, listSort, headerSort.sort])

  const filterGroups = [
    { key: 'status', label: 'Status', options: STATUS_ORDER.map(s => STATUS_LABEL[s]), get: n => STATUS_LABEL[n.status] },
    { key: 'type', label: 'Type', options: ['Advisor', 'Accountant'], get: n => typeLabel(n.member_category) },
    { key: 'msm', label: 'MSM', options: [...new Set([...msmNames, ...nominations.map(n => n.msm_name)])].filter(Boolean), get: n => n.msm_name },
  ]

  const q = search.trim().toLowerCase()
  const rows = useMemo(() => {
    const list = nominations
      .filter(n => !q || [n.member_name, n.msm_name, n.created_by_name, n.member_number].some(v => String(v || '').toLowerCase().includes(q)))
      .filter(n => matchesFilter(n, filterGroups, listFilter))
    const at = n => `${n.nomination_date || ''} ${n.created_at || ''}`
    switch (listSort) {
      case 'oldest': return list.sort((a, b) => at(a).localeCompare(at(b)))
      case 'az': return list.sort((a, b) => a.member_name.toLowerCase().localeCompare(b.member_name.toLowerCase()))
      case 'za': return list.sort((a, b) => b.member_name.toLowerCase().localeCompare(a.member_name.toLowerCase()))
      default: return list.sort((a, b) => at(b).localeCompare(at(a)))
    }
  }, [nominations, q, listFilter, listSort, msmNames])

  if (openId) {
    return (
      <NominationDetail
        id={openId}
        onBack={() => { setOpenId(null); loadList() }}
        onChanged={loadList}
      />
    )
  }

  const columns = [
    { key: 'member', label: 'Member', width: 'minmax(200px, 1fr)', get: n => n.member_name, render: n => (
      <span style={{ display: 'flex', alignItems: 'baseline', gap: '8px', minWidth: 0, flexWrap: 'wrap' }}>
        <ListName>{n.member_name}</ListName>
        <span style={{ fontSize: '11px', color: 'var(--vfo-muted)' }}>#{n.member_number}</span>
      </span>
    ) },
    { key: 'type', label: 'Type', width: '120px', get: n => typeLabel(n.member_category), render: n => <ListText style={{ fontSize: '12.5px' }}>{typeLabel(n.member_category)}</ListText> },
    { key: 'msm', label: 'MSM', width: '150px', get: n => n.msm_name, render: n => <span style={{ ...ONE_LINE, fontSize: '12.5px' }} title={n.msm_name}>{n.msm_name}</span> },
    { key: 'date', label: 'Nomination Date', width: '140px', type: 'date', get: n => n.nomination_date || '', render: n => <span style={{ fontSize: '12px', color: 'var(--vfo-muted)' }}>{formatDate(n.nomination_date) || '—'}</span> },
    { key: 'status', label: 'Status', width: '210px', type: 'number', get: n => STATUS_ORDER.indexOf(n.status), render: n => <span style={{ fontSize: '12.5px' }}><StatusCell status={n.status} /></span> },
    { key: 'by', label: 'Started by', width: '150px', get: n => n.created_by_name || '', render: n => (
      <span style={{ ...ONE_LINE, fontSize: '12.5px', color: n.created_by_name ? 'var(--vfo-ink)' : 'var(--vfo-faint)' }} title={n.created_by_name || ''}>{n.created_by_name || '—'}</span>
    ) },
  ]

  return (
    <div style={{ padding: '24px', maxWidth: '1500px', margin: '0 auto' }}>
      <PageHeading
        eyebrow="More"
        title={(
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '10px' }}>
            VFO Certified Nominations
            {!loading && <span style={{ fontSize: '11px', fontWeight: 700, padding: '3px 10px', borderRadius: '999px', background: 'var(--vfo-tint)', border: '1px solid var(--vfo-border-chip)', color: 'var(--vfo-muted)' }}>{nominations.length}</span>}
          </span>
        )}
        action={!showNew && <button type="button" onClick={() => setShowNew(true)} style={btnPrimary}>+ Start Nomination</button>}
      />

      {showNew && (
        <NominationForm
          msmNames={msmNames}
          defaultMsm={defaultMsm}
          nominations={nominations}
          onOpen={id => { setShowNew(false); setOpenId(id) }}
          onCancel={() => setShowNew(false)}
          onCreated={async () => { setShowNew(false); await loadList() }}
        />
      )}

      {error && <div style={{ fontSize: '13px', color: '#d93025', marginBottom: '12px' }}>{error}</div>}

      {loading ? (
        <AdvisorOnboardingListSkeleton />
      ) : (
        <>
          <div style={{ display: 'flex', gap: '10px', marginBottom: '16px', flexWrap: 'wrap', alignItems: 'center' }}>
            <input type="search" name="search" autoComplete="off" placeholder="Search by member, MSM or who started it..." value={search} onChange={e => setSearch(e.target.value)} style={{ ...listSearchStyle, flex: isPhone ? '1 1 100%' : 1, minWidth: isPhone ? 0 : '240px' }} />
            <ListFilterButton groups={filterGroups} value={listFilter} onChange={setListFilter} />
            <SortSelect value={listSort} onChange={v => { setListSort(v); headerSort.reset() }} options={SORT_OPTIONS} />
          </div>
          <ListTable
            columns={columns}
            rows={rows}
            rowKey={n => n.id}
            onRowClick={n => setOpenId(n.id)}
            headerSort={headerSort}
            minWidth="900px"
            empty={nominations.length === 0 ? 'No nominations yet. Click "+ Start Nomination" to nominate a member.' : 'No nominations match the current filters.'}
          />
        </>
      )}
    </div>
  )
}
