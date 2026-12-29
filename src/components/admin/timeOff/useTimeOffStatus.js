import { useEffect, useState } from 'react'
import { callApi } from '../../../lib/api'

// Team Time Off (2026-12-28): whether the switch is On, and whether this admin manages
// time off (Jena or a superadmin). Asked once when the portal opens (the menu calls this
// hook), kept for the session and shared by every caller, so the menu entry and the
// page's sub-tabs never blink in. The backend refuses everything by itself; this only
// decides what is drawn. `known` is false only before the very first answer.
const KEY = 'timeOffStatus1'

function readCache() {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) || 'null')
    return v && typeof v === 'object' ? { enabled: !!v.enabled, isManager: !!v.isManager, known: true } : null
  } catch { return null }
}

let current = readCache() || { enabled: false, isManager: false, known: false }
let pending = null
const listeners = new Set()

function refresh() {
  if (pending) return pending
  pending = callApi('time_off_status').then(res => {
    if (res?.error) return
    current = { enabled: !!res.enabled, isManager: !!res.is_manager, known: true }
    try { sessionStorage.setItem(KEY, JSON.stringify(current)) } catch { /* private mode */ }
    listeners.forEach(fn => fn(current))
  }).catch(() => { /* keep the last answer */ }).finally(() => { pending = null })
  return pending
}

export function useTimeOffStatus() {
  const [status, setStatus] = useState(current)
  useEffect(() => {
    listeners.add(setStatus)
    setStatus(current)
    refresh()
    return () => { listeners.delete(setStatus) }
  }, [])
  return status
}
