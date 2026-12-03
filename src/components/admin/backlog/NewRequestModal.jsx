import { useState } from 'react'
import { btnPrimary, btnSecondary, btnState } from '../../shared/buttonStyles'
import Modal, { errorText, fieldLabel, inputStyle } from '../../shared/Modal'
import { PORTAL_DEPARTMENTS } from './portalDepartments'
import AlsoTellPicker, { DepartmentSelect, Req } from './AlsoTellPicker'

const SCORES = [1, 2, 3, 4, 5]
const MAX_TEXT = 4000
const MAX_TITLE = 140
const TITLE_WARN = 120

// + New request, and Edit on a request (the requester's own while pending, or
// any request for a superadmin). Name and date come from the session server-side.
// Required fields carry a red * (Jake 2026-12-03): title, description,
// department, urgency, importance; then the optional Also tell. The requester's
// "Assign to" pick went the same day: the form never sends it, so a pick saved
// before stays. Also tell (Jake 2026-12-03): other admins to bell when it is done; whoever can
// edit the request can change it. `requesterId` is left out of the list.
export default function NewRequestModal({ initial, people, requesterId, onSave, onClose }) {
  const editing = !!initial
  const [title, setTitle] = useState(initial?.title || '')
  // One department (Jake 2026-12-03); an older request with several keeps the first.
  const [departments, setDepartments] = useState((initial?.departments || []).slice(0, 1))
  const [urgency, setUrgency] = useState(initial?.urgency ?? '')
  const [importance, setImportance] = useState(initial?.importance ?? '')
  const [text, setText] = useState(initial?.request_text || '')
  const [alsoTell, setAlsoTell] = useState(initial?.notify_admin_ids || [])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const trimmed = text.trim()
  const titleTrim = title.replace(/\s+/g, ' ').trim()
  const missing = [
    !titleTrim && 'a title',
    !trimmed && 'a description',
    departments.length === 0 && 'a department',
    urgency === '' && 'urgency',
    importance === '' && 'importance',
  ].filter(Boolean)
  const canSave = missing.length === 0 && trimmed.length <= MAX_TEXT && titleTrim.length <= MAX_TITLE && !saving

  const save = async () => {
    if (!canSave) return
    setSaving(true); setError('')
    try {
      const ordered = PORTAL_DEPARTMENTS.map((d) => d.name).filter((n) => departments.includes(n))
      await onSave({
        title: titleTrim,
        departments: ordered,
        urgency: Number(urgency),
        importance: Number(importance),
        request_text: trimmed,
        notify_admin_ids: alsoTell,
      })
    } catch (e) {
      setError(e.message || 'Could not save the request')
      setSaving(false)
    }
  }

  return (
    <Modal title={editing ? 'Edit request' : 'New portal request'} onClose={onClose} width={560}
      footer={(
        <>
          <button style={btnSecondary} onClick={onClose}>Cancel</button>
          <button style={btnState(btnPrimary, !canSave)} disabled={!canSave} onClick={save}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Submit request'}</button>
        </>
      )}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div>
          <label style={fieldLabel} htmlFor="backlog-title">Title<Req /></label>
          <input id="backlog-title" type="text" autoComplete="off" maxLength={MAX_TITLE} value={title} onChange={(e) => setTitle(e.target.value)}
            placeholder="A short name for the change" style={{ ...inputStyle, fontSize: '15px', fontWeight: 700 }} />
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', fontSize: '11.5px', marginTop: '4px' }}>
            <span style={{ color: 'var(--vfo-faint)' }}>A short name for the change. Put the details in the description.</span>
            <span style={{ flexShrink: 0, fontWeight: title.length >= TITLE_WARN ? 700 : 400, color: title.length >= MAX_TITLE ? '#e74c3c' : title.length >= TITLE_WARN ? '#c98a14' : 'var(--vfo-faint)' }}>{title.length} / {MAX_TITLE}</span>
          </div>
        </div>

        <div>
          <label style={fieldLabel} htmlFor="backlog-request-text">Description<Req /></label>
          <textarea id="backlog-request-text" value={text} onChange={(e) => setText(e.target.value)} rows={6}
            placeholder="What should change in the portal, and where?" style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.5 }} />
          <div style={{ fontSize: '11.5px', color: trimmed.length > MAX_TEXT ? '#e74c3c' : 'var(--vfo-faint)', textAlign: 'right', marginTop: '4px' }}>{trimmed.length} / {MAX_TEXT}</div>
        </div>

        <DepartmentSelect value={departments} onChange={setDepartments} initial={initial?.departments} />

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
          <ScoreSelect label="Urgency" value={urgency} onChange={setUrgency} />
          <ScoreSelect label="Importance" value={importance} onChange={setImportance} />
        </div>

        <AlsoTellPicker people={people} value={alsoTell} onChange={setAlsoTell} exclude={requesterId}
          hint="They get a bell with you when it is done, so they can pass it on." />

        {missing.length > 0 && <div style={{ fontSize: '12px', color: 'var(--vfo-faint)' }}>Still needed: {missing.join(', ')}.</div>}
        {error && <div style={errorText}>{error}</div>}
      </div>
    </Modal>
  )
}

function ScoreSelect({ label, value, onChange }) {
  const id = `backlog-${label.toLowerCase()}`
  return (
    <div>
      <label style={fieldLabel} htmlFor={id}>{label}<Req /></label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))} style={inputStyle}>
        <option value="">Pick 1–5</option>
        {SCORES.map((n) => <option key={n} value={n}>{n}{n === 1 ? ' = Low' : n === 5 ? ' = High' : ''}</option>)}
      </select>
      <div style={{ fontSize: '11.5px', color: 'var(--vfo-faint)', marginTop: '4px' }}>1 = Low … 5 = High</div>
    </div>
  )
}
