import { useEffect, useMemo, useState } from 'react'
import { callApi } from '../../../lib/api'
import { formatDate } from '../../../lib/dates'
import { useTimedMessage } from '../../../lib/flash'
import { ProfileCard } from '../../shared/ProfileKit'
import NotReadyCard from '../../shared/NotReadyCard'
import Modal from '../../shared/Modal'
import ActionMessages from '../../shared/ActionMessages'
import Tag from '../../shared/Tag'
import { Skeleton } from '../../shared/Skeleton'
import { listSelectStyle } from '../../shared/ListTable'
import { AMBER } from '../../shared/statusColors'
import { BTN_SMALL, btnDanger, btnOutline, btnPrimary, btnSecondary, btnState } from '../../shared/buttonStyles'
import { innerHeaderStyle, innerRowStyle } from '../accountingTable'
import { hoursAndDays } from './timeOffFormat'
import TimeOffCalendar, { DAY_COLORS, startMonth, useKeptMonth } from './TimeOffCalendar'
import TimeOffRequestForm, { dayLabel } from './TimeOffRequestForm'

// One person's Time Off page (spec Behaviour 8, 12-31): the requests waiting for an
// answer (managers), the numbers for a year, their calendar and their history. My
// time off for everyone; any admin's page for a manager, opened from the Team list
// or a bell. The server decides whose page it may send and re-checks every change.

const COLS = 'minmax(200px, 1.1fr) 1fr 1fr'
const HISTORY_COLS = 'minmax(170px, 1.3fr) 90px minmax(130px, 1fr) 130px minmax(140px, 1.1fr) 110px'
const LABELS = [
  ['Allowance for the year', n => hoursAndDays(n.pto.allowance), n => hoursAndDays(n.sick.allowance)],
  ['Carried forward from last year', n => hoursAndDays(n.pto.carried), () => <span style={{ color: 'var(--vfo-muted)' }}>Does not carry forward</span>],
  ['Total', n => hoursAndDays(n.pto.total), n => hoursAndDays(n.sick.total)],
  ['Used', n => hoursAndDays(n.pto.used), n => hoursAndDays(n.sick.used)],
  ['Booked', n => hoursAndDays(n.pto.booked), () => '—'],
]
const STATUS_COLORS = { waiting: AMBER, approved: '#1b9254', declined: '#e74c3c', cancelled: '#7a8599' }
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

const standing = r => r.days.filter(d => !d.cancelled_at)
const sumHours = days => days.reduce((s, d) => s + d.hours, 0)
const us = iso => (iso ? `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)}` : '')
function range(days) {
  if (days.length === 0) return ''
  const a = days[0].day, b = days[days.length - 1].day
  return a === b ? us(a) : `${us(a)} to ${us(b)}`
}
function longDay(iso, withYear) {
  const d = new Date(`${iso}T12:00:00Z`)
  return `${WEEKDAY_NAMES[d.getUTCDay()]}, ${MONTH_NAMES[d.getUTCMonth()]} ${d.getUTCDate()}${withYear ? `, ${d.getUTCFullYear()}` : ''}`
}
function statusText(r, approver) {
  if (r.status === 'waiting') return `Waiting for ${approver}`
  if (r.status === 'approved') return r.kind === 'sick' ? 'Confirmed' : 'Approved'
  return r.status === 'declined' ? 'Declined' : 'Cancelled'
}

