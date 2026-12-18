import { useEffect, useRef, useState } from 'react'
import { callApi } from '../../lib/api'
import { formatDate } from '../../lib/dates'
import { btnPrimary, btnSecondary, btnDanger } from './buttonStyles'
import { formInput, ProfileCard } from './ProfileKit'
import { autoMirrorInfo } from './sharingInfo'
import { useFlash } from '../../lib/flash'

// Auto-Mirror (Portal Backlog #80, Jake 2026-12-11): opened from the member's
// Client Overview (Clients, beside + Add Client) and drawn on the admin member
// profile. A member (or an
// admin for them) mirrors ALL of the member's clients to another member - every
// client now and every client added later. It is Client Mirroring for every client
// at once (ClientConnectedMembersCard is the one-client card); the handlers enforce
// every rule, this card only draws them. Nothing renders while mirrored_clients is
// off for the member. A lead and their corporate members are never offered to each
// other here: CorporateAccessCard is theirs (2026-12-15).
// initial = a member_auto_mirrors_load answer the page already has (Client
// Overview loads it to decide whether to show its button); onClose draws a Close
// button; onChange runs after every add / stop / leave, with the fresh answer.
export default function AutoMirrorCard({ memberNumber, adminView = false, initial = null, onClose, onChange }) {
  const [state, setState] = useState(initial)
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)
  const [done, setDone] = useState(null)
  useFlash(done, () => setDone(null))
  const [confirm, setConfirm] = useState(null)
  const [q, setQ] = useState('')
  const [results, setResults] = useState([])
  const [searching, setSearching] = useState(false)
  const searchSeq = useRef(0)
  const who = adminView ? { member_number: memberNumber } : {}

  async function load() {
    try {
      const d = await callApi('member_auto_mirrors_load', who)
      const next = d?.enabled ? d : { enabled: false }
      setState(next)
      return next
    } catch (e) {
      console.error(e)
      setState({ enabled: false })
    }
  }

  useEffect(() => { if (!initial) load() }, [memberNumber, adminView])

  useEffect(() => {
    const term = q.trim()
    if (term.length < 2 || !state?.enabled) { setResults([]); return }
    const seq = ++searchSeq.current
    setSearching(true)
    const t = setTimeout(async () => {
      try {
        const d = await callApi('member_auto_mirror_candidates', { ...who, q: term })
        if (seq === searchSeq.current) setResults(d?.members || [])
      } catch (e) {
        if (seq === searchSeq.current) setError(e.message || 'Search failed.')
      }
      if (seq === searchSeq.current) setSearching(false)
    }, 300)
    return () => clearTimeout(t)
  }, [q, memberNumber, state?.enabled])

  async function add(m) {
    setBusy(`add:${m.member_number}`); setError(null); setDone(null)
    try {
      const d = await callApi('member_auto_mirror_add', { ...who, target: m.member_number })
      if (d?.ok) {
        setConfirm(null); setQ(''); setResults([])
        setDone(`${d.mirrored === 1 ? '1 client is' : `${d.mirrored || 0} clients are`} now mirrored to ${m.name}. New clients will be mirrored too.`)
        onChange?.(await load())
      } else setError(d?.error || 'Could not set up Auto-Mirror.')
    } catch (e) {
      setError(e.message || 'Could not set up Auto-Mirror.')
    }
    setBusy(null)
  }

  async function remove(ownerNumber, targetNumber, key) {
    setBusy(key); setError(null); setDone(null)
    try {
      const d = await callApi('member_auto_mirror_remove', { owner_member_number: ownerNumber, member_number: targetNumber })
      if (d?.ok) { setConfirm(null); onChange?.(await load()) }
      else setError(d?.error || 'Could not stop Auto-Mirror.')
    } catch (e) {
      setError(e.message || 'Could not stop Auto-Mirror.')
    }
    setBusy(null)
  }

  if (!state?.enabled) return null

  const row = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px 12px', padding: '10px 0', borderBottom: '1px solid var(--vfo-border-soft)' }
  const muted = { fontSize: '12px', color: 'var(--vfo-muted)' }
  const label = { ...muted, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.6px', fontSize: '10.5px', marginBottom: '4px' }
  const ownerName = state.owner?.name || 'this member'
  const rules = state.rules || []
  const incoming = state.incoming || []
  const partners = state.partners || []
  const clientsWord = n => `${n} client${n === 1 ? '' : 's'}`

  // One inline "Are you sure?" per row, as on the Client Mirroring card.
  const confirmed = (key, question, yesLabel, onYes, danger, idleLabel, idleStyle) => confirm === key ? (
    <span style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
      <span style={muted}>{question}</span>
      <button style={danger ? btnDanger : btnPrimary} disabled={!!busy} onClick={onYes}>{busy === key ? 'Working…' : yesLabel}</button>
      <button style={btnSecondary} disabled={!!busy} onClick={() => setConfirm(null)}>No</button>
    </span>
  ) : (
    <button style={idleStyle} disabled={!!busy} onClick={() => { setConfirm(key); setError(null); setDone(null) }}>{idleLabel}</button>
  )

  const addButton = m => confirmed(`add:${m.member_number}`, `Mirror all ${adminView ? `${ownerName}'s` : 'your'} clients to ${m.name}?`, 'Yes', () => add(m), false, 'Mirror all clients', btnPrimary)

  return (
    <ProfileCard icon="link" title="Auto-Mirror" info={autoMirrorInfo(adminView ? `${ownerName}'s` : 'your')}
      action={onClose ? <button type="button" style={btnSecondary} onClick={onClose}>Close</button> : null}
      sub={`Mirror all of ${adminView ? `${ownerName}'s` : 'your'} clients to another member: every client now, and every client added later. They can view each case but cannot change anything. Accountants are not mirrored.`}>

      {rules.length === 0 && <div style={{ ...muted, fontSize: '13px', padding: '8px 0' }}>{adminView ? `${ownerName}'s clients are` : 'Your clients are'} not auto-mirrored to any member.</div>}
      {rules.map(r => (
        <div key={r.member_number} style={row}>
          <span style={{ fontSize: '13px', color: 'var(--vfo-ink)', minWidth: 0 }}>
            <span style={{ fontWeight: 600 }}>{r.name}</span>
            <span style={{ ...muted, marginLeft: '10px' }}>All clients ({clientsWord(r.client_count)}) since {formatDate(r.created_at)}{r.created_by_name ? ` by ${r.created_by_name}` : ''}</span>
          </span>
          {confirmed(`stop:${r.member_number}`, 'Stop mirroring all clients?', 'Yes', () => remove(state.owner.member_number, r.member_number, `stop:${r.member_number}`), true, 'Stop auto-mirror', btnDanger)}
        </div>
      ))}

      {partners.length > 0 && (
        <div style={{ marginTop: '16px' }}>
          <div style={label}>{adminView ? `${ownerName}'s connections` : 'Your connections'}</div>
          {partners.map(p => (
            <div key={p.member_number} style={row}>
              <span style={{ fontSize: '13px', color: 'var(--vfo-ink)', fontWeight: 600 }}>{p.name}</span>
              {addButton(p)}
            </div>
          ))}
        </div>
      )}

      <div style={{ marginTop: '16px' }}>
        <div style={{ ...label, marginBottom: '6px' }}>Mirror all clients to a member</div>
        <input type="search" name="auto-mirror-search" autoComplete="off" placeholder="Search by name or member number…" value={q}
          onChange={e => { setQ(e.target.value); setError(null); setDone(null) }} style={formInput} />
        {q.trim().length >= 2 && (
          <div style={{ marginTop: '4px' }}>
            {searching && results.length === 0 && <div style={{ ...muted, padding: '8px 0' }}>Searching…</div>}
            {!searching && results.length === 0 && <div style={{ ...muted, padding: '8px 0' }}>No active members match.</div>}
            {results.map(m => (
              <div key={m.member_number} style={row}>
                <span style={{ fontSize: '13px', color: 'var(--vfo-ink)', minWidth: 0 }}>
                  <span style={{ fontWeight: 600 }}>{m.name}</span>
                  <span style={{ ...muted, marginLeft: '8px' }}>#{m.member_number}</span>
                </span>
                {addButton(m)}
              </div>
            ))}
          </div>
        )}
      </div>

      {incoming.length > 0 && (
        <div style={{ marginTop: '16px' }}>
          <div style={label}>{adminView ? `Mirrored to ${ownerName}` : 'Mirrored to you'}</div>
          {incoming.map(r => (
            <div key={r.owner_member_number} style={row}>
              <span style={{ fontSize: '13px', color: 'var(--vfo-ink)', minWidth: 0 }}>
                <span style={{ fontWeight: 600 }}>{r.name}</span>
                <span style={{ ...muted, marginLeft: '10px' }}>mirrors all their clients to {adminView ? ownerName : 'you'} since {formatDate(r.created_at)}</span>
              </span>
              {confirmed(`leave:${r.owner_member_number}`, adminView ? 'Stop this Auto-Mirror?' : 'Stop seeing their clients?', 'Yes', () => remove(r.owner_member_number, state.owner.member_number, `leave:${r.owner_member_number}`), true, adminView ? 'Stop auto-mirror' : 'Leave', btnDanger)}
            </div>
          ))}
        </div>
      )}

      {done && <p style={{ fontSize: '13px', marginTop: '12px', marginBottom: 0, color: 'var(--vfo-success-text)' }}>{done}</p>}
      {error && <p style={{ fontSize: '13px', marginTop: '12px', marginBottom: 0, color: '#d93025' }}>{error}</p>}
    </ProfileCard>
  )
}
