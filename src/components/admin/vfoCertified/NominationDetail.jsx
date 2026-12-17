import { useEffect, useState } from 'react'
import { callApi } from '../../../lib/api'
import { formatDate } from '../../../lib/dates'
import { btnDanger, btnPrimary, btnSecondary, btnState, stepSend } from '../../shared/buttonStyles'
import { BackLink, Field, FieldGrid, PageHeading, ProfileCard, formInput, formLabel } from '../../shared/ProfileKit'
import { OnboardingDetailSkeleton } from '../../shared/Skeleton'
import { StatusCell, pct } from './certShared'

// One nomination (spec Behaviour 20-37). The server decides what this person may
// see: Jena's note for the reviewer, the voters and superadmins; `my_vote` in the
// current round for a voter, with the round and who to meet after a split, and
// `all_votes` (the final round) once it closes; `rounds` (every round) for a
// superadmin. This screen only draws what came back.

const VOTE_WORD = { yes: 'Yes', no: 'No' }
const VIA_WORD = { portal: 'in the portal', email: 'from the email' }

function voteLine(v) {
  return v.vote ? `${VOTE_WORD[v.vote]} · ${formatDate(v.voted_at)} ${VIA_WORD[v.voted_via] || ''}` : 'Not voted yet'
}

function SplitBanner({ round, other }) {
  return (
    <div style={{ background: 'var(--vfo-gold-bg)', border: '1px solid var(--vfo-gold-border)', borderRadius: '10px', padding: '10px 14px', marginBottom: '12px', fontSize: '13.5px', color: 'var(--vfo-gold-text)', lineHeight: 1.5 }}>
      <strong>Round {round}:</strong> the last vote was split. Please meet with {other || 'the other executive'} to discuss it, then vote again.
    </div>
  )
}

