import { useEffect, useRef, useState } from 'react'
import { callApi } from '../../lib/api'
import { formatDate } from '../../lib/dates'
import { useIsPhone } from '../../lib/useMediaQuery'
import { btnPrimary, btnSecondary, btnDanger } from './buttonStyles'
import { formInput, ProfileCard } from './ProfileKit'
import { mirrorInfo, mirroredToYouInfo } from './sharingInfo'

// Portal licensing L5: the CLIENT MIRRORING card on a client (member Profile tab
// and the admin client Profile tab). member_client_connections_load decides what
// renders: nothing while mirrored_clients is off for the client's owner; for the
// owner / an admin, every connection (Remove), the owner's normal partners (one-
// click Connect) and a search for any other active member; for a connected member,
// only "you are connected" + Leave. Every rule is enforced by the handlers - this
// card only draws them.
// The client page loads this with everything else and passes it in as `data` /
// `onData` (Jake 2026-12-10), so the card is drawn in place at once and never
// pushes All Notes down. Without them it looks itself up, as before.
export default function ClientConnectedMembersCard({ clientId, sectionStyle, onLeft, data, onData }) {
  const isPhone = useIsPhone()
  const [ownState, setOwnState] = useState(null)
  const fromPage = typeof onData === 'function'
  const state = fromPage ? data : ownState
  const setState = fromPage ? onData : setOwnState
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)
  const [confirmRemove, setConfirmRemove] = useState(null)
  const [q, setQ] = useState('')
  const [results, setResults] = useState([])
  const [searching, setSearching] = useState(false)
  const searchSeq = useRef(0)

  async function load() {
    try {
      const d = await callApi('member_client_connections_load', { client_id: clientId })
      setState(d?.enabled ? d : { enabled: false })
    } catch (e) {
      console.error(e)
      setState({ enabled: false })
    }
  }

  useEffect(() => { if (!fromPage) load() }, [clientId, fromPage])

  useEffect(() => {
    const term = q.trim()
    if (term.length < 2 || !state?.enabled || state.viewer === 'connected') { setResults([]); return }
    const seq = ++searchSeq.current
    setSearching(true)
    const t = setTimeout(async () => {
      try {
        const d = await callApi('member_connect_candidates', { client_id: clientId, q: term })
        if (seq === searchSeq.current) setResults(d?.members || [])
      } catch (e) {
        if (seq === searchSeq.current) setError(e.message || 'Search failed.')
      }
      if (seq === searchSeq.current) setSearching(false)
    }, 300)
    return () => clearTimeout(t)
  }, [q, clientId, state?.enabled, state?.viewer])

  async function connect(memberNumber) {
    setBusy(`add:${memberNumber}`); setError(null)
    try {
      const d = await callApi('member_client_connection_add', { client_id: clientId, member_number: memberNumber })
      if (d?.ok) { setQ(''); setResults([]); await load() }
      else setError(d?.error || 'Could not mirror to that member.')
    } catch (e) {
      setError(e.message || 'Could not mirror to that member.')
    }
    setBusy(null)
  }

  async function remove(memberNumber, leaving) {
    setBusy(`remove:${memberNumber}`); setError(null)
    try {
      const d = await callApi('member_client_connection_remove', { client_id: clientId, member_number: memberNumber })
      if (d?.ok) {
        setConfirmRemove(null)
        if (leaving) onLeft?.()
        else await load()
      } else setError(d?.error || 'Could not stop mirroring.')
    } catch (e) {
      setError(e.message || 'Could not stop mirroring.')
    }
    setBusy(null)
  }

  if (!state?.enabled) return null

  // The house button set (shared/buttonStyles.js, 2026-11-11).
  const primaryBtn = btnPrimary
  const ghostBtn = btnSecondary
  const dangerBtn = btnDanger
  const row = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', padding: '10px 0', borderBottom: '1px solid var(--vfo-border-soft)' }
  const muted = { fontSize: '12px', color: 'var(--vfo-muted)' }
  const chip = (oneOff) => ({ fontSize: '11px', padding: '2px 9px', borderRadius: '999px', fontWeight: 600, background: oneOff ? 'rgba(18,94,204,0.08)' : 'rgba(27,146,84,0.1)', color: oneOff ? 'var(--vfo-accent-text)' : 'var(--vfo-success-text)', marginLeft: '8px' })

  const removeControls = (c, leaving) => confirmRemove === c.member_number ? (
    <span style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
      <span style={muted}>{leaving ? 'Stop seeing this client?' : 'Stop mirroring?'}</span>
      <button style={dangerBtn} disabled={!!busy} onClick={() => remove(c.member_number, leaving)}>{busy === `remove:${c.member_number}` ? 'Removing…' : 'Yes'}</button>
      <button style={ghostBtn} disabled={!!busy} onClick={() => setConfirmRemove(null)}>No</button>
    </span>
  ) : (
    <button style={dangerBtn} disabled={!!busy} onClick={() => setConfirmRemove(c.member_number)}>{leaving ? 'Leave' : 'Stop mirroring'}</button>
  )

  // Phone (2026-10-28): the name + its chip on one line, the grey "Mirrored …"
  // line under it with a small round stop button at its right; the
  // "Stop mirroring? Yes / No" confirm drops to its own line under the row.
  // While the confirm is open the stop button keeps its place unseen, so
  // nothing around it moves (Jake, 2026-10-29).
  const stopIcon = (c, leaving) => {
    const open = confirmRemove === c.member_number
    return (
      <button style={{ width: '30px', height: '30px', borderRadius: '50%', border: '1px solid rgba(231,76,60,0.35)', background: 'transparent', color: '#e74c3c', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0, padding: 0, visibility: open ? 'hidden' : 'visible' }}
        disabled={!!busy || open} onClick={() => setConfirmRemove(c.member_number)} title={leaving ? 'Leave' : 'Stop mirroring'} aria-label={leaving ? 'Leave' : 'Stop mirroring'}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
    )
  }
  const phoneConfirm = (c, leaving) => confirmRemove === c.member_number && (
    <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '8px' }}>{removeControls(c, leaving)}</div>
  )

  if (state.viewer === 'connected') {
    const mine = state.connections?.[0]
    if (isPhone) return (
      <ProfileCard icon="link" title="Client Mirroring" info={mirroredToYouInfo}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
          <span style={{ fontSize: '13px', color: 'var(--vfo-ink)', lineHeight: 1.5 }}>
            {state.owner?.name || 'This client\'s member'} has mirrored this client to you{mine?.connected_at ? ` since ${formatDate(mine.connected_at)}` : ''}. You can view this client's case, but not change it.
          </span>
          {mine && stopIcon(mine, true)}
        </div>
        {mine && phoneConfirm(mine, true)}
        {error && <p style={{ fontSize: '13px', marginTop: '12px', marginBottom: 0, color: '#d93025' }}>{error}</p>}
      </ProfileCard>
    )
    return (
      <ProfileCard icon="link" title="Client Mirroring" info={mirroredToYouInfo}>
        <div style={row}>
          <span style={{ fontSize: '13px', color: 'var(--vfo-ink)' }}>
            {state.owner?.name || 'This client\'s member'} has mirrored this client to you{mine?.connected_at ? ` since ${formatDate(mine.connected_at)}` : ''}. You can view this client's case, but not change it.
          </span>
          {mine && removeControls(mine, true)}
        </div>
        {error && <p style={{ fontSize: '13px', marginTop: '12px', marginBottom: 0, color: '#d93025' }}>{error}</p>}
      </ProfileCard>
    )
  }

  // 'auto' = made by an Auto-Mirror of all the owner's clients (2026-12-11).
  const sourceLabel = (source) => source === 'auto' ? 'Auto-Mirror' : source === 'one_off' ? 'One-off connection' : 'Existing connection'
  const connections = state.connections || []
  const partners = state.partners || []
  // A tax planner (2026-12-10): who the client is mirrored to, nothing to change.
  const viewOnly = state.viewer === 'planner'

  return (
    <ProfileCard icon="link" title="Client Mirroring" info={mirrorInfo} sub="Mirroring lets another member view this client's case on their own portal. They cannot change anything.">

      {connections.length === 0 && <div style={{ ...muted, fontSize: '13px', padding: '8px 0' }}>This client is not mirrored to any member.</div>}
      {connections.map(c => isPhone ? (
        <div key={c.member_number} style={{ padding: '10px 0', borderBottom: '1px solid var(--vfo-border-soft)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '14px', fontWeight: 600, color: 'var(--vfo-ink)' }}>{c.name}</span>
            <span style={{ ...chip(c.source === 'one_off'), marginLeft: 0 }}>{sourceLabel(c.source)}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
            <span style={{ ...muted, minWidth: 0 }}>Mirrored {formatDate(c.connected_at)}{c.connected_by_name ? ` by ${c.connected_by_name}` : ''}</span>
            {!viewOnly && stopIcon(c, false)}
          </div>
          {!viewOnly && phoneConfirm(c, false)}
        </div>
      ) : (
        <div key={c.member_number} style={row}>
          <span style={{ fontSize: '13px', color: 'var(--vfo-ink)' }}>
            <span style={{ fontWeight: 600 }}>{c.name}</span>
            <span style={chip(c.source === 'one_off')}>{sourceLabel(c.source)}</span>
            <span style={{ ...muted, marginLeft: '10px' }}>Mirrored {formatDate(c.connected_at)}{c.connected_by_name ? ` by ${c.connected_by_name}` : ''}</span>
          </span>
          {!viewOnly && removeControls(c, false)}
        </div>
      ))}

      {!viewOnly && partners.length > 0 && (
        <div style={{ marginTop: '16px' }}>
          <div style={{ ...muted, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.6px', fontSize: '10.5px', marginBottom: '4px' }}>{state.viewer === 'admin' ? `${state.owner?.name || 'The member'}'s connections` : 'Your connections'}</div>
          {partners.map(p => (
            <div key={p.member_number} style={row}>
              <span style={{ fontSize: '13px', color: 'var(--vfo-ink)', fontWeight: 600 }}>{p.name}</span>
              <button style={primaryBtn} disabled={!!busy} onClick={() => connect(p.member_number)}>{busy === `add:${p.member_number}` ? 'Mirroring…' : 'Mirror'}</button>
            </div>
          ))}
        </div>
      )}

      {!viewOnly && <div style={{ marginTop: '16px' }}>
        <div style={{ ...muted, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.6px', fontSize: '10.5px', marginBottom: '6px' }}>{connections.length ? 'Mirror to another member' : 'Mirror to a member'}</div>
        <input type="search" name="connect-member-search" autoComplete="off" placeholder="Search by name or member number…" value={q} onChange={e => { setQ(e.target.value); setError(null) }}
          style={formInput} />
        {q.trim().length >= 2 && (
          <div style={{ marginTop: '4px' }}>
            {searching && results.length === 0 && <div style={{ ...muted, padding: '8px 0' }}>Searching…</div>}
            {!searching && results.length === 0 && <div style={{ ...muted, padding: '8px 0' }}>No active members match.</div>}
            {results.map(m => (
              <div key={m.member_number} style={row}>
                {isPhone ? (
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: 'block', fontSize: '14px', fontWeight: 600, color: 'var(--vfo-ink)' }}>{m.name}</span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '3px' }}>
                      <span style={muted}>#{m.member_number}</span>
                      {m.partner && <span style={{ ...chip(false), marginLeft: 0 }}>Existing connection</span>}
                    </span>
                  </span>
                ) : (
                <span style={{ fontSize: '13px', color: 'var(--vfo-ink)' }}>
                  <span style={{ fontWeight: 600 }}>{m.name}</span>
                  <span style={{ ...muted, marginLeft: '8px' }}>#{m.member_number}</span>
                  {m.partner && <span style={chip(false)}>Existing connection</span>}
                </span>
                )}
                <button style={primaryBtn} disabled={!!busy} onClick={() => connect(m.member_number)}>{busy === `add:${m.member_number}` ? 'Mirroring…' : 'Mirror'}</button>
              </div>
            ))}
          </div>
        )}
      </div>}

      {error && <p style={{ fontSize: '13px', marginTop: '12px', marginBottom: 0, color: '#d93025' }}>{error}</p>}
    </ProfileCard>
  )
}
