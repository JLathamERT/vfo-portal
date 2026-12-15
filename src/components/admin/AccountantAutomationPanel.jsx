import { useEffect, useState, useLayoutEffect } from 'react'
import { callApi, getLastSeen, setLastSeen } from '../../lib/api'
import { StepCard, Detail, Badge, Pending, fmtMoney, PanelHero, EmptyState } from './automation/StepKit'
import StripeAccountPill from './StripeAccountPill'
import { AutomationTrackerSkeleton } from '../shared/Skeleton'
import OnboardingExtraMeetingCard from './OnboardingExtraMeetingCard'
import { paymentStatusLabel } from '../../lib/paymentStatusLabel'
import { formatDate } from '../../lib/dates'

const STAGE_LABELS = {
  new: 'New',
  decision_sent: 'Decision Sent',
  declined: 'Declined',
  extra_meeting: 'Extra Meeting Requested',
  agreement_sent: 'Agreement Sent',
  agreement_signing: 'Awaiting Countersign',
  payment_pending: 'Payment Pending',
  paid: 'Paid',
  invoice: 'Invoice & Receipt',
  accountant_created: 'Accountant Created',
  complete: 'Complete',
}

const STAGE_COLORS = {
  new: 'var(--vfo-muted)',
  decision_sent: '#0095ff',
  declined: '#ef4444',
  extra_meeting: '#e06717',
  agreement_sent: '#7c3aed',
  agreement_signing: '#9333ea',
  payment_pending: '#db2777',
  paid: '#0d9488',
  invoice: '#0d9488',
  accountant_created: '#16a34a',
  complete: '#16a34a',
}

function getCurrentStage(row) {
  if (row.login_setup_completed_at) return 'complete'
  if (row.member_number) return 'accountant_created'
  if (row.invoice_sent_at) return 'invoice'
  if (row.payment_status === 'succeeded') return 'paid'
  // A pending extra meeting interrupts the decision/signing/payment stages, so
  // it wins over those below but stays under the terminal states above (paid,
  // invoice, created, complete — which a pending request can't have reached).
  if (row.extra_meeting_requested_at && !row.extra_meeting_completed_at) return 'extra_meeting'
  if (row.payment_link_sent_at && row.payment_status !== 'succeeded') return 'payment_pending'
  if (row.agreement_signed_by_accountant_at && !row.agreement_signed_by_ceo_at) return 'agreement_signing'
  if (row.agreement_sent_at) return 'agreement_sent'
  if (row.final_decision === 'No' || row.final_decision === 'Auto-Declined') return 'declined'
  if (row.decision_email_sent_at) return 'decision_sent'
  return 'new'
}

function selectedPlansLabel(row) {
  const parts = []
  if (row.selected_vfo_ft) parts.push('VFO Fast Track')
  if (row.selected_pft) parts.push('Partnership Fast Track')
  if (row.selected_corporate) parts.push('Corporate Membership')
  if (parts.length === 0) return null
  if (parts.length === 1) return parts[0]
  if (parts.length === 2) return `${parts[0]} and ${parts[1]}`
  return `${parts[0]}, ${parts[1]} and ${parts[2]}`
}

