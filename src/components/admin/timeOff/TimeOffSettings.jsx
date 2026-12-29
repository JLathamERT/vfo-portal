import { useEffect, useMemo, useState } from 'react'
import { callApi } from '../../../lib/api'
import { formatDate } from '../../../lib/dates'
import { useTimedMessage } from '../../../lib/flash'
import { ProfileCard, formInput, formLabel } from '../../shared/ProfileKit'
import { MiniTabs } from '../../shared/SubTabs'
import Modal from '../../shared/Modal'
import NotReadyCard from '../../shared/NotReadyCard'
import ActionMessages from '../../shared/ActionMessages'
import { Skeleton, TableSkeleton } from '../../shared/Skeleton'
import { BTN_SMALL, btnDanger, btnOutline, btnPrimary, btnSecondary, btnState } from '../../shared/buttonStyles'
import { innerHeaderStyle, innerRowStyle } from '../accountingTable'
import { daysText, hoursText } from './timeOffFormat'

// Time Off > Settings (spec Behaviour 37-44), managers only: one mini-tab per open
// year, newest last, and "+ Open <next year>". Each year has its company holidays and
// everyone's hours. Nothing is copied from the year before: Jena types carry-forward,
// with what each person had left shown beside it.

const YEAR_KEY = 'timeOffSettingsYear1'
const REQ = <span style={{ color: '#d93025' }}> *</span>
const HOLIDAY_COLS = 'minmax(180px, 1fr) 130px 90px'
const HOURS_COLS = 'minmax(170px, 1.2fr) 1fr 1fr 1.7fr'

export default function TimeOffSettings() {
  const [data, setData] = useState(null)
  const [year, setYear] = useState(() => { try { return Number(sessionStorage.getItem(YEAR_KEY)) || null } catch { return null } })
  const [error, setError] = useState('')
  const [success, setSuccess] = useTimedMessage('')
  const [opening, setOpening] = useState(null)

  async function load(y = year) {
    try {
      const res = await callApi('time_off_settings_load', y ? { year: y } : {})
      if (res?.error) throw new Error(res.error)
      setData(res)
      if (res.year) {
        setYear(res.year)
        try { sessionStorage.setItem(YEAR_KEY, String(res.year)) } catch { /* private mode */ }
      }
    } catch (e) {
      setError(e.message || 'Could not load the settings')
    }
  }
  useEffect(() => { load() }, [])

  function pickYear(y) {
    setYear(y)
    try { sessionStorage.setItem(YEAR_KEY, String(y)) } catch { /* private mode */ }
    load(y)
  }

  if (!data) {
    return (
      <>
        <ActionMessages error={error} onCloseError={() => setError('')} />
        <div style={{ display: 'flex', gap: '6px', marginBottom: '14px' }}>
          <Skeleton width={60} height={33} style={{ borderRadius: '8px' }} />
          <Skeleton width={110} height={33} style={{ borderRadius: '8px' }} />
        </div>
        <SettingsSkeleton />
      </>
    )
  }

  const openButton = data.next_to_open && (
    <button type="button" onClick={() => setOpening(data.next_to_open)} style={btnOutline}>+ Open {data.next_to_open}</button>
  )

  return (
    <>
      <ActionMessages error={error} onCloseError={() => setError('')} success={success} onCloseSuccess={() => setSuccess('')} />
      {data.years.length === 0 ? (
        <NotReadyCard title="No year is open yet" action={openButton}>
          Open a year to set its company holidays and everyone's hours. Nobody can request time off in a year that isn't open.
        </NotReadyCard>
      ) : (
        <>
          <MiniTabs tabs={data.years.map(y => ({ key: y, label: String(y) }))} active={data.year} onChange={pickYear}>
            {openButton}
          </MiniTabs>
          <Holidays key={`h-${data.year}`} year={data.year} holidays={data.holidays}
            onChanged={msg => { setError(''); setSuccess(msg); load(data.year) }} onError={setError} />
          <Hours key={`p-${data.year}`} year={data.year} people={data.people}
            onSaved={msg => { setError(''); setSuccess(msg); load(data.year) }} onError={setError} />
        </>
      )}
      {opening && (
        <OpenYearModal year={opening} onClose={() => setOpening(null)}
          onOpened={y => { setOpening(null); setError(''); setSuccess(`${y} is open.`); pickYear(y) }} />
      )}
    </>
  )
}

