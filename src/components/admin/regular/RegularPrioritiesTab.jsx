import { useState, useEffect, useRef, useLayoutEffect } from 'react'
import { callApi, getLastSeen, setLastSeen, getWriteCount } from '../../../lib/api'
import { PhaseNotesButton, PhaseNotesPanel, noteInScope, useOpenLinkedNote } from '../../shared/PhaseNotes'
import { RegularPriorityTrackSkeleton, TaxPlanListSkeleton } from '../../shared/Skeleton'
import { AutoSteps, ListHeader, PhaseCard, STEP_GREEN, StepAnswer, StepRow, stepSelect, SubStepRow, TrackEmpty, TrackHero } from '../../shared/TrackKit'
import { btnPrimary, btnState, btnStep, stepChoice, stepSend, stepStop } from '../../shared/buttonStyles'
import StepDate from '../../shared/StepDate'
import StepEmailsChip from '../../shared/StepEmailsChip'
import ResendEmailButton, { useResendOptions } from '../../shared/ResendEmailButton'
import { readable } from '../../shared/readableColor'
import { useIsPhone } from '../../../lib/useMediaQuery'
import { statusPillStyle } from '../../shared/statusColors'
import { BackLink, cardBox, formInput, ProfileCard } from '../../shared/ProfileKit'
import { formatDate } from '../../../lib/dates'
import { PrioritiesNotStarted } from '../../shared/NotReadyCard'
import { FLASH_MS } from '../../../lib/flash'

const REGULAR_PRIORITIES = [
  "Business Growth", "Business Exit", "Business Advisory",
  "International Tax Planning",
  "Long Term Sickness Concern", "Living too Long Concern", "Death Impacting Dependents Concern",
  "Asset Protection (Personally Sued)", "Loss of Key Person", "Asset Protection (Business Sued)",
  "Technology Advancements", "Risk Mitigation",
  "Wealth Planning (Short Term)", "Wealth Planning (Long Term)", "Wealth Planning (Short/Long Term)",
  "Wealth Planning (Grow Wealth)", "Wealth Planning (Retain Wealth)", "Wealth Planning (Grow/Retain Wealth)",
  "Wealth Planning (Young Kids Focus)", "Wealth Planning (College Planning Focus)",
  "Wealth Planning (Retirement Planning Focus)", "Wealth Planning (Legacy Planning Focus)",
  "Wealth Planning (Alternative Investments Focus)", "Wealth Planning",
  "Family Law", "Trusts and Wills (Estate Planning)", "Contract / Corporate Law",
  "Structuring Entities", "Buy / Sell Agreements", "Joint Venture Agreements",
  "Intellectual Property", "Legal Focus"
]

// "Custom" — a permanent trailing entry in the Add Regular Priority specialist
// picker that stores a typed name instead of a directory specialist. The backend
// owns the "Custom - " prefix; the sentinel can never collide with a real name.
const OTHER_SPEC_VALUE = '__other__'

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

// The confirmed slot is stored in the task notes as a space-joined
// "YYYY-MM-DD HH:MM TZ" string (see fire() below). Best-effort parse for the
// reschedule pre-fill — anything that doesn't match comes back empty.
const TZ_CODES = ['ET', 'CT', 'MT', 'PT', 'AKT', 'HT']
const parseSlotNotes = (s) => {
  const parts = String(s || '').trim().split(/\s+/)
  return {
    date: /^\d{4}-\d{2}-\d{2}$/.test(parts[0] || '') ? parts[0] : '',
    time: /^\d{2}:\d{2}$/.test(parts[1] || '') ? parts[1] : '',
    tz: TZ_CODES.includes(parts[2]) ? parts[2] : 'ET',
  }
}

