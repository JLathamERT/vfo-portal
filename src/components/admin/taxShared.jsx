// Shared helper for the Accounting > VFO Services > Tax Planning views. Flattens
// enriched client_tax_plans rows into per-payment CLEARED entries (retainer +
// implementation — initial retainer + final retainer + implementation on a revised-
// process 3-payment plan), each split into member, tax planner and VFOS revenue. Covers
// both program_id=1 (Tax Priorities) and program_id=4 (Tax Planning).
//
// Each emitted row also carries the payout state of its member / planner / strategic leg
// (memberState, plannerState, strategicState) plus a paymentNote for a payment still in
// flight. VFOS has no payout leg of its own, but a payment that is still clearing has not
// landed as VFOS income either, so the row carries a vfosState for that case. The dollars
// are unchanged — the panels use those states purely to mark which slices have not
// actually left the VFO balance yet.
import { parseNum } from './holisticShared'
import { legState, isTerminalLeg, paymentNoteFor } from './shareLegState'

const PAID = new Set(['succeeded', 'processing', 'check_pending'])

// Revised fee process (2026-08-25). At $31,000 and above the retainer is COLLECTED in
// two payments: initial_retainer_amount at the retainer step, then
// final_retainer_amount. retainer_amount stays the SUM of the two, so it must never be
// booked as one cleared payment. Mirrors the edge constants/tax-fee-process.ts
// isThreePaymentPlan — a legacy or 2-payment row can never carry
// final_retainer_amount, so every such row takes the untouched single-Retainer path
// below.
const KNOWN_FEE_PROCESS_VERSIONS = ['2026-08-25']
// Keyed on FINAL (mirrors the edge constant), never on initial: a 2-payment row CAN
// carry initial_retainer_amount — a Tax 4 amendment below $31,000 converts a plan by
// nulling final only, and a buffer-band plan ($30,000.01-$30,999.99) is written that
// way from the outset — with initial kept as the reversibility marker in both cases.
// Final is the one truthful discriminator.
export function isThreePaymentPlan(r) {
  return KNOWN_FEE_PROCESS_VERSIONS.includes(r?.fee_process_version) && r?.final_retainer_amount != null
}

function programLabel(pid) { return Number(pid) === 4 ? 'Tax Planning' : 'Tax Priorities' }

// The VFOS slice has no leg to pay out, but a payment still in flight has not become VFOS
// income yet either — same in-flight statuses that give the payment its own note.
function vfosStateFor(status) {
  return paymentNoteFor(status) ? { note: 'payment clearing', tone: 'pending' } : null
}

// EVERY share on a tax plan — member, tax planner, strategic partner — is stored as
// DOLLARS OF THE TOTAL engagement, and all three payout legs prorate it by what THIS
// payment actually received (gotcha #252):
//
//   portion = (share / total) * payment,  falling back to share / 2 when total is
//                                         unusable
//
// which is verbatim actions/tax/revshare.ts (member + strategic) and
// utils/tax-planner-payout.ts (planner). One helper for all three, so this panel and the
// money cannot drift apart again.
//
// It replaces two helpers that each assumed the retainer and implementation were EQUAL
// HALVES and so hard-split the share `/ 2`. That held while every plan was a 50:50 pair;
// it stopped holding the moment uneven splits became normal, and on Lorente (plan 91,
// $4,887.50 / $10,112.50) it booked the member $3,750 against the $2,443.75 really
// transferred, the partner $750 against $488.75, and drove the VFO residual to -$590
// which `Math.max(…, 0)` then displayed as a clean $0.00.
//
// The old member helper also carried a `share <= 100 ? percent-of-this-payment` arm.
// That is DELETED, not ported: revshare.ts states "There is no percent interpretation",
// and 0 of 58 live plans store a share small enough to reach it — it was unreachable
// code describing a convention the engine does not implement.
// Client portal licence (portal licensing, unit 4) — the MIRROR of the payout
// engine's utils/client-portal-licence.ts licenceDisbursementFor / revshareBaseFor
// (keep them identical): the disbursement comes off the RETAINER before the split,
// every retainer leg is prorated on retainer - disbursement, and the disbursement is
// VFO PORTAL's own payee (row.licence) — NOT part of the VFOS residual. 0 on every
// plan without a licence.
export function licenceDisbursementFor(plan, paymentKind) {
  if (paymentKind !== 'retainer') return 0
  const d = parseNum(plan?.licence_disbursement)
  return d > 0 ? d : 0
}

