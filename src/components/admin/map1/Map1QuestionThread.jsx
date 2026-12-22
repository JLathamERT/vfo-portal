import { useState } from 'react'
import { callApi } from '../../../lib/api'
import { formatDate } from '../../../lib/dates'
import { btnState, stepSend } from '../../shared/buttonStyles'

// The client's "I have questions" thread on the MAP 1 Undecided email (2026-12-22): every
// question with its reply, and the reply box under the open one. A copy of the Tax 3
// card's questionThread (TaxPrioritiesTab.jsx). memberEdit = the member replies on a case
// they run; canReply false = read-only.
const qaBox = { margin: '6px 0 8px 14px', padding: '10px 12px', borderRadius: '8px', background: 'var(--vfo-card)', border: '1px solid var(--vfo-border-chip)' }
const qaLabel = { fontSize: '10px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--vfo-muted)', marginBottom: '4px' }
const qaText = { fontSize: '12.5px', color: 'var(--vfo-ink)', whiteSpace: 'pre-wrap', lineHeight: 1.5 }

export default function Map1QuestionThread({ clientId, taskId, row, canReply = false, memberEdit = false, onReplied }) {
  const [reply, setReply] = useState('')
  const [busy, setBusy] = useState(false)
  const questions = Array.isArray(row?.undecided_questions) ? row.undecided_questions : []
  const openQ = row?.undecided_question_open_at && questions.length ? questions[questions.length - 1] : null

  async function sendReply() {
    const text = reply.trim()
    if (!text || busy) return
    if (!window.confirm('Send this reply?\n\nThe client (or the member, if the member is paying) receives your answer with the decision buttons again.')) return
    setBusy(true)
    try {
      if (memberEdit) await callApi('member_holistic_question_reply', { client_id: clientId, task_id: taskId, reply: text })
      else await callApi('map1_question_reply', { client_id: clientId, reply: text })
      setReply('')
      await onReplied()
    } catch (err) {
      alert('Reply failed: ' + (err?.message || 'unknown error'))
    } finally { setBusy(false) }
  }

  return questions.map((q, i) => (
    <div key={i} style={qaBox}>
      <div style={qaLabel}>Client question{q.asked_at ? ` · ${formatDate(q.asked_at)}` : ''}</div>
      <div style={{ ...qaText, marginBottom: q.reply ? '8px' : 0 }}>{q.question}</div>
      {q.reply && (
        <>
          <div style={qaLabel}>Reply sent{q.replied_at ? ` · ${formatDate(q.replied_at)}` : ''}</div>
          <div style={qaText}>{q.reply}</div>
        </>
      )}
      {openQ === q && !q.reply && (canReply ? (
        <div style={{ marginTop: '8px' }}>
          <textarea
            value={reply}
            onChange={e => setReply(e.target.value)}
            placeholder="Type your reply to the client…"
            disabled={busy}
            style={{ width: '100%', minHeight: '90px', padding: '10px 12px', borderRadius: '6px', border: '1px solid var(--vfo-border-strong)', background: 'var(--vfo-input)', color: 'var(--vfo-ink)', fontFamily: 'Inter, sans-serif', fontSize: '13px', lineHeight: '1.55', boxSizing: 'border-box', resize: 'vertical' }}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '6px' }}>
            <button disabled={busy || !reply.trim()} onClick={sendReply} style={btnState(stepSend, busy || !reply.trim())}>
              {busy ? 'Sending…' : 'Send reply'}
            </button>
          </div>
        </div>
      ) : (
        <div style={{ fontSize: '11.5px', color: '#e06717', marginTop: '6px' }}>Awaiting a reply from the Proactive Planning Team</div>
      ))}
    </div>
  ))
}
