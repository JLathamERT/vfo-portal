import { useEffect, useState } from 'react'

// How the Help (?) panel's "Take the tour again" reaches the portal's tour
// (2026-12-10). The Help button is mounted once for the whole site (App.jsx), the
// tour inside MemberPortal / ClientPortal, so they talk through this module.
// `on` = the portal_tours switch answered On this visit (kept in sessionStorage so
// the member's client page, which has no tour, still offers the link and sends
// them back to /member to take it).

const EVENT = 'vfo:portal-tour'
const ON_KEY = 'vfoTourOn'
const REPLAY_KEY = 'vfoTourReplay'
let mounted = false
const subs = new Set()

function read(key) { try { return sessionStorage.getItem(key) } catch { return null } }
function write(key, value) { try { if (value == null) sessionStorage.removeItem(key); else sessionStorage.setItem(key, value) } catch { /* private window */ } }

/** The portal's tour: mounted (true) or gone; `on` = the switch's answer, when known. */
export function setTourState(isMounted, on) {
  mounted = isMounted
  if (on !== undefined) write(ON_KEY, on ? '1' : null)
  subs.forEach((f) => f())
}

/** { offered, here }: offered = show the link; here = the tour is on this page. */
export function useTourOffer() {
  const [, bump] = useState(0)
  useEffect(() => {
    const f = () => bump((n) => n + 1)
    subs.add(f)
    return () => { subs.delete(f) }
  }, [])
  return { offered: read(ON_KEY) === '1', here: mounted }
}

export function requestTour() { window.dispatchEvent(new Event(EVENT)) }
export function onTourRequest(cb) {
  window.addEventListener(EVENT, cb)
  return () => window.removeEventListener(EVENT, cb)
}

/** Asked from a page without the tour: the portal starts it when it next loads. */
export function askTourOnArrival() { write(REPLAY_KEY, '1') }
export function takeTourOnArrival() {
  const asked = read(REPLAY_KEY) === '1'
  write(REPLAY_KEY, null)
  return asked
}
