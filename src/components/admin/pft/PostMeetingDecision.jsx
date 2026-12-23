import { useState, useEffect, useRef } from 'react'
import { callApi } from '../../../lib/api'
import { AutoSteps, StepAnswer, StepRow, SubStepRow } from '../../shared/TrackKit'
import { btnState, btnStep, stepChoice, stepSend } from '../../shared/buttonStyles'
import StepDate from '../../shared/StepDate'
import StepEmailsChip from '../../shared/StepEmailsChip'
import { readable } from '../../shared/readableColor'
import OnboardingPhaseChip from './OnboardingPhaseChip'
import DecisionQuestionRow from './DecisionQuestionRow'
import { formatDate } from '../../../lib/dates'
import { checkMessage, fixMessage } from '../../shared/messageCheck'
import MessageCheckModal from '../../shared/MessageCheckModal'

// The Post Meeting Decision Email step - Tailored Route for Accountants since
// 2026-11-12, and Partnership Fast Track's decision step too since 2026-12-01
// (Jake: the end of PFT works identically). The team ticks which paths to offer,
// types the middle of the email and sends it (automation_TRA_decisionemail); the
// accountant answers from the email - a path with or without a meeting, No, or
// "I have questions" - and the history under the step follows it through to the
// onboarding handoff. A choice runs actions/pft/decision-email.ts on the edge repo.

const PFT_PIPELINE = 'PARTNERSHIP_FAST_TRACK'
export const DECISION_STEP_NAME = 'Post Meeting Decision Email'
export const AWAITING = 'Decision email sent - awaiting accountant'

export const DECISION_EMAILS = [
  { name: 'TRA_decision', when: 'The decision email - your text in the middle, the buttons you checked, the matching agreements attached' },
  { name: 'TRA_decision_reminder', when: 'Automatic reminder if the accountant has not answered (2 business days)' },
  { name: 'TRA_question_reply', when: 'Your reply when the accountant clicks "I have questions"' },
  { name: 'TRA_decision_no', when: 'After the accountant picks No' },
]

// decision_options on pft_engagement (actions/pft/_shared.ts UNDECIDED_OPTIONS).
const OPTION_LABELS = { ft_no: 'VFO FT Accountant', associate_no: 'VFO Associate Accountant', ft_associate_no: 'VFO FT Accountant + VFO Associate Accountant' }
const PATH_LABEL = { vfo_ft: 'VFO FT Accountant', vfo_associate: 'VFO Associate Accountant', no: 'No - Not Moving Forward' }
// The meeting half of a path pick, kept on pft_engagement.ft_response (2026-12-01).
const MEETING_LABEL = { confirm: ' - No Meeting Needed', another_meeting: ' - Meeting Requested' }
// An old PFT admin pick, read from the step's status.
const STATUS_CHOICE = { 'VFO FT confirmed': 'vfo_ft', 'VFO Associate confirmed': 'vfo_associate', 'No confirmed': 'no' }
// The sample agreements the decision email attaches (the edge repo's
// actions/pft/_shared.ts TRA_AGREEMENTS names the same files).
const AGREEMENT_NAMES = { ft: 'Accountant-Implementation-Agreement.pdf', associate: 'VFO-Associate-Agreement.pdf' }
// The decision email's own words around the typed message, and the card's labels:
// a copy of any of them in the message is a leftover (messageCheck.js).
const DECISION_FIXED_TEXT = [
  "Please let us know how you'd like to move forward by clicking one of the buttons below.",
  'Once clicked, please allow a moment for the page to load',
  'this confirms your choice has been received',
  'VFO Services - Proactive Coordinator Team',
  'Which options should the accountant see?',
  '"I have questions" and "No" are always on the email.',
  'Check at least one option to see the buttons',
]

export const decisionStatusColors = { [AWAITING]: '#e06717', 'VFO FT confirmed': '#1b9254', 'VFO Associate confirmed': '#1b9254', 'No confirmed': '#e74c3c', 'Undecided - awaiting client': '#e06717' }
const statusColors = decisionStatusColors
function nameCtx(client) {
  const full = client ? `${client.first_name || ''} ${client.last_name || ''}`.trim() : ''
  const ctx = {}
  if (full) { ctx.FULL_NAME = full; ctx.FIRST_NAME = client.first_name || full.split(/\s+/)[0] }
  return ctx
}

// A done step's answer: plain text in its colour, never a tag (Completed says
// nothing the dot and date do not).
export function StatusPill({ status, color }) {
  if (status === 'Completed') return null
  return <StepAnswer color={readable(color)}>{status}</StepAnswer>
}

