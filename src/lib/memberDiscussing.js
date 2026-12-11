// A Lost / Removed member the team is still talking to about another membership
// (2026-12-11, Jake + Paul). They stay Lost / Removed everywhere; only sign-in stays
// open, up to and including `discussing_until` (an ET calendar day), and then they
// are switched off with no further step. The backend keeps the same rule in
// utils/member-discussing.ts (edge repo), which also owns the dates.

export const DISCUSSING_DAYS = 15

export const isGoneStatus = (status) => status === 'Lost' || status === 'Removed'

export const etToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })

export function isStillDiscussing(m, today = etToday()) {
  if (!m || !isGoneStatus(m.elite_status)) return false
  const until = m.discussing_until ? String(m.discussing_until).slice(0, 10) : ''
  return !!until && until >= today
}

// The day they were switched off: the day after their last sign-in day (a "Switch off
// now" sets that last day to yesterday, so this is the day it was pressed).
export function switchedOffOn(m) {
  if (!m?.discussing_until) return null
  const [y, mo, d] = String(m.discussing_until).slice(0, 10).split('-').map(Number)
  return new Date(Date.UTC(y, mo - 1, d + 1)).toISOString().slice(0, 10)
}

// The status as the MEMBER sees it on their own portal (Jake 2026-12-11): "Lost" and
// "Removed" are internal words, and the only Lost / Removed member who can sign in is
// one the team is still talking to, so they read "Membership ended", in grey.
export const MEMBER_ENDED_COLOR = '#5b6b8c'
export function memberFacingStatus(status) {
  return isGoneStatus(status) ? 'Membership ended' : status
}

// The status as the lists show it: "Lost - discussing" while the window runs.
export function memberStatusText(m) {
  const s = m?.elite_status || 'Active'
  return isStillDiscussing(m) ? `${s} - discussing` : s
}
