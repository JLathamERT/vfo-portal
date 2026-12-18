import { useCallback, useEffect, useLayoutEffect, useState } from 'react'
import { callApi, getLastSeen, setLastSeen } from '../../../lib/api'
import { formatDate, formatDateTime } from '../../../lib/dates'
import { blocksOf, clockAt, dayText, groupByDay, timeText, whenText, zoneLabel } from '../../../lib/meetingTimes'
import ExpandChevron from '../../shared/ExpandChevron'
import ListTable, { LIST_PAGE_MAX_WIDTH, ListName, ListPill, ListText } from '../../shared/ListTable'
import Modal from '../../shared/Modal'
import NotReadyCard from '../../shared/NotReadyCard'
import { FormGrid, formInput, formLabel, PageHeading } from '../../shared/ProfileKit'
import { PillTabsSkeleton, TableSkeleton } from '../../shared/Skeleton'
import { AMBER } from '../../shared/statusColors'
import SubTabs from '../../shared/SubTabs'
import { btnDanger, btnOutline, btnPrimary, btnSecondary, btnState, BTN_SMALL } from '../../shared/buttonStyles'
import MeetingSetup from './MeetingSetup'
import MeetingTimesPicker from './MeetingTimesPicker'
import { FLASH_MS } from '../../../lib/flash'

// More > Meetings (2026-12-15), open to every admin: a Section page (HOUSE_STYLE §3,
// model Events). Waiting = people are still choosing times; Booked = the invite has
// gone out; Past = finished or cancelled. A row opens to who has answered and what to
// do next. The server owns every rule (actions/meetings); this page reads and asks.