export default function TimeOffPersonPage({ email = null, requestId = null, isManager = false }) {
  const yearKey = `timeOffPersonYear1:${email || 'me'}`
  const [personEmail, setPersonEmail] = useState(email)
  const [data, setData] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useTimedMessage('')
  const [year, setYear] = useState(() => { try { return Number(sessionStorage.getItem(yearKey)) || null } catch { return null } })
  const [form, setForm] = useState(null)
  const [cancelling, setCancelling] = useState(null)
  const [answering, setAnswering] = useState(null)
  const [kept, keepMonth] = useKeptMonth(`timeOffPersonMonth1:${email || 'me'}`)

  async function load(y = year, opts = {}) {
    try {
      const body = { ...(personEmail ? { email: personEmail } : {}), ...(y ? { year: y } : {}) }
      if (opts.requestId) body.request_id = opts.requestId
      const res = await callApi('time_off_person_load', body)
      if (res?.error) throw new Error(res.error)
      setData(res)
      setLoadError('')
      if (!res.is_self) setPersonEmail(res.person.email)
      if (opts.requestId && res.year) setYear(res.year)
    } catch (e) {
      setLoadError(e.message || 'Could not load the hours')
    }
  }
  useEffect(() => { load(year, { requestId }) }, [email, requestId])

  function pickYear(y) {
    setYear(y)
    try { sessionStorage.setItem(yearKey, String(y)) } catch { /* private mode */ }
    if (kept) keepMonth({ year: y, month: kept.month })
    load(y)
  }

  function done(msg) {
    setForm(null)
    setCancelling(null)
    setError('')
    setSuccess(msg)
    load(data?.year)
  }

  async function answer(r, ans) {
    if (answering) return
    setAnswering(`${r.id}:${ans}`)
    setError('')
    try {
      const res = await callApi('time_off_decide', { request_id: r.id, answer: ans })
      if (res?.error) throw new Error(res.error)
      const first = data.person.name.split(' ')[0]
      const bell = data.is_self ? '' : ` ${first} gets a bell.`
      setSuccess(ans === 'confirm' ? `Sick day confirmed.${bell}` : ans === 'yes' ? `Approved.${bell}` : `Declined.${bell}`)
      load(data.year)
    } catch (e) {
      setError(e.message || 'That answer did not save')
      load(data.year)
    } finally {
      setAnswering(null)
    }
  }

  if (loadError && !data) return <div role="alert" style={{ fontSize: '13px', color: '#d93025', marginBottom: '12px' }}>{loadError}</div>
  if (!data) return <PersonSkeleton />

  const approver = (data.manager_name || 'Jena').split(' ')[0]
  const n = data.numbers
  const waiting = data.viewer_is_manager ? data.requests.filter(r => r.status === 'waiting') : []
  const buttons = data.is_self ? (
    <>
      <button type="button" onClick={() => setForm('sick')} disabled={data.year === null} style={btnState(btnOutline, data.year === null)}>Record sick day</button>
      <button type="button" onClick={() => setForm('pto')} disabled={data.year === null} style={btnState(btnPrimary, data.year === null)}>Request time off</button>
    </>
  ) : (
    <button type="button" onClick={() => setForm('add')} disabled={data.year === null} style={btnState(btnPrimary, data.year === null)}>Add time off</button>
  )

  return (
    <>
      <ActionMessages error={error || loadError} onCloseError={() => { setError(''); setLoadError('') }} success={success} onCloseSuccess={() => setSuccess('')} />
      {waiting.map(r => (
        <RequestCard key={r.id} r={r} data={data} focus={data.focus_request === r.id} answering={answering} onAnswer={answer} />
      ))}
      {data.year === null ? (
        <ProfileCard icon="user" title={data.person.name}>
          <NotReadyCard title="No year is open yet">
            {isManager ? 'Open one in Settings. Nobody can request time off until a year is open.' : `Ask ${approver} to open one. Nobody can request time off until a year is open.`}
          </NotReadyCard>
        </ProfileCard>
      ) : (
        <>
          <ProfileCard icon="user" title={data.person.name}
            action={<div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>{buttons}</div>}>
            <div style={{ display: 'flex', justifyContent: 'flex-start', marginBottom: '10px' }}>
              <select aria-label="Year" value={data.year} onChange={e => pickYear(Number(e.target.value))} style={listSelectStyle}>
                {data.years.map(y => <option key={y} value={y}>{y}</option>)}
              </select>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <div style={{ minWidth: '560px' }}>
                <div style={{ ...innerHeaderStyle, gridTemplateColumns: COLS }}><span>{data.year}</span><span>PTO</span><span>Paid sick leave</span></div>
                {LABELS.map(([label, pto, sick]) => (
                  <div key={label} style={{ ...innerRowStyle, gridTemplateColumns: COLS }}>
                    <span style={{ fontWeight: 600, color: 'var(--vfo-ink)' }}>{label}</span>
                    <span>{pto(n)}</span>
                    <span>{sick(n)}</span>
                  </div>
                ))}
                <div style={{ ...innerRowStyle, gridTemplateColumns: COLS }}>
                  <span style={{ fontWeight: 600, color: 'var(--vfo-ink)' }}>Left</span>
                  <LeftCell hours={n.pto.left} />
                  <LeftCell hours={n.sick.left} />
                </div>
              </div>
            </div>
          </ProfileCard>
          <ProfileCard icon="calendar" title="Calendar">
            <PersonCalendar data={data} approver={approver} kept={kept} keepMonth={keepMonth} />
          </ProfileCard>
          <History data={data} approver={approver} onCancel={setCancelling} />
        </>
      )}
      {form && <TimeOffRequestForm mode={form} data={data} onClose={() => setForm(null)} onDone={done} />}
      {cancelling && (
        <CancelModal {...cancelling} data={data} approver={approver} onClose={() => setCancelling(null)} onDone={done} />
      )}
    </>
  )
}