function SettingsSkeleton() {
  return (
    <>
      <ProfileCard icon="calendar" title={<Skeleton width={190} height={16} />}>
        <TableSkeleton cols={HOLIDAY_COLS} rows={3} card={false} pad="9px 0" />
      </ProfileCard>
      <ProfileCard icon="users" title={<Skeleton width={190} height={16} />}>
        <TableSkeleton cols={HOURS_COLS} rows={6} card={false} pad="9px 0" />
      </ProfileCard>
    </>
  )
}

function OpenYearModal({ year, onClose, onOpened }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function open() {
    setBusy(true)
    setError('')
    try {
      const res = await callApi('time_off_year_open', { year })
      if (res?.error) throw new Error(res.error)
      onOpened(year)
    } catch (e) {
      setError(e.message || 'Could not open the year')
      setBusy(false)
    }
  }
  return (
    <Modal title={`Open ${year}?`} onClose={() => { if (!busy) onClose() }} width={480}
      footer={(
        <>
          <button type="button" onClick={onClose} disabled={busy} style={btnState(btnSecondary, busy)}>Not yet</button>
          <button type="button" onClick={open} disabled={busy} style={btnState(btnPrimary, busy)}>{busy ? 'Opening...' : `Open ${year}`}</button>
        </>
      )}>
      <div style={{ fontSize: '13.5px', color: 'var(--vfo-ink-2)', lineHeight: 1.6 }}>
        <p style={{ margin: '0 0 10px' }}>Everyone starts on 120 hours of PTO and 40 hours of sick leave. Carried forward starts at 0. Each row shows what the person has left in {year - 1}, so you can bring it over.</p>
        <p style={{ margin: 0 }}>There are no holidays until you add them. Once it is open, the team can request days in {year}.</p>
      </div>
      {error && <div style={{ fontSize: '12.5px', color: '#d93025', fontWeight: 600, marginTop: '10px' }}>{error}</div>}
    </Modal>
  )
}

function Holidays({ year, holidays, onChanged, onError }) {
  const [name, setName] = useState('')
  const [date, setDate] = useState('')
  const [busy, setBusy] = useState(null)
  const ready = name.trim() !== '' && date !== ''

  async function add() {
    if (!ready || busy) return
    setBusy('add')
    try {
      const res = await callApi('time_off_holiday_save', { name: name.trim(), date })
      if (res?.error) throw new Error(res.error)
      setName('')
      setDate('')
      onChanged(`${name.trim()} added.`)
    } catch (e) {
      onError(e.message || 'Could not add the holiday')
    } finally {
      setBusy(null)
    }
  }

  async function remove(h) {
    if (busy) return
    setBusy(h.id)
    try {
      const res = await callApi('time_off_holiday_remove', { id: h.id })
      if (res?.error) throw new Error(res.error)
      onChanged(`${h.name} removed.`)
    } catch (e) {
      onError(e.message || 'Could not remove the holiday')
    } finally {
      setBusy(null)
    }
  }

  return (
    <ProfileCard icon="calendar" title={`Company holidays ${year}`} sub="A holiday shows on everyone's calendar and never counts against anyone's hours.">
      <div style={{ overflowX: 'auto' }}>
        <div style={{ minWidth: '420px' }}>
          <div style={{ ...innerHeaderStyle, gridTemplateColumns: HOLIDAY_COLS }}><span>Holiday</span><span>Date</span><span /></div>
          {holidays.length === 0 ? (
            <div style={{ ...innerRowStyle, display: 'block', textAlign: 'center', color: 'var(--vfo-faint)' }}>No holidays in {year} yet.</div>
          ) : holidays.map(h => (
            <div key={h.id} style={{ ...innerRowStyle, gridTemplateColumns: HOLIDAY_COLS }}>
              <span style={{ fontWeight: 600, color: 'var(--vfo-ink)' }}>{h.name}</span>
              <span>{formatDate(h.holiday_date)}</span>
              <span style={{ textAlign: 'right' }}>
                <button type="button" onClick={() => remove(h)} disabled={!!busy} style={btnState({ ...btnDanger, ...BTN_SMALL }, !!busy)}>
                  {busy === h.id ? 'Removing...' : 'Remove'}
                </button>
              </span>
            </div>
          ))}
        </div>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: '12px', marginTop: '16px' }}>
        <div style={{ flex: '1 1 240px' }}>
          <label htmlFor="to-hol-name" style={formLabel}>Holiday name{REQ}</label>
          <input id="to-hol-name" type="text" value={name} maxLength={120} onChange={e => setName(e.target.value)} style={formInput} />
        </div>
        <div>
          <label htmlFor="to-hol-date" style={formLabel}>Date{REQ}</label>
          <input id="to-hol-date" type="date" value={date} min={`${year}-01-01`} max={`${year}-12-31`} onChange={e => setDate(e.target.value)} style={formInput} />
        </div>
        <button type="button" onClick={add} disabled={!ready || !!busy} style={btnState(btnPrimary, !ready || !!busy)}>
          {busy === 'add' ? 'Adding...' : 'Add holiday'}
        </button>
      </div>
    </ProfileCard>
  )
}

