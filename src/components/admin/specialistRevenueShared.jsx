// Shared helpers + row renderer for the VFO Specialist Revenue surfaces
// (Accounting viewer + Automation tracker).
import { useState } from 'react'
import { CardFeeCell } from './cardFeeColumn'
import { callApi } from '../../lib/api'
// Wording only. shareLegState imports `money` from here, so this is a cycle — safe
// because neither module touches the other's bindings at module scope, only inside
// functions that run at render.
import { HELD_SUSPENDED_NOTE, HELD_PAUSED_NOTE, HELD_ARREARS_NOTE, PENDING_COLOR } from './shareLegState'
import { MemberNameLink, SpecialistNameLink } from '../shared/personLinks'
import { readable } from '../shared/readableColor'
import Tag from '../shared/Tag'
import ExpandChevron from '../shared/ExpandChevron'
import { innerTotalsStyle } from './accountingTable'
import { paymentStatusLabel } from '../../lib/paymentStatusLabel'
import { easternMonthKey, formatDate } from '../../lib/dates'
import DepositPickDialog, { linkableDeposits } from './DepositPickDialog'
import { useFlash } from '../../lib/flash'

export const NAVY = '#002973'
export const BLUE = '#125ecc'

export function money(n) {
  // A negative amount (a refund) reads -$1,100.00, not $-1,100.00.
  const v = Number(n) || 0
  return `${v < 0 ? '-' : ''}$${Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export function requestDate(r) {
  return r.payment_made_at || r.payment_completed_at || r.payment_requested_at || r.created_at
}

// Whether a payment is in the Revenue and Reconciliation totals: once received, and from
// 1 January 2027 as soon as it is clearing (Paul and Jake, 2026-12-17; every payment made
// before then keeps the old rule). Mirrors specRevCounts in the edge repo's
// utils/profit-loss.ts, so these totals agree with Company Accounts: change both together.
const CLEARING_COUNTS_FROM = '2027-01'
export function specRevCounts(r) {
  if (r?.payment_status === 'received') return true
  return r?.payment_status === 'processing' && (easternMonthKey(r.payment_made_at) || '') >= CLEARING_COUNTS_FROM
}

const REQ_STATUS = {
  requested: { label: 'Payment requested', color: '#0095ff' },
  pending: { label: 'Awaiting bank transfer', color: '#e06717' },
  // Bank details submitted but hand-keyed, so Stripe is holding the payment until the
  // specialist verifies a microdeposit. No money has moved — distinct from processing.
  awaiting_verification: { label: 'Awaiting bank verification', color: '#e06717' },
  processing: { label: 'Bank payment clearing', color: '#e06717' },
  received: { label: 'Cleared', color: '#16a34a' },
  failed: { label: 'Payment failed', color: '#ef4444' },
  // An inter-company transfer IAG refused in its own portal. Terminal; nothing was paid.
  denied: { label: 'Denied by IAG', color: '#ef4444' },
  // A deal record with no money (+ New Payment → "Record deals — no payment"). Terminal;
  // no sweep, webhook or payout engine ever touches it.
  recorded: { label: 'Deals Recorded', color: '#16a34a' },
}

// Per-recipient status. Before the specialist's money is in, everything reads Pending.
//
// The `default` arm is a real fallback, not a hole: an unrecognised payout_status
// renders the neutral grey "Pending" pill rather than a blank or broken chip, so a
// value this map has not been taught still shows something legible. That is also why
// it must be taught deliberately — 'no_payout_due' would otherwise have read as
// "Pending" forever on a line that is in fact finished (#433).
function lineStatusMeta(line, requestReceived) {
  if (!requestReceived) return { label: 'Pending', color: '#e06717' }
  switch (line.payout_status) {
    case 'revenue_share_sent': return { label: 'Revenue share payment sent', color: '#16a34a' }
    case 'money_mapping': return { label: 'Allocated to money mapping', color: '#16a34a' }
    // Terminal, and deliberately NOT green: nothing was paid, there was simply
    // nothing to pay (member share entered as $0). Grey = settled, no money. Colours
    // here are hex, never a CSS var: StatusPill appends alpha for its fill + border.
    case 'no_payout_due': return { label: 'No payout due', color: '#6b7280' }
    case 'awaiting_connect': return { label: 'No payout account', color: '#b45309' }
    case 'held_member_suspended': return { label: HELD_SUSPENDED_NOTE, color: '#b45309' }
    case 'held_member_paused': return { label: HELD_PAUSED_NOTE, color: '#b45309' }
    case 'held_member_arrears': return { label: HELD_ARREARS_NOTE, color: '#b45309' }
    case 'failed': return { label: 'Transfer failed', color: '#ef4444' }
    default: return { label: 'Pending', color: '#e06717' }
  }
}

// The note that sits UNDER a line's Member $ figure, matching what the three VFO Services
// revenue tabs print under theirs. Only the readings that say something about the money
// itself get one: it has gone out, or it is parked behind a member hold. Every other open
// state is already spelled out by the status pill on the right of the same row, so adding
// a second copy of it under the dollars would be noise.
//
// 'no_payout_due' deliberately gets NO note: the figure it would annotate is already
// "$0.00" and the pill next to it already says "No payout due" — a third statement of
// the same nothing. It is also correctly absent from isHeldLine below, so it never
// lands in the "$X held" roll-ups.
export function memberShareNote(line, requestReceived) {
  if (!requestReceived) return null
  if (line.payout_status === 'revenue_share_sent') return { text: 'paid', color: '#1b9254' }
  if (line.payout_status === 'held_member_suspended') return { text: HELD_SUSPENDED_NOTE, color: PENDING_COLOR }
  if (line.payout_status === 'held_member_paused') return { text: HELD_PAUSED_NOTE, color: PENDING_COLOR }
  if (line.payout_status === 'held_member_arrears') return { text: HELD_ARREARS_NOTE, color: PENDING_COLOR }
  return null
}

// The same note, one column left, for the ERT leg. ert_payout_status is its OWN column —
// payout_status stays the member leg's — and a null on a line that carries ERT money means
// the transfer has simply not been attempted yet, so it reads Pending like any other
// unstarted leg. A line with no ERT money has no ERT leg and gets no note at all.
//
// Gated on the specialist's payment landing, exactly like memberShareNote: before the money
// is in, NO leg has been attempted, so annotating one of them "Pending" would single out
// ERT for a wait every column on the row is doing.
export function ertShareNote(line, requestReceived) {
  if (!requestReceived) return null
  if (!(Number(line.ert_share) > 0)) return null
  if (line.ert_payout_status === 'sent') return { text: 'Sent to ERT', color: '#1b9254' }
  if (line.ert_payout_status === 'failed') return { text: 'Transfer failed', color: '#ef4444' }
  return { text: 'Pending', color: PENDING_COLOR }
}

// Does this line still owe ERT money? Mirrors isHeldLine's job for the member leg: the
// Automation tracker counts these into "Payouts pending" and keeps Retry lit for them.
export function isErtLegOpen(line) {
  return Number(line.ert_share) > 0
    && (line.ert_payout_status == null || ['pending', 'failed'].includes(line.ert_payout_status))
}

export const shareNoteStyle = { display: 'block', fontSize: '9px', lineHeight: 1.2, fontWeight: 400 }

export function isHeldLine(line) {
  return line.payout_status === 'held_member_suspended' || line.payout_status === 'held_member_paused' || line.payout_status === 'held_member_arrears'
}

// Every Accounting status chip is the one tag look (HOUSE_STYLE §1). `color` must be a
// hex; anything else (a CSS variable) falls back to grey, since the tint is built on it.
export function StatusPill({ label, color }) {
  return <Tag color={/^#[0-9a-f]{6}$/i.test(String(color || '')) ? color : '#6b7280'}>{label}</Tag>
}

// "Mark payment received" for a pending house-account request: the admin ticks the
// deposit(s) that paid it (DepositPickDialog), then it draws the funds from the shared VFO
// account and fires invoice/receipt + payouts.
// Shown in both the Accounting viewer and the Automation tracker.
export function MarkReceivedButton({ request, onDone }) {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)
  useFlash(msg, () => setMsg(null), m => m?.tone === 'success')
  const [dialog, setDialog] = useState(null)
  // Opens the deposit picker with the deposits that still have money to link, read live
  // from the Bank Transfer Account sub-tab's own load.
  async function go() {
    setBusy(true); setMsg(null)
    try {
      const dep = await callApi('specialist_revenue_deposits_load')
      if (dep?.error) throw new Error(dep.error)
      if (!!dep?.sandbox !== !!request.sandbox) throw new Error('This payment and the bank transfer account are in different modes (sandbox and live). Tell Jake.')
      setDialog({ deposits: linkableDeposits(dep?.movements) })
    } catch (e) {
      setMsg({ tone: 'error', text: `Could not read the bank transfer account: ${e?.message || e}` })
    } finally {
      setBusy(false)
    }
  }
  async function confirm(depositIds) {
    const res = await callApi('specialist_revenue_confirm_received', { request_id: request.id, deposit_ids: depositIds })
    if (res?.ok) {
      setDialog(null)
      setMsg({ tone: 'success', text: res.already ? 'This payment was already marked received.' : 'Payment received. The invoice, receipt and revenue shares are going out now; Refresh in a minute to see them.' })
      onDone?.()
      return
    }
    if (res?.not_funded) throw new Error(res.message || 'The funds have not cleared in the VFO account yet. Try again once the transfer has cleared.')
    throw new Error(res?.error || 'Could not confirm the payment.')
  }
  const tone = msg && (msg.tone === 'success' ? { c: '#166534', b: '#bbf7d0', bg: '#f0fdf4' }
    : msg.tone === 'amber' ? { c: '#b45309', b: '#fde68a', bg: '#fffbeb' }
    : { c: '#b91c1c', b: '#fecaca', bg: '#fef2f2' })
  // Deep link to the VFO house account's page in the correct Stripe account + mode, so
  // the admin can eyeball the incoming transfers (click into Cash Balance) before
  // confirming. Needs the stored account id + the request's house customer.
  const acctId = request.account?.stripe_account_id
  const custId = request.stripe_customer_id
  const stripeUrl = acctId && custId ? `https://dashboard.stripe.com/${acctId}/${request.sandbox ? 'test/' : ''}customers/${custId}` : null
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
        <button disabled={busy} onClick={go}
          style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', background: busy ? '#c7d2e4' : `linear-gradient(90deg, ${NAVY} 0%, ${BLUE} 100%)`, color: '#fff', fontWeight: 700, fontSize: '13px', cursor: busy ? 'not-allowed' : 'pointer', fontFamily: 'Inter, sans-serif' }}>
          {busy ? 'Checking Stripe…' : 'Mark payment received'}
        </button>
        {stripeUrl && (
          <a href={stripeUrl} target="_blank" rel="noopener noreferrer"
            style={{ fontSize: '12px', fontWeight: 600, color: BLUE, textDecoration: 'none', whiteSpace: 'nowrap' }}>
            View account activity in Stripe ↗
          </a>
        )}
        <span style={{ fontSize: '12px', color: 'var(--vfo-faint)' }}>Pulls the funds from the VFO account and pays out the member shares.</span>
      </div>
      {msg && <div style={{ fontSize: '12.5px', padding: '8px 12px', borderRadius: '8px', color: tone.c, border: `1px solid ${tone.b}`, background: tone.bg }}>{msg.text}</div>}
      {dialog && (
        <DepositPickDialog request={request} deposits={dialog.deposits}
          onConfirm={confirm} onClose={() => setDialog(null)} />
      )}
    </div>
  )
}

