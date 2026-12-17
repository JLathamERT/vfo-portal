import { useEffect, useRef, useState } from 'react'

// A time picked from a short scrolling list, like Zoom's (2026-12-15, Jake): a rounded
// box showing the time; click it and the list opens on the chosen one, shaded with a
// check. options: [{ value, label }]. Arrow keys, Enter and Escape work, and a click
// anywhere else closes it.
const LIST_HEIGHT = 212

export default function TimeDropdown({ value, options, onChange, label }) {
  const [open, setOpen] = useState(false)
  const [at, setAt] = useState(0)
  const [up, setUp] = useState(false)
  const box = useRef(null)
  const list = useRef(null)
  const index = Math.max(0, options.findIndex(o => o.value === value))

  useEffect(() => {
    if (!open) return undefined
    const away = e => { if (!box.current?.contains(e.target)) setOpen(false) }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [open])

  // Opens on the chosen time, and follows the arrow keys. Only the list scrolls, never the page.
  useEffect(() => {
    const row = open && list.current?.children[at]
    if (row) list.current.scrollTop = row.offsetTop - list.current.clientHeight / 2 + row.offsetHeight / 2
  }, [open, at])

  function show() {
    // Upwards when the card or the screen ends too soon below.
    let frame = box.current.parentElement
    while (frame && frame !== document.body && getComputedStyle(frame).overflowY === 'visible') frame = frame.parentElement
    const { top, bottom } = box.current.getBoundingClientRect()
    const floor = Math.min(window.innerHeight, frame ? frame.getBoundingClientRect().bottom : Infinity)
    setUp(floor - bottom < LIST_HEIGHT + 12 && top > LIST_HEIGHT + 12)
    setAt(index)
    setOpen(true)
  }
  const pick = i => { setOpen(false); if (options[i] && options[i].value !== value) onChange(options[i].value) }
  function onKey(e) {
    if (e.key === 'Escape' && open) { e.preventDefault(); setOpen(false) }
    if (e.key === 'Tab') setOpen(false)
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!open) show()
      else setAt(i => Math.min(options.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1))))
    }
    if ((e.key === 'Enter' || e.key === ' ') && open) { e.preventDefault(); pick(at) }
  }

  return (
    <div ref={box} style={{ position: 'relative', flex: '1 1 0', minWidth: 0, maxWidth: '116px' }}>
      <button type="button" role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-label={`${label}: ${options[index]?.label || ''}`} onClick={() => (open ? setOpen(false) : show())} onKeyDown={onKey}
        style={{ width: '100%', boxSizing: 'border-box', padding: '9px 4px', borderRadius: '10px', cursor: 'pointer', fontFamily: 'Inter, sans-serif', fontSize: '14px', fontWeight: 600, whiteSpace: 'nowrap', color: 'var(--vfo-ink)', background: 'var(--vfo-card)', border: `1px solid ${open ? 'var(--vfo-primary)' : 'var(--vfo-border-strong)'}`, boxShadow: open ? '0 0 0 1px var(--vfo-primary)' : 'none' }}>
        {options[index]?.label}
      </button>
      {open && (
        <div ref={list} role="listbox" aria-label={label}
          style={{ position: 'absolute', zIndex: 30, [up ? 'bottom' : 'top']: 'calc(100% + 5px)', left: 0, width: '136px', maxHeight: `${LIST_HEIGHT}px`, overflowY: 'auto', overscrollBehavior: 'contain', boxSizing: 'border-box', padding: '5px', borderRadius: '12px', background: 'var(--vfo-card)', border: '1px solid var(--vfo-border)', boxShadow: '0 12px 32px rgba(20,45,95,0.2)' }}>
          {options.map((o, i) => {
            const chosen = o.value === value
            return (
              <div key={o.value} role="option" aria-selected={chosen} onPointerEnter={e => { if (e.pointerType === 'mouse') e.currentTarget.style.background = 'var(--vfo-tint)' }} onPointerLeave={e => { e.currentTarget.style.background = chosen || i === at ? 'var(--vfo-tint-deep)' : 'transparent' }} onClick={() => pick(i)}
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 10px', borderRadius: '8px', cursor: 'pointer', fontSize: '14px', color: 'var(--vfo-ink)', fontWeight: chosen ? 700 : 400, whiteSpace: 'nowrap', background: chosen || i === at ? 'var(--vfo-tint-deep)' : 'transparent' }}>
                {o.label}
                {chosen && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