function Para({ children }) {
  return <div style={{ fontSize: '14px', color: 'var(--vfo-ink)', lineHeight: 1.55, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{children || '—'}</div>
}

// "Are you sure?" in place: the first click asks, the second does it.
function ConfirmRow({ question, yesLabel, yesStyle, busy, onYes, onCancel }) {
  return (
    <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap', marginTop: '12px' }}>
      <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--vfo-ink)' }}>{question}</span>
      <button type="button" disabled={busy} onClick={onYes} style={btnState(yesStyle, busy)}>{busy ? 'Saving...' : yesLabel}</button>
      <button type="button" disabled={busy} onClick={onCancel} style={btnSecondary}>Cancel</button>
    </div>
  )
}

function ReviewCard({ n, onDone }) {
  const [note, setNote] = useState('')
  const [asking, setAsking] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const decided = n.jena_decision

  async function decide(decision) {
    setBusy(true)
    setError('')
    try {
      await callApi('vfo_certified_review', { id: n.id, decision, note })
      await onDone()
    } catch (err) {
      setError(err.message || 'Could not save the review')
      setAsking(null)
    } finally {
      setBusy(false)
    }
  }

  let body
  if (n.can_review) {
    body = (
      <>
        <div style={{ fontSize: '13.5px', color: 'var(--vfo-ink)', marginBottom: '10px' }}>
          Approve to send it to {n.voter_names?.join(' and ') || 'the executives'} for their vote, or deny it. Your decision is final.
        </div>
        <label style={formLabel}>Reason / note (optional)</label>
        <textarea value={note} onChange={e => setNote(e.target.value)} rows={3} maxLength={4000} style={{ ...formInput, resize: 'vertical', lineHeight: 1.5 }} />
        {!asking && (
          <div style={{ display: 'flex', gap: '8px', marginTop: '12px' }}>
            <button type="button" onClick={() => setAsking('approve')} style={btnPrimary}>Approve</button>
            <button type="button" onClick={() => setAsking('deny')} style={btnDanger}>Deny</button>
          </div>
        )}
        {asking === 'approve' && <ConfirmRow question="Approve and send it to the executives?" yesLabel="Yes, approve" yesStyle={btnPrimary} busy={busy} onYes={() => decide('approve')} onCancel={() => setAsking(null)} />}
        {asking === 'deny' && <ConfirmRow question="Deny this nomination? It closes as Not approved." yesLabel="Yes, deny" yesStyle={btnDanger} busy={busy} onYes={() => decide('deny')} onCancel={() => setAsking(null)} />}
        {error && <div style={{ fontSize: '13px', color: '#d93025', marginTop: '10px' }}>{error}</div>}
      </>
    )
  } else if (n.status === 'awaiting_jena') {
    body = <Para>Waiting for {n.reviewer_name || 'the reviewer'} to approve or deny it.</Para>
  } else if (decided) {
    body = (
      <>
        <Para>{decided === 'approved' ? 'Approved' : 'Denied'} by {n.jena_decision_by || n.reviewer_name}{n.jena_decision_at ? ` on ${formatDate(n.jena_decision_at)}` : ''}.</Para>
        {n.jena_note && <div style={{ marginTop: '10px' }}><div style={{ ...formLabel, marginBottom: '4px' }}>Note</div><Para>{n.jena_note}</Para></div>}
      </>
    )
  } else {
    body = <Para>{n.status === 'not_approved' ? 'This nomination was not approved.' : 'Approved and sent to the executives for their vote.'}</Para>
  }
  return <ProfileCard icon="shield" title={`${n.reviewer_name || 'Jena'}'s review`} style={{ marginBottom: '16px' }}>{body}</ProfileCard>
}

function VoteCard({ n, onDone }) {
  const [asking, setAsking] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function vote(v) {
    setBusy(true)
    setError('')
    try {
      await callApi('vfo_certified_vote', { id: n.id, vote: v })
      await onDone()
    } catch (err) {
      setError(err.message || 'Could not record your vote')
      setAsking(null)
    } finally {
      setBusy(false)
    }
  }

  const rows = []
  const open = n.status === 'awaiting_votes'
  if (n.is_voter && open && n.vote_round > 1) rows.push(<SplitBanner key="split" round={n.vote_round} other={n.other_voter_first} />)
  if (n.is_voter) {
    if (n.my_vote?.vote) {
      rows.push(<Para key="mine">You voted <strong>{VOTE_WORD[n.my_vote.vote]}</strong> on {formatDate(n.my_vote.voted_at)} {VIA_WORD[n.my_vote.voted_via] || ''}.</Para>)
      if (n.status === 'awaiting_votes') rows.push(<div key="wait" style={{ fontSize: '13px', color: 'var(--vfo-muted)', marginTop: '6px' }}>Waiting for the other executive.</div>)
    } else if (n.can_vote) {
      rows.push(
        <div key="ask">
          <div style={{ fontSize: '13.5px', color: 'var(--vfo-ink)' }}>Your vote is private and final for this round. Both Yes passes it, both No closes it, and a split vote goes to another round.</div>
          {!asking && (
            <div style={{ display: 'flex', gap: '8px', marginTop: '12px' }}>
              <button type="button" onClick={() => setAsking('yes')} style={stepSend}>Vote Yes</button>
              <button type="button" onClick={() => setAsking('no')} style={btnDanger}>Vote No</button>
            </div>
          )}
          {asking && <ConfirmRow question={`Vote ${VOTE_WORD[asking]}? You can't change it afterwards.`} yesLabel={`Yes, vote ${VOTE_WORD[asking]}`} yesStyle={asking === 'yes' ? stepSend : btnDanger} busy={busy} onYes={() => vote(asking)} onCancel={() => setAsking(null)} />}
          {error && <div style={{ fontSize: '13px', color: '#d93025', marginTop: '10px' }}>{error}</div>}
        </div>,
      )
    } else if (n.status === 'awaiting_jena') {
      rows.push(<Para key="early">Voting opens once {n.reviewer_name || 'the reviewer'} approves it.</Para>)
    }
  }
  if (Array.isArray(n.rounds) && n.rounds.length) {
    rows.push(
      <div key="rounds" style={{ marginTop: rows.length ? '14px' : 0 }}>
        {n.rounds.map((r, i) => (
          <div key={r.round} style={{ marginTop: i ? '12px' : 0 }}>
            <div style={{ ...formLabel, marginBottom: '6px' }}>Round {r.round}</div>
            <FieldGrid min={240}>
              {r.votes.map(v => <Field key={v.voter_name} label={v.voter_name}>{voteLine(v)}</Field>)}
            </FieldGrid>
          </div>
        ))}
      </div>,
    )
  } else if (Array.isArray(n.all_votes) && n.all_votes.length) {
    rows.push(
      <div key="all" style={{ marginTop: rows.length ? '14px' : 0 }}>
        <FieldGrid min={240}>
          {n.all_votes.map(v => <Field key={v.voter_name} label={v.voter_name}>{voteLine(v)}</Field>)}
        </FieldGrid>
      </div>,
    )
  }
  if (!rows.length) {
    if (open) rows.push(<Para key="s">Waiting for the executives to vote.</Para>)
    else if (n.status === 'approved') rows.push(<Para key="s">Both executives voted Yes.</Para>)
    else if (n.status === 'not_approved' && n.jena_decision === 'approved') rows.push(<Para key="s">The executive vote did not pass.</Para>)
    else return null
  }
  // The test site names the live voters, who never sign in there: testers vote
  // with the emailed links (Paxton 2026-12-16).
  if (n.staging && open && !n.can_vote) {
    rows.push(
      <div key="staging" style={{ fontSize: '13px', color: 'var(--vfo-muted)', marginTop: '12px' }}>
        Test site: vote as Anton or Paul with the Vote Yes / Vote No links in the test emails.
      </div>,
    )
  }
  return <ProfileCard icon="users" title="Executive vote" sub={n.voter_names?.join(' and ')} style={{ marginBottom: '16px' }}>{rows}</ProfileCard>
}

export default function NominationDetail({ id, onBack, onChanged }) {
  const [n, setN] = useState(null)
  const [error, setError] = useState('')

  async function load() {
    try {
      const data = await callApi('vfo_certified_load', { id })
      setN(data.nomination)
      setError('')
    } catch (err) {
      setError(err.message || 'Could not load the nomination')
    }
  }
  useEffect(() => { load() }, [id])

  async function afterChange() {
    await load()
    onChanged?.()
  }

  if (error && !n) {
    return (
      <div style={{ maxWidth: '900px', margin: '0 auto', padding: '24px' }}>
        <BackLink onClick={onBack}>All nominations</BackLink>
        <div style={{ fontSize: '14px', color: '#d93025' }}>{error}</div>
      </div>
    )
  }
  if (!n) return <OnboardingDetailSkeleton onBack={onBack} />

  return (
    <div style={{ maxWidth: '900px', margin: '0 auto', padding: '24px' }}>
      <BackLink onClick={onBack}>All nominations</BackLink>
      <PageHeading
        eyebrow="VFO Certified Nomination"
        title={n.member_name}
        sub={<span style={{ display: 'inline-flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}><StatusCell status={n.status} /><span>{n.type_label} · #{n.member_number}</span></span>}
      />

      <ProfileCard icon="award" title="Nomination" style={{ marginBottom: '16px' }}>
        <FieldGrid min={240}>
          <Field label="Member" pair>{n.member_name}</Field>
          <Field label="Email" nowrap pair>{n.member_email || ''}</Field>
          <Field label="Type">{n.type_label}</Field>
          <Field label="MSM">{n.msm_name}</Field>
          <Field label="Nomination Date">{formatDate(n.nomination_date)}</Field>
          <Field label="Started by">{n.created_by_name || '—'}</Field>
        </FieldGrid>
      </ProfileCard>

      <ProfileCard icon="clipboard" title="Growth Plan" style={{ marginBottom: '16px' }}>
        <FieldGrid min={240}>
          <Field label="Growth Plan Date">{formatDate(n.growth_plan_date)}</Field>
          <Field label="% Rating at Creation Date">{pct(n.gp_rating_at_creation)}</Field>
          <Field label="% Rating at Nomination Date">{pct(n.gp_rating_at_nomination)}</Field>
          <Field label="Relationship Meetings Completed?">{n.relationship_meetings_completed ? 'Yes' : 'No'}</Field>
          <Field label="Number of Strikes">{n.strikes}</Field>
          {n.strikes === '2+' && <Field label="Why still nominated with 2+ strikes" wide>{n.strikes_reason}</Field>}
          <Field label="Top Growth Plan Achievements" wide>{n.gp_top_achievements}</Field>
        </FieldGrid>
      </ProfileCard>

      <ProfileCard icon="note" title="Supporting notes" style={{ marginBottom: '16px' }}>
        <Para>{n.supporting_notes}</Para>
      </ProfileCard>

      <ReviewCard n={n} onDone={afterChange} />
      <VoteCard n={n} onDone={afterChange} />
    </div>
  )
}