// Mirror of the backend guard in actions/specialist-revenue/delete-request.ts: a request
// is deletable ONLY while it is genuinely pre-payment — the link was emailed and the
// specialist never entered payment details. 'requested' is the only such status
// ('pending' is a house-account bank transfer the admin is waiting on and carries
// payment_method_type 'bank_transfer'; processing / awaiting_verification / received /
// failed all have a live or finished payment behind them). A recurring row is excluded —
// recurring has its own cancel on the plan.
// A no-money deal record ('recorded' + method 'none') is deletable too — nothing exists
// downstream of it.
export function isNoMoneyRecord(request) {
  return request?.payment_status === 'recorded' && request?.payment_method_type === 'none'
}

// A bank transfer recorded with no email to the specialist, still waiting for its money:
// the one 'pending' row that is deletable, because nobody outside the team was asked for it.
export function isUnpaidDirect(request) {
  return request?.payment_status === 'pending' && request?.payment_method_type === 'bank_transfer_direct'
    && !request?.stripe_payment_intent_id
}

// A VFOS IAG Inter-Company Transfer. These have their own Accounting tab and are left out
// of every VFO Specialist Revenue screen (Jake 2026-12-03).
export const isInterCompanyRequest = r => r?.payment_method_type === 'inter_company'

// An inter-company transfer IAG has not answered yet. Deleting it takes it out of IAG's
// portal first, and is refused once they have started paying.
export function isOpenInterCompany(request) {
  return request?.payment_status === 'requested' && request?.payment_method_type === 'inter_company'
}

