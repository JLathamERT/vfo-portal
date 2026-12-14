import { useState } from 'react'
import Modal, { errorText } from './Modal'
import { exportButtonStyle, DownloadIcon } from './ExportButton'
import { btnPrimary, btnSecondary, btnState } from './buttonStyles'
import { useIsPhone } from '../../lib/useMediaQuery'

// "Save as PDF" (Portal Backlog #44), in the Export button's look. Two modes:
// - a section picker: a window lists `sections` ([{ key, label, default }]) to
//   tick, then Download calls onDownload(keys) in that list's order. The picks are
//   remembered per browser under `vfo-pdf-sections:<storeKey>`; the first time,
//   the sections marked `default` are ticked.
// - `oneClick`: no window, the click calls onDownload() at once.
// onDownload builds and saves the file; a throw shows its message (in the window,
// or beside the button) and nothing closes.
const storeName = (k) => `vfo-pdf-sections:${k}`

function initialPicks(storeKey, sections) {
  try {
    const saved = JSON.parse(localStorage.getItem(storeName(storeKey)) || 'null')
    if (Array.isArray(saved)) return sections.filter(s => saved.includes(s.key)).map(s => s.key)
  } catch { /* private window */ }
  return sections.filter(s => s.default).map(s => s.key)
}

export default function PdfExportButton({ title, sections = [], storeKey, onDownload, oneClick = false, disabled = false, disabledTitle = 'Nothing to export' }) {
  const isPhone = useIsPhone()
  const [open, setOpen] = useState(false)
  const [picks, setPicks] = useState([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function run(keys) {
    setBusy(true); setError('')
    try {
      await onDownload(keys)
      return true
    } catch (e) {
      console.error(e)
      setError(e?.message ? `Could not make the PDF: ${e.message}` : 'Could not make the PDF.')
      return false
    } finally { setBusy(false) }
  }

  function click() {
    if (oneClick) { run(); return }
    setPicks(initialPicks(storeKey, sections))
    setError('')
    setOpen(true)
  }

  async function download() {
    const keys = sections.map(s => s.key).filter(k => picks.includes(k))
    try { localStorage.setItem(storeName(storeKey), JSON.stringify(keys)) } catch { /* private window */ }
    if (await run(keys)) setOpen(false)
  }

  const on = !disabled && !busy
  const toggle = (k) => setPicks(p => p.includes(k) ? p.filter(x => x !== k) : [...p, k])
  const label = { fontSize: '11px', fontWeight: 700, color: 'var(--vfo-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '8px' }

  return (
    <>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
        <button type="button" disabled={!on} onClick={click}
          title={disabled ? disabledTitle : oneClick ? 'Download a PDF of what is on screen' : 'Choose sections, then download a PDF'}
          style={exportButtonStyle(on)}>
          <DownloadIcon />
          {busy && oneClick ? 'Saving...' : isPhone ? 'PDF' : 'Save as PDF'}
        </button>
        {oneClick && error && <span style={{ ...errorText, marginTop: 0 }}>{error}</span>}
      </span>
      {open && (
        <Modal title={title} width={440} onClose={() => { if (!busy) setOpen(false) }} footer={<>
          <div style={{ flex: 1, alignSelf: 'center', fontSize: '13px', color: 'var(--vfo-muted)' }}>{picks.length} section{picks.length === 1 ? '' : 's'}</div>
          <button type="button" disabled={busy} onClick={() => setOpen(false)} style={btnState(btnSecondary, busy)}>Cancel</button>
          <button type="button" disabled={!picks.length || busy} onClick={download} style={btnState(btnPrimary, !picks.length || busy)}>{busy ? 'Saving...' : 'Download'}</button>
        </>}>
          <div style={label}>Sections to include</div>
          {sections.map(s => (
            <label key={s.key} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '5px 0', fontSize: '13.5px', cursor: 'pointer', color: picks.includes(s.key) ? 'var(--vfo-ink)' : 'var(--vfo-muted)' }}>
              <input type="checkbox" checked={picks.includes(s.key)} onChange={() => toggle(s.key)} style={{ accentColor: 'var(--vfo-primary)', cursor: 'pointer' }} />
              {s.label}
            </label>
          ))}
          {error && <div style={errorText}>{error}</div>}
        </Modal>
      )}
    </>
  )
}
