import { useEffect } from 'react'

// Scrolls the page while a card is dragged near the top or bottom of the screen
// (Jake 2026-12-15): the mouse wheel does nothing during a native drag, and the
// browser's own edge scroll never starts under the sticky header. The closer to the
// edge the faster; it keeps going when the pointer is pushed past the edge.
const ZONE = 130 // px from the bottom edge, and below the sticky header
const MAX_SPEED = 1500 // px a second

// How far down the screen the sticky header covers.
function headerBottom() {
  let bottom = 0
  for (const el of document.elementsFromPoint(window.innerWidth / 2, 2)) {
    for (let n = el; n && n !== document.body; n = n.parentElement) {
      const pos = getComputedStyle(n).position
      if (pos === 'sticky' || pos === 'fixed') bottom = Math.max(bottom, n.getBoundingClientRect().bottom)
    }
  }
  return Math.min(bottom, window.innerHeight / 3)
}

export default function useDragAutoScroll(active) {
  useEffect(() => {
    if (!active) return undefined
    let y = null
    let frame = 0
    let last = performance.now()
    const top = headerBottom()
    const onDragOver = (e) => { y = e.clientY }
    const tick = (now) => {
      const dt = Math.min(now - last, 50) / 1000
      last = now
      if (y != null) {
        const up = (top + ZONE - y) / ZONE
        const down = (y - (window.innerHeight - ZONE)) / ZONE
        const pull = up > 0 ? -Math.min(up, 1) : down > 0 ? Math.min(down, 1) : 0
        if (pull) window.scrollBy({ top: pull * Math.abs(pull) * MAX_SPEED * dt, behavior: 'instant' })
      }
      frame = requestAnimationFrame(tick)
    }
    document.addEventListener('dragover', onDragOver)
    frame = requestAnimationFrame(tick)
    return () => { document.removeEventListener('dragover', onDragOver); cancelAnimationFrame(frame) }
  }, [active])
}
