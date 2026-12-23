import { useState } from 'react'
import { btnState, stepSend } from '../../shared/buttonStyles'
import { formatDate } from '../../../lib/dates'

// One question from the accountant, with its reply (or the reply box while open).
// Shared by the Tailored Route and Partnership Fast Track decision steps: the
// "I have questions" loop (automation_TRA_question / automation_TRA_questionreply,
// both tracks since 2026-12-01).
// `control`: a small button beside "Our reply" (Re-send email), or null.
export default function DecisionQuestionRow({ q, isOpen, chose, readOnly, onReply, control = null }) {
  const [reply, setReply] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  async function send() {
    if (!reply.trim() || pending) return
    setPending(true); setError('')
    try { await onReply(reply.trim()); setReply('') }
    catch (err) { setError(err.message || 'The reply could not be sent') }
    finally { setPending(false) }
  }
  return (
    <div style={{ padding: '8px 0', borderBottom: '1px solid var(--vfo-border-soft)' }}>
      <div style={{ fontSize: '10px', fontWeight: 700, color: '#0095ff', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '2px' }}>Accountant's question · {formatDate(q.asked_at)}</div>
      <div style={{ fontSize: '12px', color: 'var(--vfo-ink)', whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>{q.question}</div>
      {q.reply ? (
        <>
          {control
            ? <div style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: '8px 0 2px' }}>
                <div style={{ fontSize: '10px', fontWeight: 700, color: 'var(--vfo-success-text)', textTransform: 'uppercase', letterSpacing: '0.5px', flex: 1 }}>Our reply · {formatDate(q.replied_at)}</div>
                {control}
              </div>
            : <div style={{ fontSize: '10px', fontWeight: 700, color: 'var(--vfo-success-text)', textTransform: 'uppercase', letterSpacing: '0.5px', margin: '8px 0 2px' }}>Our reply · {formatDate(q.replied_at)}</div>}
          <div style={{ fontSize: '12px', color: 'var(--vfo-ink)', whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>{q.reply}</div>
        </>
      ) : isOpen && !readOnly ? (
        <div style={{ marginTop: '8px' }}>
          <textarea value={reply} onChange={e => setReply(e.target.value)} disabled={pending} placeholder="Type your reply - it is emailed to the accountant with the same buttons."
            style={{ width: '100%', minHeight: '80px', padding: '8px 10px', borderRadius: '6px', border: '1px solid rgba(0,149,255,0.4)', background: 'var(--vfo-input)', color: 'var(--vfo-ink)', fontFamily: 'Inter, sans-serif', fontSize: '12px', lineHeight: 1.5, boxSizing: 'border-box', resize: 'vertical' }} />
          {error && <div style={{ color: '#d93025', fontSize: '12px', marginTop: '6px' }}>{error}</div>}
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '6px' }}>
            <button onClick={send} disabled={!reply.trim() || pending} style={btnState(stepSend, !reply.trim() || pending)}>{pending ? 'Sending...' : 'Send reply'}</button>
          </div>
        </div>
      ) : (
        <div style={{ fontSize: '11px', color: 'var(--vfo-muted)', marginTop: '6px', fontStyle: 'italic' }}>{chose ? 'Not answered - the accountant chose an option' : 'Awaiting our reply'}</div>
      )}
    </div>
  )
}
