import { useEffect, useRef } from 'react'
import { formInput, formLabel } from './ProfileKit'

// A field that holds one MAIN value plus any number of extras (Portal Backlog #18:
// a member's company names and websites). The main box comes first and has no
// remove button; each extra row has a ×; the small "+ Add ..." link adds an empty
// row and puts the cursor in it. Blank rows, repeats and the 15-extra cap are the
// server's job (utils/member-companies.ts), so this only edits the list.
// Used by the member's Edit Profile and the admin Edit Profile so the two match.
export default function MultiValueInput({
  label, main, extras, onMainChange, onExtrasChange, addLabel, noun,
  placeholder, inputStyle = formInput, labelStyle = formLabel,
}) {
  const list = Array.isArray(extras) ? extras : []
  const rowRefs = useRef([])
  const focusNew = useRef(false)

  useEffect(() => {
    if (!focusNew.current) return
    focusNew.current = false
    rowRefs.current[list.length - 1]?.focus()
  }, [list.length])

  function setRow(i, v) { onExtrasChange(list.map((x, j) => (j === i ? v : x))) }
  function removeRow(i) { onExtrasChange(list.filter((_, j) => j !== i)) }
  function addRow() { focusNew.current = true; onExtrasChange([...list, '']) }

  return (
    <div>
      <label style={labelStyle}>{label}</label>
      <input value={main || ''} onChange={e => onMainChange(e.target.value)} placeholder={placeholder} style={inputStyle} />
      {list.map((v, i) => (
        <div key={i} style={{ display: 'flex', gap: '8px', marginTop: '8px', alignItems: 'center' }}>
          <input ref={el => { rowRefs.current[i] = el }} value={v || ''} onChange={e => setRow(i, e.target.value)}
            aria-label={`${label} ${i + 2}`} placeholder={placeholder} style={{ ...inputStyle, flex: 1, minWidth: 0 }} />
          <button type="button" onClick={() => removeRow(i)} aria-label={`Remove ${noun} ${i + 2}`} title={`Remove this ${noun}`}
            style={removeBtn}>×</button>
        </div>
      ))}
      <button type="button" onClick={addRow} style={addLink}>{addLabel}</button>
    </div>
  )
}

const removeBtn = {
  flexShrink: 0, width: '38px', height: '38px', borderRadius: '8px', border: '1px solid var(--vfo-border-mid)',
  background: 'transparent', color: 'var(--vfo-muted)', fontSize: '18px', lineHeight: 1, cursor: 'pointer',
  fontFamily: 'Inter, sans-serif', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0,
}

const addLink = {
  display: 'inline-block', marginTop: '8px', padding: '2px 0', border: 'none', background: 'none',
  color: 'var(--vfo-link)', fontSize: '12.5px', fontWeight: 600, fontFamily: 'Inter, sans-serif', cursor: 'pointer',
}
