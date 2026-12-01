// Step order for Advisor + Accountant Onboarding: which step is locked, and the
// tax-style hint it shows. MIRRORED server-side by vfo-edge-functions
// utils/onboarding-order.ts — the handlers refuse exactly what this locks, so
// change both together (labels included: the hint quotes them).
//
// A Tier 1 row (isTier1Onboarding — a VFO Associate or Financial Collaborator
// stamped tier1_flow_at, portal licensing L6b) takes its own order: no deposit and
// no implementation value in Stage 1, and a "VFO Portal licence paid by" step after
// CC Connected Advisor. Stage 2 is the same as every other row — the first month
// is paid on the onboarding before Create.

export const PRELIM_SEND_DEPOSIT = 'Completed - Send Deposit'
// Stage 1's preliminary meeting is a question with sub-steps (Jake 2026-12-01,
// mirrors utils/onboarding-order.ts): "Would the <advisor|accountant> like a
// preliminary meeting?" answers "Meeting requested" or "Request no meeting"
// (skip); on a request the meeting's outcome then REPLACES "Meeting requested" in
// the same column. null = unanswered, "Request no meeting" = skip, anything else =
// a meeting was wanted. The PFT / Tailored decision email's meeting buttons write
// the two answers too.
export const PRELIM_MEETING_REQUESTED = 'Meeting requested'
export const PRELIM_REQUEST_NO_MEETING = 'Request no meeting'
export function meetingWanted(prelim) {
  if (!prelim) return null
  return prelim === PRELIM_REQUEST_NO_MEETING ? 'no' : 'yes'
}
/** The recorded outcome of a wanted meeting, or null while it is still to hold. */
export function prelimOutcome(prelim) {
  return meetingWanted(prelim) === 'yes' && prelim !== PRELIM_MEETING_REQUESTED ? prelim : null
}
// The outcome sub-step, under the "Preliminary Meeting" heading (Jake 2026-12-01).
export const PRELIM_OUTCOME_LABEL = 'Preliminary Onboarding Meeting'
export function meetingQuestionLabel(pipeline) {
  return `Would the ${pipeline} like a preliminary meeting?`
}

// MIRRORED from edge utils/tier1-onboarding.ts + utils/tier1-onboarding-payment.ts.
// The tier1_flow_at stamp written at creation, not the type alone, puts a row on
// the Tier 1 path, so rows from before the switch stay on today's path.
export const ASSOCIATE_ACCOUNTANT_TYPE = 'VFO Associate'
export const FC_ADVISOR_TYPE = 'Financial Collaborator'

export function isTier1Onboarding(ob, pipeline) {
  if (!ob?.tier1_flow_at) return false
  return pipeline === 'accountant'
    ? ob.accountant_type === ASSOCIATE_ACCOUNTANT_TYPE
    : ob.advisor_type === FC_ADVISOR_TYPE
}

// The type on the onboarding list rows and record header. An advisor row with
// no advisor_type is a Catalyst onboarding (the New Onboarding picker's default).
export function onboardingTypeLabel(ob, pipeline) {
  if (pipeline === 'advisor') return ob?.advisor_type === FC_ADVISOR_TYPE ? 'Financial Collaborator' : 'Catalyst'
  if (ob?.accountant_type === ASSOCIATE_ACCOUNTANT_TYPE) return 'VFO Associate'
  return ob?.accountant_type ? 'VFO FT' : null
}

export function isConnectedAssociate(ob) {
  return ob?.accountant_partnership === 'Accountant Partnership'
}

export function tier1MonthlyFee(ob, pipeline) {
  return pipeline === 'accountant' && isConnectedAssociate(ob) ? 25 : 145
}

export function tier1AdvisorPays(ob, pipeline) {
  return pipeline === 'accountant'
    && isConnectedAssociate(ob)
    && ob?.licence_paid_by === 'advisor'
    && !!String(ob?.cc_advisor_email || '').trim()
}

export const lockHint = (label) => `Complete "${label}" first`

// The deposit is done once its confirmation email has gone out on a deposit that
// is paid or (ACH) clearing — a failed or unpaid deposit keeps the next step shut.
export function depositStepDone(ob) {
  if (ob.prelim_meeting_status !== PRELIM_SEND_DEPOSIT) return true
  return !!ob.deposit_confirmation_email_sent_at
    && (ob.deposit_status === 'succeeded' || ob.deposit_status === 'processing')
}