// `control`: a small button in the row's control slot, beside the date (Re-send email).
export function autoStep(label, done, at = null, control = null) {
  return <SubStepRow done={done} name={label} date={<StepDate value={done ? at : ''} readOnly />}>{control}</SubStepRow>
}

// "Reached out?" under a 4-business-day PF notice (automation_stall_ack, the
// same pft_engagement columns PFT uses).
function StallAckRow({ id, stall, ackAt, onAck }) {
  const [checked, setChecked] = useState(!!ackAt)
  const [saving, setSaving] = useState(false)
  useEffect(() => { setChecked(!!ackAt) }, [ackAt])
  async function toggle(next) {
    setChecked(next)
    setSaving(true)
    try {
      const res = await callApi('automation_stall_ack', { pipeline: 'pft', id, stall, ack: next })
      onAck(res?.ack_at || null)
    } catch (err) { console.error('Stall ack error:', err); setChecked(!next) }
    finally { setSaving(false) }
  }
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '4px 0', marginLeft: '14px' }}>
      <input type="checkbox" checked={checked} disabled={saving} onChange={e => toggle(e.target.checked)} style={{ cursor: saving ? 'default' : 'pointer' }} />
      <span style={{ fontSize: '12px', color: 'var(--vfo-muted)' }}>Reached out?</span>
      {checked && ackAt && <span style={{ fontSize: '12px', color: 'var(--vfo-muted)', flexShrink: 0 }}>{formatDate(ackAt)}</span>}
    </div>
  )
}

// The email's buttons as the accountant will see them, for the preview.
// Each path is two buttons (2026-12-01): no meeting needed / meeting requested
// (the edge repo's actions/pft/_shared.ts tailoredButtons draws the same).
function ButtonPreview({ ft, associate }) {
  const pill = (label, bg) => <span style={{ display: 'inline-block', padding: '7px 14px', borderRadius: '6px', background: bg, color: '#fff', fontSize: '12px', fontWeight: 700, margin: '0 4px 6px 0' }}>{label}</span>
  const path = (label) => <div>{pill(`${label} - No Meeting Needed`, '#16a34a')}{pill(`${label} - Meeting Requested`, '#2563eb')}</div>
  return (
    <div style={{ textAlign: 'center', margin: '4px 0 12px' }}>
      {ft && path('VFO FT Accountant')}
      {associate && path('VFO Associate Accountant')}
      <div>{pill('No - Not Moving Forward', '#dc2626')}</div>
      <div>{pill('I have questions', '#2563eb')}</div>
    </div>
  )
}

