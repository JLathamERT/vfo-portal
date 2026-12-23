import { useState, useLayoutEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { callApi, loadCachedAction, getLastSeen, setLastSeen } from '../../../lib/api'
import { PhaseNotesButton, PhaseNotesPanel, useOpenLinkedNote } from '../../shared/PhaseNotes'
import { PFTTrackSkeleton } from '../../shared/Skeleton'
import { PhaseCard, StepRow, stepSelect, TrackHero } from '../../shared/TrackKit'
import StepDate from '../../shared/StepDate'
import { readable } from '../../shared/readableColor'
import { TAILORED_PROGRAM } from '../../shared/accountantPrograms'
import PostMeetingDecision, { AWAITING, DECISION_STEP_NAME, decisionStatusColors, StatusPill } from './PostMeetingDecision'
import ResendEmailButton, { useResendOptions } from '../../shared/ResendEmailButton'

// Tailored Route for Accountants (2026-11-12): two steps. The Tailored meeting
// (Completed / No show, recorded only), then the Post Meeting Decision Email
// (./PostMeetingDecision, which Partnership Fast Track's decision step shares
// since 2026-12-01). The engagement row is pft_engagement with track='tailored_route'.

const PFT_PIPELINE = 'PARTNERSHIP_FAST_TRACK'
const MEETING_TASK = 'Tailored meeting'
const DECISION_TASK = DECISION_STEP_NAME
const NOTES_TAB = 'Tailored'

const statusColors = { Completed: '#1b9254', 'No show': '#e74c3c', ...decisionStatusColors }
const inputStyle = stepSelect

// Step 1: Completed / No show, recorded only (Jake, 2026-11-12).
function MeetingStep({ task, p, readOnly, saving, onSelect, onDate }) {
  const isDone = !!p.status
  const statusColor = statusColors[p.status] || 'var(--vfo-muted)'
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

export default function TailoredRouteTrack({ clientId, programId, client, readOnly = false, memberNotes = false, memberCanAdd = false, notes = [], onNotesChange, initialNoteId = null }) {
  const navigate = useNavigate()
  const [phases, setPhases] = useState([])
  const [progress, setProgress] = useState({})
  const [engagement, setEngagement] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState({})
  const [expanded, setExpanded] = useState({})

  // Re-send client emails (2026-12-22, utils/client-email-resend.ts on the backend):
  // admins only. A member's view is readOnly, and a tax planner or a mirrored member
  // never gets this tracker (ClientDetail). The case is the pft_engagement row; the
  // server says which emails can be re-sent now.
  const engRow = engagement?.engagement || null
  const resendOpts = useResendOptions({
    scope: 'pft', scopeId: clientId, enabled: !readOnly,
    refreshKey: [
      engRow?.id, engRow?.decision_email_sent_at, engRow?.decision_response, engRow?.decision_question_open_at,
      Array.isArray(engRow?.decision_questions) ? engRow.decision_questions.length : 0,
    ].join('|'),
  })
  const resendButton = (emailKey) => {
    const option = resendOpts.byKey(emailKey)
    return option ? <ResendEmailButton option={option} resend={resendOpts.resend} onDone={async () => { await reloadEngagement(); resendOpts.reload() }} /> : null
  }

  const snapKey = `tratrack:${clientId}:${programId ?? ''}`

  useLayoutEffect(() => {
    const snap = getLastSeen(snapKey)
    if (snap) {
      applyTrack(snap.trackData, snap.progressData, snap.engData)
      setLoading(false)
    }
    loadTrack(!!snap)
  }, [clientId])

  async function loadTrack(quiet = false) {
    if (quiet !== true) setLoading(true)
    try {
      const [trackData, progressData, engData] = await Promise.all([
        loadCachedAction('msm_load_client_track', { program_id: programId, track_type: 'tailored_route' }),
        callApi('msm_load_client_progress', { client_id: clientId }),
        callApi('pft_load_engagement', { client_id: clientId }),
      ])
      applyTrack(trackData, progressData, engData)
      setLastSeen(snapKey, { trackData, progressData, engData })
    } catch (err) { console.error(err) }
    finally { setLoading(false) }
  }

  function applyTrack(trackData, progressData, engData) {
    const loadedPhases = trackData.phases || []
    setPhases(loadedPhases)
    const prog = {}
    ;(progressData.progress || []).forEach(p => { prog[p.task_id] = p })
    setProgress(prog)
    setEngagement(engData || null)
    // Open every phase that still has a step to do, plus the decision phase while
    // the accountant's answer (or a question) is outstanding.
    const eng = engData?.engagement || null
    const expandState = {}
    loadedPhases.forEach(phase => {
      const tasks = phase.program_client_tasks || []
      const allDone = tasks.every(t => prog[t.id]?.status)
      const waiting = tasks.some(t => t.name === DECISION_TASK) && eng?.decision_email_sent_at && !eng.decision_response
      expandState[phase.id] = !allDone || !!waiting
    })
    setExpanded(expandState)
  }

  async function reloadEngagement() {
    try { const engData = await callApi('pft_load_engagement', { client_id: clientId }); setEngagement(engData || null) } catch (err) { console.error(err) }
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

  async function handleDecisionSend(task, options, message) {
    await callApi('automation_TRA_decisionemail', { client_id: clientId, task_id: task.id, options, message })
    const today = new Date().toISOString().split('T')[0]
    setProgress(prev => ({ ...prev, [task.id]: { ...prev[task.id], task_id: task.id, status: AWAITING, completed_date: today } }))
    await reloadEngagement()
  }

  async function handleReply(reply) {
    await callApi('automation_TRA_questionreply', { client_id: clientId, reply })
    await reloadEngagement()
  }

  function applyStallAck(stall, ackAt) {
    setEngagement(prev => prev?.engagement ? { ...prev, engagement: { ...prev.engagement, [`${stall}_pf_ack_at`]: ackAt } } : prev)
  }

  function openOnboarding(id) {
    sessionStorage.setItem('accountantOnboardingOpenId', String(id))
    navigate('/admin?tab=accountants&section=accountant_onboarding')
  }

  useOpenLinkedNote(initialNoteId, notes, !loading && phases.length ? phases : null, (note) => {
    if (note.tab_name !== NOTES_TAB) return null
    const phase = phases.find(ph => ph.name === note.phase_name)
    return phase ? [phase.id, `notes_${phase.id}`] : null
  }, setExpanded)

  if (loading) return <PFTTrackSkeleton phases={[1, 1]} readOnly={readOnly} />

  const eng = engagement?.engagement || null
  const onboarding = engagement?.onboarding || null

  // A step counts as done once it has a status; the decision step's "awaiting"
  // status is the email being out, not the accountant's answer.
  const isTaskDone = (t) => {
    const s = progress[t.id]?.status
    return !!s && s !== AWAITING
  }
  const phaseState = (phase) => {
    const tasks = phase.program_client_tasks || []
    if (tasks.length && tasks.every(isTaskDone)) return 'done'
    if (tasks.some(t => progress[t.id]?.status)) return 'active'
    return 'pending'
  }
  const heroSteps = phases.map(phase => ({ id: phase.id, label: phase.name, state: phaseState(phase) }))
  const allTasks = phases.flatMap(p => p.program_client_tasks || [])

  function renderTask(task) {
    const p = progress[task.id] || {}
    if (task.name === DECISION_TASK) {
      return (
        <PostMeetingDecision key={task.id} task={task} p={p} readOnly={readOnly} client={client} eng={eng} onboarding={onboarding}
          onSend={(options, message) => handleDecisionSend(task, options, message)} onAck={applyStallAck} onReply={handleReply} onOpenOnboarding={openOnboarding} resendButton={resendButton} />
      )
    }
    return <MeetingStep key={task.id} task={task} p={p} readOnly={readOnly} saving={!!saving[task.id]} onSelect={(v) => saveTask(task.id, v, p.completed_date)} onDate={(d) => saveTask(task.id, p.status, d)} />
  }

  return (
    <div className="vfo-track">
      <TrackHero
        eyebrow={TAILORED_PROGRAM}
        title="Engagement Process"
        completed={allTasks.filter(isTaskDone).length}
        total={allTasks.length}
        steps={heroSteps}
      />
      {phases.map((phase, i) => {
        const state = phaseState(phase)
        const isExpanded = expanded[phase.id]
        const tasks = phase.program_client_tasks || []
        const doneTasks = tasks.filter(isTaskDone).length
        return (
          <PhaseCard
            key={phase.id}
            number={i + 1}
            state={state}
            name={phase.name}
            done={doneTasks}
            total={tasks.length}
            open={isExpanded}
            onToggle={() => setExpanded(p => ({ ...p, [phase.id]: !p[phase.id] }))}
            notes={(!readOnly || memberNotes) && <PhaseNotesButton count={(notes || []).filter(n => n.phase_name === phase.name && n.tab_name === NOTES_TAB).length} isOpen={expanded[`notes_${phase.id}`]} onClick={() => setExpanded(p => ({ ...p, [`notes_${phase.id}`]: !p[`notes_${phase.id}`] }))} />}
            notesPanel={(!readOnly || memberNotes) && expanded[`notes_${phase.id}`] && <PhaseNotesPanel memberMode={!!memberNotes} canAdd={!memberNotes || !!memberCanAdd} clientId={clientId} phaseName={phase.name} tabName={NOTES_TAB} programName={TAILORED_PROGRAM} notes={notes} onNotesChange={onNotesChange} />}
          >
            {tasks.map(renderTask)}
          </PhaseCard>
        )
      })}
    </div>
  )
}
