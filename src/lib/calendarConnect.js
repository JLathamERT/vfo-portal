import { useEffect } from 'react'
import { callApi, getLastSeen, getSession, setLastSeen } from './api'
import { browserZone } from './meetingTimes'

// Sending someone to Google to connect their calendar (2026-12-15). The one-time state
// is kept in this tab, so /calendar-connected only finishes a connection that was
// started here.
const STATE_KEY = 'calendarConnectState'

export const connectContext = () => ({ origin: window.location.origin, timezone: browserZone() })

export function goToGoogle(url) {
  sessionStorage.setItem(STATE_KEY, new URL(url).searchParams.get('state') || '')
  window.location.assign(url)
}

/** True once, when this tab is the one that asked for `state`. */
export function claimConnectState(state) {
  const mine = sessionStorage.getItem(STATE_KEY)
  sessionStorage.removeItem(STATE_KEY)
  return !!state && mine === state
}

// The caller's own connection, fetched when their portal opens, so My calendar in
// Settings is complete the moment it is drawn and never appears late (TEAM_RULES §9).
const SEEN = 'mycalendar'
let loading = null
export const knownCalendar = () => getLastSeen(SEEN)
export function loadMyCalendar() {
  loading = loading || callApi('calendar_mine').then(res => { setLastSeen(SEEN, res); return res }).finally(() => { loading = null })
  return loading
}
export function usePreloadMyCalendar() {
  useEffect(() => { if (getSession()) loadMyCalendar().catch(() => { /* the card asks again */ }) }, [])
}

/** Shown beside every button that goes to Google: its box starts unticked. */
export const GOOGLE_TICK_HINT = 'Google shows a box to check. Check it before you continue, or the calendar won\'t connect.'

/** From a signed-in portal: the caller's own calendar. */
export async function connectMyCalendar() {
  const { url } = await callApi('calendar_connect', connectContext(), 1)
  goToGoogle(url)
}