// Below zero (an allowance lowered under what was used) shows in red (Behaviour 43).
function LeftCell({ hours }) {
  return <strong style={{ fontSize: '15px', color: hours < 0 ? '#d93025' : 'var(--vfo-heading)' }}>{hoursAndDays(hours)}</strong>
}

// A waiting request or sick day, on top of the page for a manager (Behaviour 16-21).
function RequestCard({ r, data, focus, answering, onAnswer }) {
  const days = standing(r)
  const name = data.person.name
  const hours = sumHours(days)
  const holidayNames = new Map(data.holidays.map(h => [h.holiday_date, h.name]))
  const skipped = []
  if (days.length) {
    const on = new Set(days.map(d => d.day))
    for (let d = days[0].day; d <= days[days.length - 1].day;) {
      const w = new Date(`${d}T12:00:00Z`).getUTCDay()
      if (!on.has(d)) {
        if (w === 0 || w === 6) skipped.push(dayLabel(d))
        else if (holidayNames.has(d)) skipped.push(`${dayLabel(d)}, ${holidayNames.get(d)}`)
      }
      const nx = new Date(`${d}T12:00:00Z`); nx.setUTCDate(nx.getUTCDate() + 1); d = nx.toISOString().slice(0, 10)
    }
  }
  const perYear = {}
  for (const d of days) { const y = Number(d.day.slice(0, 4)); perYear[y] = (perYear[y] || 0) + d.hours }
  const others = [...new Set(days.flatMap(d => data.others_off?.[d.day] || []))].sort()
  const sick = r.kind === 'sick'
  const first = days[0]?.day, last = days[days.length - 1]?.day
  const when = !first ? '' : first === last ? longDay(first, true) : `${longDay(first, first.slice(0, 4) !== last.slice(0, 4))} to ${longDay(last, true)}`
  const busy = !!answering
  const fact = (label, value) => (
    <div style={{ display: 'grid', gridTemplateColumns: '150px 1fr', gap: '10px', padding: '6px 0', fontSize: '13.5px' }}>
      <span style={{ color: 'var(--vfo-muted)', fontWeight: 600 }}>{label}</span>
      <span style={{ color: 'var(--vfo-ink)' }}>{value}</span>
    </div>
  )
  return (
    <div style={{ background: 'var(--vfo-card)', border: `1px solid ${focus ? AMBER : 'var(--vfo-border-soft)'}`, borderLeft: `4px solid ${AMBER}`, borderRadius: '16px', padding: '18px 20px', marginBottom: '16px', boxShadow: '0 4px 16px rgba(20,45,95,0.06)' }}>
      <div style={{ fontSize: '16px', fontWeight: 800, color: 'var(--vfo-heading)' }}>{sick ? `${name} recorded a sick day` : `${name} is asking for time off`}</div>
      <div style={{ fontSize: '13px', color: 'var(--vfo-muted)', margin: '4px 0 10px' }}>{sick ? 'Sick leave' : 'PTO'}, {when}. {sick ? 'Recorded' : 'Asked'} {formatDate(r.created_at)}.</div>
      {fact('Days', days.map(d => `${dayLabel(d.day).replace(/\/\d{4}$/, '')}, ${d.hours} ${d.hours === 1 ? 'hour' : 'hours'}`).join(' · '))}
      {skipped.length > 0 && fact('Skipped', skipped.join(' · '))}
      {fact('Uses', hoursAndDays(hours))}
      {fact(sick ? 'Left once confirmed' : 'Left if you say Yes', Object.keys(perYear).map(y => `${hoursAndDays((data.left[y]?.[r.kind] ?? 0) - perYear[y])}${Object.keys(perYear).length > 1 ? ` in ${y}` : ''}`).join(' and '))}
      {fact('Also off those days', others.length ? others.join(', ') : 'Nobody')}
      <div style={{ display: 'flex', gap: '8px', marginTop: '12px' }}>
        {sick ? (
          <button type="button" onClick={() => onAnswer(r, 'confirm')} disabled={busy} style={btnState(btnPrimary, busy)}>{answering === `${r.id}:confirm` ? 'Confirming...' : 'Confirm'}</button>
        ) : (
          <>
            <button type="button" onClick={() => onAnswer(r, 'yes')} disabled={busy} style={btnState(btnPrimary, busy)}>{answering === `${r.id}:yes` ? 'Saving...' : 'Yes'}</button>
            <button type="button" onClick={() => onAnswer(r, 'no')} disabled={busy} style={btnState(btnDanger, busy)}>{answering === `${r.id}:no` ? 'Saving...' : 'No'}</button>
          </>
        )}
      </div>
    </div>
  )
}

