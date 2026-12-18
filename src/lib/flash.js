import { useEffect, useState } from 'react'

// Every green confirmation in the portal, a bar or a line under a form, goes by itself 5
// seconds after it appears (Jake, 2026-12-18; HOUSE_STYLE §1 "After an action"). An error
// in a form is not a confirmation: it stays until the next action.
export const FLASH_MS = 5000

/**
 * Clears `value` (via `clear()`) FLASH_MS after it is set, when `isSuccess(value)` says it
 * is a confirmation. A new value restarts the 5 seconds.
 *   useFlash(msg, () => setMsg(null), m => m?.tone === 'success')
 */
export function useFlash(value, clear, isSuccess = v => !!v) {
  const show = !!value && isSuccess(value)
  useEffect(() => {
    if (!show) return undefined
    const t = setTimeout(clear, FLASH_MS)
    return () => clearTimeout(t)
  }, [value, show]) // eslint-disable-line react-hooks/exhaustive-deps
}

/** A message state that empties itself FLASH_MS after each set (Portal Backlog's model). */
export function useTimedMessage(empty = null) {
  const [message, setMessage] = useState(empty)
  useFlash(message, () => setMessage(empty))
  return [message, setMessage]
}