// MAP 4 confirmation email step — 3-button post-meeting confirm mirroring MAP 1's
// PIP 1 Confirmation Email (PipConfirmStep): "with date" (date/time/tz), "date not
// confirmed", and "declined". Drafts the email via the backend, then records the
// task status. Self-contained so its date/time inputs survive parent re-renders.
function Map4ConfirmStep({ trackId, task, p, track, onDone, emailCtx, resendButton = null }) {
  const [showDate, setShowDate] = useState(false)
  const [rescheduling, setRescheduling] = useState(false)
  const [date, setDate] = useState('')
  const [time, setTime] = useState('')
  const [tz, setTz] = useState('ET')
  const [pending, setPending] = useState(null)
  // Last slot written to the task notes — kept locally so a reschedule right after
  // a send pre-fills from what was just saved, not the stale parent copy.
  const [slot, setSlot] = useState(p.notes || '')
  const isDone = !!p.status
  const statusColor = isDone ? '#1b9254' : 'var(--vfo-muted)'
  const inputStyle = stepSelect
  async function fire(decision, d, t, z) {
    setPending(decision)
    try {
      await callApi('automation_REGULAR_map4confirmemail', { priority_track_id: trackId, decision, meeting_date: d || null, meeting_time: t || null, meeting_tz: z || null })
      const status = decision === 'declined' ? 'Sent declined email' : decision === 'confirm_no_date' ? 'Email sent - date not arranged' : 'Confirmation email sent'
      const today = new Date().toISOString().split('T')[0]
      // Persist the slot in the task notes so a later reschedule can pre-fill it.
      const notes = decision === 'confirm_date' ? [d, t, z].filter(Boolean).join(' ') : null
      await callApi('msm_save_priority_task', { priority_track_id: trackId, task_id: task.id, status, completed_date: today, notes })
      onDone(task.id, status, today)
      if (decision === 'confirm_date') setSlot(notes || '')
      setShowDate(false); setRescheduling(false); setDate(''); setTime('')
    } catch (err) { console.error('MAP 4 confirm error:', err) }
    finally { setPending(null) }
  }

  // Reschedule reopens the same form pre-filled with the stored slot and re-sends
  // the same confirmation email (the backend builder has no guards or side effects).
  function openReschedule() {
    const s = parseSlotNotes(slot)
    setDate(s.date); setTime(s.time); setTz(s.tz)
    setRescheduling(true)
  }

  // Backend replaces [Specialist Name] with specialist_name minus the "Custom - "
  // prefix a custom track stores, falling back when the track has no name.
  const confirmCtx = {
    ...(emailCtx || {}),
    'Specialist Name': String(track.specialist_name || '').replace(/^custom\s*-\s*/i, '').trim() || 'your VFO Specialist',
  }

  const dateForm = (onCancel) => (
    <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
      <input type="date" value={date} onChange={e => setDate(e.target.value)} style={inputStyle} />
      <input type="time" value={time} onChange={e => setTime(e.target.value)} style={inputStyle} />
      <select value={tz} onChange={e => setTz(e.target.value)} style={{ ...inputStyle, background: 'var(--vfo-card)' }}>
        <option value="ET">Eastern (ET)</option>
        <option value="CT">Central (CT)</option>
        <option value="MT">Mountain (MT)</option>
        <option value="PT">Pacific (PT)</option>
        <option value="AKT">Alaska (AKT)</option>
        <option value="HT">Hawaii (HT)</option>
      </select>
      <button onClick={() => date && fire('confirm_date', date, time, tz)} disabled={!date || !!pending} style={btnState(stepSend, !date || !!pending)}>{pending === 'confirm_date' ? 'Sending…' : 'Send'}</button>
      <button onClick={() => !pending && onCancel()} disabled={!!pending} style={btnState(btnStep, !!pending)}>Cancel</button>
    </div>
  )

  return (
    <StepRow
      done={isDone}
      dotColor={statusColor}
      name={task.name}
      emails={<StepEmailsChip pipeline="REGULAR" title={task.name} templates={[{ name: 'REGULAR_map4confirm', when: 'If date confirmed / not confirmed' }, { name: 'REGULAR_map4declined', when: 'If the client declined' }]} context={confirmCtx} />}
      date={<StepDate value={isDone ? p.completed_date : ''} readOnly />}
    >
      {isDone
        ? rescheduling
          ? dateForm(() => setRescheduling(false))
          : <div className="vfo-stepchips" style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <StepAnswer color={readable(statusColor)}>{p.status}</StepAnswer>
              <button onClick={openReschedule} style={btnStep}>Reschedule</button>
              {resendButton}
            </div>
        : showDate
          ? dateForm(() => setShowDate(false))
          : <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              <button onClick={() => setShowDate(true)} disabled={!!pending} style={btnState(stepChoice, !!pending)}>Send email (with date)</button>
              <button onClick={() => fire('confirm_no_date')} disabled={!!pending} style={btnState(stepChoice, !!pending)}>{pending === 'confirm_no_date' ? 'Sending…' : 'Send email - date not confirmed'}</button>
              <button onClick={() => fire('declined')} disabled={!!pending} style={btnState(stepStop, !!pending)}>{pending === 'declined' ? 'Sending…' : 'Meeting declined - email client'}</button>
            </div>
      }
    </StepRow>
  )
}