// The person's own month: taken, booked, waiting, sick and holiday days, each with
// its words in the cell (Behaviour 34-36 and the builder notes).
function PersonCalendar({ data, approver, kept, keepMonth }) {
  const month = startMonth(data.years, data.today, kept)
  const byDay = useMemo(() => {
    const m = {}
    for (const r of data.requests) {
      if (r.status !== 'waiting' && r.status !== 'approved') continue
      for (const d of standing(r)) (m[d.day] ||= []).push({ r, d })
    }
    return m
  }, [data.requests])
  const holidays = useMemo(() => new Map(data.holidays.map(h => [h.holiday_date, h.name])), [data.holidays])
  const h = d => (d.hours < 8 ? ` · ${d.hours} h` : '')
  function dayChips(iso) {
    if (holidays.has(iso)) return [{ label: holidays.get(iso), color: DAY_COLORS.holiday }]
    return (byDay[iso] || []).map(({ r, d }) => {
      if (r.status === 'waiting') return { label: `${r.kind === 'sick' ? 'Sick, waiting' : 'Waiting'} · ${d.hours} h`, color: DAY_COLORS.waiting, dashed: true }
      if (r.kind === 'sick') return { label: `Sick leave${h(d)}`, color: DAY_COLORS.sick }
      return iso <= data.today ? { label: `PTO taken${h(d)}`, color: DAY_COLORS.taken } : { label: `PTO booked${h(d)}`, color: DAY_COLORS.booked }
    })
  }
  return (
    <TimeOffCalendar years={data.years} today={data.today} month={month} onMonth={keepMonth} dayChips={dayChips}
      legend={[
        { label: 'Taken', color: DAY_COLORS.taken },
        { label: 'Booked', color: DAY_COLORS.booked },
        { label: `Waiting for ${approver}`, color: DAY_COLORS.waiting, dashed: true },
        { label: 'Sick leave', color: DAY_COLORS.sick },
        { label: 'Company holiday', color: DAY_COLORS.holiday },
      ]} />
  )
}