const FIELDS = [
  ['pto_hours', 'PTO'],
  ['sick_hours', 'sick'],
  ['carried_hours', 'carried'],
]

function Hours({ year, people, onSaved, onError }) {
  const [edits, setEdits] = useState({})
  const [busy, setBusy] = useState(false)

  const valueOf = (p, f) => (edits[p.email]?.[f] ?? String(p[f]))
  const valid = v => /^\d+$/.test(v) && Number(v) <= 2000
  const changed = useMemo(() => people.filter(p => FIELDS.some(([f]) => valueOf(p, f) !== String(p[f]))), [people, edits])
  const allValid = changed.every(p => FIELDS.every(([f]) => valid(valueOf(p, f))))
  const canSave = changed.length > 0 && allValid && !busy

  function set(email, field, v) {
    setEdits(e => ({ ...e, [email]: { ...e[email], [field]: v.replace(/[^\d]/g, '') } }))
  }

  async function save() {
    if (!canSave) return
    setBusy(true)
    try {
      const rows = changed.map(p => ({ email: p.email, ...Object.fromEntries(FIELDS.map(([f]) => [f, Number(valueOf(p, f))])) }))
      const res = await callApi('time_off_allowance_save', { year, rows })
      if (res?.error) throw new Error(res.error)
      setEdits({})
      onSaved(`Hours saved for ${rows.length} ${rows.length === 1 ? 'person' : 'people'}.`)
    } catch (e) {
      onError(e.message || 'Could not save the hours')
    } finally {
      setBusy(false)
    }
  }

  return (
    <ProfileCard icon="users" title={`Each person's hours ${year}`} sub="Type whole hours. A day is always 8 hours.">
      <div style={{ overflowX: 'auto' }}>
        <div style={{ minWidth: '840px' }}>
          <div style={{ ...innerHeaderStyle, gridTemplateColumns: HOURS_COLS }}>
            <span>Name</span><span>PTO a year</span><span>Paid sick leave a year</span><span>Carried forward from {year - 1}</span>
          </div>
          {people.map(p => (
            <div key={p.email} style={{ ...innerRowStyle, gridTemplateColumns: HOURS_COLS }}>
              <span style={{ fontWeight: 600, color: 'var(--vfo-ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', lineHeight: '32px' }} title={p.email}>{p.name}</span>
              {FIELDS.map(([f, what]) => {
                const v = valueOf(p, f)
                const ok = valid(v)
                return (
                  <span key={f} style={{ display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0 }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <input type="text" inputMode="numeric" aria-label={`${p.name} ${what} hours`} value={v}
                      onChange={e => set(p.email, f, e.target.value)}
                      style={{ ...formInput, width: '76px', padding: '7px 10px', fontSize: '13px', ...(ok ? null : { borderColor: '#d93025' }) }} />
                    <span style={{ fontSize: '12.5px', color: 'var(--vfo-muted)', whiteSpace: 'nowrap' }}>{ok ? `(${daysText(Number(v))})` : 'whole hours'}</span>
                    {f === 'carried_hours' && p.prev_pto_left != null && (
                      <span style={{ fontSize: '12px', color: 'var(--vfo-faint)', whiteSpace: 'nowrap' }}>Left in {year - 1}: {hoursText(p.prev_pto_left)}</span>
                    )}
                    </span>
                  </span>
                )
              })}
            </div>
          ))}
        </div>
      </div>
      <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '12px' }}>
        {changed.length > 0 && <span style={{ fontSize: '12.5px', color: 'var(--vfo-muted)' }}>{changed.length} {changed.length === 1 ? 'row' : 'rows'} changed</span>}
        <button type="button" onClick={save} disabled={!canSave} style={btnState(btnPrimary, !canSave)}>{busy ? 'Saving...' : 'Save changes'}</button>
      </div>
    </ProfileCard>
  )
}