const SECTION_KEY = 'adminMeetingsSection'
const GRID = '2fr 2fr 1.5fr 110px 44px'
const isPast = m => m.status === 'cancelled' || (m.status === 'booked' && Date.parse(m.start_at) + m.minutes * 60000 < Date.now())
const tabOf = m => (isPast(m) ? 'past' : m.status === 'booked' ? 'booked' : 'waiting')
const names = list => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`)
const waitingFor = m => m.people.filter(p => !p.optional && !p.answered && p.step === (m.status === 'collecting' ? 1 : 2))

function statusText(m) {
  if (m.status === 'cancelled') return 'Cancelled'
  if (m.status === 'booked') return whenText(m.start_at, m.timezone)
  if (m.status === 'booking') return 'Sending the invite'
  if (m.status === 'needs_times') return null
  return `Waiting for ${names(waitingFor(m).map(p => p.full_name))}`
}

// A red or green bar that goes by itself after 5 seconds (HOUSE_STYLE §1).
function useTimedMessage() {
  const [message, setMessage] = useState(null)
  useEffect(() => {
    if (!message) return undefined
    const t = setTimeout(() => setMessage(null), FLASH_MS)
    return () => clearTimeout(t)
  }, [message])
  return [message, setMessage]
}

export default function MeetingsPage({ link, onLinkUsed }) {
  const [data, setData] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [message, setMessage] = useTimedMessage()
  const [section, setSection] = useState(() => sessionStorage.getItem(SECTION_KEY) || 'waiting')
  const [openId, setOpenId] = useState(null)
  const [settingUp, setSettingUp] = useState(false)
  const [newTimesFor, setNewTimesFor] = useState(null)
  const [cancelling, setCancelling] = useState(null)
  const [moving, setMoving] = useState(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const res = await callApi('meetings_load')
      setData(res)
      setLastSeen('adminmeetings', res)
      setLoadError('')
      return res
    } catch (e) { setLoadError(e?.message || 'The meetings could not be loaded.'); return null }
  }, [])
  useLayoutEffect(() => {
    const snap = getLastSeen('adminmeetings')
    if (snap) setData(snap)
    load()
  }, [load])

  // A bell's link opens its meeting once, on whichever tab it is now.
  useEffect(() => {
    if (!link?.id) return
    const { id } = link
    onLinkUsed?.()
    setSettingUp(false)
    load().then(res => {
      const m = res?.meetings?.find(x => x.id === id)
      if (m) { pickSection(tabOf(m)); setOpenId(id) }
    })
  }, [link]) // eslint-disable-line react-hooks/exhaustive-deps

  function pickSection(key) {
    setSection(key)
    setOpenId(null)
    sessionStorage.setItem(SECTION_KEY, key)
  }

  // One write at a time: say what happened, then show the meeting as it now stands. Gives
  // back the answer; `busy` in it means nothing was done yet (moving onto a clash).
  async function act(action, payload, done) {
    setBusy(true)
    try {
      const res = await callApi(action, payload, 1)
      if (!res.busy) setMessage(res.failed?.length ? { bad: true, text: `The email to ${names(res.failed)} didn't go out. Open the meeting and use Send again.` } : { text: done })
      return res
    } catch (e) {
      setMessage({ bad: true, text: e?.message || 'That did not work.' })
      return null
    } finally {
      setBusy(false)
      await load()
    }
  }

  if (settingUp) {
    return (
      <div style={{ padding: '24px', fontFamily: 'Inter, sans-serif' }}>
        <MeetingSetup onBack={() => setSettingUp(false)} onCreated={async res => {
          setSettingUp(false)
          pickSection('waiting')
          setOpenId(res.id)
          setMessage(res.failed?.length ? { bad: true, text: `The meeting is set up, but the email to ${names(res.failed)} didn't go out. Use Send again.` } : { text: 'The meeting is set up.' })
          await load()
        }} />
      </div>
    )
  }

  const meetings = data?.meetings || []
  const rows = meetings.filter(m => tabOf(m) === section)
  if (section === 'booked') rows.sort((a, b) => Date.parse(a.start_at) - Date.parse(b.start_at))
  const count = key => meetings.filter(m => tabOf(m) === key).length
  const tabs = [
    { key: 'waiting', label: `Waiting (${count('waiting')})` },
    { key: 'booked', label: `Booked (${count('booked')})` },
    { key: 'past', label: 'Past' },
  ]
  const columns = [
    { key: 'title', label: 'Meeting', width: '2fr', get: m => m.title, render: m => <ListName sub={`Set up by ${m.organiser_name}`}>{m.title}</ListName> },
    { key: 'people', label: 'With', width: '2fr', render: m => <ListText>{m.people.filter(p => !p.is_organiser).map(p => p.full_name).join(', ')}</ListText> },
    { key: 'status', label: section === 'waiting' ? 'Where it is' : 'When', width: '1.5fr', render: m => statusText(m) ? <ListText>{statusText(m)}</ListText> : <ListPill color={AMBER}>Needs you</ListPill> },
    { key: 'created', label: 'Set up', width: '110px', get: m => m.created_at, type: 'date', render: m => <ListText>{formatDate(m.created_at, '—')}</ListText> },
    { key: 'open', label: '', width: '44px', align: 'center', render: m => <ExpandChevron open={openId === m.id} /> },
  ]

  return (
    <div style={{ padding: '24px', maxWidth: LIST_PAGE_MAX_WIDTH, margin: '0 auto', fontFamily: 'Inter, sans-serif' }}>
      <PageHeading eyebrow="More" title="Meetings" sub="The portal finds a time that suits everyone, whatever calendar they use. The client is asked last."
        action={(!data || data.enabled) && <button type="button" disabled={!data} onClick={() => setSettingUp(true)} style={btnState(btnPrimary, !data)}>Set up a meeting</button>} />

      {message && (
        <div role={message.bad ? 'alert' : 'status'} style={{ position: 'sticky', top: '70px', zIndex: 30, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', borderRadius: '12px', padding: '12px 16px', fontSize: '13px', fontWeight: 600, marginBottom: '14px', ...(message.bad ? { background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c' } : { background: '#ecfdf3', border: '1px solid #abefc6', color: '#14703f' }) }}>
          <span>{message.text}</span>
          <button type="button" aria-label="Close" onClick={() => setMessage(null)} style={{ background: 'transparent', border: 'none', color: 'inherit', fontSize: '18px', lineHeight: 1, cursor: 'pointer' }}>×</button>
        </div>
      )}
      {loadError && <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', borderRadius: '12px', padding: '14px', fontSize: '13px', marginBottom: '14px' }}>{loadError}</div>}

      {!data && !loadError && <><PillTabsSkeleton widths={[98, 98, 58]} height={35} style={{ marginBottom: '18px' }} /><TableSkeleton cols={GRID} rows={5} minWidth="760px" pad="11px 18px" twoLine /></>}
      {data && !data.enabled && <NotReadyCard title="Meetings are switched off">A superadmin can turn them on in More ▾ → Feature Switches.</NotReadyCard>}
      {data?.enabled && (
        <>
          <SubTabs tabs={tabs} active={section} onChange={pickSection} />
          <ListTable columns={columns} rows={rows} rowKey={m => m.id} minWidth="760px" resetSortOn={section}
            onRowClick={m => setOpenId(id => (id === m.id ? null : m.id))}
            empty={section === 'waiting' ? 'No meetings are waiting for times.' : section === 'booked' ? 'No meetings are booked.' : 'No past meetings.'}
            renderExpanded={m => openId === m.id && (
              <MeetingDetail m={m} busy={busy} act={act} onNewTimes={() => setNewTimesFor(m)} onMove={() => setMoving(m)} onCancel={() => setCancelling(m)} />
            )} />
        </>
      )}

      {newTimesFor && <NewTimesModal m={newTimesFor} busy={busy} act={act} onClose={() => setNewTimesFor(null)} />}
      {moving && <MoveModal m={moving} busy={busy} act={act} onClose={() => setMoving(null)} />}
      {cancelling && (
        <Modal title="Cancel this meeting?" onClose={() => !busy && setCancelling(null)} width={460}
          footer={<>
            <button type="button" disabled={busy} onClick={() => setCancelling(null)} style={btnState(btnSecondary, busy)}>No</button>
            <button type="button" disabled={busy} style={btnState(btnPrimary, busy)}
              onClick={async () => { await act('meetings_cancel', { meeting_id: cancelling.id }, 'The meeting is cancelled.'); setCancelling(null) }}>{busy ? 'Cancelling...' : 'Yes, cancel it'}</button>
          </>}>
          <div style={{ fontSize: '14px', color: 'var(--vfo-ink)', lineHeight: 1.55 }}>
            {cancelling.status === 'booked'
              ? `"${cancelling.title}" comes out of everyone's calendar, and they are emailed that it is cancelled.`
              : `The links people were sent for "${cancelling.title}" stop working. Nobody is emailed about it.`}
          </div>
        </Modal>
      )}
    </div>
  )
}

