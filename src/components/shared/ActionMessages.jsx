// The bar after an action (HOUSE_STYLE §1 "After an action", Jake 2026-12-15): red when
// refused, green when done, stuck under the portal header so it is seen from far down
// the page, each with an × to close it. Pair the green one with useTimedMessage
// (src/lib/flash.js) so it goes by itself after 5 seconds. The look is Portal Backlog's.

const BAR = { display: 'flex', justifyContent: 'space-between', gap: '10px', padding: '10px 14px', borderRadius: '10px', marginBottom: '12px', fontSize: '13px', fontWeight: 600 }
const CLOSE = { background: 'transparent', border: 'none', color: 'inherit', cursor: 'pointer', fontSize: '16px', lineHeight: 1 }

export default function ActionMessages({ error, onCloseError, success, onCloseSuccess }) {
  if (!error && !success) return null
  return (
    <div style={{ position: 'sticky', top: '66px', zIndex: 50 }}>
      {error && (
        <div role="alert" style={{ ...BAR, background: 'linear-gradient(rgba(231,76,60,0.08), rgba(231,76,60,0.08)), var(--vfo-card)', border: '1px solid rgba(231,76,60,0.3)', color: '#c0392b' }}>
          <span>{error}</span>
          <button type="button" onClick={onCloseError} aria-label="Dismiss" style={CLOSE}>×</button>
        </div>
      )}
      {success && (
        <div role="status" style={{ ...BAR, background: 'linear-gradient(rgba(27,146,84,0.10), rgba(27,146,84,0.10)), var(--vfo-card)', border: '1px solid rgba(27,146,84,0.3)', color: 'var(--vfo-success-text)' }}>
          <span>{success}</span>
          <button type="button" onClick={onCloseSuccess} aria-label="Dismiss" style={CLOSE}>×</button>
        </div>
      )}
    </div>
  )
}
