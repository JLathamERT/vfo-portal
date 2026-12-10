import { useEffect, useRef, useState } from 'react'
import VfoWordmark from './VfoWordmark'
import NotificationBell from '../NotificationBell'
import { TOP_BAR_CSS, TOP_ROUND_BUTTON, TOP_ROUND_BG, TOP_ROUND_BG_OPEN, BELL_ICON } from './topBarTabs'

// The ONE portal top bar (2026-10-20): every portal page and the client page draw
// this, so the bar is identical wherever you are. The page's tab bar goes in
// `children` and sits in the bar itself (one sticky row, 2026-12-09).
// actions: [{ key, label, onClick, tone?: 'gold', active?: bool }]
//
// Account menu (2026-12-09): the name and the action buttons (Admin Editor,
// Settings, Sign Out) live behind one round initials button that opens a
// dropdown, the same on a desktop and a phone. Sign Out always sits last, under
// a divider.

const ICON_PROPS = { width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }
const ACTION_ICONS = {
  settings: (
    <svg {...ICON_PROPS}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  ),
  signout: (
    <svg {...ICON_PROPS}>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  ),
  editor: (
    <svg {...ICON_PROPS}>
      <path d="M12 20h9" /><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z" />
    </svg>
  ),
}

const PERSON_ICON = (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" />
  </svg>
)

// "Jake Latham" -> "JL", "Cher" -> "C", an email -> its first letter.
export function initialsOf(name) {
  const s = String(name || '').trim()
  if (!s) return ''
  if (s.includes('@')) return s.charAt(0).toUpperCase()
  const words = s.split(/\s+/).filter(w => /[A-Za-z0-9]/.test(w.charAt(0)))
  if (!words.length) return s.charAt(0).toUpperCase()
  const first = words[0].charAt(0)
  const last = words.length > 1 ? words[words.length - 1].charAt(0) : ''
  return (first + last).toUpperCase()
}

function AccountMenu({ name, actions }) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef(null)
  const buttonRef = useRef(null)

  useEffect(() => {
    if (!open) return
    const onDown = e => { if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false) }
    const onKey = e => { if (e.key === 'Escape') { setOpen(false); buttonRef.current?.focus() } }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('touchstart', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('touchstart', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const initials = initialsOf(name)
  const signOut = actions.filter(a => a.key === 'signout')
  const rest = actions.filter(a => a.key !== 'signout')

  const item = a => (
    <button key={a.key} role="menuitem" onClick={() => { setOpen(false); a.onClick?.() }}
      style={{ display: 'flex', alignItems: 'center', gap: '10px', width: '100%', padding: '9px 16px', background: a.active ? 'var(--vfo-tint)' : 'transparent', border: 'none', color: 'var(--vfo-ink)', fontSize: '13px', fontWeight: a.active ? 600 : 500, cursor: 'pointer', textAlign: 'left', fontFamily: 'Inter, sans-serif', whiteSpace: 'nowrap' }}
      onMouseEnter={e => { e.currentTarget.style.background = 'var(--vfo-tint)' }}
      onMouseLeave={e => { e.currentTarget.style.background = a.active ? 'var(--vfo-tint)' : 'transparent' }}>
      <span style={{ display: 'inline-flex', color: a.tone === 'gold' ? '#c77a14' : 'var(--vfo-muted)' }}>{ACTION_ICONS[a.key] || null}</span>
      {a.label}
    </button>
  )

  return (
    <div ref={wrapRef} style={{ position: 'relative' }}>
      <button ref={buttonRef} onClick={() => setOpen(o => !o)} title={name || 'Account'} aria-label={name ? `Account menu for ${name}` : 'Account menu'} aria-haspopup="menu" aria-expanded={open}
        style={{ ...TOP_ROUND_BUTTON, background: open ? TOP_ROUND_BG_OPEN : TOP_ROUND_BG, fontSize: '13px', fontWeight: 700, letterSpacing: '0.5px' }}>
        {initials || PERSON_ICON}
      </button>
      {open && (
        <div role="menu" style={{ position: 'absolute', top: 'calc(100% + 10px)', right: 0, background: 'var(--vfo-card)', border: '1px solid var(--vfo-border)', borderRadius: '12px', minWidth: '210px', maxWidth: 'calc(100vw - 24px)', zIndex: 200, paddingTop: '4px', paddingBottom: '4px', boxShadow: '0 14px 36px rgba(20,45,95,0.16)' }}>
          {name && (
            <div style={{ padding: '10px 16px 10px', borderBottom: '1px solid var(--vfo-border)', marginBottom: '4px' }}>
              <div style={{ fontSize: '10px', color: 'var(--vfo-muted)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '3px' }}>Signed in as</div>
              <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--vfo-ink)', overflowWrap: 'anywhere' }}>{name}</div>
            </div>
          )}
          {rest.map(item)}
          {signOut.length > 0 && rest.length > 0 && <div style={{ height: '1px', background: 'var(--vfo-border)', margin: '4px 0' }} />}
          {signOut.map(item)}
        </div>
      )}
    </div>
  )
}

// children = the portal's tab bar (a CollapsibleNavBar), drawn INSIDE the bar
// between the wordmark and the bell (2026-12-09: one row, no white second row).
// It gets the room that is left and folds into a Menu button when its tabs do not fit.
// shell = the page-loading copy (PortalShellHeader): the bell is drawn but asks the
// server nothing, so it shows no count until the real page replaces it.
export default function PortalHeader({ name, onTitleClick, actions = [], showBell = true, shell = false, children = null }) {
  return (
    <div className="vfo-topbar" style={{ position: 'sticky', top: 0, zIndex: 100, background: 'linear-gradient(90deg, #002973 0%, #125ecc 100%)', padding: '0 clamp(16px, 4vw, 24px)', display: 'flex', alignItems: 'center', gap: '12px', height: '58px', boxShadow: '0 2px 12px rgba(0,41,115,0.25)' }}>
      <style>{TOP_BAR_CSS}</style>
      <VfoWordmark size={17} light onClick={onTitleClick} style={{ flexShrink: 0, marginRight: '12px' }} />
      <div style={{ flex: '1 1 0', minWidth: 0, height: '100%', display: 'flex' }}>{children}</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexShrink: 0 }}>
        {showBell && (shell
          ? <span aria-hidden="true" style={{ ...TOP_ROUND_BUTTON, background: TOP_ROUND_BG, cursor: 'default' }}>{BELL_ICON}</span>
          : <span data-tour="bell" style={{ display: 'inline-flex', borderRadius: '50%' }}><NotificationBell /></span>)}
        <AccountMenu name={name} actions={actions} />
      </div>
    </div>
  )
}