export function canDeleteSpecrevRequest(request) {
  if (isOpenInterCompany(request)) return true
  if (isNoMoneyRecord(request)) return !request?.stripe_payment_intent_id
  if (isUnpaidDirect(request)) return true
  return request?.payment_status === 'requested'
    && !request?.recurring_plan_id
    && !request?.stripe_payment_intent_id
    && !request?.payment_method_type
}

// "Delete request" for a pre-payment request: hard-deletes the request + its recipient
// lines. The emailed payment link dies with the row (the public page loads by
// checkout_token and finds nothing).
export function DeleteRequestButton({ request, onDone }) {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)
  useFlash(msg, () => setMsg(null), m => m?.tone === 'success')
  async function go() {
    const prompt = isNoMoneyRecord(request)
      ? `Delete this deal record for ${request.specialist_name || 'this specialist'} (${request.total_deals || 0} deal(s), no payment)? This cannot be undone.`
      : isUnpaidDirect(request)
      ? `Delete the ${money(request.gross_amount)} bank transfer for ${request.specialist_name || 'this specialist'}? This removes it and its recipient lines completely. No email was sent and no money has been collected. This cannot be undone.`
      : isOpenInterCompany(request)
      ? `Delete the ${money(request.gross_amount)} inter-company transfer request? This cancels it in the IAG portal too, and removes it and its recipient lines completely. This cannot be undone.`
      : `Delete the ${money(request.gross_amount)} payment request for ${request.specialist_name || 'this specialist'}? This removes the request and its recipient lines completely, and the payment link already emailed will stop working. This cannot be undone.`
    if (!window.confirm(prompt)) return
    setBusy(true); setMsg(null)
    try {
      const res = await callApi('specialist_revenue_delete_request', { request_id: request.id })
      if (res?.ok) { setMsg({ tone: 'success', text: 'Request deleted.' }); onDone?.() }
      else setMsg({ tone: 'error', text: res?.error || 'Could not delete the request.' })
    } catch (e) {
      setMsg({ tone: 'error', text: e?.message || 'Could not delete the request.' })
    } finally {
      setBusy(false)
    }
  }
  const tone = msg && (msg.tone === 'success' ? { c: '#166534', b: '#bbf7d0', bg: '#f0fdf4' }
    : { c: '#b91c1c', b: '#fecaca', bg: '#fef2f2' })
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
        <button disabled={busy} onClick={go}
          style={{ padding: '8px 16px', borderRadius: '8px', border: '1px solid #fecaca', background: busy ? 'var(--vfo-tint)' : '#fef2f2', color: busy ? 'var(--vfo-faint)' : '#b91c1c', fontWeight: 700, fontSize: '13px', cursor: busy ? 'not-allowed' : 'pointer', fontFamily: 'Inter, sans-serif' }}>
          {busy ? 'Deleting…' : (isNoMoneyRecord(request) ? 'Delete record' : 'Delete request')}
        </button>
        <span style={{ fontSize: '12px', color: 'var(--vfo-faint)' }}>{isNoMoneyRecord(request) ? 'Removes this deal record and its recipient lines.' : isUnpaidDirect(request) ? 'Removes this payment and its recipient lines. No email was sent.' : isOpenInterCompany(request) ? 'Removes the request and cancels it in the IAG portal.' : 'Removes the request completely and kills the payment link that was emailed.'}</span>
      </div>
      {msg && <div style={{ fontSize: '12.5px', padding: '8px 12px', borderRadius: '8px', color: tone.c, border: `1px solid ${tone.b}`, background: tone.bg }}>{msg.text}</div>}
    </div>
  )
}