// "Tuesday, January 12, 9:00 AM to 12:00 PM", one for each block these times fill.
const blockTexts = (times, m) => blocksOf(times.map(t => Date.parse(t.start_at)), m.minutes)
  .map(b => [new Date(b.from).toISOString(), new Date(b.to).toISOString()])
  .map(([from, to]) => `${dayText(from, m.timezone)}, ${timeText(from, m.timezone)} to ${timeText(to, m.timezone)}`)

function freeText(m, p) {
  const days = new Set(m.times.filter(t => p.times.includes(t.id)).map(t => dayText(t.start_at, m.timezone))).size
  return `Free on ${days} ${days === 1 ? 'day' : 'days'}`
}

function answerText(m, p) {
  if (p.optional) return 'Optional, not asked'
  if (p.again) return `Asked about the others' times${p.asked_at ? ` ${formatDateTime(p.asked_at)}` : ''}`
  if (p.answered && p.from_calendar) return 'Read from their calendar'
  if (p.answered) return p.none_suit ? `None of the times suit${p.note ? `: "${p.note}"` : ''}` : m.status === 'booked' || m.status === 'cancelled' ? 'Answered' : freeText(m, p)
  if (p.asked_at) return `Asked ${formatDateTime(p.asked_at)}${p.reminded_at ? `, reminded ${formatDateTime(p.reminded_at)}` : ''}`
  return p.step === 2 ? 'Asked once everyone else agrees' : 'Not asked yet'
}

