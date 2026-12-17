import { useEffect, useRef, useState } from 'react'
import { callApi } from '../../../lib/api'
import { formatDate } from '../../../lib/dates'
import { btnPrimary, btnSecondary, btnState, BTN_SMALL, btnOutline } from '../../shared/buttonStyles'
import { ChoiceButtons, FormGrid, ProfileCard, formInput, formLabel, formReadOnly, subLabel } from '../../shared/ProfileKit'
import Tag from '../../shared/Tag'
import { OPEN_STATUSES, todayEt } from './certShared'

// The Start New Nomination form (spec Behaviour 5-19). Every rule here is checked
// again by vfo_certified_create; this side only saves a round trip.

const MAX_TEXT = 4000

function Section({ title, children }) {
  return (
    <div style={{ marginBottom: '20px' }}>
      <div style={{ ...subLabel, marginBottom: '10px' }}>{title}</div>
      {children}
    </div>
  )
}

function Label({ children, required = true }) {
  return <label style={formLabel}>{children}{required && ' *'}</label>
}

function PercentInput({ value, onChange }) {
  return (
    <div style={{ position: 'relative' }}>
      <input type="number" inputMode="decimal" min="0" max="100" step="0.01" value={value} onChange={e => onChange(e.target.value)} style={{ ...formInput, paddingRight: '32px' }} />
      <span style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--vfo-muted)', fontSize: '14px', pointerEvents: 'none' }}>%</span>
    </div>
  )
}

function validRating(v) {
  if (v === '' || v === null || v === undefined) return false
  const n = Number(v)
  return Number.isFinite(n) && n >= 0 && n <= 100
}

