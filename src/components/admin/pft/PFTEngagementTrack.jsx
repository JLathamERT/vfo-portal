import { useState, useEffect, useLayoutEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { callApi, loadCachedAction, getLastSeen, setLastSeen } from '../../../lib/api'
import { PhaseNotesButton, PhaseNotesPanel, useOpenLinkedNote } from '../../shared/PhaseNotes'
import { PFTTrackSkeleton } from '../../shared/Skeleton'
import { AutoSteps, PhaseCard, StepAnswer, StepChevron, StepDot, StepRow, stepSelect, SubStepRow, TrackHero } from '../../shared/TrackKit'
import { btnState, btnStep, stepChoice, stepSend, stepStop } from '../../shared/buttonStyles'
import StepDate from '../../shared/StepDate'
import StepEmailsChip from '../../shared/StepEmailsChip'
import { readable } from '../../shared/readableColor'
import { useIsPhone } from '../../../lib/useMediaQuery'
import PostMeetingDecision, { AWAITING, DECISION_STEP_NAME } from './PostMeetingDecision'
import { formatDate } from '../../../lib/dates'
import { checkMessage, fixMessage } from '../../shared/messageCheck'
import MessageCheckModal from '../../shared/MessageCheckModal'
import ResendEmailButton, { useResendOptions } from '../../shared/ResendEmailButton'
import SentEmailAnswer from '../../shared/SentEmailAnswer'

// Read-only per-step email previews (see StepEmailsChip). Meeting 1 uses the
// member-declined variant; Meetings 2/3 use the ERT/VFOS-declined variant.
const PFT_PIPELINE = 'PARTNERSHIP_FAST_TRACK'
const PFT_MEETING1_EMAILS = [
  { name: 'PFT_meeting_confirm', when: 'If date confirmed / not confirmed' },
  { name: 'PFT_meeting_declined', when: 'If the accountant declined' },
  { name: 'PFT_meeting1_member_declined', when: 'If we declined — Meeting 1 (member) variant' },
]
const PFT_MEETING23_EMAILS = [
  { name: 'PFT_meeting_confirm', when: 'If date confirmed / not confirmed' },
  { name: 'PFT_meeting_declined', when: 'If the accountant declined' },
  { name: 'PFT_meeting_ert_declined', when: 'If we declined (ERT/VFOS)' },
]
const PFT_DISCOVERY_EMAILS = [
  { name: 'PFT_discovery_reminder', when: 'Automatic reminder if the discovery form is not submitted (2 business days)' },
]
// Backend-exact meeting-dependent substitution strings (see
// supabase/functions/vfo-admin-api/actions/pft/meeting-email.ts): PRIOR maps to
// [PRIOR_MEETING], the "our Nth Partnership Fast Track meeting" phrase to
// [NEXT_MEETING], and "Meeting N" to [NEXT_MEETING_TITLE], per meeting number.
const PFT_PRIOR_MEETING = { 1: 'your recent call', 2: 'our first meeting', 3: 'our second meeting' }
const PFT_NEXT_MEETING = { 1: 'our first Partnership Fast Track meeting', 2: 'our second Partnership Fast Track meeting', 3: 'our third Partnership Fast Track meeting' }

function pftNameCtx(client) {
  const full = client ? `${client.first_name || ''} ${client.last_name || ''}`.trim() : ''
  const ctx = {}
  if (full) { ctx.FULL_NAME = full; ctx.FIRST_NAME = full.split(/\s+/)[0] }
  return ctx
}

function pftMeetingCtx(client, meeting) {
  return {
    ...pftNameCtx(client),
    PRIOR_MEETING: PFT_PRIOR_MEETING[meeting],
    NEXT_MEETING: PFT_NEXT_MEETING[meeting],
    NEXT_MEETING_TITLE: `Meeting ${meeting}`,
  }
}

const pftStatusColors = { Complete: '#1b9254', Completed: '#1b9254', 'Complete - Yes': '#1b9254', 'Complete - No': '#e74c3c', Yes: '#1b9254', No: '#e74c3c', Undecided: '#e06717', VFOS: '#0095ff', Member: '#0095ff', New: '#1b9254', 'Re-Set': '#1b9254', 'VFO FT': '#1b9254', 'VFO Associate': '#1b9254', Stopped: '#e74c3c', 'No show': '#e74c3c', 'Meeting 1 scheduled': '#1b9254', 'Meeting 2 scheduled': '#1b9254', 'Meeting 3 scheduled': '#1b9254', 'Confirmation email sent': '#1b9254', 'Email sent - date not yet arranged': '#1b9254', 'Meeting declined': '#e74c3c', 'No response': '#e74c3c', 'Call arranged': '#1b9254', 'VFO FT confirmed': '#1b9254', 'VFO Associate confirmed': '#1b9254', 'No confirmed': '#e74c3c', 'Undecided - awaiting client': '#e06717', 'Declined by Member': '#e74c3c', 'Declined by ERT/VFOS': '#e74c3c' }
const inputStyle = stepSelect
// The step buttons (HOUSE_STYLE §6, Jake 2026-11-27): each choice white outline,
// the decline choices red outline, Send blue, Cancel / Reschedule the small grey one.
// Solid green stays on the hidden "mark complete without sending an email" backfill
// buttons, so the no-email path stays distinct and hard to misclick.
const greenBtn = stepChoice
const greenSolidBtn = { ...stepSend, background: '#1b9254', border: '1px solid #1b9254', boxShadow: 'none' }
const redBtn = stepStop
const amberBtn = stepChoice
const cancelBtn = btnStep

const PFT_TZ_CODES = ['ET', 'CT', 'MT', 'PT', 'AKT', 'HT']
// The confirmed meeting slot is only ever stored as the space-joined
// "YYYY-MM-DD HH:MM TZ" string in client_progress.notes (see handleMeetingSend),
// so a reschedule has to read it back token by token. Best effort: any piece
// that is missing just leaves its input blank.
function parseSlotNotes(notes) {
  const parts = String(notes || '').trim().split(/\s+/).filter(Boolean)
  return {
    date: parts.find(x => /^\d{4}-\d{2}-\d{2}$/.test(x)) || '',
    time: parts.find(x => /^\d{2}:\d{2}$/.test(x)) || '',
    tz: parts.find(x => PFT_TZ_CODES.includes(x)) || 'ET',
  }
}

// Statuses the two confirm paths write. Only these can be rescheduled — a
// declined meeting or a no-email backfill has no slot to move.
const PFT_CONFIRM_STATUSES = ['Confirmation email sent', 'Email sent - date not yet arranged']
// 2026-09-14: the admin backfill buttons ("Complete - NO EMAIL" on the meeting
// steps + the decision step's no-email VFO FT / VFO Associate / No row) and the
// "date not confirmed" meeting send are hidden from every portal, not deleted —
// flip these to bring them back. The backend still accepts confirm_no_date and
// existing rows holding its status keep rendering.
const SHOW_NO_EMAIL_BACKFILL = false
const SHOW_CONFIRM_NO_DATE = false

const DISCOVERY_FIELDS = [
  ['business_name', 'Business Name'],
  ['firm_ownership_length', 'How long have you owned your firm?'],
  ['firm_goals', 'Goals for your firm'],
  ['est_current_gross_revenue', 'Est Current Full Year - $ Gross Revenue'],
  ['last_year_gross_revenue', 'Last Year - $ Gross Revenue'],
  ['current_year_clients', 'Current Year - # Clients'],
  ['last_year_clients', 'Last Year - # Clients'],
  ['est_current_hours_billed', 'EST Current Full Year - # Hours Billed'],
  ['last_year_hours_billed', 'Last Year - # Hours Actually Billed'],
  ['current_year_billable_employees', 'Current Year - # Billable Employees Inc Partners'],
  ['last_year_billable_employees', 'Last Year - # Billable Employees Inc Partners'],
  ['current_year_total_employees', 'Current Year - # Total Employees Inc Partners'],
  ['last_year_total_employees', 'Last Year - # Total Employees Inc Partners'],
  ['pct_business_owners', '% of Total Clients - Business Owners'],
  ['pct_nonbusiness_owners', '% of Total Clients - Nonbusiness Owners'],
  ['pct_traditional_services', '% of Total Clients - Traditional Services'],
  ['pct_nontraditional', '% of Total Clients - Nontraditional'],
  ['pct_billed_hourly', '% of Total Clients - Billed Hourly'],
  ['pct_billed_flat_value', '% of Total Clients - Billed Flat Fee or Value'],
  ['strengths', 'Strengths you bring to your business'],
  ['challenges', 'Main challenges'],
  ['hours_per_week', 'Hours worked per week, on average'],
  ['work_life_balance', 'Work/life balance'],
  ['satisfied_with_money', 'Satisfied with money vs. time worked?'],
  ['improve_opportunities', 'Opportunities to improve'],
  ['compelling_reason', 'Compelling reason to do business with you'],
  ['best_describes_you', 'Best describes you'],
  ['referral_team', 'Team of referral professionals?'],
  ['resource_usage_frequency', 'How often do you use these resources?'],
  ['benefit_financially', 'Benefit financially when clients use these resources?'],
  ['magic_wand', 'Magic wand - business in 12 months'],
]

// Initial Contact "Who is completing the tracking…" gate step. When it is NOT
// set to "Member" (unset or "VFOS"), the phase's other steps are inert and only
// this one counts toward the phase.
const isTrackingOwnerTask = (t) => (t?.name || '').startsWith('Who is completing the tracking')
// The decision step's stored name (shown as "Post Meeting Decision Email" since 2026-12-01).
const PFT_DECISION_TASK = 'Accountant decision confirmation email'
// The two empty "New Member Setup" phases (VFO-Associate / VFO-FT Accountant) only
// carried the onboarding handoff rows, which sit under the decision step since
// 2026-12-01 (as on Tailored Route). They stay in the database, hidden here.
const isRetiredPhase = (phase) => phase.name.includes('VFO-Associate') || phase.name.includes('VFO-FT Accountant')
// A step is done once it has a status, except the decision email waiting on the
// accountant (Tailored Route's rule) or an old Undecided one.
const stepDone = (status) => !!status && status !== AWAITING && status !== 'Undecided - awaiting client'

function meetingNumber(name) {
  if (name === 'Meeting 1 confirmation email') return 1
  if (name.startsWith('Meeting 2 confirmation email')) return 2
  if (name === 'Meeting 3 confirmation email') return 3
  return null
}

// Gate answer ("Does the Accountant need a third meeting?"), read across all phases.
function computeGateStatus(phases, progress) {
  const gate = phases.flatMap(ph => ph.program_client_tasks || []).find(t => t.name === 'Does the Accountant need a third meeting?')
  return gate ? progress[gate.id]?.status || null : null
}

// Non-auto tasks for a phase that are actually rendered, given the gate answer.
// Mirrors renderTask: Meeting 3's email only shows on the Yes path, and the
// Meeting-2-phase decision email only shows on the No path. Counting off this
// keeps the phase badge / done-state in lockstep with what renders.
function visiblePhaseTasks(phase, gateStatus, progress = {}) {
  const base = (phase.program_client_tasks || []).filter(t => {
    if (t.status_options === 'auto' || t.status_options?.startsWith('auto_')) return false
    if (t.name === 'Meeting 3 confirmation email') return gateStatus === 'Yes'
    if (t.name === 'Accountant decision confirmation email' && phase.name === 'Accountant Meeting 2') return gateStatus === 'No'
    return true
  })
  // Initial Contact: only the tracking-owner step counts unless it is "Member".
  const owner = base.find(isTrackingOwnerTask)
  if (owner && progress[owner.id]?.status !== 'Member') return [owner]
  return base
}

// A done step's answer: plain text in its colour (never a tag). Completed / Complete
// say nothing the dot and date do not, so they show nothing.
function StatusPill({ status, color }) {
  if (status === 'Complete' || status === 'Completed') return null
  return <StepAnswer color={readable(color)}>{status}</StepAnswer>
}

// Per-meeting copy for the "we are declining them" email. Meeting 1 → a
// "Member Declined" button + a lighter "chat with us" intro; Meetings 2/3 →
// "ERT/VFOS Declined" + "meet with us". The inline reason + preview card mirrors
// the Tax 3 "No - Declined email to client" card exactly.
const US_DECLINE = {
  1: { label: 'Send Email - Member Declined', intro: 'Thank you for taking the time to chat with us regarding VFO Partnership Fast Track. After careful consideration, we are not going to be able to move forward at this time.' },
  2: { label: 'Send Email - ERT/VFOS Declined', intro: 'Thank you for taking the time to meet with us regarding the VFO Partnership Fast Track. After careful consideration, we are not going to be able to move forward at this time.' },
  3: { label: 'Send Email - ERT/VFOS Declined', intro: 'Thank you for taking the time to meet with us regarding the VFO Partnership Fast Track. After careful consideration, we are not going to be able to move forward at this time.' },
}
const US_DECLINE_CLOSING = 'We appreciate the opportunity to have connected with you and wish you continued success.'

// Shared meeting confirmation step (Meeting 1 / 2 / 3), laid out in three button
// rows: confirm (green), decline (red — client-declined + we-declined), and the
// no-email backfill. The "we declined" button opens an inline reason + email
// preview card modelled on the Tax 3 decline card.
// `resend`: the Re-send email button for this confirmation, or null.
// `sentEmails`: the saved emails this step sent, newest first (email history), so its
// answer opens the real email. Admins only: a member's view gets none.
function MeetingStep({ task, meeting, p, readOnly, client, onSend, onCompleteNoEmail, onDate, resend = null, sentEmails = null }) {
  const [showDate, setShowDate] = useState(false)
  const [date, setDate] = useState('')
  const [time, setTime] = useState('')
  const [tz, setTz] = useState('ET')
  const [pending, setPending] = useState(null)
  const [declineOpen, setDeclineOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [checkIssues, setCheckIssues] = useState(null)
  const reasonRef = useRef(null)
  // Reschedule = the same confirmation email re-sent with a new slot, after the
  // step is already done. It reuses the date form below; the flag rides to the
  // backend so the discovery reminder ladder is not re-armed.
  const [resched, setResched] = useState(false)
  const isDone = !!p.status
  const statusColor = pftStatusColors[p.status] || 'var(--vfo-muted)'
  const canReschedule = isDone && !readOnly && PFT_CONFIRM_STATUSES.includes(p.status)
  const usDecline = US_DECLINE[meeting] || US_DECLINE[2]
  const clientFirst = client?.first_name || '[Client First]'
  const clientFull = client ? `${client.first_name || ''} ${client.last_name || ''}`.trim() : ''

  async function fire(decision, d, t, z, r) {
    if (pending) return
    setPending(decision)
    try { await onSend(decision, d, t, z, r, resched); setShowDate(false); setResched(false); setDeclineOpen(false); setReason('') }
    catch (err) { console.error(err) }
    finally { setPending(null) }
  }

  // Send Decline Email first runs the leftover check (messageCheck.js); Send
  // anyway in its pop-up skips it.
  function trySendDecline() {
    if (pending || !reason.trim()) return
    const issues = checkMessage(reason, { firstName: client?.first_name || '', greetingWord: 'Dear', fixedText: [usDecline.intro, US_DECLINE_CLOSING] })
    if (issues.length) { setCheckIssues(issues); return }
    fire('us_declined', null, null, null, reason)
  }

  function backToReason(text) {
    if (text != null) setReason(text)
    setCheckIssues(null)
    setTimeout(() => reasonRef.current?.focus(), 0)
  }

  function openReschedule() {
    const slot = parseSlotNotes(p.notes)
    setDate(slot.date); setTime(slot.time); setTz(slot.tz)
    setResched(true); setShowDate(true)
  }

  async function fireNoEmail() {
    if (pending) return
    setPending('no_email')
    try { await onCompleteNoEmail() } catch (err) { console.error(err) } finally { setPending(null) }
  }

  return (
    <div style={{ borderBottom: '1px solid var(--vfo-border-soft)' }}>
      <StepRow
        done={isDone}
        dotColor={statusColor}
        name={task.name}
        style={{ borderBottom: 'none' }}
        emails={!readOnly && <StepEmailsChip pipeline={PFT_PIPELINE} title={task.name} templates={meeting === 1 ? PFT_MEETING1_EMAILS : PFT_MEETING23_EMAILS} context={pftMeetingCtx(client, meeting)} />}
        date={<StepDate value={isDone ? p.completed_date : ''} />}
      >
        {showDate && !readOnly
          ? <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
              <input type="date" value={date} onChange={e => setDate(e.target.value)} style={{ ...inputStyle }} />
              <input type="time" value={time} onChange={e => setTime(e.target.value)} style={{ ...inputStyle }} />
              <select value={tz} onChange={e => setTz(e.target.value)} style={{ ...inputStyle, background: 'var(--vfo-card)' }}>
                <option value="ET">Eastern (ET)</option>
                <option value="CT">Central (CT)</option>
                <option value="MT">Mountain (MT)</option>
                <option value="PT">Pacific (PT)</option>
                <option value="AKT">Alaska (AKT)</option>
                <option value="HT">Hawaii (HT)</option>
              </select>
              <button onClick={() => date && fire('confirm_date', date, time, tz)} disabled={!date || !!pending} style={btnState(stepSend, !date || !!pending)}>{pending === 'confirm_date' ? 'Sending…' : resched ? 'Re-send' : 'Send'}</button>
              <button onClick={() => { if (pending) return; setShowDate(false); setResched(false) }} disabled={!!pending} style={cancelBtn}>Cancel</button>
            </div>
          : isDone
            ? <div className="vfo-stepchips" style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                {p.status === 'Complete' || p.status === 'Completed'
                  ? <StatusPill status={p.status} color={statusColor} />
                  : <SentEmailAnswer status={p.status} color={readable(statusColor)} emails={sentEmails} />}
                {canReschedule && <button onClick={openReschedule} disabled={!!pending} style={btnState(btnStep, !!pending)}>Reschedule</button>}
                {!readOnly && resend}
              </div>
            : readOnly
              ? null
              : declineOpen
                ? null
                : <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', alignItems: 'flex-end' }}>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                      <button onClick={() => setShowDate(true)} disabled={!!pending} style={greenBtn}>Send email (with date)</button>
                      {SHOW_CONFIRM_NO_DATE && <button onClick={() => fire('confirm_no_date')} disabled={!!pending} style={{ ...greenBtn, opacity: pending ? 0.6 : 1 }}>{pending === 'confirm_no_date' ? 'Sending…' : 'Send Email - Date Not Confirmed'}</button>}
                    </div>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                      <button onClick={() => fire('declined')} disabled={!!pending} style={{ ...redBtn, opacity: pending ? 0.6 : 1 }}>{pending === 'declined' ? 'Sending…' : 'Send Email - Client Declined'}</button>
                      <button onClick={() => { setReason(''); setDeclineOpen(true) }} disabled={!!pending} style={redBtn}>{usDecline.label}</button>
                    </div>
                    {SHOW_NO_EMAIL_BACKFILL && (
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                        <button onClick={fireNoEmail} disabled={!!pending} style={{ ...greenSolidBtn, opacity: pending ? 0.6 : 1 }}>{pending === 'no_email' ? 'Saving…' : 'Complete - NO EMAIL'}</button>
                      </div>
                    )}
                  </div>
        }
      </StepRow>
      {declineOpen && !isDone && !readOnly && (
        <div style={{ marginLeft: '18px', marginBottom: '8px', padding: '14px 16px', background: 'var(--vfo-tint)', borderRadius: '10px', border: '1px solid var(--vfo-tint-deep)', fontFamily: 'Inter, sans-serif' }}>
          <div style={{ fontSize: '11px', color: 'var(--vfo-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '10px' }}>
            Subject: Partnership Fast Track - {clientFull || '[Client Name]'}
          </div>
          <div style={{ fontSize: '13px', color: '#44557a', lineHeight: '1.6' }}>
            <p style={{ margin: '0 0 12px' }}>Dear {clientFirst},</p>
            <p style={{ margin: '0 0 12px' }}>{usDecline.intro}</p>
            <textarea
              ref={reasonRef}
              value={reason}
              onChange={e => setReason(e.target.value)}
              placeholder="Type the decline reason here — written as if speaking directly to the client."
              disabled={!!pending}
              style={{ width: '100%', minHeight: '90px', padding: '10px 12px', borderRadius: '6px', border: '1px solid rgba(231,76,60,0.4)', background: 'rgba(231,76,60,0.06)', color: 'var(--vfo-ink)', fontFamily: 'Inter, sans-serif', fontSize: '13px', lineHeight: '1.55', boxSizing: 'border-box', resize: 'vertical', marginBottom: '12px' }}
            />
            <p style={{ margin: '0 0 12px' }}>{US_DECLINE_CLOSING}</p>
            <p style={{ margin: 0 }}>Regards,</p>
          </div>
          <div style={{ marginTop: '14px', display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
            <button disabled={!!pending} onClick={() => { setDeclineOpen(false); setReason('') }} style={btnState(btnStep, !!pending)}>Cancel</button>
            <button disabled={!!pending || !reason.trim()} onClick={trySendDecline} style={btnState(stepSend, !!pending || !reason.trim())}>{pending === 'us_declined' ? 'Sending…' : 'Send Decline Email'}</button>
          </div>
        </div>
      )}
      {checkIssues && (
        <MessageCheckModal issues={checkIssues} onEdit={() => backToReason()} onFix={() => backToReason(fixMessage(reason, checkIssues))}
          onSend={() => { setCheckIssues(null); fire('us_declined', null, null, null, reason) }} />
      )}
    </div>
  )
}

// Yes/No gate: "Does the Accountant need a third meeting?"
function GateStep({ task, p, readOnly, onChoose }) {
  const [pending, setPending] = useState(null)
  const isDone = !!p.status
  // Both Yes and No are neutral path choices — neither is a "bad" outcome.
  const statusColor = p.status ? '#1b9254' : 'var(--vfo-muted)'
  async function fire(v) {
    if (pending) return
    setPending(v)
    try { await onChoose(v) } catch (err) { console.error(err) } finally { setPending(null) }
  }
  return (
    <StepRow done={isDone} dotColor={statusColor} name={task.name} date={<StepDate value={isDone ? p.completed_date : ''} readOnly />}>
      {isDone
        ? <StatusPill status={p.status} color={statusColor} />
        : readOnly
          ? null
          : <div style={{ display: 'flex', gap: '6px' }}>
              <button onClick={() => fire('Yes')} disabled={!!pending} style={btnState(greenBtn, !!pending)}>Yes</button>
              <button onClick={() => fire('No')} disabled={!!pending} style={btnState(greenBtn, !!pending)}>No</button>
            </div>
      }
    </StepRow>
  )
}

// One derived-history row inside the AI PC Admin cascade.
function autoStep(label, done, at = null) {
  return <SubStepRow done={done} name={label} date={<StepDate value={done ? at : ''} readOnly />} />
}

// Ack sub-row under a 96h "assigned PF notified" auto row — records that a human
// actually chased the stall. Admin surface only.
function StallAckRow({ pipeline, id, stall, ackAt, onAck }) {
  const [checked, setChecked] = useState(!!ackAt)
  const [saving, setSaving] = useState(false)
  useEffect(() => { setChecked(!!ackAt) }, [ackAt])
  async function toggle(next) {
    setChecked(next)
    setSaving(true)
    try {
      const res = await callApi('automation_stall_ack', { pipeline, id, stall, ack: next })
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

// Generic dropdown step (Relationship type, Call arranged, Call outcome, presentations, etc.)
function GenericTask({ task, p, readOnly, saving, onSelect, onDate }) {
  const isDone = !!p.status
  const statusColor = pftStatusColors[p.status] || 'var(--vfo-muted)'
  return (
    <StepRow done={isDone} dotColor={statusColor} name={task.name} date={<StepDate value={isDone ? p.completed_date : ''} />}>
      {readOnly
        ? (isDone ? <StatusPill status={p.status} color={statusColor} /> : null)
        : <select value={p.status || ''} onChange={e => onSelect(e.target.value)} disabled={saving} style={{ ...inputStyle, background: 'var(--vfo-card)', minWidth: '150px', borderColor: isDone ? `${statusColor}66` : 'var(--vfo-border-strong)', color: isDone ? readable(statusColor) : 'var(--vfo-ink)' }}>
            <option value="">-- Select --</option>
            {(task.status_options || '').split('|').map(s => <option key={s} value={s}>{s}</option>)}
          </select>
      }
    </StepRow>
  )
}

// Collapsible viewer of the submitted discovery form, shown below the Meeting 2 step.
function DiscoveryViewer({ eng, readOnly, client, onAck }) {
  const [open, setOpen] = useState(false)
  const submitted = !!eng?.discovery_submitted_at
  const data = eng?.discovery_data || {}
  // Same 96h escalation + "Reached out?" ack the decision / FT stalls carry
  // (see pfNotifiedStep in DecisionHistory). Only exists once the cron stamped it.
  const stallRows = eng?.discovery_pf_notified_at ? (
    <div style={{ paddingLeft: '18px' }}>
      {autoStep('4-business-day mark passed — assigned PF notified to follow up', true, eng.discovery_pf_notified_at)}
      {!readOnly && <StallAckRow pipeline="pft" id={eng?.id} stall="discovery" ackAt={eng?.discovery_pf_ack_at} onAck={v => onAck?.('discovery', v)} />}
    </div>
  ) : null
  if (!submitted) {
    if (!eng?.discovery_email_sent_at) return null
    return (
      <>
        <SubStepRow done={false} name="Discovery form — awaiting completion" style={{ paddingLeft: '18px' }} emails={!readOnly && <StepEmailsChip pipeline={PFT_PIPELINE} title="Discovery form" templates={PFT_DISCOVERY_EMAILS} context={pftNameCtx(client)} />} />
        {stallRows}
      </>
    )
  }
  return (
    <>
    <div style={{ borderBottom: '1px solid var(--vfo-border-soft)', padding: '5px 0 5px 18px' }}>
      <SubStepRow last done name="Discovery form completed" onClick={() => setOpen(o => !o)} open={open} onToggle={() => setOpen(o => !o)} date={<StepDate value={eng?.discovery_submitted_at} readOnly />} />
      {open && (
        <div style={{ padding: '10px 12px 4px 14px' }}>
          {DISCOVERY_FIELDS.map(([k, label]) => (
            <div key={k} style={{ marginBottom: '10px' }}>
              <div style={{ fontSize: '10px', fontWeight: 700, color: '#0095ff', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '2px' }}>{label}</div>
              <div style={{ fontSize: '12px', color: 'var(--vfo-ink)', whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>{data[k] ? data[k] : '—'}</div>
            </div>
          ))}
        </div>
      )}
    </div>
    {stallRows}
    </>
  )
}

function PFTEngagementTrack({ clientId, programId, client, readOnly = false, memberNotes = false, memberCanAdd = false, notes = [], onNotesChange, initialNoteId = null }) {
  const navigate = useNavigate()
  const [phases, setPhases] = useState([])
  const [progress, setProgress] = useState({})
  const [engagement, setEngagement] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState({})
  const [expanded, setExpanded] = useState({})
  // Email history: { <task_id>: [{ id, subject, status, at }] }, loaded with the track
  // so a step's answer is a button from the first paint. Admins only for now.
  const [stepEmails, setStepEmails] = useState({})
  const loadStepEmails = () => readOnly
    ? Promise.resolve({ steps: {} })
    : callApi('emails_for_steps', { client_id: clientId }).catch(err => { console.error(err); return { steps: {} } })
  async function reloadStepEmails() {
    const res = await loadStepEmails()
    setStepEmails(res?.steps || {})
  }

  // Re-send client emails (2026-12-22, utils/client-email-resend.ts on the backend):
  // admins only. A member's view is readOnly, and a tax planner or a mirrored member
  // never gets this tracker (ClientDetail). The case is the pft_engagement row, so an
  // accountant with none yet has nothing to re-send. The server says which emails can
  // be re-sent now, so a row draws a button only for what it returns.
  const engRow = engagement?.engagement || null
  const resendOpts = useResendOptions({
    scope: 'pft', scopeId: clientId, enabled: !readOnly,
    refreshKey: [
      engRow?.id, engRow?.discovery_token, engRow?.discovery_submitted_at,
      engRow?.decision_email_sent_at, engRow?.decision_response, engRow?.decision_question_open_at,
      Array.isArray(engRow?.decision_questions) ? engRow.decision_questions.length : 0,
      // A meeting confirmation goes once its presentation step is answered.
      Object.values(progress || {}).map(r => `${r?.status || ''}:${r?.notes || ''}`).join(','),
    ].join('|'),
  })
  const resendButton = (emailKey) => {
    const option = resendOpts.byKey(emailKey)
    return option ? <ResendEmailButton option={option} resend={resendOpts.resend} onDone={async () => { await reloadEngagement(); resendOpts.reload(); reloadStepEmails() }} /> : null
  }

  const snapKey = `pfttrack:${clientId}:${programId ?? ''}`

  // Re-opened in the same session: draw the last track at once, refresh behind it.
  useLayoutEffect(() => {
    const snap = getLastSeen(snapKey)
    if (snap) {
      applyTrack(snap.trackData, snap.progressData, snap.engData, snap.emailData)
      setLoading(false)
    }
    loadTrack(!!snap)
  }, [clientId])

  async function loadTrack(quiet = false) {
    if (quiet !== true) setLoading(true)
    try {
      const [trackData, progressData, engData, emailData] = await Promise.all([
        loadCachedAction('msm_load_client_track', { program_id: programId, track_type: 'partnership_fast_track' }),
        callApi('msm_load_client_progress', { client_id: clientId }),
        callApi('pft_load_engagement', { client_id: clientId }),
        loadStepEmails(),
      ])
      applyTrack(trackData, progressData, engData, emailData)
      setLastSeen(snapKey, { trackData, progressData, engData, emailData })
    } catch (err) { console.error(err) }
    finally { setLoading(false) }
  }

  function applyTrack(trackData, progressData, engData, emailData) {
    const loadedPhases = trackData.phases || []
    setPhases(loadedPhases)
    setStepEmails(emailData?.steps || {})
    const prog = {}
    ;(progressData.progress || []).forEach(p => { prog[p.task_id] = p })
    setProgress(prog)
    setEngagement(engData || null)

    const gateStatus = computeGateStatus(loadedPhases, prog)
    const loadedEng = engData?.engagement || null

    const expandState = {}
    loadedPhases.forEach(phase => {
      if (isRetiredPhase(phase)) return
      const tasks = visiblePhaseTasks(phase, gateStatus, prog)
      const allDone = tasks.length === 0 || tasks.every(t => stepDone(prog[t.id]?.status))
      // The decision phase stays open while the accountant's answer (or a question) is outstanding.
      const waiting = tasks.some(t => t.name === PFT_DECISION_TASK) && loadedEng?.decision_email_sent_at && !loadedEng.decision_response
      expandState[phase.id] = !allDone || !!waiting
    })
    setExpanded(expandState)
  }

  async function saveTask(taskId, status, existingDate) {
    const today = new Date().toISOString().split('T')[0]
    const date = existingDate || (status ? today : null)
    setSaving(p => ({ ...p, [taskId]: true }))
    try {
      await callApi('msm_save_client_task', { client_id: clientId, task_id: taskId, status, completed_date: date || null, completed_by: null, notes: null })
      setProgress(p => ({ ...p, [taskId]: { ...p[taskId], task_id: taskId, status, completed_date: date } }))
    } catch (err) { console.error(err) }
    finally { setSaving(p => ({ ...p, [taskId]: false })) }
  }

  async function reloadEngagement() {
    try { const engData = await callApi('pft_load_engagement', { client_id: clientId }); setEngagement(engData || null) } catch (err) { console.error(err) }
  }

  async function handleMeetingSend(task, meeting, decision, date, time, tz, reason, reschedule = false) {
    await callApi('automation_PFT_meetingemail', {
      client_id: clientId, task_id: task.id, meeting,
      decision, decline_reason: reason || null, meeting_date: date || null, meeting_time: time || null, meeting_tz: tz || null,
      reschedule: !!reschedule,
    })
    const status = decision === 'declined' ? 'Meeting declined'
      : decision === 'us_declined' ? (meeting === 1 ? 'Declined by Member' : 'Declined by ERT/VFOS')
      : decision === 'confirm_no_date' ? 'Email sent - date not yet arranged'
      : 'Confirmation email sent'
    const notes = decision === 'confirm_date' ? [date, time, tz].filter(Boolean).join(' ') : null
    const today = new Date().toISOString().split('T')[0]
    setProgress(prev => ({ ...prev, [task.id]: { ...prev[task.id], task_id: task.id, status, completed_date: today, notes } }))
    reloadStepEmails()
    // Meeting 2's email makes the engagement row (and its discovery link) on first send.
    if (meeting === 2) await reloadEngagement()
  }

  // The reply box under an open "I have questions" question (the Tailored Route
  // loop, both tracks since 2026-12-01).
  async function handleReply(reply) {
    await callApi('automation_TRA_questionreply', { client_id: clientId, reply })
    try { const engData = await callApi('pft_load_engagement', { client_id: clientId }); setEngagement(engData || null) } catch (err) { console.error(err) }
  }

  // The Post Meeting Decision Email (Tailored Route's step, PFT's since 2026-12-01).
  async function handleDecisionSend(task, options, message) {
    await callApi('automation_TRA_decisionemail', { client_id: clientId, task_id: task.id, options, message })
    const today = new Date().toISOString().split('T')[0]
    setProgress(prev => ({ ...prev, [task.id]: { ...prev[task.id], task_id: task.id, status: AWAITING, completed_date: today } }))
    try { const engData = await callApi('pft_load_engagement', { client_id: clientId }); setEngagement(engData || null) } catch (err) { console.error(err) }
  }

  function applyStallAck(stall, ackAt) {
    setEngagement(prev => prev?.engagement ? { ...prev, engagement: { ...prev.engagement, [`${stall}_pf_ack_at`]: ackAt } } : prev)
  }

  function openOnboarding(id) {
    sessionStorage.setItem('accountantOnboardingOpenId', String(id))
    navigate('/admin?tab=accountants&section=accountant_onboarding')
  }

  function getA11Status() {
    const allTasks = phases.flatMap(p => p.program_client_tasks || [])
    const a8 = allTasks.find(t => t.name === 'Right clients?')
    const a9 = allTasks.find(t => t.name === 'Right client relationships?')
    const a10 = allTasks.find(t => t.name === 'Right attitude (to change)?')
    if (!a8 || !a9 || !a10) return null
    const v8 = progress[a8.id]?.status
    const v9 = progress[a9.id]?.status
    const v10 = progress[a10.id]?.status
    if (!v8 || !v9 || !v10) return null
    if (v10 === 'No') return 'No'
    if ([v8, v9, v10].filter(v => v === 'Yes').length >= 2) return 'Yes'
    return 'No'
  }

  function getPhaseState(phase) {
    const tasks = visiblePhaseTasks(phase, computeGateStatus(phases, progress), progress)
    if (tasks.length === 0) return 'done'
    if (tasks.every(t => stepDone(progress[t.id]?.status))) return 'done'
    if (tasks.some(t => progress[t.id]?.status)) return 'active'
    return 'pending'
  }

  useOpenLinkedNote(initialNoteId, notes, !loading && phases.length ? phases : null, (note) => {
    if (note.tab_name !== 'PFT') return null
    const phase = phases.find(ph => ph.name === note.phase_name)
    return phase ? [phase.id, `notes_${phase.id}`] : null
  }, setExpanded)

  if (loading) return <PFTTrackSkeleton readOnly={readOnly} />

  const allTasksFlat = phases.flatMap(p => p.program_client_tasks || [])
  const gateTask = allTasksFlat.find(t => t.name === 'Does the Accountant need a third meeting?')
  const gateStatus = gateTask ? progress[gateTask.id]?.status : null
  const onboarding = engagement?.onboarding || null
  const eng = engagement?.engagement || null

  // Display-only hero steps: mirrors the phase visibility rules used in the
  // render below (Meeting 3 hidden until the gate says Yes; the two New Member
  // Setup phases retired 2026-12-01 - the onboarding handoff now sits under the
  // decision step, as on Tailored Route). Also used to number the visible cards.
  const heroSteps = []
  phases.forEach(phase => {
    if (isRetiredPhase(phase)) return
    if (phase.name === 'Accountant Meeting 3' && gateStatus !== 'Yes') return
    heroSteps.push({ id: phase.id, label: phase.name.replace(/^Accountant /, ''), state: getPhaseState(phase) })
  })

  // Task-level hero counts, mirroring the same visibility rules: Meeting 3 only
  // exists once the gate says Yes, and Meeting 2's decision-email copy only shows
  // on the No path. The decision step counts once the accountant has answered.
  let heroTotalTasks = 0
  let heroDoneTasks = 0
  phases.forEach(phase => {
    if (isRetiredPhase(phase)) return
    if (phase.name === 'Accountant Meeting 3' && gateStatus !== 'Yes') return
    const counted = visiblePhaseTasks(phase, gateStatus, progress)
    heroTotalTasks += counted.length
    heroDoneTasks += counted.filter(t => stepDone(progress[t.id]?.status)).length
  })

  function renderTask(task, phase) {
    const p = progress[task.id] || {}

    // Initial Contact: the original steps are inert (greyed, not clickable) until
    // the tracking-owner step is set to "Member".
    const ownerTask = (phase.program_client_tasks || []).find(isTrackingOwnerTask)
    if (ownerTask && !isTrackingOwnerTask(task) && progress[ownerTask.id]?.status !== 'Member') {
      return (
        <StepRow key={task.id} done={false} name={task.name} nameColor="var(--vfo-muted)" style={{ opacity: 0.35, pointerEvents: 'none' }} />
      )
    }

    // Right accountant questions are rendered inside the grouped a11 section
    if (['Right clients?', 'Right client relationships?', 'Right attitude (to change)?'].includes(task.name)) return null

    // Right accountant conclusion — grouped section
    if (task.status_options === 'auto_pft_a11') {
      const allTasks2 = phases.flatMap(ph => ph.program_client_tasks || [])
      const q1 = allTasks2.find(t => t.name === 'Right clients?')
      const q2 = allTasks2.find(t => t.name === 'Right client relationships?')
      const q3 = allTasks2.find(t => t.name === 'Right attitude (to change)?')
      const a11Val = getA11Status()
      const a11Color = a11Val === 'Yes' ? '#1b9254' : a11Val === 'No' ? '#e74c3c' : 'var(--vfo-muted)'
      const questions = [q1, q2, q3].filter(Boolean)
      return (
        <div key={task.id} style={{ borderBottom: '1px solid var(--vfo-border-soft)', padding: '7px 0' }}>
          <div style={{ fontSize: '12px', color: '#0095ff', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '8px', fontWeight: '600' }}>Right accountant?</div>
          <div style={{ marginLeft: '18px', borderLeft: '1px solid var(--vfo-tint-deep)', paddingLeft: '12px', paddingBottom: '4px' }}>
            {questions.map(q => {
              const qp = progress[q.id] || {}
              const qDone = !!qp.status
              const qColor = pftStatusColors[qp.status] || 'var(--vfo-muted)'
              return (
                <SubStepRow key={q.id} done={qDone} dotColor={qColor} name={q.name} date={<StepDate value={qDone ? qp.completed_date : ''} />}>
                  {readOnly
                    ? (qDone ? <StatusPill status={qp.status} color={qColor} /> : null)
                    : <select value={qp.status || ''} onChange={e => saveTask(q.id, e.target.value, qp.completed_date)} disabled={saving[q.id]} style={{ ...inputStyle, background: 'var(--vfo-card)', minWidth: '100px', fontSize: '11px', borderColor: qDone ? `${qColor}66` : 'var(--vfo-border-strong)', color: qDone ? readable(qColor) : 'var(--vfo-ink)' }}>
                        <option value="">-- Select --</option>
                        {(q.status_options || '').split('|').map(s => <option key={s} value={s}>{s}</option>)}
                      </select>
                  }
                </SubStepRow>
              )
            })}
            <SubStepRow last done={!!a11Val} dotColor={a11Color} name={task.name} style={{ marginTop: '4px' }}>
              <StepAnswer color={a11Val ? readable(a11Color) : undefined}>{a11Val || 'Pending'}</StepAnswer>
            </SubStepRow>
          </div>
        </div>
      )
    }

    // Meeting confirmation steps (1 / 2 / 3). Meeting 3's step is hidden until the gate says Yes.
    const mNum = meetingNumber(task.name)
    if (mNum) {
      if (mNum === 3 && gateStatus !== 'Yes') return null
      const step = <MeetingStep task={task} meeting={mNum} p={p} readOnly={readOnly} client={client} onSend={(decision, d, t, z, r, resched) => handleMeetingSend(task, mNum, decision, d, t, z, r, resched)} onCompleteNoEmail={() => saveTask(task.id, 'Complete', p.completed_date)} onDate={(d) => saveTask(task.id, p.status, d)} resend={<>{resendButton(`pft_meeting${mNum}_confirm`)}{resendButton(`pft_meeting${mNum}_declined`)}</>} sentEmails={stepEmails[task.id] || stepEmails[String(task.id)]} />
      if (mNum === 2) {
        return <div key={task.id}>{step}<DiscoveryViewer eng={eng} readOnly={readOnly} client={client} onAck={applyStallAck} /></div>
      }
      return <div key={task.id}>{step}</div>
    }

    // Third-meeting gate
    if (task.name === 'Does the Accountant need a third meeting?') {
      return <GateStep key={task.id} task={task} p={p} readOnly={readOnly} onChoose={(v) => saveTask(task.id, v, p.completed_date)} />
    }

    // Decision step — the Meeting-2-phase copy only shows on the No path; the
    // Meeting-3-phase copy lives in a phase that only renders when gate = Yes.
    // Since 2026-12-01 it is Tailored Route's Post Meeting Decision Email (the
    // stored task name stays: code finds the step by it, #540).
    if (task.name === PFT_DECISION_TASK) {
      if (phase.name === 'Accountant Meeting 2' && gateStatus !== 'No') return null
      return (
        <PostMeetingDecision key={task.id} task={task} displayName={DECISION_STEP_NAME} p={p} readOnly={readOnly} client={client} eng={eng} onboarding={onboarding}
          onSend={(options, message) => handleDecisionSend(task, options, message)} onAck={applyStallAck} onReply={handleReply} onOpenOnboarding={openOnboarding} resendButton={resendButton} />
      )
    }

    return <GenericTask key={task.id} task={task} p={p} readOnly={readOnly} saving={!!saving[task.id]} onSelect={(v) => saveTask(task.id, v, p.completed_date)} onDate={(d) => saveTask(task.id, p.status, d)} />
  }

  return (
    // vfo-track: the phone-only step rows + text floor in index.css.
    <div className="vfo-track">
      <TrackHero
        eyebrow="Partnership Fast Track"
        title="Engagement Process"
        completed={heroDoneTasks}
        total={heroTotalTasks}
        steps={heroSteps}
      />

      {phases.map(phase => {
        if (isRetiredPhase(phase)) return null
        // Meeting 3 phase only exists when the gate says Yes
        if (phase.name === 'Accountant Meeting 3' && gateStatus !== 'Yes') return null
        const state = getPhaseState(phase)

        const isExpanded = expanded[phase.id]
        const tasks = phase.program_client_tasks || []
        const visibleTasks = visiblePhaseTasks(phase, gateStatus, progress)
        const doneTasks = visibleTasks.filter(t => stepDone(progress[t.id]?.status)).length

        return (
          <PhaseCard
            key={phase.id}
            number={heroSteps.findIndex(s => s.id === phase.id) + 1}
            state={state}
            name={phase.name}
            done={doneTasks}
            total={visibleTasks.length}
            open={isExpanded}
            onToggle={() => setExpanded(p => ({ ...p, [phase.id]: !p[phase.id] }))}
            notes={(!readOnly || memberNotes) && <PhaseNotesButton count={(notes || []).filter(n => n.phase_name === phase.name && n.tab_name === 'PFT').length} isOpen={expanded[`notes_${phase.id}`]} onClick={() => setExpanded(p => ({ ...p, [`notes_${phase.id}`]: !p[`notes_${phase.id}`] }))} />}
            notesPanel={(!readOnly || memberNotes) && expanded[`notes_${phase.id}`] && <PhaseNotesPanel memberMode={!!memberNotes} canAdd={!memberNotes || !!memberCanAdd} clientId={clientId} phaseName={phase.name} tabName="PFT" programName="Partnership Fast Track" notes={notes} onNotesChange={onNotesChange} />}
          >
                {tasks.map(task => renderTask(task, phase))}
          </PhaseCard>
        )
      })}
    </div>
  )
}

export default PFTEngagementTrack
