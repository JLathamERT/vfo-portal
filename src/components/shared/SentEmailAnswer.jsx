import { useState } from 'react'
import { StepAnswer } from './TrackKit'
import { btnOutline, BTN_SMALL } from './buttonStyles'
import EmailViewer from './EmailViewer'

// Email history (2026-12-23, Portal Backlog #56): a tracker step's answer ("Confirmation
// email sent"). With a saved email behind the step it is a button that opens it (one
// email) or the short list (several, newest tagged Latest); with none it is the plain
// answer, as before. `emails` = this step's list from emails_for_steps, newest first.

const envelope = (
  <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
    <rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" />
  </svg>
)

export default function SentEmailAnswer({ status, color, emails }) {
  const [open, setOpen] = useState(false)
  if (!emails?.length) return <StepAnswer color={color}>{status}</StepAnswer>
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} title="Open the email that was sent"
        style={{ ...btnOutline, ...BTN_SMALL, display: 'inline-flex', alignItems: 'center', gap: '6px', borderColor: 'var(--vfo-accent-text)' }}>
        {envelope}{status}
      </button>
      {open && <EmailViewer items={emails} onClose={() => setOpen(false)} />}
    </>
  )
}