// Every request with a day in the year on show: waiting first, then newest dates
// first. Cancelled days say who took them off and when (Behaviour 27, 31).
function History({ data, approver, onCancel }) {
  const y = String(data.year)
  const rows = data.requests
    .filter(r => r.days.some(d => d.day.startsWith(y)))
    .sort((a, b) => (a.status === 'waiting') !== (b.status === 'waiting') ? (a.status === 'waiting' ? -1 : 1) : (b.days[0]?.day || '').localeCompare(a.days[0]?.day || ''))
  return (
    <ProfileCard icon="history" title="History">
      <div style={{ overflowX: 'auto' }}>
        <div style={{ minWidth: '820px' }}>
          <div style={{ ...innerHeaderStyle, gridTemplateColumns: HISTORY_COLS }}><span>Dates</span><span>Type</span><span>Time</span><span>Answer</span><span>By</span><span /></div>
          {rows.length === 0 ? (
            <div style={{ ...innerRowStyle, display: 'block', textAlign: 'center', color: 'var(--vfo-faint)' }}>No time off in {data.year} yet.</div>
          ) : rows.map(r => {
            const stand = standing(r)
            const gone = r.days.filter(d => d.cancelled_at)
            const shown = stand.length ? stand : r.days
            const futureDays = stand.filter(d => d.day > data.today)
            const canCancel = data.is_self && (r.status === 'waiting' || (r.status === 'approved' && r.kind === 'pto' && futureDays.length > 0))
            const canRemove = data.viewer_is_manager && r.status === 'approved' && stand.length > 0 && !canCancel
            const lastGone = [...gone].sort((a, b) => String(b.cancelled_at).localeCompare(String(a.cancelled_at)))[0]
            const by = r.status === 'waiting'
              ? `${r.kind === 'sick' ? 'Recorded' : 'Asked'} ${formatDate(r.created_at)}`
              : r.status === 'cancelled'
              ? `${lastGone?.cancelled_by_name || ''}, ${formatDate(lastGone?.cancelled_at)}`
              : r.created_by_name && r.status === 'approved'
              ? `Added by ${r.created_by_name}, ${formatDate(r.created_at)}`
              : `${r.decided_by_name || ''}, ${formatDate(r.decided_at)}`
            return (
              <div key={r.id} style={{ ...innerRowStyle, gridTemplateColumns: HISTORY_COLS, ...(data.focus_request === r.id ? { background: 'rgba(201,138,20,0.08)' } : null) }}>
                <span>
                  <span style={{ fontWeight: 600, color: 'var(--vfo-ink)' }}>{range(shown)}</span>
                  {r.status !== 'cancelled' && gone.map(d => (
                    <div key={d.id} style={{ fontSize: '12px', color: 'var(--vfo-faint)' }}>{us(d.day)} cancelled by {d.cancelled_by_name}, {formatDate(d.cancelled_at)}</div>
                  ))}
                </span>
                <span>{r.kind === 'sick' ? 'Sick leave' : 'PTO'}</span>
                <span>{hoursAndDays(sumHours(shown))}</span>
                <span><Tag color={STATUS_COLORS[r.status]}>{statusText(r, approver)}</Tag></span>
                <span style={{ fontSize: '12.5px', color: 'var(--vfo-muted)' }}>{by}</span>
                <span style={{ textAlign: 'right' }}>
                  {canCancel && (
                    <button type="button" style={{ ...btnDanger, ...BTN_SMALL }}
                      onClick={() => onCancel({ r, days: r.status === 'waiting' ? stand : futureDays, mode: 'self' })}>Cancel</button>
                  )}
                  {canRemove && (
                    <button type="button" style={{ ...btnDanger, ...BTN_SMALL }} onClick={() => onCancel({ r, days: stand, mode: 'manager' })}>Remove days</button>
                  )}
                </span>
              </div>
            )
          })}
        </div>
      </div>
    </ProfileCard>
  )
}