// MAP 4 follow-up step — admin enters the MAP 4 meeting date (date only), which arms
// the daily cron to draft the follow-up email (To client, Cc member) 2 days later.
// Below, an "AI PC Admin"-style auto group shows the email-sent + form-completed
// sub-steps (the client's answers reveal under a chevron), mirroring the Specialist
// Preliminary-Meeting pattern. Completion flags are read off the track.
function Map4FollowupStep({ trackId, task, p, track, onDone, emailCtx, readOnly = false, resendButton = null }) {
  const [showDate, setShowDate] = useState(false)
  const [date, setDate] = useState('')
  const [enteredDate, setEnteredDate] = useState(track.map4_meeting_date || '')
  const [pending, setPending] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  const isPhone = useIsPhone()
  const [stallAckAt, setStallAckAt] = useState(track.map4_stall_ack_at || null)
  // useState only seeds on mount — without this the checkbox keeps its stale
  // value after the parent reloads the tracks (every other stall copy re-syncs).
  useEffect(() => { setStallAckAt(track.map4_stall_ack_at || null) }, [track.map4_stall_ack_at])
  // Saving a NEW meeting date clears the follow-up/reminder/stall stamps server-side;
  // mirror that here so the auto rows below stop claiming the old sends until reload.
  const [ladderCleared, setLadderCleared] = useState(false)
  const inputStyle = stepSelect
  async function saveDate() {
    if (!date || pending) return
    setPending(true)
    try {
      await callApi('automation_REGULAR_map4_setmeetingdate', { priority_track_id: trackId, meeting_date: date })
      const today = new Date().toISOString().split('T')[0]
      await callApi('msm_save_priority_task', { priority_track_id: trackId, task_id: task.id, status: 'Follow-up scheduled', completed_date: today })
      if (enteredDate && date !== enteredDate) setLadderCleared(true)
      setEnteredDate(date)
      setShowDate(false)
      onDone(task.id, 'Follow-up scheduled', today)
    } catch (err) { console.error('MAP 4 set meeting date error:', err) }
    finally { setPending(false) }
  }

  // Backend replaces [Meeting Date] with formatLongDate(map4_meeting_date) —
  // "August 18, 2026" (long month, UTC). Match it exactly for the preview.
  function fmtMeetingLongUTC(d) {
    if (!d || !/^\d{4}-\d{2}-\d{2}/.test(String(d))) return ''
    const dt = new Date(String(d).slice(0, 10) + 'T00:00:00Z')
    if (isNaN(dt.getTime())) return ''
    return dt.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })
  }
  const followupCtx = (() => {
    const md = fmtMeetingLongUTC(enteredDate)
    return md ? { ...(emailCtx || {}), 'Meeting Date': md } : emailCtx
  })()

  const followupSentAt = ladderCleared ? null : track.map4_followup_sent_at
  const reminderSentAt = ladderCleared ? null : track.map4_reminder_sent_at
  const stallNotifiedAt = ladderCleared ? null : track.map4_stall_notified_at
  const emailSent = !!followupSentAt
  const formDone = !!track.map4_form_submitted_at
  const formData = track.map4_form_data || {}
  const aipcDone = emailSent && formDone
  const movingForward = formData.q3_moving_forward || ''

  // `control`: a small button beside the date (Re-send email).
  const autoStep = (label, done, at = null, control = null) => (
    <SubStepRow done={done} name={label} date={<StepDate value={done ? at : ''} readOnly />}>{control}</SubStepRow>
  )

  // 48h client reminder / 96h PF notification for the stalled follow-up form.
  // Both only exist once the cron has stamped them.
  const reminderStep = (at) => at ? autoStep('2-business-day reminder email sent to client', true, at) : null
  const pfNotifiedStep = (at) => at ? (
    <>
      {autoStep('4-business-day mark passed — assigned PF notified to follow up', true, at)}
      {!readOnly && <StallAckRow pipeline="regular" id={trackId} stall="map4" ackAt={stallAckAt} onAck={setStallAckAt} />}
    </>
  ) : null
  const answer = (label, val) => (
    <div style={{ marginBottom: '10px' }}>
      <div style={{ fontSize: '10px', fontWeight: 700, color: '#0095ff', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '2px' }}>{label}</div>
      <div style={{ fontSize: '12px', color: 'var(--vfo-ink)', whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>{val ? val : '—'}</div>
    </div>
  )

  return (
    <>
      <StepRow
        done={!!enteredDate}
        name={task.name}
        emails={<StepEmailsChip pipeline="REGULAR" title={task.name} templates={[{ name: 'REGULAR_map4followup', when: 'Automatic — follow-up with the form link, 2 days after the meeting' }, { name: 'REGULAR_map4reminder', when: 'Automatic reminder if the form is not completed' }]} context={followupCtx} />}
        date={<StepDate value={p.completed_date} readOnly />}
      >
        {showDate
          ? <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
              <input type="date" value={date} onChange={e => setDate(e.target.value)} style={inputStyle} />
              <button onClick={saveDate} disabled={!date || pending} style={btnState(stepSend, !date || pending)}>{pending ? 'Saving…' : 'Save'}</button>
              <button onClick={() => !pending && setShowDate(false)} disabled={pending} style={btnState(btnStep, pending)}>Cancel</button>
            </div>
          : enteredDate
            ? <div className="vfo-stepchips" style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                <StepAnswer color="var(--vfo-success-text)">MAP 4 meeting: {formatDate(enteredDate)}</StepAnswer>
                {/* Saving a different date re-arms the follow-up ladder (the backend
                    clears the sent/reminder/stall stamps), so it re-drafts. */}
                {!readOnly && <button onClick={() => { setDate(enteredDate); setShowDate(true) }} style={btnStep}>Edit date</button>}
              </div>
            : !readOnly && <button onClick={() => setShowDate(true)} style={stepChoice}>Enter date of MAP 4 meeting</button>
        }
      </StepRow>

      {enteredDate && (
          <AutoSteps done={aipcDone}>
            {autoStep('MAP 4 follow-up email sent', emailSent, followupSentAt, emailSent ? resendButton : null)}
            {reminderStep(reminderSentAt)}
            {pfNotifiedStep(stallNotifiedAt)}
            <div>
              <SubStepRow
                last
                done={formDone}
                name="MAP 4 form completed"
                onClick={formDone ? () => setFormOpen(o => !o) : undefined}
                date={<StepDate value={formDone ? track.map4_form_submitted_at : ''} readOnly />}
                open={formOpen}
                onToggle={formDone ? () => setFormOpen(o => !o) : undefined}
              />
              {formDone && formOpen && (
                <div style={{ padding: '10px 12px 4px 16px' }}>
                  {answer('How was the meeting?', formData.q1_meeting)}
                  {answer('Questions or concerns', formData.q2_concerns)}
                  {answer('Moving forward to implement with the Specialist?', formData.q3_moving_forward)}
                  {movingForward === 'Yes' && answer('Can we facilitate the next steps with the Specialist?', formData.q4_yes_facilitate)}
                  {movingForward === 'No' && answer('Feedback / explore other solutions or specialists?', formData.q4_no_feedback)}
                </div>
              )}
            </div>
          </AutoSteps>
      )}
    </>
  )
}

function PriorityTrackView({ track, phases, progress, specialists, onBack, onProgressChange, readOnly = false, memberNotes = false, memberCanAdd = false, onTrackUpdate, onTrackRefresh, notes = [], onNotesChange, clientId, emailCtx, initialNoteId = null }) {
  // Phase notes belong to THIS priority (plus untagged older notes) — a client
  // with two priorities never sees one's notes inside the other.
  const noteScope = { priority_track_id: track.id }
  const [localProgress, setLocalProgress] = useState(progress)
  const [saving, setSaving] = useState({})
  const [expanded, setExpanded] = useState({})
  const [completedPhases, setCompletedPhases] = useState({})
  const [trackStatus, setTrackStatus] = useState(track.status || 'live')
  const [togglingStatus, setTogglingStatus] = useState(false)
  const isPhone = useIsPhone()
  // Re-send client emails (utils/client-email-resend.ts on the backend): admins only.
  // readOnly is every non-admin view (member, client portal), which loads nothing.
  // The server says which emails can go again now.
  const resendOpts = useResendOptions({
    scope: 'regular', scopeId: track.id, enabled: !readOnly,
    refreshKey: [
      track.map4_meeting_date, track.map4_followup_sent_at, track.map4_form_submitted_at,
      // The confirmation goes once "MAP 4 meeting" is answered.
      Object.values(localProgress || {}).map(r => `${r?.status || ''}:${r?.completed_date || ''}`).join(','),
    ].join('|'),
  })
  // A re-sent follow-up restarts its reminders, so the track is read again for its dates.
  const resendButton = (emailKey) => {
    const option = resendOpts.byKey(emailKey)
    return option ? <ResendEmailButton option={option} resend={resendOpts.resend} onDone={async () => { await onTrackRefresh?.(); resendOpts.reload() }} /> : null
  }

  async function toggleTrackStatus() {
    const newStatus = trackStatus === 'live' ? 'stopped' : 'live'
    setTogglingStatus(true)
    try {
      await callApi('msm_update_priority_status', { priority_track_id: track.id, status: newStatus })
      setTrackStatus(newStatus)
    } catch (err) { console.error(err) }
    finally { setTogglingStatus(false) }
  }

  useEffect(() => {
    const expandState = {}
    phases.forEach(phase => {
      const tasks = (phase.program_client_tasks || []).filter(t => t.status_options !== 'auto')
      const allDone = tasks.length === 0 || tasks.every(t => localProgress[t.id]?.status)
      expandState[phase.id] = !allDone
    })
    setExpanded(expandState)
  }, [])

  useOpenLinkedNote(initialNoteId, notes, phases.length ? phases : null, (note) => {
    if (note.tab_name !== 'Regular Priorities' || !noteInScope(note, noteScope)) return null
    const phase = phases.find(ph => ph.name === note.phase_name)
    return phase ? [phase.id, `notes_${phase.id}`] : null
  }, setExpanded)

  async function saveTask(taskId, status, existingDate) {
    const today = new Date().toISOString().split('T')[0]
    const date = existingDate || (status ? today : null)
    setSaving(p => ({ ...p, [taskId]: true }))
    try {
      await callApi('msm_save_priority_task', { priority_track_id: track.id, task_id: taskId, status, completed_date: date || null })
      const updated = { ...localProgress[taskId], task_id: taskId, status, completed_date: date }
      setLocalProgress(p => ({ ...p, [taskId]: updated }))
      onProgressChange(taskId, updated)
    } catch (err) { console.error(err) }
    finally { setSaving(p => ({ ...p, [taskId]: false })) }
  }

  async function completePhase(phase) {
    const today = new Date().toISOString().split('T')[0]
    const autoCompleteCodes = { 'MAP 4 - Educate': ['MAP 4 meeting'] }
    const allowedCodes = autoCompleteCodes[phase.name] || []
    const tasks = (phase.program_client_tasks || []).filter(t => allowedCodes.includes(t.name))
    setCompletedPhases(p => ({ ...p, [phase.id]: 'saving' }))
    try {
      await Promise.all(tasks.map(task => callApi('msm_save_priority_task', { priority_track_id: track.id, task_id: task.id, status: task.status_options.split('|')[0], completed_date: today })))
      const newProgress = { ...localProgress }
      tasks.forEach(task => { newProgress[task.id] = { task_id: task.id, status: task.status_options.split('|')[0], completed_date: today } })
      setLocalProgress(newProgress)
      setCompletedPhases(p => ({ ...p, [phase.id]: 'done' }))
      setTimeout(() => { setCompletedPhases(p => ({ ...p, [phase.id]: null })); setExpanded(p => ({ ...p, [phase.id]: false })) }, FLASH_MS)
    } catch (err) { console.error(err); setCompletedPhases(p => ({ ...p, [phase.id]: null })) }
  }

  const statusColors = { Completed: '#1b9254', Yes: '#1b9254', 'No additional info required': '#1b9254', 'Confirmation email sent': '#1b9254', 'Email sent - date not arranged': '#1b9254', 'Sent declined email': '#e74c3c', 'Follow-up scheduled': '#1b9254', Stopped: '#e74c3c', 'N/A': 'var(--vfo-muted)', No: '#e74c3c', 'No show': '#e74c3c', 'Additional info required': '#1b9254' }
  const inputStyle = { padding: '6px 10px', borderRadius: '8px', border: '1px solid var(--vfo-border-strong)', background: 'var(--vfo-input)', color: 'var(--vfo-ink)', fontSize: '13px', fontFamily: 'Inter, sans-serif' }

  function getPhaseState(phase) {
    const tasks = countedPhaseTasks(phase)
    if (tasks.length === 0) {
      const autoTasks = phase.program_client_tasks || []
      const allAutoDone = autoTasks.length > 0 && autoTasks.every(t => localProgress[t.id]?.status)
      return allAutoDone ? 'done' : 'pending'
    }
    if (tasks.every(t => localProgress[t.id]?.status)) return 'done'
    if (tasks.some(t => localProgress[t.id]?.status)) return 'active'
    return 'pending'
  }

  const c253TaskId = phases.flatMap(p => p.program_client_tasks || []).find(t => t.name === 'Additional information required')?.id
  const c253Status = localProgress[c253TaskId]?.status || ''
  const additionalInfoRequired = c253Status === 'Additional info required'

  const ADD_INFO_CHILD_NAMES = ['Email to obtain information required sent', 'Information received', 'Information passed to VFO-L']
  // "Additional information required" and its children all live in MAP 3. The
  // children render nested under the parent and only count toward the phase
  // when additional info is actually required.
  function countedPhaseTasks(phase) {
    let tasks = (phase.program_client_tasks || []).filter(t => t.status_options !== 'auto' && !ADD_INFO_CHILD_NAMES.includes(t.name))
    const hasParent = (phase.program_client_tasks || []).some(t => t.name === 'Additional information required')
    if (hasParent && additionalInfoRequired) {
      tasks = tasks.concat(phases.flatMap(p => p.program_client_tasks || []).filter(t => ADD_INFO_CHILD_NAMES.includes(t.name)))
    }
    return tasks
  }

  const totalTasks = phases.reduce((s, p) => s + countedPhaseTasks(p).length, 0)
  const completedTasks = phases.reduce((s, phase) => s + countedPhaseTasks(phase).filter(t => localProgress[t.id]?.status).length, 0)

  return (
    <div className="vfo-track">
      <BackLink onClick={onBack}>Back to Priorities</BackLink>
      <TrackHero
        eyebrow="Regular Priority"
        title={track.priority_name}
        meta={track.specialist_name ? `Specialist: ${track.specialist_name}` : null}
        completed={completedTasks}
        total={totalTasks}
        steps={phases.map(ph => ({ label: ph.name, state: getPhaseState(ph) }))}
        action={!readOnly && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{ fontSize: '13px', color: 'var(--vfo-ink)', fontWeight: '600' }}>{trackStatus === 'live' ? 'Live' : 'Stopped'}</span>
            <div onClick={() => !togglingStatus && toggleTrackStatus()}
              style={{ width: '44px', height: '24px', borderRadius: '12px', background: trackStatus === 'live' ? '#1b9254' : '#e74c3c', cursor: 'pointer', position: 'relative', opacity: togglingStatus ? 0.5 : 1 }}>
              <div style={{ position: 'absolute', top: '2px', left: trackStatus === 'live' ? '22px' : '2px', width: '20px', height: '20px', borderRadius: '50%', background: 'var(--vfo-card)', transition: 'left 0.2s' }} />
            </div>
          </div>
        )}
      />

      {phases.map((phase, phaseIdx) => {
        const state = getPhaseState(phase)
        const isExpanded = expanded[phase.id]
        const tasks = phase.program_client_tasks || []
        const nonAutoTasks = countedPhaseTasks(phase)
        const doneTasks = nonAutoTasks.filter(t => localProgress[t.id]?.status).length
        const phaseCompleteState = completedPhases[phase.id]
        const notesKey = `notes_${phase.id}`

        return (
          <PhaseCard
            key={phase.id}
            number={phaseIdx + 1}
            state={state}
            name={phase.name}
            done={doneTasks}
            total={nonAutoTasks.length}
            open={isExpanded}
            onToggle={() => setExpanded(p => ({ ...p, [phase.id]: !p[phase.id] }))}
            notes={(!readOnly || memberNotes) && <PhaseNotesButton count={(notes || []).filter(n => n.phase_name === phase.name && n.tab_name === 'Regular Priorities' && noteInScope(n, noteScope)).length} isOpen={expanded[notesKey]} onClick={() => setExpanded(p => ({ ...p, [notesKey]: !p[notesKey] }))} />}
            notesPanel={(!readOnly || memberNotes) && expanded[notesKey] && <PhaseNotesPanel memberMode={!!memberNotes} canAdd={!memberNotes || !!memberCanAdd} clientId={clientId} phaseName={phase.name} tabName="Regular Priorities" programName="VFO Holistic Planning" notes={notes} onNotesChange={onNotesChange} scope={noteScope} />}
          >
                {tasks.map(task => {
                  const p = localProgress[task.id] || {}
                  const isDone = !!p.status
                  const statusColor = statusColors[p.status] || 'var(--vfo-muted)'

                  if (task.status_options === 'auto') return (
                    <StepRow key={task.id} done={isDone} name={task.name} date={<StepDate value={isDone ? p.completed_date : ''} readOnly />} />
                  )

                  // A viewer sees the answer as plain text and the date, nothing for a step not started.
                  if (readOnly) return (
                    <StepRow key={task.id} done={isDone} dotColor={statusColor} name={task.name} date={<StepDate value={isDone ? p.completed_date : ''} readOnly />}>
                      {isDone && p.status !== 'Completed' && <StepAnswer color={readable(statusColor)}>{p.status}</StepAnswer>}
                    </StepRow>
                  )

                  if (task.status_options === 'enter_details') return (
                    <StepRow key={task.id} done={isDone} name={task.name} date={<StepDate value={isDone ? p.completed_date : ''} />}>
                      {!isDone && <button onClick={() => saveTask(task.id, 'Completed', p.completed_date)} style={stepChoice}>Enter details</button>}
                    </StepRow>
                  )

                  if (task.status_options === 'map4_confirm') return (
                    <Map4ConfirmStep
                      key={task.id}
                      trackId={track.id}
                      task={task}
                      p={p}
                      track={track}
                      emailCtx={emailCtx}
                      resendButton={<>{resendButton('regular_map4_confirm')}{resendButton('regular_map4_declined')}</>}
                      onDone={(taskId, status, date) => {
                        const updated = { task_id: taskId, status, completed_date: date }
                        setLocalProgress(pr => ({ ...pr, [taskId]: { ...pr[taskId], ...updated } }))
                        onProgressChange(taskId, updated)
                      }}
                    />
                  )

                  if (task.status_options === 'map4_followup') return (
                    <Map4FollowupStep
                      key={task.id}
                      trackId={track.id}
                      task={task}
                      p={p}
                      track={track}
                      emailCtx={emailCtx}
                      readOnly={readOnly}
                      resendButton={resendButton('regular_map4_followup')}
                      onDone={(taskId, status, date) => {
                        const updated = { task_id: taskId, status, completed_date: date }
                        setLocalProgress(pr => ({ ...pr, [taskId]: { ...pr[taskId], ...updated } }))
                        onProgressChange(taskId, updated)
                      }}
                    />
                  )

                  // Skip tasks rendered as children inside Additional info handler
                  if (['Email to obtain information required sent', 'Information received', 'Information passed to VFO-L'].includes(task.name)) return null

                  // Additional information required — render with indented children
                  if (task.name === 'Additional information required') {
                    const childTaskNames = ['Email to obtain information required sent', 'Information received', 'Information passed to VFO-L']
                    const allPhaseTasks = phases.flatMap(p => p.program_client_tasks || [])
                    const childTasks = allPhaseTasks.filter(t => childTaskNames.includes(t.name))
                    const greyed = !additionalInfoRequired
                    return (
                      <div key={task.id} style={{ borderBottom: '1px solid var(--vfo-border-soft)' }}>
                        <StepRow done={isDone} dotColor={statusColor} name={task.name} style={{ borderBottom: 'none' }} date={<StepDate value={isDone ? p.completed_date : ''} />}>
                          <select value={p.status || ''} onChange={e => saveTask(task.id, e.target.value, p.completed_date)} disabled={saving[task.id]} style={{ ...inputStyle, background: 'var(--vfo-card)', minWidth: '150px', borderColor: isDone ? `${statusColor}66` : 'var(--vfo-border-strong)', color: isDone ? readable(statusColor) : 'var(--vfo-ink)' }}>
                            <option value="">-- Select --</option>
                            {(task.status_options || '').split('|').map(s => <option key={s} value={s}>{s}</option>)}
                          </select>
                        </StepRow>
                        <div style={{ marginLeft: '18px', borderLeft: '1px solid var(--vfo-tint-deep)', paddingLeft: '12px', paddingBottom: '4px', opacity: greyed ? 0.3 : 1, pointerEvents: greyed ? 'none' : 'auto' }}>
                          {childTasks.map(ct => {
                            const cp = localProgress[ct.id] || {}
                            const cDone = !!cp.status
                            const cColor = statusColors[cp.status] || 'var(--vfo-muted)'
                            return (
                              <SubStepRow key={ct.id} done={cDone} dotColor={cColor} name={ct.name} date={<StepDate value={cDone ? cp.completed_date : ''} />}>
                                <select value={cp.status || ''} onChange={e => saveTask(ct.id, e.target.value, cp.completed_date)} style={{ ...inputStyle, background: 'var(--vfo-card)', minWidth: '120px', fontSize: '11px', borderColor: cDone ? `${cColor}66` : 'var(--vfo-border-strong)', color: cDone ? readable(cColor) : 'var(--vfo-ink)' }}>
                                  <option value="">-- Select --</option>
                                  {(ct.status_options || '').split('|').map(s => <option key={s} value={s}>{s}</option>)}
                                </select>
                              </SubStepRow>
                            )
                          })}
                        </div>
                      </div>
                    )
                  }

                  const isGreyedOut = false
                  return (
                    <StepRow key={task.id} done={isDone} dotColor={statusColor} name={task.name} style={{ opacity: isGreyedOut ? 0.3 : 1, pointerEvents: isGreyedOut ? 'none' : 'auto' }} date={<StepDate value={isDone ? p.completed_date : ''} />}>
                      <select value={p.status || ''} onChange={e => saveTask(task.id, e.target.value, p.completed_date)} disabled={saving[task.id]} style={{ ...inputStyle, background: 'var(--vfo-card)', minWidth: '150px', borderColor: isDone ? `${statusColor}66` : 'var(--vfo-border-strong)', color: isDone ? readable(statusColor) : 'var(--vfo-ink)' }}>
                        <option value="">-- Select --</option>
                        {(task.status_options || '').split('|').map(s => <option key={s} value={s}>{s}</option>)}
                      </select>
                    </StepRow>
                  )
                })}
          </PhaseCard>
        )
      })}
    </div>
  )
}

