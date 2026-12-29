import { useState } from 'react'
import { listSelectStyle } from '../../shared/ListTable'
import { miniTabStyle } from '../../shared/SubTabs'
import { BTN_SMALL, btnSecondary, btnState } from '../../shared/buttonStyles'
import { Skeleton } from '../../shared/Skeleton'

// The month grid for a person's own calendar and the team's (spec Behaviour
// 34-36). Jan to Dec buttons jump straight to a month; the Year dropdown lists the
// open years and keeps the month; Previous and Next cross into the next open year
// and grey out at the ends. There is no month calendar elsewhere in the repo to reuse.
//
// The caller owns which month is on screen (so it stays while moving between
// sub-tabs) and says what goes in each day: chips of { label, color, dashed }. Color
// is never the only difference: the words are in the chip.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

// One look per kind of day: a hex tint and edge with the ink colour for the words,
// so a chip reads in light and dark mode.
export const DAY_COLORS = {
  taken: '#5b6f94',
  booked: '#125ecc',
  waiting: '#c98a14',
  sick: '#7b4fc4',
  holiday: '#1b9254',
  off: '#125ecc',
}

export function chipStyle(color, dashed = false) {
  return {
    background: `${color}24`, color: 'var(--vfo-ink)', border: `1px ${dashed ? 'dashed' : 'solid'} ${color}80`,
    borderLeft: `3px ${dashed ? 'dashed' : 'solid'} ${color}`, borderRadius: '6px', padding: '3px 6px', fontSize: '11.5px', fontWeight: 600, lineHeight: 1.3,
    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
  }
}

const pad = n => String(n).padStart(2, '0')
export const isoOf = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`

/** The month to open on: kept if still in an open year, else today's, else the first open month. */
export function startMonth(years, today, kept) {
  if (kept && years.includes(kept.year)) return kept
  const ty = Number(today.slice(0, 4)), tm = Number(today.slice(5, 7)) - 1
  if (years.includes(ty)) return { year: ty, month: tm }
  const later = years.find(y => y > ty)
  return later ? { year: later, month: 0 } : { year: years[years.length - 1], month: 11 }
}

/** A month kept in sessionStorage, so it stays while the person moves between sub-tabs. */
export function useKeptMonth(key) {
  const [kept, setKept] = useState(() => { try { return JSON.parse(sessionStorage.getItem(key) || 'null') } catch { return null } })
  function keep(m) {
    setKept(m)
    try { sessionStorage.setItem(key, JSON.stringify(m)) } catch { /* private mode */ }
  }
  return [kept, keep]
}

export default function TimeOffCalendar({ years, today, month, onMonth, dayChips, loading = false, legend = null }) {
  const { year, month: m } = month
  const first = years[0], last = years[years.length - 1]
  const atStart = year === first && m === 0
  const atEnd = year === last && m === 11
  const ty = Number(today.slice(0, 4)), tm = Number(today.slice(5, 7)) - 1
  const todayOpen = years.includes(ty)

  function step(delta) {
    let y = year, mm = m + delta
    if (mm < 0) { y = years[years.indexOf(year) - 1]; mm = 11 }
    if (mm > 11) { y = years[years.indexOf(year) + 1]; mm = 0 }
    if (y) onMonth({ year: y, month: mm })
  }

  const firstDay = new Date(Date.UTC(year, m, 1)).getUTCDay()
  const daysInMonth = new Date(Date.UTC(year, m + 1, 0)).getUTCDate()
  const cells = []
  for (let i = 0; i < firstDay; i++) cells.push(null)
  for (let d = 1; d <= daysInMonth; d++) cells.push(d)
  while (cells.length % 7) cells.push(null)

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap', marginBottom: '10px' }}>
        <div style={{ fontSize: '17px', fontWeight: 800, color: 'var(--vfo-heading)' }}>{MONTH_NAMES[m]} {year}</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
          <select aria-label="Year" value={year} onChange={e => onMonth({ year: Number(e.target.value), month: m })} style={{ ...listSelectStyle, padding: '6px 10px', fontSize: '12.5px' }}>
            {years.map(y => <option key={y} value={y}>{y}</option>)}
          </select>
          <button type="button" onClick={() => step(-1)} disabled={atStart} style={btnState({ ...btnSecondary, ...BTN_SMALL }, atStart)}>‹ Previous</button>
          <button type="button" onClick={() => onMonth({ year: ty, month: tm })} disabled={!todayOpen} style={btnState({ ...btnSecondary, ...BTN_SMALL }, !todayOpen)}>Today</button>
          <button type="button" onClick={() => step(1)} disabled={atEnd} style={btnState({ ...btnSecondary, ...BTN_SMALL }, atEnd)}>Next ›</button>
        </div>
      </div>
      {/* The twelve buttons share the full width, as the mockup draws them. */}
      <div role="group" aria-label="Month" style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '12px' }}>
        {MONTHS.map((label, i) => (
          <button key={label} type="button" aria-pressed={i === m} onClick={() => onMonth({ year, month: i })}
            style={{ ...miniTabStyle(i === m), flex: '1 1 64px', minHeight: '36px', padding: '7px 10px' }}>{label}</button>
        ))}
      </div>
      <div style={{ overflowX: 'auto' }}>
        <div style={{ minWidth: '640px', border: '1px solid var(--vfo-border-soft)', borderRadius: '12px', overflow: 'hidden' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', background: 'var(--vfo-tint)' }}>
            {WEEKDAYS.map(w => (
              <div key={w} style={{ padding: '7px 8px', fontSize: '11px', fontWeight: 700, letterSpacing: '0.5px', textTransform: 'uppercase', color: 'var(--vfo-muted)', borderBottom: '1px solid var(--vfo-border-soft)' }}>{w}</div>
            ))}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))' }}>
            {cells.map((d, i) => {
              const iso = d ? isoOf(year, m, d) : null
              const weekend = i % 7 === 0 || i % 7 === 6
              const isToday = iso === today
              const chips = d && !loading ? dayChips(iso) : []
              return (
                <div key={i} style={{
                  minHeight: '74px', minWidth: 0, boxSizing: 'border-box', padding: '6px',
                  borderRight: i % 7 === 6 ? 'none' : '1px solid var(--vfo-border-soft)',
                  borderBottom: i >= cells.length - 7 ? 'none' : '1px solid var(--vfo-border-soft)',
                  background: !d ? 'var(--vfo-tint)' : weekend ? 'var(--vfo-tint)' : 'var(--vfo-card)',
                  display: 'flex', flexDirection: 'column', gap: '4px',
                }}>
                  {d && (
                    <span style={{ fontSize: '12px', fontWeight: 700, color: isToday ? '#fff' : 'var(--vfo-muted)', alignSelf: 'flex-start', ...(isToday ? { background: '#125ecc', borderRadius: '99px', padding: '0 6px' } : null) }}>{d}</span>
                  )}
                  {d && loading && <Skeleton width="80%" height={16} />}
                  {chips.map((c, k) => <div key={k} title={c.title || c.label} style={chipStyle(c.color, c.dashed)}>{c.label}</div>)}
                </div>
              )
            })}
          </div>
        </div>
      </div>
      {legend && (
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '12px' }}>
          {legend.map(l => <div key={l.label} style={chipStyle(l.color, l.dashed)}>{l.label}</div>)}
        </div>
      )}
    </div>
  )
}
