import { useLayoutEffect, useRef, useState } from 'react'
import { btnPrimary } from '../../shared/buttonStyles'

// A one-time tutorial step (2026-12-09), like a new website's tour: a bubble
// with an arrow pointing at one element (`selector`), which gets a pulsing blue
// ring the same shape as the element. There is no Skip: the person moves on
// with the bubble's button, and is never made to use the feature itself.
// With `block`, the rest of the page dims and can't be clicked; `clickThrough`
// still lets the highlighted element be clicked (My requests). Without
// `block` the page stays usable (the Delete step: they work through their list
// while the bubble stays up). If the element isn't on screen, the bubble sits
// in the middle of the window. The pulse class is also used on the page's
// Delete buttons.

const PAD = 6
const BUBBLE_W = 330

export const TOUR_STYLE = `
@keyframes vfoTourPulse {
  0% { box-shadow: 0 0 0 0 rgba(18,94,204,0.55); }
  70% { box-shadow: 0 0 0 10px rgba(18,94,204,0); }
  100% { box-shadow: 0 0 0 0 rgba(18,94,204,0); }
}
.vfo-tour-pulse { animation: vfoTourPulse 1.6s ease-out infinite; }
@media (prefers-reduced-motion: reduce) { .vfo-tour-pulse { animation: none; box-shadow: 0 0 0 3px rgba(18,94,204,0.45); } }
`

export default function BacklogTour({ selector, step, total, title, text, block = false, clickThrough = false, primary }) {
  const [rect, setRect] = useState(null)
  const scrolled = useRef(null)

  // Follow the element as the page scrolls, resizes or re-lays out.
  useLayoutEffect(() => {
    let frame
    const tick = () => {
      const el = document.querySelector(selector)
      if (el) {
        if (scrolled.current !== el) {
          scrolled.current = el
          el.scrollIntoView({ block: 'center', behavior: 'smooth' })
        }
        const r = el.getBoundingClientRect()
        const radius = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0
        setRect((p) => (p && p.top === r.top && p.left === r.left && p.width === r.width && p.height === r.height && p.radius === radius ? p
          : { top: r.top, left: r.left, width: r.width, height: r.height, radius }))
      } else {
        setRect((p) => (p === null ? p : null))
      }
      frame = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(frame)
  }, [selector])

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1200
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800
  const w = Math.min(BUBBLE_W, vw - 24)

  // The hole around the element, rounded to match it.
  const hole = rect && {
    top: rect.top - PAD, left: rect.left - PAD,
    width: rect.width + PAD * 2, height: rect.height + PAD * 2,
  }
  const holeRadius = rect ? `${rect.radius + PAD}px` : 0

  // The bubble goes under the element when there's room, else above it.
  let bubble = { top: vh / 2 - 90, left: (vw - w) / 2 }
  let arrow = null
  if (hole) {
    const centre = hole.left + hole.width / 2
    const left = Math.max(12, Math.min(vw - w - 12, centre - w / 2))
    const below = hole.top + hole.height + 220 < vh
    bubble = below ? { top: hole.top + hole.height + 14, left } : { bottom: vh - hole.top + 14, left }
    arrow = { left: Math.max(16, Math.min(w - 16, centre - left)), below }
  }

  const dim = 'rgba(10, 20, 40, 0.55)'
  // Clear click-catchers around (and, unless clickThrough, over) the hole.
  const catcher = (style) => <div style={{ position: 'fixed', zIndex: 1201, ...style }} />

  return (
    <>
      <style>{TOUR_STYLE}</style>
      {block && (hole ? (
        <>
          <div aria-hidden="true" style={{
            position: 'fixed', ...hole, borderRadius: holeRadius, boxShadow: `0 0 0 9999px ${dim}`,
            pointerEvents: 'none', zIndex: 1200,
          }} />
          {catcher({ top: 0, left: 0, right: 0, height: Math.max(0, hole.top) })}
          {catcher({ top: hole.top + hole.height, left: 0, right: 0, bottom: 0 })}
          {catcher({ top: hole.top, left: 0, width: Math.max(0, hole.left), height: hole.height })}
          {catcher({ top: hole.top, left: hole.left + hole.width, right: 0, height: hole.height })}
          {!clickThrough && catcher({ ...hole })}
        </>
      ) : <div style={{ position: 'fixed', inset: 0, background: dim, zIndex: 1200 }} />)}
      {hole && (
        <div className="vfo-tour-pulse" aria-hidden="true" style={{
          position: 'fixed', ...hole, borderRadius: holeRadius, border: '2px solid #2f7ff0',
          pointerEvents: 'none', zIndex: 1202, boxSizing: 'border-box',
        }} />
      )}
      <div role="dialog" aria-modal={block} aria-label={title} style={{
        position: 'fixed', ...bubble, width: w, zIndex: 1203, boxSizing: 'border-box',
        background: 'var(--vfo-card)', color: 'var(--vfo-ink)', border: '1px solid var(--vfo-border-soft)',
        borderRadius: '14px', boxShadow: '0 12px 36px rgba(0,0,0,0.28)', padding: '16px 18px 14px',
        fontFamily: 'Inter, sans-serif',
      }}>
        {arrow && (
          <span aria-hidden="true" style={{
            position: 'absolute', left: arrow.left - 9, width: 18, height: 18,
            background: 'var(--vfo-card)', transform: 'rotate(45deg)',
            ...(arrow.below
              ? { top: -9, borderLeft: '1px solid var(--vfo-border-soft)', borderTop: '1px solid var(--vfo-border-soft)' }
              : { bottom: -9, borderRight: '1px solid var(--vfo-border-soft)', borderBottom: '1px solid var(--vfo-border-soft)' }),
          }} />
        )}
        <div style={{ fontSize: '10.5px', fontWeight: 700, letterSpacing: '0.6px', textTransform: 'uppercase', color: 'var(--vfo-accent-text)', marginBottom: '6px' }}>
          Step {step} of {total}
        </div>
        <div style={{ fontSize: '15px', fontWeight: 700, marginBottom: '6px' }}>{title}</div>
        <div style={{ fontSize: '13px', lineHeight: 1.55, color: 'var(--vfo-muted)' }}>{text}</div>
        {primary && (
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '14px' }}>
            <button type="button" style={btnPrimary} onClick={primary.onClick}>{primary.label}</button>
          </div>
        )}
      </div>
    </>
  )
}