// A labelled value with a small Copy button (bank-transfer details).
export function CopyField({ label, value }) {
  const [copied, setCopied] = useState(false)
  const copy = () => {
    navigator.clipboard.writeText(String(value || ''))
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }
  return (
    <div>
      <div style={{ fontSize: '10.5px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '1px', color: 'var(--vfo-muted)', marginBottom: '4px' }}>{label}</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <span style={{ fontSize: '13px', color: 'var(--vfo-ink)', fontWeight: 600 }}>{value || '—'}</span>
        {value && (
          <button type="button" onClick={copy}
            style={{ padding: '2px 9px', borderRadius: '6px', border: `1px solid ${BLUE}`, background: 'var(--vfo-card)', color: BLUE, fontSize: '11px', fontWeight: 600, cursor: 'pointer', fontFamily: 'Inter, sans-serif' }}>
            {copied ? 'Copied' : 'Copy'}
          </button>
        )}
      </div>
    </div>
  )
}

// One specialist request row: header (name + totals + status) → expand → recipient table.
// `actions` is an optional render-prop ({ request }) => node shown in the expanded panel
// (used by the Automation tracker for the Retry button).
// `grid` opts into the table layout the Accounting viewer uses — the same row rendered as
// one line of a bordered table instead of a standalone card. Passing nothing keeps the
// card, which is what the Automation tracker renders.
export function RequestRow({ request, actions, grid }) {
  const [open, setOpen] = useState(false)
  const isRecurring = !!request.recurring_plan_id
  // Recurring rows relabel the two states they use; everything else (incl. the
  // house-account 'pending' = Awaiting bank transfer) keeps its non-recurring meta.
  const RECURRING_STATUS = {
    processing: { label: 'Bank payment clearing', color: '#e06717' },
    received: { label: 'Cleared', color: '#16a34a' },
  }
  const req = (isRecurring && RECURRING_STATUS[request.payment_status])
    || (isOpenInterCompany(request) && { label: 'Requested from IAG', color: '#0095ff' })
    || REQ_STATUS[request.payment_status]
    || { label: paymentStatusLabel(request.payment_status), color: '#6b7280' }
  const received = request.payment_status === 'received'
  // A no-money record's lines are born 'no_payout_due'; read them as settled so they
  // show "No payout due" rather than "Pending".
  const settled = received || isNoMoneyRecord(request)
  const lines = request.lines || []
  // Member dollars parked behind a suspended/paused member. Only meaningful once the
  // specialist's payment is in — before that no line has been attempted at all.
  const heldMemberTotal = received ? lines.reduce((s, l) => s + (isHeldLine(l) ? Number(l.member_share) || 0 : 0), 0) : 0
  const d = requestDate(request)
  const dateStr = formatDate(d, '—')
  const detail = <RequestDetail request={request} actions={actions} received={settled} heldMemberTotal={heldMemberTotal} />

  if (grid) {
    return (
      <div>
        <div onClick={() => setOpen(o => !o)} style={{ display: 'grid', gridTemplateColumns: grid, gap: '8px', padding: '12px 18px', borderBottom: '1px solid var(--vfo-border-soft)', alignItems: 'center', fontSize: '13px', color: 'var(--vfo-ink)', cursor: 'pointer' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, fontWeight: 600 }}>
            <ExpandChevron open={open} style={{ margin: '-6px -4px -6px -8px' }} />
            <SpecialistNameLink expertId={request.expert_id} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{request.specialist_name || '—'}</SpecialistNameLink>
          </span>
          <span style={{ color: 'var(--vfo-muted)' }}>{dateStr}</span>
          <span style={{ textAlign: 'right', color: 'var(--vfo-muted)' }}>{lines.length}</span>
          <span style={{ textAlign: 'right', color: 'var(--vfo-muted)' }}>{request.total_deals || 0}</span>
          <span style={{ textAlign: 'right' }}>{money(request.total_member_share)}</span>
          <span style={{ textAlign: 'right' }}>{money(request.total_ert_share)}</span>
          <span style={{ textAlign: 'right' }}>{money(request.total_vfos_share)}</span>
          <span style={{ textAlign: 'right', fontWeight: 700, color: 'var(--vfo-heading)' }}>{money(request.gross_amount)}</span>
          <span style={{ textAlign: 'right' }}><CardFeeCell fee={settled ? request.card_processing_fee : 0} /></span>
          <span style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end', alignItems: 'center', flexWrap: 'wrap' }}>
            {isRecurring && <StatusPill label="Recurring" color="#6b7280" />}
            <StatusPill label={req.label} color={req.color} />
          </span>
        </div>
        {open && detail}
      </div>
    )
  }

  return (
    <div style={{ background: 'var(--vfo-card)', border: '1px solid var(--vfo-border-soft)', borderRadius: '14px', marginBottom: '10px', overflow: 'hidden' }}>
      <div onClick={() => setOpen(o => !o)} style={{ display: 'flex', alignItems: 'center', gap: '14px', padding: '14px 18px', cursor: 'pointer' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--vfo-ink)' }}><SpecialistNameLink expertId={request.expert_id}>{request.specialist_name || '—'}</SpecialistNameLink></div>
          <div style={{ fontSize: '12px', color: 'var(--vfo-muted)', marginTop: '2px' }}>{dateStr} · {lines.length} recipient{lines.length === 1 ? '' : 's'} · {request.total_deals || 0} deals</div>
        </div>
        <div style={{ display: 'flex', gap: '18px', textAlign: 'right' }}>
          <div>
            <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--vfo-ink)' }}>{money(request.total_member_share)}</div>
            <div style={{ fontSize: '11px', color: 'var(--vfo-faint)' }}>member</div>
          </div>
          <div>
            <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--vfo-ink)' }}>{money(request.total_ert_share)}</div>
            <div style={{ fontSize: '11px', color: 'var(--vfo-faint)' }}>ERT</div>
          </div>
          <div>
            <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--vfo-ink)' }}>{money(request.total_vfos_share)}</div>
            <div style={{ fontSize: '11px', color: 'var(--vfo-faint)' }}>VFOS</div>
          </div>
          <div>
            <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--vfo-heading)' }}>{money(request.gross_amount)}</div>
            <div style={{ fontSize: '11px', color: 'var(--vfo-faint)' }}>gross</div>
          </div>
        </div>
        <div style={{ width: '160px', textAlign: 'right', display: 'flex', gap: '6px', justifyContent: 'flex-end', alignItems: 'center', flexWrap: 'wrap' }}>
          {isRecurring && <StatusPill label="Recurring" color="#6b7280" />}
          <StatusPill label={req.label} color={req.color} />
        </div>
        <ExpandChevron open={open} />
      </div>

      {open && detail}
    </div>
  )
}