function AccountantPipelineRow({ row, expanded, onToggle, onReload }) {
  const accountantName = `${row.first_name || ''} ${row.last_name || ''}`.trim() || 'Unknown'
  const stage = getCurrentStage(row)
  const stageLabel = STAGE_LABELS[stage]
  const stageColor = STAGE_COLORS[stage]
  const plans = selectedPlansLabel(row)

  // Extra-meeting StepCard, slotted after the card for the stage it interrupted.
  const emStage = row.extra_meeting_stage
  const extraCard = row.extra_meeting_requested_at ? (
    <StepCard title="Extra Meeting" status={row.extra_meeting_completed_at ? 'done' : 'awaiting'}>
      <OnboardingExtraMeetingCard ob={row} pipeline="accountant" onComplete={onReload} compact />
    </StepCard>
  ) : null

  const decisionStatus = (row.final_decision === 'No' || row.final_decision === 'Auto-Declined') ? 'declined'
    : (row.final_decision || row.prelim_meeting_decision) ? 'done' : 'pending'
  const agreementStatus = row.agreement_signed_by_ceo_at ? 'done'
    : (row.agreement_sent_at || row.boldsign_document_id) ? 'awaiting' : 'pending'
  const payStatus = row.payment_status === 'succeeded' ? 'done'
    : (row.payment_link_sent_at || row.stripe_customer_id) ? 'awaiting' : 'pending'
  const invStatus = row.invoice_sent_at ? 'done' : (row.confirmation_email_sent_at || row.invoice_number) ? 'sent' : 'pending'
  const createStatus = row.member_number ? 'done' : 'pending'
  const loginStatus = row.login_setup_completed_at ? 'done'
    : (row.login_setup_email_sent_at || row.login_setup_token) ? 'awaiting' : 'pending'

  return (
    <div style={{ background: 'var(--vfo-card)', border: '1px solid var(--vfo-border-soft)', borderRadius: '14px', boxShadow: '0 3px 12px rgba(20,45,95,0.05)', marginBottom: '10px', overflow: 'hidden' }}>
      <div onClick={onToggle} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 18px', cursor: 'pointer' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '15px', fontWeight: '600', color: 'var(--vfo-ink)' }}>{accountantName}</span>
          {row.member_number && <span style={{ fontSize: '12px', color: 'var(--vfo-muted)', fontFamily: 'monospace' }}>#{row.member_number}</span>}
          {plans && <Badge text={plans} color="#0095ff" />}
          {plans && row.payment_amount && <span style={{ fontSize: '12px', color: 'var(--vfo-ink-2)' }}>{fmtMoney(row.payment_amount)}</span>}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Badge text={stageLabel} color={stageColor} />
          <span style={{ color: 'var(--vfo-muted)', fontSize: '10px', transform: expanded ? 'rotate(180deg)' : 'none', display: 'inline-block', transition: 'transform 0.2s' }}>▼</span>
        </div>
      </div>

      {expanded && (
        <div style={{ padding: '12px 18px 16px', borderTop: '1px solid var(--vfo-border-soft)', background: 'var(--vfo-tint)' }}>
          <StepCard title="Decision" status={decisionStatus}>
            <Detail l="Decision" v={<Badge text={row.final_decision || row.prelim_meeting_decision} />} showEmpty />
            <Detail l="Via extra meeting" v={row.via_extra_meeting ? 'Yes' : null} />
            <Detail l="Direct or Advisor Partnership" v={row.accountant_partnership === 'Accountant Partnership' ? 'Advisor Partnership' : row.accountant_partnership === 'No accountant partnership' ? 'Direct' : row.accountant_partnership} />
            {row.accountant_partnership === 'Accountant Partnership' && <Detail l="Advisor Partner" v={row.cc_advisor_name ? `${row.cc_advisor_name} · ${row.cc_advisor_email}` : null} />}
            <Detail l="Undecided email sent" v={formatDate(row.decision_email_sent_at)} />
            <Detail l="2-business-day reminder sent" v={formatDate(row.decision_reminder_sent_at)} />
            <Detail l="4-business-day PF notified" v={formatDate(row.decision_pf_notified_at)} />
          </StepCard>

          {emStage === 'decision' && extraCard}

          <StepCard title="Agreement" status={agreementStatus}>
            {row.boldsign_document_id ? (
              <>
                <Detail l="Agreement sent" v={formatDate(row.agreement_sent_at)} showEmpty />
                <Detail l="2-business-day reminder sent" v={formatDate(row.signing_reminder_sent_at)} />
                <Detail l="4-business-day PF notified" v={formatDate(row.signing_pf_notified_at)} />
                <Detail l="Signed by accountant" v={formatDate(row.agreement_signed_by_accountant_at)} showEmpty />
                <Detail l="CEO countersigned" v={formatDate(row.agreement_signed_by_ceo_at)} showEmpty />
                <Detail l="Selected plans" v={plans} />
                <Detail l="Payment amount" v={fmtMoney(row.payment_amount)} />
                <Detail l="Engagement term" v={row.engagement_term_months ? `${row.engagement_term_months} months` : null} />
              </>
            ) : <Pending />}
          </StepCard>

          {emStage === 'signing' && extraCard}

          <StepCard title="Payment" status={payStatus}>
            {row.stripe_customer_id || row.payment_link_sent_at ? (
              <>
                <Detail l="Payment link emailed" v={formatDate(row.payment_link_sent_at)} />
                <Detail l="2-business-day reminder sent" v={formatDate(row.payment_reminder_sent_at)} />
                <Detail l="4-business-day PF notified" v={formatDate(row.payment_pf_notified_at)} />
                <Detail l="Method" v={row.payment_method_type} />
                <Detail l="Account" v={row.acct_last4 ? `****${row.acct_last4}` : null} />
                <Detail l="Payment amount" v={fmtMoney(row.payment_amount)} />
                <Detail l="Status" v={paymentStatusLabel(row.payment_status)} />
                <Detail l="Payment received" v={formatDate(row.payment_completed_at)} />
                <Detail l="Renewal review" v={formatDate(row.renewal_date)} />
              </>
            ) : <Pending />}
          </StepCard>

          {emStage === 'payment' && extraCard}

          <StepCard title="Confirmation, Invoice & Receipt" status={invStatus}>
            {row.confirmation_email_sent_at || row.invoice_number ? (
              <>
                <Detail l="Confirmation email sent" v={formatDate(row.confirmation_email_sent_at)} />
                <Detail l="Invoice emailed" v={formatDate(row.invoice_sent_at)} showEmpty />
                <Detail l="Invoice #" v={row.invoice_number} mono />
                <Detail l="Receipt #" v={row.receipt_number} mono />
              </>
            ) : <Pending />}
          </StepCard>

          <StepCard title="Accountant Creation" status={createStatus}>
            {row.member_number ? (
              <>
                <Detail l="Member number" v={row.member_number} />
                <Detail l="Created" v={formatDate(row.member_created_at)} />
                <Detail l="Revenue decision" v={row.revenue_decision} />
              </>
            ) : <Pending />}
          </StepCard>

          <StepCard title="Member Login Setup" status={loginStatus}>
            {row.login_setup_token || row.login_setup_email_sent_at ? (
              <>
                <Detail l="Setup email sent" v={formatDate(row.login_setup_email_sent_at)} />
                <Detail l="Token expires" v={formatDate(row.login_setup_token_expires_at)} />
                <Detail l="Completed" v={formatDate(row.login_setup_completed_at)} showEmpty />
              </>
            ) : <Pending />}
          </StepCard>

          <div style={{ marginTop: '10px', fontSize: '10px', color: 'var(--vfo-faint)' }}>
            Onboarding #{row.id} · Started {formatDate(row.created_at)} · {row.email || 'no email'}
          </div>
        </div>
      )}
    </div>
  )
}

export default function AccountantAutomationPanel() {
  const [rows, setRows] = useState([])
  const [sandboxConfig, setSandboxConfig] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [expandedRow, setExpandedRow] = useState(null)

  // Re-open draws the last pipeline at once, refreshes behind it.
  useLayoutEffect(() => {
    const snap = getLastSeen('accountantautomation:')
    if (snap) { apply(snap); setLoading(false) }
    loadData(!!snap)
  }, [])

  function apply(data) {
    setRows(data.rows || [])
    setSandboxConfig(data.sandbox_config || null)
  }

  async function loadData(quiet = false) {
    if (quiet !== true) setLoading(true)
    try {
      const data = await callApi('automation_load_accountant_pipelines')
      apply(data)
      setLastSeen('accountantautomation:', data)
    } catch (err) { if (quiet === true) console.error(err); else setError(err.message) }
    finally { setLoading(false) }
  }

  if (loading) return <AutomationTrackerSkeleton />

  const inProgress = rows.filter(r => {
    const s = getCurrentStage(r)
    return s !== 'complete' && s !== 'declined'
  })
  const stats = [
    { label: 'TOTAL', value: rows.length, color: 'var(--vfo-ink)' },
    { label: 'IN PROGRESS', value: inProgress.length, color: '#0095ff' },
    { label: 'PAID', value: rows.filter(r => r.payment_status === 'succeeded').length, color: '#0d9488' },
    { label: 'ACCOUNTANT CREATED', value: rows.filter(r => r.member_number).length, color: '#16a34a' },
    { label: 'COMPLETE', value: rows.filter(r => getCurrentStage(r) === 'complete').length, color: '#16a34a' },
  ]

  return (
    <div style={{ padding: '24px', maxWidth: '1500px', margin: '0 auto' }}>
      <PanelHero
        eyebrow="Automation Pipeline"
        title="Accountant Onboarding Pipeline"
        action={<StripeAccountPill sandboxConfig={sandboxConfig} />}
        stats={stats}
      />

      {error && <div style={{ color: '#d93025', fontWeight: 500, fontSize: '13px', marginBottom: '16px' }}>{error}</div>}

      {rows.length === 0 ? (
        <EmptyState title="No accountant onboarding records yet" hint="Accountants appear here as they enter the onboarding flow" />
      ) : (
        rows.map(r => (
          <AccountantPipelineRow
            key={r.id}
            row={r}
            expanded={expandedRow === r.id}
            onToggle={() => setExpandedRow(expandedRow === r.id ? null : r.id)}
            onReload={loadData}
          />
        ))
      )}
    </div>
  )
}