function MeetingDetail({ m, busy, act, onNewTimes, onMove, onCancel }) {
  const open = ['collecting', 'client', 'needs_times'].includes(m.status)
  const agreed = m.times.filter(t => t.agreed && Date.parse(t.start_at) > Date.now())
  const agreedBlocks = blockTexts(agreed, m)
  const upcoming = m.times.filter(t => Date.parse(t.start_at) > Date.now())
  const waiting = new Set(open && m.status !== 'needs_times' ? waitingFor(m).map(p => p.id) : [])
  const hasClient = m.people.some(p => p.step === 2 && !p.optional)
  const noZoom = m.status === 'booked' && !m.join_link
  const small = style => btnState({ ...style, ...BTN_SMALL }, busy)
  const heading = { fontSize: '12.5px', fontWeight: 700, color: 'var(--vfo-ink)', margin: '14px 0 8px' }

  return (
    <div style={{ fontSize: '13px', color: 'var(--vfo-ink)', lineHeight: 1.5 }}>
      {m.last_error && (open || m.status === 'booked') && <div style={{ margin: '10px 0 0', fontWeight: 600, color: 'var(--vfo-gold-text)' }}>{m.last_error}</div>}
      {m.status === 'booked' && (
        <div style={{ margin: '10px 0 0' }}>
          {whenText(m.start_at, m.timezone)}, {zoneLabel(m.timezone)}, {m.minutes} minutes.{m.booked_by_name && ` Chosen by ${m.booked_by_name}.`}
          {m.join_link && <> <a href={m.join_link} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--vfo-link)', fontWeight: 600 }}>Open the video link</a></>}
        </div>
      )}
      {m.status === 'cancelled' && <div style={{ margin: '10px 0 0' }}>Cancelled {formatDateTime(m.cancelled_at)}{m.cancelled_by_name ? ` by ${m.cancelled_by_name}` : ''}.</div>}

      <div style={heading}>People</div>
      {!m.organiser_attends && <div style={{ color: 'var(--vfo-muted)', marginBottom: '7px' }}>{m.organiser_name} set this up and isn't in it.</div>}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(150px, 1fr) minmax(200px, 1.6fr) auto', gap: '7px 16px', alignItems: 'center' }}>
        {m.people.map(p => [
          <span key={`${p.id}n`} style={{ fontWeight: 600 }}>{p.full_name}</span>,
          <span key={`${p.id}a`} style={{ color: 'var(--vfo-muted)' }}>{answerText(m, p)}</span>,
          <span key={`${p.id}b`}>{waiting.has(p.id) && <button type="button" disabled={busy} onClick={() => act('meetings_send_again', { meeting_id: m.id, person_id: p.id }, `Sent to ${p.full_name} again.`)} style={small(btnOutline)}>Send again</button>}</span>,
        ])}
      </div>

      {open && agreed.length > 0 && (
        <>
          <div style={heading}>Times that suit everyone{hasClient ? ' but the client' : ''}</div>
          <div style={{ color: 'var(--vfo-muted)' }}>{agreedBlocks.slice(0, 6).join(' · ')}{agreedBlocks.length > 6 ? ` and ${agreedBlocks.length - 6} more` : ''} ({zoneLabel(m.timezone)})</div>
        </>
      )}

      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '16px' }}>
        {open && <button type="button" disabled={busy} onClick={onNewTimes} style={small(m.status === 'needs_times' ? btnPrimary : btnOutline)}>Offer new times</button>}
        {open && upcoming.length > 0 && <BookByHand key={m.round} m={m} times={upcoming} busy={busy} act={act} />}
        {noZoom && !isPast(m) && <button type="button" disabled={busy} onClick={() => act('meetings_add_zoom', { meeting_id: m.id }, 'The Zoom link is in the invite.')} style={small(btnPrimary)}>Add the Zoom link</button>}
        {m.status === 'booked' && !isPast(m) && <button type="button" disabled={busy} onClick={onMove} style={small(btnOutline)}>Move the meeting</button>}
        {m.status !== 'cancelled' && m.status !== 'booking' && !isPast(m) && <button type="button" disabled={busy} onClick={onCancel} style={small(btnDanger)}>Cancel the meeting</button>}
      </div>
    </div>
  )
}

// A time agreed on a call, booked without waiting for anyone: the day, then the time.
function BookByHand({ m, times, busy, act }) {
  const [timeId, setTimeId] = useState('')
  const days = groupByDay(times, m.timezone)
  const chosen = times.find(t => t.id === Number(timeId))
  const day = chosen && days.find(d => d.times.includes(chosen))
  // Starts on a time that suits everyone, or else 9:00 AM, not midnight.
  const sensible = d => (d.times.find(t => t.agreed) || d.times.find(t => timeText(t.start_at, m.timezone) === '9:00 AM') || d.times[0]).id
  const select = { padding: '4px 8px', borderRadius: '7px', border: '1px solid var(--vfo-border-strong)', background: 'var(--vfo-card)', color: 'var(--vfo-ink)', fontSize: '12px', fontFamily: 'Inter, sans-serif' }
  return (
    <>
      <select aria-label="Book a time agreed on a call: the day" value={day ? day.day : ''} onChange={e => { const d = days.find(x => x.day === e.target.value); setTimeId(d ? String(sensible(d)) : '') }} style={select}>
        <option value="">Book a time agreed on a call...</option>
        {days.map(d => <option key={d.day} value={d.day}>{d.day}{d.times.some(t => t.agreed) ? ' (suits everyone)' : ''}</option>)}
      </select>
      {day && (
        <>
          <select aria-label="The time" value={timeId} onChange={e => setTimeId(e.target.value)} style={select}>
            {day.times.map(t => <option key={t.id} value={t.id}>{timeText(t.start_at, m.timezone)}{t.agreed ? ' (suits everyone)' : ''}</option>)}
          </select>
          <span style={{ color: 'var(--vfo-muted)' }}>{zoneLabel(m.timezone)}</span>
          <button type="button" disabled={busy} onClick={() => act('meetings_book', { meeting_id: m.id, time_id: Number(timeId) }, 'Booked. The invite has gone out.')} style={btnState({ ...btnPrimary, ...BTN_SMALL }, busy)}>Book it</button>
        </>
      )}
    </>
  )
}

