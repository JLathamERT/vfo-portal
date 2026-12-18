import { useLayoutEffect, useState } from 'react'
import { callApi, getLastSeen, setLastSeen } from '../../lib/api'
import { eventDatesText } from '../../lib/events'
import { PORTAL_URL } from '../../lib/environment'
import CopyLink from '../shared/CopyLink'
import { SearchFilterSkeleton, TableSkeleton } from '../shared/Skeleton'
import MemberEvents from '../member/MemberEvents'
import EventAttendeesTable, { EVENT_GRID, EVENT_MIN_WIDTH } from './EventAttendeesTable'
import EventPurchasesTable from './EventPurchasesTable'
import EventCheckIn from './EventCheckIn'
import SubTabs, { MiniTabs } from '../shared/SubTabs'
import { cardBox, PageHeading } from '../shared/ProfileKit'
import { btnOutline, btnSecondary, btnState, BTN_SMALL } from '../shared/buttonStyles'
import { FLASH_MS } from '../../lib/flash'

// More > Events (2026-11-25), open to every admin. The page and its sub-tab pills are
// format-identical to the Growth Credits page (GrowthCreditsRedemptionsPage.jsx).
// Sub-tabs: Attendees (one row per person coming, and the export), Purchases (one row
// per payment: the money, who a public buyer is, refunds), Check-in and Member preview
// (what a paying or a complimentary member sees on their Events tab).
// Send to HubSpot (2026-12-03) sends everyone again (a catch-up; registrations are
// sent by themselves). The test site has no HubSpot key, so there it sends nothing
// and lists who it would send.

const PUBLIC_PAGE = `${PORTAL_URL}/events`
// The Fusion members' page (2026-12-02): shown under the public page (Jake, 2026-12-04).
const FUSION_PAGE = `${PORTAL_URL}/events/fusion`
const SUBTABS = [
  { key: 'attendees', label: 'Attendees' },
  { key: 'purchases', label: 'Purchases' },
  { key: 'checkin', label: 'Check-in' },
  { key: 'preview', label: 'Member preview' },
]