// Fee arrangement + final fee below what was collected (2026-10-23) — the MIRROR of
// utils/client-portal-licence.ts (keep them identical). RETAINER: the retainer
// received, capped at the money VFO keeps (less fee_reduction_refund_amount) and, while
// an arrangement is on, at its agreed retainer base. IMPLEMENTATION: the payment
// (capped at an agreed implementation base) PLUS the part of the kept retainer the
// retainer payout did not share, so every party ends at its share of the final fee.
// An ordinary plan gets exactly the old maths.
export function feeArrangementBaseFor(plan, paymentKind) {
  if (plan?.fee_arrangement_active !== true) return null
  const raw = paymentKind === 'retainer' ? plan?.fee_arrangement_retainer_base
    : paymentKind === 'implementation' ? plan?.fee_arrangement_implementation_base : null
  if (raw == null || String(raw).trim() === '') return null
  const n = parseFloat(String(raw).replace(/[,$]/g, ''))
  return Number.isFinite(n) && n >= 0 ? n : null
}

export function feeReductionOwedFor(plan) {
  const n = parseNum(plan?.fee_reduction_refund_amount)
  return n > 0 ? n : 0
}

export function retainerShareGrossFor(plan, payment) {
  // Once the retainer payout has run on an arrangement plan, the figure it used is
  // stamped and is the answer from then on (mirrors the backend).
  const paidOn = plan?.retainer_share_gross_paid
  if (paidOn != null && String(paidOn).trim() !== '') return Math.max(Math.min(parseNum(paidOn), payment), 0)
  let gross = payment
  const owed = feeReductionOwedFor(plan)
  if (owed > 0) gross = Math.min(gross, Math.max(parseNum(plan?.retainer_amount) - owed, 0))
  const agreed = feeArrangementBaseFor(plan, 'retainer')
  if (agreed != null) gross = Math.min(gross, agreed)
  return Math.max(gross, 0)
}

export function retainerRemainderFor(plan) {
  const retainer = parseNum(plan?.retainer_amount)
  if (retainer <= 0) return 0
  const kept = Math.max(retainer - feeReductionOwedFor(plan), 0)
  return Math.round(Math.max(kept - retainerShareGrossFor(plan, retainer), 0) * 100) / 100
}

function shareGrossFor(plan, paymentKind, payment) {
  if (paymentKind === 'retainer') return retainerShareGrossFor(plan, payment)
  if (paymentKind === 'implementation') {
    const agreed = feeArrangementBaseFor(plan, 'implementation')
    return (agreed == null ? payment : Math.min(agreed, payment)) + retainerRemainderFor(plan)
  }
  return payment
}

export function revshareBaseFor(plan, paymentKind, payment) {
  return Math.max(shareGrossFor(plan, paymentKind, payment) - licenceDisbursementFor(plan, paymentKind), 0)
}

function sharePortion(shareRaw, total, amount) {
  if (!(shareRaw > 0)) return 0
  const p = total > 0 ? (shareRaw / total) * amount : shareRaw / 2
  return Math.min(Math.max(p, 0), amount)
}