// Type-ahead over current advisors and accountants (from 2 characters).
function MemberPicker({ picked, onPick, onClear }) {
  const [q, setQ] = useState('')
  const [results, setResults] = useState([])
  const [open, setOpen] = useState(false)
  const [searching, setSearching] = useState(false)
  const seq = useRef(0)

  useEffect(() => {
    const term = q.trim()
    if (term.length < 2) { setResults([]); return }
    const mine = ++seq.current
    setSearching(true)
    const t = setTimeout(async () => {
      try {
        const data = await callApi('vfo_certified_member_search', { q: term })
        if (mine === seq.current) { setResults(data.members || []); setOpen(true) }
      } catch {
        if (mine === seq.current) setResults([])
      } finally {
        if (mine === seq.current) setSearching(false)
      }
    }, 250)
    return () => clearTimeout(t)
  }, [q])

  if (picked) {
    return (
      <FormGrid>
        <div>
          <Label>Member</Label>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <input readOnly value={picked.name} style={formReadOnly} />
            <button type="button" onClick={() => { onClear(); setQ(''); setResults([]) }} style={{ ...btnSecondary, ...BTN_SMALL, flexShrink: 0 }}>Change</button>
          </div>
          <div style={{ marginTop: '6px', display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
            <Tag color="#125ecc">{picked.type_label}</Tag>
            <span style={{ fontSize: '11.5px', color: 'var(--vfo-muted)' }}>#{picked.member_number}</span>
          </div>
        </div>
        <div>
          <Label required={false}>Email</Label>
          <input readOnly value={picked.email || 'No email on file'} style={formReadOnly} />
        </div>
      </FormGrid>
    )
  }

  return (
    <div style={{ position: 'relative', maxWidth: '520px' }}>
      <Label>Member</Label>
      <input
        value={q}
        onChange={e => { setQ(e.target.value); setOpen(true) }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder="Start typing an advisor or accountant's name..."
        autoComplete="off"
        style={formInput}
      />
      {open && q.trim().length >= 2 && (
        <div style={{ position: 'absolute', left: 0, right: 0, top: '100%', marginTop: '4px', zIndex: 20, background: 'var(--vfo-card)', border: '1px solid var(--vfo-border-strong)', borderRadius: '10px', boxShadow: 'var(--vfo-shadow-card)', maxHeight: '320px', overflowY: 'auto' }}>
          {searching && results.length === 0 && <div style={{ padding: '10px 13px', fontSize: '13px', color: 'var(--vfo-muted)' }}>Searching...</div>}
          {!searching && results.length === 0 && <div style={{ padding: '10px 13px', fontSize: '13px', color: 'var(--vfo-muted)' }}>No current advisor or accountant matches.</div>}
          {results.map(m => (
            <button key={m.member_number} type="button" onMouseDown={e => e.preventDefault()} onClick={() => { onPick(m); setOpen(false) }}
              style={{ display: 'flex', width: '100%', textAlign: 'left', gap: '10px', alignItems: 'baseline', padding: '9px 13px', border: 'none', borderBottom: '1px solid var(--vfo-border-soft)', background: 'transparent', cursor: 'pointer', fontFamily: 'Inter, sans-serif' }}>
              <span style={{ fontSize: '13.5px', fontWeight: 600, color: 'var(--vfo-ink)' }}>{m.name}</span>
              <span style={{ fontSize: '12px', color: 'var(--vfo-muted)', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.type_label} · {m.email || 'no email'}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export default function NominationForm({ msmNames, defaultMsm, nominations, onOpen, onCancel, onCreated }) {
  const [member, setMember] = useState(null)
  const [msm, setMsm] = useState(defaultMsm || '')
  const [nominationDate, setNominationDate] = useState(todayEt())
  const [growthPlanDate, setGrowthPlanDate] = useState('')
  const [ratingCreation, setRatingCreation] = useState('')
  const [meetings, setMeetings] = useState(null)
  const [strikes, setStrikes] = useState(null)
  const [strikesReason, setStrikesReason] = useState('')
  const [ratingNomination, setRatingNomination] = useState('')
  const [achievements, setAchievements] = useState('')
  const [supporting, setSupporting] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [openId, setOpenId] = useState(null)

  // The member's own MSM (MSM Tracking), when it is one of the MSMs a nomination
  // can name (round 2 updates, Jake 2026-12-16). The dropdown stays editable.
  const profileMsmOf = m => {
    const raw = String(m?.assigned_msm || '').trim()
    return { raw, match: raw ? msmNames.find(n => n.toLowerCase() === raw.toLowerCase()) || null : null }
  }
  const profileMsm = profileMsmOf(member)
  const msmHint = !member ? ''
    : !profileMsm.raw ? "No MSM on this member's profile"
    : !profileMsm.match ? `Profile MSM "${profileMsm.raw}" isn't on the list`
    : ''

  function pickMember(m) {
    setMember(m)
    setOpenId(null)
    setError('')
    const { match } = profileMsmOf(m)
    if (match) setMsm(match)
  }

  const openNomination = member && nominations.find(n => n.member_number === member.member_number && OPEN_STATUSES.includes(n.status))
  const blockedId = openNomination?.id || openId

  const missing = []
  if (!member) missing.push('Member')
  if (!msm) missing.push('MSM')
  if (!nominationDate) missing.push('Nomination Date')
  if (!growthPlanDate) missing.push('Growth Plan Date')
  if (!validRating(ratingCreation)) missing.push('Growth Plan % Rating at Creation Date (0 to 100)')
  if (meetings === null) missing.push('Relationship Meetings Completed?')
  if (strikes === null) missing.push('Number of Strikes')
  if (strikes === '2+' && !strikesReason.trim()) missing.push('Why you are still nominating with 2+ strikes')
  if (!validRating(ratingNomination)) missing.push('Growth Plan % Rating at Nomination Date (0 to 100)')
  if (!achievements.trim()) missing.push('Top Growth Plan Achievements')
  if (!supporting.trim()) missing.push('Further Notes to Support Nomination')
  const canSubmit = missing.length === 0 && !blockedId && !saving

  async function submit() {
    if (!canSubmit) return
    setSaving(true)
    setError('')
    try {
      await callApi('vfo_certified_create', {
        member_number: member.member_number,
        msm_name: msm,
        nomination_date: nominationDate,
        growth_plan_date: growthPlanDate,
        gp_rating_at_creation: Number(ratingCreation),
        relationship_meetings_completed: meetings,
        strikes,
        strikes_reason: strikes === '2+' ? strikesReason : '',
        gp_rating_at_nomination: Number(ratingNomination),
        gp_top_achievements: achievements,
        supporting_notes: supporting,
      })
      await onCreated()
    } catch (err) {
      if (err.status === 409 && err.data?.open_id) setOpenId(err.data.open_id)
      setError(err.message || 'Could not submit the nomination')
    } finally {
      setSaving(false)
    }
  }

  const textArea = (value, set, rows = 4) => (
    <textarea value={value} onChange={e => set(e.target.value)} rows={rows} maxLength={MAX_TEXT} style={{ ...formInput, resize: 'vertical', lineHeight: 1.5 }} />
  )

  return (
    <ProfileCard icon="user" title="Start New Nomination" sub="Nominate an advisor or accountant for VFO Certified" style={{ marginBottom: '24px' }}>
      <Section title="Member details">
        <MemberPicker picked={member} onPick={pickMember} onClear={() => { setMember(null); setOpenId(null) }} />
        {blockedId && (
          <div style={{ marginTop: '10px', fontSize: '13px', color: '#b23c30', display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
            This member already has an open nomination.
            <button type="button" onClick={() => onOpen(blockedId)} style={{ ...btnOutline, ...BTN_SMALL }}>Open it</button>
          </div>
        )}
        {member?.vfo_certified_date && !blockedId && (
          <div style={{ marginTop: '10px', fontSize: '13px', color: 'var(--vfo-gold-text)', fontWeight: 600 }}>
            Already VFO Certified on {formatDate(member.vfo_certified_date)}. You can still submit a nomination.
          </div>
        )}
      </Section>

      <Section title="Nomination">
        <FormGrid>
          <div>
            <Label>MSM</Label>
            <select value={msm} onChange={e => setMsm(e.target.value)} style={{ ...formInput, cursor: 'pointer' }}>
              <option value="">Pick the MSM...</option>
              {msmNames.map(n => <option key={n} value={n}>{n}</option>)}
            </select>
            {msmHint && <div style={{ fontSize: '12px', color: 'var(--vfo-muted)', marginTop: '5px' }}>{msmHint}</div>}
          </div>
          <div>
            <Label>Nomination Date</Label>
            <input type="date" value={nominationDate} onChange={e => setNominationDate(e.target.value)} style={formInput} />
          </div>
        </FormGrid>
      </Section>

      <Section title="Growth Plan">
        <FormGrid>
          <div>
            <Label>Growth Plan Date</Label>
            <input type="date" value={growthPlanDate} onChange={e => setGrowthPlanDate(e.target.value)} style={formInput} />
          </div>
          <div>
            <Label>Growth Plan % Rating at Creation Date</Label>
            <PercentInput value={ratingCreation} onChange={setRatingCreation} />
          </div>
          <div>
            <Label>Growth Plan % Rating at Nomination Date</Label>
            <PercentInput value={ratingNomination} onChange={setRatingNomination} />
          </div>
        </FormGrid>
        <FormGrid style={{ marginTop: '14px' }}>
          <div>
            <Label>Relationship Meetings Completed?</Label>
            <ChoiceButtons options={[[true, 'Yes'], [false, 'No']]} value={meetings} onChange={setMeetings} />
          </div>
          <div>
            <Label>Number of Strikes</Label>
            <ChoiceButtons options={[['0', '0'], ['1', '1'], ['2+', '2+']]} value={strikes} onChange={v => { setStrikes(v); if (v !== '2+') setStrikesReason('') }} />
          </div>
        </FormGrid>
        {strikes === '2+' && (
          <div style={{ marginTop: '14px' }}>
            <Label>If you chose "2+" above, state why you're still nominating this member</Label>
            {textArea(strikesReason, setStrikesReason, 3)}
          </div>
        )}
        <div style={{ marginTop: '14px' }}>
          <Label>Notes About Growth Plan: Top Growth Plan Achievements</Label>
          {textArea(achievements, setAchievements)}
        </div>
      </Section>

      <Section title="Supporting notes">
        <Label>Further Notes to Support Nomination for VFO Certified</Label>
        <div style={{ fontSize: '12.5px', color: 'var(--vfo-muted)', marginBottom: '6px' }}>
          In particular, what are the key points of the Member's Growth Plan for the next 12 months that they are working on?
        </div>
        {textArea(supporting, setSupporting, 5)}
      </Section>

      {error && !blockedId && <div style={{ fontSize: '13px', color: '#d93025', marginBottom: '10px' }}>{error}</div>}
      {!canSubmit && !blockedId && missing.length > 0 && (
        <div style={{ fontSize: '12px', color: 'var(--vfo-muted)', marginBottom: '10px' }}>Still needed: {missing.join(', ')}</div>
      )}
      <div style={{ display: 'flex', gap: '8px' }}>
        <button type="button" onClick={submit} disabled={!canSubmit} style={btnState(btnPrimary, !canSubmit)}>{saving ? 'Submitting...' : 'Submit Nomination'}</button>
        <button type="button" onClick={onCancel} style={btnSecondary}>Cancel</button>
      </div>
    </ProfileCard>
  )
}
