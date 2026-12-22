import { useIsPhone } from '../../lib/useMediaQuery'

// A question answered by one round two-way switch, with a line under it saying what the
// picked answer means: "Who runs this case?" on the tax form and on Holistic's
// + Add Client (moved out of TaxIntakeForm 2026-12-21, Jake: the same look on both).
// options: [{ key, title, phoneTitle, body }] - a phone draws the short titles so both fit
// on one line. disabledKeys are greyed out; `note` says why.
const pillStyle = (on, disabled) => ({ padding: '7px 16px', borderRadius: '999px', border: 'none', cursor: disabled ? 'not-allowed' : 'pointer', fontSize: '12.5px', fontWeight: 600, fontFamily: 'Inter, sans-serif',
  background: on ? '#125ecc' : 'transparent', color: on ? '#fff' : disabled ? 'var(--vfo-border-strong)' : 'var(--vfo-ink)', transition: 'background 0.15s, color 0.15s' })

export default function RouteToggle({ question, options, value, onChange, disabledKeys = [], note = null, children }) {
  const isPhone = useIsPhone()
  return (
    <div style={{ marginBottom: '24px' }}>
      <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--vfo-heading)', marginBottom: '10px' }}>{question}</div>
      <div role="radiogroup" aria-label={question} style={{ display: 'inline-flex', border: '1px solid var(--vfo-border-strong)', borderRadius: '999px', padding: '3px', background: 'var(--vfo-card)' }}>
        {options.map(opt => {
          const disabled = disabledKeys.includes(opt.key)
          return (
            <button key={opt.key} type="button" role="radio" aria-checked={value === opt.key} aria-disabled={disabled}
              onClick={() => { if (!disabled) onChange(opt.key) }} style={pillStyle(value === opt.key, disabled)}>
              {isPhone ? opt.phoneTitle : opt.title}
            </button>
          )
        })}
      </div>
      {/* Fixed height so switching an option never shoves what is under it around. */}
      <div style={{ fontSize: '13px', color: 'var(--vfo-muted)', lineHeight: 1.6, marginTop: '10px', maxWidth: '640px', minHeight: '42px' }}>{options.find(o => o.key === value)?.body}</div>
      {note && <div style={{ fontSize: '11.5px', color: 'var(--vfo-muted)', marginTop: '4px' }}>{note}</div>}
      {children}
    </div>
  )
}