// Every quarter hour of a day: [['09:15', '9:15 AM']].
const QUARTERS = Array.from({ length: 96 }, (_, i) => [Math.floor(i / 4), (i % 4) * 15])
  .map(([h, min]) => [`${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`, `${((h + 11) % 12) + 1}:${String(min).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`])

// A booked meeting to a time already agreed with everyone (Jake, 2026-12-17): nobody is asked,
// the invite just changes. A connected calendar that is busy then is a warning, not a stop.
function MoveModal({ m, busy, act, onClose }) {
  const [now] = useState(() => clockAt(m.start_at, m.timezone))
  const [to, setTo] = useState(now)
  const [clash, setClash] = useState(null)
  const off = busy || !to.day || (to.day === now.day && to.time === now.time)
  const choose = part => { setClash(null); setTo(t => ({ ...t, ...part })) }
  return (
    <Modal title="Move the meeting" width={480} onClose={() => !busy && onClose()}
      footer={<>
        <button type="button" disabled={busy} onClick={onClose} style={btnState(btnSecondary, busy)}>Cancel</button>
        <button type="button" disabled={off} style={btnState(btnPrimary, off)}
          onClick={async () => {
            const res = await act('meetings_move', { meeting_id: m.id, ...to, anyway: !!clash }, 'The meeting is moved. Everyone gets the updated invite.')
            if (res?.busy) setClash(res.busy)
            else if (res) onClose()
          }}>{busy ? 'Moving...' : clash ? 'Move it anyway' : 'Move it'}</button>
      </>}>
      <div style={{ fontSize: '13px', color: 'var(--vfo-muted)', lineHeight: 1.55, marginBottom: '14px' }}>
        It's now {whenText(m.start_at, m.timezone)}, {zoneLabel(m.timezone)}. Agree the new time with everyone first: nobody is asked, their calendar invite just changes. The Zoom link stays the same.
      </div>
      <FormGrid min={170}>
        <div>
          <label style={formLabel} htmlFor="mv-day">New day</label>
          <input id="mv-day" type="date" value={to.day} min={clockAt(new Date().toISOString(), m.timezone).day} onChange={e => choose({ day: e.target.value })} style={formInput} />
        </div>
        <div>
          <label style={formLabel} htmlFor="mv-time">New time ({zoneLabel(m.timezone)})</label>
          <select id="mv-time" value={to.time} onChange={e => choose({ time: e.target.value })} style={formInput}>
            {QUARTERS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
      </FormGrid>
      {clash && <div role="alert" style={{ marginTop: '14px', fontSize: '13px', fontWeight: 600, color: 'var(--vfo-gold-text)', lineHeight: 1.5 }}>{names(clash)} {clash.length === 1 ? 'has' : 'have'} something in their calendar then. You can still move it.</div>}
    </Modal>
  )
}

function NewTimesModal({ m, busy, act, onClose }) {
  const [when, setWhen] = useState({ ready: false })
  // The people as they were added, so the same calendars are read again.
  const [search] = useState(() => ({
    minutes: m.minutes, timezone: m.timezone, organiser_attends: m.organiser_attends,
    people: m.people.filter(p => !p.is_organiser).map(({ kind, ref_id, full_name, email, optional }) => ({ kind, ref_id, full_name, email, optional })),
  }))
  const off = busy || !when.ready
  return (
    <Modal title="Offer new times" width={720} onClose={() => !busy && onClose()}
      footer={<>
        <button type="button" disabled={busy} onClick={onClose} style={btnState(btnSecondary, busy)}>Cancel</button>
        <button type="button" disabled={off} style={btnState(btnPrimary, off)}
          onClick={async () => { if (await act('meetings_offer_times', { meeting_id: m.id, from: when.from, to: when.to, times: when.times }, 'The new times have gone out.')) onClose() }}>{busy ? 'Sending...' : 'Ask everyone again'}</button>
      </>}>
      <div style={{ fontSize: '13px', color: 'var(--vfo-muted)', lineHeight: 1.55, marginBottom: '14px' }}>The portal looks again between these dates, and the client is still asked last.</div>
      <MeetingTimesPicker minDays={m.min_days} search={search} hasClient={m.people.some(p => p.step === 2 && !p.optional)} onChange={setWhen} />
    </Modal>
  )
}