function RegularPrioritiesTab({ clientId, programId, client, specialists, readOnly = false, memberNotes = false, memberCanAdd = false, notes = [], onNotesChange, initialTrackId = null, initialNoteId = null }) {
  const [priorityTracks, setPriorityTracks] = useState([])
  const [phases, setPhases] = useState([])
  const [allProgress, setAllProgress] = useState({})
  const [loading, setLoading] = useState(true)
  const [selectedTrack, setSelectedTrack] = useState(null)
  const [showAdd, setShowAdd] = useState(false)
  const [newPriority, setNewPriority] = useState('')
  const [newSpecialist, setNewSpecialist] = useState('')
  const [newCustomName, setNewCustomName] = useState('')
  // Rename of a Custom specialist in progress: { [track.id]: typed name }.
  const [renameDrafts, setRenameDrafts] = useState({})
  const [addStatus, setAddStatus] = useState('')
  const [regularEnabled, setRegularEnabled] = useState(false)
  const autoSelectedRef = useRef(false)
  const isPhone = useIsPhone()

  // True while the list on screen is the last-seen snapshot and the quiet refresh
  // has not landed yet: nothing may open a track off snapshot data, because the
  // track view seeds its editable progress from what it is handed at mount.
  const [snapPending, setSnapPending] = useState(false)
  const [pendingOpenId, setPendingOpenId] = useState(null)
  // The save/send count when the list on screen was loaded: Back or a re-open
  // only holds a click for fresh data if something was written since.
  const writesAtLoadRef = useRef(-1)
  const snapKey = `regularpriorities:${clientId}:${programId ?? ''}`

  // Re-opened in the same session: draw the last priority list at once, refresh behind it.
  useLayoutEffect(() => {
    const snap = getLastSeen(snapKey)
    if (snap) {
      applyLoaded(snap)
      writesAtLoadRef.current = snap.writes ?? -1
      setSnapPending(snap.writes !== getWriteCount())
      setLoading(false)
    }
    loadData(!!snap)
  }, [clientId])

  // Deep-link from Client Overview: open the requested track once, after the
  // list has loaded. The user can still navigate back to the list afterwards.
  useEffect(() => {
    if (autoSelectedRef.current || loading || snapPending || !initialTrackId) return
    const match = priorityTracks.find(t => t.id === initialTrackId)
    if (match) { autoSelectedRef.current = true; setSelectedTrack(match) }
  }, [loading, initialTrackId, priorityTracks, snapPending])

  // A track clicked while the snapshot was showing opens from the fresh list.
  useEffect(() => {
    if (snapPending || pendingOpenId == null) return
    const fresh = priorityTracks.find(t => t.id === pendingOpenId)
    setPendingOpenId(null)
    if (fresh) setSelectedTrack(fresh)
  }, [snapPending, pendingOpenId, priorityTracks])

  // Applies the raw responses — fresh from loadData, or the last-seen snapshot.
  function applyLoaded({ tracksData, phasesData, map1Progress, perTrack }) {
    setPriorityTracks((tracksData.tracks || []).filter(t => t.track_type !== 'pip'))
    setPhases(phasesData.phases || [])

    // Check if C25 is enabled
    const enabled = (map1Progress.progress || []).some(p => p.status === 'Regular priorities tab enabled')
    setRegularEnabled(enabled)

    if (!perTrack) return
    const progressMap = {}
    ;(tracksData.tracks || []).forEach(track => {
      progressMap[track.id] = {}
      ;(perTrack[track.id]?.progress || []).forEach(p => { progressMap[track.id][p.task_id] = p })
    })
    setAllProgress(progressMap)
  }

  async function loadData(quiet = false) {
    if (quiet !== true) setLoading(true)
    const startWrites = getWriteCount()
    let base = null
    try {
      const [tracksData, phasesData, map1Progress] = await Promise.all([
        callApi('msm_load_priority_tracks', { client_id: clientId }),
        callApi('msm_load_regular_phases', { program_id: programId }),
        callApi('msm_load_client_progress', { client_id: clientId }),
      ])
      base = { tracksData, phasesData, map1Progress }

      // Load progress for all priority tracks
      const perTrack = {}
      await Promise.all((tracksData.tracks || []).map(async track => {
        perTrack[track.id] = await callApi('msm_load_priority_progress', { priority_track_id: track.id })
      }))
      const raw = { ...base, perTrack }
      applyLoaded(raw)
      setLastSeen(snapKey, { ...raw, writes: startWrites })
      writesAtLoadRef.current = startWrites
    } catch (err) {
      console.error(err)
      // A failed quiet refresh keeps the snapshot on screen but never auto-opens
      // a deep-linked track from it. A normal load keeps the list it got, as before.
      if (quiet === true) autoSelectedRef.current = true
      else if (base) applyLoaded({ ...base, perTrack: null })
    }
    finally { setLoading(false); setSnapPending(false) }
  }

  // Re-reads the open priority's track row in place (no skeleton), so dates a step
  // wrote on the server show without leaving the page.
  async function refreshSelectedTrack() {
    if (!selectedTrack) return
    try {
      const data = await callApi('msm_load_priority_tracks', { client_id: clientId })
      const fresh = (data.tracks || []).find(t => t.id === selectedTrack.id)
      if (fresh) {
        setSelectedTrack(fresh)
        setPriorityTracks(prev => prev.map(t => t.id === fresh.id ? fresh : t))
      }
    } catch (err) { console.error(err) }
  }

  async function addPriority() {
    if (!newPriority) { setAddStatus('Select a priority.'); return }
    if (!newSpecialist) { setAddStatus('Select a specialist.'); return }
    const isCustom = newSpecialist === OTHER_SPEC_VALUE
    const customName = newCustomName.trim()
    if (isCustom && !customName) { setAddStatus('Enter the specialist name.'); return }
    try {
      // specialist_name rides along on the custom path purely for the deploy
      // window: the old handler ignores custom/custom_name and would store null,
      // so it gets the already-prefixed name. The new handler ignores this field
      // when custom is true and re-derives the identical value via its sanitizer.
      const payload = isCustom
        ? { client_id: clientId, priority_name: newPriority, track_type: 'regular', custom: true, custom_name: customName, specialist_name: `Custom - ${customName}` }
        : { client_id: clientId, priority_name: newPriority, track_type: 'regular', specialist_name: newSpecialist }
      await callApi('msm_add_priority_track', payload)
      setNewPriority(''); setNewSpecialist(''); setNewCustomName(''); setShowAdd(false); setAddStatus('')
      loadData()
    } catch (err) { setAddStatus(err.message) }
  }

  // Rename the typed name of a Custom specialist (admin-only, like Add). The
  // backend owns the "Custom - " prefix.
  const isCustomSpec = (track) => String(track.specialist_name || '').startsWith('Custom - ')
  const clearRename = (id) => setRenameDrafts(p => { const n = { ...p }; delete n[id]; return n })
  async function saveRename(track) {
    const draft = renameDrafts[track.id]
    if (draft === undefined) return
    const next = draft.replace(/\s+/g, ' ').trim()
    if (!next || `Custom - ${next}` === track.specialist_name) { clearRename(track.id); return }
    try {
      const res = await callApi('msm_rename_custom_priority_specialist', { track_id: track.id, custom_name: next })
      setPriorityTracks(p => p.map(t => t.id === track.id ? { ...t, specialist_name: res.specialist_name } : t))
      clearRename(track.id)
    } catch (err) {
      console.error(err)
      alert('Rename failed: ' + (err?.message || 'unknown error'))
    }
  }

  function getTrackState(track) {
    const prog = allProgress[track.id] || {}
    const allTasks = phases.flatMap(p => p.program_client_tasks || []).filter(t => t.status_options !== 'auto')
    if (allTasks.length === 0) return 'not started'
    if (allTasks.every(t => prog[t.id]?.status)) return 'completed'
    if (allTasks.some(t => prog[t.id]?.status)) return 'in progress'
    return 'not started'
  }

  const sectionStyle = cardBox
  const inputStyle = formInput
  const statePillHex = { 'not started': null, 'in progress': '#0095ff', 'completed': '#1b9254' }

  // A priority's title (the Custom rename edits it in place). `extra` styles it
  // for the phone card; the desktop row passes nothing.
  function renderTitle(track, extra) {
    return renameDrafts[track.id] !== undefined ? (
      // Inline in the title text: the input wears the title's own font
      // and grows with what is typed, so only an underline shows it.
      <div onClick={e => e.stopPropagation()} style={{ fontSize: '15px', fontWeight: '600', color: 'var(--vfo-ink)', marginBottom: '4px', ...extra }}>
        {track.priority_name} (Custom - <input
          autoFocus
          value={renameDrafts[track.id]}
          onChange={e => setRenameDrafts(p => ({ ...p, [track.id]: e.target.value }))}
          onBlur={() => saveRename(track)}
          onKeyDown={e => {
            if (e.key === 'Enter') { e.preventDefault(); e.target.blur() }
            if (e.key === 'Escape') { e.preventDefault(); clearRename(track.id) }
          }}
          maxLength={80}
          style={{ font: 'inherit', color: 'inherit', background: 'transparent', border: 'none', borderBottom: '1.5px solid #0095ff', outline: 'none', padding: 0, margin: 0, width: `${Math.max(renameDrafts[track.id].length, 3) + 1}ch`, maxWidth: '100%' }}
        />)
      </div>
    ) : (
      <div style={{ fontSize: '15px', fontWeight: '600', color: 'var(--vfo-ink)', marginBottom: '4px', ...extra }}>
        {track.priority_name}{track.specialist_name ? ` (${track.specialist_name})` : ''}
        {!readOnly && isCustomSpec(track) && (
          <span onClick={e => { e.stopPropagation(); setRenameDrafts(p => ({ ...p, [track.id]: track.specialist_name.replace(/^Custom - /, '') })) }}
            title="Edit the typed name" style={{ fontSize: '11px', fontWeight: 500, color: '#0095ff', cursor: 'pointer', marginLeft: '8px' }}>Edit</span>
        )}
      </div>
    )
  }

  // Known-value substitutions for the email previews (see StepEmailsChip).
  // Reactive to the selected client; empty values are omitted so those tokens
  // keep rendering as bracketed chips.
  const emailCtx = (() => {
    const ctx = {}
    const full = client ? `${client.first_name || ''} ${client.last_name || ''}`.trim() : ''
    if (full) { ctx['Client Name'] = full; ctx['Client First'] = full.split(/\s+/)[0] }
    const pf = client?.assigned_pf ? String(client.assigned_pf).trim() : ''
    if (pf) ctx['PF Name'] = pf
    return ctx
  })()

  if (loading) return <TaxPlanListSkeleton titleWidth={170} action={!readOnly} />


  // Clicked while the list was still refreshing: go to the page at once and show
  // its skeleton; it opens with the fresh data the moment that lands.
  if (pendingOpenId != null) {
    return (
      <div>
        <BackLink onClick={() => setPendingOpenId(null)}>Back to Priorities</BackLink>
        <RegularPriorityTrackSkeleton readOnly={readOnly} />
      </div>
    )
  }

  if (selectedTrack) {
    return (
      <PriorityTrackView
        track={selectedTrack}
        phases={phases}
        progress={allProgress[selectedTrack.id] || {}}
        specialists={specialists}
        onBack={() => { setSelectedTrack(null); setSnapPending(getWriteCount() !== writesAtLoadRef.current); loadData(true) }}
        onProgressChange={(taskId, p) => setAllProgress(prev => ({ ...prev, [selectedTrack.id]: { ...prev[selectedTrack.id], [taskId]: p } }))}
        readOnly={readOnly}
        memberNotes={memberNotes}
        memberCanAdd={memberCanAdd}
        onTrackUpdate={loadData}
        onTrackRefresh={refreshSelectedTrack}
        notes={notes}
        onNotesChange={onNotesChange}
        clientId={clientId}
        emailCtx={emailCtx}
        initialNoteId={initialNoteId}
      />
    )
  }

  return (
    <div>
      {!regularEnabled && <PrioritiesNotStarted name="Regular Priorities" />}

      {regularEnabled && (
        <>
          <ListHeader
            title="Regular Priorities"
            count={priorityTracks.length}
            action={!readOnly && <button onClick={() => setShowAdd(!showAdd)} style={btnPrimary}>+ Add Priority</button>}
          />


          {showAdd && (
            <ProfileCard icon="clipboard" title="Add Regular Priority" style={{ marginBottom: '20px' }}>
              <select value={newPriority} onChange={e => setNewPriority(e.target.value)} style={{ ...inputStyle, background: 'var(--vfo-card)', marginBottom: '12px' }}>
                <option value="">-- Select Priority --</option>
                {REGULAR_PRIORITIES.map(p => <option key={p} value={p}>{p}</option>)}
              </select>
              <select value={newSpecialist} onChange={e => setNewSpecialist(e.target.value)} style={{ ...inputStyle, background: 'var(--vfo-card)', marginBottom: '12px' }}>
                <option value="">-- Select Specialist --</option>
                {specialists.map(s => <option key={s.id} value={s.name}>{s.name}</option>)}
                <option value={OTHER_SPEC_VALUE}>Custom</option>
              </select>
              {newSpecialist === OTHER_SPEC_VALUE && (
                <input value={newCustomName} onChange={e => setNewCustomName(e.target.value)} maxLength={80} placeholder={'Name — saved as "Custom - Name"'} style={{ ...inputStyle, background: 'var(--vfo-card)', marginBottom: '12px' }} />
              )}
              <div style={{ display: 'flex', gap: '8px' }}>
                <button onClick={addPriority} style={btnPrimary}>Add</button>
                <button onClick={() => setShowAdd(false)} style={{ padding: '8px 20px', borderRadius: '8px', border: '1px solid var(--vfo-border-mid)', background: 'transparent', color: 'var(--vfo-muted)', fontSize: '13px', cursor: 'pointer' }}>Cancel</button>
              </div>
              {addStatus && <p style={{ color: '#d93025', fontWeight: 500, fontSize: '13px', marginTop: '8px' }}>{addStatus}</p>}
            </ProfileCard>
          )}

          {priorityTracks.length === 0 && !showAdd && (
            <TrackEmpty>No priorities added yet.</TrackEmpty>
          )}

          {priorityTracks.map(track => {
            const state = getTrackState(track)
            // Phone: title with the one state tag, the date under it, a chevron instead
            // of "View".
            if (isPhone) return (
              <div key={track.id} onClick={() => snapPending ? setPendingOpenId(track.id) : setSelectedTrack(track)}
                style={{ background: 'var(--vfo-card)', border: '1px solid var(--vfo-border-soft)', borderRadius: '14px', boxShadow: 'var(--vfo-shadow-card)', padding: '12px 14px', marginBottom: '10px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                    {renderTitle(track, { marginBottom: 0, lineHeight: 1.3, minWidth: 0 })}
                    <span style={{ ...statusPillStyle(track.status === 'stopped' ? '#e74c3c' : statePillHex[state]), textTransform: 'capitalize' }}>{track.status === 'stopped' ? 'Stopped' : state}</span>
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--vfo-muted)', marginTop: '3px' }}>{formatDate(track.created_at)}</div>
                </div>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--vfo-faint)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0 }}><polyline points="9 6 15 12 9 18" /></svg>
              </div>
            )
            return (
              <div key={track.id} onClick={() => snapPending ? setPendingOpenId(track.id) : setSelectedTrack(track)}
                style={{ ...sectionStyle, cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                onMouseEnter={e => e.currentTarget.style.background = 'var(--vfo-tint)'}
                onMouseLeave={e => e.currentTarget.style.background = 'var(--vfo-card)'}>
                <div>
                  {renderTitle(track)}
                  <div style={{ fontSize: '12px', color: 'var(--vfo-muted)' }}>{formatDate(track.created_at)}</div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <span style={{ ...statusPillStyle(track.status === 'stopped' ? '#e74c3c' : statePillHex[state]), textTransform: 'capitalize' }}>{track.status === 'stopped' ? 'Stopped' : state}</span>
                  <span style={{ color: '#0095ff', fontWeight: 500, fontSize: '13px' }}>View →</span>
                </div>
              </div>
            )
          })}
        </>
      )}
    </div>
  )
}

export default RegularPrioritiesTab