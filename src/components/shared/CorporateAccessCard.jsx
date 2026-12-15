import { useEffect, useState } from 'react'
import { callApi } from '../../lib/api'
import { formatDate } from '../../lib/dates'
import { btnSecondary } from './buttonStyles'
import { useIsPhone } from '../../lib/useMediaQuery'
import { ProfileCard, Switch } from './ProfileKit'
import { corporateAccessInfo } from './sharingInfo'

// Corporate member access (Portal Backlog #100, Jake 2026-12-15): what a lead member
// lets each of their corporate members do with the lead's clients. Opened from the
// lead's Client Overview (Clients, beside + Add Client) and drawn on the admin member
// profile. Two switches per person: see all my clients, and (only with the first on)
// add clients and upload files for me. A switch works at once; the "i" beside the title
// says what each one shares (sharingInfo.js). Nothing renders for a member with no
// corporate members. One row per person (Jake 2026-12-15). initial = a corporate_access_load
// answer the page already has; onChange gets the fresh one after every change.
export default function CorporateAccessCard({ memberNumber, adminView = false, initial = null, onClose, onChange }) {
  const isPhone = useIsPhone()
  const [state, setState] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const who = adminView ? { member_number: memberNumber } : {}

  async function load() {
    try {
      const d = await callApi('corporate_access_load', who)
      setState(d)
      onChange?.(d)
    }
    catch (e) { console.error(e); if (onClose) setError(e.message || 'Could not load your corporate members.') }
  }
  useEffect(() => { if (!initial) load() }, [memberNumber, adminView])

  // The switch moves as it is clicked; the answer behind it is the truth.
  async function toggle(m, kind) {
    const on = !m[kind].on
    setBusy(true); setError(null)
    const next = p => ({ ...p, [kind]: { on }, ...(kind === 'view' && !on ? { manage: { on: false } } : {}) })
    setState(s => ({ ...s, members: s.members.map(p => p.member_number === m.member_number ? next(p) : p) }))
    let failed = null
    try { await callApi('corporate_access_set', { ...who, corporate_member_number: m.member_number, kind, on }) }
    catch (e) { failed = e.message || 'Could not save. Please try again.' }
    await load()
    if (failed) setError(failed)
    setBusy(false)
  }

  const members = state?.viewer === 'lead' ? state.members || [] : []
  if (!members.length && !(onClose && error)) return null

  const leadName = state?.lead?.name || 'This member'
  const muted = { fontSize: '12px', color: 'var(--vfo-muted)' }
  const COLS = [['view', `Can see ${adminView ? `${leadName}'s` : 'your'} clients`], ['manage', 'Can add clients and upload files']]
  const grid = { display: 'grid', gridTemplateColumns: isPhone ? '1fr' : 'minmax(0, 1fr) 190px 230px', gap: isPhone ? '8px' : '12px', alignItems: 'center' }

  return (
    <ProfileCard icon="users" title="Corporate member access" info={adminView ? corporateAccessInfo(`${leadName}'s`, leadName) : corporateAccessInfo('your', 'you')}
      action={onClose ? <button type="button" style={btnSecondary} onClick={onClose}>Close</button> : null}
      sub={adminView
        ? `${leadName} always sees their corporate members' clients, view only. A corporate member sees ${leadName}'s clients only while it is switched on here.`
        : 'You always see your corporate members\' clients, view only. They see your clients only while you have it switched on here.'}>
      {!isPhone && (
        <div style={{ ...grid, paddingBottom: '6px', borderBottom: '1px solid var(--vfo-border-soft)', fontSize: '10.5px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.6px', color: 'var(--vfo-muted)' }}>
          <span>Corporate member</span>
          {COLS.map(([k, label]) => <span key={k}>{label}</span>)}
        </div>
      )}
      {members.map(m => (
        <div key={m.member_number} style={{ borderBottom: '1px solid var(--vfo-border-soft)' }}>
          <div style={{ ...grid, padding: '9px 0' }}>
            <span style={{ minWidth: 0 }}>
              <span style={{ fontSize: '13.5px', fontWeight: 600, color: 'var(--vfo-ink)' }}>{m.name}</span>
              <span style={{ ...muted, marginLeft: '8px' }}>{m.client_count === 1 ? '1 client' : `${m.client_count} clients`}{m.active ? '' : ', no longer active'}</span>
            </span>
            {COLS.map(([kind, label]) => {
              const s = m[kind]
              const blocked = kind === 'manage' && !s.on && !m.view.on
              return (
                <span key={kind} title={blocked ? `Switch on "${COLS[0][1]}" first` : s.on && s.by ? `Switched on by ${s.by}` : undefined}
                  style={{ display: 'flex', alignItems: 'center', gap: '10px', justifyContent: isPhone ? 'space-between' : 'flex-start' }}>
                  {isPhone && <span style={{ fontSize: '13px', color: 'var(--vfo-ink)' }}>{label}</span>}
                  <span style={{ display: 'flex', alignItems: 'center', gap: '10px', flexDirection: isPhone ? 'row-reverse' : 'row' }}>
                    <Switch on={s.on} disabled={busy || blocked} onClick={() => toggle(m, kind)} label={`${m.name}: ${label}`} />
                    {s.on && s.since && <span style={muted}>Since {formatDate(s.since)}</span>}
                  </span>
                </span>
              )
            })}
          </div>
        </div>
      ))}
      {error && <p style={{ fontSize: '13px', margin: '12px 0 0', color: '#d93025' }}>{error}</p>}
    </ProfileCard>
  )
}