export default function EventsAdminPage() {
  const [section, setSection] = useState('attendees')
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [flash, setFlash] = useState('')
  const [previewAs, setPreviewAs] = useState('paying')
  const [hsBusy, setHsBusy] = useState(false)
  const [hs, setHs] = useState(null)

  useLayoutEffect(() => {
    const snap = getLastSeen('eventsadmin')
    if (snap) setData(snap)
    load(!!snap)
  }, [])

  async function load(quiet = false) {
    try {
      const res = await callApi('events_admin_load')
      setData(res)
      setLastSeen('eventsadmin', res)
      setError('')
    } catch (e) { if (quiet === true) console.error(e); else setError(e?.message || 'Failed to load the event') }
  }
  function done(msg) {
    if (msg) { setFlash(msg); setTimeout(() => setFlash(''), FLASH_MS) }
    return load(true)
  }

  async function sendToHubspot() {
    setHsBusy(true)
    setHs(null)
    try {
      setHs(await callApi('events_hubspot_sync'))
      setError('')
    } catch (e) { setError(e?.message || 'HubSpot was not updated') } finally { setHsBusy(false) }
  }

  const card = { ...cardBox, marginBottom: '18px' }
  const event = data?.event

  return (
    <div style={{ padding: '24px', maxWidth: '1500px', margin: '0 auto', fontFamily: 'Inter, sans-serif' }}>
      <PageHeading eyebrow="More" title="Events" sub={<>
        {event && <div>{event.name} · {eventDatesText(event)}{event.location ? ` · ${event.location}` : ''}</div>}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginTop: '6px' }}>
          <span>Public page:</span>
          <CopyLink url={PUBLIC_PAGE} label={PUBLIC_PAGE.replace('https://', '')} />
          <a href={PUBLIC_PAGE} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--vfo-link)', fontWeight: 600, textDecoration: 'none' }}>Open</a>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginTop: '6px' }}>
          <span>Fusion page:</span>
          <CopyLink url={FUSION_PAGE} label={FUSION_PAGE.replace('https://', '')} />
          <a href={FUSION_PAGE} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--vfo-link)', fontWeight: 600, textDecoration: 'none' }}>Open</a>
        </div>
        {event && <div style={{ marginTop: '10px' }}><button type="button" disabled={hsBusy} onClick={sendToHubspot} style={btnState({ ...btnOutline, ...BTN_SMALL }, hsBusy)}>{hsBusy ? 'Sending...' : 'Send to HubSpot'}</button></div>}
      </>} />

      <SubTabs tabs={SUBTABS} active={section} onChange={setSection} />

      {flash && <div role="status" style={{ background: 'var(--vfo-accent-tint)', border: '1px solid var(--vfo-border-mid)', color: 'var(--vfo-accent-text)', borderRadius: '12px', padding: '12px 16px', fontSize: '13px', marginBottom: '14px' }}>{flash}</div>}
      {hs && (
        <div role="status" style={{ ...card, fontSize: '13px' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px' }}>
            <div style={{ color: 'var(--vfo-navy)', fontWeight: 600 }}>
              {hs.dry_run
                ? `Test site: nothing was sent to HubSpot. It would send ${hs.people.length} ${hs.people.length === 1 ? 'person' : 'people'} to the field "${hs.property}".`
                : `Sent ${hs.sent} ${hs.sent === 1 ? 'person' : 'people'} to HubSpot, field "${hs.property}".`}
            </div>
            <button type="button" onClick={() => setHs(null)} style={{ ...btnSecondary, ...BTN_SMALL }}>Close</button>
          </div>
          {hs.people.length > 0 && (
            <div style={{ marginTop: '10px', display: 'grid', gridTemplateColumns: 'minmax(160px, 1fr) minmax(200px, 1.4fr) 150px', columnGap: '16px', rowGap: '6px' }}>
              {hs.people.map(p => [
                <span key={`${p.email}-n`}>{`${p.first_name} ${p.last_name}`.trim()}</span>,
                <span key={`${p.email}-e`} style={{ color: 'var(--vfo-muted)' }}>{p.email}</span>,
                <span key={`${p.email}-s`} style={{ fontWeight: 600 }}>{p.status}</span>,
              ])}
            </div>
          )}
        </div>
      )}
      {error && <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', borderRadius: '12px', padding: '14px', fontSize: '13px', marginBottom: '14px' }}>{error}</div>}

      {!data && !error && <><SearchFilterSkeleton boxes={[84, 150]} /><TableSkeleton cols={EVENT_GRID} rows={6} minWidth={EVENT_MIN_WIDTH} pad="11px 18px" twoLine /></>}
      {data && !event && <div style={{ ...card, textAlign: 'center', color: 'var(--vfo-muted)', fontSize: '13px' }}>No event has been set up yet.</div>}

      {event && section === 'attendees' && <EventAttendeesTable data={data} onOpenPurchases={() => setSection('purchases')} />}
      {event && section === 'purchases' && <EventPurchasesTable data={data} onDone={done} />}
      {event && section === 'checkin' && <EventCheckIn rows={data.rows} onDone={done} />}
      {event && section === 'preview' && (
        <>
          <MiniTabs tabs={[{ key: 'paying', label: 'Member who pays' }, { key: 'complimentary', label: 'Member who comes free' }]} active={previewAs} onChange={setPreviewAs} style={{ gap: '8px', marginBottom: '18px' }}>
            <span style={{ fontSize: '12.5px', color: 'var(--vfo-muted)', marginLeft: '6px' }}>What a member sees, on made-up details. Nothing here can be saved or bought.</span>
          </MiniTabs>
          <div style={{ maxWidth: '980px', margin: '0 auto' }}>
            <MemberEvents key={previewAs} preview={previewAs} previewEvent={event} />
          </div>
        </>
      )}
    </div>
  )
}
