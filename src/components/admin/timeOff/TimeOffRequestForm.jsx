import { useMemo, useState } from 'react'
import { callApi } from '../../../lib/api'
import { formInput, formLabel } from '../../shared/ProfileKit'
import Modal from '../../shared/Modal'
import { btnPrimary, btnSecondary, btnState } from '../../shared/buttonStyles'
import { hoursAndDays } from './timeOffFormat'

// The one form for a PTO request, a sick day and a manager's add (spec Behaviour
// 12-14, 20, 29). From and To list every weekday at 8 hours, each lowered to 1-8
// whole hours; weekends and company holidays are listed as skipped. The sums and the
// blocks here are a help only: the server re-checks every one of them.
//
// mode: 'pto' (own request), 'sick' (own sick day), 'add' (a manager, for anyone).

const MAX_DAYS = 120
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const REQ = <span style={{ color: '#d93025' }}> *</span>

function addDays(iso, n) {
  const d = new Date(`${iso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
const spanDays = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000) + 1
const weekday = iso => new Date(`${iso}T12:00:00Z`).getUTCDay()
const us = iso => `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)}`
export const dayLabel = iso => `${WD[weekday(iso)]} ${us(iso)}`
const shortLabel = iso => `${WD[weekday(iso)]} ${iso.slice(5, 7)}/${iso.slice(8, 10)}`

/**
 * The lines between From and To: { day, hours } for a weekday, { skip, label, why }
 * for a weekend (Sat and Sun on one line) or a holiday.
 */
function lines(from, to, holidays) {
  if (!from || !to || to < from) return []
  const names = new Map(holidays.map(h => [h.holiday_date, h.name]))
  const out = []
  let d = from
  for (let i = 0; d <= to && i < MAX_DAYS * 2; i++, d = addDays(d, 1)) {
    const w = weekday(d)
    if (w === 6 || w === 0) {
      const prev = out[out.length - 1]
      if (w === 0 && prev?.weekend && prev.days.length === 1) {
        prev.days.push(d)
        prev.label = `${shortLabel(prev.days[0])} and ${shortLabel(d)}`
      } else {
        out.push({ skip: true, weekend: true, days: [d], label: dayLabel(d), why: 'Weekend, skipped' })
      }
    } else if (names.has(d)) {
      out.push({ skip: true, days: [d], label: dayLabel(d), why: `${names.get(d)}, skipped` })
    } else {
      out.push({ day: d })
    }
  }
  return out
}

export default function TimeOffRequestForm({ mode, data, onClose, onDone }) {
  const { person, today, holidays, left, years } = data
  const approver = (data.manager_name || 'Jena').split(' ')[0]
  const self = mode !== 'add'
  const firstName = person.name.split(' ')[0]
  const [kind, setKind] = useState(mode === 'sick' ? 'sick' : 'pto')
  const [from, setFrom] = useState(mode === 'sick' ? today : '')
  const [to, setTo] = useState(mode === 'sick' ? today : '')
  const [hours, setHours] = useState({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  // Hours already on each date (waiting or approved, any kind): the 8-hour limit.
  const taken = useMemo(() => {
    const t = {}
    for (const r of data.requests || []) {
      if (r.status !== 'waiting' && r.status !== 'approved') continue
      for (const d of r.days) if (!d.cancelled_at) t[d.day] = (t[d.day] || 0) + d.hours
    }
    return t
  }, [data.requests])

  const rows = useMemo(() => lines(from, to, holidays), [from, to, holidays])
  const dayRows = rows.filter(r => r.day)
  const hoursOf = d => hours[d] ?? Math.max(1, Math.min(8, 8 - (taken[d] || 0)))
  const picked = dayRows.map(r => ({ day: r.day, hours: hoursOf(r.day) }))
  const used = picked.reduce((s, d) => s + d.hours, 0)

  // Hours per year, against what is left in that year.
  const perYear = {}
  for (const d of picked) {
    const y = Number(d.day.slice(0, 4))
    perYear[y] = (perYear[y] || 0) + d.hours
  }
  const yearList = Object.keys(perYear).map(Number).sort()

  const block = (() => {
    if (!from || !to) return ''
    if (to < from) return 'To is before From.'
    if (spanDays(from, to) > MAX_DAYS * 2 || dayRows.length > MAX_DAYS) return `Pick a shorter range: at most ${MAX_DAYS} weekdays at a time.`
    if (mode === 'pto' && from < today) return 'Time off is requested for today or later.'
    if (kind === 'sick' && self && to > today) return 'A sick day is recorded on the day or after it.'
    if (dayRows.length === 0) return 'There is no weekday to book between those dates.'
    const shut = yearList.find(y => !years.includes(y))
    if (shut) return self ? `${shut} isn't set up yet. Ask ${approver} to open it.` : `${shut} isn't set up yet. Open it in Settings first.`
    const over = picked.find(d => (taken[d.day] || 0) + d.hours > 8)
    if (over) return `${dayLabel(over.day)} would pass 8 hours with the ${taken[over.day]} ${taken[over.day] === 1 ? 'hour' : 'hours'} already booked that day.`
    for (const y of yearList) {
      const have = left[y]?.[kind] ?? 0
      if (perYear[y] > have) {
        const whose = self ? 'You have' : `${firstName} has`
        const what = kind === 'sick' ? `${hoursAndDays(have)} of sick leave` : hoursAndDays(have)
        const inYear = yearList.length > 1 ? ` in ${y}` : ''
        return `${whose} ${what} left${inYear}, so this can't be ${mode === 'add' ? 'added' : 'sent'}.`
      }
    }
    return ''
  })()

  async function send() {
    if (busy || block || dayRows.length === 0) return
    setBusy(true)
    setError('')
    try {
      const res = mode === 'add'
        ? await callApi('time_off_manager_add', { email: person.email, kind, days: picked })
        : await callApi('time_off_request_create', { kind, days: picked })
      if (res?.error) throw new Error(res.error)
      onDone(mode === 'add' ? `Time off added for ${person.name}.` : kind === 'sick' ? `Sick day recorded. ${approver} has been asked to confirm it.` : `Request sent to ${approver}.`)
    } catch (e) {
      setError(e.message || 'That did not save')
      setBusy(false)
    }
  }

  const title = mode === 'add' ? `Add time off for ${person.name}` : mode === 'sick' ? 'Record sick day' : 'Request time off'
  const sendLabel = mode === 'add' ? 'Add time off' : mode === 'sick' ? 'Record sick day' : `Send to ${approver}`
  const ready = from && to && !block && dayRows.length > 0
  const minDate = mode === 'pto' ? today : undefined
  const maxDate = mode === 'sick' ? today : undefined

  return (
    <Modal title={title} onClose={() => { if (!busy) onClose() }} width={560}
      footer={(
        <>
          <button type="button" onClick={onClose} disabled={busy} style={btnState(btnSecondary, busy)}>Cancel</button>
          <button type="button" onClick={send} disabled={!ready || busy} style={btnState(btnPrimary, !ready || busy)}>{busy ? 'Saving...' : sendLabel}</button>
        </>
      )}>
      {mode === 'sick' && <p style={{ margin: '0 0 14px', fontSize: '13px', color: 'var(--vfo-muted)' }}>For today or a day that has passed. You never have to give a reason.</p>}
      {mode === 'add' && (
        <div style={{ marginBottom: '14px' }}>
          <div style={formLabel}>Type{REQ}</div>
          <div role="radiogroup" aria-label="Type" style={{ display: 'flex', gap: '18px' }}>
            {[['pto', 'PTO'], ['sick', 'Sick leave']].map(([k, l]) => (
              <label key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13.5px', color: 'var(--vfo-ink)', cursor: 'pointer' }}>
                <input type="radio" name="to-kind" checked={kind === k} onChange={() => setKind(k)} />{l}
              </label>
            ))}
          </div>
        </div>
      )}
      <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 180px' }}>
          <label htmlFor="to-from" style={formLabel}>From{REQ}</label>
          <input id="to-from" type="date" value={from} min={minDate} max={maxDate}
            onChange={e => { const v = e.target.value; setFrom(v); if (!to || to < v) setTo(v) }} style={formInput} />
        </div>
        <div style={{ flex: '1 1 180px' }}>
          <label htmlFor="to-to" style={formLabel}>To{REQ}</label>
          <input id="to-to" type="date" value={to} min={from || minDate} max={maxDate} onChange={e => setTo(e.target.value)} style={formInput} />
        </div>
      </div>

      {rows.length > 0 && (
        <div style={{ marginTop: '14px', border: '1px solid var(--vfo-border-soft)', borderRadius: '10px', overflow: 'hidden' }}>
          {rows.map((r, i) => (
            <div key={r.day || r.days[0]} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', padding: '8px 12px', borderTop: i ? '1px solid var(--vfo-border-soft)' : 'none', fontSize: '13px' }}>
              {r.skip ? (
                <>
                  <span style={{ color: 'var(--vfo-muted)' }}>{r.label}</span>
                  <span style={{ color: 'var(--vfo-faint)', fontSize: '12.5px' }}>{r.why}</span>
                </>
              ) : (
                <>
                  <span style={{ fontWeight: 600, color: 'var(--vfo-ink)' }}>{dayLabel(r.day)}</span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <select aria-label={`Hours on ${dayLabel(r.day)}`} value={hoursOf(r.day)}
                      onChange={e => setHours(h => ({ ...h, [r.day]: Number(e.target.value) }))}
                      style={{ ...formInput, width: 'auto', padding: '5px 8px', fontSize: '13px' }}>
                      {[8, 7, 6, 5, 4, 3, 2, 1].map(n => <option key={n} value={n}>{n}</option>)}
                    </select>
                    <span style={{ color: 'var(--vfo-muted)', fontSize: '12.5px' }}>hours</span>
                  </span>
                </>
              )}
            </div>
          ))}
        </div>
      )}

      {dayRows.length > 0 && (
        <div style={{ marginTop: '14px', fontSize: '13.5px', color: 'var(--vfo-ink-2)', lineHeight: 1.6 }}>
          {block ? (
            <>This uses <strong>{hoursAndDays(used)}</strong>.<div role="alert" style={{ color: '#d93025', fontWeight: 600, marginTop: '4px' }}>{block}</div></>
          ) : (
            <>
              This uses <strong>{hoursAndDays(used)}</strong>{kind === 'sick' && mode === 'sick' ? ` of sick leave once ${approver} confirms it` : ''}.{' '}
              {yearList.map((y, i) => (
                <span key={y}>
                  {i === 0 ? (self ? 'You would have ' : `${firstName} would have `) : ' and '}
                  <strong>{hoursAndDays((left[y]?.[kind] ?? 0) - perYear[y])}</strong>
                  {kind === 'sick' && mode === 'add' ? ' of sick leave' : ''}
                  {yearList.length > 1 ? ` in ${y}` : ''}
                </span>
              ))} left.
              {mode === 'add' && ` It counts straight away, and ${firstName} gets a bell.`}
            </>
          )}
        </div>
      )}
      {error && <div role="alert" style={{ fontSize: '12.5px', color: '#d93025', fontWeight: 600, marginTop: '10px' }}>{error}</div>}
    </Modal>
  )
}
