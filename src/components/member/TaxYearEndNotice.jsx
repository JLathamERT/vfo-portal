import { useEffect } from 'react'
import Modal from '../shared/Modal'
import { btnPrimary } from '../shared/buttonStyles'

// The tax year-end notice (2026-12-02, Tracy's wording, approved by Anton and Paul):
// shown over the tax form the moment it opens, wherever it is filled in. Whether it
// shows is the backend's call (utils/tax-year-end-notice.ts: the tax_year_end_notice
// switch + the 7 Dec start date), passed down as `year_end_notice` on each form's load.
const para = { fontSize: '14px', lineHeight: 1.65, color: 'var(--vfo-ink)', margin: '0 0 12px' }

export default function TaxYearEndNotice({ onClose }) {
  // The page behind stays still while the notice is open (Jake, 2026-12-02). html is
  // the page's scroller (index.css); the gutter is kept so nothing shifts sideways.
  useEffect(() => {
    const html = document.documentElement
    const before = { overflow: html.style.overflow, gutter: html.style.scrollbarGutter }
    html.style.scrollbarGutter = 'stable'
    html.style.overflow = 'hidden'
    return () => {
      html.style.overflow = before.overflow
      html.style.scrollbarGutter = before.gutter
    }
  }, [])
  return (
    <Modal
      title="Important Notice – 2026 Tax Planning Timeline"
      onClose={onClose}
      width={560}
      footer={<button type="button" onClick={onClose} style={btnPrimary}>I understand</button>}
    >
      <p style={para}>
        As we are past December 7, 2026, we cannot guarantee completion of all six steps of the VFO Tax Planning Process and deliver a layered tax plan before year-end.
      </p>
      <p style={para}>
        Our team will review your tax diagnostic submission and reach out soon, to confirm whether we can move forward. If timing does not allow, we will reconnect in early 2027 to begin the process with ample time. Additionally, several strategies may still be applied retroactively to 2026!
      </p>
      <p style={{ ...para, marginBottom: 0 }}>
        <strong>Beginning December 14, we strongly recommend the Rapid Route,</strong> due to limited remaining strategy options and very limited availability among our VFO Tax Planning Teams.
      </p>
    </Modal>
  )
}