// A recipient line's name as a profile link: the specialist's own line goes to the
// specialist profile, a member line to the member profile. Plain text when the id is missing.
export function RecipientName({ line }) {
  const name = line.recipient_name || '—'
  if (line.recipient_type === 'specialist') return <SpecialistNameLink expertId={line.expert_id}>{name}</SpecialistNameLink>
  return <MemberNameLink memberNumber={line.member_number}>{name}</MemberNameLink>
}

// The expanded half of a request row — recipient lines, their totals, the house-account
// details and any caller-supplied actions. Shared by the card and table layouts above.
function RequestDetail({ request, actions, received, heldMemberTotal }) {
  const lines = request.lines || []
  const methodText = request.payment_method_type ? `${request.payment_method_type === 'bank_transfer' ? 'bank transfer' : request.payment_method_type === 'bank_transfer_direct' ? 'bank transfer, no email' : request.payment_method_type === 'none' ? 'no payment' : request.payment_method_type === 'external' ? 'already paid' : request.payment_method_type === 'inter_company' ? 'inter-company transfer' : request.payment_method_type}${request.acct_last4 ? ` ••${request.acct_last4}` : ''}` : ''
  // Status is sized to THIS request's widest pill (11px pill ≈ 6.6px a character +
  // padding) or its payment-method text, so a short "Pending" leaves no gap and
  // Transaction details takes the rest of the row.
  const statusWidth = Math.ceil(Math.max(70,
    ...lines.map(l => lineStatusMeta(l, received).label.length * 6.6 + 26),
    methodText.length * 7.6))
  const detailGrid = `1.3fr 100px 100px 100px 60px 1.6fr ${statusWidth}px`
  return (
        <div style={{ background: 'var(--vfo-input)', borderTop: '1px solid var(--vfo-border-soft)', padding: '14px 18px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: detailGrid, gap: '10px', padding: '0 0 8px', fontSize: '10.5px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '1px', color: 'var(--vfo-muted)' }}>
            <div>Recipient</div><div style={{ textAlign: 'right' }}>ERT $</div><div style={{ textAlign: 'right' }}>VFOS $</div><div style={{ textAlign: 'right' }}>Member $</div><div style={{ textAlign: 'right' }}>Deals</div><div>Transaction details</div><div style={{ textAlign: 'right' }}>Status</div>
          </div>
          <div style={{ ...innerTotalsStyle, gridTemplateColumns: detailGrid }}>
            <div>Totals</div>
            <div style={{ textAlign: 'right' }}>{money(request.total_ert_share)}</div>
            <div style={{ textAlign: 'right' }}>{money(request.total_vfos_share)}</div>
            <div style={{ textAlign: 'right' }}>
              {money(request.total_member_share)}
              {heldMemberTotal > 0 && <span style={{ ...shareNoteStyle, color: PENDING_COLOR }}>{money(heldMemberTotal)} held</span>}
            </div>
            <div style={{ textAlign: 'right' }}>{request.total_deals || 0}</div>
            <div />
            <div style={{ textAlign: 'right', color: 'var(--vfo-muted)', fontWeight: 600, whiteSpace: 'nowrap' }}>{methodText}</div>
          </div>
          {lines.map(line => {
            const m = lineStatusMeta(line, received)
            const note = memberShareNote(line, received)
            const ertNote = ertShareNote(line, received)
            return (
              <div key={line.id} style={{ display: 'grid', gridTemplateColumns: detailGrid, gap: '10px', alignItems: 'center', padding: '9px 0', borderTop: '1px solid var(--vfo-tint)', fontSize: '13px', color: 'var(--vfo-ink-2)' }}>
                <div>
                  <div style={{ fontWeight: 600 }}><RecipientName line={line} /></div>
                  <div style={{ fontSize: '11px', color: 'var(--vfo-faint)' }}>{line.recipient_type === 'specialist' ? 'Specialist' : (line.member_number || 'Member')} · {line.revenue_decision || 'Revenue Share'}{line.no_rebate ? ' · No Rebate' : ''}</div>
                  {Number(line.commission_amount) > 0 && (
                    <div style={{ fontSize: '11px', color: 'var(--vfo-faint)' }}>Partner commission {money(line.commission_amount)} to <MemberNameLink memberNumber={line.commission_member_number}>{line.commission_member_number}</MemberNameLink></div>
                  )}
                </div>
                <div style={{ textAlign: 'right' }}>
                  <span style={{ opacity: ertNote && ertNote.color === PENDING_COLOR ? 0.55 : 1 }}>{money(line.ert_share)}</span>
                  {ertNote && <span style={{ ...shareNoteStyle, color: ertNote.color }}>{ertNote.text}</span>}
                </div>
                <div style={{ textAlign: 'right' }}>{money(line.vfos_share)}</div>
                <div style={{ textAlign: 'right' }}>
                  <span style={{ opacity: note && note.color === PENDING_COLOR ? 0.55 : 1 }}>{money(line.member_share)}</span>
                  {note && <span style={{ ...shareNoteStyle, color: note.color }}>{note.text}</span>}
                  {line.no_rebate && Number(line.no_rebate_member_share) > 0 && <span style={{ ...shareNoteStyle, color: 'var(--vfo-muted)' }}>{money(line.no_rebate_member_share)} No Rebate, tracked</span>}
                </div>
                <div style={{ textAlign: 'right' }}>{line.deals || 0}</div>
                <div style={{ fontSize: '12px', color: line.transaction_details ? 'var(--vfo-ink-2)' : 'var(--vfo-faint)', lineHeight: 1.45, overflowWrap: 'anywhere' }}>{line.transaction_details || '—'}</div>
                <div style={{ textAlign: 'right' }}><StatusPill label={m.label} color={m.color} /></div>
              </div>
            )
          })}
          {request.payment_status === 'pending' && request.account && (
            <div style={{ marginTop: '14px', padding: '14px 16px', background: 'var(--vfo-card)', border: '1px solid var(--vfo-border-soft)', borderRadius: '10px' }}>
              <div style={{ fontSize: '10.5px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '1px', color: 'var(--vfo-muted)', marginBottom: '12px' }}>{isUnpaidDirect(request) ? 'Bank transfer account — no email was sent' : 'House account — give these to the specialist'}</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '14px' }}>
                <CopyField label="Bank name" value={request.account.bank_name} />
                <CopyField label="Routing number" value={request.account.routing_number} />
                <CopyField label="Account number" value={request.account.account_number} />
                <CopyField label="Account holder" value={request.account.holder_name} />
              </div>
            </div>
          )}
          {request.payment_status === 'denied' && (
            <div style={{ marginTop: '14px', fontSize: '13px', color: 'var(--vfo-ink-2)' }}>
              Denied{request.intercompany_answered_by ? ` by ${request.intercompany_answered_by}` : ''}{request.intercompany_answered_at ? ` on ${formatDate(request.intercompany_answered_at)}` : ''}. Reason: {request.intercompany_deny_reason || 'none given'}
            </div>
          )}
          {actions && <div style={{ marginTop: '14px' }}>{actions({ request })}</div>}
        </div>
  )
}