// Step 2: the decision email card - tick the paths, type the middle, preview, send.
// The card copies PFT's "we declined" reason card (PFTEngagementTrack MeetingStep).
function DecisionStep({ task, displayName, p, readOnly, client, onSend }) {
  const [open, setOpen] = useState(false)
  const [ft, setFt] = useState(false)
  const [associate, setAssociate] = useState(false)
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [checkIssues, setCheckIssues] = useState(null)
  const messageRef = useRef(null)
  const isDone = !!p.status
  const statusColor = statusColors[p.status] || 'var(--vfo-muted)'
  const clientFirst = client?.first_name || '[Client First]'
  const clientFull = client ? `${client.first_name || ''} ${client.last_name || ''}`.trim() : ''
  const canSend = (ft || associate) && message.trim() && !pending
  const attachments = [ft && AGREEMENT_NAMES.ft, associate && AGREEMENT_NAMES.associate].filter(Boolean)

  // Send first runs the leftover check; Send anyway in its pop-up skips it.
  function trySend() {
    if (!canSend) return
    const issues = checkMessage(message, { firstName: client?.first_name || '', fixedText: DECISION_FIXED_TEXT })
    if (issues.length) { setCheckIssues(issues); return }
    send()
  }

  function backToMessage(text) {
    if (text != null) setMessage(text)
    setCheckIssues(null)
    setTimeout(() => messageRef.current?.focus(), 0)
  }

  async function send() {
    if (!canSend) return
    setCheckIssues(null)
    setPending(true); setError('')
    try {
      await onSend(ft && associate ? 'ft_associate_no' : ft ? 'ft_no' : 'associate_no', message.trim())
      setOpen(false); setMessage(''); setFt(false); setAssociate(false)
    } catch (err) { setError(err.message || 'The email could not be sent') }
    finally { setPending(false) }
  }

  const checkRow = (checked, set, label) => (
    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: 'var(--vfo-ink)', cursor: pending ? 'default' : 'pointer' }}>
      <input type="checkbox" checked={checked} disabled={pending} onChange={e => set(e.target.checked)} />
      {label}
    </label>
  )

  return (
    <div style={{ borderBottom: '1px solid var(--vfo-border-soft)' }}>
      <StepRow
        done={isDone}
        dotColor={statusColor}
        name={displayName || task.name}
        style={{ borderBottom: 'none' }}
        emails={!readOnly && <StepEmailsChip pipeline={PFT_PIPELINE} title={displayName || task.name} templates={DECISION_EMAILS} context={nameCtx(client)} />}
        date={<StepDate value={isDone ? p.completed_date : ''} />}
      >
        {isDone
          ? <StatusPill status={p.status} color={statusColor} />
          : readOnly
            ? null
            : open ? null : <button onClick={() => { setError(''); setOpen(true) }} style={stepChoice}>Write decision email</button>
        }
      </StepRow>
      {open && !isDone && !readOnly && (
        <div style={{ marginLeft: '18px', marginBottom: '8px', padding: '14px 16px', background: 'var(--vfo-tint)', borderRadius: '10px', border: '1px solid var(--vfo-tint-deep)', fontFamily: 'Inter, sans-serif' }}>
          <div style={{ fontSize: '12px', color: 'var(--vfo-muted)', fontWeight: 600, marginBottom: '8px' }}>Which options should the accountant see? (at least one)</div>
          <div style={{ display: 'flex', gap: '18px', flexWrap: 'wrap', marginBottom: '6px' }}>
            {checkRow(ft, setFt, 'VFO FT Accountant')}
            {checkRow(associate, setAssociate, 'VFO Associate Accountant')}
          </div>
          <div style={{ fontSize: '11px', color: 'var(--vfo-muted)', marginBottom: '14px' }}>"I have questions" and "No" are always on the email.</div>
          <div style={{ fontSize: '11px', color: 'var(--vfo-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '10px' }}>
            Subject: VFO Services - Next Steps - {clientFull || '[Client Name]'}
          </div>
          <div style={{ fontSize: '13px', color: '#44557a', lineHeight: '1.6' }}>
            <p style={{ margin: '0 0 12px' }}>Hi {clientFirst},</p>
            <textarea
              ref={messageRef}
              value={message}
              onChange={e => setMessage(e.target.value)}
              placeholder="Type the middle of the email here - written as if speaking directly to the accountant."
              disabled={pending}
              style={{ width: '100%', minHeight: '110px', padding: '10px 12px', borderRadius: '6px', border: '1px solid rgba(0,149,255,0.4)', background: 'rgba(0,149,255,0.06)', color: 'var(--vfo-ink)', fontFamily: 'Inter, sans-serif', fontSize: '13px', lineHeight: '1.55', boxSizing: 'border-box', resize: 'vertical', marginBottom: '12px' }}
            />
            <p style={{ margin: '0 0 12px' }}>Please let us know how you'd like to move forward by clicking one of the buttons below. <b>Once clicked, please allow a moment for the page to load - this confirms your choice has been received.</b></p>
            {(ft || associate)
              ? <ButtonPreview ft={ft} associate={associate} />
              : <p style={{ margin: '0 0 12px', fontStyle: 'italic', color: 'var(--vfo-muted)' }}>[Check at least one option to see the buttons]</p>}
            <p style={{ margin: 0 }}>Regards,</p>
            <p style={{ color: '#00488d', marginTop: '24px', borderTop: '1px solid #00488d', paddingTop: '16px', marginBottom: 0 }}>
              <strong style={{ fontSize: '18px', letterSpacing: '0.5px' }}>VFO Services - Proactive Coordinator Team</strong>
            </p>
          </div>
          <div style={{ fontSize: '12px', color: 'var(--vfo-muted)', marginTop: '12px' }}>
            Attached: {attachments.length ? attachments.join(', ') : 'none until an option is checked'}
          </div>
          {error && <div style={{ color: '#d93025', fontSize: '12px', marginTop: '10px' }}>{error}</div>}
          <div style={{ marginTop: '14px', display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
            <button disabled={pending} onClick={() => { setOpen(false); setError('') }} style={btnState(btnStep, pending)}>Cancel</button>
            <button disabled={!canSend} onClick={trySend} style={btnState(stepSend, !canSend)}>{pending ? 'Sending...' : 'Send Decision Email'}</button>
          </div>
        </div>
      )}
      {checkIssues && (
        <MessageCheckModal issues={checkIssues} onEdit={() => backToMessage()} onFix={() => backToMessage(fixMessage(message, checkIssues))} onSend={send} />
      )}
    </div>
  )
}

// Automated steps under the decision step: the email, its reminder ladder, any
// questions, the accountant's choice (with its meeting answer) and the onboarding
// handoff. A PFT accountant decided before 2026-12-01 by the admin's own buttons
// has no decision email: its choice comes from the step's status and only the
// handoff rows show.
function DecisionHistory({ eng, status, onboarding, readOnly, onAck, onReply, onOpenOnboarding, resendButton }) {
  // Re-send email: the tracker's resendButton(emailKey), admins only (null elsewhere).
  const resend = (key) => resendButton ? resendButton(key) : null
  const emailSent = !!eng?.decision_email_sent_at
  const decResp = eng?.decision_response || (emailSent ? null : STATUS_CHOICE[status] || null)
  if (!emailSent && !decResp) return null
  const meetingLabel = MEETING_LABEL[eng?.ft_response] || ''
  const questions = Array.isArray(eng?.decision_questions) ? eng.decision_questions : []
  const openIdx = eng?.decision_question_open_at ? questions.length - 1 : -1
  // The accountant's answer closes the history: a path goes straight to
  // onboarding (no follow-up email since 2026-12-01), No stops it.
  const complete = !!decResp

  const reminderStep = (at) => at ? autoStep('2-business-day reminder email sent to the accountant', true, at) : null
  const pfNotifiedStep = (stall, at, ackAt) => at ? (
    <>
      {autoStep('4-business-day mark passed - assigned PF notified to follow up', true, at)}
      {!readOnly && <StallAckRow id={eng?.id} stall={stall} ackAt={ackAt} onAck={v => onAck(stall, v)} />}
    </>
  ) : null

  return (
    <AutoSteps done={complete}>
      {emailSent && (
        <>
        {autoStep(`Decision email sent to the accountant (${OPTION_LABELS[eng.decision_options] || OPTION_LABELS.ft_associate_no})`, true, eng.decision_email_sent_at, resend('pft_decision'))}
        {eng.decision_message && (
          <div style={{ padding: '6px 0 6px 14px', borderBottom: '1px solid var(--vfo-border-soft)' }}>
            <div style={{ fontSize: '10px', fontWeight: 700, color: 'var(--vfo-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '2px' }}>Your message</div>
            <div style={{ fontSize: '12px', color: 'var(--vfo-ink)', whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>{eng.decision_message}</div>
          </div>
        )}
        {questions.map((q, i) => <DecisionQuestionRow key={i} q={q} isOpen={i === openIdx} chose={!!decResp} readOnly={readOnly} onReply={onReply} control={i === questions.length - 1 ? resend('pft_question_reply') : null} />)}
        {reminderStep(eng.decision_reminder_sent_at)}
        {pfNotifiedStep('decision', eng.decision_pf_notified_at, eng.decision_pf_ack_at)}
        {decResp
          ? autoStep(`Accountant chose "${PATH_LABEL[decResp]}${decResp === 'no' ? '' : meetingLabel}"`, true, eng.decision_response_at)
          : autoStep('Waiting for the accountant to choose', false)}
        {decResp === 'no' && autoStep('Decline email sent to the accountant', true, eng.decision_response_at, resend('pft_decision_no'))}
        </>
      )}
        {(decResp === 'vfo_ft' || decResp === 'vfo_associate') && (
          <>
            {autoStep(`Accountant Onboarding record created (${PATH_LABEL[decResp]})`, !!onboarding, onboarding?.created_at)}
            {eng?.ft_response === 'another_meeting' && autoStep('Meeting requested - arrange it on the onboarding\'s Preliminary Meeting step', !!onboarding?.prelim_meeting_status && onboarding.prelim_meeting_status !== 'Meeting requested', onboarding?.prelim_meeting_status_at)}
            {onboarding && (
              <SubStepRow last done={!!onboarding.member_created_at} name="Accountant onboarding progress" date={<StepDate value={onboarding.member_created_at || ''} readOnly />}>
                <OnboardingPhaseChip onboarding={onboarding} />
                {!readOnly && <button onClick={() => onOpenOnboarding(onboarding.id)} style={stepChoice}>View onboarding →</button>}
              </SubStepRow>
            )}
          </>
        )}
    </AutoSteps>
  )
}

// The step and its history, as both trackers render them.
// `resendButton(emailKey)`: the tracker's Re-send email button for pft_decision /
// pft_question_reply, or null (admins only; omitted = none).
export default function PostMeetingDecision({ task, displayName, p, readOnly, client, eng, onboarding, onSend, onAck, onReply, onOpenOnboarding, resendButton }) {
  return (
    <div>
      <DecisionStep task={task} displayName={displayName} p={p} readOnly={readOnly} client={client} onSend={onSend} />
      <DecisionHistory eng={eng} status={p.status} onboarding={onboarding} readOnly={readOnly} onAck={onAck} onReply={onReply} onOpenOnboarding={onOpenOnboarding} resendButton={readOnly ? null : resendButton} />
    </div>
  )
}