export function clearedTaxPayments(rows) {
  const out = []
  for (const r of rows || []) {
    const memberRaw = parseNum(r.member_share)
    // Strategic Partner Share (strategic members) and the tax planner share both come
    // out of the VFOS slice, which used to absorb them. retainerIsHistoric mirrors
    // PricingSplitCard's rule: a migrated plan whose retainer was SETTLED on the old
    // two-way system carries a stored split describing the implementation only, so its
    // retainer pays the planner nothing.
    const stratRaw = parseNum(r.strategic_partner_share)
    const label = programLabel(r.program_id)
    const ret = parseNum(r.retainer_amount)
    const imp = parseNum(r.implementation_amount)
    const plannerRaw = parseNum(r.tax_planner_share)
    const total = parseNum(r.total_fee) > 0 ? parseNum(r.total_fee) : ret + imp
    // All three legs, one rule — see sharePortion. Declared together so a future edit
    // to one is visibly an edit to all three.
    const memberPortion = (amt) => sharePortion(memberRaw, total, amt)
    const stratPer = (amt) => sharePortion(stratRaw, total, amt)
    const plannerPortion = (amt) => sharePortion(plannerRaw, total, amt)
    const retainerIsHistoric = !!r.legacy_source && r.retainer_rev_paid === 'N/A — No Share Due'
    const retLicence = licenceDisbursementFor(r, 'retainer')
    const retShareBase = revshareBaseFor(r, 'retainer', ret)
    const implShareBase = revshareBaseFor(r, 'implementation', imp)
    const base = {
      clientName: r.client_name || `Client #${r.client_id}`,
      clientId: r.client_id,
      // Row click → this plan on the client page. The program must ride along (see
      // clientPagePath) or a Tax Planning plan opens on the Holistic tab and is hidden.
      programId: Number(r.program_id) || 1,
      planId: r.id,
      memberNumber: r.member_number || null,
      memberName: r.member_name || '',
      decision: r.member_revenue_decision || null,
      tier: label,
    }

    // A share is due but no planner is allocated: the payout engine stamps
    // "Awaiting Planner Allocation", but the sweep may not have run yet, so an
    // unallocated plan reads as awaiting-planner regardless of what the leg says.
    const plannerUnallocated = r.tax_planner_id == null
    const plannerStateFor = (slice, status, paymentStatus, context) => {
      if (!(slice > 0)) return null
      if (plannerUnallocated && !isTerminalLeg(status)) return { note: 'awaiting planner', tone: 'pending' }
      return legState(status, { paymentStatus, context })
    }

    // 3-payment shape: the retainer step collected initial_retainer_amount only, and NO
    // revenue share fires on it — all three retainer legs pay out once, on the FULL
    // retainer_amount, when the final retainer settles.
    //
    // Every row's Received equals the sum of its columns (Jake 2026-12-07). So the
    // retainer's split is shared between its two payments in proportion to the cash
    // each brought in: the Initial Retainer row carries its part of each share (still
    // awaiting the final retainer until that settles, which is when they all pay), the
    // Final Retainer row the rest. Together they are the whole retainer's split, as before.
    const threePayment = isThreePaymentPlan(r)
    const retainerBlock = threePayment ? `${r.id}-retainer` : null
    const initialAmt = parseNum(r.initial_retainer_amount)
    const initialPart = threePayment && ret > 0 ? Math.min(initialAmt / ret, 1) : 0
    const finalPaid = threePayment && PAID.has(r.final_retainer_status) && parseNum(r.final_retainer_amount) > 0

    if (PAID.has(r.retainer_status) && threePayment && parseNum(r.initial_retainer_amount) > 0) {
      const clearedAt = r.retainer_made_at || r.retainer_invoice_email_sent_at || r.retainer_date
      if (clearedAt) {
        const mi = memberPortion(retShareBase) * initialPart
        const si = stratPer(retShareBase) * initialPart
        const pi = plannerPortion(retShareBase) * initialPart
        // Until the final retainer settles, this payment's shares wait on the client, not
        // lost ('payment clearing' still wins while the cash is in flight). Once it has,
        // they read as the final retainer's legs do, since that is when they all paid.
        const deferred = legState(null, { paymentStatus: r.retainer_status, context: 'tax_retainer' })
        const legOf = (paid, status) => (finalPaid ? legState(paid, { paymentStatus: r.final_retainer_status, context: 'tax_retainer', ...status }) : deferred)
        out.push({
          id: `${r.id}-ret`, kind: 'Initial Retainer', clearedAt, amount: initialAmt, fee: parseNum(r.card_processing_fee),
          member: mi, strategic: si, planner: pi, vfos: initialAmt - mi - si - pi, status: r.retainer_status,
          retainerBlock, sharesDeferred: !finalPaid,
          memberState: mi > 0 ? legOf(r.retainer_rev_paid, { revShare: r.retainer_rev_share }) : null,
          plannerState: pi > 0 ? (finalPaid ? plannerStateFor(pi, r.retainer_planner_paid, r.final_retainer_status, 'tax_retainer') : deferred) : null,
          strategicState: si > 0 ? legOf(r.retainer_strat_paid, {}) : null,
          vfosState: finalPaid ? vfosStateFor(r.retainer_status) : deferred,
          paymentNote: paymentNoteFor(r.retainer_status),
          ...base,
        })
      }
    }

    // The final retainer settles → the whole retainer's split books here, computed on
    // retainer_amount (initial + final) exactly as the payout engine pays it, off the
    // same retainer_* leg columns. Its own RECEIVED is only this payment's cash.
    if (finalPaid) {
      const clearedAt = r.final_retainer_made_at || r.final_retainer_charge_date || r.final_retainer_receipt_email_sent_at
      if (clearedAt) {
        // The rest of the retainer's split (see the Initial Retainer row above).
        const rest = 1 - initialPart
        const mp = memberPortion(retShareBase) * rest
        const sp = stratPer(retShareBase) * rest
        const pp = plannerPortion(retShareBase) * rest
        const finalAmt = parseNum(r.final_retainer_amount)
        // A portal licence's cash is in Elite VFO Income (the note under Received says
        // where it goes), so Received is still the sum of the columns.
        out.push({
          id: `${r.id}-fret`, licence: retLicence, kind: 'Final Retainer', clearedAt, amount: finalAmt, fee: parseNum(r.final_retainer_card_fee),
          member: mp, strategic: sp, planner: pp,
          vfos: finalAmt - mp - sp - pp, status: r.final_retainer_status,
          retainerBlock,
          memberState: legState(r.retainer_rev_paid, { revShare: r.retainer_rev_share, paymentStatus: r.final_retainer_status, context: 'tax_retainer' }),
          plannerState: plannerStateFor(pp, r.retainer_planner_paid, r.final_retainer_status, 'tax_retainer'),
          strategicState: sp > 0 ? legState(r.retainer_strat_paid, { paymentStatus: r.final_retainer_status, context: 'tax_retainer' }) : null,
          vfosState: vfosStateFor(r.final_retainer_status),
          paymentNote: paymentNoteFor(r.final_retainer_status),
          ...base,
        })
      }
    }

    if (PAID.has(r.retainer_status) && !threePayment && ret > 0) {
      const clearedAt = r.retainer_made_at || r.retainer_invoice_email_sent_at || r.retainer_date
      if (clearedAt) {
        const mp = memberPortion(retShareBase)
        const sp = stratPer(retShareBase)
        const pp = retainerIsHistoric ? 0 : plannerPortion(retShareBase)
        out.push({
          id: `${r.id}-ret`, licence: retLicence, kind: 'Retainer', clearedAt, amount: ret, fee: parseNum(r.card_processing_fee), member: mp, strategic: sp, planner: pp,
          // Received = the sum of the columns: a portal licence's cash stays in Elite VFO
          // Income, with the note under Received saying where it goes.
          vfos: ret - mp - sp - pp, status: r.retainer_status,
          // The retainer's revenue share fires on the client's decision after the
          // review, not on the charge — hence its own context. ALL THREE legs fire on
          // that one trigger, so all three carry it: without it a blank strategic leg
          // reads "not yet paid" beside siblings reading "awaiting client decision",
          // which describes the same wait two different ways.
          memberState: legState(r.retainer_rev_paid, { revShare: r.retainer_rev_share, paymentStatus: r.retainer_status, context: 'tax_retainer' }),
          plannerState: plannerStateFor(pp, r.retainer_planner_paid, r.retainer_status, 'tax_retainer'),
          strategicState: sp > 0 ? legState(r.retainer_strat_paid, { paymentStatus: r.retainer_status, context: 'tax_retainer' }) : null,
          vfosState: vfosStateFor(r.retainer_status),
          paymentNote: paymentNoteFor(r.retainer_status),
          ...base,
        })
      }
    }

    if (PAID.has(r.implementation_charge_status) && imp > 0) {
      const clearedAt = r.implementation_charge_date || r.implementation_confirmation_email_sent_at
      if (clearedAt) {
        const mp = memberPortion(implShareBase)
        const sp = stratPer(implShareBase)
        const pp = plannerPortion(implShareBase)
        // With a retainer remainder (a fee arrangement held part of the retainer back)
        // this payout also shares money VFO took in on the retainer row, so VFO's
        // figure here may be negative — clamping it would hide that (#465).
        const vfosImp = retainerRemainderFor(r) > 0 ? Math.round((imp - mp - sp - pp) * 100) / 100 : Math.max(imp - mp - sp - pp, 0)
        out.push({
          id: `${r.id}-imp`, kind: 'Implementation', clearedAt, amount: imp, fee: parseNum(r.implementation_card_fee), member: mp, strategic: sp, planner: pp,
          vfos: vfosImp, status: r.implementation_charge_status,
          memberState: legState(r.implementation_rev_paid, { revShare: r.implementation_rev_share, paymentStatus: r.implementation_charge_status }),
          plannerState: plannerStateFor(pp, r.implementation_planner_paid, r.implementation_charge_status),
          strategicState: sp > 0 ? legState(r.implementation_strat_paid, { paymentStatus: r.implementation_charge_status }) : null,
          vfosState: vfosStateFor(r.implementation_charge_status),
          paymentNote: paymentNoteFor(r.implementation_charge_status),
          ...base,
        })
      }
    }

    // A $0 implementation that still settled shares on the final fee (2026-10-23):
    // the part of the kept retainer the retainer payout held back, paid at the
    // client's Tax 5 Proceed. No money came in, so the row is $0 and VFO's figure is
    // what it hands on out of the retainer it already took in.
    if (r.implementation_settlement_at && !(imp > 0)) {
      const mp = memberPortion(implShareBase)
      const sp = stratPer(implShareBase)
      const pp = plannerPortion(implShareBase)
      out.push({
        id: `${r.id}-settle`, kind: 'Final fee settlement', clearedAt: r.implementation_settlement_at, amount: 0, member: mp, strategic: sp, planner: pp,
        vfos: Math.round((0 - mp - sp - pp) * 100) / 100, status: 'succeeded',
        memberState: legState(r.implementation_rev_paid, { revShare: r.implementation_rev_share, paymentStatus: 'succeeded' }),
        plannerState: plannerStateFor(pp, r.implementation_planner_paid, 'succeeded'),
        strategicState: sp > 0 ? legState(r.implementation_strat_paid, { paymentStatus: 'succeeded' }) : null,
        vfosState: vfosStateFor('succeeded'),
        paymentNote: 'No payment — shares on the final fee',
        ...base,
      })
    }

    // Refunds (2026-12-07): money given back is its own row, in the month it went back,
    // so a period's totals are net of it. Before this the page drew a refunded retainer
    // as money in and nothing ever took it back out.
    //  - A retainer refund (actions/tax/refund.ts) is only ever made BEFORE any retainer
    //    share is paid (it refuses once one has), so the refund takes the retainer row's
    //    shares back off in proportion, and that row's legs read "refunded" instead of
    //    waiting on a payout that will never come.
    //  - A fee-reduction refund gives back part of a retainer whose shares were already
    //    worked out on the reduced fee, so it comes out of Elite VFO Income only.
    const refundAmt = r.refund_status === 'succeeded' ? parseNum(r.refund_amount) : 0
    if (refundAmt > 0 && r.refund_date) {
      const src = out.find(p => p.id === `${r.id}-ret`)
      const f = src && src.amount > 0 ? Math.min(refundAmt / src.amount, 1) : 0
      // Each slice comes back as the exact negative of the retainer row's (in proportion
      // for a partial refund), so a fully refunded retainer nets to $0.00 in every column.
      const back = v => { const x = -((Number(v) || 0) * f); return x === 0 ? 0 : x }
      const m = back(src?.member), sp = back(src?.strategic), pp = back(src?.planner)
      const full = f >= 0.999
      if (src && full) {
        const refunded = { note: 'refunded', tone: null }
        for (const k of ['memberState', 'plannerState', 'strategicState', 'vfosState']) if (src[k]) src[k] = refunded
        src.sharesDeferred = false
      }
      out.push({
        id: `${r.id}-refund`, kind: 'Refund', clearedAt: r.refund_date, amount: -refundAmt, fee: 0,
        member: m, strategic: sp, planner: pp,
        vfos: full ? back(src?.vfos) : -refundAmt - m - sp - pp, status: 'succeeded',
        memberState: null, plannerState: null, strategicState: null, vfosState: null, paymentNote: null,
        ...base,
      })
    }
    const reductionAmt = r.fee_reduction_refund_status === 'succeeded' ? parseNum(r.fee_reduction_refund_amount) : 0
    if (reductionAmt > 0 && r.fee_reduction_refunded_at) {
      out.push({
        id: `${r.id}-feeref`, kind: 'Fee reduction refund', clearedAt: r.fee_reduction_refunded_at, amount: -reductionAmt, fee: 0,
        member: 0, strategic: 0, planner: 0, vfos: -reductionAmt, status: 'succeeded',
        memberState: null, plannerState: null, strategicState: null, vfosState: null, paymentNote: null,
        ...base,
      })
    }
  }
  return out
}
