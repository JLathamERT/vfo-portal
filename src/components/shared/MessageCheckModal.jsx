import Modal from './Modal'
import { btnOutline, btnPrimary, btnSecondary } from './buttonStyles'

// The "Are you sure?" pop-up for a typed email message (messageCheck.js): what
// looks left over, then Edit message / Remove it for me / Send anyway. "Remove it
// for me" only takes out what the check can remove safely, and puts the message
// back in the box to be read before it is sent.
export default function MessageCheckModal({ issues, onEdit, onFix, onSend }) {
  const canFix = issues.some(i => i.fix)
  return (
    <Modal title="Are you sure?" onClose={onEdit} width={540}
      footer={<>
        <button type="button" onClick={onEdit} style={btnSecondary}>Edit message</button>
        {canFix && <button type="button" onClick={onFix} style={btnOutline}>Remove it for me</button>}
        <button type="button" onClick={onSend} style={btnPrimary}>Send anyway</button>
      </>}>
      <p style={{ margin: '0 0 14px', fontSize: '13.5px', color: 'var(--vfo-ink)', lineHeight: 1.5 }}>
        This message looks like it has something left in it that should not go out:
      </p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {issues.map(i => (
          <div key={i.key}>
            <div style={{ fontSize: '13px', color: 'var(--vfo-ink)', fontWeight: 600, lineHeight: 1.45, marginBottom: '5px' }}>{i.label}</div>
            <div style={{ fontSize: '12.5px', color: '#44557a', background: 'var(--vfo-tint)', border: '1px solid var(--vfo-tint-deep)', borderRadius: '8px', padding: '7px 10px', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{i.snippet}</div>
          </div>
        ))}
      </div>
      {canFix && (
        <p style={{ margin: '14px 0 0', fontSize: '12px', color: 'var(--vfo-muted)', lineHeight: 1.5 }}>
          Remove it for me takes out the heading, greeting or sign-off and puts the message back in the box, so you can read it before you send.
        </p>
      )}
    </Modal>
  )
}