export function stage1Steps(ob, pipeline) {
  const prelim = ob.prelim_meeting_status
  const steps = [
    { key: 'team', label: 'Team Member Responsible', done: !!ob.onboarding_team_member },
  ]
  // The meeting question, then - unless the answer is skip - its sub-steps:
  // Meeting Reminder Setup (Advisor Onboarding only: Accountant Onboarding dropped
  // it 2026-11-13, never used on live) and the outcome. A recorded outcome proves
  // the reminder step was passed.
  const wanted = meetingWanted(prelim)
  const outcome = prelimOutcome(prelim)
  steps.push({ key: 'meeting_q', label: meetingQuestionLabel(pipeline), done: !!wanted })
  if (wanted !== 'no') {
    if (pipeline === 'advisor') {
      steps.push({ key: 'reminder', label: 'Meeting Reminder Setup', done: !!(ob.meeting_reminder_scheduled_at || ob.meeting_reminder_skipped_at || outcome) })
    }
    steps.push({ key: 'prelim', label: PRELIM_OUTCOME_LABEL, done: !!outcome && outcome !== 'No Show', noShow: outcome === 'No Show' })
  }
  const tier1 = isTier1Onboarding(ob, pipeline)
  if (pipeline === 'accountant') {
    steps.push({ key: 'partnership', label: 'Direct or Advisor Partnership', done: !!ob.accountant_partnership })
    if (ob.accountant_partnership === 'Accountant Partnership') {
      steps.push({ key: 'cc_advisor', label: 'CC Connected Advisor', done: !!ob.cc_advisor_email })
      if (tier1) steps.push({ key: 'licence_paid_by', label: 'VFO Portal licence paid by', done: !!ob.licence_paid_by })
    }
  }
  if (tier1) {
    steps.push({ key: 'decision', label: 'Preliminary Meeting Decision', done: !!ob.prelim_meeting_decision })
    return steps
  }
  if (prelim === PRELIM_SEND_DEPOSIT) steps.push({ key: 'deposit', label: 'Deposit', done: depositStepDone(ob) })
  if (pipeline === 'advisor') {
    steps.push({ key: 'impl', label: 'Implementation value (including deposit)', done: Number(ob.implementation_value_vfo_ft) > 0 && Number(ob.implementation_value_pft) > 0 })
  }
  steps.push({ key: 'decision', label: 'Preliminary Meeting Decision', done: !!ob.prelim_meeting_decision })
  return steps
}

// Locked while any step above `key` is unfinished; the hint names the step
// directly above it (or, if that one is done, the first unfinished one above).
export function stage1Lock(ob, pipeline, key) {
  const steps = stage1Steps(ob, pipeline)
  const i = steps.findIndex(s => s.key === key)
  if (i <= 0) return null
  const prev = steps[i - 1]
  const open = !prev.done ? prev : steps.slice(0, i).find(s => !s.done)
  if (!open) return null
  return open.noShow ? 'Preliminary meeting was a no-show' : lockHint(open.label)
}

// The label Stage 2 gives the money row, so the Create lock names the row on screen.
export function paymentStepLabel(ob) {
  const depositOnFile = ob.deposit_status === 'succeeded' || ob.deposit_status === 'processing'
  const depositPaid = depositOnFile ? (Number(ob.deposit_amount) || 0) : 0
  const balance = Math.max(Number(ob.payment_amount || 0) - depositPaid, 0)
  // Priced when the advisor / accountant signs, so their signature (not Anton's)
  // makes payment_amount real. Mirror of utils/onboarding-order.ts.
  const signed = !!(ob.agreement_signed_by_advisor_at || ob.agreement_signed_by_accountant_at)
  const coversAll = signed && ob.deposit_status === 'succeeded'
    && depositPaid > 0 && Number(ob.payment_amount) > 0 && balance === 0
  if (coversAll) return 'Deposit covered the full onboarding payment'
  return depositPaid > 0 ? 'Remaining payment collected after deposit' : 'Payment collected'
}

const INVOICE_STEP = 'Invoice and receipt created and emailed to client'

// The payment is in: paid, or a bank payment still clearing — including a
// balance parked on a deposit that is itself clearing. Mirror of
// utils/onboarding-order.ts.
export function paymentInOrClearing(ob) {
  return ob.payment_status === 'succeeded' || ob.payment_status === 'processing'
    || ob.balance_charge_status === 'awaiting_deposit' || ob.balance_charge_status === 'processing'
}

// In, but not cleared yet: the invoice and receipt wait for the money to clear.
export function paymentClearing(ob) {
  return paymentInOrClearing(ob) && ob.payment_status !== 'succeeded'
}

// Stage 3 (create the advisor / accountant) stays locked until every Stage 2
// step above it is done. A VFO Associate accountant on today's path (no Tier 1
// stamp) skips Stages 1-2 entirely. Since 2026-11-20 Create opens once the
// payment is IN (paid, or a bank payment clearing), Tier 1 rows included; the
// invoice and receipt step is only waited on once the money has cleared.
export function createMemberLock(ob, pipeline) {
  if (!isTier1Onboarding(ob, pipeline) && pipeline === 'accountant' && ob.accountant_type === 'VFO Associate') return null
  const decision = ob.prelim_meeting_decision
  const finalDec = ob.final_decision || (decision === 'Yes' ? 'Yes' : decision === 'No' ? 'No' : null)
  if (finalDec === 'No') return `The ${pipeline} declined`
  if (finalDec !== 'Yes') return lockHint(INVOICE_STEP)
  const signedAt = pipeline === 'advisor' ? ob.agreement_signed_by_advisor_at : ob.agreement_signed_by_accountant_at
  const steps = [
    ['Engagement agreement created and sent for signing', !!ob.agreement_sent_at],
    ['Engagement agreement signed', !!signedAt],
    ['Engagement agreement signed by CEO', !!ob.agreement_signed_by_ceo_at],
    [paymentStepLabel(ob), paymentInOrClearing(ob)],
    [INVOICE_STEP, !!ob.invoice_sent_at || paymentClearing(ob)],
  ]
  // Named by the step directly above Create (the last Stage 2 row) while that is
  // open; once it is done, by the first open step above it (a paid, invoiced row
  // can still be waiting on Anton's countersignature).
  const open = !steps[steps.length - 1][1] ? steps[steps.length - 1] : steps.find(([, done]) => !done)
  return open ? lockHint(open[0]) : null
}