// Cancel own days, or a manager's Remove days: every day checked, uncheck to keep (Behaviour 24, 30).
function CancelModal({ r, days, mode, data, approver, onClose, onDone }) {
  const [checked, setChecked] = useState(() => new Set(days.map(d => d.id)))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const picked = days.filter(d => checked.has(d.id))
  const hours = sumHours(picked)
  const self = mode === 'self'
  const first = data.person.name.split(' ')[0]

  async function go() {
    if (busy || picked.length === 0) return
    setBusy(true)
    setError('')
    try {
      const res = await callApi(self ? 'time_off_cancel' : 'time_off_manager_remove', { request_id: r.id, day_ids: picked.map(d => d.id) })
      if (res?.error) throw new Error(res.error)
      onDone(self ? `${hoursAndDays(hours)} cancelled.` : `${hoursAndDays(hours)} removed from ${data.person.name}.`)
    } catch (e) {
      setError(e.message || 'That did not save')
      setBusy(false)
    }
  }
  const off = !picked.length || busy
  const note = self
    ? r.status === 'waiting'
      ? `These come off the request. ${approver} gets a bell to let her know.`
      : `go back to you straight away. ${approver} gets a bell to let her know.`
    : data.is_self ? 'come back straight away.' : `go back to ${first} straight away, and ${first} gets a bell.`
  return (
    <Modal title={self ? 'Cancel these days off?' : 'Remove these days?'} onClose={() => { if (!busy) onClose() }} width={480}
      footer={(
        <>
          <button type="button" onClick={onClose} disabled={busy} style={btnState(btnSecondary, busy)}>Keep them</button>
          <button type="button" onClick={go} disabled={off} style={btnState(btnDanger, off)}>{busy ? 'Saving...' : self ? 'Yes, cancel' : 'Yes, remove'}</button>
        </>
      )}>
      <p style={{ margin: '0 0 10px', fontSize: '13px', color: 'var(--vfo-muted)' }}>Uncheck a day to keep it.</p>
      {days.map(d => (
        <label key={d.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '6px 0', fontSize: '13.5px', color: 'var(--vfo-ink)', cursor: 'pointer' }}>
          <input type="checkbox" checked={checked.has(d.id)}
            onChange={() => setChecked(s => { const nx = new Set(s); nx.has(d.id) ? nx.delete(d.id) : nx.add(d.id); return nx })} />
          {dayLabel(d.day)}, {d.hours} {d.hours === 1 ? 'hour' : 'hours'}
        </label>
      ))}
      <p style={{ margin: '12px 0 0', fontSize: '13.5px', color: 'var(--vfo-ink-2)', lineHeight: 1.6 }}>
        {self && r.status === 'waiting' ? note : <><strong>{hoursAndDays(hours)}</strong> {note}</>}
      </p>
      {error && <div role="alert" style={{ fontSize: '12.5px', color: '#d93025', fontWeight: 600, marginTop: '10px' }}>{error}</div>}
    </Modal>
  )
}

function PersonSkeleton() {
  return (
    <>
      <ProfileCard icon="user" title={<Skeleton width={160} height={16} />} action={<Skeleton width={260} height={36} style={{ borderRadius: '8px' }} />}>
        {Array.from({ length: 7 }).map((_, i) => (
          <div key={i} style={{ ...(i === 0 ? innerHeaderStyle : innerRowStyle), gridTemplateColumns: COLS }}>
            <Skeleton width="70%" height={i === 0 ? 10 : 14} /><Skeleton width="60%" height={i === 0 ? 10 : 14} /><Skeleton width="60%" height={i === 0 ? 10 : 14} />
          </div>
        ))}
      </ProfileCard>
      <ProfileCard icon="calendar" title="Calendar">
        <Skeleton width="100%" height={420} style={{ borderRadius: '12px' }} />
      </ProfileCard>
    </>
  )
}
