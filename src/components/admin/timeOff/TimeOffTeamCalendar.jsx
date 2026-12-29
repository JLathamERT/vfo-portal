import { useEffect, useRef, useState } from 'react'
import { callApi } from '../../../lib/api'
import { ProfileCard } from '../../shared/ProfileKit'
import NotReadyCard from '../../shared/NotReadyCard'
import { Skeleton } from '../../shared/Skeleton'
import TimeOffCalendar, { DAY_COLORS, useKeptMonth } from './TimeOffCalendar'

// Time Off > Calendar (spec Behaviour 32-36): who is off each day, for every admin.
// Each day shows only names and "Off": the server never sends the type, hours or
// status, so sick leave can't show here. The month on screen stays while moving
// between sub-tabs, and each month loaded is kept for the visit, so going back to
// one draws at once. A month still loading keeps the grid's size and shows skeletons.

const MAX_CHIPS = 4
const months = new Map() // "2027-1" -> the server's answer for that month
let lastYears = null

const keyOf = m => `${m.year}-${m.month}`

export default function TimeOffTeamCalendar({ isManager = false }) {
  const [kept, keepMonth] = useKeptMonth('timeOffTeamMonth1')
  const [shown, setShown] = useState(() => (kept && months.get(keyOf(kept))) || null)
  const [years, setYears] = useState(lastYears)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const latest = useRef(0)

  // silent: refresh the month on screen without skeletons (it is already drawn).
  async function load(m, silent = false) {
    const ticket = ++latest.current
    const cached = m && months.get(keyOf(m))
    if (cached && !silent) { setShown(cached); setLoading(false); return }
    if (!silent) setLoading(true)
    try {
      const res = await callApi('time_off_calendar_load', m ? { year: m.year, month: m.month } : {})
      if (ticket !== latest.current) return // the person has moved to another month
      if (res?.error) throw new Error(res.error)
      lastYears = res.years
      setYears(res.years)
      if (res.year !== null) {
        months.set(keyOf(res), res)
        keepMonth({ year: res.year, month: res.month })
      }
      setShown(res)
      setError('')
    } catch (e) {
      if (ticket === latest.current) setError(e.message || 'Could not load the calendar')
    } finally {
      if (ticket === latest.current) setLoading(false)
    }
  }
  useEffect(() => {
    // The kept answer draws at once; ask again anyway so a change made elsewhere
    // shows, and forget the other months, which may be out of date too.
    const here = kept && months.get(keyOf(kept))
    months.clear()
    if (here) months.set(keyOf(kept), here)
    load(kept, !!here)
  }, [])

  function pick(m) {
    keepMonth(m)
    setShown(prev => (prev ? { ...prev, year: m.year, month: m.month, days: [], holidays: [] } : prev))
    load(m)
  }

  if (error && !shown) return <div role="alert" style={{ fontSize: '13px', color: '#d93025' }}>{error}</div>
  if (!shown || !years) {
    return (
      <ProfileCard icon="calendar" title="Who is off">
        <Skeleton width="100%" height={560} style={{ borderRadius: '12px' }} />
      </ProfileCard>
    )
  }
  if (years.length === 0) {
    return (
      <NotReadyCard title="No year is open yet">
        {isManager ? 'Open one in Settings. The calendar fills in once a year is open.' : 'Ask Jena to open one. The calendar fills in once a year is open.'}
      </NotReadyCard>
    )
  }

  const byDay = new Map((shown.days || []).map(d => [d.day, d.names]))
  const holidays = new Map((shown.holidays || []).map(h => [h.holiday_date, h.name]))
  function dayChips(iso) {
    if (holidays.has(iso)) return [{ label: holidays.get(iso), color: DAY_COLORS.holiday }]
    const names = byDay.get(iso) || []
    const chips = names.slice(0, names.length > MAX_CHIPS ? MAX_CHIPS - 1 : MAX_CHIPS).map(n => ({ label: `${n} · Off`, color: DAY_COLORS.off }))
    if (names.length > chips.length) {
      const rest = names.slice(chips.length)
      chips.push({ label: `+${rest.length} more`, title: rest.map(n => `${n} · Off`).join('\n'), color: DAY_COLORS.taken })
    }
    return chips
  }

  return (
    <ProfileCard icon="calendar" title="Who is off">
      {error && <div role="alert" style={{ fontSize: '13px', color: '#d93025', marginBottom: '10px' }}>{error}</div>}
      <TimeOffCalendar years={years} today={shown.today} month={{ year: shown.year, month: shown.month }} onMonth={pick}
        dayChips={dayChips} loading={loading}
        legend={[{ label: 'Off', color: DAY_COLORS.off }, { label: 'Company holiday', color: DAY_COLORS.holiday }]} />
    </ProfileCard>
  )
}
