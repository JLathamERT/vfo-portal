// The tabs that sit in the blue top bar (PortalHeader), the same in every portal
// (2026-12-09: the white second row went, the tabs moved up into the bar).
// Solid white text; the active tab is bolder with a white line on the bar's bottom
// edge, under its WORDS only (never under its ▾ or badge).
// muted = a secondary tab (the admin's More ▾ and Staging), a size smaller.
// chevron = a dropdown tab's ▾; after = something beside the words (a count badge).

export function TopTab({ active = false, muted = false, chevron = false, after = null, children, ...buttonProps }) {
  return (
    <button {...buttonProps} className="vfo-toptab" style={{
      height: '100%', boxSizing: 'border-box', padding: muted ? '0 10px' : '0 12px',
      background: 'transparent', border: 'none', color: '#fff',
      fontSize: muted ? '13px' : '14px', fontWeight: active ? 700 : 500,
      cursor: 'pointer', fontFamily: 'Inter, sans-serif', whiteSpace: 'nowrap',
      display: 'flex', alignItems: 'stretch', gap: '5px',
    }}>
      <span style={{ display: 'inline-flex', alignItems: 'center', borderTop: '3px solid transparent', borderBottom: active ? '3px solid #fff' : '3px solid transparent' }}>{children}</span>
      {chevron && <span aria-hidden="true" style={{ alignSelf: 'center', fontSize: '9px' }}>▾</span>}
      {after && <span style={{ alignSelf: 'center', display: 'inline-flex' }}>{after}</span>}
    </button>
  )
}

// The specialist portal's tabs (SpecialistPortal, and the page-loading bar).
export const SPECIALIST_TABS = [['showroom', 'Showroom'], ['vault', 'Vault'], ['shared', 'Shared with Me']]

// The faint line between the admin's key tabs and More ▾.
export const TOP_TAB_DIVIDER = '1px solid rgba(255,255,255,0.35)'

// The round buttons on the right of the bar (the bell, the initials): one look.
export const TOP_ROUND_BUTTON = {
  width: '36px', height: '36px', padding: 0, borderRadius: '50%', border: '1.5px solid #fff',
  color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
  cursor: 'pointer', fontFamily: 'Inter, sans-serif', flexShrink: 0,
}
export const BELL_ICON = (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
    <path d="M13.7 21a2 2 0 0 1-3.4 0" />
  </svg>
)
export const TOP_ROUND_BG = 'rgba(255,255,255,0.10)'
export const TOP_ROUND_BG_OPEN = 'rgba(255,255,255,0.26)'

// Hover, and the member's Events shimmer in colours that read on the blue bar
// (its own colours are blue, made for the white bar it used to sit on).
export const TOP_BAR_CSS = `
.vfo-topbar .vfo-toptab:hover { background: rgba(255,255,255,0.08) !important }
.vfo-topbar .vfo-ev-tab-text { background-image: linear-gradient(100deg, #ffffff 0%, #cfe6ff 18%, #ffb08f 36%, #ffffff 45%, #ffb08f 54%, #cfe6ff 78%, #ffffff 100%) !important }
`
