import { StepRow, SubStepRow } from '../shared/TrackKit'
import StepDate from '../shared/StepDate'
import { useIsPhone } from '../../lib/useMediaQuery'
import { meetingQuestionLabel, meetingWanted, prelimOutcome, PRELIM_MEETING_REQUESTED, PRELIM_OUTCOME_LABEL, PRELIM_REQUEST_NO_MEETING, PRELIM_SEND_DEPOSIT } from './onboardingOrder'

// Stage 1's preliminary meeting on Advisor and Accountant Onboarding (Jake
// 2026-12-01): a "Preliminary Meeting" heading over one tinted box of sub-steps,
// laid out like a tax step's automated rows - the question "Would the
// <advisor|accountant> like a preliminary meeting?", then on a requested meeting
// Meeting Reminder Setup (Advisor Onboarding only, passed in as `reminder`) and
// the Preliminary Onboarding Meeting outcome. Skip needs nothing more. Both answers and the outcome are one column, prelim_meeting_status, saved
// through the pipeline's save_*_prelim_meeting (onboardingOrder.js explains it).
//
// reminder (advisor only): { done, date, emails, control, cascade }
const LEGACY_PRELIM_STATUS = 'Completed'
const PRELIM_NO_DEPOSIT = 'Completed - No Deposit'

export default function PrelimMeetingSteps({ pipeline, ob, tier1, saving, depositSent, lockFor, selectStyle, onSave, reminder }) {
  const isPhone = useIsPhone()
  const who = pipeline === 'advisor' ? 'advisor' : 'accountant'
  const Who = who.charAt(0).toUpperCase() + who.slice(1)
  const prelim = ob.prelim_meeting_status
  const wanted = meetingWanted(prelim)
  const outcome = prelimOutcome(prelim)
  const outcomeValue = outcome === LEGACY_PRELIM_STATUS ? PRELIM_NO_DEPOSIT : (outcome || '')
  const questionLock = !wanted ? lockFor('meeting_q') : null
  const reminderLock = reminder && !reminder.done ? lockFor('reminder') : null
  const outcomeLock = !outcome ? lockFor('prelim') : null
  const blocked = saving || depositSent
  const blockedTitle = depositSent ? 'A deposit link has already been sent' : undefined

  function answer(value) {
    if (!value) return
    const next = value === 'yes' ? PRELIM_MEETING_REQUESTED : PRELIM_REQUEST_NO_MEETING
    if (value === wanted) return
    // Skipping a meeting that already has an outcome replaces that outcome.
    if (value === 'no' && outcome && !window.confirm(`This replaces the recorded meeting outcome (${outcome}). Continue?`)) return
    onSave(next)
  }

  const lockNote = (hint) => (
    <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><LockedIcon /><span style={lockedHintStyle}>{hint}</span></span>
  )

  // The heading is done once the meeting part is settled: skipped, or held with an outcome.
  const headingDone = wanted === 'no' || (!!outcome && outcome !== 'No Show')
  const headingDate = headingDone || outcome === 'No Show' ? ob.prelim_meeting_status_at : ''
  return (
    <>
      <StepRow done={headingDone || outcome === 'No Show'} dotColor={outcome === 'No Show' ? '#e74c3c' : undefined} name="Preliminary Meeting" style={{ borderBottom: 'none' }} date={<StepDate value={headingDate} readOnly />} />
      <div style={{ margin: isPhone ? '0 0 8px' : '0 0 8px 18px', padding: isPhone ? '8px 10px' : '8px 14px', background: 'var(--vfo-tint)', borderRadius: '8px', border: '1px solid var(--vfo-border-chip)' }}>
        <SubStepRow last={wanted !== 'yes'} done={!!wanted} name={meetingQuestionLabel(pipeline)} date={<StepDate value={wanted ? ob.prelim_meeting_status_at : ''} readOnly />}>
          {questionLock ? lockNote(questionLock) : (
            <select value={wanted || ''} onChange={e => answer(e.target.value)} disabled={blocked} title={blockedTitle} style={{ ...selectStyle, color: 'var(--vfo-ink)' }}>
              <option value="">-- Select --</option>
              <option value="yes">Meeting requested by the {who}</option>
              <option value="no">{Who} requested to skip this meeting</option>
            </select>
          )}
        </SubStepRow>
        {wanted === 'yes' && reminder && (
          <>
            <SubStepRow done={reminder.done} name="Meeting Reminder Setup" emails={reminder.emails} date={<StepDate value={reminder.done ? reminder.date : ''} readOnly />}>
              {reminderLock ? lockNote(reminderLock) : reminder.control}
            </SubStepRow>
            {reminder.cascade}
          </>
        )}
        {wanted === 'yes' && (
          <SubStepRow last done={!!outcome} dotColor={outcome === 'No Show' ? '#e74c3c' : undefined} name={PRELIM_OUTCOME_LABEL} date={<StepDate value={outcome ? ob.prelim_meeting_status_at : ''} readOnly />}>
            {outcomeLock ? lockNote(outcomeLock) : (
              <select value={outcomeValue} onChange={e => e.target.value && onSave(e.target.value)} disabled={blocked} title={blockedTitle} style={{ ...selectStyle, color: 'var(--vfo-ink)' }}>
                <option value="">-- Select --</option>
                {(!tier1 || outcome === PRELIM_SEND_DEPOSIT) && <option value={PRELIM_SEND_DEPOSIT}>{PRELIM_SEND_DEPOSIT}</option>}
                <option value={PRELIM_NO_DEPOSIT}>{tier1 ? 'Completed' : PRELIM_NO_DEPOSIT}</option>
                <option value="No Show">No Show</option>
              </select>
            )}
          </SubStepRow>
        )}
      </div>
    </>
  )
}

function LockedIcon({ size = 13 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true" style={{ opacity: 0.75, flexShrink: 0 }}>
      <circle cx="8" cy="8" r="6.5" stroke="#e74c3c" strokeWidth="1.6" fill="none" />
      <line x1="3.9" y1="12.1" x2="12.1" y2="3.9" stroke="#e74c3c" strokeWidth="1.6" />
    </svg>
  )
}

const lockedHintStyle = { fontSize: '11px', color: 'var(--vfo-muted)', fontWeight: 500 }
