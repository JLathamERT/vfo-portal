import { fieldLabel, inputStyle } from '../../shared/Modal'
import { PORTAL_DEPARTMENTS } from './portalDepartments'

// "Also tell" (Jake 2026-12-03): other admins who get a bell when the request
// or task is done (first in Ready to announce or Live). A dropdown that adds the
// picked person to the list under it, as many as you like; each name has its own
// remove button. `exclude` is the requester or task creator, who hears anyway.
// A saved id no longer among the admins stays listed as "A former admin" so
// saving doesn't drop it silently; the server skips it when it sends.
export default function AlsoTellPicker({ people, value, onChange, exclude, hint, id = 'backlog-also-tell' }) {
  const nameOf = (pid) => people?.[pid] || 'A former admin'
  const byName = (a, b) => nameOf(a).localeCompare(nameOf(b), undefined, { sensitivity: 'base' })
  const available = Object.keys(people || {}).map(Number)
    .filter((pid) => pid !== exclude && !value.includes(pid))
    .sort(byName)
  const picked = [...value].sort(byName)

  return (
    <div>
      <label style={fieldLabel} htmlFor={id}>Also tell</label>
      <select id={id} value="" disabled={available.length === 0}
        onChange={(e) => { if (e.target.value) onChange([...value, Number(e.target.value)]) }}
        style={{ ...inputStyle, maxWidth: '320px' }}>
        <option value="">{available.length ? 'Add someone…' : 'Everyone is on the list'}</option>
        {available.map((pid) => <option key={pid} value={pid}>{nameOf(pid)}</option>)}
      </select>
      {picked.length > 0 && (
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '8px' }}>
          {picked.map((pid) => (
            <span key={pid} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '3px 4px 3px 10px', borderRadius: '8px', border: '1px solid var(--vfo-border-mid)', background: 'var(--vfo-card)', fontSize: '13px', fontWeight: 600, color: 'var(--vfo-ink)' }}>
              {nameOf(pid)}
              <button type="button" onClick={() => onChange(value.filter((x) => x !== pid))}
                aria-label={`Remove ${nameOf(pid)}`} title="Remove"
                style={{ width: '20px', height: '20px', borderRadius: '6px', border: '1px solid var(--vfo-border-strong)', background: 'var(--vfo-card)', color: 'var(--vfo-muted)', fontSize: '13px', lineHeight: 1, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 0, fontFamily: 'Inter, sans-serif' }}>
                ×
              </button>
            </span>
          ))}
        </div>
      )}
      <div style={{ fontSize: '12px', color: 'var(--vfo-faint)', marginTop: '6px', lineHeight: 1.45 }}>
        {hint || 'They get a bell when it is done, so they can pass it on.'}
      </div>
    </div>
  )
}

// A required field's label mark (Jake 2026-12-03): a red asterisk. Optional
// fields carry nothing, never "(optional)".
export function Req() {
  return <span aria-hidden="true" style={{ color: '#e74c3c', marginLeft: '3px' }}>*</span>
}

// One department, from a dropdown, required on a request and a task (Jake
// 2026-12-03; it was several toggle chips, optional on a task). `value` is the
// departments list, so the server's shape is unchanged. A row saved with
// several before then shows them, and saving keeps only the one picked.
export function DepartmentSelect({ value, onChange, initial, id = 'backlog-department' }) {
  const current = value[0] || ''
  const earlier = (initial || []).length > 1 ? initial : null
  return (
    <div>
      <label style={fieldLabel} htmlFor={id}>Department<Req /></label>
      <select id={id} value={current} onChange={(e) => onChange(e.target.value ? [e.target.value] : [])}
        required style={{ ...inputStyle, maxWidth: '320px' }}>
        <option value="">Pick one</option>
        {PORTAL_DEPARTMENTS.map((d) => <option key={d.name} value={d.name}>{d.name}</option>)}
      </select>
      {earlier && (
        <div style={{ fontSize: '12px', color: 'var(--vfo-faint)', marginTop: '6px', lineHeight: 1.45 }}>
          Saved with {earlier.join(', ')}. Saving keeps only the one picked here.
        </div>
      )}
    </div>
  )
}

// "Ana Ruiz, Sam Lee and Jo Park", A to Z; departed admins last.
export function alsoTellText(ids, people) {
  const names = (ids || []).map((id) => people?.[id] || 'a former admin')
    .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }))
  if (names.length <= 1) return names[0] || ''
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}
