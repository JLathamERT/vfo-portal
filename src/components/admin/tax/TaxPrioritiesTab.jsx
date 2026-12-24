import { useState, useEffect, useRef, useMemo, cloneElement, Fragment, useLayoutEffect } from 'react'
import DirectPill from '../../shared/DirectPill'
import { callApi, loadCachedAction, getSession, getLastSeen, setLastSeen, getWriteCount } from '../../../lib/api'
import { TaxPlanListSkeleton, TaxPlanTrackSkeleton } from '../../shared/Skeleton'
import { PhaseNotesButton, PhaseNotesPanel, noteInScope, useOpenLinkedNote } from '../../shared/PhaseNotes'
import { answerBox, AutoSteps, ListHeader, noMultiClickSelect, PhaseBadge, PhaseCard, STEP_AMBER, StepAnswer, StepChevron, StepDot, StepRight, StepRow, stepSelect, SubStepRow, TrackEmpty, TrackHero } from '../../shared/TrackKit'
import Tag from '../../shared/Tag'
import { hasStrategicSplit, computeStrategicShares } from '../../../lib/strategicSplits'
import { MEMBER_PAYS_SPLIT_TYPE, memberPaysTaxShares } from '../../../lib/memberPaysSplit'
import StepEmailsChip from '../../shared/StepEmailsChip'
import StepDate from '../../shared/StepDate'
import PricingSplitCard from './PricingSplitCard'
import PersonalTaxFormLink from './PersonalTaxFormLink'
import AgreementResend from './AgreementResend'
import ResendEmailButton, { useResendOptions } from '../../shared/ResendEmailButton'
import ReengageModal from './ReengageModal'
import { CONFIRMATION_CARD_SKIP } from '../../../lib/confirmationStatus'
import { formatDate, formatDateTime } from '../../../lib/dates'
import { makeTaxPlanRules, KNOWN_FEE_PROCESS_VERSIONS, isNewFeeProcess, AMEND_FEE_CODE, AMEND_FEE_TAX5_CODE, isAmendStepTask, amendStage, DEPOSIT_NA_STATUS, DEPOSIT_PROCESSING_STATUS, DEPOSIT_FAILED_STATUS, phaseBadgeToken, phaseShortLabel, implRevShareDone, IMPL_REV_NO_SHARE, tax3PaymentPlan } from './taxPlanRules'
import { TAX_DISPLAY_NAMES, taxDisplayName } from '../../shared/taxDisplayNames'
import { numberTaxIntakeQuestions, TAX_INTAKE_QUESTIONS, taxIntakeQuestionEditable, taxIntakeQuestionShown, formatTaxIntakeMoneyInput, formatTaxIntakeContactList } from '../../member/taxIntakeQuestions'
import { readable } from '../../shared/readableColor'
import { useIsPhone } from '../../../lib/useMediaQuery'
import { btnPrimary, btnSecondary, btnState, btnStep, stepChoice, stepSend, stepStop } from '../../shared/buttonStyles'
import { ChangeStatusModal, PlanStatusBanner, PlanStatusTag, planIsLive } from './TaxPlanStatus'
import { PlanYearModal, StartPlanModal, TaxPlanCard, planTitle } from './TaxPlanCards'
import { retainerShareGrossFor } from '../taxShared'
import { BackLink, cardBox, ChoiceButtons, formInput, tintBox } from '../../shared/ProfileKit'
import { PrioritiesNotStarted } from '../../shared/NotReadyCard'
import { useFlash } from '../../../lib/flash'

// The automated cascade card. The STORED program_client_tasks.name is a lookup
// key on both sides of the wire — the two cards below switch on it, MAP 1 keys
// its email chips by label string (#382) — so it is never renamed. Only what a
// row PRINTS changes, and it changes in one place here and at the backend emit
// (utils/tax-plan-steps.ts displayLabel).
const AUTO_STEP_NAME = 'AI PC Admin'
const AUTO_STEP_LABEL = 'Automated steps'
// Shown on the "Additional information required" step once the review is
// answered — save-task.ts refuses the change with the same wording.
// A locked step's control + a small lock icon. The reason shows AT ONCE in a
// bubble on hover over either, and on a click / tap (the browser's own title
// tooltip waits for the mouse to stop, so nobody saw it). The events sit on the
// wrapper because a disabled <select> fires no mouse events in Chrome.
function LockedControl({ locked, hint, children }) {
  const [hover, setHover] = useState(false)
  const [pinned, setPinned] = useState(false)
  if (!locked) return children
  const open = hover || pinned
  return (
    <span
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => { setHover(false); setPinned(false) }}
      onClick={() => setPinned(v => !v)}
      style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'not-allowed' }}
    >
      <LockedIcon />
      <span style={{ pointerEvents: 'none', display: 'inline-flex' }}>{children}</span>
      {open && (
        <span role="tooltip" style={{ position: 'absolute', top: 'calc(100% + 6px)', right: 0, zIndex: 20, width: 'max-content', maxWidth: '320px', padding: '8px 10px', borderRadius: '8px', background: '#16264a', border: '1px solid rgba(255,255,255,0.18)', color: '#fff', fontSize: '12px', lineHeight: 1.45, fontWeight: 500, whiteSpace: 'normal', boxShadow: '0 4px 14px rgba(0,20,60,0.25)' }}>{hint}</span>
      )}
    </span>
  )
}
const REVIEW_LOCKED_HINT = 'Locked: the tax planner review is complete and can no longer be changed.'
const ADDL_INFO_LOCKED_HINT = 'Locked: the tax planner review is complete. Use "Questions for the client" at the top of this plan to ask the client anything further.'

// Matches the backend invoice money formatting ($X,XXX.XX).
const fmtMoney = (n) => (n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

// Keystroke filter for a plain dollar-amount input: digits and AT MOST one
// decimal point, everything else dropped. The Diron discount field used to take
// free text, so a typed "No" reached parseFloat as NaN and was silently stored
// as no-discount — the admin saw their answer accepted and it went nowhere.
// Letters can no longer be typed at all, which is the honest version of that.
// Deliberately NOT a parse: it returns the STRING so a half-typed "12." keeps
// its point while the admin is still typing.
const moneyDigitsOnly = (raw) => {
  const cleaned = String(raw ?? '').replace(/[^0-9.]/g, '')
  const [whole, ...rest] = cleaned.split('.')
  return rest.length ? `${whole}.${rest.join('')}` : whole
}

// Revised fee process (2026-08-25): the fee is driven by ONE number, the total.
// This mirrors the edge repo's constants/tax-fee-process.ts splitFeeCents /
// deriveFeeSplit byte for byte — arithmetic in whole cents so retainer +
// implementation === total and initial + final === retainer exactly. DISPLAY
// ONLY: the server re-derives every payable amount from the submitted total and
// ignores anything computed here, so the two must never drift. Change both
// together.
//
// THREE BANDS. The plain 50:50 split ENDS at THREE_PAYMENT_THRESHOLD; the
// 3-payment schedule BEGINS at THREE_PAYMENT_MIN. Between them is the BUFFER
// BAND ($30,000.01 - $30,999.99), which is 2 payments with the flat $15,000 as
// the WHOLE retainer — it exists because a 3-payment split there would leave a
// final retainer of a few dollars ($30,119 -> $59.50). A buffer-band plan is
// STORED exactly like one an amendment converted back to 2 payments (initial
// kept, final NULL), so isThreePaymentPlan reads it as 2 payments everywhere and
// the kept initial is what lets a later amendment reaching $31,000 convert it
// to 3.
const MAX_TOTAL_FEE = 60000
const THREE_PAYMENT_THRESHOLD = 30000
const THREE_PAYMENT_MIN = 31000
const INITIAL_RETAINER_FLAT = 15000
const FEE_TOTAL_RANGE_MESSAGE = `Total fee must be greater than $0 and no more than $${MAX_TOTAL_FEE.toLocaleString('en-US')}`
// Member paying on the client's behalf, classic plans (Jake 2026-12-01): the team
// types the client's full price and the member keeps a third, so VFO requests the
// other two thirds. That requested amount is the plan's total fee: the schedule,
// the 3-payment rule and the 50/50 split all run on it, as before. Direct plans
// keep the single box (their 45/45/10 split is taken from the full price).
const MEMBER_PAYS_REQUEST_LABEL = "Amount we're requesting from the member"
// Under the fee box the agreement is drawn from, member paying or not (Jake 2026-12-01).
const AGREEMENT_AMOUNT_NOTE = 'This is the amount shown on the agreement.'
// Under the Undecided projected box, member paying or not (Jake 2026-12-01).
const UNDECIDED_QUOTE_NOTE = 'Only the initial retainer is quoted for now. The rest follows once they commit.'
// Two thirds of the gross, to the cent; the member's third takes the leftover cent.
// Blank stays blank, and anything unparseable is passed through so the range check
// under the requested box refuses it.
function memberPaysRequest(raw) {
  const cleaned = String(raw ?? '').replace(/[$,\s]/g, '')
  if (cleaned === '') return ''
  const grossCents = Math.round(parseFloat(cleaned) * 100)
  if (!Number.isFinite(grossCents) || grossCents <= 0) return cleaned
  return (Math.round((grossCents * 2) / 3) / 100).toFixed(2)
}
function memberPaysKeeps(raw) {
  const net = memberPaysRequest(raw)
  const grossCents = Math.round(parseFloat(String(raw ?? '').replace(/[$,\s]/g, '')) * 100)
  if (net === '' || !Number.isFinite(grossCents) || grossCents <= 0) return null
  return (grossCents - Math.round(parseFloat(net) * 100)) / 100
}

// The client's-price box shown above the requested amount on a member-paying plan.
function MemberGrossField({ label = "Client's price (gross)", hint, value, onChange, readOnly = false, inputStyle, readOnlyInput, labelStyle }) {
  const keeps = memberPaysKeeps(value)
  return (
    <div style={{ marginBottom: '12px' }}>
      <label style={labelStyle}>{label}</label>
      <div style={{ position: 'relative' }}>
        <span style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--vfo-muted)', fontSize: '14px' }}>$</span>
        <input
          value={value}
          onChange={e => onChange(e.target.value)}
          placeholder="0.00"
          readOnly={readOnly}
          style={{ ...(readOnly ? readOnlyInput : inputStyle), paddingLeft: '28px' }}
        />
      </div>
      <div style={{ fontSize: '11px', color: 'var(--vfo-muted)', marginTop: '4px' }}>
        {keeps != null ? `The member keeps $${fmtMoney(keeps)} (1/3). We request the other 2/3 below.` : 'The full price the client is paying. The member keeps 1/3; we request the other 2/3 below.'}
        {hint && !readOnly ? ` ${hint}` : ''}
      </div>
    </div>
  )
}

// clients.id allowed to quote a CUSTOM initial retainer in place of the flat
// $15,000 at the Tax 3 decision — Chris Colby (59481-002). Mirrors the edge
// repo's constants/tax-fee-process.ts CUSTOM_SPLIT_CLIENT_IDS: the server only
// honours a customInitialRetainer for a client on ITS list, so the two must
// never drift. The 50:50 retainer/implementation split of the total is
// unaffected — only the initial/final boundary inside the retainer half moves,
// which is why it is offered on 3-payment totals ONLY: below $31,000 there is no
// final retainer for the boundary to sit against, buffer band included.
// NOTE: unrelated to `splitType === 'Custom'` further down, which is the REVENUE
// split between member / tax planner / VFOS.
const CUSTOM_SPLIT_CLIENT_IDS = [105]
const CUSTOM_INITIAL_RANGE_MESSAGE = 'Must be more than $0 and less than the retainer half'

// Mirrors the edge repo's constants/tax-fee-process.ts KNOWN_FEE_PROCESS_VERSIONS
// / isNewFeeProcess (and taxShared.jsx, which already carries the same list). A
// plan with NULL — or an unrecognised — fee_process_version is on the LEGACY
// process. Legacy plans CAN now amend a fee (amend-fee.ts accepts them and puts
// the whole movement on implementation_amount, leaving the retainer alone), so
// this test no longer decides applicability on its own — see
// isAmendNotApplicable below for the three-way rule that replaced it. What this
// still decides is the SHAPE questions: 3-payment vs 2-payment, and which fee
// schedule the cards render.
// KNOWN_FEE_PROCESS_VERSIONS / isNewFeeProcess now live in ./taxPlanRules.js.

// The two revised-fee-process "amend the fee" steps, matched by their
// status_options sentinels. Stored names are 'Amend fee' (Tax 4) and
// 'Amend implementation fee' (Tax 5b) — the Tax 4 name is ALSO a backend lookup
// key (AMEND_FEE_TASK_NAME, read by the Client decision 1 gate in
// actions/tax/postreview-decision.ts), so neither name is matched here (#392).
// AMEND_FEE_CODE / AMEND_FEE_TAX5_CODE / isAmendStepTask / amendStage: ./taxPlanRules.js.

// The whole-cents core, mirroring the edge splitFeeCents(). No range check —
// deriveFeeSplit below owns that, exactly as on the server.
function splitFeeCents(cents) {
  const threePayment = cents >= THREE_PAYMENT_MIN * 100
  const bufferBand = cents > THREE_PAYMENT_THRESHOLD * 100 && !threePayment
  if (bufferBand) {
    const retainerCents = INITIAL_RETAINER_FLAT * 100
    return {
      threePayment: false,
      bufferBand: true,
      retainerCents,
      implementationCents: cents - retainerCents,
      initialCents: retainerCents,
      finalCents: null,
    }
  }
  const retainerCents = Math.round(cents / 2)
  const initialCents = threePayment ? INITIAL_RETAINER_FLAT * 100 : null
  return {
    threePayment,
    bufferBand: false,
    retainerCents,
    implementationCents: cents - retainerCents,
    initialCents,
    finalCents: initialCents === null ? null : retainerCents - initialCents,
  }
}

// customInitial (DOLLARS, optional) moves the initial/final boundary inside the
// retainer half — the total, the retainer half and the implementation fee are
// untouched by it. It is 3-PAYMENT-ONLY: a buffer-band total has no
// initial/final boundary to move, so it refuses like a plain 2-payment total.
// Mirrors the edge deriveFeeSplit's second argument, except that every case it
// THROWS on returns null here (this file's invalid convention): total out of
// range, a custom initial on a non-3-payment total, or a custom initial outside
// 0 < x < the retainer half.
function deriveFeeSplit(total, customInitial) {
  const cents = Math.round(Number(total) * 100)
  if (!Number.isFinite(cents) || cents <= 0 || cents > MAX_TOTAL_FEE * 100) return null
  const shape = splitFeeCents(cents)
  const wantsCustom = customInitial !== undefined && customInitial !== null
  if (wantsCustom) {
    if (!shape.threePayment) return null
    const retainerCents = shape.retainerCents
    const customInitialCents = Math.round(Number(customInitial) * 100)
    if (!Number.isFinite(customInitialCents) || customInitialCents <= 0 || customInitialCents >= retainerCents) return null
    return {
      total: cents / 100,
      retainer: retainerCents / 100,
      implementation: shape.implementationCents / 100,
      initialRetainer: customInitialCents / 100,
      finalRetainer: (retainerCents - customInitialCents) / 100,
      threePayment: true,
      bufferBand: false,
    }
  }
  return {
    total: cents / 100,
    retainer: shape.retainerCents / 100,
    implementation: shape.implementationCents / 100,
    initialRetainer: shape.initialCents === null ? null : shape.initialCents / 100,
    finalRetainer: shape.finalCents === null ? null : shape.finalCents / 100,
    threePayment: shape.threePayment,
    bufferBand: shape.bufferBand,
  }
}

// null for anything the server would reject (blank, non-numeric, <= 0, > max) —
// which is also the signal every caller uses to disable its submit button.
// rawCustom is the optional custom initial retainer: leave it undefined for the
// flat-$15,000 schedule (every caller but the allowlisted Tax 3 form). A blank
// or non-numeric rawCustom is INVALID (null), never a silent fall back to flat.
function feeSplitFromInput(raw, rawCustom) {
  const cleaned = String(raw ?? '').replace(/[$,\s]/g, '')
  if (cleaned === '') return null
  if (rawCustom === undefined || rawCustom === null) return deriveFeeSplit(parseFloat(cleaned))
  const cleanedCustom = String(rawCustom).replace(/[$,\s]/g, '')
  if (cleanedCustom === '') return null
  return deriveFeeSplit(parseFloat(cleaned), parseFloat(cleanedCustom))
}

// ── Fee amendment (Tax 4 / Tax 5 "Amend fee" steps) ────────────────────────
// Everything below MIRRORS the edge repo's actions/tax/amend-fee.ts. The server
// is authoritative — it re-derives every payable amount from the submitted total
// and ignores anything computed here — so this exists purely so the admin sees
// the same numbers and the same refusal the server would produce. Change both
// together; a divergence shows up as a card that previews a schedule the submit
// then rejects.
//
// toCents is byte-for-byte amend-fee.ts's toCents(): a non-numeric string lands
// on 0 and is then rejected by the range test, so both sides refuse identically.
const amendToCents = (v) => {
  const n = parseFloat(String(v ?? '0').replace(/[,$\s]/g, ''))
  return Number.isFinite(n) ? Math.round(n * 100) : 0
}
const fmtUsdCents = (cents) => `$${fmtMoney(cents / 100)}`
// amend-fee.ts's range message, verbatim (it ends in a period; the Tax 3 form's
// FEE_TOTAL_RANGE_MESSAGE above does not, and they are shown in different cards).
const AMEND_RANGE_MESSAGE = `Total fee must be greater than $0 and no more than $${MAX_TOTAL_FEE.toLocaleString('en-US')}.`

// Is this a 3-payment (initial + final retainer) plan? Same test as the edge
// repo's isThreePaymentPlan — keyed on FINAL, because two different 2-payment
// shapes carry an initial_retainer_amount: a plan a Tax 4 amendment below
// $31,000 converted (final nulled, initial kept as the marker that lets a later
// amendment reaching $31,000 convert back), and a BUFFER-BAND plan, which is
// written that way from the outset.
const isThreePaymentPlan = (pl) => isNewFeeProcess(pl) && pl?.final_retainer_amount != null

// The plan's CURRENT payment schedule, in the shape FeeBreakdown renders.
// Deliberately reads the STORED columns rather than re-deriving from the total:
// after an amendment a 3-payment plan can sit at a total deriveFeeSplit would
// call 2-payment (or the reverse), while the stored columns still say what is
// actually being collected. Returns null when the plan has no total (nothing to
// show).
function planFeeSchedule(pl) {
  const totalCents = amendToCents(pl?.total_fee)
  if (totalCents <= 0) return null
  const threePayment = isThreePaymentPlan(pl)
  return {
    total: totalCents / 100,
    retainer: amendToCents(pl?.retainer_amount) / 100,
    implementation: amendToCents(pl?.implementation_amount) / 100,
    initialRetainer: threePayment ? amendToCents(pl?.initial_retainer_amount) / 100 : null,
    finalRetainer: threePayment ? amendToCents(pl?.final_retainer_amount) / 100 : null,
    threePayment,
    // A final fee below what was collected (2026-10-23): the refund owed, and
    // whether the superadmin has issued it yet.
    refundOwed: amendToCents(pl?.fee_reduction_refund_amount) / 100,
    refundIssued: pl?.fee_reduction_refund_status === 'succeeded' || pl?.fee_reduction_refund_status === 'pending',
  }
}

// What the server WOULD store for `rawTotal` at this stage, or the error it
// would return. Mirrors amend-fee.ts's derivation branch for branch:
//
//   tax4 + an already-paid initial retainer, new total >= $31,000 -> the 50:50
//     split is RE-DERIVED from the new total and the already-paid initial
//     retainer is subtracted out of the retainer half, so only the FINAL
//     retainer and the implementation fee move. Refused when that would drive
//     the final retainer negative (i.e. below 2x the paid initial).
//   tax4 + an already-paid initial retainer, new total < $31,000 -> the plan is
//     2 payments: the paid initial becomes the whole retainer and the rest is
//     the implementation fee. That covers both a plain <= $30,000 total and one
//     inside the $30,000-$31,000 buffer band, which store identically.
//   every other shape (tax4 + 2-payment, tax5 either) -> the retainer side is
//     settled and untouchable, so the whole movement lands on the implementation
//     fee. $0.00 EXACTLY is allowed (the retainer already paid covers the whole
//     amended fee, so nothing further is due from the client); only a total BELOW
//     the settled retainer is refused.
//   both -> $0 < total <= MAX_TOTAL_FEE.
//
// Returns { empty: true } for a blank input (the not-yet-typed state — no error,
// no preview), { error } for anything the server would refuse, else { split }.
// amend-fee.ts's "money that has moved cannot be taken back" refusal: once a
// retainer revenue-share leg has paid, the retainer it was worked out on may not
// shrink under it. `keptCents` is what VFO would keep of the retainer after the
// amendment.
function sharedRefusal(pl, keptCents) {
  const paid = [pl?.retainer_rev_paid, pl?.retainer_planner_paid, pl?.retainer_strat_paid].some(s => s === 'Yes' || s === 'Money Mapping')
  if (!paid) return null
  const sharedOn = retainerShareGrossFor(pl, amendToCents(pl?.retainer_amount) / 100)
  if (keptCents / 100 < sharedOn - 0.005) {
    return `Revenue shares were already paid on ${fmtUsdCents(Math.round(sharedOn * 100))} of the retainer, so the final fee cannot be lower than ${fmtUsdCents(Math.round(sharedOn * 100))}.`
  }
  return null
}

// Tracy + the superadmins may change a fee after its decision email went out,
// while the client has not clicked (amend-fee.ts sentDecision1Blocker /
// sentDecision2Blocker, Jake 2026-12-24). Mirrors those two exactly.
function sentFeeReopenable(pl, stage) {
  if (stage === 'tax4') {
    return ['Continue - Revenue Share', 'Undecided'].includes(pl?.post_review_decision)
      && !pl?.post_review_client_decision && !pl?.reengaged_at && pl?.refund_status !== 'succeeded'
  }
  return ['Proceed', 'Undecided'].includes(pl?.implementation_decision)
    && !pl?.implementation_final_decision
    && !['processing', 'succeeded', 'cancelled'].includes(pl?.implementation_charge_status)
}

// belowOk: a total below what was collected is allowed (a refund owed) on a fee
// arrangement plan, or when Tracy / a superadmin sets it (amend-fee.ts belowAllowed).
function amendFeePreview(pl, stage, rawTotal, belowOk = pl?.fee_arrangement_active === true) {
  if (String(rawTotal ?? '').trim() === '') return { empty: true }
  const newTotalCents = amendToCents(rawTotal)
  if (newTotalCents <= 0 || newTotalCents > MAX_TOTAL_FEE * 100) return { error: AMEND_RANGE_MESSAGE }

  const threePayment = isThreePaymentPlan(pl)
  const initialCents = amendToCents(pl?.initial_retainer_amount)
  const retainerCents = amendToCents(pl?.retainer_amount)

  // Keyed on the initial retainer having been the collected payment (mirrors
  // amend-fee.ts) — true for a live 3-payment plan AND a converted one, so the
  // conversion is reversible in both directions until Client decision 1 is sent.
  if (stage === 'tax4' && initialCents > 0) {
    if (newTotalCents >= THREE_PAYMENT_MIN * 100) {
      const newRetainerCents = Math.round(newTotalCents / 2)
      const newImplCents = newTotalCents - newRetainerCents
      const newFinalCents = newRetainerCents - initialCents
      if (newFinalCents <= 0) {
        return { error: `Total must be more than $${(initialCents * 2 / 100).toLocaleString('en-US')} — the initial retainer of ${fmtUsdCents(initialCents)} is already paid` }
      }
      return {
        split: {
          total: newTotalCents / 100,
          // retainer_amount is DEFINED as initial + final on a 3-payment plan, and
          // amend-fee.ts writes it that way — not as round(total/2) — so the
          // preview must show the same sum.
          retainer: (initialCents + newFinalCents) / 100,
          implementation: newImplCents / 100,
          initialRetainer: initialCents / 100,
          finalRetainer: newFinalCents / 100,
          threePayment: true,
        },
      }
    }
    // Below $31,000 — at or below $30,000, or inside the $30,000-$31,000 buffer
    // band — the plan CONVERTS to 2 payments (mirrors amend-fee.ts): the paid
    // initial retainer becomes the whole retainer, there is no final retainer any
    // more, and the reduction lands on the implementation fee.
    // At or below the initial retainer already paid: refused, unless the plan's
    // fee arrangement is on (2026-10-23) — then $0.00 implementation and the
    // difference RECORDED as a refund owed. Mirrors amend-fee.ts.
    if (newTotalCents <= initialCents && !belowOk) {
      return { error: `Total must be more than the initial retainer of ${fmtUsdCents(initialCents)} already paid` }
    }
    const owedCents = Math.max(initialCents - newTotalCents, 0)
    const refused = sharedRefusal(pl, initialCents - owedCents)
    if (refused) return { error: refused }
    return {
      converts: true,
      refundOwed: owedCents / 100,
      split: {
        total: newTotalCents / 100,
        retainer: initialCents / 100,
        implementation: Math.max(newTotalCents - initialCents, 0) / 100,
        initialRetainer: null,
        finalRetainer: null,
        threePayment: false,
        refundOwed: owedCents / 100,
      },
    }
  }

  // $0.00 exactly is allowed (mirrors amend-fee.ts): the retainer already paid
  // covers the whole amended fee and nothing further is due. BELOW it (2026-10-23)
  // the implementation fee stays $0.00 and the difference is RECORDED as a refund
  // owed — nothing is refunded by the amendment.
  // After a fee-cut refund has gone out (Jake, 2026-12-24): the fee can only go back
  // up, the implementation fee is the new total less what VFO kept, and the refund
  // stays on the schedule as issued.
  const refundedCents = ['succeeded', 'pending'].includes(pl?.fee_reduction_refund_status)
    ? amendToCents(pl?.fee_reduction_refund_amount)
    : 0
  if (refundedCents > 0) {
    const keptCents = retainerCents - refundedCents
    if (newTotalCents < keptCents) return { error: `The fee cannot go below the ${fmtUsdCents(keptCents)} VFO kept after the refund.` }
    return {
      refundOwed: 0,
      split: {
        refundOwed: refundedCents / 100,
        refundIssued: true,
        total: newTotalCents / 100,
        retainer: retainerCents / 100,
        implementation: (newTotalCents - keptCents) / 100,
        initialRetainer: null,
        finalRetainer: null,
        threePayment: false,
      },
    }
  }
  if (newTotalCents < retainerCents && !belowOk) {
    return { error: 'Total cannot be less than the retainer already paid' }
  }
  const newImplCents = Math.max(newTotalCents - retainerCents, 0)
  const owedCents = Math.max(retainerCents - newTotalCents, 0)
  const refused = sharedRefusal(pl, retainerCents - owedCents)
  if (refused) return { error: refused }
  return {
    refundOwed: owedCents / 100,
    split: {
      refundOwed: owedCents / 100,
      total: newTotalCents / 100,
      retainer: retainerCents / 100,
      implementation: newImplCents / 100,
      initialRetainer: threePayment ? initialCents / 100 : null,
      finalRetainer: threePayment ? amendToCents(pl?.final_retainer_amount) / 100 : null,
      threePayment,
    },
  }
}

// A completed Tax 3 form stored BEFORE this process shipped carries its own
// retainer/implementation amounts, which are not necessarily a 50/50 split of the
// total — so those rows must keep rendering the two stored amounts verbatim.
// Presence of either key is the discriminator; new submissions send the total only.
const isLegacyFeeNotes = (existing) =>
  existing?.retainerPayment !== undefined || existing?.implementationFee !== undefined

const feeRowStyle = (strong) => ({ display: 'flex', justifyContent: 'space-between', fontSize: '13px', color: 'var(--vfo-ink)', marginBottom: '4px', fontWeight: strong ? 700 : 400 })

// Read-only mirror of what the server will derive. `projected` (the Undecided
// quote) shows the same full schedule — only the labels/total header differ —
// so the rows always sum to the total on screen; the client-facing email still
// quotes just the initial retainer.
function FeeBreakdown({ split, projected = false, paidFlags = null }) {
  // "(50%)" only when it is actually true — an amended or converted schedule is
  // no longer an even split, and printing the suffix there would be a false claim.
  const isHalf = Math.abs((split.retainer ?? 0) * 2 - (split.total ?? 0)) < 0.01
  const pct = isHalf ? ' (50%)' : ''
  const rows = split.threePayment
    ? [['Initial Retainer', split.initialRetainer, 'initial'], ['Final Retainer', split.finalRetainer, 'final'], [`Implementation Fee${pct}`, split.implementation, 'implementation']]
    : projected
      ? [['Initial Retainer', split.retainer, 'retainer'], [`Implementation Fee${pct}`, split.implementation, 'implementation']]
      : [[`Retainer${pct}`, split.retainer, 'retainer'], [`Implementation Fee${pct}`, split.implementation, 'implementation']]
  // A fee cut below what was collected (Jake, 2026-12-24): the retainer line says it
  // is what was PAID, and the refund sits right under it, so the rows read
  // paid - refunded + implementation = total.
  const refundRow = split.refundOwed > 0 && !projected
  if (refundRow) {
    const implAt = rows.findIndex(r => r[2] === 'implementation')
    if (!split.threePayment) rows[0] = ['Retainer paid', rows[0][1], rows[0][2]]
    rows.splice(implAt < 0 ? rows.length : implAt, 0, [split.refundIssued ? 'Refunded to the client' : 'Refund owed to the client (not issued)', -split.refundOwed, 'refund'])
  }
  return (
    <div style={{ marginTop: '10px', padding: '10px 12px', background: 'var(--vfo-tint)', borderRadius: '8px', border: '1px solid var(--vfo-border-chip)' }}>
      <div style={{ fontSize: '11px', color: 'var(--vfo-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '8px' }}>Derived payment schedule</div>
      {rows.map(([label, amount, key]) => key === 'refund' ? (
        <div key={label} style={{ ...feeRowStyle(false), color: '#e06717' }}>
          <span>{label}</span><span>-${fmtMoney(-amount)}</span>
        </div>
      ) : (
        <div key={label} style={feeRowStyle(false)}>
          <span>
            {label}
            {paidFlags?.[key] && <span style={{ marginLeft: '7px', padding: '1px 7px', borderRadius: '999px', background: '#e7f5ee', color: '#1a7f5a', fontSize: '10px', fontWeight: 700 }}>Paid</span>}
          </span>
          <span>${fmtMoney(amount)}</span>
        </div>
      ))}
      <div style={{ ...feeRowStyle(true), borderTop: '1px solid var(--vfo-border-chip)', paddingTop: '6px', marginTop: '6px' }}>
        <span>{projected ? 'Projected Total' : 'Total'}</span><span>${fmtMoney(split.total)}</span>
      </div>
      {split.threePayment && (
        <div style={{ fontSize: '11px', color: 'var(--vfo-muted)', marginTop: '6px' }}>
          At ${THREE_PAYMENT_MIN.toLocaleString('en-US')} and above the retainer is collected in two payments — three payments in total.
        </div>
      )}
      {split.bufferBand && (
        <div style={{ fontSize: '11px', color: 'var(--vfo-muted)', marginTop: '6px' }}>
          Between ${THREE_PAYMENT_THRESHOLD.toLocaleString('en-US')} and ${THREE_PAYMENT_MIN.toLocaleString('en-US')} the retainer is the flat ${INITIAL_RETAINER_FLAT.toLocaleString('en-US')} and the remainder is the implementation fee.
        </div>
      )}
    </div>
  )
}

// Completion dates on the tax track are DISPLAY ONLY (both programs): the date
// is whatever the save recorded and is never hand-edited (flows/tax-planning.md),
// so every Tax row passes the shared StepDate `readOnly` — the same 122px slot as
// the editable dates on the other tracks, so the columns line up.
// A timestamp as its Eastern calendar date, YYYY-MM-DD (the shape StepDate reads).
const etDateOnly = (iso) => {
  if (!iso) return ''
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
}

// Tax planner display name with certifications (professional designations) appended
// as a comma suffix: "Carson Grover, EA, CPA". DISPLAY ONLY — the value saved to the
// task status / tax_allocate_planner stays the plain full name. Module scope so the
// nested track view can use it without prop threading (gotcha #193).
const plannerPlainName = (pl) => `${pl?.first_name || ''} ${pl?.last_name || ''}`.trim()
const plannerCerts = (pl) => Array.isArray(pl?.certifications) ? pl.certifications.map(c => String(c || '').trim()).filter(Boolean) : []
const plannerDisplayName = (pl) => [plannerPlainName(pl), ...plannerCerts(pl)].filter(Boolean).join(', ')

// Tax-planner portal: the ONLY steps a planner may interact with. Mirrors the
// backend tax_save_task whitelist (PLANNER_EDITABLE_TASK_NAMES) plus the
// allocation step, which also calls tax_allocate_planner (a Team Member hands the
// plan to the Tax Planner who will run it). Every other step stays fully visible
// but locked (non-clickable) for planners. Names match program_client_tasks.name
// verbatim, identical across programs 1 and 4.
//
// 'Detailed tax plan meeting confirmation email' was on this list until
// 2026-08-18 and is REMOVED: that step became a VFO-team (Tray) step, and its
// action-required bell now goes to Tray. It saved through its own automation
// endpoint rather than tax_save_task, so the real boundary is the edge repo's
// constants/role-gates.ts, which no longer lists
// automation_TAX_highlevelmeeting_confirm for planners — a planner call 403s.
// Dropping the name is the ONLY frontend change needed: the row then falls to the
// standard plannerMode wrapper at the end of renderTask like every other
// non-whitelisted step — fully visible, cursor:not-allowed, pointerEvents:'none'
// (#262/#263) — which takes the Reschedule button with it.
const PLANNER_EDITABLE_TASK_NAMES = new Set([
  'Additional information required',
  'Allocate Team Member / Tax Planner',
  'Assess tax planning opportunities (and enter presentation details)',
  'Detailed tax plan presentation',
  'Client decision 1',
  'Client decision 2',
  'Tax planner review complete',
  'VFO specialist introductions / discussions',
  'Confirm ready for implementation',
  'Implementation decision',
  'ATP works with client & specialist to confirm implementation going to plan',
  'Specialist confirms implementation completed',
  'Specialist confirms VFOS Gross Rev',
  'PC confirms receipt of VFOS Gross Rev',
  // Added 2026-09-03 — see the AmendFeeStep header comment. These two save
  // through automation_TAX_amend_fee AND a following tax_save_task, so all three
  // #262 surfaces had to move together. Names are exact-matched against
  // program_client_tasks.name; the card itself is still located by its
  // status_options sentinel (#392), so a rename must touch this set too.
  'Amend fee',
  'Amend implementation fee',
])
// Phase 5f (2026-09-21): a planner may ALSO run two Tax 3 surfaces, but only on
// a Direct plan — the "Client tax planning decision" step and the Automated-steps
// card that hosts its two Undecided follow-ups. Cross-repo contract with
// actions/tax/save-task.ts (the DIRECT_PLANNER_TASK_NAME exception beside
// PLANNER_EDITABLE_TASK_NAMES) and constants/role-gates.ts (the four Direct-only
// planner actions). The name set above stays unconditional: on a classic plan
// both surfaces 403.
// Tax 6 ownership by specialist (2026-10-02). Step 3 of every specialist block
// belongs to VFOS (the member on Direct) unless that specialist is the plan
// group's linked specialist (Tax Planning Partners -> Linked specialist), when
// it is the Tax Team's. Step 4 is VFOS's under every specialist (2026-10-20).
// `group_linked` comes from tax_load_specialists.
// CROSS-REPO CONTRACT with utils/tax6-ownership.ts (the save-task.ts /
// direct-save-task.ts boundary and the step machine's owner).
const TAX6_VFOS_STEP_NAMES = new Set(['Specialist confirms VFOS Gross Rev', 'PC confirms receipt of VFOS Gross Rev'])
const TAX6_ALWAYS_VFOS_STEP_NAMES = new Set(['PC confirms receipt of VFOS Gross Rev'])
const isTax6VfosStep = (task, spec) => TAX6_VFOS_STEP_NAMES.has(task?.name) && !!spec && (TAX6_ALWAYS_VFOS_STEP_NAMES.has(task?.name) || !spec.group_linked)
const isPlannerEditable = (task, phase = null, direct = false, spec = null) => !isTax6VfosStep(task, spec) && (
  PLANNER_EDITABLE_TASK_NAMES.has(task?.name)
  || (direct && (
    (task?.status_options === 'enter_details' && task?.name === 'Client tax planning decision')
    || (task?.name === 'AI PC Admin' && phase?.name === 'Tax 3 - ROI Meeting')
  ))
)

// DIRECT route (unit 2 phase 5): the steps the MEMBER runs on their own Direct
// plan — every VFO-team step; the tax-planning-team steps stay visible but
// locked. CROSS-REPO CONTRACT with actions/tax/save-task.ts
// DIRECT_MEMBER_EDITABLE (the #339 family): the sentinel-keyed entries and the
// two names mirror that allowlist exactly (sentinel first, then exact name, the
// same precedence tax_direct_save_task resolves in), and the remaining sentinels
// are the steps whose saves go through their own tax_direct_* action rather than
// a step-row write. A step here escapes the lock wrapper and the member
// catch-all rows; a step absent here renders inert with the lock hint its
// OWNER dictates (lockHintFor). Widening either side alone is a regression.
//
// Phase 5f removed three sentinels and the whole namesInPhase mechanism: the Tax
// 3 decision (enter_details) is the allocated Tax Planner's on Direct, both amend
// steps are the Tax Planning Team's, and with the decision gone the Tax 3
// Automated-steps card no longer hosts anything the member runs.
const DIRECT_EDITABLE_TASKS = {
  // status_options -> required task name (null = any name under that sentinel)
  sentinels: {
    tax_returns_request: null,
    tax_refund: null,
    tax_3_decision: null,
    tax_generate_presentation: null,
    tax_presentation_link: null,
    tax_hlm_confirm: null,
  },
  // Generic dropdown steps, matched by exact name; statuses come from the
  // task's own status_options.
  names: ['Client risk profile complete', 'ROI Presentation'],
}
// Rapid Route (2026-09-25). DISPLAY ONLY — the stored names are lookup keys
// (#382/#540). Keyed by status_options sentinel; mirrors RAPID_STEP_LABELS in
// utils/tax-plan-steps.ts (#339). The status is the booking step's row value
// after a confirm_rapid send (save-task.ts DIRECT_MEMBER_EDITABLE lists it).
const RAPID_STEP_LABELS = {
  tax_3_decision: 'Rapid Route confirmed - Send Confirmation Email',
  enter_details: 'Send Rapid Route email with video',
}
const RAPID_CONFIRM_STATUS = 'Yes - Rapid Route confirmation email to client'

const isDirectEditable = (task, _phase = null, spec = null) => {
  if (isTax6VfosStep(task, spec)) return true
  const so = task?.status_options
  if (Object.prototype.hasOwnProperty.call(DIRECT_EDITABLE_TASKS.sentinels, so)) {
    const nm = DIRECT_EDITABLE_TASKS.sentinels[so]
    return !nm || nm === task?.name
  }
  return DIRECT_EDITABLE_TASKS.names.includes(task?.name)
}

// admin action -> the member-callable tax_direct_* twin (constants/role-gates.ts
// TAX_DIRECT_MEMBER_ACTIONS). In directMode every call an editable step makes is
// routed through actFor(directMode); anything not mapped keeps its own name.
const DIRECT_ACTION_MAP = {
  automation_TAX_request_returns: 'tax_direct_request_returns',
  automation_TAX_returns_already_have: 'tax_direct_returns_already_have',
  automation_TAX_depositrefund: 'tax_direct_deposit_refund',
  automation_TAX_stopnodeposit: 'tax_direct_stop_no_deposit',
  automation_TAX_readyfortax3: 'tax_direct_readyfortax3',
  automation_TAX_skiproimeeting: 'tax_direct_skiproimeeting',
  tax_set_rapid_route: 'tax_direct_set_rapid_route',
  tax_generate_presentation: 'tax_direct_generate_presentation',
  tax_presentation_downloaded: 'tax_direct_presentation_downloaded',
  automation_TAX_presentation_schedule: 'tax_direct_presentation_schedule',
  automation_TAX_highlevelmeeting_confirm: 'tax_direct_highlevelmeeting_confirm',
  tax_client_question_ask: 'tax_direct_client_question_ask',
  tax_client_questions_load: 'tax_direct_client_questions_load',
  tax_save_task: 'tax_direct_save_task',
  tax_plan_status_load: 'tax_direct_plan_status_load',
  tax_plan_status_set: 'tax_direct_plan_status_set',
}
const actFor = (directMode) => (name) => (directMode ? DIRECT_ACTION_MAP[name] || name : name)

// Who OWNS each step. Cross-repo contract with utils/tax-plan-steps.ts
// Step.owner (#339): the backend names Tray / Tracy / Admin / PF (all VFO
// Services), PLANNER (the Tax Planning Team) and Client. Match by
// status_options sentinel first, then exact task name — the same precedence
// isDirectEditable uses. Drives the owner chip beside every step name and the
// wording of both lock tooltips, so a step whose owner changes server-side must
// change here in the same breath.
const STEP_OWNER = {
  sentinels: {
    tax_deposit_pi: 'vfos', tax_returns_request: 'vfos', tax_planner_select: 'vfos', tax_refund: 'vfos',
    tax_3_decision: 'vfos', tax_generate_presentation: 'vfos', tax_presentation_link: 'vfos',
    enter_details: 'vfos', tax_hlm_confirm: 'vfos', [AMEND_FEE_CODE]: 'team', [AMEND_FEE_TAX5_CODE]: 'team',
    tax_continue_stop: 'team', tax_implement_decision: 'team', specialist_select: 'team', tax_dd_implementation: 'team',
  },
  names: {
    'Client risk profile complete': 'vfos', 'ROI Presentation': 'vfos',
    'Additional information required': 'team', 'Tax planner review complete': 'team',
    'Detailed tax plan presentation': 'team', 'Client decision 2': 'team',
    'Assess tax planning opportunities (and enter presentation details)': 'team',
  },
}
// The 'auto' cascade cards are the system's, not a person's. The two "AI PC
// Admin" cards (Tax 3 / Tax 5b) say so out loud since 2026-09-21 — they render
// as "Automated steps" with a grey Automated chip — while every OTHER auto row
// stays chip-less. The two phases that run one row PER ALLOCATED SPECIALIST are
// the Tax Planning Team's whatever the row is called, which is what the phase
// fallback covers (tax-plan-steps.ts pushes PLANNER for every step in both).
// Phase 5f (2026-09-21): on a DIRECT plan these three steps are the Tax Planning
// Team's, not VFO Services' — the backend dropped them from
// actions/tax/save-task.ts DIRECT_MEMBER_EDITABLE the same day, so the member has
// no path to any of them. On a classic plan all three stay VFOS.
const DIRECT_TEAM_SENTINELS = new Set(['enter_details', AMEND_FEE_CODE, AMEND_FEE_TAX5_CODE])
const stepOwner = (task, phase = null, direct = false, spec = null) => {
  const so = task?.status_options
  if (task?.name === AUTO_STEP_NAME) return 'auto'
  if (isTax6VfosStep(task, spec)) return 'vfos'
  if (so === 'auto') return null
  if (direct && DIRECT_TEAM_SENTINELS.has(so)) return 'team'
  if (Object.prototype.hasOwnProperty.call(STEP_OWNER.sentinels, so)) return STEP_OWNER.sentinels[so]
  if (STEP_OWNER.names[task?.name]) return STEP_OWNER.names[task.name]
  if (phase?.name === TAX5A_PHASE || phase?.name === 'Tax 6 - Implementation') return 'team'
  return null
}
const lockHintFor = (owner) => (
  owner === 'team' ? 'Handled by the Tax Planning Team'
    : owner === 'vfos' ? 'Handled by VFO Services'
      : owner === 'client' ? 'Completed by the client'
        : 'Not available on this view'
)

// The allocation step, matched exactly as its renderer does. It is the one step
// whose progress status is a PERSON'S NAME rather than a status vocabulary word,
// so the generic read-only row further down cannot colour it — it must always
// reach its own branch, on every surface.
const isAllocTask = (task) => task?.status_options === 'tax_planner_select'
  || task?.name === 'Allocate Team Member / Tax Planner'
  || task?.name === 'Allocate to Advanced Tax Planner'

// Diron Insley — his clients get a display-only invoice discount (mirrors
// backend constants/tax-discount.ts; delete both to retire the special case).
const DISCOUNT_MEMBER_NUMBER = '59073'

// "Custom" — a permanent trailing entry in the Tax 5 specialist picker that
// allocates a row with NO linked expert (expert_id stays null; the backend
// stores the typed name as "Custom - <name>", owning the prefix). The sentinel
// is a string that can never collide with an expert id, and the entry is
// deliberately exempt from the already-allocated dedupe: one plan may carry
// several custom rows. Legacy rows named "Other #N (See notes)" still render.
const OTHER_SPEC_VALUE = '__other__'

// Tax 5 "+ Add Specialist" picker roster + labels.
// Roster: ONLY specialists assigned to the Tax Planning ecosystem (membership
// lives in vfo_ecosystem_assignments, delivered as load_data's `ecosystems`).
// Label: "<tax short bio> - <name>". Bio rule — `ecosystem_content` is the NEW
// array shape ({ ecosystem, short_bio, ... }) and the same ecosystem may repeat,
// so every Tax Planning entry with a non-empty short_bio contributes, in array
// order, joined with " / "; LEGACY rows (null / old object shape) have no
// per-ecosystem bio and fall back to the flat `experts.short_bio`.
// This label rule is MIRRORED server-side in the edge repo's
// actions/tax-planners/portal-experts.ts (which precomputes `tax_bio` for the
// planner portal, where load_data is never called) — change both together.
const TAX_ECOSYSTEM_NAME = 'Tax Planning'

function taxShortBio(e) {
  const stored = e?.ecosystem_content
  if (Array.isArray(stored)) {
    const bios = stored
      .filter(it => it && it.ecosystem === TAX_ECOSYSTEM_NAME && String(it.short_bio ?? '').trim())
      .map(it => String(it.short_bio).trim())
    if (bios.length) return bios.join(' / ')
  }
  return String(e?.short_bio ?? '').trim()
}

function withPickerLabels(rows) {
  return rows
    .map(s => ({ ...s, label: s.label || s.name }))
    .sort((a, b) => String(a.label).toLowerCase().localeCompare(String(b.label).toLowerCase()))
}

function taxSpecialistOptions(specialists, ecosystems, plannerMode) {
  const list = Array.isArray(specialists) ? specialists : []
  if (plannerMode) {
    // The planner roster arrives already ecosystem-filtered with a server-side
    // `tax_bio` — no ecosystem_content is (or should be) in that payload.
    return withPickerLabels(list.map(s => ({ ...s, label: s.tax_bio ? `${s.tax_bio} - ${s.name}` : s.name })))
  }
  const taxIds = new Set((Array.isArray(ecosystems) ? ecosystems : []).filter(a => a?.name === TAX_ECOSYSTEM_NAME).map(a => a.expert_id))
  // Defensive: if the assignment rows never arrived, show the whole roster
  // rather than an empty picker.
  // Admin sessions get the RAW load_data roster — every status, Lost and Removed
  // included — so the picker strips it to Active here. Defensive: a row with no
  // status counts as Active (load_data's non-admin path already ships Active
  // only, and planner rows carry no status at all). This narrows the OPTIONS
  // only; expertBios upstream is still built off the full roster, so a
  // specialist already allocated before they went Lost keeps rendering their
  // "bio - name" on the plan.
  const active = list.filter(s => (s?.status ? String(s.status).toLowerCase() === 'active' : true))
  const scoped = taxIds.size ? active.filter(s => taxIds.has(s.id)) : active
  return withPickerLabels(scoped.map(s => { const bio = taxShortBio(s); return { ...s, label: bio ? `${bio} - ${s.name}` : s.name } }))
}

// A plan belongs to program (plan.program_id || 1): NULL/undefined is legacy
// Holistic (program 1). A program view must render ONLY its own plans —
// tax_load_plans returns every plan for the client regardless of program, so a
// plan opened under the wrong program view drives the wrong plan's chains
// (gotcha #123). NOTE: the backend auto-stamps are no longer program-4-only —
// as of 2026-08-07 tax_returns_received_at stamps BOTH programs (program 4
// unconditionally, Holistic only when tax_returns_requested_at is set), so this
// filter is the UI contract, not a workaround for a one-sided backend (#340).
const plansForProgram = (plans, programId) =>
  (plans || []).filter(p => (p.program_id || 1) === (programId || 1))

// Phase badge tokens come from the phase NAME, never its render position: the
// track's business numbering ("Tax 1".."Tax 6") doesn't line up with an index —
// VFO Tax Planning leads with an unnumbered "Set Up" phase, and the two stored
// "Tax 5" phases render as one merged card. Set Up gets a letter so it reads as
// a pre-step outside the Tax 1-6 sequence. phaseBadgeToken / phaseShortLabel:
// ./taxPlanRules.js.
const TAX5A_PHASE = 'Tax 5 - Education & DD (Specialist Allocation)'
const TAX5B_PHASE = 'Tax 5 - Education & DD (Post Allocation)'

// Every status chip on this tab shares one geometry — the small tinted pill the
// allocation step uses for "Stripe Connected". chipStyle derives the tint and
// border from a single hex; anything that is not a hex (a CSS variable, e.g. the
// statusColors fallback) falls back to the neutral 'Not started' palette.
const hexToRgb = (hex) => {
  const h = String(hex || '').replace('#', '')
  const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h
  const n = parseInt(full, 16)
  return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`
}
const neutralChipStyle = { fontSize: '10px', padding: '2px 8px', borderRadius: '999px', background: 'var(--vfo-tint)', color: 'var(--vfo-muted)', fontWeight: 600, border: '1px solid var(--vfo-border-chip)' }
const chipStyle = (hex) => {
  if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(String(hex || ''))) return neutralChipStyle
  const rgb = hexToRgb(hex)
  return { fontSize: '10px', padding: '2px 8px', borderRadius: '999px', background: `rgba(${rgb},0.15)`, color: hex, fontWeight: 600, border: `1px solid rgba(${rgb},0.3)` }
}
// A step's answer once it is done (Generated, Submitted, Yes, Email sent — date):
// the shared value box (answerBox), never a tag (HOUSE_STYLE §6). chipStyle stays for the few
// real tags: owner, Stopped, Refunded, Bank payment clearing / failed.
const answerStyle = (hex) => answerBox(hex)
const neutralAnswer = answerBox()

// Shared by every prerequisite-lock surface (locked step rows, the Tax 6 header
// note) so they read as one thing.
// client_tax_progress.status on the Deposit Paid step of a WAIVED intake, and
// the terminal value the $250 leg then carries. Verbatim, both repos
// (utils/tax-deposit-team-share.ts DEPOSIT_TEAM_SHARE_NA). Defined in ./taxPlanRules.js.
// Status chip for the $250 deposit Team share (client_tax_plans.
// deposit_team_share_status). Null status = Proceed was clicked before the
// column existed, or the write is still in flight — nothing to report yet.
const DEPOSIT_TEAM_CHIP_COLORS = {
  'Yes': '#1b9254',
  'Failed': '#e74c3c',
  'Awaiting Planner Allocation': '#e06717',
  // An international case whose specialist cannot take transfers yet (2026-11-18).
  'Awaiting Payout Setup': '#e06717',
  [DEPOSIT_NA_STATUS]: 'var(--vfo-muted)',
  // Proceeded before the leg existed; deposit split by hand. Terminal, never paid.
  'N/A — Legacy': 'var(--vfo-muted)',
}
// An international case (client_tax_plans.international_tax, q41 Yes) pays the
// same $250 to the international tax specialist instead of the group.
function depositTeamChip(status, international = false) {
  const s = String(status || '')
  const color = DEPOSIT_TEAM_CHIP_COLORS[s]
  if (!color) return null
  const who = international ? 'international share' : 'team share'
  const label = s === 'Yes' ? `$250 ${who} paid` : s === 'Failed' ? `$250 ${who} failed` : s
  const title = international
    ? 'International tax specialist share of the $500 deposit'
    : 'Tax Planning Team share of the $500 deposit'
  // The value box like every other answer on the row (Jake 2026-11-28), not a tag.
  return <span style={answerBox()} title={title}>{label}</span>
}

function LockedIcon({ size = 13 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" aria-hidden="true" style={{ opacity: 0.75, flexShrink: 0 }}>
      <circle cx="8" cy="8" r="6.5" stroke="#e74c3c" strokeWidth="1.6" fill="none" />
      <line x1="3.9" y1="12.1" x2="12.1" y2="3.9" stroke="#e74c3c" strokeWidth="1.6" />
    </svg>
  )
}

const lockedHintStyle = { fontSize: '11px', color: 'var(--vfo-muted)', fontWeight: 500 }

// Owner marker beside a step name, on every surface. Deliberately quieter than
// the status chips it shares a row with: it answers "whose step is this?", it is
// never a state. Keyed by the LABEL, because the same owner reads differently to
// each viewer (a VFO Services step is the member's own work on a Direct plan).
const OWNER_CHIP_COLORS = {
  You: ['rgba(18,94,204,0.12)', '#125ecc'],
  Member: ['rgba(18,94,204,0.12)', '#125ecc'],
  VFOS: ['rgba(27,146,84,0.12)', '#1b9254'],
  'Tax Team': ['rgba(224,103,23,0.12)', '#e06717'],
  Client: ['rgba(111,66,193,0.12)', '#6f42c1'],
  Automated: ['var(--vfo-tint)', 'var(--vfo-muted)'],
}
const OWNER_LONG_FORM = { vfos: 'VFO Services', team: 'Tax Planning Team', client: 'The client', auto: 'Runs by itself — nobody has to do anything' }
function OwnerChip({ owner, label }) {
  const colors = OWNER_CHIP_COLORS[label]
  if (!colors) return null
  const title = label === 'Member' ? 'The member runs this step'
      : OWNER_LONG_FORM[owner] || ''
  return (
    <span className="vfo-ownerchip" title={title} style={{ fontSize: '10px', padding: '1px 7px', borderRadius: '999px', background: colors[0], color: colors[1], fontWeight: 600, marginLeft: '8px', verticalAlign: 'middle', whiteSpace: 'nowrap', display: 'inline-block' }}>{label}</span>
  )
}

// Display-only shortening. The stored program_client_tasks.name values are lookup
// keys across both repos (planner whitelists, done-math, bell titles, email chips),
// so they are never edited — only what the row prints.
const TASK_DISPLAY_LABELS = {
  ...TAX_DISPLAY_NAMES,
  [AUTO_STEP_NAME]: AUTO_STEP_LABEL,
  'Tax Plan Green/Red Light - Refund $500 Deposit if unable to proceed based on the information provided': 'Tax Plan Red Light',
  'Assess tax planning opportunities (and enter presentation details)': 'Assess tax planning opportunities',
  'Additional information required': 'Additional information required?',
}
const TASK_SUB_LABELS = {
  'Tax Plan Green/Red Light - Refund $500 Deposit if unable to proceed based on the information provided': 'Refund the deposit, or stop tax planning, if unable to proceed',
}
const taskLabel = (task) => TASK_DISPLAY_LABELS[task?.name] || task?.name
const taskSubLabel = (task) => TASK_SUB_LABELS[task?.name] || null
const taskSubLabelStyle = { fontSize: '11px', color: 'var(--vfo-muted)', fontWeight: 400, marginTop: '2px' }

// The phase status: only In progress is a tag (HOUSE_STYLE §6) — module scope so the merged Tax 5 card
// can reuse it for the card header and both of its sub-sections (gotcha #193).
function PhasePill({ state, detail = '' }) {
  return state === 'active' ? <Tag color="#0095ff">In progress{detail}</Tag> : null
}

// The single fee input, its inline range error and the derived preview. Styles
// come from the host form so this reads as part of whichever card renders it.
// `rangeInvalid` overrides the "no split means the total is out of range" test
// for a caller whose split can also be nulled by something OTHER than the total
// (the custom initial retainer) — without it that caller would print the total's
// range error under a perfectly good total. `children` renders between the hint
// and the derived preview, so such a caller can put its own control there.
function TotalFeeField({ label, hint, value, onChange, split, readOnly = false, projected = false, inputStyle, readOnlyInput, labelStyle, rangeInvalid = null, note = null, children = null }) {
  const invalid = rangeInvalid !== null ? rangeInvalid : (!readOnly && !split && String(value || '').trim() !== '')
  return (
    <div>
      <label style={labelStyle}>{label}</label>
      <div style={{ position: 'relative' }}>
        <span style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--vfo-muted)', fontSize: '14px' }}>$</span>
        <input
          value={value}
          onChange={e => onChange(e.target.value)}
          placeholder="0.00"
          readOnly={readOnly}
          style={{ ...(readOnly ? readOnlyInput : inputStyle), paddingLeft: '28px', ...(invalid ? { borderColor: '#e74c3c' } : {}) }}
        />
      </div>
      {note && <div style={{ fontSize: '11px', color: 'var(--vfo-muted)', marginTop: '4px' }}>{note}</div>}
      {hint && !readOnly && <div style={{ fontSize: '11px', color: 'var(--vfo-muted)', marginTop: '4px' }}>{hint}</div>}
      {invalid && <div style={{ color: '#e74c3c', fontWeight: 500, fontSize: '12px', marginTop: '6px' }}>{FEE_TOTAL_RANGE_MESSAGE}</div>}
      {children}
      {split && <FeeBreakdown split={split} projected={projected} />}
    </div>
  )
}

// The Tax 4 'Amend fee' / Tax 5b 'Amend implementation fee' step.
//
// ADMIN + TAX PLANNER since 2026-09-03 (both portal roles). It was admin-only
// until then, which left both amend steps unanswerable in the planner portal and
// — because each one GATES the decision step below it — dead-ended a planner at
// Tax 4. Widening took all three #262 surfaces at once: automation_TAX_amend_fee
// joined TAX_PLANNER_ALLOWED_ACTIONS, both task names joined the backend
// PLANNER_EDITABLE_TASK_NAMES (the step row is a SECOND tax_save_task call), and
// both joined the FE set below so this card escapes the inert plannerMode
// wrapper. The boundary is now amend-fee.ts's denyIfNotPlannerPlan group guard.
// `readOnly` is untouched and unrelated: the member/client track still shows the
// card inert.
//
// EVERY fee shape reaches this card, legacy included: on a legacy plan (and on
// a 2-payment revised plan, and on either at Tax 5b) the amendment lands wholly
// on the implementation fee — amendFeePreview's `stage === 'tax4' &&
// initialCents > 0` key is false without a paid initial retainer, so legacy
// always falls through to the implementation-only arm, and planFeeSchedule
// reads the stored columns off total_fee, which every priced legacy plan has.
//
// Two answers, both of which COMPLETE the step:
//   Keep    -> automation_TAX_amend_fee { keep: true }, which writes nothing but
//              confirms the fee as it stands, then the step row.
//   Amend   -> automation_TAX_amend_fee { new_total }, which re-derives every
//              downstream amount and scales the revenue-share legs server-side,
//              then the step row.
// The step row is saved ONLY after the call succeeds — a refused amendment must
// not leave a completed step behind. The amounts' truth is always the plan
// columns (#286): this card re-reads them from `plan` after every save, and the
// step's completion is proven by the progress row OR the fee_amended_at_* stamp.
function AmendFeeStep({ task, plan, stage, status, completedDate, readOnly, mirror = false, onAnswer, act = (n) => n, nameChip = null }) {
  const [mode, setMode] = useState('')          // '' | 'amend'
  const [totalInput, setTotalInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [submitError, setSubmitError] = useState('')

  const stamp = stage === 'tax4' ? plan?.fee_amended_at_tax4 : plan?.fee_amended_at_tax5
  // The revised invoice is NOT sent here — it rides with the next client email
  // (Client decision 1 for tax4, the implementation decision for tax5) into the
  // original invoice thread. These two stamps say where that stands.
  const revisedSentAt = plan?.amended_invoice_sent_at
  const revisedPending = !!stamp && (!revisedSentAt || new Date(revisedSentAt) < new Date(stamp))
  const revisedDone = !!stamp && !!revisedSentAt && new Date(revisedSentAt) >= new Date(stamp)
  // Mirrors isTaskStatused's rule for these two sentinels, and the backend's
  // (utils/tax-plan-steps.ts + amendFeeStepState): the progress row is the
  // normal proof, the stamp is the independent one.
  const answered = !!status || !!stamp
  const amended = !!stamp || status === 'Completed - Amended'
  const current = planFeeSchedule(plan)
  const green = '#1b9254'
  // The answer stays CHANGEABLE until the downstream decision goes out — the
  // same boundary the backend enforces (amend-fee.ts 400s once
  // post_review_decision / implementation_decision is recorded).
  // Since 2026-12-24 Tracy and the superadmins may still change it after the email
  // went out, until the client clicks a button in it: saving sends the email again
  // with the new figures (amend-fee.ts).
  const sess = getSession()
  const feeEditor = !!sess?.is_superadmin || !!sess?.can_edit_sent_fees
  const emailSent = stage === 'tax4' ? !!plan?.post_review_decision : !!plan?.implementation_decision
  const reopened = emailSent && feeEditor && sentFeeReopenable(plan, stage)
  // Once the refund for a fee cut has gone out the fee can only go back up, at Tax 5
  // (amend-fee.ts, Jake 2026-12-24); Tax 4 is closed.
  const feeRefunded = stage === 'tax4'
    ? ['succeeded', 'pending', 'processing'].includes(plan?.fee_reduction_refund_status)
    : plan?.fee_reduction_refund_status === 'processing'
  const lockedDownstream = (emailSent && !reopened) || feeRefunded
  const emailName = stage === 'tax4' ? 'Client decision 1' : 'implementation decision'
  // While a fee arrangement is on, both amend steps are the superadmin's alone
  // (amend-fee.ts and save-task.ts refuse anyone else, 2026-10-23).
  // ...and Tracy (session.can_edit_sent_fees) since 2026-12-24.
  const arrangementLocked = plan?.fee_arrangement_active === true && !getSession()?.is_superadmin && !getSession()?.can_edit_sent_fees
  const editable = !readOnly && !lockedDownstream && !arrangementLocked
  // While a fee arrangement is on, Tax 5 needs the final fee TYPED (amend-fee.ts
  // and save-task.ts refuse a keep) — a click-through must not let the
  // implementation charge and final revenue shares run on an unconfirmed fee.
  const keepBlocked = stage === 'tax5' && plan?.fee_arrangement_active === true
  // Which schedule components have actually been collected — shown as a Paid
  // tag beside the row in every breakdown this card renders.
  const paidFlags = {
    initial: plan?.retainer_status === 'succeeded',
    retainer: plan?.retainer_status === 'succeeded',
    final: plan?.final_retainer_status === 'succeeded',
    implementation: plan?.implementation_charge_status === 'succeeded',
  }

  // Member paying on a classic plan: the box takes the client's new price and the
  // amendment is two thirds of it (see memberPaysRequest).
  const grossMode = plan?.member_paying_on_behalf === true && plan?.tax_route !== 'direct'
  const newTotal = grossMode ? memberPaysRequest(totalInput) : totalInput
  const keeps = grossMode ? memberPaysKeeps(totalInput) : null
  const preview = mode === 'amend' ? amendFeePreview(plan, stage, newTotal, plan?.fee_arrangement_active === true || feeEditor) : null
  const canSubmitAmend = !!preview?.split && !busy

  async function submit(kind) {
    if (busy) return
    if (reopened && kind !== 'keep' && !window.confirm(`The ${emailName} email has already been sent. Saving sends the client a new ${emailName} email with the new fee, and the buttons in the earlier email stop working. Continue?`)) return
    setBusy(true)
    setSubmitError('')
    try {
      const body = { tax_plan_id: plan.id, stage }
      if (kind === 'keep') body.keep = true
      else body.new_total = newTotal
      const res = await callApi(act('automation_TAX_amend_fee'), body)
      // The server re-checks every money guard (retainer settled, decision not
      // yet sent, nothing in flight) — show its refusal verbatim and leave the
      // step OPEN so it can still be answered once the blocker clears.
      if (res?.error) { setSubmitError(res.error); return }
      // An unchanged fee typed on a fee arrangement plan is a confirmation, not an
      // amendment (amend-fee.ts returns `unchanged` and stamps nothing).
      await onAnswer(kind === 'keep' ? 'Completed - Kept' : res?.unchanged ? 'Completed - Confirmed' : 'Completed - Amended')
      setMode('')
      setTotalInput('')
    } catch (err) {
      setSubmitError(err?.message || 'unknown error')
    } finally {
      setBusy(false)
    }
  }

  const rowStyle = { display: 'flex', alignItems: 'center', gap: '10px', padding: '7px 0', flexWrap: 'wrap' }
  const amendInputStyle = { padding: '8px 12px', borderRadius: '8px', border: '1px solid var(--vfo-border-strong)', background: 'var(--vfo-input)', color: 'var(--vfo-ink)', fontSize: '13px', fontFamily: 'Inter, sans-serif', width: '180px', boxSizing: 'border-box' }

  return (
    <div style={{ borderBottom: '1px solid var(--vfo-border-soft)' }}>
      <div style={rowStyle}>
        <StepDot done={!!(answered)} color={green} />
        <span className="vfo-stepname" style={{ fontSize: '13px', color: answered ? 'var(--vfo-muted)' : 'var(--vfo-ink)', flex: 1, minWidth: '200px' }}>{taskLabel(task)}{nameChip}</span>
        {answered && !editable ? (
          <span style={answerStyle(green)}>{amended ? 'Amended' : status === 'Completed - Confirmed' ? 'Fee confirmed' : 'Fee remains'}</span>
        ) : editable ? (
          // House convention: dropdowns make selections, buttons send emails.
          // "Fee remains" completes the step on selection, like every other
          // dropdown step; "Amend the fee" opens the amount form below (the
          // actual amendment saves from its own button). The selection stays
          // changeable until the downstream decision email goes out; once the
          // fee has actually been amended, "keep" would be meaningless (the
          // amounts already moved), so re-amending is the offered change.
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {amended && mode !== 'amend' && (
              <button disabled={busy} onClick={() => { setSubmitError(''); setMode('amend') }} style={{ border: 'none', background: 'transparent', color: 'var(--vfo-accent-text)', fontSize: '11.5px', fontWeight: 600, cursor: 'pointer', padding: 0 }}>Change amount</button>
            )}
            {(() => {
              const selValue = mode === 'amend' ? 'amend' : (answered ? (amended || status === 'Completed - Confirmed' ? 'amend' : 'keep') : '')
              // EXACTLY the generic step dropdown's look (the renderTaskInner
              // fallback select): same padding/radius/size, green border + text
              // once committed, plain while unanswered or mid-edit.
              const committed = answered && mode !== 'amend'
              return (
                <select
                  disabled={busy}
                  value={selValue}
                  onChange={e => {
                    const v = e.target.value
                    setSubmitError('')
                    if (v === 'keep' && !amended) {
                      // A selection here COMMITS the step (and unlocks the next
                      // one), so it confirms first — a mis-click must not
                      // complete a money step.
                      if (window.confirm(`The fee remains at $${current ? fmtMoney(current.total) : ''}? This completes the step.`)) submit('keep')
                    }
                    else if (v === 'amend') setMode('amend')
                    else { setMode(''); setTotalInput('') }
                  }}
                  style={{ padding: '4px 8px', borderRadius: '8px', border: '1px solid var(--vfo-border-strong)', background: 'var(--vfo-card)', fontSize: '12px', fontFamily: 'Inter, sans-serif', minWidth: '150px', borderColor: committed ? '#1b925466' : 'var(--vfo-border-strong)', color: committed ? 'var(--vfo-success-text)' : 'var(--vfo-ink)', opacity: busy ? 0.6 : 1 }}
                >
                  <option value="">-- Select --</option>
                  <option value="keep" disabled={amended || keepBlocked || emailSent}>Fee remains{keepBlocked ? ' (not available — fee arrangement)' : ''}</option>
                  <option value="amend">Amend the fee</option>
                </select>
              )
            })()}
          </div>
        ) : (
          null
        )}
        <StepDate value={completedDate || ''} readOnly />
      </div>

      {/* A fee arrangement (Pricing & revenue split card) never changes the fee
          itself — this is where the final fee is set once it is known. */}
      {arrangementLocked && !readOnly && !mirror && (
        <div style={{ marginLeft: '18px', marginBottom: '10px', padding: '6px 10px', borderRadius: '8px', background: 'rgba(224,103,23,0.08)', border: '1px solid rgba(224,103,23,0.35)', fontSize: '11px', color: 'var(--vfo-ink)' }}>
          <b style={{ color: '#e06717' }}>Fee arrangement in place</b> — only Tracy, Paxton or Jake can answer this step while the arrangement is on.
        </div>
      )}
      {plan?.fee_arrangement_active === true && editable && !mirror && (
        <div style={{ marginLeft: '18px', marginBottom: '10px', padding: '6px 10px', borderRadius: '8px', background: 'rgba(224,103,23,0.08)', border: '1px solid rgba(224,103,23,0.35)', fontSize: '11px', color: 'var(--vfo-ink)' }}>
          <b style={{ color: '#e06717' }}>Fee arrangement in place</b> — see Pricing &amp; revenue split. {stage === 'tax5'
            ? 'Enter the final fee with "Amend the fee", even if it has not changed — "Fee remains" is not available while the arrangement is on, so the implementation charge and the final revenue shares only run on a fee someone has confirmed.'
            : 'Pick "Fee remains" to leave the invoiced fee as it is for now; the final fee is entered at the implementation stage (Tax 5).'}
        </div>
      )}

      {/* Answered: what happened, plus the schedule that is now in force. */}
      {answered && current && mode !== 'amend' && !mirror && (
        <div style={{ marginLeft: '18px', marginBottom: '10px' }}>
          <div style={{ fontSize: '12px', color: 'var(--vfo-ink)', fontWeight: 600 }}>
            {amended ? `Fee amended to $${fmtMoney(current.total)}` : status === 'Completed - Confirmed' ? `Final fee confirmed at $${fmtMoney(current.total)}` : `Fee remains at $${fmtMoney(current.total)}`}
          </div>
          <FeeBreakdown split={readOnly ? { ...current, refundOwed: 0 } : current} paidFlags={paidFlags} />
        </div>
      )}

      {/* Unanswered (or re-editing an answered step): the current schedule is
          always visible, so the decision is made against real numbers rather
          than from memory. */}
      {editable && (!answered || mode === 'amend') && (current || mode === 'amend') && (
        <div style={{ marginLeft: '18px', marginBottom: '10px' }}>
          <div style={{ fontSize: '11px', color: 'var(--vfo-muted)' }}>
            {reopened
              ? `The ${emailName} email has been sent but the client has not answered it yet. Saving a new fee sends them a new email with the new figures; the buttons in the earlier email stop working.`
              : stage === 'tax4'
                ? 'Confirm the fee before Client decision 1 goes out — that email quotes these figures.'
                : 'Confirm the implementation fee before Client decision 2 — only the implementation fee can still move.'}
          </div>
          {current && <FeeBreakdown split={readOnly ? { ...current, refundOwed: 0 } : current} paidFlags={paidFlags} />}
          {mode === 'amend' && (
            <div style={{ marginTop: '10px' }}>
              <label style={{ display: 'block', fontSize: '11px', color: 'var(--vfo-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '6px' }}>{grossMode ? "New client's price (gross)" : 'New total fee'}</label>
              <div style={{ position: 'relative', display: 'inline-block' }}>
                <span style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--vfo-muted)', fontSize: '14px' }}>$</span>
                <input
                  value={totalInput}
                  onChange={e => { setTotalInput(e.target.value); setSubmitError('') }}
                  placeholder="0.00"
                  style={{ ...amendInputStyle, paddingLeft: '28px', ...(preview?.error ? { borderColor: '#e74c3c' } : {}) }}
                />
              </div>
              {grossMode && keeps != null && (
                <div style={{ fontSize: '13px', color: 'var(--vfo-ink)', fontWeight: 600, marginTop: '6px' }}>
                  {MEMBER_PAYS_REQUEST_LABEL}: ${fmtMoney(parseFloat(newTotal))}
                  <span style={{ fontWeight: 400, color: 'var(--vfo-muted)' }}> · the member keeps ${fmtMoney(keeps)} (1/3)</span>
                </div>
              )}
              <div style={{ fontSize: '11px', color: 'var(--vfo-muted)', marginTop: '4px' }}>
                {stage === 'tax4' && amendToCents(plan?.initial_retainer_amount) > 0
                  ? 'At $31,000 or more the 50:50 split is re-derived from the new total; the initial retainer is already paid, so only the final retainer and the implementation fee move. Below $31,000 the plan is two payments: the initial retainer already paid becomes the whole retainer and the rest is the implementation fee (it converts back if amended to $31,000 or more).'
                  : preview?.refundOwed > 0
                    ? 'The retainer is already paid, so the implementation fee drops to $0.00 and the rest is recorded as a refund owed (see below).'
                    : 'The retainer is already paid, so the whole change lands on the implementation fee.'}
              </div>
              {preview?.converts && (
                <div style={{ fontSize: '12px', color: '#e06717', fontWeight: 600, marginTop: '6px' }}>
                  Converts to 2 payments: the ${fmtMoney((amendToCents(plan?.initial_retainer_amount)) / 100)} initial retainer already paid becomes the full retainer — no final retainer will be collected, and Client decision 1 releases the revenue share immediately.
                </div>
              )}
              {preview?.split?.implementation === 0 && !(preview?.refundOwed > 0) && (
                <div style={{ fontSize: '12px', color: '#e06717', fontWeight: 600, marginTop: '6px' }}>
                  The retainer already paid covers the whole fee: no implementation fee will be collected, and nothing further is due from the client.
                </div>
              )}
              {preview?.refundOwed > 0 && (
                <div style={{ fontSize: '12px', color: 'var(--vfo-ink)', marginTop: '6px', padding: '8px 10px', borderRadius: '8px', background: 'rgba(224,103,23,0.08)', border: '1px solid rgba(224,103,23,0.35)', lineHeight: 1.55 }}>
                  <b style={{ color: '#e06717' }}>Below the ${fmtMoney(preview.split.retainer)} already collected — nothing is refunded now.</b>
                  <div>• The implementation fee becomes $0.00: the client is never charged again.</div>
                  <div>• ${fmtMoney(preview.refundOwed)} is recorded as a refund OWED to the client. {plan?.fee_arrangement_active === true
                    ? 'It is only refunded when Jake presses "Issue refund and credit note" on the Pricing & revenue split card, once the final fee is confirmed.'
                    : 'It is refunded automatically when the client confirms the email with the new fee.'}</div>
                  <div>• Revenue shares settle on the final ${fmtMoney(preview.split.total)}.</div>
                </div>
              )}
              {preview?.error && <div style={{ color: '#e74c3c', fontWeight: 500, fontSize: '12px', marginTop: '6px' }}>{preview.error}</div>}
              {preview?.split && <FeeBreakdown split={preview.split} paidFlags={paidFlags} />}
              <div style={{ display: 'flex', gap: '8px', marginTop: '10px' }}>
                <button disabled={!canSubmitAmend} onClick={() => submit('amend')} style={btnState(btnPrimary, !(canSubmitAmend))}>
                  {busy ? 'Saving...' : 'Save amended fee'}
                </button>
                <button disabled={busy} onClick={() => { setMode(''); setTotalInput(''); setSubmitError('') }} style={{ padding: '6px 16px', borderRadius: '6px', border: '1px solid var(--vfo-border-mid)', background: 'transparent', color: 'var(--vfo-muted)', fontSize: '12px', cursor: 'pointer' }}>Cancel</button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Outside the schedule block on purpose: the server's refusal must be
          visible even on a plan with no stored total to draw a schedule from.
          NOT gated on !answered: a re-amend ("Change amount") on an ALREADY
          answered step can be refused too — a cancelled/in-flight charge — and
          swallowing that refusal renders the save as "nothing happened". */}
      {submitError && (
        <div style={{ marginLeft: '18px', marginBottom: '10px', color: '#e74c3c', fontWeight: 500, fontSize: '12px' }}>{submitError}</div>
      )}
      {revisedPending && !mirror && (amendToCents(plan?.fee_reduction_refund_amount) > 0 && !['succeeded', 'pending'].includes(plan?.fee_reduction_refund_status)) && (
        <div style={{ marginLeft: '18px', marginBottom: '10px', color: 'var(--vfo-muted)', fontSize: '11px' }}>
          The revised invoice will go out with the credit note when the refund owed is issued from the Pricing &amp; revenue split card.
        </div>
      )}
      {revisedPending && !mirror && !(amendToCents(plan?.fee_reduction_refund_amount) > 0 && !['succeeded', 'pending'].includes(plan?.fee_reduction_refund_status)) && (
        <div style={{ marginLeft: '18px', marginBottom: '10px', color: 'var(--vfo-muted)', fontSize: '11px' }}>
          A revised invoice (same number, original and revised fee shown) will be drafted into the original invoice email thread when the {stage === 'tax4' ? 'Client decision 1' : 'implementation decision'} email is sent.
        </div>
      )}
      {revisedDone && !mirror && (
        <div style={{ marginLeft: '18px', marginBottom: '10px', color: 'var(--vfo-muted)', fontSize: '11px' }}>
          Revised invoice drafted {formatDate(revisedSentAt)}{plan.amended_invoice_threaded === false ? ' as a new email (original thread not found)' : ' in the original invoice email thread'}.
        </div>
      )}
    </div>
  )
}

// `rapid` (Rapid Route, 2026-09-25): the "Send Rapid Route email with video"
// step. Exactly the Yes form (pricing, split, risk mindset, member-pays,
// presentation link) with no Client decision dropdown, plus a required video
// link; submits decision "Rapid" (actions/tax/decision.ts), which saves the
// pricing and sends the Rapid email instead of the agreement.
//
// Undecided (2026-12-01) carries the Yes form too, plus Potential net savings:
// the plan is priced with the email, so the client's Yes sends the agreement on
// its own. `editMode` is "Edit pricing" on that step while the client's answer
// is awaited (Undecided or Rapid): the same fields re-opened on what was saved,
// member-pays locked, saved by tax_undecided_pricing_edit — nothing is sent.
// `defaultRiskMindset` is the "Client risk profile complete" answer, pre-selected
// on a new form and still editable.
// A real web link: http(s), a host with a dot, no spaces (a Google Drive share
// link with its ?usp= query passes). Mirrors safeWebUrl in the backend.
// The red asterisk on a field that must be filled (2026-12-01: every one is marked).
const Req = () => <span style={{ color: '#d93025' }}> *</span>

function isWebLink(raw) {
  const s = String(raw || '').trim()
  if (!s || /\s/.test(s)) return false
  try {
    const u = new URL(s)
    return (u.protocol === 'https:' || u.protocol === 'http:') && /^[^.]+(\.[^.]+)+$/.test(u.hostname)
  } catch { return false }
}

function TaxDecisionForm({ task, plan, saveTask, taxSpecialistId, existingData, onSubmitted, memberCategory, memberType, programType, memberNumber, act = (n) => n, rapid = false, editMode = false, completedDate = null, onCancel, defaultRiskMindset = '' }) {
  const existing = existingData || {}
  const isViewMode = !!existingData && !editMode
  const isDironInsley = memberNumber === DISCOUNT_MEMBER_NUMBER
  // Strategic members get a fixed three-way split (Strategic Partner Share +
  // member + VFOS), auto-computed off the total fee. programType is 'holistic'
  // (Tax Priorities, program_id 1) or 'tax' (Tax Planning, program_id 4).
  const isStrategic = memberCategory === 'strategic_member' && hasStrategicSplit(memberType)
  // DIRECT plans carry a fixed 45/45/10 preset the server applies on its own
  // (unit 2 phase 4), so the split controls would only invite a choice that
  // cannot be made. Display only — nothing about what is submitted changes.
  const isDirectPlan = plan?.tax_route === 'direct'

  const [decision, setDecision] = useState(existing.decision || (rapid ? 'Rapid' : ''))
  // An Undecided saved before 2026-12-01 carried only the projected total, so it
  // re-opens on its old "Meeting figures" box; every new one is priced.
  const pricedUndecided = decision === 'Undecided' && (!isViewMode || existing.taxRiskMindset != null)
  // The Yes fields show and validate on a Yes, a Rapid send and an Undecided.
  const yesFields = decision === 'Yes' || decision === 'Rapid' || pricedUndecided
  const [videoLink, setVideoLink] = useState(existing.videoLink || '')
  const videoLinkOk = /^https:\/\/\S+$/i.test(String(videoLink || '').trim())
  const [memberPayingOnBehalf, setMemberPayingOnBehalf] = useState(existing.memberPayingOnBehalf || 'No')
  const [taxRiskMindset, setTaxRiskMindset] = useState(existing.taxRiskMindset || (existingData ? '' : defaultRiskMindset) || '')
  // Pre-selected from the risk profile step, which may load after the form
  // mounts; never over a choice already made.
  useEffect(() => {
    if (existingData || !defaultRiskMindset) return
    setTaxRiskMindset(prev => prev || defaultRiskMindset)
  }, [defaultRiskMindset])
  const [retainerPayment] = useState(existing.retainerPayment || '')
  const [implementationFee] = useState(existing.implementationFee || '')
  // What the admin types: the client's price on a member-paying classic plan,
  // else the total itself (grossMode below decides which).
  const [typedFee, setTypedFee] = useState(existing.grossFee ?? existing.totalFee ?? '')
  // Custom INITIAL retainer, allowlisted clients only — NOT the revenue
  // `splitType === 'Custom'` further down. A completed form that stored one
  // re-opens with the toggle already on, so view mode shows what was quoted.
  const [customInitialEnabled, setCustomInitialEnabled] = useState(
    existing.customInitialRetainer != null && existing.customInitialRetainer !== ''
  )
  const [customInitialInput, setCustomInitialInput] = useState(
    existing.customInitialRetainer != null ? String(existing.customInitialRetainer) : ''
  )
  const [splitType, setSplitType] = useState(existing.splitType || '')
  const [memberShare, setMemberShare] = useState(existing.memberShare || '')
  const [taxPlannerShare, setTaxPlannerShare] = useState(existing.taxPlannerShare || '')
  const [vfosShare, setVfosShare] = useState(existing.vfosShare || '')
  const [strategicPartnerShare, setStrategicPartnerShare] = useState(existing.strategicPartnerShare || '')
  const [potentialTaxSavings, setPotentialTaxSavings] = useState(existing.potentialTaxSavings || '')
  const [initialRetainer] = useState(existing.initialRetainer || '')
  const [typedProjected, setTypedProjected] = useState(existing.grossFee ?? existing.totalFee ?? '')
  const [presentationLink, setPresentationLink] = useState(existing.presentationLink || '')
  const [discountToggle, setDiscountToggle] = useState((existing.discountApplied != null && existing.discountApplied !== '') ? 'Yes' : 'No')
  const [discountApplied, setDiscountApplied] = useState((existing.discountApplied != null && existing.discountApplied !== '') ? String(existing.discountApplied) : '')
  const [submitting, setSubmitting] = useState(false)

  // Legacy completed forms render their two stored amounts; everything from
  // 2026-08-25 on is driven by the single total the admin types.
  const isLegacyFees = isLegacyFeeNotes(existing)
  const isLegacyUndecided = existing.initialRetainer !== undefined
  // Member paying on a classic plan: the typed figure is the client's price and the
  // total is two thirds of it. A form saved before 2026-12-01 has no grossFee and
  // re-opens showing its single stored total.
  const grossMode = memberPayingOnBehalf === 'Yes' && !isDirectPlan && (!isViewMode || existing.grossFee != null)
  const totalFeeInput = grossMode ? memberPaysRequest(typedFee) : typedFee
  const projectedTotalInput = grossMode ? memberPaysRequest(typedProjected) : typedProjected
  // The flat-$15,000 schedule the total alone implies. Also the only test of
  // whether the TOTAL is in range, and the gate for offering a custom split at
  // all (the custom initial only exists on a 3-payment total).
  const flatFeeSplit = feeSplitFromInput(totalFeeInput)
  const customSplitAllowed = CUSTOM_SPLIT_CLIENT_IDS.includes(plan?.client_id)
  const customInitialOffered = customSplitAllowed && !!flatFeeSplit?.threePayment
  const customInitialActive = customInitialOffered && customInitialEnabled
  const customFeeSplit = customInitialActive ? feeSplitFromInput(totalFeeInput, customInitialInput) : null
  // What the server will store: the custom schedule while one is being quoted,
  // else the flat one — null (which blocks submit) while a requested custom
  // initial is still blank or out of range.
  const feeSplit = customInitialActive ? customFeeSplit : flatFeeSplit
  // Red hint only once something has been typed, matching TotalFeeField.
  const customInitialInvalid = customInitialActive && !customFeeSplit && String(customInitialInput || '').trim() !== ''
  const projectedSplit = feeSplitFromInput(projectedTotalInput)
  // The revenue split still validates against the total, whichever shape supplied
  // it — read off the FLAT split so an in-progress custom initial never zeroes
  // the auto-computed shares (the total is identical in both splits).
  const totalFee = isLegacyFees
    ? (parseFloat(retainerPayment) || 0) + (parseFloat(implementationFee) || 0)
    : (flatFeeSplit?.total || 0)

  useEffect(() => {
    if (isViewMode) return
    if (splitType === '1/3 Member, 1/3 Tax Planner, 1/3 VFOS') {
      const share = (totalFee / 3).toFixed(2)
      const vs = (totalFee - parseFloat(share) - parseFloat(share)).toFixed(2)
      setMemberShare(share)
      setTaxPlannerShare(share)
      setVfosShare(vs)
    }
  }, [splitType, totalFee])

  // Member signing + paying on behalf (2026-10-21): the split is LOCKED to 50%
  // Tax Planner / 50% VFOS, member $0 - the member keeps nothing. Wins over the
  // strategic preset; the server stores the same (memberPaysSplitColumns).
  const memberPaysSplit = memberPayingOnBehalf === 'Yes'
  useEffect(() => {
    if (isViewMode) return
    if (memberPaysSplit) {
      const shares = memberPaysTaxShares(totalFee)
      setSplitType(MEMBER_PAYS_SPLIT_TYPE)
      setMemberShare('0.00'); setTaxPlannerShare(shares.planner); setVfosShare(shares.vfos); setStrategicPartnerShare('')
    } else if (splitType === MEMBER_PAYS_SPLIT_TYPE) {
      setSplitType(''); setMemberShare(''); setTaxPlannerShare(''); setVfosShare('')
    }
  }, [memberPaysSplit, totalFee])

  // Strategic members: fixed split auto-computed off the total fee. Tax
  // Priorities uses the 'tax' rules for BOTH programs (program 1 and 4).
  useEffect(() => {
    if (isViewMode || !isStrategic || memberPaysSplit) return
    if (splitType !== 'Strategic Partner') setSplitType('Strategic Partner')
    const shares = computeStrategicShares(memberType, 'tax', totalFee)
    if (shares) {
      setMemberShare(shares.member.toFixed(2))
      setTaxPlannerShare((shares.planner ?? 0).toFixed(2))
      setVfosShare(shares.vfos.toFixed(2))
      setStrategicPartnerShare(shares.strategic.toFixed(2))
    } else {
      setMemberShare(''); setTaxPlannerShare(''); setVfosShare(''); setStrategicPartnerShare('')
    }
  }, [isStrategic, memberType, totalFee, splitType, memberPaysSplit])

  // Custom split: all three shares (member, tax-planner, VFOS) are freely
  // editable and must sum to the total fee (validated on submit). The preset
  // and Strategic splits stay auto-computed.
  function handleMemberShareChange(val) { setMemberShare(val) }
  function handlePlannerShareChange(val) { setTaxPlannerShare(val) }

  const inputStyle = formInput
  const labelStyle = { fontSize: '11px', color: 'var(--vfo-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: '6px' }
  const sectionStyle = tintBox
  const readOnlyInput = { ...inputStyle, opacity: 0.6, pointerEvents: 'none' }

  async function handleSubmit() {
    if (!decision) return
    if (yesFields && !feeSplit) return
    if (decision === 'Undecided' && !pricedUndecided && !projectedSplit) return
    if (yesFields && String(taxRiskMindset ?? '').trim() === '') {
      alert('Please select a tax risk mindset.')
      return
    }
    // Toggle Yes with no usable amount is NOT an error — it submits as
    // no-discount (the key is simply omitted below). Blocking here used to be
    // the only thing standing between an admin and a stuck form, and the
    // backend already stores 0/blank as NULL, so the two agree.
    if (yesFields && splitType === 'Custom') {
      const splitTotal = (parseFloat(memberShare) || 0) + (parseFloat(taxPlannerShare) || 0) + (parseFloat(vfosShare) || 0)
      if (Math.abs(splitTotal - totalFee) > 0.01) return
    }
    if (decision === 'Rapid' && !videoLinkOk && !editMode) return
    if (editMode && !window.confirm('Save the new pricing?\n\nNothing is sent now. If the client clicks Yes, the agreement goes out with these figures, and its email lists what changed since the first email.')) return
    if (decision === 'Rapid' && !editMode && !window.confirm('Send the Rapid Route email?\n\nThe client (or the member, if the member is paying) receives the video, the agreement PDF and the Yes / I have questions / No buttons. The pricing above is saved now; the agreement goes out automatically if the client clicks Yes.')) return
    setSubmitting(true)
    const formData = { decision, presentationLink, memberPayingOnBehalf }
    // Kept with the step's answers only, so the form re-opens on the client's price;
    // the server reads totalFee (the requested amount) and ignores this key.
    if (grossMode && (yesFields || decision === 'Undecided')) {
      const gross = parseFloat(String(yesFields ? typedFee : typedProjected).replace(/[$,\s]/g, ''))
      if (Number.isFinite(gross)) formData.grossFee = gross.toFixed(2)
    }
    if (decision === 'Rapid') formData.videoLink = String(videoLink).trim()
    if (yesFields) {
      formData.taxRiskMindset = taxRiskMindset
      formData.totalFee = feeSplit.total.toFixed(2)
      // Only ever present for an allowlisted client with the toggle on and a
      // valid amount — the server refuses the key for anyone else, and its
      // absence is what restores the flat $15,000 initial retainer.
      if (customInitialActive) formData.customInitialRetainer = feeSplit.initialRetainer.toFixed(2)
      formData.splitType = splitType
      formData.memberShare = memberShare
      formData.taxPlannerShare = taxPlannerShare
      formData.vfosShare = vfosShare
      if (isStrategic && !memberPaysSplit) formData.strategicPartnerShare = strategicPartnerShare
      // > 0 or nothing at all: an empty, zero or unparseable amount omits the
      // key entirely, which is exactly the shape a 'No' toggle sends.
      if (isDironInsley && discountToggle === 'Yes' && parseFloat(discountApplied) > 0) {
        formData.discountApplied = parseFloat(discountApplied)
      }
    }
    if (decision === 'Undecided') {
      // Same money-clean as feeSplitFromInput: the server parseFloats this
      // straight, so a typed "$757,805" would reach the email as NaN ("$TBD").
      formData.potentialTaxSavings = String(potentialTaxSavings ?? '').replace(/[$,\s]/g, '')
    }
    if (editMode) {
      // Edit pricing: the server rewrites the pricing and sends nothing; the
      // step keeps its answer and date, its saved answers take the new figures.
      const merged = { ...existing, ...formData }
      try {
        await callApi(act('tax_undecided_pricing_edit'), { tax_plan_id: plan.id, form_data: merged })
        await callApi(act('tax_save_task'), {
          tax_plan_id: plan.id,
          task_id: task.id,
          status: `Completed - ${decision}`,
          completed_date: completedDate,
          notes: JSON.stringify(merged),
          tax_specialist_id: taxSpecialistId || null
        })
        if (onSubmitted) onSubmitted(`Completed - ${decision}`, merged)
      } catch (err) {
        console.error(err)
        alert('Save failed: ' + (err?.message || 'unknown error'))
      } finally { setSubmitting(false) }
      return
    }
    try {
      const saveStep = () => callApi(act('tax_save_task'), {
        tax_plan_id: plan.id,
        task_id: task.id,
        status: `Completed - ${decision}`,
        completed_date: new Date().toISOString().split('T')[0],
        notes: JSON.stringify(formData),
        tax_specialist_id: taxSpecialistId || null
      })
      const sendDecision = () => callApi(act('automation_TAX_decision'), {
        tax_plan_id: plan.id,
        decision,
        form_data: formData,
      })
      // A Rapid send is refused server-side until the confirmation and the deck
      // are done, so it runs FIRST: a refusal must not leave the step reading
      // complete. The other decisions keep their original order.
      if (decision === 'Rapid') { await sendDecision(); await saveStep() }
      else { await saveStep(); await sendDecision() }
      if (onSubmitted) onSubmitted(`Completed - ${decision}`, formData)
    } catch (err) {
      console.error(err)
      alert('Submit failed: ' + (err?.message || 'unknown error'))
    }
    finally { setSubmitting(false) }
  }

  const riskOptions = [
    'Yes — Risk 1 — Very Conservative Mindset',
    'Yes — Risk 2 - Moderately Conservative Mindset',
    'Yes — Risk 3 — Average Risk Mindset',
    'Yes — Risk 4 — Moderately Aggressive Mindset',
    'Yes — Risk 5 — Very Aggressive Mindset',
  ]
  const splitOptions = ['1/3 Member, 1/3 Tax Planner, 1/3 VFOS', 'Custom']
  const isCustomSplit = splitType === 'Custom'
  const isPresetSplit = splitType && !isCustomSplit
  const isLegacySplit = splitType && !isCustomSplit && splitType !== 'Strategic Partner' && !splitOptions.includes(splitType)
  const needsPlannerAllocation = yesFields && !plan?.tax_planner_id
  // Custom split must sum to the total fee (mirrors MAP 1 PIPDecisionForm).
  const customSplitTotal = (parseFloat(memberShare) || 0) + (parseFloat(taxPlannerShare) || 0) + (parseFloat(vfosShare) || 0)
  const customSplitMismatch = yesFields && isCustomSplit && Math.abs(customSplitTotal - totalFee) > 0.01
  const feeMissing = (yesFields && !feeSplit) || (decision === 'Undecided' && !pricedUndecided && !projectedSplit)
  // The field prints the range error itself once something invalid is typed; this
  // only covers the still-blank case, so a greyed-out button always has a reason.
  const feeBlank = feeMissing && String((yesFields ? typedFee : typedProjected) || '').trim() === ''
  // A requested custom initial retainer that is blank or out of range blocks the
  // submit (feeSplit is already null there — this states it in its own right so
  // the reason is not buried in feeMissing).
  const customInitialBlocking = yesFields && customInitialActive && !customFeeSplit
  const videoMissing = decision === 'Rapid' && !videoLinkOk && !editMode
  // Required on every decision (Jake, 2026-09-25); the Rapid email links to it,
  // so there it must be https. Mirrors the 400s in actions/tax/decision.ts.
  // Since 2026-12-01 any decision needs a REAL link (isWebLink, mirrors
  // safeWebUrl in utils/tax-rapid-route.ts), not just any text.
  const presentationTrimmed = String(presentationLink || '').trim()
  const presentationMissing = !!decision && (decision === 'Rapid' ? !/^https:\/\/\S+$/i.test(presentationTrimmed) : !isWebLink(presentationTrimmed))
  // Required on an Undecided (2026-12-01) — the email quotes it. Mirrors decision.ts.
  const savingsMissing = decision === 'Undecided' && !editMode && !(parseFloat(String(potentialTaxSavings ?? '').replace(/[$,\s]/g, '')) > 0)
  const blockSubmit = submitting || needsPlannerAllocation || customSplitMismatch || feeMissing || customInitialBlocking || videoMissing || presentationMissing || savingsMissing

  return (
    <div style={{ marginLeft: '18px', padding: '16px', background: 'var(--vfo-tint)', borderRadius: '10px', border: '1px solid var(--vfo-tint-deep)', marginTop: '4px', marginBottom: '8px' }}>
      <div style={{ marginBottom: '16px' }}>
        <label style={labelStyle}>Is the member signing and paying on behalf of the client?{!isViewMode && !editMode && <Req />}</label>
        {isViewMode || editMode
          ? <div style={{ ...inputStyle, opacity: 0.6 }}>{memberPayingOnBehalf}</div>
          : <select value={memberPayingOnBehalf} onChange={e => setMemberPayingOnBehalf(e.target.value)} style={{ ...inputStyle, background: 'var(--vfo-card)' }}>
              <option value="No">No</option>
              <option value="Yes">Yes</option>
            </select>
        }
        {editMode && (
          <div style={{ fontSize: '11px', color: 'var(--vfo-muted)', marginTop: '4px' }}>
            Can't be changed here: the email already went to this person.
          </div>
        )}
        {memberPayingOnBehalf === 'Yes' && !isViewMode && !editMode && (
          <div style={{ fontSize: '12px', color: '#e06717', fontWeight: 600, marginTop: '6px' }}>
            The member-paid agreement &amp; emails will be used: addressed to the member, and the member signs &amp; pays.
          </div>
        )}
      </div>

      {decision !== 'Rapid' && !editMode && (
      <div style={{ marginBottom: '16px' }}>
        <label style={labelStyle}>Client decision{!isViewMode && <Req />}</label>
        {isViewMode
          ? <div style={{ ...inputStyle, opacity: 0.6 }}>{decision}</div>
          : <select value={decision} onChange={e => setDecision(e.target.value)} style={{ ...inputStyle, background: 'var(--vfo-card)' }}>
              <option value="">-- Select --</option>
              <option value="Yes">Yes</option>
              <option value="Undecided">Undecided</option>
              <option value="No">No</option>
            </select>
        }
      </div>
      )}

      {yesFields && (
        <>
          <div style={{ marginBottom: '16px' }}>
            <label style={labelStyle}>Tax risk mindset{!isViewMode && <Req />}</label>
            {isViewMode
              ? <div style={readOnlyInput}>{taxRiskMindset || '—'}</div>
              : <select value={taxRiskMindset} onChange={e => setTaxRiskMindset(e.target.value)} style={{ ...inputStyle, background: 'var(--vfo-card)' }}>
                  <option value="">-- Select --</option>
                  {riskOptions.map(r => <option key={r} value={r}>{r}</option>)}
                </select>
            }
          </div>

          <div style={sectionStyle}>
            <div style={{ fontSize: '12px', color: '#0095ff', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '12px' }}>Fee details</div>
            {isLegacyFees ? (
              <>
                <div style={{ display: 'flex', gap: '12px', marginBottom: '10px', flexWrap: 'wrap' }}>
                  <div style={{ flex: 1, minWidth: '120px' }}>
                    <label style={labelStyle}>Retainer payment</label>
                    <div style={{ position: 'relative' }}>
                      <span style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--vfo-muted)', fontSize: '14px' }}>$</span>
                      <input value={retainerPayment} readOnly style={{ ...readOnlyInput, paddingLeft: '28px' }} />
                    </div>
                  </div>
                  <div style={{ flex: 1, minWidth: '120px' }}>
                    <label style={labelStyle}>Implementation fee</label>
                    <div style={{ position: 'relative' }}>
                      <span style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--vfo-muted)', fontSize: '14px' }}>$</span>
                      <input value={implementationFee} readOnly style={{ ...readOnlyInput, paddingLeft: '28px' }} />
                    </div>
                  </div>
                </div>
                <div>
                  <label style={labelStyle}>Total fee</label>
                  <div style={{ position: 'relative' }}>
                    <span style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--vfo-muted)', fontSize: '14px' }}>$</span>
                    <input value={existing.totalFee || totalFee.toFixed(2)} readOnly style={{ ...readOnlyInput, paddingLeft: '28px', background: 'rgba(27,146,84,0.08)', borderColor: 'rgba(27,146,84,0.2)' }} />
                  </div>
                </div>
              </>
            ) : (<>
              {grossMode && (
                <MemberGrossField
                  label={<>Client's price (gross){!isViewMode && <Req />}</>}
                  value={typedFee}
                  onChange={setTypedFee}
                  readOnly={isViewMode}
                  inputStyle={inputStyle}
                  readOnlyInput={readOnlyInput}
                  labelStyle={labelStyle}
                />
              )}
              <TotalFeeField
                label={grossMode ? MEMBER_PAYS_REQUEST_LABEL : <>Total tax planning fee{!isViewMode && <Req />}</>}
                value={totalFeeInput}
                onChange={setTypedFee}
                split={feeSplit}
                readOnly={isViewMode || grossMode}
                inputStyle={inputStyle}
                readOnlyInput={readOnlyInput}
                labelStyle={labelStyle}
                rangeInvalid={!isViewMode && !flatFeeSplit && String(totalFeeInput || '').trim() !== ''}
                note={AGREEMENT_AMOUNT_NOTE}
              >
                {customInitialOffered && (
                  <div style={{ marginTop: '10px' }}>
                    {isViewMode
                      ? (customInitialEnabled ? <label style={labelStyle}>Custom payment split</label> : null)
                      : (
                        <button
                          type="button"
                          onClick={() => setCustomInitialEnabled(v => !v)}
                          style={{
                            fontSize: '11px', padding: '3px 10px', borderRadius: '999px', fontWeight: 600, cursor: 'pointer', fontFamily: 'Inter, sans-serif',
                            ...(customInitialEnabled
                              ? { background: 'rgba(0,149,255,0.15)', color: '#0095ff', border: '1px solid rgba(0,149,255,0.3)' }
                              : { background: 'var(--vfo-tint)', color: 'var(--vfo-muted)', border: '1px solid var(--vfo-border-chip)' }),
                          }}
                        >
                          Allow custom split
                        </button>
                      )}
                    {customInitialEnabled && (
                      <div style={{ marginTop: '10px' }}>
                        <label style={labelStyle}>Custom initial retainer{!isViewMode && <Req />}</label>
                        <div style={{ position: 'relative' }}>
                          <span style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--vfo-muted)', fontSize: '14px' }}>$</span>
                          <input
                            value={customInitialInput}
                            onChange={e => setCustomInitialInput(e.target.value)}
                            placeholder="0.00"
                            readOnly={isViewMode}
                            style={{ ...(isViewMode ? readOnlyInput : inputStyle), paddingLeft: '28px', ...(customInitialInvalid ? { borderColor: '#e74c3c' } : {}) }}
                          />
                        </div>
                        {!isViewMode && (
                          <div style={{ fontSize: '11px', color: 'var(--vfo-muted)', marginTop: '4px' }}>
                            Replaces the flat ${INITIAL_RETAINER_FLAT.toLocaleString('en-US')} initial retainer. The final retainer and the implementation fee stay derived — only the initial/final boundary moves.
                          </div>
                        )}
                        {customInitialInvalid && <div style={{ color: '#e74c3c', fontWeight: 500, fontSize: '12px', marginTop: '6px' }}>{CUSTOM_INITIAL_RANGE_MESSAGE}</div>}
                      </div>
                    )}
                  </div>
                )}
              </TotalFeeField>
            </>)}
          </div>

          <div style={sectionStyle}>
            <div style={{ fontSize: '12px', color: '#0095ff', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '12px' }}>Revenue split</div>
            {isDirectPlan ? (
              <div style={{ fontSize: '12px', color: 'var(--vfo-muted)' }}>Direct pricing: 45% member / 45% tax planning group / 10% VFO Services (set automatically)</div>
            ) : (<>
            <div style={{ marginBottom: '10px' }}>
              <label style={labelStyle}>Split type{!isViewMode && !isStrategic && !memberPaysSplit && <Req />}</label>
              {isViewMode || isStrategic || memberPaysSplit
                ? <div style={readOnlyInput}>{memberPaysSplit && !isViewMode ? `${MEMBER_PAYS_SPLIT_TYPE} — set automatically (member paying)` : isStrategic && !isViewMode ? `Strategic Partner (${memberType}) — auto-calculated` : (splitType || '—')}</div>
                : <select value={splitType} onChange={e => setSplitType(e.target.value)} style={{ ...inputStyle, background: 'var(--vfo-card)' }}>
                    <option value="">-- Select --</option>
                    {splitOptions.map(s => <option key={s} value={s}>{s}</option>)}
                    {isLegacySplit && <option value={splitType} disabled>{splitType} (legacy)</option>}
                  </select>
              }
            </div>
            {splitType && (
              <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                {((isStrategic && !memberPaysSplit) || strategicPartnerShare) && (
                  <div style={{ flex: 1, minWidth: '120px' }}>
                    <label style={labelStyle}>Strategic Partner share</label>
                    <div style={{ position: 'relative' }}>
                      <span style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--vfo-muted)', fontSize: '14px' }}>$</span>
                      <input value={strategicPartnerShare} readOnly placeholder="0.00" style={{ ...readOnlyInput, paddingLeft: '28px' }} />
                    </div>
                  </div>
                )}
                <div style={{ flex: 1, minWidth: '120px' }}>
                  <label style={labelStyle}>Member share</label>
                  <div style={{ position: 'relative' }}>
                    <span style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--vfo-muted)', fontSize: '14px' }}>$</span>
                    <input value={memberShare} onChange={e => handleMemberShareChange(e.target.value)} placeholder="0.00" readOnly={isViewMode || isPresetSplit} style={{ ...(isViewMode || isPresetSplit ? readOnlyInput : inputStyle), paddingLeft: '28px' }} />
                  </div>
                </div>
                <div style={{ flex: 1, minWidth: '120px' }}>
                  <label style={labelStyle}>Tax Planner share</label>
                  <div style={{ position: 'relative' }}>
                    <span style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--vfo-muted)', fontSize: '14px' }}>$</span>
                    <input value={taxPlannerShare} onChange={e => handlePlannerShareChange(e.target.value)} placeholder="0.00" readOnly={isViewMode || isPresetSplit} style={{ ...(isViewMode || isPresetSplit ? readOnlyInput : inputStyle), paddingLeft: '28px' }} />
                  </div>
                </div>
                <div style={{ flex: 1, minWidth: '120px' }}>
                  <label style={labelStyle}>VFOS share</label>
                  <div style={{ position: 'relative' }}>
                    <span style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--vfo-muted)', fontSize: '14px' }}>$</span>
                    <input value={vfosShare} onChange={e => setVfosShare(e.target.value)} placeholder="0.00" readOnly={isViewMode || isPresetSplit} style={{ ...(isViewMode || isPresetSplit ? readOnlyInput : inputStyle), paddingLeft: '28px' }} />
                  </div>
                </div>
              </div>
            )}
            </>)}
          </div>

          {isDironInsley && (
            <div style={{ marginBottom: '16px' }}>
              <label style={labelStyle}>Discount applied due to previous Diron Insley planning issue?</label>
              {isViewMode
                ? <div style={{ ...inputStyle, opacity: 0.6 }}>{discountToggle}</div>
                : <select value={discountToggle} onChange={e => setDiscountToggle(e.target.value)} style={{ ...inputStyle, background: 'var(--vfo-card)' }}>
                    <option value="No">No</option>
                    <option value="Yes">Yes</option>
                  </select>
              }
              {discountToggle === 'Yes' && (
                <div style={{ marginTop: '10px' }}>
                  <label style={labelStyle}>Discount applied ($)</label>
                  <div style={{ position: 'relative' }}>
                    <span style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--vfo-muted)', fontSize: '14px' }}>$</span>
                    <input value={discountApplied} onChange={e => setDiscountApplied(moneyDigitsOnly(e.target.value))} inputMode="decimal" placeholder="0.00" style={{ ...(isViewMode ? readOnlyInput : inputStyle), paddingLeft: '28px' }} readOnly={isViewMode} />
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--vfo-muted)', marginTop: '4px' }}>Discount applied due to previous planning issue</div>
                  {/* Only a REAL discount gets a preview. At 0 or blank this
                      submits as no-discount, so a "-$0.00" line would be
                      describing an invoice line that will never exist. */}
                  {parseFloat(discountApplied) > 0 && (
                  <div style={{ marginTop: '10px', padding: '10px 12px', background: 'var(--vfo-tint)', borderRadius: '8px', border: '1px solid var(--vfo-border-chip)' }}>
                    <div style={{ fontSize: '11px', color: 'var(--vfo-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '8px' }}>Invoice preview</div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', color: 'var(--vfo-ink)', marginBottom: '4px' }}>
                      <span>Tax Planning Fee</span>
                      <span>${fmtMoney(totalFee + (parseFloat(discountApplied) || 0))}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', color: '#dc2626', fontWeight: 600, marginBottom: '4px' }}>
                      <span>Discount Applied*</span>
                      <span>-${fmtMoney(parseFloat(discountApplied) || 0)}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', color: 'var(--vfo-ink)', fontWeight: 700, borderTop: '1px solid var(--vfo-border-chip)', paddingTop: '6px', marginTop: '6px' }}>
                      <span>Net Payable</span>
                      <span>${fmtMoney(totalFee)}</span>
                    </div>
                  </div>
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {decision === 'Undecided' && (
        <div style={sectionStyle}>
          <div style={{ fontSize: '12px', color: '#0095ff', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '12px' }}>Meeting figures</div>
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            <div style={{ flex: 1, minWidth: '120px' }}>
              <label style={labelStyle}>Potential net savings{!isViewMode && !editMode && <Req />}</label>
              <div style={{ position: 'relative' }}>
                <span style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--vfo-muted)', fontSize: '14px' }}>$</span>
                <input value={potentialTaxSavings} onChange={e => setPotentialTaxSavings(e.target.value)} placeholder="0.00" style={{ ...(isViewMode || editMode ? readOnlyInput : inputStyle), paddingLeft: '28px' }} readOnly={isViewMode || editMode} />
              </div>
              {editMode && <div style={{ fontSize: '11px', color: 'var(--vfo-muted)', marginTop: '4px' }}>Quoted in the email already sent, so it stays as it was.</div>}
            </div>
            {isLegacyUndecided && (
              <div style={{ flex: 1, minWidth: '120px' }}>
                <label style={labelStyle}>Initial retainer</label>
                <div style={{ position: 'relative' }}>
                  <span style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--vfo-muted)', fontSize: '14px' }}>$</span>
                  <input value={initialRetainer} readOnly style={{ ...readOnlyInput, paddingLeft: '28px' }} />
                </div>
              </div>
            )}
          </div>
          {!isLegacyUndecided && !pricedUndecided && (
            <div style={{ marginTop: '12px' }}>
              {grossMode && (
                <MemberGrossField
                  label="Projected client's price (gross)"
                  value={typedProjected}
                  onChange={setTypedProjected}
                  readOnly={isViewMode}
                  inputStyle={inputStyle}
                  readOnlyInput={readOnlyInput}
                  labelStyle={labelStyle}
                />
              )}
              <TotalFeeField
                label={grossMode ? `Projected ${MEMBER_PAYS_REQUEST_LABEL.toLowerCase()}` : 'Projected total tax planning fee'}
                note={UNDECIDED_QUOTE_NOTE}
                value={projectedTotalInput}
                onChange={setTypedProjected}
                split={projectedSplit}
                readOnly={isViewMode || grossMode}
                rangeInvalid={!isViewMode && !projectedSplit && String(projectedTotalInput || '').trim() !== ''}
                projected
                inputStyle={inputStyle}
                readOnlyInput={readOnlyInput}
                labelStyle={labelStyle}
              />
            </div>
          )}
        </div>
      )}

      {decision && (
        <>
          <div style={{ fontSize: '12px', color: 'var(--vfo-muted)', marginBottom: '12px' }}>
            Extra Cc is now managed on the client profile (Additional Contacts).
          </div>

          <div style={{ marginBottom: '12px' }}>
            <label style={labelStyle}>Presentation link{!isViewMode && <Req />}</label>
            <input value={presentationLink} onChange={e => setPresentationLink(e.target.value)} placeholder="Paste Google Drive link to presentation..." style={isViewMode ? readOnlyInput : inputStyle} readOnly={isViewMode} />
            {!isViewMode && <div style={{ fontSize: '11px', color: 'var(--vfo-muted)', marginTop: '4px' }}>Export your presentation slides as a PDF, upload to Google Drive, then set sharing to "Anyone with the link can view" and paste the link here</div>}
          </div>

          {decision === 'Rapid' && !editMode && (
            <div style={{ marginBottom: '12px' }}>
              <label style={labelStyle}>Video link{!isViewMode && <Req />}</label>
              <input value={videoLink} onChange={e => setVideoLink(e.target.value)} placeholder="Paste the Loom link to the customized video..." style={isViewMode ? readOnlyInput : inputStyle} readOnly={isViewMode} />
              {!isViewMode && <div style={{ fontSize: '11px', color: 'var(--vfo-muted)', marginTop: '4px' }}>The email shows the video's thumbnail with a "Watch the video" button (email cannot play video inline). Must start with https://</div>}
            </div>
          )}


          {!isViewMode && (
            <>
              {needsPlannerAllocation && (
                <div style={{ fontSize: '12px', color: '#e06717', fontWeight: 600, marginBottom: '8px' }}>You must allocate a tax planner before submitting.</div>
              )}
              {customSplitMismatch && (
                <div style={{ color: '#e74c3c', fontWeight: 500, fontSize: '13px', marginBottom: '8px' }}>Revenue split (${customSplitTotal.toFixed(2)}) must equal Total Fee (${totalFee.toFixed(2)})</div>
              )}
              {presentationMissing && presentationTrimmed !== '' && (
                <div style={{ fontSize: '12px', color: '#e06717', fontWeight: 600, marginBottom: '8px' }}>The presentation link must be a full web link, starting https://</div>
              )}
              {videoMissing && String(videoLink || '').trim() !== '' && (
                <div style={{ fontSize: '12px', color: '#e06717', fontWeight: 600, marginBottom: '8px' }}>The video link must be a full web link, starting https://</div>
              )}
              {editMode ? (
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button onClick={handleSubmit} disabled={blockSubmit} style={{ ...btnState(btnPrimary, blockSubmit), flex: 1, padding: '12px', fontSize: '15px' }}>
                    {submitting ? 'Saving...' : 'Save pricing'}
                  </button>
                  {onCancel && <button onClick={onCancel} disabled={submitting} style={{ ...btnState(btnSecondary, submitting), padding: '12px 20px', fontSize: '15px' }}>Cancel</button>}
                </div>
              ) : (
                <button onClick={handleSubmit} disabled={blockSubmit} style={{ ...btnState(btnPrimary, blockSubmit), width: '100%', padding: '12px', fontSize: '15px' }}>
                  {submitting ? (decision === 'Rapid' ? 'Sending...' : 'Submitting...') : (decision === 'Rapid' ? 'Send Rapid Route email' : 'Submit Outcome')}
                </button>
              )}
            </>
          )}
        </>
      )}
    </div>
  )
}

// Compact pricing form for Phase 4c: admin completes pricing after the client
// picked Yes (or Yes-via-extra-meeting). Mirrors the Yes-branch fields of
// TaxDecisionForm but with no decision dropdown and a configurable submit
// handler so the same component can fire either automation_TAX_pricing or
// automation_TAX_extrameeting.
function TaxPricingForm({ submitLabel = 'Submit', onSubmit, onCancel, memberCategory, memberType, programType, memberNumber, plan, defaultRiskMindset = '' }) {
  const isStrategic = memberCategory === 'strategic_member' && hasStrategicSplit(memberType)
  const isDironInsley = memberNumber === DISCOUNT_MEMBER_NUMBER
  const needsPlannerAllocation = !plan?.tax_planner_id
  // Pre-selected from the "Client risk profile complete" step (2026-12-01), editable.
  const [taxRiskMindset, setTaxRiskMindset] = useState(defaultRiskMindset || '')
  useEffect(() => {
    if (defaultRiskMindset) setTaxRiskMindset(prev => prev || defaultRiskMindset)
  }, [defaultRiskMindset])
  const [typedFee, setTypedFee] = useState('')
  const [splitType, setSplitType] = useState('')
  const [memberShare, setMemberShare] = useState('')
  const [taxPlannerShare, setTaxPlannerShare] = useState('')
  const [vfosShare, setVfosShare] = useState('')
  const [strategicPartnerShare, setStrategicPartnerShare] = useState('')
  const [discountToggle, setDiscountToggle] = useState('No')
  const [discountApplied, setDiscountApplied] = useState('')
  const [submitting, setSubmitting] = useState(false)

  // Member paying on a classic plan: the typed figure is the client's price and the
  // total is two thirds of it (see memberPaysRequest).
  const grossMode = plan?.member_paying_on_behalf === true && plan?.tax_route !== 'direct'
  const totalFeeInput = grossMode ? memberPaysRequest(typedFee) : typedFee

  // This form only ever prices a NEW plan, so there is no legacy shape to render.
  const feeSplit = feeSplitFromInput(totalFeeInput)
  const totalFee = feeSplit?.total || 0

  useEffect(() => {
    if (splitType === '1/3 Member, 1/3 Tax Planner, 1/3 VFOS') {
      const share = (totalFee / 3).toFixed(2)
      const vs = (totalFee - parseFloat(share) - parseFloat(share)).toFixed(2)
      setMemberShare(share); setTaxPlannerShare(share); setVfosShare(vs)
    }
  }, [splitType, totalFee])

  // Member signing + paying (chosen at the decision, stored on the plan): the split
  // is LOCKED to 50% Tax Planner / 50% VFOS, member $0 (2026-10-21).
  const memberPaysSplit = plan?.member_paying_on_behalf === true
  useEffect(() => {
    if (!memberPaysSplit) return
    const shares = memberPaysTaxShares(totalFee)
    setSplitType(MEMBER_PAYS_SPLIT_TYPE)
    setMemberShare('0.00'); setTaxPlannerShare(shares.planner); setVfosShare(shares.vfos); setStrategicPartnerShare('')
  }, [memberPaysSplit, totalFee])

  // Strategic members: fixed split auto-computed off the total fee. Tax
  // Priorities uses the 'tax' rules for BOTH programs (program 1 and 4).
  useEffect(() => {
    if (!isStrategic || memberPaysSplit) return
    if (splitType !== 'Strategic Partner') setSplitType('Strategic Partner')
    const shares = computeStrategicShares(memberType, 'tax', totalFee)
    if (shares) {
      setMemberShare(shares.member.toFixed(2))
      setTaxPlannerShare((shares.planner ?? 0).toFixed(2))
      setVfosShare(shares.vfos.toFixed(2))
      setStrategicPartnerShare(shares.strategic.toFixed(2))
    } else {
      setMemberShare(''); setTaxPlannerShare(''); setVfosShare(''); setStrategicPartnerShare('')
    }
  }, [isStrategic, memberType, totalFee, splitType])

  const inputStyle = formInput
  const labelStyle = { fontSize: '11px', color: 'var(--vfo-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: '6px' }
  const sectionStyle = tintBox
  const riskOptions = ['Yes — Risk 1 — Very Conservative Mindset','Yes — Risk 2 - Moderately Conservative Mindset','Yes — Risk 3 — Average Risk Mindset','Yes — Risk 4 — Moderately Aggressive Mindset','Yes — Risk 5 — Very Aggressive Mindset']
  const splitOptions = ['1/3 Member, 1/3 Tax Planner, 1/3 VFOS', 'Custom']
  const isPresetSplit = splitType && splitType !== 'Custom'
  const isLegacySplit = splitType && splitType !== 'Custom' && splitType !== 'Strategic Partner' && !splitOptions.includes(splitType)
  // Custom split must sum to the total fee (mirrors MAP 1 PIPDecisionForm).
  const customSplitTotal = (parseFloat(memberShare) || 0) + (parseFloat(taxPlannerShare) || 0) + (parseFloat(vfosShare) || 0)
  const customSplitMismatch = splitType === 'Custom' && Math.abs(customSplitTotal - totalFee) > 0.01
  const blockSubmit = submitting || needsPlannerAllocation || customSplitMismatch || !feeSplit

  // Custom split: all three shares (member, tax-planner, VFOS) are freely
  // editable and must sum to the total fee (validated on submit). The preset
  // and Strategic splits stay auto-computed.
  function handleMemberShareChange(val) { setMemberShare(val) }
  function handlePlannerShareChange(val) { setTaxPlannerShare(val) }

  async function handle() {
    // Risk mindset gets a MESSAGE, not a silent return: a blank one used to be
    // stored as NULL and shipped an empty [TAX_RISK_MINDSET] into the agreement
    // PDF, and this form is the one that chains sendagreement.
    if (String(taxRiskMindset ?? '').trim() === '') {
      alert('Please select a tax risk mindset.')
      return
    }
    if (!feeSplit) {
      alert('Please enter the total tax planning fee.')
      return
    }
    // A Direct plan shows no split controls — the server applies the fixed
    // 45/45/10 preset whatever is sent — so the split is not required there.
    // Everywhere else a missing split gets a MESSAGE, not a silent return.
    const isDirectPlan = plan?.tax_route === 'direct'
    if (!isDirectPlan && !splitType) {
      alert('Please select a split type.')
      return
    }
    // Toggle Yes with no usable amount submits as no-discount — see the same
    // rule on the Tax 3 decision form.
    if (splitType === 'Custom') {
      const splitTotal = (parseFloat(memberShare) || 0) + (parseFloat(taxPlannerShare) || 0) + (parseFloat(vfosShare) || 0)
      if (Math.abs(splitTotal - totalFee) > 0.01) {
        alert('The three shares must add up to the total fee.')
        return
      }
    }
    setSubmitting(true)
    try {
      await onSubmit({
        taxRiskMindset,
        totalFee: feeSplit.total.toFixed(2),
        ...(grossMode ? { grossFee: parseFloat(String(typedFee).replace(/[$,\s]/g, '')).toFixed(2) } : {}),
        splitType: isDirectPlan ? 'Direct 45/45/10' : splitType,
        memberShare,
        taxPlannerShare,
        vfosShare,
        ...(isStrategic && !memberPaysSplit ? { strategicPartnerShare } : {}),
        ...(isDironInsley && discountToggle === 'Yes' && parseFloat(discountApplied) > 0
          ? { discountApplied: parseFloat(discountApplied) }
          : {}),
      })
    } catch (err) {
      console.error(err)
      alert('Submit failed: ' + (err?.message || 'unknown'))
    } finally { setSubmitting(false) }
  }

  return (
    <div style={{ marginLeft: '18px', marginTop: '8px', marginBottom: '8px', padding: '14px 16px', background: 'var(--vfo-tint)', borderRadius: '10px', border: '1px solid var(--vfo-tint-deep)', fontFamily: 'Inter, sans-serif' }}>
      <div style={{ fontSize: '11px', color: '#0095ff', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '12px' }}>Complete pricing &amp; send agreement</div>

      <div style={{ marginBottom: '10px' }}>
        <label style={labelStyle}>Tax risk mindset<Req /></label>
        <select value={taxRiskMindset} onChange={e => setTaxRiskMindset(e.target.value)} style={{ ...inputStyle, background: 'var(--vfo-card)' }}>
          <option value="">-- Select --</option>
          {riskOptions.map(r => <option key={r} value={r}>{r}</option>)}
        </select>
      </div>

      <div style={sectionStyle}>
        <div style={{ fontSize: '12px', color: '#0095ff', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '10px' }}>Fee details</div>
        {grossMode && (
          <MemberGrossField
            label={<>Client's price (gross)<Req /></>}
            value={typedFee}
            onChange={setTypedFee}
            inputStyle={inputStyle}
            labelStyle={labelStyle}
          />
        )}
        <TotalFeeField
          label={grossMode ? MEMBER_PAYS_REQUEST_LABEL : <>Total tax planning fee<Req /></>}
          value={totalFeeInput}
          onChange={setTypedFee}
          split={feeSplit}
          readOnly={grossMode}
          rangeInvalid={!feeSplit && String(totalFeeInput || '').trim() !== ''}
          note={AGREEMENT_AMOUNT_NOTE}
          inputStyle={inputStyle}
          readOnlyInput={{ ...inputStyle, opacity: 0.6, pointerEvents: 'none' }}
          labelStyle={labelStyle}
        />
      </div>

      <div style={sectionStyle}>
        <div style={{ fontSize: '12px', color: '#0095ff', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '10px' }}>Revenue split</div>
        {plan?.tax_route === 'direct' ? (
          <div style={{ fontSize: '12px', color: 'var(--vfo-muted)' }}>Direct pricing: 45% member / 45% tax planning group / 10% VFO Services (set automatically)</div>
        ) : (<>
        <div style={{ marginBottom: '10px' }}>
          <label style={labelStyle}>Split type{!isStrategic && !memberPaysSplit && <Req />}</label>
          {isStrategic || memberPaysSplit
            ? <div style={{ ...inputStyle, opacity: 0.6, pointerEvents: 'none' }}>{memberPaysSplit ? `${MEMBER_PAYS_SPLIT_TYPE} — set automatically (member paying)` : `Strategic Partner (${memberType}) — auto-calculated`}</div>
            : <select value={splitType} onChange={e => setSplitType(e.target.value)} style={{ ...inputStyle, background: 'var(--vfo-card)' }}>
                <option value="">-- Select --</option>
                {splitOptions.map(s => <option key={s} value={s}>{s}</option>)}
                {isLegacySplit && <option value={splitType} disabled>{splitType} (legacy)</option>}
              </select>
          }
        </div>
        {splitType && (
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            {isStrategic && !memberPaysSplit && (
              <div style={{ flex: 1, minWidth: '120px' }}>
                <label style={labelStyle}>Strategic Partner share</label>
                <div style={{ position: 'relative' }}>
                  <span style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--vfo-muted)', fontSize: '14px' }}>$</span>
                  <input value={strategicPartnerShare} readOnly placeholder="0.00" style={{ ...inputStyle, paddingLeft: '28px', opacity: 0.6 }} />
                </div>
              </div>
            )}
            <div style={{ flex: 1, minWidth: '120px' }}>
              <label style={labelStyle}>Member share</label>
              <div style={{ position: 'relative' }}>
                <span style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--vfo-muted)', fontSize: '14px' }}>$</span>
                <input value={memberShare} onChange={e => handleMemberShareChange(e.target.value)} placeholder="0.00" readOnly={isPresetSplit} style={{ ...inputStyle, paddingLeft: '28px', ...(isPresetSplit ? { opacity: 0.6 } : {}) }} />
              </div>
            </div>
            <div style={{ flex: 1, minWidth: '120px' }}>
              <label style={labelStyle}>Tax Planner share</label>
              <div style={{ position: 'relative' }}>
                <span style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--vfo-muted)', fontSize: '14px' }}>$</span>
                <input value={taxPlannerShare} onChange={e => handlePlannerShareChange(e.target.value)} placeholder="0.00" readOnly={isPresetSplit} style={{ ...inputStyle, paddingLeft: '28px', ...(isPresetSplit ? { opacity: 0.6 } : {}) }} />
              </div>
            </div>
            <div style={{ flex: 1, minWidth: '120px' }}>
              <label style={labelStyle}>VFOS share</label>
              <div style={{ position: 'relative' }}>
                <span style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--vfo-muted)', fontSize: '14px' }}>$</span>
                <input value={vfosShare} onChange={e => setVfosShare(e.target.value)} placeholder="0.00" readOnly={isPresetSplit} style={{ ...inputStyle, paddingLeft: '28px', ...(isPresetSplit ? { opacity: 0.6 } : {}) }} />
              </div>
            </div>
          </div>
        )}
        </>)}
      </div>

      {isDironInsley && (
        <div style={{ marginBottom: '10px' }}>
          <label style={labelStyle}>Discount applied due to previous Diron Insley planning issue?</label>
          <select value={discountToggle} onChange={e => setDiscountToggle(e.target.value)} style={{ ...inputStyle, background: 'var(--vfo-card)' }}>
            <option value="No">No</option>
            <option value="Yes">Yes</option>
          </select>
          {discountToggle === 'Yes' && (
            <div style={{ marginTop: '10px' }}>
              <label style={labelStyle}>Discount applied ($)</label>
              <div style={{ position: 'relative' }}>
                <span style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--vfo-muted)', fontSize: '14px' }}>$</span>
                <input value={discountApplied} onChange={e => setDiscountApplied(moneyDigitsOnly(e.target.value))} inputMode="decimal" placeholder="0.00" style={{ ...inputStyle, paddingLeft: '28px' }} />
              </div>
              <div style={{ fontSize: '11px', color: 'var(--vfo-muted)', marginTop: '4px' }}>Discount applied due to previous planning issue</div>
              {/* Only a REAL discount gets a preview — see the same rule on the
                  Tax 3 decision form. */}
              {parseFloat(discountApplied) > 0 && (
              <div style={{ marginTop: '10px', padding: '10px 12px', background: 'var(--vfo-tint)', borderRadius: '8px', border: '1px solid var(--vfo-border-chip)' }}>
                <div style={{ fontSize: '11px', color: 'var(--vfo-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '8px' }}>Invoice preview</div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', color: 'var(--vfo-ink)', marginBottom: '4px' }}>
                  <span>Tax Planning Fee</span>
                  <span>${fmtMoney(totalFee + (parseFloat(discountApplied) || 0))}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', color: '#dc2626', fontWeight: 600, marginBottom: '4px' }}>
                  <span>Discount Applied*</span>
                  <span>-${fmtMoney(parseFloat(discountApplied) || 0)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', color: 'var(--vfo-ink)', fontWeight: 700, borderTop: '1px solid var(--vfo-border-chip)', paddingTop: '6px', marginTop: '6px' }}>
                  <span>Net Payable</span>
                  <span>${fmtMoney(totalFee)}</span>
                </div>
              </div>
              )}
            </div>
          )}
        </div>
      )}

      {needsPlannerAllocation && (
        <div style={{ fontSize: '12px', color: '#e06717', fontWeight: 600, marginTop: '10px', textAlign: 'right' }}>You must allocate a tax planner before submitting.</div>
      )}
      {customSplitMismatch && (
        <div style={{ color: '#e74c3c', fontWeight: 500, fontSize: '13px', marginTop: '10px', textAlign: 'right' }}>Revenue split (${customSplitTotal.toFixed(2)}) must equal Total Fee (${totalFee.toFixed(2)})</div>
      )}
      <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: '14px' }}>
        {onCancel && <button disabled={submitting} onClick={onCancel} style={{ padding: '8px 16px', borderRadius: '6px', fontSize: '12px', cursor: 'pointer', border: '1px solid var(--vfo-border-strong)', background: 'transparent', color: 'var(--vfo-muted)' }}>Cancel</button>}
        <button disabled={blockSubmit} onClick={handle} style={btnState(btnPrimary, blockSubmit)}>{submitting ? 'Submitting…' : submitLabel}</button>
      </div>
    </div>
  )
}

// LEGACY SHAPE ONLY. The per-strategy amounts stopped being collected when the
// assess form became four flat totals (#306) — these keys, the summary table
// below and its two helpers now serve exactly one thing: rendering an old
// strategy-format row read-only. Nothing writes them any more.
const ASSESS_AMOUNT_KEYS = ['invest_y1', 'invest_y2', 'gross_y1', 'gross_y2']
const ASSESS_AMOUNT_FIELDS = [
  { key: 'invest_y1', label: 'Investment Cost — Year 1' },
  { key: 'invest_y2', label: 'Investment Cost — Year 2' },
  { key: 'gross_y1', label: 'Gross Savings — Year 1' },
  { key: 'gross_y2', label: 'Gross Savings — Year 2' },
]
const assessNum = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0 }
const assessMoney = (n) => `${n < 0 ? '-' : ''}$${fmtMoney(Math.abs(n || 0))}`

function assessComputeRows(strategies) {
  return (strategies || []).map(s => {
    const iy1 = assessNum(s?.invest_y1), iy2 = assessNum(s?.invest_y2)
    const gy1 = assessNum(s?.gross_y1), gy2 = assessNum(s?.gross_y2)
    return {
      name: String(s?.name || '').trim() || 'Untitled strategy',
      invest: { y1: iy1, y2: iy2, total: iy1 + iy2 },
      gross: { y1: gy1, y2: gy2, total: gy1 + gy2 },
      net: { y1: gy1 - iy1, y2: gy2 - iy2, total: (gy1 + gy2) - (iy1 + iy2) },
    }
  })
}

function assessSectionSum(rows, key) {
  return rows.reduce((a, r) => ({ y1: a.y1 + r[key].y1, y2: a.y2 + r[key].y2, total: a.total + r[key].total }), { y1: 0, y2: 0, total: 0 })
}

function AssessSummaryTable({ rows }) {
  const sections = [
    { key: 'invest', label: 'Investment Costs' },
    { key: 'gross', label: 'Gross Tax Plan Savings' },
    { key: 'net', label: 'Net Tax Savings' },
  ]
  const cell = { padding: '5px 10px', fontSize: '12px', color: 'var(--vfo-ink)', textAlign: 'right', whiteSpace: 'nowrap' }
  const nameCell = { ...cell, textAlign: 'left', color: 'var(--vfo-muted)' }
  const head = { ...cell, fontSize: '10px', fontWeight: 600, color: 'var(--vfo-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }
  const sumCell = { ...cell, fontWeight: 700, borderTop: '1px solid var(--vfo-border-chip)' }
  return (
    <div style={{ overflowX: 'auto', border: '1px solid var(--vfo-border-chip)', borderRadius: '8px', background: 'var(--vfo-card)' }}>
      <table style={{ width: '100%', minWidth: '440px', borderCollapse: 'collapse', fontFamily: 'Inter, sans-serif' }}>
        <thead>
          <tr>
            <th style={{ ...head, textAlign: 'left' }}>Strategy</th>
            <th style={head}>Total</th>
            <th style={head}>Year 1</th>
            <th style={head}>Year 2</th>
          </tr>
        </thead>
        {sections.map(sec => {
          const sum = assessSectionSum(rows, sec.key)
          return (
            <tbody key={sec.key}>
              <tr>
                <td colSpan={4} style={{ padding: '9px 10px 4px', fontSize: '11px', fontWeight: 700, color: 'var(--vfo-ink)', textTransform: 'uppercase', letterSpacing: '0.5px', borderTop: '1px solid var(--vfo-border-chip)' }}>{sec.label}</td>
              </tr>
              {rows.map((r, i) => (
                <tr key={i}>
                  <td style={nameCell}>{r.name}</td>
                  <td style={cell}>{assessMoney(r[sec.key].total)}</td>
                  <td style={cell}>{assessMoney(r[sec.key].y1)}</td>
                  <td style={cell}>{assessMoney(r[sec.key].y2)}</td>
                </tr>
              ))}
              <tr>
                <td style={{ ...sumCell, textAlign: 'left' }}>Total</td>
                <td style={sumCell}>{assessMoney(sum.total)}</td>
                <td style={sumCell}>{assessMoney(sum.y1)}</td>
                <td style={sumCell}>{assessMoney(sum.y2)}</td>
              </tr>
            </tbody>
          )
        })}
      </table>
    </div>
  )
}

function AssessMoneyInput({ label, value, onChange, inputStyle, labelStyle }) {
  return (
    <div>
      <label style={labelStyle}>{label}</label>
      <div style={{ position: 'relative' }}>
        <span style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--vfo-muted)', fontSize: '13px' }}>$</span>
        <input type="number" min="0" step="0.01" value={value} onChange={e => onChange(e.target.value)} placeholder="0.00" style={{ ...inputStyle, paddingLeft: '24px' }} />
      </div>
    </div>
  )
}

// The THREE per-year totals, in entry order. The labels are part of the FE/BE
// validation contract — the required-field messages name them verbatim on both
// sides, with the year suffixed (#306).
const ASSESS_YEAR_FIELDS = [
  { key: 'taxes_without_plan', label: 'Total Tax without the Plan' },
  { key: 'taxes_with_plan', label: 'Total Tax with the Plan' },
  { key: 'cash_outlay', label: 'Total Cash Outlay for the Strategies' },
]
// The fee is a SINGLE ENGAGEMENT-LEVEL figure, not a per-year one: entered once
// at the top of the form, stored flat, and attributed entirely to year 1 by the
// deck. Its message carries NO year suffix.
const ASSESS_FEE_LABEL = 'VFO Services Tax Planning Fee'
// Appended to every per-year label AND to every per-year validation message. The
// BE builds its strings by concatenating the identical suffix — change one side
// and you must change the other.
const ASSESS_Y1_SUFFIX = ' — Year 1'
const ASSESS_Y2_SUFFIX = ' — Year 2'
const ASSESS_NOTES_MAX = 5000

// Mirrors the deck generator's math (actions/tax/generate-presentation.ts):
// gross = without − with is DERIVED, never entered. `fee` is passed separately
// because only YEAR 1 carries it — year 2's net subtracts outlay alone. Returns
// null until BOTH tax totals of the group are real numbers, so a half-typed form
// shows '—' rather than a figure that is wrong. The outlay and fee coerce
// blank→0 while typing (submit is what enforces required), exactly as the old
// live summary did.
function assessGroupSummary(values, fee) {
  const w = parseFloat(values?.taxes_without_plan)
  const t = parseFloat(values?.taxes_with_plan)
  if (!Number.isFinite(w) || !Number.isFinite(t) || w <= 0) return null
  const gross = w - t
  return { w, gross, net: gross - assessNum(values?.cash_outlay) - assessNum(fee) }
}

function assessSummary(values, fee) {
  const s = assessGroupSummary(values, fee)
  return s ? { gross: s.gross, net: s.net, pct: Math.round((s.gross / s.w) * 100) } : null
}

// One line, two shapes. With a usable year-2 group it reads per-year AND
// combined; without one it is byte-for-byte the single-year line it always was.
// Year 1's net carries the WHOLE fee and year 2's carries none, matching the
// deck; the combined figures are the SUMS of the per-year ones and the
// percentage divides by W1+W2 — the same construction the backend uses, so the
// line can never disagree with the deck.
function AssessSummaryLine({ values, values2, fee, style }) {
  const s1 = assessGroupSummary(values, fee)
  const s2 = values2 ? assessGroupSummary(values2, 0) : null
  if (s1 && s2) {
    const gross = s1.gross + s2.gross
    const net = s1.net + s2.net
    const pct = Math.round((gross / (s1.w + s2.w)) * 100)
    return (
      <div style={style}>
        Year 1: gross {assessMoney(s1.gross)} · net {assessMoney(s1.net)} · Year 2: gross {assessMoney(s2.gross)} · net {assessMoney(s2.net)} · Combined: gross {assessMoney(gross)} · net {assessMoney(net)} · {pct}%
      </div>
    )
  }
  const s = assessSummary(values, fee)
  return (
    <div style={style}>
      Gross Tax Benefit: {s ? assessMoney(s.gross) : '—'} · Net Benefit: {s ? assessMoney(s.net) : '—'} · Tax Reduced: {s ? `${s.pct}%` : '—'}
    </div>
  )
}

function AssessTaxForm({ task, plan, saveTask, existingData, onSubmitted, onCancel, editing = false, existingCompletedDate = null }) {
  const isViewMode = !!existingData && !editing
  // THREE historical shapes live in `assess_form` and all three must render:
  // the current four totals, the 2026-07→08 strategy list, and the original
  // single-question placeholder. Only the first is ever written now.
  const isNewShape = existingData?.taxes_with_plan != null
  const isStructured = Array.isArray(existingData?.strategies)
  const legacyAnswer = (!isNewShape && !isStructured) ? (existingData?.question_1 || '') : ''
  // Editing over an older row prefills whatever it legitimately carries (fee and
  // taxes_without_plan existed in the strategy shape too); the two newer fields
  // start blank because nothing in the old row can supply them.
  const [fee, setFee] = useState(() => (existingData?.fee != null ? String(existingData.fee) : ''))
  const [totals, setTotals] = useState(() => {
    const init = {}
    ASSESS_YEAR_FIELDS.forEach(f => { init[f.key] = existingData?.[f.key] != null ? String(existingData[f.key]) : '' })
    return init
  })
  // Year 2 is stored NESTED and OPTIONAL — a row without it is a valid one-year
  // plan, not a broken one — and it carries THREE fields, never a fee. The toggle
  // starts on only when the row already carries the group.
  const existingY2 = (existingData?.year2 && typeof existingData.year2 === 'object' && !Array.isArray(existingData.year2))
    ? existingData.year2
    : null
  const [year2On, setYear2On] = useState(!!existingY2)
  const [totals2, setTotals2] = useState(() => {
    const init = {}
    ASSESS_YEAR_FIELDS.forEach(f => { init[f.key] = existingY2?.[f.key] != null ? String(existingY2[f.key]) : '' })
    return init
  })
  const [notes, setNotes] = useState(() => (typeof existingData?.notes === 'string' ? existingData.notes : ''))
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')

  const inputStyle = formInput
  const labelStyle = { fontSize: '11px', color: 'var(--vfo-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: '6px' }
  const wrapStyle = { marginLeft: '18px', padding: '16px', background: 'var(--vfo-tint)', borderRadius: '10px', border: '1px solid var(--vfo-tint-deep)', marginTop: '4px', marginBottom: '8px' }
  const sectionLabelStyle = { fontSize: '11px', color: 'var(--vfo-ink)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '8px' }
  const mutedLineStyle = { fontSize: '11px', color: 'var(--vfo-muted)', marginTop: '8px' }
  const gridStyle = { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 240px))', gap: '12px' }
  // Year groups: all three inputs on ONE row, and the label boxes get a fixed
  // two-line height so an input whose label wraps to two lines does not sit
  // lower than its one-line neighbours.
  const yearGridStyle = { display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 240px))', gap: '12px' }
  const yearLabelStyle = { ...labelStyle, minHeight: '28px' }

  const setTotal = (key, value) => setTotals(prev => ({ ...prev, [key]: value }))
  const setTotal2 = (key, value) => setTotals2(prev => ({ ...prev, [key]: value }))

  // A year-2 group with nothing in it counts as toggle-OFF even while it is on
  // screen — flipping the toggle on and then leaving it empty must never block
  // the save. The backend applies the identical test to the posted object.
  const y2HasAny = year2On && ASSESS_YEAR_FIELDS.some(f => String(totals2[f.key] ?? '').trim() !== '')

  async function handleSubmit() {
    // Kept in EXACT lockstep with actions/tax/save-assess-form.ts (gotcha #306) —
    // same rules in the same order, same wording, so the message never changes
    // depending on which side rejected it. Fee first (engagement-level, no year
    // suffix), then year 1, then year 2 (only when its group is non-blank), then
    // the notes length.
    const feeNum = parseFloat(fee)
    if (!Number.isFinite(feeNum) || feeNum < 0) {
      setSubmitError(`${ASSESS_FEE_LABEL} is required`)
      return
    }
    if (feeNum > MAX_TOTAL_FEE) {
      setSubmitError(`${ASSESS_FEE_LABEL} must be no more than $${MAX_TOTAL_FEE.toLocaleString('en-US')}`)
      return
    }
    const readGroup = (src, suffix) => {
      const nums = {}
      for (const f of ASSESS_YEAR_FIELDS) {
        const n = parseFloat(src[f.key])
        if (!Number.isFinite(n) || n < 0) {
          return { error: `${f.label}${suffix} is required` }
        }
        nums[f.key] = Math.round(n * 100) / 100
      }
      if (nums.taxes_with_plan >= nums.taxes_without_plan) {
        return { error: `Total Tax with the Plan must be less than Total Tax without the Plan${suffix}` }
      }
      return { nums }
    }

    const y1 = readGroup(totals, ASSESS_Y1_SUFFIX)
    if (y1.error) { setSubmitError(y1.error); return }
    let y2nums = null
    if (y2HasAny) {
      const y2 = readGroup(totals2, ASSESS_Y2_SUFFIX)
      if (y2.error) { setSubmitError(y2.error); return }
      y2nums = y2.nums
    }
    const trimmedNotes = notes.trim()
    if (trimmedNotes.length > ASSESS_NOTES_MAX) {
      setSubmitError(`Notes must be ${ASSESS_NOTES_MAX} characters or fewer`)
      return
    }
    const nums = y1.nums
    setSubmitError('')
    setSubmitting(true)
    try {
      await callApi('tax_save_assess_form', {
        tax_plan_id: plan.id,
        form: {
          // The fee and the year-1 keys stay FLAT and unchanged — that is what
          // lets an old deployed frontend keep posting successfully here.
          fee: Math.round(feeNum * 100) / 100,
          taxes_without_plan: nums.taxes_without_plan,
          taxes_with_plan: nums.taxes_with_plan,
          cash_outlay: nums.cash_outlay,
          ...(y2nums ? { year2: y2nums } : {}),
          ...(trimmedNotes ? { notes: trimmedNotes } : {}),
        },
      })
      await saveTask(task.id, 'Completed', existingCompletedDate || null)
      if (onSubmitted) onSubmitted()
    } catch (err) {
      console.error(err)
      setSubmitError(err?.message || 'Submit failed')
    } finally {
      setSubmitting(false)
    }
  }

  // View branch 1 — the original single-question placeholder shape.
  if (isViewMode && !isNewShape && !isStructured) {
    return (
      <div style={wrapStyle}>
        <div style={{ marginBottom: '16px' }}>
          <label style={labelStyle}>Question 1</label>
          <div style={{ ...inputStyle, opacity: 0.6, whiteSpace: 'pre-wrap' }}>{existingData?.question_1 || '—'}</div>
        </div>
      </div>
    )
  }

  // View branch 2 — the old strategy-list shape, rendered exactly as it always
  // was. Nothing writes this shape any more; editing the step replaces it.
  if (isViewMode && !isNewShape) {
    return (
      <div style={wrapStyle}>
        <div style={{ ...gridStyle, marginBottom: '14px' }}>
          <div>
            <label style={labelStyle}>Fee</label>
            <div style={{ ...inputStyle, opacity: 0.6 }}>{assessMoney(assessNum(existingData?.fee))}</div>
          </div>
          <div>
            <label style={labelStyle}>Total Taxes – without a Tax Plan</label>
            <div style={{ ...inputStyle, opacity: 0.6 }}>{existingData?.taxes_without_plan != null ? assessMoney(assessNum(existingData.taxes_without_plan)) : '—'}</div>
          </div>
        </div>
        <div style={sectionLabelStyle}>Summary</div>
        <AssessSummaryTable rows={assessComputeRows(existingData?.strategies)} />
      </div>
    )
  }

  // View branch 3 — the current shape: the flat year-1 totals, plus the optional
  // nested year-2 group and the optional notes when the row carries them.
  if (isViewMode) {
    const readOnlyGroup = (src, suffix) => (
      <div style={yearGridStyle}>
        {ASSESS_YEAR_FIELDS.map(f => (
          <div key={f.key}>
            <label style={yearLabelStyle}>{f.label}{suffix}</label>
            <div style={{ ...inputStyle, opacity: 0.6 }}>{src?.[f.key] != null ? assessMoney(assessNum(src[f.key])) : '—'}</div>
          </div>
        ))}
      </div>
    )
    return (
      <div style={wrapStyle}>
        <div style={{ ...gridStyle, marginBottom: '14px' }}>
          <div>
            <label style={labelStyle}>{ASSESS_FEE_LABEL}</label>
            <div style={{ ...inputStyle, opacity: 0.6 }}>{existingData?.fee != null ? assessMoney(assessNum(existingData.fee)) : '—'}</div>
          </div>
        </div>
        <div style={sectionLabelStyle}>Year 1</div>
        {readOnlyGroup(existingData, ASSESS_Y1_SUFFIX)}
        {existingY2 && (
          <>
            <div style={{ ...sectionLabelStyle, marginTop: '14px' }}>Year 2</div>
            {readOnlyGroup(existingY2, ASSESS_Y2_SUFFIX)}
          </>
        )}
        <AssessSummaryLine values={existingData || {}} values2={existingY2} fee={existingData?.fee} style={mutedLineStyle} />
        {typeof existingData?.notes === 'string' && existingData.notes.trim() && (
          <div style={{ marginTop: '14px' }}>
            <label style={labelStyle}>Notes</label>
            <div style={{ ...inputStyle, opacity: 0.6, whiteSpace: 'pre-wrap' }}>{existingData.notes}</div>
          </div>
        )}
      </div>
    )
  }

  return (
    <div style={wrapStyle}>
      {editing && legacyAnswer && (
        <div style={{ marginBottom: '16px' }}>
          <label style={labelStyle}>Previous answer — will be replaced when you save</label>
          <div style={{ ...inputStyle, opacity: 0.6, whiteSpace: 'pre-wrap' }}>{legacyAnswer}</div>
        </div>
      )}
      {editing && isStructured && (
        <div style={{ marginBottom: '16px' }}>
          <label style={labelStyle}>Previous answer — will be replaced when you save</label>
          <div style={{ ...inputStyle, opacity: 0.6 }}>
            Old strategy-format entry ({existingData.strategies.length} {existingData.strategies.length === 1 ? 'strategy' : 'strategies'}) — saving the four totals below replaces it.
          </div>
        </div>
      )}
      {/* The fee is entered ONCE for the whole engagement — it sits above both
          year groups and its label carries no year suffix. */}
      <div style={{ ...gridStyle, marginBottom: '16px' }}>
        <AssessMoneyInput label={ASSESS_FEE_LABEL} value={fee} onChange={setFee} inputStyle={inputStyle} labelStyle={labelStyle} />
      </div>

      <div style={sectionLabelStyle}>Year 1</div>
      <div style={yearGridStyle}>
        {ASSESS_YEAR_FIELDS.map(f => (
          <AssessMoneyInput key={f.key} label={`${f.label}${ASSESS_Y1_SUFFIX}`} value={totals[f.key]} onChange={v => setTotal(f.key, v)} inputStyle={inputStyle} labelStyle={yearLabelStyle} />
        ))}
      </div>

      {/* Year 2 is OPTIONAL. Toggling it off excludes the group from the payload
          entirely (the save handler rebuilds the whole jsonb, so that is also how
          an existing year-2 group is removed); the typed values are kept in state
          so a mis-click does not destroy them. */}
      <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '14px', cursor: 'pointer', fontSize: '13px', color: 'var(--vfo-ink)', fontFamily: 'Inter, sans-serif' }}>
        <input type="checkbox" checked={year2On} onChange={e => setYear2On(e.target.checked)} style={{ width: '15px', height: '15px', accentColor: '#125ecc', cursor: 'pointer' }} />
        Add Year 2
      </label>

      {year2On && (
        <div style={{ marginTop: '12px' }}>
          <div style={sectionLabelStyle}>Year 2</div>
          <div style={yearGridStyle}>
            {ASSESS_YEAR_FIELDS.map(f => (
              <AssessMoneyInput key={f.key} label={`${f.label}${ASSESS_Y2_SUFFIX}`} value={totals2[f.key]} onChange={v => setTotal2(f.key, v)} inputStyle={inputStyle} labelStyle={yearLabelStyle} />
            ))}
          </div>
        </div>
      )}

      <div style={{ marginTop: '14px' }}>
        <label style={labelStyle}>Notes (optional)</label>
        <textarea rows={4} value={notes} onChange={e => setNotes(e.target.value)} maxLength={ASSESS_NOTES_MAX} placeholder="Anything worth recording alongside these figures." style={{ ...inputStyle, resize: 'vertical', lineHeight: 1.5 }} />
      </div>

      <AssessSummaryLine values={totals} values2={y2HasAny ? totals2 : null} fee={fee} style={{ ...mutedLineStyle, marginBottom: '16px' }} />

      {submitError && <div style={{ color: '#e74c3c', fontWeight: 500, fontSize: '13px', marginBottom: '8px' }}>{submitError}</div>}
      <div style={{ display: 'flex', gap: '8px' }}>
        <button onClick={handleSubmit} disabled={submitting} style={{ ...btnState(btnPrimary, submitting), flex: 1, padding: '12px', fontSize: '15px' }}>
          {submitting ? 'Submitting...' : editing ? 'Save changes' : 'Submit'}
        </button>
        {onCancel && <button onClick={onCancel} disabled={submitting} style={{ padding: '12px 20px', borderRadius: '8px', background: 'transparent', border: '1px solid var(--vfo-border-strong)', color: 'var(--vfo-muted)', fontSize: '15px', fontWeight: '600', cursor: submitting ? 'not-allowed' : 'pointer', fontFamily: 'Inter, sans-serif' }}>
          Cancel
        </button>}
      </div>
    </div>
  )
}

// "Questions for the client" (2026-10-15). Once the tax planner review is
// answered, "Additional information required" locks and THIS is how the team asks
// the client anything further: one question, one emailed link that works like
// /tax-upload (files saved into the client's Vault, written replies). The client
// cannot start a new question. Admin, the planner portal and the member on their own Direct plan
// (`act` maps the two actions to their tax_direct_* twins).
function ClientQuestionsCard({ planId, act }) {
  const [open, setOpen] = useState(false)
  const [questions, setQuestions] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [notice, setNotice] = useState('')
  useFlash(notice, () => setNotice(''))

  async function load() {
    try {
      const res = await callApi(act('tax_client_questions_load'), { tax_plan_id: planId })
      if (res?.error) { setLoadError(res.error); return }
      setLoadError('')
      setQuestions(res?.questions || [])
    } catch (err) {
      setLoadError(err?.message || 'Could not load questions')
    }
  }
  useEffect(() => { load() }, [planId]) // eslint-disable-line react-hooks/exhaustive-deps

  async function ask() {
    const q = text.trim()
    if (!q || sending) return
    if (!window.confirm('Email this question to the client now?')) return
    setSending(true); setNotice('')
    try {
      const res = await callApi(act('tax_client_question_ask'), { tax_plan_id: planId, question: q })
      if (res?.error) { alert('Error: ' + res.error); return }
      setText('')
      setNotice(res?.email === 'sent' ? 'Question sent to the client.' : 'Question saved — the email is in Gmail Drafts, ready to send.')
      await load()
    } catch (err) {
      alert('Error: ' + (err?.message || 'could not send the question'))
    } finally {
      setSending(false)
    }
  }

  const list = questions || []
  const waiting = list.filter(q => !q.answered_at).length
  const summary = questions == null ? '' : list.length === 0 ? 'No questions asked'
    : `${list.length} asked${waiting ? ` · ${waiting} waiting` : ' · All answered'}`
  const btn = btnPrimary
  return (
    <div style={{ background: 'var(--vfo-plan-tool-bg)', border: '1px solid var(--vfo-plan-tool-border)', borderRadius: '14px', boxShadow: '0 3px 12px rgba(20,45,95,0.05)', marginBottom: '10px', overflow: 'hidden' }}>
      <div onClick={() => setOpen(o => !o)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 18px', cursor: 'pointer', gap: '10px', flexWrap: 'wrap' }}>
        <span style={{ fontFamily: 'Inter, sans-serif', fontSize: '12.5px', fontWeight: 800, color: 'var(--vfo-heading)', textTransform: 'uppercase', letterSpacing: '1px' }}>Questions for the client</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {waiting > 0 && <span style={answerStyle('#0095ff')}>{waiting} waiting</span>}
          <span style={{ fontSize: '11px', color: 'var(--vfo-muted)' }}>{summary}</span>
          <span style={{ color: 'var(--vfo-muted)', fontSize: '10px', transform: open ? 'rotate(180deg)' : 'none', display: 'inline-block', transition: 'transform 0.2s' }}>▼</span>
        </div>
      </div>
      {open && (
        <div style={{ padding: '0 18px 16px', fontFamily: 'Inter, sans-serif' }}>
          <div style={{ fontSize: '12px', color: 'var(--vfo-muted)', marginBottom: '8px' }}>
            The client gets an email with a secure link where they can upload files or write an answer to this question.
          </div>
          <textarea
            value={text}
            onChange={e => { setText(e.target.value); setNotice('') }}
            disabled={sending}
            maxLength={2000}
            placeholder="Type your question for the client..."
            style={{ width: '100%', minHeight: '80px', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--vfo-border-strong)', background: 'var(--vfo-card)', color: 'var(--vfo-ink)', fontFamily: 'Inter, sans-serif', fontSize: '13px', lineHeight: '1.5', boxSizing: 'border-box', resize: 'vertical' }}
          />
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginTop: '8px', flexWrap: 'wrap' }}>
            <button type="button" onClick={ask} disabled={sending || !text.trim()}
              style={{ ...btn, cursor: (sending || !text.trim()) ? 'not-allowed' : 'pointer', opacity: (sending || !text.trim()) ? 0.55 : 1 }}>
              {sending ? 'Sending…' : 'Ask the client'}
            </button>
            {notice && <span style={{ fontSize: '12px', color: 'var(--vfo-success-text)', fontWeight: 500 }}>{notice}</span>}
          </div>

          {loadError && <div style={{ fontSize: '12px', color: '#e74c3c', marginTop: '12px' }}>{loadError}</div>}
          {questions == null && !loadError && <div style={{ fontSize: '12px', color: 'var(--vfo-muted)', marginTop: '12px' }}>Loading…</div>}
          {list.map(q => (
            <div key={q.id} style={{ marginTop: '14px', padding: '12px 14px', borderRadius: '10px', background: 'var(--vfo-card)', border: '1px solid var(--vfo-border-soft)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap', marginBottom: '6px' }}>
                <span style={{ fontSize: '11px', color: 'var(--vfo-muted)' }}>
                  Asked {formatDate(q.asked_at)}{q.asked_by_name ? ` by ${q.asked_by_name}` : ''}
                  {q.email_result === 'drafted' ? ' · Email drafted' : q.email_result === 'sent' ? ' · Email sent' : ''}
                  {q.reminder_sent_at ? ` · Reminder ${formatDate(q.reminder_sent_at)}` : ''}
                </span>
                {q.answered_at
                  ? <span style={answerBox('#1b9254')}>Answered {formatDate(q.answered_at)}</span>
                  : <span style={answerBox()}>Waiting for the client</span>}
              </div>
              <div style={{ fontSize: '13px', color: 'var(--vfo-ink)', fontWeight: 600, whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>{q.question}</div>
              {q.answered_at && (
                <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px solid var(--vfo-border-soft)' }}>
                  {q.answer && <div style={{ fontSize: '13px', color: 'var(--vfo-ink)', whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>{q.answer}</div>}
                  {Array.isArray(q.answer_files) && q.answer_files.length > 0 && (
                    <div style={{ marginTop: q.answer ? '8px' : 0, fontSize: '12px', color: 'var(--vfo-muted)' }}>
                      Files (saved to the client's Vault): {q.answer_files.map(f => f.name).join(', ')}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// Read-only "Tax Planning Form" card — the 37 answers the member submitted when
// they started the case (tax_intake_requests). Shown on ALL THREE tax-plan
// surfaces (admin, tax-planner portal, member view), which is why
// tax_intake_load is confined per role in-handler rather than by an allowlist.
//
// Presentational: TaxPlanTrackView owns the single tax_intake_load call (it also
// needs the row to tell a portal-paid deposit from a hand-typed one), and the 37
// rows are only built when the card is expanded. The whole card hides when there
// Rapid Route (2026-09-25): the plan's Traditional 6-Step / Rapid Route choice,
// one bar above the phases so it reads (and can be changed) whatever state the
// booking step is in. `canSwitch` is false once the server would refuse it —
// the booking step answered, the TPOM skipped, the plan stopped — and on every
// surface that does not own the booking step (planner, classic member).
// `international` (q41 Yes, 2026-11-18): the case begins with the international
// tax specialist, shown as a chip beside the heading on every surface.
function TaxRouteCard({ rapid, international = false, canSwitch, busy, onChange }) {
  return (
    <div style={{ background: 'var(--vfo-plan-tool-bg)', border: '1px solid var(--vfo-plan-tool-border)', borderRadius: '14px', boxShadow: '0 3px 12px rgba(20,45,95,0.05)', marginBottom: '10px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', padding: '5px 18px', minHeight: '45px', boxSizing: 'border-box', flexWrap: 'wrap' }}>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
        <span style={{ fontFamily: 'Inter, sans-serif', fontSize: '12.5px', fontWeight: 800, color: 'var(--vfo-heading)', textTransform: 'uppercase', letterSpacing: '1px' }}>Tax Planning Route</span>
        {international && <span style={chipStyle('#e06717')} title="The client answered Yes to the international tax question: the case begins with Matt Miller">International tax case</span>}
      </span>
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
        <span style={{ fontSize: '11px', color: 'var(--vfo-muted)' }}>{rapid ? 'The TPOM is replaced by a customized video' : 'The client attends the TPOM'}</span>
        {canSwitch
          ? (
            <ChoiceButtons small options={[[false, 'Traditional 6-Step'], [true, 'Rapid Route']]} value={!!rapid} onChange={onChange} disabled={busy} />
          )
          : <span style={chipStyle(rapid ? '#125ecc' : 'var(--vfo-muted)')}>{rapid ? 'Rapid Route' : 'Traditional 6-Step'}</span>}
      </div>
    </div>
  )
}

// The "Additional information required" exchange split into one round per
// request: each round holds the replies / uploads that arrived after it and
// before the next request, so three asks read as three complete histories
// rather than one request row, one received row and every reply lumped together
// (Eyal Raab plan 230, 2026-10-26). Replies older than the first STORED request
// belong to a request sent before additional_info_requests existed (v801) and
// get their own round with no text. A plan with no stored request at all is one
// round. `receivedAt` (the plan's single received stamp) only fills the LATEST
// round, and only when nothing logged arrived — an upload before 2026-10-26 left
// no entry, just the stamp.
function additionalInfoRounds(requests, responses, requestedAt, receivedAt) {
  const t = (v) => Date.parse(v || '') || 0
  const byAt = (a, b) => t(a.at) - t(b.at)
  const asks = requests.filter(r => r && r.at).sort(byAt)
  const replies = responses.filter(r => r && r.at).sort(byAt)
  const rounds = []
  if (asks.length === 0) {
    if (!requestedAt && replies.length === 0) return []
    rounds.push({ at: requestedAt || null, text: null, replies })
  } else {
    const early = replies.filter(r => t(r.at) < t(asks[0].at))
    if (early.length > 0) rounds.push({ at: null, text: null, replies: early })
    asks.forEach((a, i) => {
      const next = asks[i + 1]
      rounds.push({ at: a.at, text: a.text || null, replies: replies.filter(r => t(r.at) >= t(a.at) && (!next || t(r.at) < t(next.at))) })
    })
  }
  const last = rounds[rounds.length - 1]
  if (last.replies.length === 0 && receivedAt && t(receivedAt) >= t(last.at)) last.receivedAt = receivedAt
  return rounds
}

// is no form — every pre-2026-09-17 plan, and every case an admin started by hand.
// A stored money answer is bare digits; shown with $ and commas. Anything else
// (an older hand-typed value) is shown as stored.
const INTAKE_DEFS = Object.fromEntries(TAX_INTAKE_QUESTIONS.map(q => [q.id, q]))
function intakeAnswerText(id, raw) {
  const s = String(raw ?? '').trim()
  if (INTAKE_DEFS[id]?.type === 'contact_list') return formatTaxIntakeContactList(s)
  return INTAKE_DEFS[id]?.type === 'money' && /^\d+(\.\d+)?$/.test(s) ? `$${formatTaxIntakeMoneyInput(s)}` : s
}
// The Export button's look (shared/ExportButton.jsx) as a square icon-only
// button, for the card's two header buttons (Jake, 2026-10-26).
const intakeToolBtn = (enabled) => ({ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '26px', height: '26px', padding: 0, borderRadius: '7px', border: '1px solid var(--vfo-border-strong)', background: 'var(--vfo-card)', color: enabled ? 'var(--vfo-ink)' : 'var(--vfo-muted)', fontSize: '11.5px', fontWeight: 600, fontFamily: 'Inter, sans-serif', cursor: enabled ? 'pointer' : 'default', whiteSpace: 'nowrap' })

// The Tax Planning Form card (2026-10-26: + Download PDF for everyone who sees
// the card, + Edit for admins and the plan's allocated Tax Planner / Team Member).
// Edit opens every editable answer in the form's own input (same choices, money
// with commas); the client's identity / contact / state and the member fields stay
// read-only (TAX_INTAKE_EDIT_LOCKED, mirrored server-side). A changed answer
// carries an "Edited" chip that opens its history (who, when, from, to).
function TaxIntakeCard({ intake, questions, earlier = [], clientId, planId, canEdit = false, onSaved }) {
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState({})
  const [saving, setSaving] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [error, setError] = useState('')
  const [historyOpen, setHistoryOpen] = useState({})
  const [earlierOpen, setEarlierOpen] = useState({})
  if (!intake) return null

  const answers = intake.answers || {}
  const edits = Array.isArray(intake.answer_edits) ? intake.answer_edits : []
  const submitted = intake.created_at ? formatDate(intake.created_at) : ''
  // Which of the two intake routes produced this form (unit 1b). 'client' means
  // the member emailed a tokened link and the client filled it in and paid.
  const byClient = intake.payer === 'client'
  const linkDate = intake.link_sent_at ? formatDate(intake.link_sent_at) : submitted
  const completedBy = byClient
    ? `Completed by the client via link on ${linkDate}`
    : 'Completed by the member'

  const inputStyle = { padding: '7px 10px', borderRadius: '8px', border: '1px solid var(--vfo-border-strong)', background: 'var(--vfo-input)', color: 'var(--vfo-ink)', fontSize: '12.5px', width: '100%', boxSizing: 'border-box', fontFamily: 'Inter, sans-serif' }

  function startEdit(e) {
    e.stopPropagation()
    const d = {}
    for (const q of TAX_INTAKE_QUESTIONS) {
      if (!taxIntakeQuestionEditable(q)) continue
      const v = String(answers[q.id] ?? '')
      d[q.id] = q.type === 'money' ? formatTaxIntakeMoneyInput(v) : v
    }
    setDraft(d)
    setError('')
    setEditing(true)
    setOpen(true)
  }

  async function save() {
    // Only the answers that changed, and never a follow-up the edit hid (the
    // server clears those itself).
    const merged = { ...answers, ...draft }
    const changes = {}
    for (const q of TAX_INTAKE_QUESTIONS) {
      if (!taxIntakeQuestionEditable(q) || !(q.id in draft)) continue
      if (q.parentId && !taxIntakeQuestionShown(q, merged)) continue
      const next = q.type === 'money' ? String(draft[q.id] ?? '').replace(/[$,\s]/g, '') : String(draft[q.id] ?? '').trim()
      if (next !== String(answers[q.id] ?? '').trim()) changes[q.id] = next
    }
    const hidesFollowUp = TAX_INTAKE_QUESTIONS.some(q => q.parentId && !taxIntakeQuestionShown(q, merged) && String(answers[q.id] ?? '') !== '')
    if (Object.keys(changes).length === 0 && !hidesFollowUp) { setEditing(false); return }
    setSaving(true)
    setError('')
    try {
      const res = await callApi('tax_intake_edit', { client_id: clientId, tax_plan_id: planId, intake_id: intake.id, answers: changes })
      if (res?.error) { setError(res.error); return }
      onSaved?.(res.answers || answers, res.answer_edits || edits)
      setEditing(false)
    } catch (err) {
      setError(err?.message || 'Could not save the changes — please try again.')
    } finally {
      setSaving(false)
    }
  }

  async function downloadPdf(e) {
    e.stopPropagation()
    // Opened in the click itself so a popup blocker allows it; filled when the
    // PDF arrives. With no window (blocked anyway) the file is downloaded instead.
    const win = window.open('', '_blank')
    if (win) win.document.write('<p style="font-family:Arial,sans-serif;padding:24px;color:#44557a">Preparing the Tax Planning Form PDF…</p>')
    setDownloading(true)
    setError('')
    try {
      const res = await callApi('tax_intake_pdf', { client_id: clientId, tax_plan_id: planId })
      if (res?.error || !res?.pdf_base64) throw new Error(res?.error || 'The PDF could not be created')
      const bin = atob(res.pdf_base64)
      const bytes = new Uint8Array(bin.length)
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }))
      if (win) win.location.href = url
      else {
        const a = document.createElement('a')
        a.href = url
        a.download = res.filename || 'Tax Planning Form.pdf'
        a.click()
      }
    } catch (err) {
      if (win) win.close()
      setError(err?.message || 'The PDF could not be created — please try again.')
    } finally {
      setDownloading(false)
    }
  }

  const merged = editing ? { ...answers, ...draft } : answers
  const rows = numberTaxIntakeQuestions(questions || [], merged, 0, true)
    .filter(({ q }) => !(editing && INTAKE_DEFS[q.id]?.parentId && !taxIntakeQuestionShown(INTAKE_DEFS[q.id], merged)))

  function editInput(def) {
    const val = draft[def.id] ?? ''
    const setVal = (v) => setDraft(d => ({ ...d, [def.id]: v }))
    if (def.type === 'radio') {
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          {def.options.map(opt => (
            <label key={opt} style={{ display: 'flex', alignItems: 'flex-start', gap: '6px', fontSize: '12px', color: 'var(--vfo-ink)', cursor: 'pointer', lineHeight: 1.45 }}>
              <input type="radio" name={`edit_${intake.id}_${def.id}`} checked={val === opt} onChange={() => setVal(opt)} disabled={saving} style={{ marginTop: '2px', flexShrink: 0 }} />
              <span>{opt}</span>
            </label>
          ))}
        </div>
      )
    }
    if (def.type === 'select') {
      return (
        <select value={val} onChange={e => setVal(e.target.value)} disabled={saving} style={{ ...inputStyle, background: 'var(--vfo-card)' }}>
          <option value="">-- Select --</option>
          {def.options.map(opt => <option key={opt} value={opt}>{opt}</option>)}
        </select>
      )
    }
    if (def.type === 'textarea') return <textarea value={val} onChange={e => setVal(e.target.value)} rows={3} disabled={saving} style={{ ...inputStyle, resize: 'vertical' }} />
    if (def.type === 'money') return <input type="text" inputMode="decimal" placeholder="$" value={val} onChange={e => setVal(formatTaxIntakeMoneyInput(e.target.value))} disabled={saving} style={inputStyle} />
    return <input type="text" value={val} onChange={e => setVal(e.target.value)} disabled={saving} style={inputStyle} />
  }

  return (
    <div style={{ background: 'var(--vfo-plan-tool-bg)', border: '1px solid var(--vfo-plan-tool-border)', borderRadius: '14px', boxShadow: '0 3px 12px rgba(20,45,95,0.05)', marginBottom: '10px', overflow: 'hidden' }}>
      <div onClick={() => { if (!editing) setOpen(o => !o) }} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', padding: '14px 18px', cursor: editing ? 'default' : 'pointer', flexWrap: 'wrap' }}>
        <span style={{ fontFamily: 'Inter, sans-serif', fontSize: '12.5px', fontWeight: 800, color: 'var(--vfo-heading)', textTransform: 'uppercase', letterSpacing: '1px' }}>Tax Planning Form</span>
        {/* Download / Edit are icon-only buttons on the header row, shown only
            while the form is open (Jake, 2026-10-26); the title is the label. */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {open && (
            <>
              <button type="button" onClick={downloadPdf} disabled={downloading} title={downloading ? 'Preparing the PDF…' : 'Download PDF'} aria-label="Download PDF" style={intakeToolBtn(!downloading)}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v12" /><path d="M7 10l5 5 5-5" /><path d="M5 21h14" /></svg>
              </button>
              {canEdit && !editing && (
                <button type="button" onClick={startEdit} title="Edit the answers (the client's name, contact details, state and member stay as submitted)" aria-label="Edit" style={intakeToolBtn(true)}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>
                </button>
              )}
            </>
          )}
          <span style={{ fontSize: '11px', color: 'var(--vfo-muted)' }}>{completedBy}</span>
          {submitted && <span style={{ fontSize: '11px', color: 'var(--vfo-muted)' }}>Submitted {submitted}</span>}
          {!editing && <span style={{ color: 'var(--vfo-muted)', fontSize: '10px', transform: open ? 'rotate(180deg)' : 'none', display: 'inline-block', transition: 'transform 0.2s' }}>▼</span>}
        </div>
      </div>
      {error && <div style={{ margin: '0 18px 10px', fontSize: '12px', color: '#d93025' }}>{error}</div>}
      {open && (
        <div style={{ borderTop: '1px solid var(--vfo-border)', padding: '14px 18px' }}>
          {rows.map(({ q, num }, i, all) => {
            const def = INTAKE_DEFS[q.id] || q
            const val = intakeAnswerText(q.id, answers[q.id])
            const qEdits = edits.filter(e => e?.q === q.id)
            const histOpen = !!historyOpen[q.id]
            const editable = editing && taxIntakeQuestionEditable(def)
            return (
              <div key={q.id} style={{ padding: '6px 0', borderBottom: i === all.length - 1 ? 'none' : '1px solid var(--vfo-border-soft)' }}>
                <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                  <span style={{ fontSize: '12px', color: 'var(--vfo-muted)', flex: '1 1 300px', lineHeight: 1.5 }}>{num}. {q.label}</span>
                  <span style={{ flex: '1 1 240px', display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                    {editable
                      ? <span style={{ flex: 1 }}>{editInput(def)}</span>
                      : <span style={{ flex: 1, fontSize: '12px', color: val ? 'var(--vfo-ink)' : 'var(--vfo-muted)', lineHeight: 1.5, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{val || '—'}</span>}
                    {qEdits.length > 0 && (
                      <button type="button" onClick={() => setHistoryOpen(h => ({ ...h, [q.id]: !h[q.id] }))} title="Show what changed"
                        style={{ ...chipStyle('#b26a00'), cursor: 'pointer', fontFamily: 'Inter, sans-serif', flexShrink: 0 }}>Edited</button>
                    )}
                  </span>
                </div>
                {histOpen && (
                  <div style={{ margin: '6px 0 2px', padding: '8px 12px', borderRadius: '8px', background: 'var(--vfo-card)', border: '1px solid var(--vfo-border-chip)' }}>
                    {qEdits.slice().reverse().map((e, k) => (
                      <div key={k} style={{ fontSize: '11.5px', color: 'var(--vfo-ink)', lineHeight: 1.5, padding: '2px 0' }}>
                        <span style={{ color: 'var(--vfo-muted)' }}>{formatDateTime(e.at)} — {e.by}{e.role ? ` (${e.role})` : ''}:</span>{' '}
                        changed <b>{intakeAnswerText(q.id, e.from) || '—'}</b> to <b>{intakeAnswerText(q.id, e.to) || '—'}</b>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
          {editing && (
            <div style={{ marginTop: '12px', display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" onClick={() => { setEditing(false); setError('') }} disabled={saving} style={{ padding: '7px 14px', borderRadius: '8px', fontSize: '12.5px', cursor: saving ? 'not-allowed' : 'pointer', border: '1px solid var(--vfo-border-strong)', background: 'transparent', color: 'var(--vfo-muted)', fontFamily: 'Inter, sans-serif' }}>Cancel</button>
              <button type="button" onClick={save} disabled={saving} style={{ padding: '7px 14px', borderRadius: '8px', fontSize: '12.5px', cursor: saving ? 'not-allowed' : 'pointer', border: '1px solid rgba(0,149,255,0.4)', background: 'rgba(0,149,255,0.18)', color: '#0095ff', fontWeight: 600, fontFamily: 'Inter, sans-serif' }}>{saving ? 'Saving…' : 'Save changes'}</button>
            </div>
          )}
          {/* Forms this plan had before this one (2026-11-23). Read-only. */}
          {!editing && earlier.length > 0 && (
            <div style={{ marginTop: '14px', paddingTop: '12px', borderTop: '1px solid var(--vfo-border)' }}>
              <div style={{ fontSize: '11px', fontWeight: 700, letterSpacing: '0.6px', textTransform: 'uppercase', color: 'var(--vfo-muted)', marginBottom: '6px' }}>Earlier forms</div>
              {earlier.map(f => (
                <div key={f.id} style={{ marginTop: '8px', padding: '10px 14px', borderRadius: '10px', background: 'var(--vfo-card)', border: '1px solid var(--vfo-border-soft)' }}>
                  <div onClick={() => setEarlierOpen(o => ({ ...o, [f.id]: !o[f.id] }))} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', cursor: 'pointer', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '12px', color: 'var(--vfo-ink)' }}>
                      Submitted {formatDate(f.created_at)} by the {f.payer === 'client' ? 'client' : 'member'}{f.replaced_at ? ` · replaced ${formatDate(f.replaced_at)}` : ''}
                    </span>
                    <span style={{ color: 'var(--vfo-muted)', fontSize: '10px', transform: earlierOpen[f.id] ? 'rotate(180deg)' : 'none', display: 'inline-block', transition: 'transform 0.2s' }}>▼</span>
                  </div>
                  {earlierOpen[f.id] && numberTaxIntakeQuestions(questions || [], f.answers || {}, 0, true).map(({ q, num }) => (
                    <div key={q.id} style={{ display: 'flex', gap: '12px', alignItems: 'flex-start', padding: '6px 0', borderTop: '1px solid var(--vfo-border-soft)', marginTop: num === 1 ? '8px' : 0 }}>
                      <span style={{ fontSize: '12px', color: 'var(--vfo-muted)', flex: '1 1 300px', lineHeight: 1.5 }}>{num}. {q.label}</span>
                      <span style={{ flex: '1 1 240px', fontSize: '12px', color: 'var(--vfo-ink)', lineHeight: 1.5, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{intakeAnswerText(q.id, (f.answers || {})[q.id]) || '—'}</span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function TaxPlanTrackView({ plan, phases, progress: initialProgress, initialTaxSpecialists = null, specialists, expertBios = {}, onBack, readOnly = false, memberNotes = false, memberCanAdd = false, mirror = false, plannerMode = false, directMode = false, notes = [], onNotesChange, clientId, programName, client, initialNoteId = null, onTaxStatusChange = null }) {
  // Phone (2026-10-28): slimmer phase bodies and full-width sub-step boxes.
  const isPhone = useIsPhone()
  // Phase notes belong to THIS plan (plus untagged older notes) — a client with
  // two tax plans never sees one plan's notes inside the other.
  const noteScope = { tax_plan_id: plan.id }
  // DIRECT route: readOnly stays TRUE (the member surface hides everything it
  // hides today) and directMode re-opens exactly the DIRECT_EDITABLE_TASKS steps,
  // with every call they make routed to the tax_direct_* twin.
  const act = actFor(directMode)
  // The member's submitted Tax Planning Form, if any. One read per plan view:
  // it backs both the read-only answers card and the "Paid via portal" chip on
  // the Deposit Paid step.
  const [taxIntake, setTaxIntake] = useState(null)
  const [taxIntakeQuestions, setTaxIntakeQuestions] = useState([])
  const [earlierForms, setEarlierForms] = useState([])
  // The personal form link box waits for this read, then shows only while the plan
  // has no form — so it never flashes on a plan that already has one.
  const [taxIntakeLoaded, setTaxIntakeLoaded] = useState(false)
  const [routeBusy, setRouteBusy] = useState(false)
  // Rapid Route question reply box (Tax 3 Automated steps).
  const [rapidReply, setRapidReply] = useState('')
  const [rapidReplyBusy, setRapidReplyBusy] = useState(false)
  const [rapidAgreementBusy, setRapidAgreementBusy] = useState(false)
  useEffect(() => {
    let live = true
    if (!clientId) return
    // tax_plan_id: this plan's OWN form first (per-plan links, 2026-10-09), else
    // the client's latest form not tied to a plan.
    callApi('tax_intake_load', { client_id: clientId, tax_plan_id: plan.id })
      .then(d => { if (!live) return; setTaxIntake(d?.intake || null); setTaxIntakeQuestions(d?.questions || []); setEarlierForms(d?.earlier || []); setTaxIntakeLoaded(true) })
      .catch(() => { if (live) setTaxIntake(null) })
    return () => { live = false }
  }, [clientId, plan.id])
  const [localProgress, setLocalProgress] = useState(initialProgress)
  const [saving, setSaving] = useState({})
  const [expanded, setExpanded] = useState({})
  // Seeded from the list's load so specialist rows draw at once; loadSpecialists
  // below still refreshes them.
  const [taxSpecialists, setTaxSpecialists] = useState(initialTaxSpecialists || [])
  const [showAddSpec, setShowAddSpec] = useState(false)
  const [newSpecId, setNewSpecId] = useState('')
  const [newCustomName, setNewCustomName] = useState('')
  const [loadingSpecs, setLoadingSpecs] = useState(true)
  const [removingSpec, setRemovingSpec] = useState({})
  const [strategyDrafts, setStrategyDrafts] = useState({})
  // Rename of a Custom allocation in progress: { [spec.id]: typed name }.
  const [renameDrafts, setRenameDrafts] = useState({})
  const [declineDrafts, setDeclineDrafts] = useState({})
  const [livePlan, setLivePlan] = useState(plan)
  // Re-engage a refunded plan (2026-12-04): the pop-up, and the Resend click in flight.
  const [reengageOpen, setReengageOpen] = useState(false)
  const [reengageResending, setReengageResending] = useState(false)
  const [extraMeetingPricingOpen, setExtraMeetingPricingOpen] = useState(false)
  // "Edit pricing" on a priced Undecided / Rapid decision awaiting the client (2026-12-01).
  const [editingUndecidedPricing, setEditingUndecidedPricing] = useState(false)
  const [submittingExtraNo, setSubmittingExtraNo] = useState(false)
  const [depositPiDrafts, setDepositPiDrafts] = useState({})
  const [refundReasonDrafts, setRefundReasonDrafts] = useState({})
  const [earlyRefundSending, setEarlyRefundSending] = useState(false)
  const [ackSaving, setAckSaving] = useState({})
  // Change status (2026-11-23): the window, and tax_plan_status_load's history for
  // the banner of a plan that is not live. Admins, and the member of a Direct plan.
  const [statusModal, setStatusModal] = useState('')
  const [statusInfo, setStatusInfo] = useState(null)
  const canChangeStatus = !mirror && ((!readOnly && !plannerMode) || directMode)
  // Re-send client emails (2026-12-22, utils/client-email-resend.ts on the backend):
  // admins, and the member who runs a Direct plan; never a tax planner. The server says
  // which emails can be re-sent now, so a row draws a button only for what it returns.
  const resendOpts = useResendOptions({
    scope: 'tax', scopeId: plan.id, direct: directMode, enabled: canChangeStatus && !plannerMode,
    refreshKey: [
      livePlan?.agreement_sent_at, livePlan?.client_signed, livePlan?.boldsign_doc_id, livePlan?.payment_email_sent_at, livePlan?.retainer_status, livePlan?.status,
      livePlan?.ready_for_tax3_email_sent_at, livePlan?.tax_decision, livePlan?.tax_decision_email_sent_at, livePlan?.tax_final_decision,
      livePlan?.rapid_question_open_at, Array.isArray(livePlan?.rapid_questions) ? livePlan.rapid_questions.length : 0,
      livePlan?.tax4_meeting_confirm_email_sent_at, livePlan?.post_review_decision_email_sent_at, livePlan?.post_review_client_decision,
      livePlan?.implementation_decision_email_sent, livePlan?.implementation_final_decision,
      // Stage 2: confirmations, invoices and receipts, refunds and declines.
      livePlan?.retainer_confirmation_email_sent_at, livePlan?.retainer_invoice_email_sent_at, livePlan?.post_review_refund_requested_at,
      livePlan?.post_review_refund_confirmed_at, livePlan?.post_review_refund_request_cleared_at, livePlan?.refund_status, livePlan?.final_retainer_receipt_email_sent_at,
      livePlan?.implementation_charge_status, livePlan?.implementation_confirmation_email_sent_at, livePlan?.implementation_receipt_email_sent_at,
      livePlan?.deposit_refund_status, livePlan?.tax_stopped_at, livePlan?.reengaged_at,
      // A meeting email goes once its presentation step is answered.
      Object.values(localProgress || {}).map(r => r?.status || '').join(','),
    ].join('|'),
  })
  const resendButton = (emailKey) => {
    const option = resendOpts.byKey(emailKey)
    return option ? <ResendEmailButton option={option} resend={resendOpts.resend} onDone={async () => { await refreshLivePlan(); resendOpts.reload() }} /> : null
  }
  const [taxPlanners, setTaxPlanners] = useState([])
  const [taxGroups, setTaxGroups] = useState([])
  // The allocation step's pending dropdown pick, per task id — nothing is written
  // until Add is pressed, so the two slots can't be filled by a stray change event.
  const [allocPick, setAllocPick] = useState({})
  // The PORTAL caller's own planner_role (tax_planner_portal_clients.self_role).
  // Only a Team Member may edit the allocation step from the portal, so this
  // starts null and FAILS CLOSED: an unidentified caller gets the read-only view.
  const [plannerSelfRole, setPlannerSelfRole] = useState(null)
  // The portal caller's own tax_planners id (same payload, self_id): the Tax
  // Planning Form's Edit shows only to the plan's allocated Tax Planner or Team
  // Member. Null = no Edit (the server refuses anyone else regardless).
  const [plannerSelfId, setPlannerSelfId] = useState(null)

  // Known-value substitutions for the email previews (see StepEmailsChip).
  // Reactive to the selected client; empty values are omitted so those tokens
  // keep rendering as bracketed chips.
  const emailCtx = (() => {
    const ctx = {}
    const full = client ? `${client.first_name || ''} ${client.last_name || ''}`.trim() : ''
    if (full) { ctx['Client Name'] = full; ctx['Client First'] = full.split(/\s+/)[0] }
    const pf = client?.assigned_pf ? String(client.assigned_pf).trim() : ''
    if (pf) ctx['PF Name'] = pf
    const member = client?.member_name ? String(client.member_name).trim() : ''
    if (member) { ctx['Member Name'] = member; ctx['Member First'] = member.split(/\s+/)[0] }
    return ctx
  })()

  const planNow = livePlan || plan
  // Steps lock while the plan is paused or stopped (notes stay open). The server
  // refuses the sends behind them too (utils/tax-plan-open.ts denyIfPlanLocked).
  const stepsLocked = !planIsLive(planNow)
  useEffect(() => {
    setStatusInfo(null)
    if (!canChangeStatus) return
    let on = true
    callApi(act('tax_plan_status_load'), { tax_plan_id: plan.id })
      .then(res => { if (on) setStatusInfo(res) })
      .catch(err => console.error('tax_plan_status_load failed', err))
    return () => { on = false }
  }, [plan.id, canChangeStatus, stepsLocked, planNow.status, planNow.status_kind, planNow.next_tax_year, planNow.pause_check_back_on])

  async function refreshLivePlan() {
    try {
      const res = await callApi('tax_load_plans', { client_id: clientId })
      const fresh = (res.plans || []).find(p => p.id === plan.id)
      if (fresh) setLivePlan(fresh)
    } catch (err) { console.error('refreshLivePlan failed', err) }
  }

  useEffect(() => {
    if (plannerMode) {
      loadCachedAction('tax_planner_portal_clients')
        .then(res => {
          setTaxPlanners(Array.isArray(res?.group) ? res.group : [])
          setTaxGroups([])
          setPlannerSelfRole(res?.self_role || null)
          setPlannerSelfId(res?.self_id != null ? Number(res.self_id) : null)
        })
        .catch(() => { setTaxPlanners([]); setTaxGroups([]); setPlannerSelfRole(null); setPlannerSelfId(null) })
      return
    }
    loadCachedAction('tax_planners_load')
      .then(res => {
        setTaxPlanners(Array.isArray(res?.tax_planners) ? res.tax_planners : [])
        setTaxGroups(Array.isArray(res?.tax_planning_groups) ? res.tax_planning_groups : [])
      })
      .catch(() => { setTaxPlanners([]); setTaxGroups([]) })
  }, [plannerMode])

  // The allocation step holds TWO slots: the Tax Planner who runs the plan
  // (client_tax_plans.tax_planner_id — the only one money keys on) and an
  // optional, persistent Team Member (tax_team_member_id). The person's role
  // decides which slot they go in; the backend refuses a mismatch.
  //
  // The progress-row echo names the plan's CURRENT HOLDER: the planner once one
  // is allocated, otherwise the team member. Admins finish this step by allocating
  // a team member alone (the hand-off to a Tax Planner happens later, in the
  // planner portal), so the row has to read done at that point — and the backend
  // step machine reads that same row.
  const rosterFullName = (id) => {
    const pl = id == null ? null : taxPlanners.find(x => String(x.id) === String(id))
    return pl ? `${pl.first_name || ''} ${pl.last_name || ''}`.trim() : ''
  }

  async function allocatePlanner(task, planner) {
    const key = task.id
    const teamSlot = planner?.planner_role === 'Team Member'
    setSaving(p => ({ ...p, [key]: true }))
    try {
      await callApi('tax_allocate_planner', teamSlot
        ? { tax_plan_id: plan.id, tax_team_member_id: planner.id }
        : { tax_plan_id: plan.id, tax_planner_id: planner.id })
      // A team member added ALONGSIDE a planner leaves the echo on the planner —
      // they are still the holder.
      if (!teamSlot || !livePlan?.tax_planner_id) {
        const fullName = `${planner.first_name || ''} ${planner.last_name || ''}`.trim()
        await saveTask(task.id, fullName, localProgress[key]?.completed_date, null, { skipRefresh: true, skipBusy: true })
      }
      setAllocPick(prev => ({ ...prev, [key]: '' }))
      // Awaited: the chips read livePlan, so the row stays busy until it lands.
      await refreshLivePlan()
    } catch (err) {
      console.error(err)
      alert('Allocation failed: ' + (err?.message || 'unknown error'))
    } finally {
      setSaving(p => ({ ...p, [key]: false }))
    }
  }

  // Removing one slot's holder (backend accepts null). The echo falls back to
  // whoever is left: removing the planner hands it back to the team member if one
  // is still allocated, and only an empty plan resets it to ''.
  async function clearPlanner(task, teamSlot = false) {
    const key = task.id
    setSaving(p => ({ ...p, [key]: true }))
    try {
      await callApi('tax_allocate_planner', teamSlot
        ? { tax_plan_id: plan.id, tax_team_member_id: null }
        : { tax_plan_id: plan.id, tax_planner_id: null })
      if (teamSlot) {
        if (!livePlan?.tax_planner_id) await saveTask(task.id, '', undefined, null, { skipRefresh: true, skipBusy: true })
      } else {
        await saveTask(task.id, rosterFullName(livePlan?.tax_team_member_id), undefined, null, { skipRefresh: true, skipBusy: true })
      }
      // Awaited: the chips read livePlan, so the row stays busy until it lands.
      await refreshLivePlan()
    } catch (err) {
      console.error(err)
      alert('Clear failed: ' + (err?.message || 'unknown error'))
    } finally {
      setSaving(p => ({ ...p, [key]: false }))
    }
  }

  useEffect(() => {
    const expandState = {}
    phases.forEach(phase => {
      if (phase.name === 'Tax 5 - Education & DD (Specialist Allocation)' || phase.name === 'Tax 5 - Education & DD (Post Allocation)') return
      // Use the component's canonical phase-state predicate so plan-column steps
      // (tax_returns_request etc.) and the per-phase special cases are counted;
      // a fully-done phase defaults collapsed.
      expandState[phase.id] = getPhaseState(phase) !== 'done'
    })
    setExpanded(expandState)
    loadSpecialists()
  }, [])

  // A tag bell's note (?note=): its phase, the merged Tax 5 card, or a
  // specialist's thread (opened on the Tax 5 card).
  useOpenLinkedNote(initialNoteId, notes, phases.length ? phases : null, (note) => {
    if (note.tab_name !== 'Tax Priorities' || !noteInScope(note, { tax_plan_id: plan.id })) return null
    if (note.phase_name === TAX5A_PHASE || note.phase_name === TAX5B_PHASE) return ['tax5', 'notes_tax5']
    if (String(note.phase_name || '').startsWith('Specialist - ')) {
      const spec = taxSpecialists.find(s => 'Specialist - ' + s.specialist_name === note.phase_name)
      return spec ? ['tax5', `spec_${spec.id}`, `notes_spec_${spec.id}`] : null
    }
    const phase = phases.find(ph => ph.name === note.phase_name)
    return phase ? [phase.id, `notes_${phase.id}`] : null
  }, setExpanded)

  async function loadSpecialists() {
    setLoadingSpecs(true)
    try {
      const specData = await callApi('tax_load_specialists', { tax_plan_id: plan.id })
      setTaxSpecialists(specData.specialists || [])
    } catch (err) { console.error(err) }
    finally { setLoadingSpecs(false) }
  }

  async function addSpecialist() {
    if (!newSpecId) return
    // The "Custom" sentinel sends the typed name and no expert — the backend
    // creates the unlinked row as "Custom - <name>" (it owns the prefix).
    // Everything else resolves to a real expert.
    let payload
    if (newSpecId === OTHER_SPEC_VALUE) {
      const name = newCustomName.trim()
      if (!name) return
      payload = { tax_plan_id: plan.id, other: true, custom_name: name }
    } else {
      const expert = specialists.find(s => s.id === parseInt(newSpecId))
      if (!expert) return
      payload = { tax_plan_id: plan.id, expert_id: expert.id, specialist_name: expert.name }
    }
    try {
      const res = await callApi('tax_add_specialist', payload)
      if (res?.error) { alert('Add failed: ' + res.error); return }
      setNewSpecId('')
      setNewCustomName('')
      setShowAddSpec(false)
      loadSpecialists()
    } catch (err) {
      console.error(err)
      alert('Add failed: ' + (err?.message || 'unknown error'))
    }
  }

  // Saved steps for one specialist live under the composite `${task.id}_${spec.id}`
  // progress key built in saveTask — count back off that same key so the confirm
  // text matches exactly what the backend is about to delete.
  const specialistStepCount = (specId) =>
    Object.keys(localProgress).filter(k => String(k).endsWith(`_${specId}`) && !!localProgress[k]?.status).length

  // One notes thread per specialist, keyed by NAME so the Tax 5 and Tax 6 cards
  // share it and the note surfaces on the client profile like any other phase note.
  const specPhaseName = (spec) => 'Specialist - ' + spec.specialist_name
  const specNotesCount = (spec) => (notes || []).filter(n => n.phase_name === specPhaseName(spec) && n.tab_name === 'Tax Priorities' && noteInScope(n, noteScope)).length

  // DISPLAY ONLY — the Tax 5 / Tax 6 card headers show "<tax short bio> - <name>"
  // for an allocated specialist, matching the "+ Add Specialist" picker labels.
  // The bio is resolved from `expertBios` (built off the FULL roster upstream) so
  // legacy allocations outside the Tax Planning ecosystem, and specialists no
  // longer Active in the planner roster, simply fall back to the bare stored name;
  // Custom rows (expert_id null) always keep theirs, which already reads
  // "Custom - <what was typed>". NEVER feed this string into specPhaseName (the
  // per-specialist notes threads key on the STORED specialist_name — gotchas
  // #360/#311), the remove confirm, or any save/API payload.
  const specDisplayName = (spec) => {
    const bio = spec?.expert_id != null ? expertBios[spec.expert_id] : ''
    return bio ? `${bio} - ${spec.specialist_name}` : spec.specialist_name
  }

  // Free-text Strategy on the Tax 5 card, mirrored read-only on Tax 6. Admin-only.
  const strategyInputStyle = { padding: '3px 8px', borderRadius: '6px', border: '1px solid var(--vfo-border-strong)', background: 'var(--vfo-input)', color: 'var(--vfo-ink)', fontSize: '11.5px', fontFamily: 'Inter, sans-serif', width: '200px' }
  const strategyTextStyle = { fontSize: '11px', color: 'var(--vfo-muted)', maxWidth: '220px', overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }

  async function saveStrategy(spec) {
    const draft = strategyDrafts[spec.id]
    if (draft === undefined) return
    const next = draft.trim().slice(0, 500)
    if (next === (spec.strategy || '')) return
    try {
      const res = await callApi('tax_update_specialist_strategy', { tax_plan_id: plan.id, specialist_id: spec.id, strategy: next })
      if (res?.error) { alert('Save failed: ' + res.error); return }
      const stored = res?.strategy ?? null
      setTaxSpecialists(p => p.map(s => s.id === spec.id ? { ...s, strategy: stored } : s))
      setStrategyDrafts(p => { const n = { ...p }; delete n[spec.id]; return n })
    } catch (err) {
      console.error(err)
      alert('Save failed: ' + (err?.message || 'unknown error'))
    }
  }

  // Rename a Custom allocation (expert_id null) — the same callers as Add. The
  // backend owns the "Custom - " prefix and moves this plan's notes thread to the
  // new name (specPhaseName keys on the stored name), mirrored here locally.
  const customTypedName = (spec) => String(spec.specialist_name || '').replace(/^Custom - /, '')
  async function saveRename(spec) {
    const draft = renameDrafts[spec.id]
    if (draft === undefined) return
    const next = draft.replace(/\s+/g, ' ').trim()
    const clear = () => setRenameDrafts(p => { const n = { ...p }; delete n[spec.id]; return n })
    if (!next || next === customTypedName(spec)) { clear(); return }
    try {
      const res = await callApi('tax_rename_custom_specialist', { tax_plan_id: plan.id, specialist_id: spec.id, custom_name: next })
      if (res?.error) { alert('Rename failed: ' + res.error); return }
      const oldPhase = specPhaseName(spec)
      const newPhase = 'Specialist - ' + res.specialist_name
      setTaxSpecialists(p => p.map(s => s.id === spec.id ? { ...s, specialist_name: res.specialist_name } : s))
      if (onNotesChange && Array.isArray(notes)) {
        onNotesChange(notes.map(n => (n.phase_name === oldPhase && n.tab_name === 'Tax Priorities' && noteInScope(n, noteScope)) ? { ...n, phase_name: newPhase } : n))
      }
      if (res.notes_warning) alert(res.notes_warning)
      clear()
    } catch (err) {
      console.error(err)
      alert('Rename failed: ' + (err?.message || 'unknown error'))
    }
  }

  // Remove an allocation. Admins and tax planners both get this (gated the same
  // way as Add — members never see it). The backend deletes the specialist's
  // step-progress rows before the specialist itself, so the local progress keyed
  // to them is dropped in the same pass and can't linger as stale step data.
  async function removeSpecialist(spec) {
    if (removingSpec[spec.id]) return
    const steps = specialistStepCount(spec.id)
    if (!confirm(`Remove ${spec.specialist_name} from this plan? This will also clear ${steps} saved step(s) for them. This cannot be undone.`)) return
    setRemovingSpec(p => ({ ...p, [spec.id]: true }))
    try {
      const res = await callApi('tax_remove_specialist', { tax_plan_id: plan.id, specialist_id: spec.id })
      if (res?.error) { alert('Remove failed: ' + res.error); return }
      // Drop the row locally right away — the loadSpecialists() below reconciles,
      // but its silent catch must never leave a deleted specialist on screen.
      setTaxSpecialists(p => p.filter(s => s.id !== spec.id))
      setLocalProgress(p => {
        const next = { ...p }
        Object.keys(next).forEach(k => { if (String(k).endsWith(`_${spec.id}`)) delete next[k] })
        return next
      })
      setExpanded(p => { const next = { ...p }; delete next[`spec_${spec.id}`]; delete next[`tax6_spec_${spec.id}`]; return next })
      loadSpecialists()
    } catch (err) {
      console.error(err)
      alert('Remove failed: ' + (err?.message || 'unknown error'))
    } finally {
      setRemovingSpec(p => ({ ...p, [spec.id]: false }))
    }
  }

  // Both options default off, so every caller that passes only the positional
  // args keeps today's behavior. The allocation slots pass both: they chain a
  // second call after this one, so a refresh here would run tax_load_plans twice
  // (3-5s each), and clearing the row's busy flag here would release the row
  // while their own refresh is still in flight.
  // A Direct member's per-specialist write exists only for the Tax 6 VFOS steps
  // under a non-linked specialist (isTax6VfosStep); the twin refuses the rest too.
  function directMayWrite(taskId, taxSpecialistId) {
    const task = allTasks.find(t => t.id === taskId)
    return taxSpecialistId ? isTax6VfosStep(task, specOf(taxSpecialistId)) : isDirectEditable(task)
  }

  async function saveTask(taskId, status, existingDate, taxSpecialistId = null, { skipRefresh = false, skipBusy = false } = {}) {
    // A Direct member writes step rows only on the editable steps and never a
    // per-specialist row — the locked wrapper already makes every other row
    // inert, so this is the belt to that brace (the twin refuses too).
    if (directMode && !directMayWrite(taskId, taxSpecialistId)) return
    const today = new Date().toISOString().split('T')[0]
    const date = existingDate || (status ? today : null)
    const key = taxSpecialistId ? `${taskId}_${taxSpecialistId}` : taskId
    if (!skipBusy) setSaving(p => ({ ...p, [key]: true }))
    try {
      await callApi(act('tax_save_task'), { tax_plan_id: plan.id, task_id: taskId, status, completed_date: date || null, tax_specialist_id: taxSpecialistId || null })
      setLocalProgress(p => ({ ...p, [key]: { ...p[key], task_id: taskId, status, completed_date: date, tax_specialist_id: taxSpecialistId } }))
      if (!skipRefresh) refreshLivePlan()
    } catch (err) { console.error(err) }
    finally { if (!skipBusy) setSaving(p => ({ ...p, [key]: false })) }
  }

  async function fireReadyForTax3(taskId, decision, opts = {}) {
    const { declineReason, date, time, tz, existingDate } = opts
    // Cross-repo contract: save-task.ts DIRECT_MEMBER_EDITABLE lists all three.
    const status = decision === 'declined'
      ? 'No - Declined email to client'
      : decision === 'confirm_rapid' ? RAPID_CONFIRM_STATUS : 'Yes - Confirmation email to client'
    setDeclineDrafts(d => ({ ...d, [taskId]: { ...(d[taskId] || {}), sending: true } }))
    try {
      await callApi(act('automation_TAX_readyfortax3'), {
        tax_plan_id: plan.id,
        decision,
        decline_reason: declineReason || null,
        meeting_date: date || null,
        meeting_time: time || null,
        meeting_tz: tz || null,
      })
      await saveTask(taskId, status, existingDate)
      // The booked-meeting pill reads the freshly written tax3_meeting_* columns.
      await refreshLivePlan()
      setDeclineDrafts(d => { const next = { ...d }; delete next[taskId]; return next })
    } catch (err) {
      console.error(err)
      alert('Failed to send email: ' + (err?.message || 'unknown error'))
      setDeclineDrafts(d => ({ ...d, [taskId]: { ...(d[taskId] || {}), sending: false } }))
    }
  }

  async function fireHlmConfirm(taskId, opts = {}) {
    const { date, time, tz } = opts
    setDeclineDrafts(d => ({ ...d, [taskId]: { ...(d[taskId] || {}), sending: true } }))
    try {
      const res = await callApi(act('automation_TAX_highlevelmeeting_confirm'), {
        tax_plan_id: plan.id,
        meeting_date: date || null,
        meeting_time: time || null,
        meeting_tz: tz || null,
      })
      if (res?.error) {
        alert('Error: ' + res.error)
        setDeclineDrafts(d => ({ ...d, [taskId]: { ...(d[taskId] || {}), sending: false } }))
        return
      }
      await refreshLivePlan()
      setDeclineDrafts(d => { const next = { ...d }; delete next[taskId]; return next })
    } catch (err) {
      console.error(err)
      alert('Failed to send email: ' + (err?.message || 'unknown error'))
      setDeclineDrafts(d => ({ ...d, [taskId]: { ...(d[taskId] || {}), sending: false } }))
    }
  }

  async function firePresentationSchedule(taskId, opts = {}) {
    const { link, date, now } = opts
    setDeclineDrafts(d => ({ ...d, [taskId]: { ...(d[taskId] || {}), sending: true } }))
    try {
      // Send now: today's date (the person's own day), and the server sends the
      // email at once instead of leaving it to the daily run.
      const today = new Date()
      const localToday = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
      const res = await callApi(act('automation_TAX_presentation_schedule'), {
        tax_plan_id: plan.id,
        presentation_link: link || '',
        send_date: now ? localToday : (date || null),
        ...(now ? { send_now: true } : {}),
      })
      if (res?.error) {
        alert('Error: ' + res.error)
        setDeclineDrafts(d => ({ ...d, [taskId]: { ...(d[taskId] || {}), sending: false } }))
        return
      }
      if (now && res?.sent === false) {
        alert(`The link is saved, but the email could not be sent just now (${res.send_error || 'unknown error'}). It is scheduled for today, so the next daily run will send it.`)
      }
      await refreshLivePlan()
      setDeclineDrafts(d => { const next = { ...d }; delete next[taskId]; return next })
    } catch (err) {
      console.error(err)
      alert('Failed to schedule email: ' + (err?.message || 'unknown error'))
      setDeclineDrafts(d => ({ ...d, [taskId]: { ...(d[taskId] || {}), sending: false } }))
    }
  }

  async function saveDate(taskId, date, taxSpecialistId = null) {
    if (directMode && !directMayWrite(taskId, taxSpecialistId)) return
    const key = taxSpecialistId ? `${taskId}_${taxSpecialistId}` : taskId
    const p = localProgress[key] || {}
    setSaving(prev => ({ ...prev, [key]: true }))
    try {
      await callApi(act('tax_save_task'), { tax_plan_id: plan.id, task_id: taskId, status: p.status, completed_date: date || null, tax_specialist_id: taxSpecialistId || null })
      setLocalProgress(prev => ({ ...prev, [key]: { ...prev[key], completed_date: date } }))
    } catch (err) { console.error(err) }
    finally { setSaving(prev => ({ ...prev, [key]: false })) }
  }

  const statusColors = {
    Completed: '#1b9254', Yes: '#1b9254', 'No additional info required': '#1b9254',
    'Introductions Completed': '#1b9254', 'Introductions cancelled': '#e74c3c', 'Combo Tax Plan': '#1b9254', 'ROI Plan': '#1b9254', 'Custom (See Note)': '#1b9254',
    'Continue Process': '#1b9254', 'Move to Implementation': '#1b9254', 'Refund Completed': '#1b9254',
    'Schedule Tax 3': '#1b9254', 'Paid': '#1b9254',
    'Yes - Confirmation email to client': '#1b9254', [RAPID_CONFIRM_STATUS]: '#1b9254', 'Yes - Confirmation email (date TBC)': '#1b9254', 'No - Declined email to client': '#e74c3c',
    'Tim Gacsy': '#1b9254', 'Steven Cox': '#1b9254',
    'Yes — Risk 1 — Very Conservative Mindset': '#1b9254', 'Yes — Risk 2 - Moderately Conservative Mindset': '#1b9254',
    'Yes — Risk 3 — Average Risk Mindset': '#1b9254', 'Yes — Risk 4 — Moderately Aggressive Mindset': '#1b9254',
    'Yes — Risk 5 — Very Aggressive Mindset': '#1b9254',
    No: '#e74c3c', 'Stop Process': '#e74c3c', 'Stopped': '#e74c3c',
    'Additional info required': '#1b9254', Undecided: '#e06717',
    'Continue DD': '#1b9254', 'Continue - Revenue Share': '#1b9254', 'Stop - Refund': '#e74c3c', 'N/A': 'var(--vfo-muted)',
    'Proceed with Implementation': '#1b9254', 'Not Implementing': '#e74c3c',
    'Pending Completion': '#e06717',
    'Proceed': '#1b9254',
    'Proceed with tax planning': '#1b9254', 'Stop tax planning': '#e74c3c',
    // The two answers the 'Amend fee' / 'Amend implementation fee' steps store.
    'Completed - Kept': '#1b9254', 'Completed - Amended': '#1b9254', 'Completed - Confirmed': '#1b9254',
  }

  // The chase rows under a stalled AI PC Admin substep: the 48h client reminder,
  // the 96h internal notification, and the human acknowledgement that someone
  // actually called. Each cascade codes its own row renderer, so the caller
  // passes it in as `step(label, done, at)`.
  function stallSteps(stall, step) {
    const reminderAt = livePlan?.[`${stall}_reminder_sent_at`]
    const pfNotifiedAt = livePlan?.[`${stall}_pf_notified_at`]
    return (
      <>
        {reminderAt && step('2-business-day reminder email sent to client', true, reminderAt)}
        {pfNotifiedAt && step('4-business-day mark passed — assigned PF notified to follow up', true, pfNotifiedAt)}
        {pfNotifiedAt && stallAckRow(stall)}
      </>
    )
  }

  function stallAckRow(stall) {
    if (readOnly || plannerMode) return null
    const ackAt = livePlan?.[`${stall}_pf_ack_at`] || null
    const busy = !!ackSaving[stall]
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '4px 0', marginLeft: '14px', borderBottom: '1px solid var(--vfo-border-soft)' }}>
        <input type="checkbox" checked={!!ackAt} disabled={busy} onChange={e => toggleStallAck(stall, e.target.checked)} style={{ margin: 0, cursor: busy ? 'not-allowed' : 'pointer' }} />
        <span style={{ fontSize: '12px', color: 'var(--vfo-muted)' }}>Reached out?</span>
        {ackAt && <span style={{ fontSize: '12px', color: 'var(--vfo-muted)', flexShrink: 0, marginLeft: 'auto' }}>{formatDate(ackAt)}</span>}
      </div>
    )
  }

  async function toggleStallAck(stall, next) {
    const col = `${stall}_pf_ack_at`
    const prevAt = livePlan?.[col] || null
    setAckSaving(prev => ({ ...prev, [stall]: true }))
    setLivePlan(prev => ({ ...prev, [col]: next ? new Date().toISOString() : null }))
    try {
      const res = await callApi('automation_stall_ack', { pipeline: 'tax', id: livePlan.id, stall, ack: next })
      if (res?.error) throw new Error(res.error)
      setLivePlan(prev => ({ ...prev, [col]: res.ack_at }))
    } catch (err) {
      console.error(err)
      setLivePlan(prev => ({ ...prev, [col]: prevAt }))
      alert('Failed to save: ' + (err?.message || 'unknown error'))
    } finally {
      setAckSaving(prev => ({ ...prev, [stall]: false }))
    }
  }

  // Done-rules, phase states and hero counts: ONE copy, shared with the plan lists.
  const {
    addlInfoDone, addlInfoLocked, allTasks, allocDone, allocatedPlanner, amendWindowOpen, confirmReadyTask, decision2Status, decision2Task, depositOk, depositRefunded, directPlan, findStepTask, getPhaseState, heroCountedTasks, heroDoneTasks, heroSteps, heroTotalTasks, isAmendNotApplicable, isHlmSkipped, isRapidHidden, isRoiSkipSetTask, isSkippedAway, isStepExcluded, isTaskStatused, isTaxProgram, newFeeProcess, noDeposit, phasesAfterSpec, phasesBeforeSpec, prereqDone, rapidPlan, redLightTask, redLightVisible, returnsReceived, reviewProceed, reviewStatus, reviewStop, reviewTask, riskProfileDone, riskProfileTask, roiBooked, roiSkipMeetingFirst, roiSkipped, tax5State, tax5aHeroState, tax5aPhase, tax5aSpecTasks, tax5aTasks, tax5bCounted, tax5bPhase, tax5bState, tax5bTaskDone, tax5bUnlocked, tax6SpecTasks, taxPlannerAllocated,
  } = makeTaxPlanRules({ plan, livePlan, phases, localProgress, taxSpecialists, taxPlanners })

  // "Has the amend step been answered?" for the steps that wait on it. An ABSENT
  // task row reads as answered — the program_client_tasks seed lands after this
  // code deploys, and a step that does not exist must never lock the one after
  // it. Exactly the deploy-order-safe rule amendFeeStepState uses server-side
  // (exists=false -> the backend gate SKIPS).
  const amendTax4Task = allTasks.find(t => t.status_options === AMEND_FEE_CODE)
  const amendTax5Task = allTasks.find(t => t.status_options === AMEND_FEE_TAX5_CODE)
  // No newFeeProcess prefix any more: the "answer the amend step before the
  // decision email goes out" lock applies to LEGACY plans too, because the
  // backend gates (postreview-decision.ts / implement-decision.ts) dropped
  // theirs — both now read `exists && !answered` on every fee shape, and this
  // is byte-for-byte that test. A legacy plan still inside its amendment window
  // has a real, answerable step and a decision email that quotes the fee, so
  // the order matters there exactly as much as on the revised process.
  // Past-the-window legacy plans are NOT stranded by the missing applicability
  // term: the only way the window closed is that the decision step already ran,
  // and that step saves its own progress row (handlePick -> saveTask, before
  // the automation call), so renderTask's `alreadyDone` short-circuits ahead of
  // stepGate and the lock is never reached.
  const amendTax4Blocks = !!amendTax4Task && !isTaskStatused(amendTax4Task)
  const amendTax5Blocks = !!amendTax5Task && !isTaskStatused(amendTax5Task)
  // Column-proven as well as progress-proven — isTaskStatused above reads the
  // submitted-form stamp, which is the only thing that completes this step.
  const assessDone = prereqDone('assess_form', 'Assess tax planning opportunities (and enter presentation details)')
  const deckGenerated = prereqDone('tax_generate_presentation', 'Generate and download presentation')
  const sendLinkDone = directPlan || rapidPlan || prereqDone('tax_presentation_link', null)
  const roiPresentationDone = prereqDone(null, 'ROI Presentation')
  const hlmConfirmDone = prereqDone('tax_hlm_confirm', null)
  const detailedPresDone = prereqDone(null, 'Detailed tax plan presentation')
  const decision1Done = prereqDone('tax_continue_stop', 'Client decision 1')
  // Client decision 1 has TWO halves, and everything after it waits on the
  // CLIENT's: `decision1Done` above only proves the ADMIN's pick was sent, because
  // the step's own row is written the moment the email goes out. A Continue email
  // still carries a "Refund my retainer" button, so reading that row as "done" let
  // Client decision 2 and the whole implementation chain open while the client
  // could still refund (Kenneth Bollinger, 2026-09-23). Mirrors
  // utils/tax-decision1.ts in the edge repo — DECISION1_CONTINUE_CLICKS must stay
  // byte-identical there and here (#339 family), and the backend refuses the same
  // writes this lock hides (save-task, amend-fee tax5, implement-decision).
  const decision1Gate = (() => {
    const DECISION1_CONTINUE_CLICKS = ['Confirmed', 'Proceed', 'Auto-Locked']
    const admin = livePlan?.post_review_decision ?? null
    const client = livePlan?.post_review_client_decision ?? null
    if (admin === 'Stop - Refund' || client === 'Refund') {
      // A client Refund click (2026-11-17) or the team's Stop - Refund pick
      // (2026-11-18) is a request the team confirms or cancels.
      if (livePlan?.refund_status !== 'succeeded') {
        return { open: false, hint: 'A refund was requested at Client decision 1 — confirm or cancel it first' }
      }
      return { open: false, hint: 'The client chose a refund at Client decision 1' }
    }
    if (client != null && DECISION1_CONTINUE_CLICKS.includes(client)) return { open: true, hint: '' }
    // No admin pick on the plan: not reached yet, or a legacy plan. The step row
    // is then the only evidence, exactly as before this gate existed.
    if (admin == null) return { open: decision1Done, hint: 'Complete the "Client decision 1" step first' }
    return { open: false, hint: 'Waiting for the client to answer Client decision 1' }
  })()
  const implDecisionDone = prereqDone('tax_implement_decision', 'Implementation decision') || !!livePlan?.implementation_decision
  // A re-engaged plan's Tax 3 stays on its first payment (2026-12-08).
  const tax3Pay = tax3PaymentPlan(livePlan)
  const tax3AipcDone = (livePlan?.tax_decision === 'No' || livePlan?.tax_final_decision === 'No')
    || tax3Pay?.retainer_invoice_email_sent === true
  let tax5bImplFinal = livePlan?.implementation_final_decision
  // Backwards compat: legacy 'Yes'/'No' values map to Proceed/Decline
  if (tax5bImplFinal === 'Yes') tax5bImplFinal = 'Proceed'
  if (tax5bImplFinal === 'No') tax5bImplFinal = 'Decline'
  const tax5bAipcDone = livePlan?.implementation_decision === 'Not Implementing'
    || ((livePlan?.implementation_decision === 'Proceed' || livePlan?.implementation_decision === 'Undecided') && tax5bImplFinal === 'Decline')
    || implRevShareDone(livePlan)
    // A $0 implementation fee has no charge, receipt or revenue-share email to
    // wait for, so the client's Proceed click completes the cascade on its own
    // (mirrors implement-final-decision.ts's no-fee branch).
    || (livePlan?.implementation_amount !== '—' && !(amendToCents(livePlan?.implementation_amount) > 0)
      && (tax5bImplFinal === 'Proceed' || tax5bImplFinal === 'Confirmed'))

  const returnsChain = depositOk && returnsReceived
  const diagnosticChain = returnsChain && addlInfoDone && reviewProceed
  // Pre-gate plans that already carry Tax 6 work stay workable: post-deploy no plan
  // can reach Tax 6 without the gate, so the escape only ever matches history.
  const tax6Tasks = phases.find(p => p.name === 'Tax 6 - Implementation')?.program_client_tasks || []
  const tax6Started = tax6Tasks.some(t => taxSpecialists.some(s => !!localProgress[`${t.id}_${s.id}`]?.status))
  const tax6Unlocked = (implDecisionDone && tax5bAipcDone) || tax6Started

  // Natural barriers: a step that cannot sensibly be actioned yet renders as an
  // inert placeholder rather than a live control. Each step names only its DIRECT
  // prerequisites — earlier gates keep earlier steps untouched, so the chain is
  // transitively safe without recursion. Returns null when a step is unrestricted.
  function stepGate(task, phase) {
    if (!task) return null
    const so = task.status_options
    const nm = task.name
    if (so === 'auto' || so === 'specialist_select' || nm === 'AI PC Admin') return null
    // Steps renderTaskInner hides outright must never surface as a lock row.
    if (['Refund initial 50%', 'Revenue share for initial 50%', 'Email to obtain information required sent', 'Information received', 'Information passed to VFO-L'].includes(nm)) return null

    if (phase?.name === 'Tax 6 - Implementation') {
      return { locked: !tax6Unlocked, hint: 'Locked until Implementation decision + Automated steps complete' }
    }
    if (phase?.name === TAX5B_PHASE) {
      // Client decision 1 first, and directly — not only through the Tax 5a chain
      // below, which a Confirm-ready row recorded before this gate existed would
      // otherwise still satisfy. The HINT still names the nearest outstanding step,
      // like every other lock here, rather than the root cause two steps back:
      // Implementation decision waits on the amend step above it, and the amend
      // step waits on Client decision 2. Only when those are somehow already
      // recorded (a row saved before this gate existed) does it name decision 1.
      if (!decision1Gate.open) {
        if (so === 'tax_implement_decision') {
          return { locked: true, hint: amendTax5Blocks ? 'Complete the "Amend fee" step first' : decision1Gate.hint }
        }
        const decision2Done = prereqDone(null, 'Client decision 2')
        return { locked: true, hint: decision2Done ? decision1Gate.hint : 'Complete "Client decision 2" first' }
      }
      // The whole phase waits on the Tax 5a confirmation — EXCEPT the amend step
      // in the admin portal, which opens as soon as Client decision 2 is answered,
      // so VFOS (Tracy, the PF) can set a fee already agreed without waiting on the
      // specialist steps (Jake 2026-12-07). The tax planner portal keeps the
      // original lock. amend-fee.ts (tax5) never read the Tax 5a steps: it gates
      // on the client's Client decision 1 answer only, which decision1Gate above
      // has already proven.
      if (!tax5bUnlocked) {
        const adminSeat = !readOnly && !plannerMode && !directMode && !mirror
        if (so === AMEND_FEE_TAX5_CODE && adminSeat) {
          return decision2Status ? { locked: false, hint: '' } : { locked: true, hint: 'Unlocks when "Client decision 2" is answered' }
        }
        if (so === 'tax_implement_decision' && amendTax5Blocks) {
          return { locked: true, hint: 'Complete "Confirm ready" and "Amend fee" first' }
        }
        return { locked: true, hint: 'Unlocks when "Confirm ready for implementation" is Yes or Undecided on any specialist' }
      }
      // The implementation fee may still be amended here, and Client decision 2
      // / the implementation charge are computed from it — so the amend step is
      // the Implementation decision's new prerequisite. EVERY fee shape,
      // including legacy (whose amendment lands wholly on the implementation
      // fee), matching the backend gate in actions/tax/implement-decision.ts.
      // A legacy plan already past its window cannot be wedged by this:
      // renderTask's `alreadyDone` treats a set implementation_decision as done
      // for this very step, so stepGate is never consulted there.
      if (so === 'tax_implement_decision' && amendTax5Blocks) {
        return { locked: true, hint: 'Complete the "Amend fee" step first' }
      }
      return { locked: false, hint: '' }
    }

    if (so === 'tax_returns_request' || nm === 'Request Tax Returns') {
      return { locked: !depositOk, hint: 'Enter the Stripe deposit payment (Set Up) first' }
    }
    if (so === 'tax_planner_select' || nm === 'Allocate Team Member / Tax Planner' || nm === 'Allocate to Advanced Tax Planner') {
      return { locked: !returnsChain, hint: 'Waiting for tax returns to be received' }
    }
    if (nm === 'Additional information required') {
      return {
        locked: !(returnsChain && taxPlannerAllocated),
        hint: !returnsChain && !taxPlannerAllocated
          ? 'Waiting for tax returns and a Tax Planner allocation'
          : !returnsChain
            ? 'Waiting for tax returns to be received'
            : 'Allocate a Tax Planner (not a Team Member) first',
      }
    }
    // Review runs after the info request, so it inherits the returns/deposit chain
    // through addlInfoDone rather than re-testing it.
    if (nm === 'Tax planner review complete') {
      return {
        locked: !(addlInfoDone && taxPlannerAllocated),
        hint: !addlInfoDone
          ? 'Complete "Additional information required" first'
          : 'Allocate a Tax Planner (not a Team Member) first',
      }
    }
    // The Red Light step stays unlocked at row level — its stop buttons are the
    // escape hatch for a client who never provides information, so they must
    // stay reachable when the diagnostic chain can never complete.
    if (so === 'tax_refund') return null
    if (so === 'tax_3_decision') {
      // A Stop on the review locks this step (Jake, 2026-12-22): no booking, no
      // Skip and no decline, so a Stop can no longer be overridden by carrying
      // on. A program-4 plan stops on the Tax Plan Red Light step (Refund, or
      // Stop tax planning on a waived intake), so its row locks outright with
      // the hint naming that button. Holistic (program 1) has no Red Light step:
      // its Stop bell names this step's decline as the stop route (#367), so
      // there the row opens with only the decline, not gated on the risk
      // profile (nor is it on the backend). Mirrored by the Stop 400s in
      // actions/tax/ready-for-tax3.ts and actions/tax/skip-roi-meeting.ts.
      if (reviewStop) {
        if ((plan.program_id || 1) === 1) return { locked: false, hint: '' }
        return {
          locked: true,
          hint: noDeposit
            ? 'The planner review said Stop: click Stop tax planning on the Tax Plan Red Light step'
            : 'The planner review said Stop: click Refund on the Tax Plan Red Light step',
        }
      }
      // The review's Proceed is the whole forward chain (2026-09-21). The risk
      // profile joins it (2026-09-21, every plan): the grade feeds the ROI deck,
      // so it is settled before the meeting is booked. The admin Skip button
      // shares this row and waits too — deliberate. Mirrored by the 400 in
      // actions/tax/ready-for-tax3.ts.
      return {
        locked: !diagnosticChain || !riskProfileDone,
        hint: !diagnosticChain
          ? 'Complete "Tax planner review complete" first'
          : 'Set the "Client risk profile complete" step first',
      }
    }
    if (so === 'assess_form' || nm === 'Assess tax planning opportunities (and enter presentation details)') {
      return { locked: !diagnosticChain, hint: 'Complete "Tax planner review complete" first' }
    }
    // Names the step directly above it (Jake, 2026-09-25): the deck is built from
    // the Assess form, and the Assess step itself waits on the diagnostic chain,
    // so the chain still holds. Backed by generate-presentation.ts's 400 ("Submit
    // the Assess tax planning opportunities form first"). Once unlocked, the
    // bespoke renderer's blockedHint owns the taxes-field/risk states.
    if (so === 'tax_generate_presentation' || nm === 'Generate and download presentation') {
      return { locked: !assessDone, hint: 'Complete "Assess tax planning opportunities" first' }
    }
    // The step directly above it only (Jake, 2026-09-25) — the TPOM booking is no
    // longer part of this lock. Backed by presentation-schedule.ts's 400.
    if (so === 'tax_presentation_link') {
      return { locked: !deckGenerated, hint: 'Generate the TPOM presentation first' }
    }
    if (nm === 'ROI Presentation') {
      const ready = depositOk && returnsReceived && allocDone && addlInfoDone && reviewProceed
        && roiBooked && assessDone && deckGenerated && sendLinkDone
      return { locked: !ready, hint: 'Complete every Tax 1 and Tax 2 step first' }
    }
    if (nm === 'Client tax planning decision' && so === 'enter_details' && phase?.name === 'Tax 3 - ROI Meeting') {
      // Meeting first inverts this: the decision is owed only once the detailed
      // tax plan meeting is confirmed as held, which is what asks the PF for it.
      if (roiSkipMeetingFirst) {
        return { locked: !detailedPresDone, hint: 'Complete the "Detailed tax plan presentation" step first' }
      }
      // Rapid Route: no TPOM Presentation to wait on, so this step takes that
      // step's own prerequisite chain (every Tax 1 and Tax 2 step still shown).
      // The hint names the nearest outstanding step above it. Backed by the 400
      // in actions/tax/decision.ts's Rapid branch.
      if (rapidPlan) {
        const ready = depositOk && returnsReceived && allocDone && addlInfoDone && reviewProceed
          && roiBooked && assessDone && deckGenerated
        return {
          locked: !ready,
          hint: !deckGenerated ? 'Complete the "Generate TPOM Presentation" step first'
            : !assessDone ? 'Complete the "Assess tax planning opportunities" step first'
              : !roiBooked ? `Complete the "${RAPID_STEP_LABELS.tax_3_decision}" step first`
                : 'Complete every Tax 1 and Tax 2 step first',
        }
      }
      // A skipped ROI meeting is the other way in: the presentation step it
      // waits on is one of the steps skip removes.
      return { locked: !roiPresentationDone && !roiSkipped, hint: 'Complete the "TPOM Presentation" step first' }
    }
    if (so === 'tax_hlm_confirm') {
      // A decline closes the engagement, so there is no meeting to confirm. Must
      // come first: a 'No' also satisfies tax3AipcDone (the cascade ends there),
      // which would otherwise read as "cleared to send". It stays first on the
      // meeting-first route too — a plan can only be declined there after the
      // meeting, and a declined plan must never re-offer the step.
      if (livePlan?.tax_decision === 'No' || livePlan?.tax_final_decision === 'No') {
        return { locked: true, hint: 'Tax planning was declined' }
      }
      // Meeting first books this meeting BEFORE the client decides, signs or pays,
      // so there is nothing left to wait for — the skip itself is the unlock.
      if (roiSkipMeetingFirst) return null
      // The meeting is booked as soon as the client pays (Jake, 2026-10-13): an ACH
      // retainer in flight — manual bank entry included — opens this step, with
      // the booking bell fired at submit (backend confirmation-email.ts).
      const retainerPaidOrClearing = livePlan?.retainer_status === 'succeeded' || livePlan?.retainer_status === 'processing'
      return { locked: !(tax3AipcDone || retainerPaidOrClearing), hint: 'Complete the Tax 3 "Automated steps" first' }
    }
    if (nm === 'Detailed tax plan presentation') {
      // Same on both routes — this step confirms the meeting the step above booked.
      // Unit 3b (2026-09-25): the Tax Team's "Generate detailed tax
      // plan presentation" row sits between them and is what unlocks this step
      // (backed by save-task.ts's 400 on a first answer without it).
      // Its lock names only the step directly above it (Jake, 2026-09-25): the
      // Generate row is itself locked until the confirmation email has gone out,
      // and generate-bookends.ts refuses before it, so the chain holds.
      // A Skip on that row (generated_bookends_skipped_at) unlocks it too.
      return { locked: !livePlan?.generated_bookends_at && !livePlan?.generated_bookends_skipped_at, hint: 'Complete the "Generate detailed tax plan presentation" step first' }
    }
    // The fee may be amended after the detailed tax plan meeting and before
    // Client decision 1 goes out — on every fee shape, legacy included. Same
    // prerequisite the presentation-confirmation step hands to Client decision 1
    // today. No fee-process test here: a legacy plan the rule says is not
    // applicable never reaches stepGate at all (the "Not applicable" row in
    // renderTask returns ahead of the lock branch).
    if (so === AMEND_FEE_CODE) {
      return { locked: !detailedPresDone, hint: 'Complete the "Detailed tax plan presentation" step first' }
    }
    if (so === 'tax_continue_stop' || nm === 'Client decision 1') {
      // Meeting first adds the retainer to this step's prerequisites: the meeting
      // happened before the money, and Client decision 1 decides what happens to
      // money that has to be in first. Tested only once the two meeting steps are
      // done, so the hint always names the nearest outstanding thing.
      if (roiSkipMeetingFirst && hlmConfirmDone && detailedPresDone && !tax3AipcDone) {
        return { locked: true, hint: 'Waiting for the client to complete signing and payment' }
      }
      // Every lock names the step DIRECTLY above it (Jake, 2026-09-25), so the
      // amend step is tested FIRST: it sits between the Detailed tax plan
      // presentation and this step, and it is itself locked until the
      // presentation is done. This email quotes the current total (and the final
      // retainer on a 3-payment plan), so it must not go out while the fee is
      // still open; the backend enforces the same order in
      // actions/tax/postreview-decision.ts. LEGACY plans are in scope too (they
      // can amend onto the implementation fee) — amendTax4Blocks is false only
      // while the step row has not been seeded or the step is already answered,
      // so an un-seeded program never has this gate appear out of nowhere.
      if (amendTax4Blocks) {
        return { locked: true, hint: 'Complete the "Amend fee" step first' }
      }
      // Where there is no amend step to answer, the presentation is the step above.
      if (!(hlmConfirmDone && detailedPresDone)) {
        return { locked: true, hint: 'Complete the "Detailed tax plan presentation" step first' }
      }
      return { locked: false, hint: '' }
    }
    if (nm === 'Client decision 2') {
      if (!(hlmConfirmDone && detailedPresDone)) {
        return { locked: true, hint: 'Complete the "Client decision 1" step first' }
      }
      return { locked: !decision1Gate.open, hint: decision1Gate.hint }
    }
    if (nm === 'VFO specialist introductions / discussions' || nm === 'Confirm ready for implementation') {
      return { locked: !decision1Gate.open, hint: decision1Gate.hint || 'Waiting for Client decision 1' }
    }
    return null
  }


  const inputStyle = stepSelect


  // The owner chip says whose step it is FROM THE VIEWER'S SEAT, so the same
  // step reads "VFOS" on a classic plan and "Member" on a Direct plan — the
  // SAME words on every surface (admin, planner, member), by decision
  // 2026-09-21: no viewer-relative "You".
  const isDirectPlanView = directMode || (livePlan || plan)?.tax_route === 'direct'
  const specOf = (id) => (id ? taxSpecialists.find(s => s.id === id) || null : null)
  const ownerLabel = (owner, task, phase, spec = null) => {
    if (owner === 'client') return 'Client'
    if (owner === 'team') return 'Tax Team'
    if (owner === 'auto') return 'Automated'
    if (owner !== 'vfos') return null
    return isDirectPlanView && isDirectEditable(task, phase, spec) ? 'Member' : 'VFOS'
  }
  // Every step row on every surface prints its name through this.
  const planTaskLabel = (task) => (rapidPlan && RAPID_STEP_LABELS[task?.status_options]) || taskLabel(task)
  const stepName = (task, phase, spec = null) => {
    const owner = stepOwner(task, phase, isDirectPlanView, spec)
    return <>{planTaskLabel(task)}<OwnerChip owner={owner} label={ownerLabel(owner, task, phase, spec)} /></>
  }

  // BOOK-ENDS (DIRECT unit 3b, 2026-09-25): "Generate detailed tax
  // plan presentation" renders as a step row of its own directly ABOVE the Tax 4
  // "Detailed tax plan presentation" step. It is NOT a program_client_tasks row;
  // the backend mirrors it as a synthetic step in utils/tax-plan-steps.ts (#339),
  // done when generated_bookends_at is set OR the step below is answered.
  // A TAX TEAM step on both routes (Jake, 2026-09-25): admins and planners run it
  // (tax_generate_bookends — planner-allowed, group-fenced in-handler); every
  // member view shows it read-only. ORDER: locked until the detailed tax plan
  // meeting confirmation email has gone out, and generating it is what unlocks
  // "Detailed tax plan presentation" (stepGate below). Both locks are backed by a
  // handler 400 (generate-bookends.ts / save-task.ts, #403).
  function renderBookendsRow(task) {
    if (!livePlan?.id) return null
    const key = `bookends_${task.id}`
    const green = '#1b9254'
    const url = livePlan.generated_bookends_url || ''
    const generatedAt = livePlan.generated_bookends_at
    const generated = !!generatedAt
    // Skip (2026-10-20, tax_skip_bookends): done without a deck. Generate stays
    // available; once generated there is nothing to skip, so generated wins.
    const skippedAt = generated ? null : livePlan.generated_bookends_skipped_at
    const skipped = !!skippedAt
    const done = generated || skipped
    const canRun = !readOnly
    const draft = declineDrafts[key] || {}
    const generating = !!draft.generating
    const skipping = !!draft.skipping
    const genError = draft.genError || ''
    const setDraft = (patch) => setDeclineDrafts(d => ({ ...d, [key]: { ...(d[key] || {}), ...patch } }))
    const genBlue = btnState(stepChoice, generating)
    const genGreen = stepChoice
    const genPlain = btnState(btnStep, generating)
    // Zero basis (not the other rows' 'auto'): this name is long enough that an
    // auto basis plus a lock hint overflows the row and flex-wrap drops the date
    // cell onto a second line; a zero basis lets the name wrap inside its own box.
    const label = (
      <span className="vfo-stepname" style={{ fontSize: '13px', color: done ? 'var(--vfo-muted)' : 'var(--vfo-ink)', flex: 1, minWidth: '200px' }}>
        Generate detailed tax plan presentation
        <OwnerChip owner="team" label="Tax Team" />
      </span>
    )
    const dateCell = (
      <StepDate value={(generatedAt || skippedAt) ? generatedAt || skippedAt : ''} readOnly />
    )
    const dot = (
      <StepDot done={!!(done)} color={green} />
    )

    // Skipped (2026-12-24): the Tax 2 skip row exactly — grey, no buttons.
    if (skipped) {
      return (
        <div key={key} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '7px 0', borderBottom: '1px solid var(--vfo-border-soft)' }}>
          <StepDot done={false} />
          <span className="vfo-stepname" style={{ fontSize: '13px', color: 'var(--vfo-muted)', flex: 1, minWidth: '200px' }}>
            Generate detailed tax plan presentation
            <OwnerChip owner="team" label="Tax Team" />
          </span>
          <StepRight date={<StepDate value="" readOnly />}>
            <span className="vfo-stepchips" style={{ display: 'flex', alignItems: 'center', gap: '6px', flex: '0 1 auto', minWidth: '150px', justifyContent: 'flex-end', textAlign: 'right' }}>
              <span style={answerStyle('var(--vfo-muted)')}>Skipped</span>
            </span>
          </StepRight>
        </div>
      )
    }
    // The same prerequisite vocabulary every other row uses: the admin's and the
    // planner's view, and the Direct member's (the classic member view is exempt,
    // as in renderTaskBase).
    if (!done && !hlmConfirmDone && (!readOnly || directMode)) {
      const hint = 'Complete the "Detailed tax plan meeting confirmation email" step first'
      return (
        <div key={key} title={hint} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '7px 0', borderBottom: '1px solid var(--vfo-border-soft)', flexWrap: 'wrap' }}>
          {dot}
          {label}
          <span className="vfo-stepchips" style={{ display: 'flex', alignItems: 'center', gap: '6px', flex: '0 1 auto', minWidth: '150px', justifyContent: 'flex-end', textAlign: 'right' }}>
            <LockedIcon />
            <span style={lockedHintStyle}>{hint}</span>
          </span>
          <StepDate value="" readOnly />
        </div>
      )
    }

    // Members (classic and Direct) see where it stands and nothing to click; the
    // Direct member's row is inert with the owner's hint, like every Tax Team row.
    if (!canRun) {
      const row = (
        <div key={key} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '7px 0', borderBottom: '1px solid var(--vfo-border-soft)', flexWrap: 'wrap' }}>
          {dot}
          {label}
          {generated
            ? <span style={answerStyle(green)}>Generated</span>
            : skipped
              ? <span style={neutralAnswer}>Skipped</span>
              : null}
          {dateCell}
        </div>
      )
      return directMode
        ? <div key={key} title={lockHintFor('team')} style={{ cursor: 'not-allowed' }}><div style={{ pointerEvents: 'none' }}>{row}</div></div>
        : row
    }

    // Builds the presentation server-side and uploads it to Google Drive; api.js
    // gives the action a 90s budget and never auto-retries it.
    async function generateBookends() {
      setDraft({ generating: true, genError: '' })
      try {
        const res = await callApi('tax_generate_bookends', { tax_plan_id: livePlan.id })
        if (res?.error) { setDraft({ generating: false, genError: res.error }); return }
        await refreshLivePlan()
        setDeclineDrafts(d => { const n = { ...d }; delete n[key]; return n })
      } catch (err) {
        console.error(err)
        setDraft({ generating: false, genError: err?.message || 'Generation failed' })
      }
    }

    // Its own busy flag: a skip must never make the Generate button read "Generating…".
    async function skipBookends() {
      if (!window.confirm('Skip generating the detailed tax plan presentation? The step cannot be un-skipped.')) return
      setDraft({ skipping: true, genError: '' })
      try {
        const res = await callApi('tax_skip_bookends', { tax_plan_id: livePlan.id })
        if (res?.error) { setDraft({ skipping: false, genError: res.error }); return }
        await refreshLivePlan()
        setDeclineDrafts(d => { const n = { ...d }; delete n[key]; return n })
      } catch (err) {
        console.error(err)
        setDraft({ skipping: false, genError: err?.message || 'Skip failed' })
      }
    }

    return (
      <div key={key} style={{ borderBottom: '1px solid var(--vfo-border-soft)', padding: '7px 0' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          {dot}
          {label}
          {generated ? (
            <>
              <span style={answerStyle(green)}>Generated — {formatDate(generatedAt)}</span>
              {url && <button onClick={() => window.open(url, '_blank', 'noopener')} style={genGreen} title="Opens the detailed tax plan presentation in Google Slides.">Open</button>}
              <button disabled={generating} onClick={generateBookends} style={genPlain} title="Builds a fresh detailed tax plan presentation and replaces the link above.">{generating ? 'Generating…' : 'Regenerate'}</button>
            </>
          ) : (
            <>
              {skipped && <span style={neutralAnswer}>Skipped</span>}
              {!riskProfileDone ? (
                <span className="vfo-stepchips" style={{ display: 'flex', alignItems: 'center', gap: '6px', flex: '0 1 auto', minWidth: '150px', justifyContent: 'flex-end', textAlign: 'right' }}>
                  <LockedIcon />
                  <span style={lockedHintStyle}>Set the Client risk profile step first</span>
                </span>
              ) : (
                <button disabled={generating || skipping} onClick={generateBookends} style={genBlue} title="Builds the opening and closing slides for the detailed tax plan presentation in Google Slides. Takes up to a minute.">{generating ? 'Generating…' : 'Generate presentation'}</button>
              )}
              {!skipped && (
                <button disabled={generating || skipping} onClick={skipBookends} style={genPlain} title="Marks this step done without generating a presentation. You can still generate one later.">{skipping ? 'Skipping…' : 'Skip'}</button>
              )}
            </>
          )}
          {dateCell}
        </div>
        {genError && (
          <div style={{ color: '#e74c3c', fontWeight: 500, fontSize: '12px', marginTop: '6px', marginLeft: '18px' }}>{genError}</div>
        )}
      </div>
    )
  }

  // What a paused or stopped plan leaves usable: the refunds. A plan closed while
  // we hold money can still be refunded from its own steps.
  const REFUND_STEP_CODES = ['tax_refund', 'tax_deposit_pi', 'tax_continue_stop']
  function renderTask(task, phase, taxSpecialistId = null) {
    const row = renderTaskOpen(task, phase, taxSpecialistId)
    if (!row || !stepsLocked || (readOnly && !directMode)) return row
    if (!plannerMode && REFUND_STEP_CODES.includes(task?.status_options)) return row
    return (
      <div key={`locked_${taxSpecialistId ? `${task.id}_${taxSpecialistId}` : task.id}`} title={planNow.status === 'paused' ? 'Resume the plan to work on its steps' : 'Reopen the plan to work on its steps'} style={{ cursor: 'not-allowed' }}>
        <div inert="" style={{ pointerEvents: 'none', opacity: 0.55 }}>{row}</div>
      </div>
    )
  }

  function renderTaskOpen(task, phase, taxSpecialistId = null) {
    const node = renderTaskBase(task, phase, taxSpecialistId)
    if (taxSpecialistId || !node || task?.name !== 'Detailed tax plan presentation') return node
    const bookends = renderBookendsRow(task)
    return bookends ? <Fragment key={`${task.id}_with_bookends`}>{bookends}{node}</Fragment> : node
  }

  // Planner lock gate: in the tax-planner portal, every non-whitelisted step
  // renders its normal admin UI (readOnly stays false) but is made inert here —
  // pointer-events off on the body so no control fires, with the not-allowed
  // cursor on an outer wrapper (disabled controls don't reliably show the cursor
  // across browsers). Admin (no flags) and member (readOnly) pass straight
  // through unchanged.
  function renderTaskBase(task, phase, taxSpecialistId = null) {
    // The Tax Plan Red Light step is hidden unless the review said Stop or the
    // step already carries history — not shown, not counted (isStepExcluded),
    // on every surface.
    if (task?.status_options === 'tax_refund' && !redLightVisible) return null
    if (task?.status_options === 'tax_presentation_link' && directPlan) return null
    if (isRapidHidden(task)) return null
    const key = taxSpecialistId ? `${task.id}_${taxSpecialistId}` : task.id
    // Already-actioned steps always render normally, so history stays visible and
    // editable even when a prerequisite is later un-set.
    // The implementation decision writes client_tax_plans.implementation_decision;
    // legacy plans carry the column with no progress row, and must not read as locked.
    const alreadyDone = taxSpecialistId
      ? !!localProgress[key]?.status
      : isTaskStatused(task) || (task.status_options === 'tax_implement_decision' && !!livePlan?.implementation_decision)
    // A skipped step renders inert on EVERY surface — admin, member (readOnly)
    // and planner alike — so the history reads the same to everyone. Ahead of the
    // lock gate: skipped outranks locked, and skip is final so no hint applies.
    // The booking step is the exception to `alreadyDone`: the skip makes it read
    // done (that is what greens Tax 2), but done-ness sourced from the skip must
    // still render as the inert skip row, never as live Send/Decline buttons. A
    // plan carrying a real progress answer keeps its normal rendering — booked is
    // impossible alongside a skip (the backend refuses it), declined is not.
    const roiSkipRow = roiSkipped && isRoiSkipSetTask(task) && (
      task.status_options === 'tax_3_decision' ? !localProgress[task.id]?.status : !alreadyDone
    )
    if (roiSkipRow) {
      const isRoiBookingStep = task.status_options === 'tax_3_decision'
      // The route is named on the chip: the two orderings look identical on this
      // row otherwise, and which one a plan took decides what everybody downstream
      // is waiting for.
      const skipChip = isRoiBookingStep
        ? (roiSkipMeetingFirst ? 'TPOM skipped — meeting first' : 'TPOM skipped — retainer first')
        : 'Skipped'
      return (
        <div key={key} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '7px 0', borderBottom: '1px solid var(--vfo-border-soft)' }}>
          <StepDot done={!!(isRoiBookingStep)} color={'#1b9254'} />
          <span className="vfo-stepname" style={{ fontSize: '13px', color: 'var(--vfo-muted)', flex: 1, minWidth: '200px' }}>{stepName(task, phase)}</span>
          <StepRight date={<StepDate value={isRoiBookingStep ? livePlan.roi_meeting_skipped_at : ''} readOnly />}>
            <span className="vfo-stepchips" style={{ display: 'flex', alignItems: 'center', gap: '6px', flex: '0 1 auto', minWidth: '150px', justifyContent: 'flex-end', textAlign: 'right' }}>
              <span style={answerStyle(isRoiBookingStep ? '#1b9254' : 'var(--vfo-muted)')}>{skipChip}</span>
            </span>
          </StepRight>
        </div>
      )
    }
    // Skipped meeting confirmation (2026-12-24): the Tax 2 skip row exactly.
    if (isHlmSkipped(task)) {
      return (
        <div key={key} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '7px 0', borderBottom: '1px solid var(--vfo-border-soft)' }}>
          <StepDot done={false} />
          <span className="vfo-stepname" style={{ fontSize: '13px', color: 'var(--vfo-muted)', flex: 1, minWidth: '200px' }}>{stepName(task, phase)}</span>
          <StepRight date={<StepDate value="" readOnly />}>
            <span className="vfo-stepchips" style={{ display: 'flex', alignItems: 'center', gap: '6px', flex: '0 1 auto', minWidth: '150px', justifyContent: 'flex-end', textAlign: 'right' }}>
              <span style={answerStyle('var(--vfo-muted)')}>Skipped</span>
            </span>
          </StepRight>
        </div>
      )
    }
    // The narrow residue of the old legacy exclusion (see isAmendNotApplicable):
    // a LEGACY plan whose amendment window has already closed — the downstream
    // decision is recorded — and which never answered the step. Legacy plans
    // still inside the window get the live card like everybody else; this row
    // exists so the ~22 production plans already past Client decision 1 are not
    // left with a permanently unanswerable step dragging their phase pill.
    // Renders inert on EVERY surface, with the same exclusion from the counts
    // the ROI-skip rows above get. Ahead of the lock gate for the same reason:
    // not-applicable outranks locked, and no prerequisite can reopen a closed
    // window.
    if (isAmendNotApplicable(task)) {
      return (
        <div key={key} title="The client decision for this stage has already been recorded, so the fee can no longer be amended." style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '7px 0', borderBottom: '1px solid var(--vfo-border-soft)' }}>
          <StepDot done={false} />
          <span className="vfo-stepname" style={{ fontSize: '13px', color: 'var(--vfo-muted)', flex: 1, minWidth: '200px' }}>{stepName(task, phase)}</span>
          <StepRight date={<StepDate value="" readOnly />}>
            <span className="vfo-stepchips" style={{ display: 'flex', alignItems: 'center', gap: '6px', flex: '0 1 auto', minWidth: '150px', justifyContent: 'flex-end', textAlign: 'right' }}>
              <span style={neutralAnswer}>Not applicable</span>
            </span>
          </StepRight>
        </div>
      )
    }
    // The prerequisite gate is an admin's and, on Direct, EVERY row's — the
    // member's own steps and the tax-planning-team steps alike, so the whole
    // plan reads with one vocabulary instead of team rows saying "Not started"
    // beside gated rows saying why they cannot run yet. A team step whose
    // prerequisites are met still falls through to its inert lock wrapper below.
    // The classic member view (readOnly without directMode) stays exempt.
    const spec = specOf(taxSpecialistId)
    const directEditable = directMode && isDirectEditable(task, phase, spec)
    if ((!readOnly || directMode) && !alreadyDone) {
      const gate = stepGate(task, phase)
      if (gate?.locked) {
        return (
          <div key={key} title={gate.hint} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '7px 0', borderBottom: '1px solid var(--vfo-border-soft)' }}>
            <StepDot done={false} />
            <span className="vfo-stepname" style={{ fontSize: '13px', color: 'var(--vfo-ink)', flex: 1, minWidth: '200px' }}>{stepName(task, phase, spec)}</span>
            <StepRight date={<StepDate value="" readOnly />}>
              <span className="vfo-stepchips" style={{ display: 'flex', alignItems: 'center', gap: '6px', flex: '0 1 auto', minWidth: '150px', justifyContent: 'flex-end', textAlign: 'right' }}>
                <LockedIcon />
                <span style={lockedHintStyle}>{gate.hint}</span>
              </span>
            </StepRight>
          </div>
        )
      }
    }
    const node = renderTaskInner(task, phase, taxSpecialistId)
    if (!node) return node
    // DIRECT: a step the member does not run renders its normal (read-only) row
    // made inert exactly like the planner lock (#263). The tooltip names the
    // step's OWNER — "Handled by the Tax Planning Team" was false on the VFO
    // Services steps (Deposit Paid is stamped by the intake). Ahead of the
    // planner wrapper: the two modes never overlap.
    if (directMode && !directEditable) {
      return (
        <div key={key} title={lockHintFor(stepOwner(task, phase, isDirectPlanView, spec))} style={{ cursor: 'not-allowed' }}>
          <div style={{ pointerEvents: 'none' }}>{node}</div>
        </div>
      )
    }
    if (!plannerMode || isPlannerEditable(task, phase, isDirectPlanView, spec)) return node
    return (
      <div key={key} title={lockHintFor(stepOwner(task, phase, isDirectPlanView, spec))} style={{ cursor: 'not-allowed' }}>
        <div style={{ pointerEvents: 'none' }}>{node}</div>
      </div>
    )
  }

  function renderTaskInner(task, phase, taxSpecialistId = null) {
    const key = taxSpecialistId ? `${task.id}_${taxSpecialistId}` : task.id
    const p = localProgress[key] || {}
    const isDone = !!p.status
    const statusColor = statusColors[p.status] || 'var(--vfo-muted)'
    // The member surface's CONTROL gate. readOnly alone is what it was; on a
    // Direct plan the member's own steps are not locked. `readOnly` itself is
    // left on every chip / card / notes gate below, which stay member-hidden
    // (the brief's item 7), and on the catch-all rows of the team steps.
    const spec = specOf(taxSpecialistId)
    const memberLocked = readOnly && !(directMode && isDirectEditable(task, phase, spec))

    if (isAmendStepTask(task)) {
      return (
        <AmendFeeStep
          key={key}
          task={task}
          plan={livePlan}
          stage={amendStage(task)}
          status={p.status || ''}
          completedDate={p.completed_date || ''}
          readOnly={memberLocked}
          mirror={mirror}
          onAnswer={(st) => saveTask(task.id, st)}
          act={act}
          nameChip={<OwnerChip owner={stepOwner(task, phase, isDirectPlanView)} label={ownerLabel(stepOwner(task, phase, isDirectPlanView), task, phase)} />}
        />
      )
    }

    if (task.status_options === 'assess_form' || task.name === 'Assess tax planning opportunities (and enter presentation details)') {
      const green = '#1b9254'
      const submitted = !!livePlan?.assess_form_submitted_at
      const expandKey = `assessform_${task.id}`

      if (readOnly) {
        return (
          <div key={key} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '7px 0', borderBottom: '1px solid var(--vfo-border-soft)' }}>
            <StepDot done={!!(submitted)} color={green} />
            <span className="vfo-stepname" style={{ fontSize: '13px', color: submitted ? 'var(--vfo-muted)' : 'var(--vfo-ink)', flex: 1, minWidth: '200px' }}>{stepName(task, phase)}</span>
            {submitted
              ? <span style={answerStyle(green)}>Submitted</span>
              : null}
            <StepDate value={submitted ? livePlan.assess_form_submitted_at : ''} readOnly />
          </div>
        )
      }

      if (submitted) {
        const isShown = expanded[expandKey]
        const editKey = `assessedit_${task.id}`
        const isEditing = !!expanded[editKey]
        return (
          <div key={key} style={{ borderBottom: '1px solid var(--vfo-border-soft)', padding: '7px 0' }}>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', }} onClick={() => setExpanded(prev => ({ ...prev, [expandKey]: !prev[expandKey] }))}>
              <StepDot done color={green} />
              <span className="vfo-stepname" style={{ fontSize: '13px', color: 'var(--vfo-muted)', flex: 1, minWidth: '200px' }}>{stepName(task, phase)}</span>
              <StepRight date={<StepDate value={livePlan.assess_form_submitted_at} readOnly />}>
                <span style={answerStyle(green)}>Submitted</span>
                {!isEditing && (
                  <button onClick={e => { e.stopPropagation(); setExpanded(prev => ({ ...prev, [expandKey]: true, [editKey]: true })) }} style={btnStep}>Edit</button>
                )}
              </StepRight>
              <StepChevron open={isShown} />
            </div>
            {isShown && (
              <AssessTaxForm
                key={isEditing ? 'edit' : 'view'}
                task={task}
                plan={livePlan}
                saveTask={saveTask}
                existingData={livePlan?.assess_form || {}}
                editing={isEditing}
                existingCompletedDate={localProgress[task.id]?.completed_date || null}
                onCancel={() => setExpanded(prev => ({ ...prev, [editKey]: false }))}
                onSubmitted={() => { setExpanded(prev => ({ ...prev, [editKey]: false })); refreshLivePlan() }}
              />
            )}
          </div>
        )
      }

      // A vault drop is a HAND-OFF, not a completion: the groups that deliver a Tax
      // Assessment PDF (backend constants/vault-assess-groups.ts) still need an
      // admin to key its numbers into this form, which is what completes the step
      // for every group alike. So this is a source-document note, not a done-state.
      const vaultDropAt = livePlan?.assess_vault_uploaded_at
      const vaultDropBy = String(livePlan?.assess_vault_uploaded_by || '').trim()

      const formOpen = expanded[expandKey]
      return (
        <div key={key} style={{ borderBottom: '1px solid var(--vfo-border-soft)', padding: '7px 0' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <StepDot done={false} />
            <span className="vfo-stepname" style={{ fontSize: '13px', color: 'var(--vfo-ink)', flex: 1, minWidth: '200px' }}>{stepName(task, phase)}</span>
            <StepRight date={<StepDate value="" readOnly />}>
              <button onClick={() => setExpanded(prev => ({ ...prev, [expandKey]: !prev[expandKey] }))} style={stepChoice}>Enter Details</button>
            </StepRight>
          </div>
          {vaultDropAt && (
            <div style={{ fontSize: '11px', color: 'var(--vfo-muted)', marginTop: '4px', marginLeft: '18px' }}>
              Tax Assessment PDF in vault — uploaded by {vaultDropBy || 'the tax planner'} on {formatDate(vaultDropAt)}. Enter its information here.
            </div>
          )}
          {formOpen && (
            <AssessTaxForm
              task={task}
              plan={livePlan}
              saveTask={saveTask}
              onCancel={() => setExpanded(prev => ({ ...prev, [expandKey]: false }))}
              onSubmitted={() => refreshLivePlan()}
            />
          )}
        </div>
      )
    }

    if (task.status_options === 'tax_generate_presentation' || task.name === 'Generate and download presentation') {
      const green = '#1b9254'
      const deckUrl = livePlan?.generated_presentation_url || ''
      const generatedAt = livePlan?.generated_presentation_at
      const generated = !!deckUrl
      const locked = memberLocked || plannerMode
      const draft = declineDrafts[task.id] || {}
      const generating = !!draft.generating
      const genError = draft.genError || ''
      const setDraft = (patch) => setDeclineDrafts(d => ({ ...d, [task.id]: { ...(d[task.id] || {}), ...patch } }))

      // Readiness mirrors the backend's own guards so the button never fires a
      // call that can only come back as an error string. Same data source as the
      // Assess step above (livePlan.assess_form + its submitted stamp).
      const assess = livePlan?.assess_form
      const assessStamped = !!livePlan?.assess_form_submitted_at
      // The generator is strict new-shape-only: an old strategy-format row (or
      // one missing any of the four totals) has to be re-entered, so the gate
      // tests the shape rather than just the stamp.
      const assessTotal = (v) => v != null && v !== '' && Number.isFinite(Number(v))
      const assessNewShape = !!assess && assessTotal(assess.fee) && assessTotal(assess.taxes_without_plan) &&
        assessTotal(assess.taxes_with_plan) && assessTotal(assess.cash_outlay)
      // Year 2 carries THREE totals, never a fee.
      const assessSubmitted = assessStamped && assessNewShape
      // Year 2 is optional, but a PRESENT group with a hole in it 400s the
      // generator — the gate mirrors that so the button never fires a call that
      // can only come back as an error string.
      const assessY2 = assess?.year2
      const assessY2Broken = !!assessY2 && typeof assessY2 === 'object' && !Array.isArray(assessY2) &&
        !(assessTotal(assessY2.taxes_without_plan) &&
          assessTotal(assessY2.taxes_with_plan) && assessTotal(assessY2.cash_outlay))
      const blockedHint = !assessStamped
        ? 'Submit the tax planning opportunities form first'
        : !assessSubmitted
          ? 'Re-save the Assess form — it uses the old strategy format'
          : assessY2Broken
            ? 'Re-save the Assess form — the Year 2 totals are incomplete'
            : !riskProfileDone
              ? 'Set the Client risk profile step first'
              : ''
      const ready = !blockedHint

      const genBlue = btnState(stepChoice, generating)
      const genGreen = stepChoice
      const genPlain = btnState(btnStep, generating)

      // The Open button (labelled "Download" until 2026-09-25, renamed to match
      // the book-ends row; the bell title still says Download) is a plain
      // window.open, so this call is the only
      // signal the backend gets that the PF actually took the deck — it retires
      // their action-required "Download the ROI presentation for <client>" bell.
      // Strictly fire-and-forget: the window.open runs FIRST and synchronously
      // (so the popup blocker still sees a user gesture) and every failure here
      // is swallowed, because a bell must never cost the PF their download.
      // Generation deliberately does not do this — building the deck is not the
      // same as taking it, and is often done by someone else entirely.
      function markPresentationDownloaded() {
        try {
          const p = callApi(act('tax_presentation_downloaded'), { tax_plan_id: livePlan.id })
          if (p && typeof p.catch === 'function') p.catch(() => {})
        } catch { /* ignore — the download already happened */ }
      }

      // Builds the deck server-side and uploads it to Google Drive — 30-60s is
      // normal (api.js gives this action a 90s budget and never auto-retries it).
      async function generatePresentation() {
        setDraft({ generating: true, genError: '' })
        try {
          const res = await callApi(act('tax_generate_presentation'), { tax_plan_id: livePlan.id })
          if (res?.error) { setDraft({ generating: false, genError: res.error }); return }
          await refreshLivePlan()
          setDeclineDrafts(d => { const n = { ...d }; delete n[task.id]; return n })
        } catch (err) {
          console.error(err)
          setDraft({ generating: false, genError: err?.message || 'Generation failed' })
        }
      }

      return (
        <div key={key} style={{ borderBottom: '1px solid var(--vfo-border-soft)', padding: '7px 0' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <StepDot done={!!(generated)} color={green} />
            <span className="vfo-stepname" style={{ fontSize: '13px', color: generated ? 'var(--vfo-muted)' : 'var(--vfo-ink)', flex: 1, minWidth: '200px' }}>{stepName(task, phase)}</span>
            <StepRight date={<StepDate value={generatedAt ? generatedAt : ''} readOnly />}>
              {generated ? (
                <>
                  <span style={answerStyle(green)}>Generated — {formatDate(generatedAt)}</span>
                  {!locked && (
                    <>
                      <button onClick={() => { window.open(deckUrl, '_blank', 'noopener'); markPresentationDownloaded() }} style={genGreen} title="Opens the generated deck in Google Slides.">Open</button>
                      <button disabled={generating} onClick={generatePresentation} style={genPlain} title="Builds a fresh deck from the current figures and replaces the link above.">{generating ? 'Generating…' : 'Regenerate'}</button>
                    </>
                  )}
                </>
              ) : memberLocked ? null : !ready ? (
                <span className="vfo-stepchips" style={{ display: 'flex', alignItems: 'center', gap: '6px', flex: '0 1 auto', minWidth: '150px', justifyContent: 'flex-end', textAlign: 'right' }}>
                  <LockedIcon />
                  <span style={lockedHintStyle}>{blockedHint}</span>
                </span>
              ) : plannerMode ? null : (
                <button disabled={generating} onClick={generatePresentation} style={genBlue} title="Builds the client ROI deck in Google Slides from the Assess form figures. Takes up to a minute.">{generating ? 'Generating…' : 'Generate presentation'}</button>
              )}
            </StepRight>
          </div>
          {genError && !locked && (
            <div style={{ color: '#e74c3c', fontWeight: 500, fontSize: '12px', marginTop: '6px', marginLeft: '18px' }}>{genError}</div>
          )}
        </div>
      )
    }

    if (task.name === 'Client tax planning decision' && task.status_options === 'enter_details') {
      const enterPhase = phases.find(p => p.name === 'Tax 3 - ROI Meeting')
      const isInTax3 = enterPhase?.program_client_tasks?.some(pt => pt.id === task.id)
      if (isInTax3) {
        if (memberLocked && isDone) {
          const lockedRaw = p.status.replace('Completed - ', '')
          const decisionLabel = lockedRaw === 'Rapid' ? 'Rapid Route email sent' : lockedRaw
          const decisionColor = lockedRaw === 'Yes' || lockedRaw === 'Rapid' ? '#1b9254' : lockedRaw === 'No' ? '#e74c3c' : '#e06717'
          return (
            <div key={key} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '7px 0', borderBottom: '1px solid var(--vfo-border-soft)' }}>
              <StepDot done color={decisionColor} />
              <span className="vfo-stepname" style={{ fontSize: '13px', color: 'var(--vfo-muted)', flex: 1, minWidth: '200px' }}>{stepName(task, phase)}</span>
              <span style={answerStyle(decisionColor)}>{decisionLabel}</span>
              <StepDate value={p.completed_date ? p.completed_date : ''} readOnly />
            </div>
          )
        }
        if (memberLocked && !isDone) {
          return (
            <div key={key} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '7px 0', borderBottom: '1px solid var(--vfo-border-soft)' }}>
              <StepDot done={false} />
              <span className="vfo-stepname" style={{ fontSize: '13px', color: 'var(--vfo-ink)', flex: 1, minWidth: '200px' }}>{stepName(task, phase)}</span>
              <StepDate value="" readOnly />
            </div>
          )
        }
        const decisionRaw = isDone ? p.status.replace('Completed - ', '') : ''
        const decisionLabel = decisionRaw === 'Rapid' ? 'Rapid Route email sent' : decisionRaw
        const decisionColor = decisionRaw === 'Yes' || decisionRaw === 'Rapid' ? '#1b9254' : decisionRaw === 'No' ? '#e74c3c' : decisionRaw === 'Undecided' ? '#e06717' : 'var(--vfo-muted)'
        const decisionEmailTemplates = rapidPlan
          ? [{ name: 'TAX_decision_rapid', when: 'The Rapid Route email — video, agreement PDF, Yes / I have questions / No' }, { name: 'TAX_rapid_question_reply', when: 'Your reply to the client\'s question — the buttons again' }, { name: 'TAX_decision_reminder|rapid', when: 'Automatic reminder if the client does not answer (2 business days, paused while a question is open)' }, { name: 'TAX_agreementsent|Yes|skipped', when: 'If the client clicks Yes — sent automatically' }, { name: 'TAX_agreement_resent', when: 'If the agreement is re-sent (expired, declined or withdrawn)' }]
          : [{ name: 'TAX_agreementsent|Yes', when: 'If Yes — congratulations + agreement signing link' }, { name: 'TAX_agreement_resent', when: 'If the agreement is re-sent (expired, declined or withdrawn)' }, { name: 'TAX_decision_undecided', when: 'If Undecided — options email to the client (Continue / Stop / I have questions)' }, { name: 'TAX_decision_question_reply', when: 'Your reply to the client\'s question — the buttons again' }, { name: 'TAX_decision_decline', when: 'If Decline' }, { name: 'TAX_decision_reminder', when: 'Automatic reminder if the Undecided email gets no response (2 business days, paused while a question is open)' }]
        let formData = null
        if (isDone) { try { formData = JSON.parse(p.notes || '{}') } catch(e) { formData = {} } }
        const formExpandKey = `taxform_${task.id}`
        const isFormShown = isDone ? expanded[formExpandKey] : true
        // The client risk profile answer, pre-selected on the form (2026-12-01).
        const riskProfileAnswer = riskProfileTask ? String(localProgress[riskProfileTask.id]?.status || '') : ''
        // Edit pricing (2026-12-01): a priced Undecided / Rapid email is out and the
        // client has not answered. Mirrors tax_undecided_pricing_edit's refusals;
        // its owner is VFO Services on classic, the planner on Direct.
        const canEditPricing = isDone && (decisionRaw === 'Undecided' || decisionRaw === 'Rapid')
          && livePlan?.tax_decision_email_sent === 'Yes' && !livePlan?.tax_final_decision
          && livePlan?.agreement_sent !== 'Yes' && (rapidPlan || livePlan?.undecided_quote != null)
          && !readOnly && !memberLocked && !stepsLocked && !(plannerMode && !directPlan)
        const editingPricing = canEditPricing && editingUndecidedPricing
        return (
          <div key={key} style={{ borderBottom: '1px solid var(--vfo-border-soft)', padding: '7px 0' }}>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: '10px', cursor: isDone ? 'pointer' : 'default', }} onClick={() => isDone && setExpanded(prev => ({ ...prev, [formExpandKey]: !prev[formExpandKey] }))}>
              <StepDot done={!!(isDone)} color={decisionColor} />
              <span className="vfo-stepname" style={{ fontSize: '13px', color: isDone ? 'var(--vfo-muted)' : 'var(--vfo-ink)', flex: 1, minWidth: '200px' }}>{stepName(task, phase)}{!(readOnly || plannerMode) && <span style={{ marginLeft: '8px' }}><StepEmailsChip pipeline="TAX" title={planTaskLabel(task)} templates={decisionEmailTemplates} context={emailCtx} /></span>}</span>
              <StepRight date={isDone && !readOnly ? <StepDate value={p.completed_date || ''} readOnly /> : <StepDate value={isDone && p.completed_date ? p.completed_date : ''} readOnly />}>
                {isDone && <span style={answerStyle(decisionColor)}>{decisionLabel}</span>}
              </StepRight>
              {isDone && <StepChevron open={isFormShown} />}
            </div>
            {(canEditPricing || livePlan?.undecided_edited_at) && isDone && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', margin: '6px 0 2px 18px' }}>
                {livePlan?.undecided_edited_at && (
                  <span style={{ fontSize: '11.5px', color: 'var(--vfo-muted)' }}>Pricing edited {formatDate(livePlan.undecided_edited_at)}. The agreement email will list what changed.</span>
                )}
                {canEditPricing && !editingPricing && (
                  <>
                    <button onClick={() => { setEditingUndecidedPricing(true); setExpanded(prev => ({ ...prev, [formExpandKey]: true })) }} style={btnStep}>Edit pricing</button>
                    <span style={{ fontSize: '11.5px', color: 'var(--vfo-muted)' }}>Nothing is sent now. If the client clicks Yes, the agreement uses the new pricing and its email lists what changed.</span>
                  </>
                )}
              </div>
            )}
            {(isFormShown || editingPricing) && (
              <TaxDecisionForm
                key={editingPricing ? 'edit' : 'view'}
                task={task}
                plan={livePlan}
                saveTask={saveTask}
                taxSpecialistId={taxSpecialistId}
                existingData={formData}
                memberCategory={client?.member_category}
                memberType={client?.member_type}
                programType={plan.program_id === 4 ? 'tax' : 'holistic'}
                memberNumber={client?.member_number}
                act={act}
                rapid={rapidPlan && !isDone}
                editMode={editingPricing}
                completedDate={p?.completed_date || null}
                onCancel={() => setEditingUndecidedPricing(false)}
                defaultRiskMindset={riskProfileAnswer.includes('Risk') ? riskProfileAnswer : ''}
                onSubmitted={(status, data) => {
                  setLocalProgress(prev => ({ ...prev, [key]: { ...prev[key], task_id: task.id, status, completed_date: editingPricing ? (p?.completed_date || null) : new Date().toISOString().split('T')[0], notes: JSON.stringify(data) } }))
                  setEditingUndecidedPricing(false)
                  refreshLivePlan()
                }}
              />
            )}
          </div>
        )
      }
    }

    if (task.name === 'AI PC Admin' && phase?.name === 'Tax 3 - ROI Meeting') {
      const enterDetailsTask = allTasks.find(t => t.name === 'Client tax planning decision')
      const enterDetailsStatus = enterDetailsTask ? (localProgress[enterDetailsTask.id]?.status || '') : ''
      if (!enterDetailsStatus || !enterDetailsStatus.startsWith('Completed')) return (
        <div key={key} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '7px 0', borderBottom: '1px solid var(--vfo-border-soft)' }}>
          <StepDot done={false} />
          <span className="vfo-stepname" style={{ fontSize: '13px', color: 'var(--vfo-ink)', flex: 1, minWidth: '200px' }}>{stepName(task, phase)}</span>
          {memberLocked ? null : (
            <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <LockedIcon />
              <span style={lockedHintStyle}>Starts automatically after the "{rapidPlan ? RAPID_STEP_LABELS.enter_details : 'Client tax planning decision'}" step</span>
            </span>
          )}
          <StepDate value="" readOnly />
        </div>
      )
      // Cascade is done when invoice/receipt sent (Yes path) OR decline state
      const aipcDone = tax3AipcDone
      const decision = enterDetailsStatus.replace('Completed - ', '')
      let aiState = {}
      try { aiState = JSON.parse(localProgress[key]?.notes || '{}') } catch(e) { aiState = {} }
      // `pending` = an ACH is in flight (retainer_status 'processing'); pass a
      // string to override the tag text (bank verification). Mirrors AutoRow in
      // AdvisorOnboarding.jsx — orange dot + orange tag instead of "Not completed".
      // `control`: a small button in the row's control slot, beside the date (Re-send email).
      const autoStep = (label, done, chip = null, at = null, pending = false, control = null) => (
        <SubStepRow done={done || !!pending} dotColor={!done && pending ? STEP_AMBER : undefined} name={<>{label}{chip && <span style={{ marginLeft: '8px' }}>{chip}</span>}</>} date={<StepDate value={done ? at : ''} readOnly />}>
          {!done && pending && <Tag color={STEP_AMBER}>{typeof pending === 'string' ? pending : 'Bank payment clearing'}</Tag>}
          {control}
        </SubStepRow>
      )
      const stallRows = (stall) => stallSteps(stall, (label, done, at) => autoStep(label, done, null, at))
      // Retainer ACH in flight: micro-deposits still being verified reads as
      // "bank verification"; otherwise the debit is simply clearing.
      // On a re-engaged plan these rows keep the FIRST payment (tax3Pay); the new
      // one shows under Client decision 1.
      const retainerPending = tax3Pay?.retainer_status === 'processing'
        ? (tax3Pay?.retainer_bank_verification_pending_at ? 'Pending — bank verification' : true)
        : false
      const sharedSteps = [
        { label: 'Engagement agreement created and sent for signing', done: !!livePlan?.boldsign_doc_id, at: livePlan?.agreement_sent_at, stall: 'signed', control: resendButton('tax_agreement'), resend: (readOnly || stepsLocked || (plannerMode && !directPlan)) ? null : <AgreementResend row={livePlan} sentField="agreement_sent" signedField="client_signed" statusAction="tax_agreement_status_load" statusBody={{ tax_plan_id: livePlan?.id }} sendAction="automation_TAX_sendagreement" sendBody={{ tax_plan_id: livePlan?.id }} onSent={refreshLivePlan} /> },
        { label: 'Engagement agreement signed',                       done: livePlan?.client_signed === 'Yes' },
        { label: 'Engagement agreement signed by CEO',                done: livePlan?.ceo_signed === 'Yes', chip: (readOnly || plannerMode) ? null : <StepEmailsChip pipeline="TAX" title="Engagement agreement signed by CEO" templates={[{ name: 'TAX_ceocountersign|Yes', when: 'Automatic — asks the CEO to countersign' }, { name: 'TAX_signing_reminder', when: 'Automatic reminder if unsigned (2 business days)' }]} context={emailCtx} /> },
        { label: 'Payment link sent (ACH or Card choice)',            done: !!livePlan?.checkout_token, at: tax3Pay?.payment_email_sent_at, stall: livePlan?.reengaged_at ? null : 'payment', control: resendButton('tax_payment_link'), chip: (readOnly || plannerMode) ? null : <StepEmailsChip pipeline="TAX" title="Payment link sent (ACH or Card choice)" templates={[{ name: 'TAX_paymentemail|Yes', when: 'Automatic — retainer payment link' }, { name: 'TAX_payment_reminder', when: 'Automatic reminder if unpaid (2 business days)' }]} context={emailCtx} /> },
        { label: 'Payment collected',                                 done: !retainerPending && (tax3Pay?.retainer_confirmation_status === 'Sent' || tax3Pay?.retainer_confirmation_status === CONFIRMATION_CARD_SKIP), pending: retainerPending, at: tax3Pay?.retainer_date, control: <>{resendButton('tax_check_instructions')}{!livePlan?.reengaged_at && resendButton('tax_payment_confirmation')}</>, chip: (readOnly || plannerMode) ? null : <StepEmailsChip pipeline="TAX" title="Payment collected" templates={[{ name: 'TAX_confirmationemail|card', when: 'No longer sent automatically — card gets the invoice/receipt instead' }, { name: 'TAX_confirmationemail|ach', when: 'If paid by bank transfer (ACH) — the only method that gets a confirmation' }, { name: 'TAX_confirmationemail|check', when: 'If paid by check' }, { name: 'TAX_paidbycheck|check', when: 'When admin records a check is on the way' }]} context={emailCtx} /> },
        { label: 'Invoice and receipt created and emailed to client', done: tax3Pay?.retainer_invoice_email_sent === true, at: tax3Pay?.retainer_invoice_email_sent_at, control: livePlan?.reengaged_at ? null : resendButton('tax_retainer_docs'), chip: (readOnly || plannerMode) ? null : <StepEmailsChip pipeline="TAX" title="Invoice and receipt created and emailed to client" templates={[{ name: 'TAX_invoicereceipt_email|retainer', when: 'Retainer invoice + receipt' }]} context={emailCtx} /> },
      ]
      const signingEmailSent = livePlan?.agreement_sent === 'Yes'
      // The client's Yes sends the agreement on its own on a Rapid plan and on an
      // Undecided email sent priced (2026-12-01); if that send failed, this row
      // sends it by hand (the action-required bell asks for exactly this).
      const agreementRetryRow = () => {
        const retryAgreement = async () => {
          if (rapidAgreementBusy) return
          setRapidAgreementBusy(true)
          try {
            await callApi(act('automation_TAX_sendagreement'), { tax_plan_id: plan.id })
            await refreshLivePlan()
          } catch (err) {
            alert('Send failed: ' + (err?.message || 'unknown error'))
          } finally { setRapidAgreementBusy(false) }
        }
        return (
          <div style={{ padding: '8px 0', borderBottom: '1px solid var(--vfo-border-soft)', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '12px', color: '#e06717' }}>The agreement did not go out automatically.</span>
            <button disabled={rapidAgreementBusy} onClick={retryAgreement}
              style={btnState(stepChoice, rapidAgreementBusy)}>
              {rapidAgreementBusy ? 'Sending…' : 'Send engagement agreement'}
            </button>
          </div>
        )
      }
      // Reflect client's final decision when Undecided path resolved
      const finalDecResolved = livePlan?.tax_final_decision
      const effectiveDecision = decision === 'Undecided' && finalDecResolved ? finalDecResolved : decision
      const decisionColor = effectiveDecision === 'Yes' ? '#1b9254' : effectiveDecision === 'No' ? '#e74c3c' : effectiveDecision === 'ExtraMeeting' ? '#0095ff' : '#e06717'
      const decisionLabel = effectiveDecision === 'Yes' ? (decision === 'Undecided' ? 'Undecided → Yes' : 'Yes — proceeding') : effectiveDecision === 'No' ? (decision === 'Undecided' ? 'Undecided → No' : 'No — declined') : effectiveDecision === 'ExtraMeeting' ? 'Undecided → Extra meeting' : 'Undecided — awaiting client'
      const clientResponse = aiState.client_response || ''
      const pfResponse = aiState.pf_response || ''
      // The client's "I have questions" thread — the Rapid Route email
      // (2026-09-25) and, since 2026-11-11, the Undecided email: every question
      // with its reply, and the reply box under the open one.
      const decisionQuestions = Array.isArray(livePlan?.rapid_questions) ? livePlan.rapid_questions : []
      const openDecisionQ = livePlan?.rapid_question_open_at && decisionQuestions.length ? decisionQuestions[decisionQuestions.length - 1] : null
      const questionThread = () => {
        const canAct = !memberLocked && !readOnly
        const replyResend = resendButton('tax_question_reply')
        const qaBox = { margin: '6px 0 8px 14px', padding: '10px 12px', borderRadius: '8px', background: 'var(--vfo-card)', border: '1px solid var(--vfo-border-chip)' }
        const qaLabel = { fontSize: '10px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--vfo-muted)', marginBottom: '4px' }
        const sendReply = async () => {
          const text = rapidReply.trim()
          if (!text || rapidReplyBusy) return
          if (!window.confirm('Send this reply?\n\nThe client (or the member, if the member is paying) receives your answer with the decision buttons again.')) return
          setRapidReplyBusy(true)
          try {
            await callApi('tax_rapid_question_reply', { tax_plan_id: plan.id, reply: text })
            setRapidReply('')
            await refreshLivePlan()
          } catch (err) {
            alert('Reply failed: ' + (err?.message || 'unknown error'))
          } finally { setRapidReplyBusy(false) }
        }
        return decisionQuestions.map((q, i) => (
          <div key={i} style={qaBox}>
            <div style={qaLabel}>Client question{q.asked_at ? ` · ${formatDate(q.asked_at)}` : ''}</div>
            <div style={{ fontSize: '12.5px', color: 'var(--vfo-ink)', whiteSpace: 'pre-wrap', lineHeight: 1.5, marginBottom: q.reply ? '8px' : 0 }}>{q.question}</div>
            {q.reply && (
              <>
                {i === decisionQuestions.length - 1 && replyResend
                  ? <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                      <div style={{ ...qaLabel, marginBottom: 0, flex: 1 }}>Reply sent{q.replied_at ? ` · ${formatDate(q.replied_at)}` : ''}</div>
                      {replyResend}
                    </div>
                  : <div style={qaLabel}>Reply sent{q.replied_at ? ` · ${formatDate(q.replied_at)}` : ''}</div>}
                <div style={{ fontSize: '12.5px', color: 'var(--vfo-ink)', whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>{q.reply}</div>
              </>
            )}
            {openDecisionQ === q && !q.reply && (canAct ? (
              <div style={{ marginTop: '8px' }}>
                <textarea
                  value={rapidReply}
                  onChange={e => setRapidReply(e.target.value)}
                  placeholder="Type your reply to the client…"
                  disabled={rapidReplyBusy}
                  style={{ width: '100%', minHeight: '90px', padding: '10px 12px', borderRadius: '6px', border: '1px solid var(--vfo-border-strong)', background: 'var(--vfo-input)', color: 'var(--vfo-ink)', fontFamily: 'Inter, sans-serif', fontSize: '13px', lineHeight: '1.55', boxSizing: 'border-box', resize: 'vertical' }}
                />
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '6px' }}>
                  <button disabled={rapidReplyBusy || !rapidReply.trim()} onClick={sendReply}
                    style={btnState(stepSend, rapidReplyBusy || !rapidReply.trim())}>
                    {rapidReplyBusy ? 'Sending…' : 'Send reply'}
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ fontSize: '11.5px', color: '#e06717', marginTop: '6px' }}>Awaiting a reply from the tax planning team</div>
            ))}
          </div>
        ))
      }

      function saveAiState(newState, status) {
        callApi('tax_save_task', { tax_plan_id: plan.id, task_id: task.id, status, notes: JSON.stringify(newState) })
        setLocalProgress(prev => ({ ...prev, [key]: { ...prev[key], task_id: task.id, status, notes: JSON.stringify(newState) } }))
      }

      const pricingFoldKey = `pricing_${task.id}`
      const pricingExpanded = !!expanded[pricingFoldKey]
      const pricingStep = (done) => {
        if (!done) return autoStep('Pricing submitted by admin', false)
        if (mirror) return autoStep('Pricing submitted by admin', true)
        return (
          <div style={{ borderBottom: '1px solid var(--vfo-border-soft)' }}>
            <SubStepRow last done name="Pricing submitted by admin" onClick={() => setExpanded(p => ({ ...p, [pricingFoldKey]: !pricingExpanded }))} open={pricingExpanded} onToggle={() => setExpanded(p => ({ ...p, [pricingFoldKey]: !pricingExpanded }))} />
            {pricingExpanded && (
              <div style={{ padding: '8px 12px 10px 16px', background: 'rgba(0,149,255,0.06)', border: '1px solid rgba(0,149,255,0.15)', borderRadius: '6px', margin: '4px 0 8px 14px' }}>
                <div style={{ fontSize: '10px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px', color: '#0095ff', marginBottom: '6px' }}>Entered values</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px 16px', fontSize: '12px' }}>
                  <span style={{ color: 'var(--vfo-muted)' }}>Retainer:</span><span style={{ color: 'var(--vfo-ink)' }}>${Number(livePlan?.retainer_amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
                  <span style={{ color: 'var(--vfo-muted)' }}>Implementation:</span><span style={{ color: 'var(--vfo-ink)' }}>${Number(livePlan?.implementation_amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
                  <span style={{ color: 'var(--vfo-muted)' }}>Total fee:</span><span style={{ color: 'var(--vfo-ink)' }}>${Number(livePlan?.total_fee || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
                  {livePlan?.split_type && (<><span style={{ color: 'var(--vfo-muted)' }}>Split:</span><span style={{ color: 'var(--vfo-ink)' }}>{livePlan.split_type}</span></>)}
                  {livePlan?.member_share && (<><span style={{ color: 'var(--vfo-muted)' }}>Member share:</span><span style={{ color: 'var(--vfo-ink)' }}>${Number(livePlan.member_share).toLocaleString('en-US', { minimumFractionDigits: 2 })}</span></>)}
                  {livePlan?.tax_planner_share && (<><span style={{ color: 'var(--vfo-muted)' }}>Tax Planner share:</span><span style={{ color: 'var(--vfo-ink)' }}>${Number(livePlan.tax_planner_share).toLocaleString('en-US', { minimumFractionDigits: 2 })}</span></>)}
                  {livePlan?.vfos_share && (<><span style={{ color: 'var(--vfo-muted)' }}>VFOS share:</span><span style={{ color: 'var(--vfo-ink)' }}>${Number(livePlan.vfos_share).toLocaleString('en-US', { minimumFractionDigits: 2 })}</span></>)}
                  {livePlan?.risk_mindset && (<><span style={{ color: 'var(--vfo-muted)' }}>Risk mindset:</span><span style={{ color: 'var(--vfo-ink)' }}>{livePlan.risk_mindset}</span></>)}
                  {livePlan?.presentation_link && (<><span style={{ color: 'var(--vfo-muted)' }}>Presentation:</span><span style={{ color: 'var(--vfo-ink)', wordBreak: 'break-all' }}>{livePlan.presentation_link}</span></>)}
                </div>
              </div>
            )}
          </div>
        )
      }

      return (
        <div key={key} style={{ padding: '7px 0', borderBottom: '1px solid var(--vfo-border-soft)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
            <StepDot done={!!(aipcDone)} color={'#1b9254'} />
            <span className="vfo-stepname" style={{ fontSize: '13px', color: 'var(--vfo-ink)', flex: 1, minWidth: '200px' }}>{stepName(task, phase)}</span>
          </div>
          <div style={{ marginLeft: isPhone ? 0 : '18px', padding: isPhone ? '8px 10px' : '8px 14px', background: 'var(--vfo-tint)', borderRadius: '8px', border: '1px solid var(--vfo-border-chip)' }}>
            {decision === 'No' && autoStep('Decline email sent to client', true, null, null, false, resendButton('tax_decline'))}
            {decision === 'Rapid' && (() => {
              // Rapid Route (2026-09-25): the Rapid email is the Undecided email
              // (tax_decision 'Undecided'), so the client's answer lands on
              // tax_final_decision exactly as there — but the pricing was entered
              // with the send, a Yes sends the agreement on its own, and "I have
              // questions" is answered HERE (no email to the PF, Jake's call).
              const finalDec = livePlan?.tax_final_decision
              const openQ = openDecisionQ
              const canAct = !memberLocked && !readOnly
              return (
                <>
                  {autoStep('Rapid Route email sent (video + agreement PDF)', livePlan?.tax_decision_email_sent === 'Yes', null, livePlan?.tax_decision_email_sent_at, false, resendButton('tax_decision_rapid'))}
                  {livePlan?.rapid_video_link && (
                    <div style={{ fontSize: '11px', color: 'var(--vfo-muted)', padding: '4px 0 4px 14px', wordBreak: 'break-all' }}>
                      Video: <a href={livePlan.rapid_video_link} target="_blank" rel="noopener noreferrer" style={{ color: '#0095ff' }}>{livePlan.rapid_video_link}</a>
                    </div>
                  )}
                  {stallRows('tax_decision')}
                  {questionThread()}
                  {!finalDec && !openQ && autoStep('Waiting for client to respond via email', false)}

                  {finalDec === 'Yes' && (
                    <>
                      {autoStep('Client confirmed — Yes (agreement sent automatically)', true, null, livePlan?.tax_final_decision_at)}
                      {!signingEmailSent && canAct && agreementRetryRow()}
                      {autoStep('Signing link and next steps email sent', signingEmailSent, null, livePlan?.agreement_sent_at)}
                      {sharedSteps.map((s, i) => <div key={i}>{autoStep(s.label, s.done, s.chip, s.at, s.pending, s.control)}{s.stall && stallRows(s.stall)}{s.resend}</div>)}
                    </>
                  )}
                  {finalDec === 'No' && (
                    <>
                      {autoStep('Client confirmed — Stop', true, null, livePlan?.tax_final_decision_at)}
                      {autoStep('Decline email sent to client', true, null, null, false, resendButton('tax_decline'))}
                    </>
                  )}
                </>
              )
            })()}
            {decision === 'Yes' && (
              <>
                {autoStep('Signing link and next steps email sent', signingEmailSent, null, livePlan?.agreement_sent_at)}
                {sharedSteps.map((s, i) => <div key={i}>{autoStep(s.label, s.done, s.chip, s.at, s.pending, s.control)}{s.stall && stallRows(s.stall)}{s.resend}</div>)}
              </>
            )}
            {decision === 'Undecided' && (() => {
              const finalDec = livePlan?.tax_final_decision
              const hasPricing = !!livePlan?.retainer_amount
              const viaExtra = !!livePlan?.tax_via_extra_meeting
              // Priced with the email (2026-12-01): the client's Yes sent the
              // agreement on its own, as on the Rapid Route. An email sent before
              // then has no quote and keeps the pricing form.
              const pricedAtSend = livePlan?.undecided_quote != null
              return (
                <>
                  {autoStep('Decision email sent with agreement PDF', livePlan?.tax_decision_email_sent === 'Yes', null, livePlan?.tax_decision_email_sent_at, false, resendButton('tax_decision_undecided'))}
                  {stallRows('tax_decision')}
                  {questionThread()}
                  {!finalDec && !openDecisionQ && autoStep('Waiting for client to respond via email', false)}

                  {finalDec === 'Yes' && !viaExtra && (
                    <>
                      {autoStep(pricedAtSend ? 'Client confirmed — Yes (agreement sent automatically)' : 'Client confirmed — Yes', true, null, livePlan?.tax_final_decision_at)}
                      {pricedAtSend && !signingEmailSent && !memberLocked && !readOnly && agreementRetryRow()}
                      {!pricedAtSend && !hasPricing && !memberLocked && (
                        <TaxPricingForm
                          submitLabel="Submit Pricing & Send Agreement"
                          plan={livePlan}
                          memberCategory={client?.member_category}
                          memberType={client?.member_type}
                          programType={plan.program_id === 4 ? 'tax' : 'holistic'}
                          memberNumber={client?.member_number}
                          defaultRiskMindset={riskProfileTask && String(localProgress[riskProfileTask.id]?.status || '').includes('Risk') ? localProgress[riskProfileTask.id].status : ''}
                          onSubmit={async (data) => {
                            await callApi(act('automation_TAX_pricing'), { tax_plan_id: plan.id, form_data: data })
                            refreshLivePlan()
                          }}
                        />
                      )}
                      {!pricedAtSend && hasPricing && pricingStep(true)}
                      {autoStep('Signing link and next steps email sent', signingEmailSent, null, livePlan?.agreement_sent_at)}
                      {sharedSteps.map((s, i) => <div key={i}>{autoStep(s.label, s.done, s.chip, s.at, s.pending, s.control)}{s.stall && stallRows(s.stall)}{s.resend}</div>)}
                    </>
                  )}

                  {finalDec === 'No' && (
                    <>
                      {autoStep(viaExtra ? 'PF confirmed — No after extra meeting' : 'Client confirmed — Stop', true, null, viaExtra ? null : livePlan?.tax_final_decision_at)}
                      {autoStep('Decline email sent to client', true, null, null, false, resendButton('tax_decline'))}
                    </>
                  )}

                  {finalDec === 'ExtraMeeting' && (
                    <>
                      {autoStep('Client requested extra meeting', true, null, livePlan?.tax_final_decision_at)}
                      {autoStep('Extra meeting held', viaExtra)}
                      {!viaExtra && !extraMeetingPricingOpen && !memberLocked && (
                        <div style={{ padding: '10px 0', borderBottom: '1px solid var(--vfo-border-soft)' }}>
                          <div style={{ fontSize: '12px', color: 'var(--vfo-ink)', marginBottom: '8px' }}>PF outcome after extra meeting:</div>
                          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                            <button disabled={submittingExtraNo} onClick={() => setExtraMeetingPricingOpen(true)} style={btnState(stepChoice, submittingExtraNo)}>Yes — proceed with pricing</button>
                            <button disabled={submittingExtraNo} onClick={async () => {
                              setSubmittingExtraNo(true)
                              try {
                                await callApi(act('automation_TAX_extrameeting'), { tax_plan_id: plan.id, outcome: 'No' })
                                refreshLivePlan()
                              } catch (err) {
                                alert('Submit failed: ' + (err?.message || 'unknown'))
                              } finally { setSubmittingExtraNo(false) }
                            }} style={btnState(stepStop, submittingExtraNo)}>{submittingExtraNo ? 'Sending…' : 'No — decline'}</button>
                          </div>
                        </div>
                      )}
                      {!viaExtra && extraMeetingPricingOpen && (
                        <TaxPricingForm
                          submitLabel="Submit Pricing & Send Agreement"
                          plan={livePlan}
                          memberCategory={client?.member_category}
                          memberType={client?.member_type}
                          programType={plan.program_id === 4 ? 'tax' : 'holistic'}
                          memberNumber={client?.member_number}
                          defaultRiskMindset={riskProfileTask && String(localProgress[riskProfileTask.id]?.status || '').includes('Risk') ? localProgress[riskProfileTask.id].status : ''}
                          onCancel={() => setExtraMeetingPricingOpen(false)}
                          onSubmit={async (data) => {
                            await callApi(act('automation_TAX_extrameeting'), { tax_plan_id: plan.id, outcome: 'Yes', form_data: data })
                            setExtraMeetingPricingOpen(false)
                            refreshLivePlan()
                          }}
                        />
                      )}
                      {viaExtra && hasPricing && (
                        <>
                          {autoStep('PF confirmed — Yes with pricing', true)}
                          {pricingStep(true)}
                          {autoStep('Signing link and next steps email sent', signingEmailSent, null, livePlan?.agreement_sent_at)}
                          {sharedSteps.map((s, i) => <div key={i}>{autoStep(s.label, s.done, s.chip, s.at, s.pending, s.control)}{s.stall && stallRows(s.stall)}{s.resend}</div>)}
                        </>
                      )}
                    </>
                  )}
                </>
              )
            })()}
          </div>
        </div>
      )
    }

    if (task.name === 'Refund initial 50%' || task.name === 'Revenue share for initial 50%') return null

    if (task.status_options === 'tax_presentation_link') {
      const sentAt = livePlan?.presentation_email_sent_at
      const sendDate = livePlan?.presentation_send_date || ''
      const savedLink = livePlan?.member_presentation_link || ''
      const draft = declineDrafts[task.id] || {}
      const formOpen = !!draft.pOpen
      const sending = !!draft.sending
      const setDraft = (patch) => setDeclineDrafts(d => ({ ...d, [task.id]: { ...(d[task.id] || {}), ...patch } }))
      const tdInput = { padding: '4px 8px', borderRadius: '8px', border: '1px solid var(--vfo-border-strong)', background: 'var(--vfo-input)', color: 'var(--vfo-ink)', fontSize: '11px' }
      const tdGreen = btnState(stepChoice, sending)
      const tdCancel = btnStep
      const done = !!sentAt
      const scheduled = !done && !!sendDate
      const dotColor = done ? '#1b9254' : scheduled ? '#0095ff' : 'transparent'
      const dotBorder = done ? '#1b9254' : scheduled ? '#0095ff' : 'var(--vfo-border-mid)'
      return (
        <div key={key} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '7px 0', borderBottom: '1px solid var(--vfo-border-soft)', flexWrap: 'wrap' }}>
          <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: dotColor, flexShrink: 0, border: `1.5px solid ${dotBorder}` }} />
          <span className="vfo-stepname" style={{ fontSize: '13px', color: (done || scheduled) ? 'var(--vfo-muted)' : 'var(--vfo-ink)', flex: 1, minWidth: '200px' }}>{stepName(task, phase)}{!(readOnly || plannerMode) && <span style={{ marginLeft: '8px' }}><StepEmailsChip pipeline="TAX" title={taxDisplayName(task.name)} templates={[{ name: 'TAX_presentation_link', when: 'Send now sends it at once; Schedule email sends it automatically on the chosen date' }]} context={emailCtx} /></span>}</span>
          {done ? (
            <span style={answerStyle('#1b9254')}>Email sent — {formatDate(sendDate)}</span>
          ) : memberLocked ? (
            scheduled ? <span style={answerStyle('#0095ff')}>Scheduled — {formatDate(sendDate)}</span> : null
          ) : formOpen && draft.now ? (
            <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
              <input type="url" value={draft.link || ''} onChange={e => setDraft({ link: e.target.value })} placeholder="Paste the presentation link..." style={{ ...tdInput, minWidth: '220px' }} />
              <button disabled={sending || !draft.link} onClick={() => firePresentationSchedule(task.id, { link: draft.link, now: true })} style={btnState(stepSend, sending || !draft.link)}>{sending ? 'Sending...' : 'Send now'}</button>
              <button disabled={sending} onClick={() => setDeclineDrafts(d => { const next = { ...d }; delete next[task.id]; return next })} style={tdCancel}>Cancel</button>
            </div>
          ) : formOpen ? (
            <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
              <input type="url" value={draft.link || ''} onChange={e => setDraft({ link: e.target.value })} placeholder="Paste the presentation link..." style={{ ...tdInput, minWidth: '220px' }} />
              <input type="date" value={draft.date || ''} onChange={e => setDraft({ date: e.target.value })} style={tdInput} />
              <button disabled={sending || !draft.link || !draft.date} onClick={() => firePresentationSchedule(task.id, { link: draft.link, date: draft.date })} style={btnState(stepSend, sending || !draft.link || !draft.date)}>{sending ? 'Saving...' : 'Send email on selected date'}</button>
              <button disabled={sending} onClick={() => setDeclineDrafts(d => { const next = { ...d }; delete next[task.id]; return next })} style={tdCancel}>Cancel</button>
            </div>
          ) : scheduled ? (
            <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
              <span style={answerStyle('#0095ff')}>Scheduled — {formatDate(sendDate)}</span>
              <button disabled={sending} onClick={() => setDraft({ pOpen: true, now: true, link: savedLink })} style={tdGreen} title="Send the email to the member (Cc the assigned PF) right now instead of on the scheduled date.">Send now</button>
              <button disabled={sending} onClick={() => setDraft({ pOpen: true, now: false, link: savedLink, date: sendDate })} style={tdCancel}>Edit</button>
            </div>
          ) : (
            <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
              <button disabled={sending} onClick={() => setDraft({ pOpen: true, now: true, link: '' })} style={tdGreen} title="Paste the presentation link and send the email to the member (Cc the assigned PF) right now.">Send now</button>
              <button disabled={sending} onClick={() => setDraft({ pOpen: true, now: false, link: '', date: '' })} style={tdGreen} title="Paste the presentation link and choose the date to send it. A daily job sends the email to the member (Cc the assigned PF) that morning.">Schedule email</button>
            </div>
          )}
          {/* presentation_send_date is the SCHEDULED send day and can be in the
              FUTURE, so it never belongs in the completion column. Scheduling IS
              the human's work on this step — the later sweep send is the system's
              — so the date pins to presentation_scheduled_at and does not move when
              the email goes out. DELIBERATELY the inverse of overview-tax.ts, which
              prefers the sent stamp. sentAt is the fallback only for the plans
              scheduled before presentation_scheduled_at existed. */}
          <StepDate value={livePlan?.presentation_scheduled_at || sentAt} readOnly />
        </div>
      )
    }

    if (task.status_options === 'tax_returns_request') {
      const requestedAt = livePlan?.tax_returns_requested_at
      const receivedAt = livePlan?.tax_returns_received_at
      const draft = declineDrafts[task.id] || {}
      const sending = !!draft.sending
      const done = !!receivedAt
      const dotColor = done ? '#1b9254' : requestedAt ? '#0095ff' : 'transparent'
      const dotBorder = done ? '#1b9254' : requestedAt ? '#0095ff' : 'var(--vfo-border-mid)'
      const tdGreen = btnState(stepChoice, sending)
      const tdSecondary = btnState(stepChoice, sending)
      async function sendRequest() {
        setDeclineDrafts(d => ({ ...d, [task.id]: { ...(d[task.id] || {}), sending: true } }))
        try {
          const res = await callApi(act('automation_TAX_request_returns'), { tax_plan_id: plan.id })
          if (res?.error) { alert('Error: ' + res.error); setDeclineDrafts(d => ({ ...d, [task.id]: { ...(d[task.id] || {}), sending: false } })); return }
          await refreshLivePlan()
          setDeclineDrafts(d => { const n = { ...d }; delete n[task.id]; return n })
        } catch (err) {
          alert('Failed to send email: ' + (err?.message || 'unknown error'))
          setDeclineDrafts(d => ({ ...d, [task.id]: { ...(d[task.id] || {}), sending: false } }))
        }
      }
      async function markAlreadyHave() {
        setDeclineDrafts(d => ({ ...d, [task.id]: { ...(d[task.id] || {}), sending: true } }))
        try {
          const res = await callApi(act('automation_TAX_returns_already_have'), { tax_plan_id: plan.id })
          if (res?.error) { alert('Error: ' + res.error); setDeclineDrafts(d => ({ ...d, [task.id]: { ...(d[task.id] || {}), sending: false } })); return }
          await refreshLivePlan()
          setDeclineDrafts(d => { const n = { ...d }; delete n[task.id]; return n })
        } catch (err) {
          alert('Failed to mark tax returns as received: ' + (err?.message || 'unknown error'))
          setDeclineDrafts(d => ({ ...d, [task.id]: { ...(d[task.id] || {}), sending: false } }))
        }
      }
      const aiStep = (label, isGreen, at = null) => (
        <SubStepRow done={isGreen} name={label} date={<StepDate value={isGreen ? at : ''} readOnly />} />
      )
      return (
        <div key={key}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '7px 0', borderBottom: '1px solid var(--vfo-border-soft)', flexWrap: 'wrap' }}>
            <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: dotColor, flexShrink: 0, border: `1.5px solid ${dotBorder}` }} />
            <span className="vfo-stepname" style={{ fontSize: '13px', color: (done || requestedAt) ? 'var(--vfo-muted)' : 'var(--vfo-ink)', flex: 1, minWidth: '200px' }}>{stepName(task, phase)}{!(readOnly || plannerMode) && <span style={{ marginLeft: '8px' }}><StepEmailsChip pipeline="TAX" title={taxDisplayName(task.name)} templates={[{ name: (plan.program_id || 1) === 1 ? 'TAX_request_returns|holistic' : 'TAX_request_returns', when: 'Asks the client to upload tax returns via a secure link' }]} context={emailCtx} /></span>}</span>
            {done ? (
              <span style={answerStyle('#1b9254')}>{requestedAt ? `Returns received — ${formatDate(receivedAt)}` : 'Returns on file'}</span>
            ) : memberLocked ? (
              requestedAt ? <span style={answerStyle('#0095ff')}>Email sent — {formatDate(requestedAt)}</span> : null
            ) : (
              <>
                <button disabled={sending} onClick={sendRequest} style={tdGreen} title="Drafts a Gmail to the client with a secure link to upload their tax returns.">{sending ? 'Sending…' : (requestedAt ? 'Resend request email' : 'Send email to request tax returns')}</button>
                <button disabled={sending} onClick={markAlreadyHave} style={tdSecondary} title="Marks the tax returns as received without emailing the client.">Already have tax returns</button>
              </>
            )}
            {/* The step completes on RECEIPT, so received wins over requested;
                requested is the in-flight (blue) fallback. Same precedence as
                overview-tax.ts. */}
            <StepDate value={receivedAt || requestedAt} readOnly />
          </div>
          {requestedAt && (
            <div style={{ padding: '7px 0', borderBottom: '1px solid var(--vfo-border-soft)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
                <StepDot done={!!(done)} color={'#1b9254'} />
                <span className="vfo-stepname" style={{ fontSize: '13px', color: 'var(--vfo-ink)', flex: 1, minWidth: '200px', fontWeight: '600' }}>{AUTO_STEP_LABEL}</span>
              </div>
              <div style={{ marginLeft: isPhone ? 0 : '18px', padding: isPhone ? '8px 10px' : '8px 14px', background: 'var(--vfo-tint)', borderRadius: '8px', border: '1px solid var(--vfo-border-chip)' }}>
                {aiStep('Request email sent to client', !!requestedAt, requestedAt)}
                {aiStep('Tax returns received', !!receivedAt, receivedAt)}
              </div>
            </div>
          )}
        </div>
      )
    }

    if (task.status_options === 'tax_hlm_confirm') {
      const savedDate = livePlan?.tax4_meeting_date || ''
      const draft = declineDrafts[task.id] || {}
      const formOpen = !!draft.dateOpen
      const sending = !!draft.sending
      const setDraft = (patch) => setDeclineDrafts(d => ({ ...d, [task.id]: { ...(d[task.id] || {}), ...patch } }))
      const tdInput = { padding: '4px 8px', borderRadius: '8px', border: '1px solid var(--vfo-border-strong)', background: 'var(--vfo-input)', color: 'var(--vfo-ink)', fontSize: '11px' }
      const tdGreen = btnState(stepChoice, sending)
      const tdCancel = btnStep
      // Skip (2026-12-24, tax_skip_hlm_confirm): done without the email, like Skip on
      // the book-ends step. Sending stays available; once sent there is nothing to skip.
      const hlmSkippedAt = savedDate ? null : livePlan?.tax4_meeting_confirm_skipped_at
      const skippingHlm = !!draft.skipping
      async function skipHlm() {
        if (!window.confirm('Skip the detailed tax plan meeting confirmation email? No email is sent, and the step cannot be un-skipped.')) return
        setDraft({ skipping: true, skipError: '' })
        try {
          const res = await callApi('tax_skip_hlm_confirm', { tax_plan_id: livePlan.id })
          if (res?.error) { setDraft({ skipping: false, skipError: res.error }); return }
          await refreshLivePlan()
          setDeclineDrafts(d => { const n = { ...d }; delete n[task.id]; return n })
        } catch (err) {
          setDraft({ skipping: false, skipError: err?.message || 'Skip failed' })
        }
      }
      const confirmedLabel = savedDate
        ? `${savedDate}${livePlan?.tax4_meeting_time ? ' ' + livePlan.tax4_meeting_time : ''}${livePlan?.tax4_meeting_timezone ? ' ' + livePlan.tax4_meeting_timezone : ''}`
        : ''
      // Reschedule reopens this same form pre-filled. The confirm action overwrites
      // all four columns and re-arms the day-after decision reminder, so re-sending
      // with a new date is the whole move — no separate endpoint.
      const openDateForm = () => setDraft({
        dateOpen: true,
        date: savedDate,
        time: String(livePlan?.tax4_meeting_time || '').slice(0, 5),
        tz: livePlan?.tax4_meeting_timezone || 'ET',
      })
      return (
        <div key={key} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '7px 0', borderBottom: '1px solid var(--vfo-border-soft)' }}>
          <StepDot done={!!(savedDate || hlmSkippedAt)} color={'#1b9254'} />
          <span className="vfo-stepname" style={{ fontSize: '13px', color: (savedDate || hlmSkippedAt) ? 'var(--vfo-muted)' : 'var(--vfo-ink)', flex: 1, minWidth: '200px' }}>{stepName(task, phase)}{!(readOnly || plannerMode) && <span style={{ marginLeft: '8px' }}><StepEmailsChip pipeline="TAX" title={taxDisplayName(task.name)} templates={[{ name: 'TAX_highlevelmeeting_confirm|Yes', when: 'High-level meeting confirmation' }]} context={emailCtx} /></span>}{draft.skipError && <span style={{ display: 'block', color: '#e74c3c', fontWeight: 500, fontSize: '12px', marginTop: '4px' }}>{draft.skipError}</span>}</span>
          <StepRight date={<StepDate value={livePlan?.tax4_meeting_confirm_email_sent_at || hlmSkippedAt} readOnly />}>
            {savedDate && !formOpen ? (
              <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                <span style={answerStyle('#1b9254')}>Confirmation sent — {confirmedLabel}</span>
                {!memberLocked && <button disabled={sending} onClick={openDateForm} style={tdCancel} title="Pick a new date/time and re-send the same confirmation email.">Reschedule</button>}
                {resendButton('tax_detailed_meeting')}
              </div>
            ) : memberLocked ? null : formOpen ? (
              <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                <input type="date" value={draft.date || ''} onChange={e => setDraft({ date: e.target.value })} style={tdInput} />
                <input type="time" value={draft.time || ''} onChange={e => setDraft({ time: e.target.value })} style={tdInput} />
                <select value={draft.tz || 'ET'} onChange={e => setDraft({ tz: e.target.value })} style={{ ...tdInput, background: 'var(--vfo-card)' }}>
                  <option value="ET">Eastern (ET)</option>
                  <option value="CT">Central (CT)</option>
                  <option value="MT">Mountain (MT)</option>
                  <option value="PT">Pacific (PT)</option>
                  <option value="AKT">Alaska (AKT)</option>
                  <option value="HT">Hawaii (HT)</option>
                </select>
                <button disabled={sending || !draft.date} onClick={() => fireHlmConfirm(task.id, { date: draft.date, time: draft.time, tz: draft.tz || 'ET' })} style={btnState(stepSend, sending || !draft.date)}>{sending ? 'Sending...' : 'Send'}</button>
                <button disabled={sending} onClick={() => setDeclineDrafts(d => { const next = { ...d }; delete next[task.id]; return next })} style={tdCancel}>Cancel</button>
              </div>
            ) : (
              <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
              <button disabled={sending || skippingHlm} onClick={openDateForm} style={tdGreen} title={`Enter the detailed tax plan meeting date/time/timezone and send the confirmation email. The day after this date, the allocated Tax Planner gets an action-required reminder to complete ${roiSkipMeetingFirst ? 'the "Detailed tax plan presentation" step (Client decision 1 comes later, once the client has signed and paid).' : 'the "Detailed tax plan presentation" and "Client decision 1" steps.'}`}>Send email (with date)</button>
              {(
                <button disabled={sending || skippingHlm} onClick={skipHlm} style={btnState(btnStep, sending || skippingHlm)} title="Marks this step done without sending the confirmation email. You can still send it later.">{skippingHlm ? 'Skipping…' : 'Skip'}</button>
              )}
              </div>
            )}
            {/* Completion column = when the confirmation email went out, NOT the
                meeting it books (tax4_meeting_date is in the FUTURE). Mirrors
                overview-tax.ts's `at` for this step. Legacy plans dated through the
                retired automation_TAX_save_meeting_date carry no stamp — blank, as
                the backend already shows. */}
          </StepRight>
        </div>
      )
    }

    if (task.status_options === 'tax_implement_decision') {
      const implDecision = livePlan?.implementation_decision
      const decisionColor = implDecision === 'Proceed' ? '#1b9254' : implDecision === 'Not Implementing' ? '#e74c3c' : implDecision === 'Undecided' ? '#1b9254' : 'var(--vfo-muted)'
      // Once the client has answered the email, the row says what they chose (Jake, 2026-12-24).
      const implClient = livePlan?.implementation_final_decision
      const decisionLabel = implClient === 'Decline' ? 'Client declined'
        : implClient ? 'Client chose to proceed'
        : implDecision === 'Undecided' ? 'Email sent - awaiting client decision' : implDecision === 'Proceed' ? 'Proceed with Implementation' : implDecision || ''

      async function handleSend() {
        if (!confirm("Send the client the implementation decision email?\n\nThey'll get two buttons:\n  Yes - Proceed: the implementation fee is charged immediately to their saved payment method.\n  No - Do not proceed: the engagement closes, no charge.\n\nIf they don't respond, a reminder is sent after 2 business days and you're notified after 4 business days.")) return
        await saveTask(task.id, 'Undecided', new Date().toISOString().slice(0, 10))
        const res = await callApi('automation_TAX_implementdecision', { tax_plan_id: plan.id, decision: 'Undecided' })
        if (res?.error) alert(`Error: ${res.error}`)
        else if (res?.amended_invoice && res.amended_invoice.ok === false) alert(`The decision email was drafted, but the revised invoice was NOT: ${res.amended_invoice.error || 'unknown error'}`)
        await refreshLivePlan()
      }

      return (
        <div key={key} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '7px 0', borderBottom: '1px solid var(--vfo-border-soft)' }}>
          <StepDot done={!!(implDecision)} color={decisionColor} />
          <span className="vfo-stepname" style={{ fontSize: '13px', color: implDecision ? 'var(--vfo-muted)' : 'var(--vfo-ink)', flex: 1, minWidth: '200px' }}>{stepName(task, phase)}{!(readOnly || plannerMode) && <span style={{ marginLeft: '8px' }}><StepEmailsChip pipeline="TAX" title={taxDisplayName(task.name)} templates={[{ name: 'TAX_implementdecision|Undecided', when: 'Sent when you click "Send implementation decision email" — Proceed / Do not proceed buttons' }, { name: 'TAX_implementdecision|Not Implementing', when: 'Sent if the client clicks "No - Do not proceed"' }, { name: 'TAX_implementdecision|Reminder', when: 'Automatic reminder if no response (2 business days)' }]} context={emailCtx} /></span>}</span>
          <StepRight date={implDecision && p.status && !readOnly ? <StepDate value={p.completed_date || ''} readOnly /> : <StepDate value={implDecision && p.completed_date ? p.completed_date : ''} readOnly />}>
            {implDecision ? (
              <span style={answerStyle(decisionColor)}>{decisionLabel}</span>
            ) : readOnly ? (
              null
            ) : (
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                <button onClick={handleSend} style={stepChoice}>Send implementation decision email</button>
              </div>
            )}
          </StepRight>
        </div>
      )
    }

    if (task.name === 'AI PC Admin' && phase?.name === 'Tax 5 - Education & DD (Post Allocation)') {
      const implDecision = livePlan?.implementation_decision
      let implFinal = livePlan?.implementation_final_decision
      // Backwards compat: legacy 'Yes'/'No' values map to Proceed/Decline
      if (implFinal === 'Yes') implFinal = 'Proceed'
      if (implFinal === 'No') implFinal = 'Decline'
      const reminderSentAt = livePlan?.implementation_reminder_sent_at
      const emailSentFor = livePlan?.implementation_decision_email_sent
      const emailSentAt = livePlan?.implementation_decision_email_sent_at
      const chargeStatus = livePlan?.implementation_charge_status
      const recStatus = livePlan?.implementation_receipt_status
      // An amendment may leave implementation_amount at $0 (the retainer already
      // covers the whole fee). Mirrors the backend's `implAmt > 0` gate in
      // utils/tax-plan-steps.ts and implement-final-decision.ts's no-fee branch:
      // no charge, no receipt, no revenue share — so show one done row, not three
      // rows stuck on "Not completed" forever.
      const implFeeDue = livePlan?.implementation_amount === '—' || amendToCents(livePlan?.implementation_amount) > 0

      // No decision yet → waiting for admin
      if (!implDecision) {
        return (
          <div key={key} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '7px 0', borderBottom: '1px solid var(--vfo-border-soft)' }}>
            <StepDot done={false} />
            <span className="vfo-stepname" style={{ fontSize: '13px', color: 'var(--vfo-ink)', flex: 1, minWidth: '200px' }}>{stepName(task, phase)}</span>
            {memberLocked ? (
              <>
                <StepDate value="" readOnly />
              </>
            ) : (
              <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <LockedIcon />
                <span style={lockedHintStyle}>Starts automatically after the "Implementation decision" step</span>
              </span>
            )}
            {!memberLocked && <StepDate value="" readOnly />}
          </div>
        )
      }

      // Cascade done state for the bullet/pill
      const aipcDone = tax5bAipcDone

      // `pending` = the implementation ACH debit is in flight
      // (implementation_charge_status 'processing'). Mirrors AutoRow in
      // AdvisorOnboarding.jsx — orange dot + orange tag instead of "Not completed".
      const autoStep = (label, done, chip = null, at = null, pending = false, control = null) => (
        <SubStepRow done={done || !!pending} dotColor={!done && pending ? STEP_AMBER : undefined} name={<>{label}{chip && <span style={{ marginLeft: '8px' }}>{chip}</span>}</>} date={<StepDate value={done ? at : ''} readOnly />}>
          {!done && pending && <Tag color={STEP_AMBER}>{typeof pending === 'string' ? pending : 'Bank payment clearing'}</Tag>}
          {control}
        </SubStepRow>
      )
      const stallRows = (stall) => stallSteps(stall, (label, done, at) => autoStep(label, done, null, at))

      const chargeCascade = !implFeeDue ? (
        <>
          {autoStep('No implementation fee due — retainer covers the full fee', true, null, livePlan?.implementation_final_decision_at, false, resendButton('tax_implementation_proceeding'))}
        </>
      ) : (
        <>
          {autoStep('Implementation fee charged to saved payment method', chargeStatus === 'succeeded', (readOnly || plannerMode) ? null : <StepEmailsChip pipeline="TAX" title="Implementation fee auto-charged using saved payment method" templates={[{ name: 'TAX_implementdecision|Proceeding', when: 'Automatic — drafted when the client clicks Proceed on the implementation decision email' }, { name: 'TAX_invoicereceipt_email|implementation', when: 'Automatic — implementation invoice + receipt' }, { name: 'TAX_implementation_charge_failed', when: 'Automatic — if the implementation charge fails' }]} context={emailCtx} />, livePlan?.implementation_charge_date, chargeStatus === 'processing', <>{resendButton('tax_implementation_proceeding')}{resendButton('tax_implementation_confirmation')}</>)}
          {autoStep('Implementation fee receipt created and emailed to client', recStatus === 'Sent', null, livePlan?.implementation_receipt_email_sent_at, false, resendButton('tax_implementation_receipt'))}
          {!mirror && autoStep(livePlan?.implementation_rev_paid === IMPL_REV_NO_SHARE ? 'Implementation fee revenue share verified (no member share due — nothing to pay or email)' : 'Implementation fee revenue share verified, member paid, member emailed', implRevShareDone(livePlan), (readOnly || plannerMode) ? null : <StepEmailsChip pipeline="TAX" title="Implementation fee revenue share verified, member paid, member emailed" templates={[{ name: 'TAX_member_revshare|retainer', when: 'Automatic — member revenue-share notice (retainer)' }, { name: 'TAX_member_revshare|implementation', when: 'Automatic — member revenue-share notice (implementation)' }, { name: 'TAX_planner_revshare|retainer', when: 'Automatic — tax planner revenue-share notice (retainer)' }, { name: 'TAX_planner_revshare|implementation', when: 'Automatic — tax planner revenue-share notice (implementation)' }]} context={emailCtx} />, livePlan?.implementation_rev_email_sent_at || livePlan?.implementation_rev_completed_at)}
        </>
      )

      return (
        <div key={key} style={{ padding: '7px 0', borderBottom: '1px solid var(--vfo-border-soft)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
            <StepDot done={!!(aipcDone)} color={'#1b9254'} />
            <span className="vfo-stepname" style={{ fontSize: '13px', color: 'var(--vfo-ink)', flex: 1, minWidth: '200px' }}>{stepName(task, phase)}</span>
          </div>
          <div style={{ marginLeft: isPhone ? 0 : '18px', padding: isPhone ? '8px 10px' : '8px 14px', background: 'var(--vfo-tint)', borderRadius: '8px', border: '1px solid var(--vfo-border-chip)' }}>
            {implDecision === 'Not Implementing' && autoStep('Decline email sent to client', emailSentFor === 'Not Implementing', null, null, false, resendButton('tax_not_implementing'))}

            {implDecision === 'Proceed' && (
              <>
                {autoStep('Email sent to client with "Proceed now" + "Decline implementation" buttons', !!emailSentAt, null, emailSentAt, false, resendButton('tax_implementation_decision'))}
                {stallRows('implementation')}
                {!implFinal && !reminderSentAt && autoStep('Waiting for client to confirm (no auto-charge)', false)}
                {implFinal === 'Decline' && (
                  <>
                    {autoStep('Client clicked Decline', true, null, livePlan?.implementation_final_decision_at)}
                    {autoStep('Decline email sent to client', true, null, null, false, resendButton('tax_not_implementing'))}
                  </>
                )}
                {implFinal === 'Auto-Locked' && (
                  <>
                    {autoStep('Auto-locked (legacy 24h flow)', true)}
                    {chargeCascade}
                  </>
                )}
                {implFinal === 'Confirmed' && (
                  <>
                    {autoStep('Client confirmed Proceed (clicked "Proceed now")', true, null, livePlan?.implementation_final_decision_at)}
                    {chargeCascade}
                  </>
                )}
                {implFinal === 'Proceed' && chargeCascade}
              </>
            )}

            {implDecision === 'Undecided' && (
              <>
                {autoStep('Email sent to client with two decision buttons', !!emailSentAt, null, emailSentAt, false, resendButton('tax_implementation_decision'))}
                {stallRows('implementation')}
                {!implFinal && !reminderSentAt && autoStep('Waiting for client decision', false)}
                {implFinal === 'Proceed' && (
                  <>
                    {autoStep('Client clicked Yes (proceed)', true, null, livePlan?.implementation_final_decision_at)}
                    {chargeCascade}
                  </>
                )}
                {implFinal === 'Decline' && (
                  <>
                    {autoStep('Client clicked No (do not proceed)', true, null, livePlan?.implementation_final_decision_at)}
                    {autoStep('Decline email sent to client', true, null, null, false, resendButton('tax_not_implementing'))}
                  </>
                )}
              </>
            )}
          </div>
        </div>
      )
    }
    if (['Email to obtain information required sent', 'Information received', 'Information passed to VFO-L'].includes(task.name)) return null

    if (task.status_options === 'auto') {
      // AI PC Admin should auto-derive its done state from the cascade for
      // its containing phase, since admins never manually mark it Completed.
      let autoIsDone = isDone
      if (task.name === 'AI PC Admin' && phase?.name === 'Tax 3 - ROI Meeting') {
        const decline = livePlan?.tax_decision === 'No' || livePlan?.tax_final_decision === 'No'
        const fullyDone = livePlan?.retainer_invoice_email_sent === true
        autoIsDone = decline || fullyDone
      }
      if (task.name === 'AI PC Admin' && phase?.name === 'Tax 5 - Education & DD (Post Allocation)') {
        const impl = livePlan?.implementation_decision
        const finalDec = livePlan?.implementation_final_decision
        const decline = impl === 'Not Implementing' || (impl === 'Undecided' && finalDec === 'No')
        const fullyDone = implRevShareDone(livePlan)
        autoIsDone = decline || fullyDone
      }
      return (
        <div key={key} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '7px 0', borderBottom: '1px solid var(--vfo-border-soft)' }}>
          <StepDot done={!!(autoIsDone)} color={'#1b9254'} />
          <span className="vfo-stepname" style={{ fontSize: '13px', color: 'var(--vfo-muted)', flex: 1, minWidth: '200px' }}>{stepName(task, phase)}</span>
          
          {autoIsDone && p.status && !readOnly ? <StepDate value={p.completed_date || ''} readOnly /> : <StepDate value={autoIsDone && p.completed_date ? p.completed_date : ''} readOnly />}
        </div>
      )
    }

    if (task.status_options === 'tax_refund') {
      const decision = p.status || ''
      const hasPi = !!livePlan?.deposit_payment_intent_id
      // The two stop routes. A WAIVED intake has no $500 to hand back, so it
      // stops through automation_TAX_stopnodeposit and no money moves; every
      // other plan refunds the deposit. The step itself only renders when the
      // review said Stop, or it already carries history — see redLightVisible.
      const depositWaived = noDeposit
      const refunded = livePlan?.deposit_refund_status === 'succeeded'
      const stopped = decision === 'Stopped'
      // Chips and the $250 team-share leg: VFO-internal, hidden from every
      // non-admin surface (the Direct member included).
      const locked = readOnly || plannerMode
      // Listed on every surface (Jake, 2026-09-18). The member view shows the
      // outcome only; the button below is gated on !memberLocked — which on a
      // Direct plan is the member's own call (decision 7: they may refund or
      // stop their own case exactly as an admin can).
      const done = decision === 'Proceed' || stopped || refunded
      const draft = refundReasonDrafts[task.id] || {}
      const refundOpen = !!draft.open
      const sending = !!draft.sending
      const reason = draft.reason || ''
      const canSend = (depositWaived || hasPi) && !!reason.trim() && !sending
      const showControls = !memberLocked && !done && !refundOpen
      // On a deposit plan without a PaymentIntent the Refund button is dead, so
      // the deposit is the honest blocker to name. A waived plan waits on
      // nothing — its stop moves no money.
      const refundLockHint = !hasPi && !depositWaived
        ? 'Enter the Stripe deposit payment (Set Up) first'
        : ''
      const trRed = btnState(stepStop, sending)
      const closeRefundDraft = () => setRefundReasonDrafts(d => { const next = { ...d }; delete next[task.id]; return next })
      // One card, two destinations: a deposit plan refunds, a waived plan simply
      // stops. Everything after the call — refresh, reload progress, close the
      // card — is identical, so it is written once.
      async function sendDepositRefund() {
        const trimmed = reason.trim()
        const confirmText = depositWaived
          ? 'Stop tax planning for this client and email them?\n\nThe plan is closed and an email is sent to the client carrying your reason(s). No deposit was taken, so no money moves. Cannot be undone.'
          : 'Refund the deposit via Stripe and email the client?\n\nThis refunds the saved PaymentIntent in full and sends an email to the client including your reason(s). Cannot be undone.'
        if (!confirm(confirmText)) return
        setRefundReasonDrafts(d => ({ ...d, [task.id]: { ...(d[task.id] || {}), sending: true } }))
        const res = await callApi(act(depositWaived ? 'automation_TAX_stopnodeposit' : 'automation_TAX_depositrefund'), { tax_plan_id: plan.id, reason: trimmed })
        if (res?.error) {
          alert(`${depositWaived ? 'Stop' : 'Refund'} failed: ${res.error}`)
          setRefundReasonDrafts(d => ({ ...d, [task.id]: { ...(d[task.id] || {}), sending: false } }))
          return
        }
        await refreshLivePlan()
        const pd = await callApi('tax_load_progress', { tax_plan_id: plan.id })
        const map = {}
        ;(pd.progress || []).forEach(pr => {
          const k = pr.tax_specialist_id ? `${pr.task_id}_${pr.tax_specialist_id}` : pr.task_id
          map[k] = pr
        })
        setLocalProgress(map)
        closeRefundDraft()
      }
      return (
        <div key={key} style={{ borderBottom: '1px solid var(--vfo-border-soft)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '7px 0' }}>
            <StepDot done={!!done} color={(refunded || stopped) ? '#e74c3c' : '#1b9254'} />
            <span className="vfo-stepname" style={{ fontSize: '13px', color: done ? 'var(--vfo-muted)' : 'var(--vfo-ink)', flex: 1, minWidth: '200px' }}>
              {stepName(task, phase)}{!locked && <span style={{ marginLeft: '8px' }}><StepEmailsChip pipeline="TAX" title={taxDisplayName(task.name)} templates={depositWaived
                ? [{ name: 'TAX_stop_no_deposit', when: 'Stop tax planning — no deposit was taken, nothing to refund' }]
                : [{ name: 'TAX_deposit_refund', when: 'Refund — deposit refunded with decline reason(s)' }]} context={{ ...emailCtx, 'Refund Reason': reason.trim() || 'your reason(s) — typed on this step', 'Stop Reason': reason.trim() || 'your reason(s) — typed on this step' }} /></span>}
              {depositWaived
                ? <div style={taskSubLabelStyle}>No deposit was taken for this client — stopping refunds nothing</div>
                : taskSubLabel(task) && <div style={taskSubLabelStyle}>{taskSubLabel(task)}</div>}
            </span>
            <StepRight date={stopped && livePlan?.tax_stopped_at ? <StepDate value={String(livePlan.tax_stopped_at).slice(0, 10)} readOnly /> : refunded && livePlan?.deposit_refund_date ? <StepDate value={livePlan.deposit_refund_date} readOnly /> : (done && p.status && !readOnly) ? <StepDate value={p.completed_date || ''} readOnly /> : <StepDate value={done && p.completed_date ? p.completed_date : ''} readOnly />}>
              {showControls && !sending && refundLockHint && (
                <span className="vfo-stepchips" style={{ display: 'flex', alignItems: 'center', gap: '6px', flex: '0 1 auto', minWidth: '150px', justifyContent: 'flex-end', textAlign: 'right' }}>
                  <LockedIcon />
                  <span style={lockedHintStyle}>{refundLockHint}</span>
                </span>
              )}
              {refunded
                ? <><span style={chipStyle('#e74c3c')}>Refunded{mirror ? '' : ` $${livePlan?.deposit_refund_amount}`}</span>{resendButton('tax_deposit_refund')}</>
                : stopped
                  ? <><span style={chipStyle('#e74c3c')}>Stopped</span>{resendButton('tax_stop_no_deposit')}</>
                  : decision
                    ? <span style={answerStyle(statusColor)}>{decision}</span>
                    : memberLocked
                      ? null
                      : null
              }
            </StepRight>
          </div>
          {/* Buttons sit on their own line under the step name, indented past the
              dot — inline they squeezed the name into a four-line wrap. */}
          {showControls && (hasPi || depositWaived) && (
            <div style={{ paddingLeft: '18px', paddingBottom: '7px', display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              <button disabled={sending} onClick={() => setRefundReasonDrafts(d => ({ ...d, [task.id]: { open: true, reason: '', sending: false } }))} style={trRed}>{depositWaived ? 'Stop tax planning' : 'Refund'}</button>
            </div>
          )}
          {refundOpen && !done && !(memberLocked || plannerMode) && (
            <div style={{ marginLeft: '18px', marginBottom: '8px', padding: '14px 16px', background: 'var(--vfo-tint)', borderRadius: '10px', border: '1px solid var(--vfo-tint-deep)', fontFamily: 'Inter, sans-serif' }}>
              <div style={{ fontSize: '11px', color: 'var(--vfo-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '10px' }}>
                Subject: {depositWaived ? 'VFO Services - Tax Planning Update' : 'VFO Services - Tax Planning Deposit Refunded'} - {client?.first_name ? `${client.first_name} ${client.last_name || ''}`.trim() : '[Client Name]'}
              </div>
              <div style={{ fontSize: '13px', color: '#44557a', lineHeight: '1.6' }}>
                <p style={{ margin: '0 0 12px' }}>Hi {client?.first_name || '[Client First]'},</p>
                {depositWaived && <p style={{ margin: '0 0 12px' }}>After reviewing the information provided, we will not be moving forward with tax planning at this time for the following reason:</p>}
                <textarea
                  value={reason}
                  onChange={e => setRefundReasonDrafts(d => ({ ...d, [task.id]: { ...(d[task.id] || {}), reason: e.target.value } }))}
                  placeholder="Type the reason we are not moving forward here - written as if speaking directly to the client."
                  disabled={sending}
                  style={{ width: '100%', minHeight: '90px', padding: '10px 12px', borderRadius: '6px', border: '1px solid rgba(231,76,60,0.4)', background: 'rgba(231,76,60,0.06)', color: 'var(--vfo-ink)', fontFamily: 'Inter, sans-serif', fontSize: '13px', lineHeight: '1.55', boxSizing: 'border-box', resize: 'vertical', marginBottom: '12px' }}
                />
                <p style={{ margin: '0 0 12px' }}>{depositWaived
                  ? 'No deposit was taken, so there is nothing to refund.'
                  : 'We have refunded your $500 tax planning deposit — you should see the funds back in your account within the next few days.'}</p>
                <p style={{ margin: '0 0 12px' }}>If you have any questions, just let us know.</p>
                <p style={{ margin: '0 0 12px' }}>Thank you for your time.</p>
                <p style={{ margin: 0 }}>Best regards,</p>
              </div>
              {!hasPi && !depositWaived && <div style={{ marginTop: '10px', fontSize: '11px', color: 'var(--vfo-muted)' }}>Enter the Deposit PaymentIntent ID on the Deposit Paid step first</div>}
              <div style={{ marginTop: '14px', display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                <button disabled={sending} onClick={closeRefundDraft} style={btnState(btnStep, sending)}>Cancel</button>
                <button disabled={!canSend} onClick={sendDepositRefund} style={btnState(stepSend, !canSend)} title={(!hasPi && !depositWaived) ? 'Enter the Deposit PaymentIntent ID on the Deposit Paid step first' : (!reason.trim() ? 'Enter the reason(s) first' : '')}>{sending ? 'Sending...' : (depositWaived ? 'Send' : 'Send Refund')}</button>
              </div>
            </div>
          )}
        </div>
      )
    }

    // Generic read-only row: the member view's catch-all, ahead of every branch
    // below it. The allocation step is EXEMPT — its progress status is the
    // holder's NAME, which is not in statusColors, so this row painted its dot
    // and chip muted grey on a completed step. It has its own read-only render
    // (allocReadOnly) that reads the two slot columns instead; let it through.
    // A Direct member's own steps are exempt too (memberLocked is false there):
    // the ROI booking step and the two generic dropdown steps live BELOW this
    // line (#459) and must reach their own renderers.
    // Client decision 1 holding an open refund request (a client's Refund click or
    // the team's Stop - Refund pick, 2026-11-18) is the VFO team's to answer: the
    // member sees that, not the team's pick, which reads as settled.
    const memberRefundOpen = task.status_options === 'tax_continue_stop' && livePlan?.refund_status !== 'succeeded'
      && (livePlan?.post_review_decision === 'Stop - Refund' || livePlan?.post_review_client_decision === 'Refund')
    const memberRowColor = memberRefundOpen ? '#e06717' : statusColor
    if (memberLocked && !isAllocTask(task)) return (
      <div key={key} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '7px 0', borderBottom: '1px solid var(--vfo-border-soft)' }}>
        <StepDot done={!!(isDone)} color={memberRowColor} />
        <span className="vfo-stepname" style={{ fontSize: '13px', color: isDone ? 'var(--vfo-muted)' : 'var(--vfo-ink)', flex: 1, minWidth: '200px' }}>{stepName(task, phase)}</span>
        {memberRefundOpen
          ? <span style={answerStyle(memberRowColor)}>Refund requested - waiting for the VFO team</span>
          : isDone
          ? <span style={task.status_options === 'tax_deposit_pi' && p.status === DEPOSIT_PROCESSING_STATUS ? chipStyle(statusColor) : answerStyle(statusColor)}>{task.status_options === 'tax_deposit_pi' && p.status === DEPOSIT_PROCESSING_STATUS ? 'Clearing' : p.status}</span>
          : null
        }
        <StepDate value={isDone && p.completed_date ? p.completed_date : ''} readOnly />
      </div>
    )


    if (task.status_options === 'enter_details') return (
      <div key={key} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '7px 0', borderBottom: '1px solid var(--vfo-border-soft)' }}>
        <StepDot done={!!(isDone)} color={'#1b9254'} />
        <span className="vfo-stepname" style={{ fontSize: '13px', color: isDone ? 'var(--vfo-muted)' : 'var(--vfo-ink)', flex: 1, minWidth: '200px' }}>{stepName(task, phase)}</span>
        <StepRight date={isDone && !readOnly ? <StepDate value={p.completed_date || ''} readOnly /> : <StepDate value={p.completed_date ? p.completed_date : ''} readOnly />}>
          {isDone
            ? null
            : <button onClick={() => saveTask(task.id, 'Completed', p.completed_date, taxSpecialistId)} style={stepChoice}>Enter details</button>
          }
        </StepRight>
      </div>
    )

    if (task.status_options === 'tax_deposit_pi') {
      const savedPi = livePlan?.deposit_payment_intent_id || ''
      // The form the deposit came in on, which a replacement form is not; a deposit
      // still clearing is not on the plan yet, so this plan's own form says it.
      const paidViaPortal = taxIntake?.deposit_via_portal === true
        || (!savedPi && !!taxIntake?.tax_plan_id && String(taxIntake.tax_plan_id) === String(livePlan?.id ?? plan?.id ?? ''))
      // A waived intake (2+ qualifying clients) writes this row as
      // "N/A — No Deposit": nothing to paste, the step is closed.
      const depositWaived = p.status === DEPOSIT_NA_STATUS
      const depositClosed = !!savedPi || depositWaived
      // A bank-transfer deposit whose case was created at submit: the webhook
      // writes these two and records the PaymentIntent itself once it settles,
      // so there is nothing to paste while it clears.
      const depositClearing = !savedPi && p.status === DEPOSIT_PROCESSING_STATUS
      const depositBounced = !savedPi && p.status === DEPOSIT_FAILED_STATUS
      const draftVal = depositPiDrafts[task.id]
      const inputVal = draftVal !== undefined ? draftVal : savedPi
      async function saveDepositPi() {
        if (!inputVal || !inputVal.trim()) { alert('Enter a Stripe PaymentIntent ID (pi_...) or payment URL'); return }
        const res = await callApi('tax_save_deposit_pi', { tax_plan_id: plan.id, payment_intent_id: inputVal.trim(), task_id: task.id })
        if (res?.error) { alert(`Error: ${res.error}`); return }
        await refreshLivePlan()
        const pd = await callApi('tax_load_progress', { tax_plan_id: plan.id })
        const map = {}
        ;(pd.progress || []).forEach(pr => {
          const k = pr.tax_specialist_id ? `${pr.task_id}_${pr.tax_specialist_id}` : pr.task_id
          map[k] = pr
        })
        setLocalProgress(map)
        setDepositPiDrafts(p => { const c = { ...p }; delete c[task.id]; return c })
      }
      // Early refund (2026-11-16): the client or member asked to stop before the
      // planner review. Admins only, and only until the review is answered — after
      // a Stop the Tax Plan Red Light step is the refund; after a Proceed $250 has
      // gone to the planning group. The server refuses both cases too.
      const canEarlyRefund = !readOnly && !plannerMode && !!savedPi && !depositRefunded
        && !reviewStatus && !livePlan?.deposit_team_share_status
      const depositPayer = taxIntake?.deposit_payer || taxIntake?.payer
      const earlyRefundPayer = depositPayer === 'client' ? 'the client' : 'the member'
      async function sendEarlyRefund() {
        const name = client?.first_name ? `${client.first_name} ${client.last_name || ''}`.trim() : 'this client'
        if (!confirm(`Refund the tax planning deposit and stop tax planning for ${name}?\n\nThe deposit is refunded in Stripe to whoever paid it, the plan is closed, and an "as you requested" email goes to ${earlyRefundPayer}. Cannot be undone.`)) return
        setEarlyRefundSending(true)
        const res = await callApi('automation_TAX_depositrefund_requested', { tax_plan_id: plan.id })
        if (res?.error) {
          alert(`Refund failed: ${res.error}`)
          setEarlyRefundSending(false)
          return
        }
        await refreshLivePlan()
        setEarlyRefundSending(false)
      }
      return (
        <div key={key} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '7px 0', borderBottom: '1px solid var(--vfo-border-soft)' }}>
          <StepDot done={!!(isDone && depositClosed)} color={'#1b9254'} />
          <span className="vfo-stepname" style={{ fontSize: '13px', color: isDone ? 'var(--vfo-muted)' : 'var(--vfo-ink)', flex: 1, minWidth: '200px' }}>{stepName(task, phase)}{canEarlyRefund && <span style={{ marginLeft: '8px' }}><StepEmailsChip pipeline="TAX" title="Refund deposit" templates={[{ name: depositPayer === 'client' ? 'TAX_deposit_refund_requested|client' : 'TAX_deposit_refund_requested', when: 'Refund deposit — the client or member asked to stop before the planner review' }]} context={{ ...emailCtx, 'Refund Amount': '$500.00' }} /></span>}</span>
          <StepRight date={isDone && !readOnly && !depositClearing && !depositBounced ? <StepDate value={p.completed_date || ''} readOnly /> : <StepDate value={isDone && p.completed_date ? p.completed_date : ''} readOnly />}>
            {depositWaived ? (
              <span style={neutralAnswer} title="No deposit was taken: the member already had two qualifying tax clients">N/A — No Deposit</span>
            ) : depositClearing ? (
              <span style={chipStyle('#e06717')} title="Paid by bank transfer. It completes on its own when it clears (usually 3-5 business days).">Bank payment clearing</span>
            ) : readOnly ? (
              depositBounced
                ? <span style={chipStyle('#d93025')}>Bank transfer failed</span>
                : savedPi && !mirror && <span style={{ ...answerStyle('#1b9254'), fontFamily: 'monospace' }}>{savedPi}</span>
            ) : savedPi && paidViaPortal ? (
              // Stamped by the portal's own payment: nothing to paste or correct here.
              <span style={{ fontFamily: 'monospace', fontSize: '12px', color: 'var(--vfo-muted)' }}>{savedPi}</span>
            ) : (
              <>
                {depositBounced && <span style={chipStyle('#d93025')} title="The bank transfer did not go through. The payment link works again; paste a PaymentIntent here only if the deposit was paid another way.">Bank transfer failed</span>}
                <input
                  type="text"
                  value={inputVal}
                  placeholder="pi_..."
                  onChange={(e) => setDepositPiDrafts(p => ({ ...p, [task.id]: e.target.value }))}
                  style={{ ...inputStyle, fontFamily: 'monospace', minWidth: '240px' }}
                  title="Paste the Stripe PaymentIntent ID (pi_...) or a payment URL from the Stripe dashboard"
                />
                <button onClick={saveDepositPi} style={stepSend}>Save</button>
              </>
            )}
            {/* Stamped by the member's own portal intake rather than typed in by
                an admin — the tell is an intake row that carries this plan. */}
            {savedPi && paidViaPortal && <span style={answerStyle('#1b9254')}>Paid via portal</span>}
            {canEarlyRefund && (
              <>
                <button disabled={earlyRefundSending} onClick={sendEarlyRefund} title="The client or member asked to stop. Refunds the deposit and closes the plan. Available until the tax planner review is complete." style={btnState(stepStop, earlyRefundSending)}>{earlyRefundSending ? 'Refunding...' : 'Refund deposit'}</button>
              </>
            )}
            {/* The submit date stays fixed while the transfer clears or after it bounced. */}
          </StepRight>
        </div>
      )
    }

    if (task.status_options === 'tax_3_decision') {
      // The confirmation email names the allocated Team Member / Tax Planner, so
      // the confirm send is blocked until one is allocated (decline stays open).
      const plannerAllocated = !!(livePlan?.tax_planner_id ?? plan?.tax_planner_id)
      // Declining here is the stop route for every plan whose Red Light step
      // cannot refund: Holistic, which has no such step, and a waived program-4
      // intake, which since 2026-09-21 stops through "Stop tax planning" instead
      // (its Stop bell now names that button; this decline is the pre-existing
      // route and clears the same bell). A program-4 plan that took a deposit
      // stops via the Red Light Refund and gets no decline affordance.
      const canDecline = directMode || (plan.program_id || 1) === 1 || noDeposit
      const draft = declineDrafts[task.id] || {}
      const declineOpen = !!draft.open
      const sending = !!draft.sending
      // Once the meeting is booked the pill reports the booked slot rather than
      // the generic status. Legacy rows (sent before the date columns existed)
      // have no tax3_meeting_date and keep showing the saved status.
      const bookedLabel = (() => {
        const d = livePlan?.tax3_meeting_date
        if (!d) return ''
        const [yy, mm, dd] = String(d).split('-')
        let out = `Meeting booked for ${Number(mm)}/${Number(dd)}/${yy}`
        const raw = livePlan?.tax3_meeting_time
        if (raw) {
          const [hStr, minStr] = String(raw).split(':')
          const h24 = parseInt(hStr, 10)
          if (!Number.isNaN(h24)) {
            const ampm = h24 >= 12 ? 'PM' : 'AM'
            out += ` at ${h24 % 12 || 12}:${minStr || '00'} ${ampm}`
          }
        }
        const tz = livePlan?.tax3_meeting_timezone
        if (tz) out += ` ${tz}`
        return out
      })()
      const tdInput = { padding: '4px 8px', borderRadius: '8px', border: '1px solid var(--vfo-border-strong)', background: 'var(--vfo-input)', color: 'var(--vfo-ink)', fontSize: '11px' }
      const tdGreen = btnState(stepChoice, sending)
      const tdRed = btnState(stepStop, sending)
      const tdCancel = btnStep
      // Lighter than tdGreen: the two skip routes are alternatives to Send, not
      // the expected action, and they read as a pair.
      const tdSkip = btnState(stepChoice, sending)
      const dateOpen = !!draft.dateOpen
      const setDraft = (patch) => setDeclineDrafts(d => ({ ...d, [task.id]: { ...(d[task.id] || {}), ...patch } }))
      // A booked meeting can be moved: reopen this same form pre-filled and re-send
      // the confirmation. Legacy rows booked before the date columns existed have
      // nothing to pre-fill, so they reschedule from an empty form.
      const isBooked = !!bookedLabel || p.status === 'Yes - Confirmation email to client'
      const openDateForm = () => setDraft({
        dateOpen: true,
        date: livePlan?.tax3_meeting_date || '',
        time: String(livePlan?.tax3_meeting_time || '').slice(0, 5),
        tz: livePlan?.tax3_meeting_timezone || 'ET',
      })
      const rescheduleBtn = !memberLocked && <button disabled={sending} onClick={openDateForm} style={tdCancel} title="Pick a new date/time and re-send the same confirmation email.">Reschedule</button>
      // Both skip routes go through one action; `mode` is the only difference.
      // The backend validates it, re-checks the planner allocation and refuses a
      // second skip on the other route, so every refusal surfaces as its own
      // message rather than being pre-guessed here.
      const fireSkipRoi = async (mode, confirmText) => {
        if (!window.confirm(confirmText)) return
        const res = await callApi(act('automation_TAX_skiproimeeting'), { tax_plan_id: plan.id, mode })
        if (res?.error) { alert(`Error: ${res.error}`); return }
        await refreshLivePlan()
      }
      return (
        <div key={key} style={{ borderBottom: '1px solid var(--vfo-border-soft)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '7px 0' }}>
            <StepDot done={!!(isDone || bookedLabel)} color={bookedLabel ? '#1b9254' : statusColor} />
            <span className="vfo-stepname" style={{ fontSize: '13px', color: isDone ? 'var(--vfo-muted)' : 'var(--vfo-ink)', flex: 1, minWidth: '200px' }}>{stepName(task, phase)}{!(readOnly || plannerMode) && <span style={{ marginLeft: '8px' }}><StepEmailsChip pipeline="TAX" title={rapidPlan ? RAPID_STEP_LABELS.tax_3_decision : taxDisplayName(task.name)} templates={rapidPlan
              ? [{ name: 'TAX_readyfortax3|Rapid', when: 'Rapid Route confirmed' }, { name: 'TAX_readyfortax3|No', when: 'If declined' }]
              : [{ name: 'TAX_readyfortax3|Yes', when: 'If the meeting is booked' }, { name: 'TAX_readyfortax3|No', when: 'If declined' }]} context={emailCtx} /></span>}</span>
            <StepRight date={isDone && !readOnly ? <StepDate value={p.completed_date || ''} readOnly /> : <StepDate value={isDone && p.completed_date ? p.completed_date : ''} readOnly />}>
              {dateOpen && !memberLocked
                ? <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                    <input type="date" value={draft.date || ''} onChange={e => setDraft({ date: e.target.value })} style={tdInput} />
                    <input type="time" value={draft.time || ''} onChange={e => setDraft({ time: e.target.value })} style={tdInput} />
                    <select value={draft.tz || 'ET'} onChange={e => setDraft({ tz: e.target.value })} style={{ ...tdInput, background: 'var(--vfo-card)' }}>
                      <option value="ET">Eastern (ET)</option>
                      <option value="CT">Central (CT)</option>
                      <option value="MT">Mountain (MT)</option>
                      <option value="PT">Pacific (PT)</option>
                      <option value="AKT">Alaska (AKT)</option>
                      <option value="HT">Hawaii (HT)</option>
                    </select>
                    <button disabled={sending || !draft.date} onClick={() => fireReadyForTax3(task.id, 'confirm_date', { date: draft.date, time: draft.time, tz: draft.tz || 'ET', existingDate: p.completed_date })} style={btnState(stepSend, sending || !draft.date)}>{sending ? 'Sending...' : 'Send'}</button>
                    <button disabled={sending} onClick={() => setDeclineDrafts(d => { const next = { ...d }; delete next[task.id]; return next })} style={tdCancel}>Cancel</button>
                  </div>
                : bookedLabel
                  ? <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                      <span style={answerStyle('#1b9254')}>{bookedLabel}</span>
                      {rescheduleBtn}
                      {resendButton('tax_tpom_booked')}
                    </div>
                  : isDone
                    ? <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                        <span style={answerStyle(statusColor)}>{p.status}</span>
                        {isBooked && rescheduleBtn}
                        {resendButton('tax_tpom_booked')}
                        {resendButton('tax_rapid_confirmed')}
                        {resendButton('tax_tpom_declined')}
                      </div>
                    : memberLocked
                      ? null
                      : !declineOpen && (
                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                          {/* After a review Stop only Holistic's decline is left
                              (Jake, 2026-12-22): no booking, no Skip. See stepGate. */}
                          {reviewStop ? null : rapidPlan
                            ? <button disabled={sending} onClick={() => {
                                if (!plannerAllocated) { alert('Allocate a Team Member / Tax Planner (Tax 1) before sending the confirmation email.'); return }
                                if (!window.confirm('Send the Rapid Route confirmation email?\n\nThe client is told their initial calculations are being finalized and that a customized video will follow.')) return
                                fireReadyForTax3(task.id, 'confirm_rapid', { existingDate: p.completed_date })
                              }} style={tdGreen}>{sending ? 'Sending...' : 'Send confirmation email'}</button>
                            : <button disabled={sending} onClick={() => { if (!plannerAllocated) { alert('Allocate a Team Member / Tax Planner (Tax 1) before sending the confirmation email.'); return } openDateForm() }} style={tdGreen}>Send email (with date)</button>}
                          {canDecline && <button disabled={sending} onClick={() => setDeclineDrafts(d => ({ ...d, [task.id]: { open: true, reason: '', sending: false } }))} style={tdRed}>No - Declined email to client</button>}
                          {/* Both programs, both routes. Irreversible, so the confirm
                              stays: a skipped plan can never book the ROI meeting
                              afterwards, and the ROUTE is equally one-way — the two
                              unlock different steps and raise different bells, so the
                              backend refuses a later click on the other button. */}
                          {!directMode && !rapidPlan && !reviewStop && <button disabled={sending} onClick={() => fireSkipRoi('retainer_first', 'Skip the TPOM, retainer first?\n\nThis is final. The client completes the tax planning decision, signs and pays BEFORE the detailed tax plan meeting is booked.')} style={tdSkip} title="No TPOM. The client decides, signs and pays first; the detailed tax plan meeting is booked after that.">Skip TPOM — retainer first</button>}
                          {!directMode && !rapidPlan && !reviewStop && <button disabled={sending} onClick={() => fireSkipRoi('meeting_first', 'Skip the TPOM, meeting first?\n\nThis is final. The detailed tax plan meeting is booked and held BEFORE the client decides, signs and pays.')} style={tdSkip} title="No TPOM. The detailed tax plan meeting is booked and held first; the decision, signing and payment follow it.">Skip TPOM — meeting first</button>}
                        </div>
                      )
              }
            </StepRight>
          </div>
          {declineOpen && !isDone && (
            <div style={{ marginLeft: '18px', marginBottom: '8px', padding: '14px 16px', background: 'var(--vfo-tint)', borderRadius: '10px', border: '1px solid var(--vfo-tint-deep)', fontFamily: 'Inter, sans-serif' }}>
              <div style={{ fontSize: '11px', color: 'var(--vfo-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '10px' }}>
                Subject: Tax Planning Priority Assessment — {client?.first_name ? `${client.first_name} ${client.last_name || ''}`.trim() : '[Client Name]'}
              </div>
              <div style={{ fontSize: '13px', color: '#44557a', lineHeight: '1.6' }}>
                <p style={{ margin: '0 0 12px' }}>Dear {client?.first_name || '[Client First]'},</p>
                <p style={{ margin: '0 0 12px' }}>Thank you for providing the information for assessing your Tax Planning Priority. Unfortunately, at this time, we are not going to be able to move forward.</p>
                <textarea
                  value={draft.reason || ''}
                  onChange={e => setDeclineDrafts(d => ({ ...d, [task.id]: { ...(d[task.id] || {}), reason: e.target.value } }))}
                  placeholder="Type the decline reason here — written as if speaking directly to the client."
                  disabled={sending}
                  style={{ width: '100%', minHeight: '90px', padding: '10px 12px', borderRadius: '6px', border: '1px solid rgba(231,76,60,0.4)', background: 'rgba(231,76,60,0.06)', color: 'var(--vfo-ink)', fontFamily: 'Inter, sans-serif', fontSize: '13px', lineHeight: '1.55', boxSizing: 'border-box', resize: 'vertical', marginBottom: '12px' }}
                />
                <p style={{ margin: 0 }}>Regards,</p>
              </div>
              <div style={{ marginTop: '14px', display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                <button disabled={sending} onClick={() => setDeclineDrafts(d => { const next = { ...d }; delete next[task.id]; return next })} style={btnState(btnStep, sending)}>Cancel</button>
                <button disabled={sending || !(draft.reason || '').trim()} onClick={() => fireReadyForTax3(task.id, 'declined', { declineReason: draft.reason, existingDate: p.completed_date })} style={btnState(stepSend, sending || !(draft.reason || '').trim())}>{sending ? 'Sending...' : 'Send Decline Email'}</button>
              </div>
            </div>
          )}
        </div>
      )
    }

    if (task.status_options === 'tax_continue_stop') {
      const emailSentAt = livePlan?.post_review_decision_email_sent_at
      const clientDecision = livePlan?.post_review_client_decision
      // A CLIENT refund click stamps post_review_decision='Stop - Refund' over the
      // admin's Continue / Undecided pick (actions/tax/refund.ts), which dropped the
      // whole email history from view. The step row still holds the admin's pick,
      // so render that branch — its "Client clicked Refund" arm is the history.
      const storedDecision = livePlan?.post_review_decision
      const adminDecision = storedDecision === 'Stop - Refund' && clientDecision === 'Refund'
        && (p.status === 'Continue - Revenue Share' || p.status === 'Undecided')
        ? p.status : storedDecision
      const refundDate = livePlan?.refund_date
      // Re-engaged after a refund (2026-12-04): the client answers by paying.
      const reengagedAt = livePlan?.reengaged_at
      const reminderSentAt = livePlan?.post_review_reminder_sent_at
      const refundStatus = livePlan?.refund_status
      const revPaid = livePlan?.retainer_rev_paid
      // A Money Mapping member's share is credited, not transferred — the engine's
      // terminal value for that leg (tax/revshare.ts), so it settles the step too.
      const revShareSettled = revPaid === 'Yes' || revPaid === 'Money Mapping'
      // Revenue share is N/A (still green) when member share is $0 — mirrors MAP 1.
      // Tax stores a $0 member share as NULL (decision.ts: parseFloat(...) || null),
      // so treat null/empty as zero-share too.
      const isZeroShare = (v) => parseFloat(String(v ?? '').replace(/[$,]/g, '')) === 0
      const zeroShare = livePlan?.member_share == null || isZeroShare(livePlan?.member_share)

      const decisionColor = adminDecision === 'Continue - Revenue Share' ? '#1b9254'
        : adminDecision === 'Stop - Refund' ? '#e74c3c'
        : adminDecision === 'Undecided' ? '#e06717'
        : 'var(--vfo-muted)'

      // Display label only — the SAVED value stays 'Continue - Revenue Share'
      // on every shape (it keys the template lookup, statusColors, and the
      // backend's idempotency); on a 3-payment plan the green click also pulls
      // the final retainer, so the button says so.
      const decision1ThreePay = isThreePaymentPlan(livePlan)
      const continueLabel = decision1ThreePay ? 'Continue - Final Retainer + Revenue Share' : 'Continue - Revenue Share'

      async function handlePick(value) {
        if (!value) return
        if (value === 'Continue - Revenue Share' && !confirm(decision1ThreePay
          ? "Mark client as Continue?\n\nThis sends them an email with a green Confirm button and a red Refund button. Either click only counts once they enter the code we email them. When they confirm, their FINAL RETAINER is collected from the payment method on file, and the retainer revenue share fires once that payment clears. A confirmed Refund is a request: they get the refund request email and an admin then confirms or cancels it here. After 2 business days with no click they get a reminder email, after 4 business days the PF is notified to reach out."
          : "Mark client as Continue?\n\nThis sends them an email with a green Confirm button and a red Refund button. Either click only counts once they enter the code we email them. The revenue share fires ONLY when they confirm; a confirmed Refund is a request: they get the refund request email and an admin then confirms or cancels it here. After 2 business days with no click they get a reminder email, after 4 business days the PF is notified to reach out.")) return
        if (value === 'Stop - Refund' && !confirm("Stop - Refund?\n\nNothing is refunded yet. The client is sent the refund request email, and an admin then confirms the refund or cancels it (continuing with revenue shares) on this step.")) return
        if (value === 'Undecided' && !confirm("Mark client as Undecided?\n\nThey'll get an email with two buttons (Proceed / Refund). Either click only counts once they enter the code we email them; a confirmed Refund is a request an admin then confirms or cancels here. After 2 business days with no click we send a reminder, after 4 business days we notify you to call the client.")) return
        // The step row + the decision email + (maybe) the revised invoice take
        // several seconds; hold the clicked button in a Sending state and
        // disable the other two until the plan re-reads. saveTask runs with
        // skipBusy so it cannot clear this flag halfway through.
        setSaving(p => ({ ...p, [key]: value }))
        try {
          await saveTask(task.id, value, new Date().toISOString().slice(0, 10), null, { skipRefresh: true, skipBusy: true })
          let res
          try {
            res = await callApi('automation_TAX_postreviewdecision', { tax_plan_id: plan.id, decision: value })
          } catch (err) {
            alert(`Post-review request failed: ${err.message || err}`)
            return
          }
          if (res?.error) alert(`Error: ${res.error}`)
          else if (res?.refund_result?.error) alert(`Refund failed: ${res.refund_result.error}`)
          else if (res?.amended_invoice && res.amended_invoice.ok === false) alert(`The decision email was drafted, but the revised invoice was NOT: ${res.amended_invoice.error || 'unknown error'}`)
          await refreshLivePlan()
        } finally {
          setSaving(p => ({ ...p, [key]: false }))
        }
      }
      const picking = saving[key]   // false | the value being sent
      const pickBtn = (value, label, rgb, color) => (
        <button disabled={!!picking} onClick={() => handlePick(value)} style={btnState(rgb === '231,76,60' ? stepStop : stepChoice, !!picking)}>
          {picking === value ? 'Sending…' : label}
        </button>
      )

      const autoStep = (label, done, opts = {}) => {
        const na = !!opts.na
        return (
          <SubStepRow done={done || na} name={<>{label}{opts.chip && <span style={{ marginLeft: '8px' }}>{cloneElement(opts.chip, { title: label })}</span>}</>} date={<StepDate value={done ? opts.at : ''} readOnly />}>
            {na && <StepAnswer>N/A</StepAnswer>}
            {!(done || na) && opts.pendingLabel && <StepAnswer>{opts.pendingLabel}</StepAnswer>}
            {opts.control}
          </SubStepRow>
        )
      }
      const stallRows = (stall) => stallSteps(stall, (label, done, at) => autoStep(label, done, { at }))
      const revshareChip = (readOnly || plannerMode) ? null : <StepEmailsChip pipeline="TAX" templates={[{ name: 'TAX_member_revshare|retainer', when: 'Automatic — member revenue-share notice (retainer)' }, { name: 'TAX_member_revshare|implementation', when: 'Automatic — member revenue-share notice (implementation)' }, { name: 'TAX_planner_revshare|retainer', when: 'Automatic — tax planner revenue-share notice (retainer)' }, { name: 'TAX_planner_revshare|implementation', when: 'Automatic — tax planner revenue-share notice (implementation)' }]} context={emailCtx} />
      const refundChip = (readOnly || plannerMode) ? null : <StepEmailsChip pipeline="TAX" templates={[{ name: 'TAX_refund_email|Yes', when: 'Automatic — retainer refund confirmation' }]} context={emailCtx} />
      const refundRequestChip = (readOnly || plannerMode) ? null : <StepEmailsChip pipeline="TAX" templates={[{ name: 'TAX_postreview_refund_request', when: 'Automatic — when the client requests a refund' }]} context={emailCtx} />
      // A re-engaged plan's new payment (2026-12-08): its own short emails, with no
      // meeting line. No "thank you for confirming" email: the invoice confirms it.
      const reengageRequestChip = (readOnly || plannerMode) ? null : <StepEmailsChip pipeline="TAX" templates={[{ name: 'TAX_reengage_payment', when: 'Automatic — the payment request at the new fee' }, { name: 'TAX_payment_reminder|reengage', when: 'Automatic reminder if unpaid (2 business days)' }]} context={emailCtx} />
      const reengageCollectedChip = (readOnly || plannerMode) ? null : <StepEmailsChip pipeline="TAX" title="Payment collected" templates={[{ name: 'TAX_confirmationemail|ach|reengage', when: 'If paid by bank transfer (ACH) — a card payment gets the invoice/receipt only' }, { name: 'TAX_confirmationemail|ach_verify|reengage', when: 'If the bank details were typed in by hand (verification needed)' }, { name: 'TAX_confirmationemail|check|reengage', when: 'If paid by check' }]} context={emailCtx} />
      const reengageInvoiceChip = (readOnly || plannerMode) ? null : <StepEmailsChip pipeline="TAX" templates={[{ name: 'TAX_invoicereceipt_email|retainer|reengage', when: 'Retainer invoice + receipt, once the payment has cleared' }]} context={emailCtx} />

      // The client's Refund click (with the code emailed to them) is a REQUEST
      // (2026-11-17): it sends them the refund-request email and nothing is
      // refunded. The team follows up, then answers here: Confirm refund
      // (tax_confirm_client_refund, the Stripe refund + the usual refund email) or
      // Cancel Refund - Continue with Revenue Shares (tax_cancel_client_refund, the
      // click becomes a yes and everything a green click does follows). A VFO
      // Services step: admins only — the backend refuses planners, their team
      // members and members, and those views show "Waiting for the VFO team".
      // The click's IP address and browser are saved on the plan for looking up,
      // never shown here (Jake).
      const refundDone = refundStatus === 'succeeded'
      const refundConfirmedAt = livePlan?.post_review_refund_confirmed_at
      // post_review_refund_requested_at dates every refund request (the client's
      // click, or the team's Stop - Refund pick, 2026-11-18). A plan that holds
      // one AND a yes was cancelled by the team (tax_cancel_client_refund, which
      // makes the decision time the cancel time). A cancelled Stop - Refund pick
      // never sent a decision email, so it has no email row and no reminders.
      const refundRequestedAt = livePlan?.post_review_refund_requested_at
      const refundCancelled = !!refundRequestedAt
      const stopCancelled = refundCancelled && !emailSentAt
      // The yes's own emails: "thank you for confirming", then the final retainer receipt.
      const yesResend = <>{resendButton('tax_postreview_confirmed')}{resendButton('tax_final_retainer_receipt')}</>
      const clientYesRows = (label) => refundCancelled ? (
        <>
          {autoStep(stopCancelled ? 'Stop - Refund picked' : 'Client requested a refund', true, { at: refundRequestedAt })}
          {autoStep(`Refund cancelled by ${livePlan?.post_review_refund_request_cleared_by || 'the team'}`, true, { at: livePlan?.post_review_client_decision_at, control: yesResend })}
        </>
      ) : autoStep(label, true, { at: livePlan?.post_review_client_decision_at, control: yesResend })
      const canAnswerRefund = !readOnly && !plannerMode && !mirror && !directMode
      async function answerRefundRequest(kind) {
        const ask = kind === 'confirm'
          ? "Confirm the refund?\n\nThis refunds the client's retainer through Stripe now and drafts the refund confirmation email. It cannot be undone."
          : "Cancel the refund and continue?\n\nNothing is refunded. The client's Refund click becomes a yes: they are sent the usual confirmation email and the revenue shares are paid (on a 3-payment plan, the final retainer is charged first). It cannot be undone."
        if (!confirm(ask)) return
        setSaving(p => ({ ...p, [key]: kind }))
        try {
          await callApi(kind === 'confirm' ? 'tax_confirm_client_refund' : 'tax_cancel_client_refund', { tax_plan_id: plan.id })
        } catch (err) {
          alert(`${kind === 'confirm' ? 'Refund' : 'Cancelling the refund'} failed: ${err.message || err}`)
        } finally {
          await refreshLivePlan()
          setSaving(p => ({ ...p, [key]: false }))
        }
      }
      const answerBtn = (kind, label, rgb, color) => (
        <button disabled={!!saving[key]} onClick={() => answerRefundRequest(kind)} style={btnState(rgb === '231,76,60' ? stepStop : stepChoice, !!saving[key])}>
          {saving[key] === kind ? 'Working…' : label}
        </button>
      )
      const refundRequestRows = (firstLabel) => (
        <>
          {autoStep(firstLabel, true, { at: refundRequestedAt || livePlan?.post_review_client_decision_at, chip: refundRequestChip, control: resendButton('tax_refund_request') })}
          {refundConfirmedAt
            ? autoStep(`Refund confirmed by ${livePlan?.post_review_refund_confirmed_by || 'the team'}`, true, { at: refundConfirmedAt })
            : !refundDone && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '5px 0', borderBottom: '1px solid var(--vfo-border-soft)', flexWrap: 'wrap' }}>
                <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: 'transparent', flexShrink: 0, border: '1px solid #e74c3c' }} />
                <span style={{ fontSize: '12px', color: 'var(--vfo-ink)', flex: 1 }}>Follow up, then confirm or cancel</span>
                {canAnswerRefund ? (
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginLeft: 'auto' }}>
                    {answerBtn('confirm', 'Confirm refund', '231,76,60', '#e74c3c')}
                    {answerBtn('cancel', 'Cancel Refund - Continue with Revenue Shares', '27,146,84', '#1b9254')}
                  </div>
                ) : (
                  <span style={neutralAnswer}>Waiting for the VFO team</span>
                )}
              </div>
            )}
          {autoStep('Refund processed + email sent', refundDone,{ chip: refundChip, at: refundDate, control: resendButton('tax_refund_processed') })}
          {refundDone && !livePlan?.reengaged_at && canAnswerRefund && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '5px 0', borderBottom: '1px solid var(--vfo-border-soft)', flexWrap: 'wrap' }}>
              <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: 'transparent', flexShrink: 0, border: '1px solid var(--vfo-faint)' }} />
              <span style={{ fontSize: '12px', color: 'var(--vfo-ink)', flex: 1 }}>If the client wants to re-engage</span>
              <button onClick={() => setReengageOpen(true)} style={stepChoice}>Re-engage</button>
            </div>
          )}
        </>
      )

      return (
        <div key={key} style={{ borderBottom: '1px solid var(--vfo-border-soft)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '7px 0' }}>
            <StepDot done={!!(adminDecision)} color={decisionColor} />
            <span className="vfo-stepname" style={{ fontSize: '13px', color: adminDecision ? 'var(--vfo-muted)' : 'var(--vfo-ink)', flex: 1, minWidth: '200px' }}>{stepName(task, phase)}{!(readOnly || plannerMode) && <span style={{ marginLeft: '8px' }}><StepEmailsChip pipeline="TAX" title={taxDisplayName(task.name)} templates={[{ name: 'TAX_postreview|Continue', when: 'If Continue — green Confirm / red Refund buttons (each needs the code emailed to the client)' }, { name: 'TAX_postreview|Undecided', when: 'If Undecided — Proceed / Refund buttons' }, { name: 'TAX_postreview|Reminder', when: 'Automatic reminder if no response (2 business days)' }]} context={emailCtx} /></span>}</span>
            <StepRight date={adminDecision && p.status && !readOnly ? <StepDate value={p.completed_date || ''} readOnly /> : <StepDate value={adminDecision && p.completed_date ? p.completed_date : ''} readOnly />}>
              {adminDecision ? (
                <span style={answerStyle(decisionColor)}>{adminDecision}</span>
              ) : (
                !readOnly && (
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    {pickBtn('Continue - Revenue Share', continueLabel, '27,146,84', '#1b9254')}
                    {pickBtn('Undecided', 'Undecided', '251,137,90', '#e06717')}
                    {pickBtn('Stop - Refund', 'Stop - Refund', '231,76,60', '#e74c3c')}
                  </div>
                )
              )}
            </StepRight>
          </div>
          {adminDecision && (
            <div style={{ marginLeft: isPhone ? 0 : '18px', padding: isPhone ? '8px 10px' : '8px 14px', background: 'var(--vfo-tint)', borderRadius: '8px', border: '1px solid var(--vfo-border-chip)', marginBottom: '8px' }}>
              {adminDecision === 'Stop - Refund' && refundRequestRows('Stop - Refund picked')}
              {adminDecision === 'Continue - Revenue Share' && reengagedAt && (
                <>
                  {/* The new payment's own steps (2026-12-08). Tax 3 keeps the first
                      payment, the one refunded, as history (tax3PaymentPlan). */}
                  {autoStep('Client was refunded, then re-engaged', true, { at: reengagedAt })}
                  {autoStep(`Payment request sent at the new fee ($${fmtMoney(parseFloat(livePlan?.total_fee) || 0)})`, true, { at: livePlan?.payment_email_sent_at || reengagedAt, chip: reengageRequestChip })}
                  {stallRows('payment')}
                  {!livePlan?.retainer_status && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '5px 0', borderBottom: '1px solid var(--vfo-border-soft)', flexWrap: 'wrap' }}>
                      <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: 'transparent', flexShrink: 0, border: '1px solid var(--vfo-faint)' }} />
                      <span style={{ fontSize: '12px', color: 'var(--vfo-ink)', flex: 1 }}>Waiting for the client to pay the retainer</span>
                      {canAnswerRefund && (
                        <button disabled={reengageResending} style={btnState(stepChoice, reengageResending)} onClick={async () => {
                          if (!confirm('Send the payment request email again?')) return
                          setReengageResending(true)
                          try { await callApi('tax_plan_reengage', { tax_plan_id: plan.id, resend: true }); alert('Sent.') }
                          catch (err) { alert(`Not sent: ${err.message || err}`) }
                          finally { setReengageResending(false); refreshLivePlan() }
                        }}>{reengageResending ? 'Sending…' : 'Resend payment request'}</button>
                      )}
                    </div>
                  )}
                  {(() => {
                    const clearing = livePlan?.retainer_status === 'processing'
                    const collected = !clearing && (livePlan?.retainer_confirmation_status === 'Sent' || livePlan?.retainer_confirmation_status === CONFIRMATION_CARD_SKIP)
                    return (
                      <SubStepRow done={collected || clearing} dotColor={!collected && clearing ? STEP_AMBER : undefined}
                        name={<>Payment collected{reengageCollectedChip && <span style={{ marginLeft: '8px' }}>{reengageCollectedChip}</span>}</>}
                        date={<StepDate value={collected ? livePlan?.retainer_date : ''} readOnly />}>
                        {clearing && <Tag color={STEP_AMBER}>{livePlan?.retainer_bank_verification_pending_at ? 'Pending — bank verification' : 'Bank payment clearing'}</Tag>}
                        {resendButton('tax_payment_confirmation')}
                      </SubStepRow>
                    )
                  })()}
                  {autoStep('Invoice and receipt created and emailed to client', livePlan?.retainer_invoice_email_sent === true, { at: livePlan?.retainer_invoice_email_sent_at, chip: reengageInvoiceChip, control: resendButton('tax_retainer_docs') })}
                  {autoStep('Retainer cleared - continuing (locked in, no further refund)', !!clientDecision, { at: livePlan?.post_review_client_decision_at })}
                  {!mirror && autoStep('Revenue share verified, member paid, member emailed', clientDecision ? revShareSettled : false, { na: !!clientDecision && zeroShare, chip: revshareChip, at: livePlan?.retainer_rev_email_sent_at || livePlan?.retainer_rev_completed_at })}
                </>
              )}
              {adminDecision === 'Continue - Revenue Share' && !reengagedAt && (
                <>
                  {!stopCancelled && autoStep('Email sent to client with Confirm + Refund buttons', !!emailSentAt, { at: emailSentAt, control: resendButton('tax_decision1') })}
                  {!stopCancelled && stallRows('post_review')}
                  {!clientDecision && autoStep('Waiting for client to confirm (click required)', false)}
                  {clientDecision === 'Refund' && refundRequestRows('Client requested a refund')}
                  {clientDecision === 'Auto-Locked' && (
                    <>
                      {autoStep('Auto-locked (legacy 24h flow)', true)}
                      {!mirror && autoStep('Revenue share verified, member paid, member emailed', revShareSettled, { na: zeroShare, chip: revshareChip, at: livePlan?.retainer_rev_email_sent_at || livePlan?.retainer_rev_completed_at })}
                    </>
                  )}
                  {clientDecision === 'Confirmed' && (
                    <>
                      {clientYesRows('Client confirmed Continue (clicked "Continue now")')}
                      {!mirror && autoStep('Revenue share verified, member paid, member emailed', revShareSettled, { na: zeroShare, chip: revshareChip, at: livePlan?.retainer_rev_email_sent_at || livePlan?.retainer_rev_completed_at })}
                    </>
                  )}
                  {/* A Continue client who answered from the REMINDER email. Until
                      2026-09-23 that reminder reused the Undecided buttons, whose
                      green one records 'Proceed' — a value a Continue email never
                      writes, so this branch had no line for it and a genuine click
                      rendered as nothing, revenue-share line included (Kenneth
                      Bollinger 30004-003, Ariann Sentino 59123-002). The reminder
                      now sends "Continue now", so this arm serves those historic
                      rows; a click before 2026-08-28 carries no timestamp. */}
                  {clientDecision === 'Proceed' && (
                    <>
                      {clientYesRows('Client confirmed Continue (from the reminder email)')}
                      {!mirror && autoStep('Revenue share verified, member paid, member emailed', revShareSettled, { na: zeroShare, chip: revshareChip, at: livePlan?.retainer_rev_email_sent_at || livePlan?.retainer_rev_completed_at })}
                    </>
                  )}
                </>
              )}
              {adminDecision === 'Undecided' && (
                <>
                  {autoStep('Email sent to client with two decision buttons', !!emailSentAt, { at: emailSentAt, control: resendButton('tax_decision1') })}
                  {stallRows('post_review')}
                  {!clientDecision && !reminderSentAt && autoStep('Waiting for client (2 business days before reminder)', false)}
                  {clientDecision === 'Proceed' && (
                    <>
                      {clientYesRows('Client clicked Proceed')}
                      {!mirror && autoStep('Revenue share verified, member paid, member emailed', revShareSettled, { na: zeroShare, chip: revshareChip, at: livePlan?.retainer_rev_email_sent_at || livePlan?.retainer_rev_completed_at })}
                    </>
                  )}
                  {clientDecision === 'Refund' && refundRequestRows('Client requested a refund')}
                </>
              )}
            </div>
          )}
        </div>
      )
    }

    if (isAllocTask(task)) {
      const green = '#1b9254'
      // TWO slots, filled independently: the Tax Planner who runs the plan and an
      // optional, persistent Team Member. Only the planner slot is "done".
      const allocatedId = livePlan?.tax_planner_id
      const teamMemberId = livePlan?.tax_team_member_id
      const activePlanners = taxPlanners.filter(pl => (pl.status ? String(pl.status).toLowerCase() === 'active' : true))
      // The selected planner: match by id (plan.tax_planner_id) first, falling
      // back to the stored name for legacy rows without an id. Team Members are
      // excluded from that fallback — the progress row still carries the name of
      // a team member who held the old single slot, and they are shown by the
      // team-member chip below, never as the tax planner.
      const selectedPlanner = (allocatedId != null ? taxPlanners.find(pl => String(pl.id) === String(allocatedId)) : null)
        || activePlanners.find(pl => pl.planner_role !== 'Team Member'
          && `${pl.first_name || ''} ${pl.last_name || ''}`.trim() === (p.status || ''))
      const selectedTeamMember = teamMemberId != null
        ? (taxPlanners.find(pl => String(pl.id) === String(teamMemberId)) || null)
        : null
      // Display name carries the certifications suffix; the stored value (p.status)
      // is the plain full name and is never rewritten from here.
      const allocatedName = selectedPlanner ? plannerDisplayName(selectedPlanner) : (p.status || livePlan?.tax_planner_name || '')
      const teamMemberName = selectedTeamMember ? plannerDisplayName(selectedTeamMember) : ''
      // Allocated means a real id in EITHER slot on the plan. Allocating the team
      // member is this step's whole job for an admin — the hand-off to a Tax
      // Planner happens afterwards, in the planner portal — so a team member alone
      // closes it. A legacy progress row holding only a name (a departed employee)
      // used to satisfy this and show green while the dropdown sat on "-- Select --",
      // which is why the name never counts on its own. Downstream steps still
      // require a real Tax Planner: that is taxPlannerAllocated's job, unchanged.
      const isAllocated = !!(allocatedId || teamMemberId)
      // The step's date is the day the TAX PLANNER went on (tax_planner_allocated_at,
      // the same stamp the planner review reminder counts from), not the day the
      // progress row was first written — that is the team member's date, and a
      // planner added later kept it. No planner yet, or a plan allocated before the
      // stamp existed (2026-09-28): the progress row's own date, as before.
      // Then the team member's own stamp, for a plan with no progress row.
      const allocDate = !isAllocated ? ''
        : (allocatedId && livePlan?.tax_planner_allocated_at)
          ? etDateOnly(livePlan.tax_planner_allocated_at)
          : (p.completed_date || etDateOnly(livePlan?.tax_team_member_allocated_at) || '')
      // The planner pill is the PLANNER slot's own chip — never the team member's,
      // whose name the progress row now echoes when they are the only holder.
      const plannerShown = !!(allocatedId || selectedPlanner)
      // The people on the plan are values, not tags: the value box (Jake 2026-11-28).
      const greenPill = answerBox()
      // Colors reuse the portal's tinted-pill idiom: green #1b9254 (positive),
      // red #e74c3c (No Stripe), amber #b45309 (Team Member).
      const teamMemberChip = answerBox()
      // Stripe status now comes from the planner's Tax Planning Group (member_type),
      // not the planner row. Connected only when the group has a Stripe account.
      const plannerGroup = selectedPlanner ? taxGroups.find(g => g.name === selectedPlanner.member_type) : null
      const groupConnected = !!(plannerGroup && (plannerGroup.stripe_account_id || '').trim())
      // Only the problem shows: a group with no Stripe account (Jake 2026-11-28 —
      // "Stripe Connected" on every allocated plan was noise).
      const plannerChips = (selectedPlanner && !plannerMode && !groupConnected) ? [
        { label: 'No Stripe', style: chipStyle('#e74c3c') },
      ] : []

      // Who may WRITE the allocation. In the portal that is the Team Member alone —
      // allocating the Tax Planner is their job, and an allocated planner has no
      // business re-cutting the allocation that put them there — so a Tax Planner
      // caller gets this one step read-only while the rest of their portal stays
      // editable. self_role is the backend's answer (tax_planner_portal_clients);
      // anything else, including a roster that has not loaded yet, reads read-only.
      const allocReadOnly = readOnly || (plannerMode && plannerSelfRole !== 'Team Member')

      if (allocReadOnly) {
        return (
          <div key={key} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '7px 0', borderBottom: '1px solid var(--vfo-border-soft)' }}>
            <StepDot done={!!(isAllocated)} color={green} />
            <span className="vfo-stepname" style={{ fontSize: '13px', color: 'var(--vfo-muted)', flex: 1, minWidth: '200px' }}>{stepName(task, phase)}</span>
            <StepRight date={<StepDate value={allocDate} readOnly />}>
              {/* The member view has no roster, so the team member's name rides on
                  the plan payload (tax_load_plans.team_member_name). */}
              {(selectedTeamMember || (teamMemberId != null && livePlan?.team_member_name)) && (
                <span style={teamMemberChip}>{teamMemberName || livePlan.team_member_name} — Team Member</span>
              )}
              {plannerShown
                ? <span style={greenPill}>{allocatedName || 'Allocated'}</span>
                : !selectedTeamMember && (
                  // The member view cannot load the planner roster (tax_planners_load
                  // is ADMIN_ONLY), so neither slot resolves to a person here. The
                  // slot columns still prove the allocation and the progress row
                  // still carries the holder's name — never "Not started" when a
                  // slot is filled.
                  isAllocated
                    ? <span style={greenPill}>{p.status || 'Allocated'}</span>
                    : null
                )}
            </StepRight>
          </div>
        )
      }

      // A person is addable only while THEIR slot is empty — one Tax Planner and
      // one Team Member, no more. The process decides what an ADMIN sees: their
      // job on this step is the team member, and the hand-off to a Tax Planner is
      // the team member's own job in the planner portal, so planners appear in the
      // admin dropdown only once a team member exists (admins can then place one
      // themselves if they need to). A portal caller has already reached that
      // point, so both roles are offered there from the start.
      const addable = activePlanners.filter(pl => {
        if (pl.planner_role === 'Team Member') return teamMemberId == null
        if (allocatedId) return false
        return plannerMode || teamMemberId != null
      })
      const pick = allocPick[key] || ''
      const removeBtn = (onClick, label) => (
        <button
          type="button"
          onClick={onClick}
          disabled={saving[key]}
          title={label}
          style={{ background: 'none', border: 'none', cursor: saving[key] ? 'default' : 'pointer', color: 'var(--vfo-muted)', fontSize: '13px', lineHeight: 1, padding: '0 2px' }}>&times;</button>
      )
      return (
        <div key={key} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '7px 0', borderBottom: '1px solid var(--vfo-border-soft)' }}>
          <StepDot done={!!(isAllocated)} color={green} />
          <span className="vfo-stepname" style={{ fontSize: '13px', color: isAllocated ? 'var(--vfo-muted)' : 'var(--vfo-ink)', flex: 1, minWidth: '200px' }}>{stepName(task, phase)}</span>
          <StepRight date={<StepDate value={allocDate} readOnly />}>
            {selectedTeamMember && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <span style={teamMemberChip}>{teamMemberName} — Team Member</span>
                {removeBtn(() => clearPlanner(task, true), 'Remove team member')}
              </span>
            )}
            {plannerShown && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                {/* The remove belongs to the NAME, so it sits with it — the Stripe
                    chip is a status annotation and follows both. */}
                <span style={greenPill}>{allocatedName || 'Allocated'}</span>
                {removeBtn(() => clearPlanner(task), 'Remove tax planner')}
                {plannerChips.map(c => <span key={c.label} style={c.style}>{c.label}</span>)}
              </span>
            )}
            {activePlanners.length === 0 ? (
              <span style={{ fontSize: '12px', color: 'var(--vfo-muted)' }}>No tax planners yet — add one under Tax Planners.</span>
            ) : addable.length > 0 && (
              <>
                <select
                  value={pick}
                  onChange={e => setAllocPick(prev => ({ ...prev, [key]: e.target.value }))}
                  disabled={saving[key]}
                  style={{ ...inputStyle, background: 'var(--vfo-card)', minWidth: '150px', borderColor: isAllocated ? `${green}66` : 'var(--vfo-border-strong)', color: isAllocated ? readable(green) : 'var(--vfo-ink)' }}>
                  <option value="">-- Select --</option>
                  {addable.map(pl => <option key={pl.id} value={String(pl.id)}>{plannerDisplayName(pl)}{pl.planner_role === 'Team Member' ? ' — Team Member' : ''}</option>)}
                </select>
                <button
                  type="button"
                  onClick={() => { const pl = addable.find(x => String(x.id) === pick); if (pl) allocatePlanner(task, pl) }}
                  disabled={saving[key] || !pick}
                  style={{ ...inputStyle, background: 'var(--vfo-card)', cursor: (saving[key] || !pick) ? 'default' : 'pointer', opacity: (saving[key] || !pick) ? 0.5 : 1, padding: '5px 12px' }}>Add</button>
              </>
            )}
            {/* The whole chain (allocate, save, reload) runs behind saving[key], so
                this covers the seconds where the chips have not moved yet. */}
            {saving[key] && <span style={{ fontSize: '11px', color: 'var(--vfo-muted)' }}>Saving...</span>}
          </StepRight>
        </div>
      )
    }

    if (task.status_options === 'specialist_select') return null

    if (task.name === 'Additional information required') {
      const infoRequired = p.status === 'Additional info required'
      const requestedAt = livePlan?.additional_info_requested_at
      const receivedAt = livePlan?.additional_info_received_at
      const done = !!receivedAt
      // What came back from the /tax-upload page, oldest first as appended
      // server-side: { text, at } for a written reply, { file, via, at } for an
      // upload (logged since 2026-10-26; earlier uploads left only receivedAt).
      const responses = Array.isArray(livePlan?.additional_info_responses) ? livePlan.additional_info_responses : []
      // What was ASKED, appended once per send by request-additional-info.ts.
      // Requests sent before that column existed are NULL and cannot be
      // recovered, so those rounds show no question text.
      const requests = Array.isArray(livePlan?.additional_info_requests) ? livePlan.additional_info_requests : []
      const rounds = additionalInfoRounds(requests, responses, requestedAt, receivedAt)
      const draft = declineDrafts[task.id] || {}
      const composeOpen = !!draft.composeOpen
      const sending = !!draft.sending
      const text = draft.text || ''
      const setDraft = (patch) => setDeclineDrafts(d => ({ ...d, [task.id]: { ...(d[task.id] || {}), ...patch } }))
      const clearDraft = () => setDeclineDrafts(d => { const n = { ...d }; delete n[task.id]; return n })
      const tdGreen = btnState(stepChoice, sending)
      const subDotColor = done ? '#1b9254' : requestedAt ? '#0095ff' : 'transparent'
      const subDotBorder = done ? '#1b9254' : requestedAt ? '#0095ff' : 'var(--vfo-border-mid)'
      async function sendRequest() {
        setDraft({ sending: true })
        try {
          const res = await callApi('automation_TAX_request_additional_info', { tax_plan_id: plan.id, requested_info: text })
          if (res?.error) { alert('Error: ' + res.error); setDraft({ sending: false }); return }
          clearDraft()
          await refreshLivePlan()
        } catch (err) {
          alert('Failed to send email: ' + (err?.message || 'unknown error'))
          setDraft({ sending: false })
        }
      }
      // The exchange as a history: for EVERY request, in order, the same three
      // rows — Request email sent to client / Additional information received /
      // Client explanation — holding only what came back after that request and
      // before the next one (additionalInfoRounds). A View button is the whole
      // affordance; the rows themselves are not clickable.
      const aiViewBtn = btnStep
      const entryPanel = (entries, render) => (
        <div style={{ marginLeft: '14px', marginBottom: '8px', padding: '12px 14px', background: 'var(--vfo-card)', borderRadius: '8px', border: '1px solid var(--vfo-border-chip)' }}>
          {entries.map((r, k) => (
            <div key={k} style={{ marginBottom: k === entries.length - 1 ? 0 : '10px' }}>
              <div style={{ fontSize: '11px', color: 'var(--vfo-muted)', marginBottom: '4px' }}>{formatDate(r?.at)}</div>
              <div style={{ padding: '10px 14px', borderRadius: '8px', border: '1px solid var(--vfo-border-strong)', background: 'var(--vfo-input)', color: 'var(--vfo-ink)', fontSize: '13px', fontFamily: 'Inter, sans-serif', whiteSpace: 'pre-wrap' }}>{render(r)}</div>
            </div>
          ))}
        </div>
      )
      const aiRow = (label, isGreen, at, expand = null) => {
        const open = !!(expand && expanded[expand.key])
        return (
          <div style={{ borderBottom: '1px solid var(--vfo-border-soft)' }}>
            <SubStepRow last done={isGreen} name={label} date={<StepDate value={isGreen ? at : ''} readOnly />}>
              {expand && (
                <button type="button" onClick={() => setExpanded(prev => ({ ...prev, [expand.key]: !prev[expand.key] }))} style={aiViewBtn}>{open ? 'Hide' : 'View'} {expand.noun}</button>
              )}
            </SubStepRow>
            {open && expand.panel}
          </div>
        )
      }
      const roundRows = (round, i) => {
        const hasFile = round.replies.some(r => r.file)
        const hasText = round.replies.some(r => !r.file)
        // Received = the latest thing back after this request; a pre-2026-10-26
        // upload left only the plan's received stamp, which counts for the
        // latest request alone. One row whatever came back (Jake, 2026-10-26:
        // a separate explanation row read as still waiting when a file was all
        // that was needed), labelled with what it was.
        const receivedOn = round.replies[round.replies.length - 1]?.at || round.receivedAt || null
        const kind = hasFile && hasText ? 'file + written reply' : hasFile ? 'file' : hasText ? 'written reply' : null
        const key = `addinfo_${task.id}_${i}`
        return (
          <div key={key} style={{ marginTop: i === 0 ? 0 : '10px' }}>
            {rounds.length > 1 && <div style={{ fontSize: '10.5px', fontWeight: 700, color: 'var(--vfo-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', padding: '2px 0' }}>Request {i + 1}</div>}
            {aiRow('Request email sent to client', true, round.at,
              round.text ? { key: `${key}_req`, noun: 'request', panel: entryPanel([{ at: round.at, text: round.text }], r => r.text) } : null)}
            {aiRow(<>Additional information received{kind && <span style={{ color: 'var(--vfo-muted)' }}> — {kind}</span>}</>, !!receivedOn, receivedOn,
              round.replies.length > 0
                ? { key: `${key}_reply`, noun: 'reply', panel: entryPanel(round.replies, r => r.file ? `Uploaded a file: ${r.file} (saved to the client's Vault)` : `Wrote: ${r.text || '—'}`) }
                : null)}
          </div>
        )
      }
      return (
        <div key={key}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '7px 0', borderBottom: '1px solid var(--vfo-border-soft)' }}>
            <StepDot done={!!(isDone)} color={statusColor} />
            <span className="vfo-stepname" style={{ fontSize: '13px', color: isDone ? 'var(--vfo-muted)' : 'var(--vfo-ink)', flex: 1, minWidth: '200px' }}>{stepName(task, phase)}</span>
            <StepRight date={<StepDate value={p.completed_date || ''} readOnly />}>
              <LockedControl locked={addlInfoLocked && !readOnly} hint={ADDL_INFO_LOCKED_HINT}>
                <select value={p.status || ''} onChange={e => saveTask(task.id, e.target.value, p.completed_date, taxSpecialistId)} disabled={saving[key] || addlInfoLocked} style={{ ...inputStyle, background: 'var(--vfo-card)', minWidth: '150px', borderColor: isDone ? `${statusColor}66` : 'var(--vfo-border-strong)', color: isDone ? readable(statusColor) : 'var(--vfo-ink)', cursor: addlInfoLocked ? 'not-allowed' : undefined }}>
                  <option value="">-- Select --</option>
                  {(task.status_options || '').split('|').map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </LockedControl>
            </StepRight>
          </div>
          {infoRequired && (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '7px 0', borderBottom: '1px solid var(--vfo-border-soft)', flexWrap: 'wrap' }}>
                <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: subDotColor, flexShrink: 0, border: `1.5px solid ${subDotBorder}` }} />
                <span className="vfo-stepname" style={{ fontSize: '13px', color: (done || requestedAt) ? 'var(--vfo-muted)' : 'var(--vfo-ink)', flex: 1, minWidth: '200px' }}>Request additional information{!(readOnly || plannerMode) && <span style={{ marginLeft: '8px' }}><StepEmailsChip pipeline="TAX" title={taxDisplayName(task.name)} templates={[{ name: 'TAX_request_additional_info', when: 'Asks the client to open a secure page, read the request and respond (the request is not in the email)' }]} context={emailCtx} /></span>}</span>
                {(readOnly || addlInfoLocked) ? (
                  done
                    ? <span style={answerStyle('#1b9254')}>Information received — {formatDate(receivedAt)}</span>
                    : requestedAt ? <span style={answerStyle('#0095ff')}>Email sent — {formatDate(requestedAt)}</span> : null
                ) : (
                  <button disabled={sending} onClick={() => setDraft({ composeOpen: !composeOpen })} style={tdGreen} title="Drafts a Gmail to the client requesting additional information with a secure upload link.">{requestedAt ? 'Resend request email' : 'Send email to request additional information'}</button>
                )}
                <StepDate value={requestedAt ? requestedAt : ''} readOnly />
              </div>
              {composeOpen && !readOnly && !addlInfoLocked && (
                <div style={{ marginLeft: '18px', marginBottom: '8px', padding: '14px 16px', background: 'var(--vfo-tint)', borderRadius: '10px', border: '1px solid var(--vfo-tint-deep)', fontFamily: 'Inter, sans-serif' }}>
                  <div style={{ fontSize: '11px', color: 'var(--vfo-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '8px' }}>
                    Your request
                  </div>
                  <textarea
                    value={text}
                    onChange={e => setDraft({ text: e.target.value })}
                    placeholder="List the additional information you need from the client."
                    disabled={sending}
                    style={{ width: '100%', minHeight: '90px', padding: '10px 12px', borderRadius: '6px', border: '1px solid rgba(0,149,255,0.4)', background: 'rgba(0,149,255,0.06)', color: 'var(--vfo-ink)', fontFamily: 'Inter, sans-serif', fontSize: '13px', lineHeight: '1.55', boxSizing: 'border-box', resize: 'vertical' }}
                  />
                  <div style={{ marginTop: '14px', display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                    <button disabled={sending} onClick={clearDraft} style={btnState(btnStep, sending)}>Cancel</button>
                    <button disabled={sending || !text.trim()} onClick={sendRequest} style={btnState(stepSend, sending || !text.trim())}>{sending ? 'Sending…' : 'Send'}</button>
                  </div>
                </div>
              )}
              {/* Client explanation lives INSIDE this block, not as a sibling
                  step: the ask, the receipt and the reply are one exchange and
                  read as one. The guard therefore also opens on responses so a
                  reply can never be orphaned by a missing requested-at stamp. */}
              {(requestedAt || responses.length > 0) && (
                <div style={{ padding: '7px 0', borderBottom: '1px solid var(--vfo-border-soft)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
                    <StepDot done={!!(done)} color={'#1b9254'} />
                    <span className="vfo-stepname" style={{ fontSize: '13px', color: 'var(--vfo-ink)', flex: 1, minWidth: '200px', fontWeight: '600' }}>{AUTO_STEP_LABEL}</span>
                  </div>
                  <div style={{ marginLeft: isPhone ? 0 : '18px', padding: isPhone ? '8px 10px' : '8px 14px', background: 'var(--vfo-tint)', borderRadius: '8px', border: '1px solid var(--vfo-border-chip)' }}>
                    {rounds.map(roundRows)}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )
    }

    const isSpecIntroTask = task.name === 'VFO specialist introductions / discussions'
    const isConfirmReadyImplTask = task.name === 'Confirm ready for implementation'
    let isGreyedOut = false
    let greyNote = ''
    if ((isSpecIntroTask || isConfirmReadyImplTask) && decision2Status === 'Move to Implementation') {
      isGreyedOut = true
      greyNote = 'Due Diligence Skipped - Moved to Implementation'
    }

    // The $250 Tax Planning Team leg of the $500 deposit. It rides THIS step's
    // Proceed since 2026-09-21 (it used to ride the Green/Red Light Proceed), so
    // the chip reports beside the decision that fires it. Admin-only: it is
    // VFO's own money movement, the same reason PricingSplitCard is hidden from
    // readOnly/plannerMode.
    const showTeamShareChip = task.name === 'Tax planner review complete'
      && isTaxProgram && !(readOnly || plannerMode)
      && p.status === 'Proceed with tax planning'
    // An answered review is final (save-task.ts refuses a change): Proceed has
    // forwarded the $250 team share and Stop opens the deposit refund.
    const reviewLocked = task.name === 'Tax planner review complete' && addlInfoLocked
    return (
      <div key={key} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '7px 0', borderBottom: '1px solid var(--vfo-border-soft)', opacity: isGreyedOut ? 0.3 : 1, pointerEvents: isGreyedOut ? 'none' : undefined }}>
        <StepDot done={!!(isDone)} color={statusColor} />
        <span className="vfo-stepname" style={{ fontSize: '13px', color: isDone ? 'var(--vfo-muted)' : 'var(--vfo-ink)', flex: 1, minWidth: '200px' }}>{stepName(task, phase, spec)}{greyNote && <span style={{ fontSize: '11px', color: '#e06717', fontWeight: 600, marginLeft: '8px' }}>({greyNote})</span>}</span>
        <StepRight date={<StepDate value={p.completed_date || ''} readOnly />}>
          {showTeamShareChip && depositTeamChip(livePlan?.deposit_team_share_status, livePlan?.international_tax === true)}
          <LockedControl locked={reviewLocked && !readOnly} hint={REVIEW_LOCKED_HINT}>
            <select value={p.status || ''} onChange={e => saveTask(task.id, e.target.value, p.completed_date, taxSpecialistId)} disabled={saving[key] || reviewLocked} style={{ ...inputStyle, background: 'var(--vfo-card)', minWidth: '150px', borderColor: isDone ? `${statusColor}66` : 'var(--vfo-border-strong)', color: isDone ? readable(statusColor) : 'var(--vfo-ink)', cursor: reviewLocked ? 'not-allowed' : undefined }}>
              <option value="">-- Select --</option>
              {(task.status_options || '').split('|').map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </LockedControl>
        </StepRight>
      </div>
    )
  }

  const tax5aNoteCount = (notes || []).filter(n => n.phase_name === TAX5A_PHASE && n.tab_name === 'Tax Priorities' && noteInScope(n, noteScope)).length
  const tax5bNoteCount = (notes || []).filter(n => n.phase_name === TAX5B_PHASE && n.tab_name === 'Tax Priorities' && noteInScope(n, noteScope)).length
  const tax5Expanded = expanded['tax5'] !== undefined ? expanded['tax5'] : (tax5State !== 'done')

  const planState = heroTotalTasks > 0 && heroDoneTasks >= heroTotalTasks ? 'completed' : heroDoneTasks > 0 ? 'in progress' : 'not started'
  return (
    // vfo-track: the phone-only text floor in index.css (its 10px chips read 11px).
    <div className="vfo-track">
      <BackLink onClick={onBack}>Back to Tax Plans</BackLink>
      <TrackHero
        eyebrow={programName}
        title={planTitle(planNow)}
        meta={<>
          <span>Started {formatDate(plan.created_at) || ''}</span>
          {planNow.tax_route === 'direct' && <DirectPill />}
        </>}
        completed={heroDoneTasks}
        total={heroTotalTasks}
        steps={heroSteps}
        bar={false}
        action={(canChangeStatus || !readOnly || stepsLocked) && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            <PlanStatusTag plan={planNow} state={planState} />
          </div>
        )}
      />
      <PlanStatusBanner plan={planNow} state={planState} info={statusInfo} canChange={canChangeStatus} onPick={setStatusModal} />
      {statusModal && (
        <ChangeStatusModal plan={planNow} client={client} act={act} initialTo={statusModal} onClose={() => setStatusModal('')}
          onSaved={(saved, extra) => {
            if (saved) setLivePlan(p => ({ ...(p || plan), ...saved }))
            onTaxStatusChange?.()
            if (extra?.lost) window.location.reload()
            else refreshLivePlan()
          }} />
      )}
      {reengageOpen && (
        <ReengageModal plan={livePlan || plan} clientName={client ? `${client.first_name || ''} ${client.last_name || ''}`.trim() : ''}
          onClose={() => setReengageOpen(false)}
          onDone={() => { onTaxStatusChange?.(); refreshLivePlan() }} />
      )}

      {/* Order at the top of the plan (Jake, 2026-09-25): Tax Planning Form,
          Tax Planning Route, Pricing & revenue split. The personal form link
          (admin view only, 2026-10-09) sits above the form it collects. */}
      {!readOnly && !plannerMode && !directMode && plan.program_id !== 4 && taxIntakeLoaded && !taxIntake && <PersonalTaxFormLink taxPlanId={plan.id} />}
      <TaxIntakeCard
        intake={taxIntake}
        questions={taxIntakeQuestions}
        earlier={earlierForms}
        clientId={clientId}
        planId={plan.id}
        // Edit: admins, and in the planner portal only the plan's allocated Tax
        // Planner or Team Member (the server re-checks both). Members never.
        canEdit={plannerMode
          ? plannerSelfId != null && (Number(livePlan?.tax_planner_id) === plannerSelfId || Number(livePlan?.tax_team_member_id) === plannerSelfId)
          : !readOnly}
        onSaved={(answers, answerEdits) => setTaxIntake(prev => prev ? { ...prev, answers, answer_edits: answerEdits } : prev)}
      />

      <TaxRouteCard
        rapid={!!(livePlan || plan)?.rapid_route}
        international={(livePlan || plan)?.international_tax === true}
        canSwitch={(!readOnly || directMode) && !plannerMode && !roiSkipped && !(livePlan || plan)?.ready_for_tax3_decision && !stepsLocked}
        busy={routeBusy}
        onChange={async (next) => {
          if (routeBusy || next === !!(livePlan || plan)?.rapid_route) return
          setRouteBusy(true)
          try {
            const res = await callApi(act('tax_set_rapid_route'), { tax_plan_id: plan.id, rapid_route: next })
            if (res?.error) alert(`Error: ${res.error}`)
            await refreshLivePlan()
          } catch (err) {
            alert(`Error: ${err?.message || err}`)
          } finally {
            setRouteBusy(false)
          }
        }}
      />

      {/* ADMIN (VFOS/ERT) SURFACE ONLY — this exposes VFO's own cut, so it is not
          rendered at all in the member view (readOnly) or the tax-planner portal
          (plannerMode), rather than being shown to them read-only. Every admin may
          READ it; only the superadmin gets the Edit button, and tax_update_split
          re-checks that server-side. Rendered regardless of tax_decision, because the
          Tax 3 cascade that used to be the only home for the fee amounts and the split
          is gated on it — and migrated clients never have one. */}
      {!readOnly && !plannerMode && (
        <PricingSplitCard
          plan={livePlan}
          plannerName={(() => {
            const pl = taxPlanners.find(x => String(x.id) === String(livePlan?.tax_planner_id))
            return pl ? plannerPlainName(pl) : ''
          })()}
          isSuperadmin={!!getSession()?.is_superadmin}
          onSaved={refreshLivePlan}
        />
      )}

      {/* Questions for the client (2026-10-15): the only way to ask the client
          anything once the review is answered and "Additional information
          required" has locked. Admin, planner portal and the Direct member. */}
      {addlInfoLocked && !stepsLocked && (!readOnly || directMode) && (
        <ClientQuestionsCard planId={plan.id} act={act} />
      )}

      {phasesBeforeSpec.map((phase, phaseIdx) => {
        const state = getPhaseState(phase)
        const isExpanded = expanded[phase.id] !== undefined ? expanded[phase.id] : (state === 'active')
        const tasks = phase.program_client_tasks || []
        let nonAutoTasks = tasks.filter(t => t.status_options !== 'auto')
        if (phase.name === 'Tax 1 - Diagnostic') {
          nonAutoTasks = nonAutoTasks.filter(t => !['Email to obtain information required sent', 'Information received', 'Information passed to VFO-L'].includes(t.name))
        }
        nonAutoTasks = nonAutoTasks.filter(t => !isStepExcluded(t))
        // Same rule as the hero count and the phase pills — isTaskStatused owns every
        // "this step doesn't live in client_tax_progress" special case in one place.
        const doneTasks = nonAutoTasks.filter(isTaskStatused).length
        const borderColor = state === 'done' ? 'rgba(27,146,84,0.3)' : state === 'active' ? 'rgba(0,149,255,0.4)' : 'var(--vfo-border)'
        const dotColor = state === 'done' ? '#1b9254' : state === 'active' ? '#0095ff' : 'transparent'
        const titleColor = state === 'active' ? 'var(--vfo-primary)' : 'var(--vfo-heading)'
        return (
          <PhaseCard
            key={phase.id}
            number={phaseBadgeToken(phase.name)}
            state={state}
            name={taxDisplayName(phase.name)}
            done={doneTasks}
            total={doneTasks < nonAutoTasks.length ? nonAutoTasks.length : null}
            open={isExpanded}
            onToggle={() => setExpanded(p => ({ ...p, [phase.id]: !isExpanded }))}
            notes={(!readOnly || memberNotes) && <PhaseNotesButton count={(notes || []).filter(n => n.phase_name === phase.name && n.tab_name === 'Tax Priorities' && noteInScope(n, noteScope)).length} isOpen={expanded[`notes_${phase.id}`]} onClick={() => setExpanded(p => ({ ...p, [`notes_${phase.id}`]: !p[`notes_${phase.id}`] }))} />}
            notesPanel={(!readOnly || memberNotes) && expanded[`notes_${phase.id}`] && <PhaseNotesPanel memberMode={!!memberNotes} canAdd={!memberNotes || !!memberCanAdd} clientId={clientId} phaseName={phase.name} tabName="Tax Priorities" programName={programName} notes={notes} onNotesChange={onNotesChange} scope={noteScope} />}
          >
            {tasks.map(task => renderTask(task, phase))}
          </PhaseCard>
        )
      })}

      {(tax5aPhase || tax5bPhase) && (() => {
        // The two stored "Tax 5" phases (Specialist Allocation / Post Allocation)
        // render as ONE numbered card, so the badge matches the title on both
        // programs. Each half keeps its own status pill, notes thread and lock
        // state as a sub-section inside.
        const t5Border = tax5State === 'done' ? 'rgba(27,146,84,0.3)' : tax5State === 'active' ? 'rgba(0,149,255,0.4)' : 'var(--vfo-border)'
        const subHeader = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap', paddingBottom: '8px', marginBottom: '10px', borderBottom: '1px solid var(--vfo-border-soft)' }
        const subTitle = { fontFamily: 'Inter, sans-serif', fontSize: '11px', fontWeight: 800, color: 'var(--vfo-muted)', textTransform: 'uppercase', letterSpacing: '1px' }
        const toggle5 = () => setExpanded(p => ({ ...p, tax5: !tax5Expanded }))
        return (
        <PhaseCard
          number="5"
          state={tax5State}
          name="Tax 5 - Education & DD"
          open={tax5Expanded}
          onToggle={toggle5}
          notes={(!readOnly || memberNotes) && <PhaseNotesButton count={tax5aNoteCount + tax5bNoteCount} isOpen={expanded['notes_tax5']} onClick={() => setExpanded(p => ({ ...p, ['notes_tax5']: !p['notes_tax5'] }))} />}
          /* One notes thread for the whole merged card: written under the
             Specialist Allocation phase, read across both stored phases so any
             note previously filed under Post Allocation still shows. */
          notesPanel={(!readOnly || memberNotes) && expanded['notes_tax5'] && <PhaseNotesPanel memberMode={!!memberNotes} canAdd={!memberNotes || !!memberCanAdd} clientId={clientId} phaseName={TAX5A_PHASE} phaseNames={[TAX5A_PHASE, TAX5B_PHASE]} tabName="Tax Priorities" programName={programName} notes={notes} onNotesChange={onNotesChange} scope={noteScope} />}
        >
          {tax5aPhase && (
          <div style={{ marginBottom: tax5bPhase ? '20px' : 0 }}>
            <div style={subHeader}>
              <span style={subTitle}>Specialist Allocation</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <PhasePill state={tax5aHeroState} />
                {!readOnly && !stepsLocked && (
                  <button onClick={() => setShowAddSpec(!showAddSpec)} style={btnPrimary}>+ Add Specialist</button>
                )}
              </div>
            </div>
            {showAddSpec && !stepsLocked && (
              <div style={{ padding: '12px', background: 'var(--vfo-tint)', borderRadius: '8px', marginBottom: '12px' }}>
                <select value={newSpecId} onChange={e => setNewSpecId(e.target.value)} style={{ ...inputStyle, background: 'var(--vfo-card)', width: '100%', marginBottom: '8px', padding: '8px 12px' }}>
                  <option value="">-- Select Specialist --</option>
                  {/* `specialists` is the Tax-Planning-ecosystem roster carrying
                      the display `label` ("<tax short bio> - <name>"); see
                      taxSpecialistOptions. Option value stays the expert id. */}
                  {specialists.filter(s => !taxSpecialists.some(ts => ts.expert_id === s.id)).map(s => <option key={s.id} value={s.id}>{s.label || s.name}</option>)}
                  {/* Permanent trailing entry, after every real specialist and
                      outside the dedupe filter — `specialists` is already the
                      effective list (admin roster or planner roster), so this
                      shows on both surfaces and stays repeatable. */}
                  <option value={OTHER_SPEC_VALUE}>Custom</option>
                </select>
                {newSpecId === OTHER_SPEC_VALUE && (
                  <input value={newCustomName} onChange={e => setNewCustomName(e.target.value)} maxLength={80} placeholder={'Strategy - Name — saved as "Custom - Strategy - Name"'} style={{ ...inputStyle, background: 'var(--vfo-card)', width: '100%', marginBottom: '8px', padding: '8px 12px', boxSizing: 'border-box' }} />
                )}
                <div style={{ display: 'flex', gap: '8px' }}>
                  {(() => { const blocked = newSpecId === OTHER_SPEC_VALUE && !newCustomName.trim(); return (
                    <button onClick={addSpecialist} disabled={blocked} style={btnState(btnPrimary, blocked)}>Add</button>
                  ) })()}
                  <button onClick={() => { setShowAddSpec(false); setNewCustomName('') }} style={{ padding: '6px 16px', borderRadius: '6px', border: '1px solid var(--vfo-border-mid)', background: 'transparent', color: 'var(--vfo-muted)', fontSize: '12px', cursor: 'pointer' }}>Cancel</button>
                </div>
              </div>
            )}
            {taxSpecialists.length === 0 && !showAddSpec && (
              <TrackEmpty inline>No specialists allocated yet.</TrackEmpty>
            )}
            {taxSpecialists.map(spec => {
              const allocateTask = tax5aTasks.find(t => t.status_options === 'specialist_select')
              const specTasks = tax5aTasks.filter(t => t.status_options !== 'specialist_select')
              const specExpKey = `spec_${spec.id}`
              const allSpecDone = specTasks.every(t => localProgress[`${t.id}_${spec.id}`]?.status)
              const isSpecExpanded = expanded[specExpKey] !== undefined ? expanded[specExpKey] : !allSpecDone
              // Header pill reflects this specialist's 'Confirm ready for
              // implementation' answer (client_tax_specialists.status is never
              // written, so the legacy stopped branch is kept but inert).
              const confirmSt = confirmReadyTask ? localProgress[`${confirmReadyTask.id}_${spec.id}`]?.status : ''
              const specPill = spec.status === 'stopped' ? { label: 'Stopped', hex: '#e74c3c', rgb: '231,76,60' }
                : confirmSt === 'Yes' ? { label: 'Ready', hex: '#1b9254', rgb: '27,146,84' }
                : confirmSt === 'Undecided' ? { label: 'Undecided', hex: '#e06717', rgb: '224,103,23' }
                : confirmSt === 'No' ? { label: 'Not Proceeding', hex: '#e74c3c', rgb: '231,76,60' }
                : null
              return (
                <div key={spec.id} style={{ background: 'var(--vfo-tint)', border: '1px solid var(--vfo-tint-deep)', borderRadius: '8px', marginBottom: '8px', overflow: 'hidden' }}>
                  <div onClick={() => setExpanded(p => ({ ...p, [specExpKey]: !isSpecExpanded }))} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 14px', cursor: 'pointer' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      {renameDrafts[spec.id] !== undefined ? (
                        <span onClick={e => e.stopPropagation()} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                          <span style={{ fontSize: '14px', fontWeight: '600', color: 'var(--vfo-ink)' }}>Custom -</span>
                          <input
                            autoFocus
                            value={renameDrafts[spec.id]}
                            onClick={e => e.stopPropagation()}
                            onChange={e => setRenameDrafts(p => ({ ...p, [spec.id]: e.target.value }))}
                            onBlur={() => saveRename(spec)}
                            onKeyDown={e => {
                              if (e.key === 'Enter') { e.preventDefault(); e.target.blur() }
                              if (e.key === 'Escape') { e.preventDefault(); setRenameDrafts(p => { const n = { ...p }; delete n[spec.id]; return n }) }
                            }}
                            maxLength={80}
                            style={{ ...strategyInputStyle, fontSize: '13px', fontWeight: 600 }}
                          />
                        </span>
                      ) : (
                        <>
                          <span style={{ fontSize: '14px', fontWeight: '600', color: 'var(--vfo-ink)' }}>{specDisplayName(spec)}</span>
                          {!readOnly && !stepsLocked && spec.expert_id == null && (
                            <span onClick={e => { e.stopPropagation(); setRenameDrafts(p => ({ ...p, [spec.id]: customTypedName(spec) })) }}
                              title="Edit the typed name" style={{ fontSize: '11px', fontWeight: 500, color: '#0095ff', cursor: 'pointer' }}>Edit</span>
                          )}
                        </>
                      )}
                      {!readOnly && !plannerMode && !stepsLocked ? (
                        <span onClick={e => e.stopPropagation()} style={{ display: 'inline-flex' }}>
                          <input
                            value={strategyDrafts[spec.id] !== undefined ? strategyDrafts[spec.id] : (spec.strategy || '')}
                            onClick={e => e.stopPropagation()}
                            onChange={e => setStrategyDrafts(p => ({ ...p, [spec.id]: e.target.value }))}
                            onBlur={() => saveStrategy(spec)}
                            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur() } }}
                            maxLength={500}
                            placeholder="Enter Strategy"
                            style={strategyInputStyle}
                          />
                        </span>
                      ) : (spec.strategy ? <span style={strategyTextStyle}>{spec.strategy}</span> : null)}
                      <span style={{ fontSize: '11px', padding: '3px 10px', borderRadius: '999px', background: specPill ? `rgba(${specPill.rgb},0.15)` : 'var(--vfo-tint)', color: specPill ? specPill.hex : 'var(--vfo-muted)', border: `1px solid ${specPill ? `rgba(${specPill.rgb},0.3)` : 'var(--vfo-border-chip)'}` }}>{specPill ? specPill.label : 'Pending Decision'}</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      {(!readOnly || memberNotes) && <PhaseNotesButton count={specNotesCount(spec)} isOpen={expanded[`notes_spec_${spec.id}`]} onClick={() => setExpanded(p => ({ ...p, [`notes_spec_${spec.id}`]: !p[`notes_spec_${spec.id}`] }))} />}
                      {!readOnly && !stepsLocked && (
                        <span onClick={e => { e.stopPropagation(); removeSpecialist(spec) }} style={{ fontSize: '11px', fontWeight: 500, color: '#e74c3c', cursor: removingSpec[spec.id] ? 'not-allowed' : 'pointer', opacity: removingSpec[spec.id] ? 0.6 : 1 }}>
                          {removingSpec[spec.id] ? 'Removing...' : 'Remove'}
                        </span>
                      )}
                      <span style={{ color: 'var(--vfo-muted)', fontSize: '10px', transform: isSpecExpanded ? 'rotate(180deg)' : 'none', display: 'inline-block', transition: 'transform 0.2s' }}>▼</span>
                    </div>
                  </div>
                  {(!readOnly || memberNotes) && expanded[`notes_spec_${spec.id}`] && <PhaseNotesPanel memberMode={!!memberNotes} canAdd={!memberNotes || !!memberCanAdd} clientId={clientId} phaseName={specPhaseName(spec)} tabName="Tax Priorities" programName={programName} notes={notes} onNotesChange={onNotesChange} scope={noteScope} />}
                  {isSpecExpanded && (
                    <div style={{ borderTop: '1px solid var(--vfo-border-soft)', padding: '8px 14px' }}>
                      {allocateTask && (
                        <StepRow done name="Allocate to VFO Specialist" date={null} />
                      )}
                      {specTasks.map(task => renderTask(task, tax5aPhase, spec.id))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
          )}
          {tax5bPhase && (
          <div>
            <div style={subHeader}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <span style={subTitle}>Post Allocation</span>
              </div>
              <PhasePill state={tax5bState} />
            </div>
            {(tax5bPhase.program_client_tasks || []).map(task => renderTask(task, tax5bPhase))}
          </div>
          )}
        </PhaseCard>
        )
      })()}

      {phasesAfterSpec.map((phase, phaseIdx) => {
        const state = getPhaseState(phase)
        const isExpanded = expanded[phase.id] !== undefined ? expanded[phase.id] : (state === 'active')
        const tasks = phase.program_client_tasks || []
        const nonAutoTasks = tasks.filter(t => t.status_options !== 'auto')
        // Every task here is answered once per allocated specialist, so the pill
        // counts specialists x tasks, not tasks.
        const totalTasks = taxSpecialists.length * nonAutoTasks.length
        const doneTasks = taxSpecialists.reduce((s, spec) => s + nonAutoTasks.filter(t => !!localProgress[`${t.id}_${spec.id}`]?.status).length, 0)
        const borderColor = state === 'done' ? 'rgba(27,146,84,0.3)' : state === 'active' ? 'rgba(0,149,255,0.4)' : 'var(--vfo-border)'
        const dotColor = state === 'done' ? '#1b9254' : state === 'active' ? '#0095ff' : 'transparent'
        const titleColor = state === 'active' ? 'var(--vfo-primary)' : 'var(--vfo-heading)'
        return (
          <PhaseCard
            key={phase.id}
            number={phaseBadgeToken(phase.name)}
            state={state}
            name={taxDisplayName(phase.name)}
            nameAfter={!readOnly && !tax6Unlocked && (
              <span style={{ display: 'flex', alignItems: 'center', gap: '6px', ...lockedHintStyle }}>
                <LockedIcon />
                Locked until the Implementation decision and its Automated steps are complete
              </span>
            )}
            done={doneTasks}
            total={doneTasks < totalTasks ? totalTasks : null}
            open={isExpanded}
            onToggle={() => setExpanded(p => ({ ...p, [phase.id]: !isExpanded }))}
            notes={(!readOnly || memberNotes) && <PhaseNotesButton count={(notes || []).filter(n => n.phase_name === phase.name && n.tab_name === 'Tax Priorities' && noteInScope(n, noteScope)).length} isOpen={expanded[`notes_${phase.id}`]} onClick={() => setExpanded(p => ({ ...p, [`notes_${phase.id}`]: !p[`notes_${phase.id}`] }))} />}
            notesPanel={(!readOnly || memberNotes) && expanded[`notes_${phase.id}`] && <PhaseNotesPanel memberMode={!!memberNotes} canAdd={!memberNotes || !!memberCanAdd} clientId={clientId} phaseName={phase.name} tabName="Tax Priorities" programName={programName} notes={notes} onNotesChange={onNotesChange} scope={noteScope} />}
          >
                {taxSpecialists.length === 0 && (
                  <TrackEmpty inline>No specialists allocated yet.</TrackEmpty>
                )}
                {taxSpecialists.map(spec => {
                  const specExpKey = `tax6_spec_${spec.id}`
                  const specDoneCount = nonAutoTasks.filter(t => !!localProgress[`${t.id}_${spec.id}`]?.status).length
                  const specTaskCount = nonAutoTasks.length
                  const allSpecDone = specTaskCount > 0 && specDoneCount === specTaskCount
                  const specStopped = nonAutoTasks.some(t => localProgress[`${t.id}_${spec.id}`]?.status === 'Stopped')
                  const isSpecExpanded = expanded[specExpKey] !== undefined ? expanded[specExpKey] : !allSpecDone
                  return (
                    <div key={spec.id} style={{ background: 'var(--vfo-tint)', border: '1px solid var(--vfo-tint-deep)', borderRadius: '8px', marginBottom: '8px', overflow: 'hidden' }}>
                      {/* A long specialist name wraps onto more lines (as on the Tax 5 card);
                          the strategy, the pill and Notes keep their full width. */}
                      <div onClick={() => setExpanded(p => ({ ...p, [specExpKey]: !isSpecExpanded }))} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', padding: '10px 14px', cursor: 'pointer' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: '1 1 auto', minWidth: 0 }}>
                          <span style={{ fontSize: '14px', fontWeight: '600', color: 'var(--vfo-ink)', flex: '0 1 auto', minWidth: 0 }}>{specDisplayName(spec)}</span>
                          {spec.strategy && <span style={{ ...strategyTextStyle, flexShrink: 0 }}>{spec.strategy}</span>}
                          {specStopped && <Tag color="#e74c3c">Stopped</Tag>}
                          {!specStopped && !allSpecDone && specDoneCount > 0 && <Tag color="#0095ff">In progress · {specDoneCount}/{specTaskCount}</Tag>}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexShrink: 0 }}>
                          {(!readOnly || memberNotes) && <PhaseNotesButton count={specNotesCount(spec)} isOpen={expanded[`notes_tax6_spec_${spec.id}`]} onClick={() => setExpanded(p => ({ ...p, [`notes_tax6_spec_${spec.id}`]: !p[`notes_tax6_spec_${spec.id}`] }))} />}
                          <span style={{ color: 'var(--vfo-muted)', fontSize: '10px', transform: isSpecExpanded ? 'rotate(180deg)' : 'none', display: 'inline-block', transition: 'transform 0.2s' }}>▼</span>
                        </div>
                      </div>
                      {(!readOnly || memberNotes) && expanded[`notes_tax6_spec_${spec.id}`] && <PhaseNotesPanel memberMode={!!memberNotes} canAdd={!memberNotes || !!memberCanAdd} clientId={clientId} phaseName={specPhaseName(spec)} tabName="Tax Priorities" programName={programName} notes={notes} onNotesChange={onNotesChange} scope={noteScope} />}
                      {isSpecExpanded && (
                        <div style={{ borderTop: '1px solid var(--vfo-border-soft)', padding: '8px 14px' }}>
                          {tasks.map(task => renderTask(task, phase, spec.id))}
                        </div>
                      )}
                    </div>
                  )
                })}
          </PhaseCard>
        )
      })}
    </div>
  )
}

// mirror (Client Mirroring, L5): a member viewing a client mirrored to them -
// always with readOnly; the server masks every money value and this hides the
// fee schedule, entered pricing, revenue-share rows, refund amount and PI id.
function TaxPrioritiesTab({ clientId, programId, programName, client, specialists, ecosystems = [], readOnly = false, memberNotes = false, memberCanAdd = false, mirror = false, notes = [], onNotesChange, initialPlanId = null, openSinglePlan = false, plannerMode = false, directMode = false, onPlanInOtherProgram = null, initialNoteId = null, onTaxStatusChange = null }) {
  const [taxPlans, setTaxPlans] = useState([])
  const [phases, setPhases] = useState([])
  const [loading, setLoading] = useState(true)
  const [selectedPlan, setSelectedPlan] = useState(null)
  const [taxEnabled, setTaxEnabled] = useState(false)
  const [allProgress, setAllProgress] = useState({})
  // Each plan's allocated specialists, for the list's per-specialist Tax 5a / Tax 6
  // counts (the same set the plan view's hero counts over).
  const [allSpecialists, setAllSpecialists] = useState({})
  // Each plan's phase, next step and last status change (tax_load_plans details).
  const [summaries, setSummaries] = useState({})
  // An open plan under the client's OTHER tax program also blocks a new one.
  const [openElsewhere, setOpenElsewhere] = useState(null)
  const [startOpen, setStartOpen] = useState(false)
  const [yearPlan, setYearPlan] = useState(null)
  const [plannerExperts, setPlannerExperts] = useState([])
  const autoSelectedRef = useRef(false)
  // Planners never receive load_data, so the Tax 5 "+ Add Specialist" picker
  // gets its Active-specialist roster from the planner-scoped action instead
  // (already Tax-Planning-only, with a server-computed tax_bio). Admin mode
  // filters/labels the load_data roster here — see taxSpecialistOptions.
  const effectiveSpecialists = useMemo(
    () => taxSpecialistOptions(plannerMode ? plannerExperts : specialists, ecosystems, plannerMode),
    [plannerMode, plannerExperts, specialists, ecosystems],
  )

  // expert_id -> tax short bio, off the FULL roster (NOT effectiveSpecialists,
  // which is ecosystem-filtered): an allocation made before the ecosystem existed
  // still resolves. Same bio rule as the picker labels — admin reads the raw
  // load_data roster through taxShortBio, planner mode reads the server-computed
  // tax_bio. Feeds specDisplayName in TaxPlanTrackView; DISPLAY ONLY.
  const expertBios = useMemo(() => {
    const roster = plannerMode ? plannerExperts : specialists
    const map = {}
    ;(Array.isArray(roster) ? roster : []).forEach(s => {
      const bio = plannerMode ? String(s?.tax_bio ?? '').trim() : taxShortBio(s)
      if (s?.id != null && bio) map[s.id] = bio
    })
    return map
  }, [plannerMode, plannerExperts, specialists])

  // True while the list on screen is the last-seen snapshot and the quiet refresh
  // has not landed yet: nothing may open a plan off snapshot data, because the
  // plan view seeds its editable progress from what it is handed at mount.
  const [snapPending, setSnapPending] = useState(false)
  const [pendingOpenId, setPendingOpenId] = useState(null)
  // The save/send count when the list on screen was loaded: Back or a re-open
  // only holds a click for fresh data if something was written since.
  const writesAtLoadRef = useRef(-1)
  const snapKey = `taxpriorities:${clientId}:${programId ?? ''}:${programName ?? ''}`

  // Re-opened in the same session: draw the last plan list at once, refresh behind it.
  useLayoutEffect(() => {
    const snap = getLastSeen(snapKey)
    if (snap) {
      applyLoaded(snap)
      writesAtLoadRef.current = snap.writes ?? -1
      setSnapPending(snap.writes !== getWriteCount())
      setLoading(false)
    }
    loadData(!!snap)
  }, [clientId])

  // A plan clicked while the snapshot was showing opens from the fresh list.
  useEffect(() => {
    if (snapPending || pendingOpenId == null) return
    const fresh = taxPlans.find(p => p.id === pendingOpenId)
    setPendingOpenId(null)
    if (fresh) setSelectedPlan(fresh)
  }, [snapPending, pendingOpenId, taxPlans])

  useEffect(() => {
    if (!plannerMode) return
    loadCachedAction('tax_planner_portal_experts')
      .then(res => setPlannerExperts(Array.isArray(res?.experts) ? res.experts : []))
      .catch(() => setPlannerExperts([]))
  }, [plannerMode])

  // Opened on one plan (?plan=): draw the plan page's skeleton until it opens, never
  // the plan list for a moment first (Jake, 2026-10-19). Cleared once the fresh list
  // has been checked - a plan that is not there falls back to the list.
  const [deepLinkPending, setDeepLinkPending] = useState(!!initialPlanId)

  // Deep-link from Client Overview: open the requested plan once, after the
  // list has loaded. The user can still navigate back to the list afterwards.
  // From a notification (openSinglePlan) with no plan id: open the one live plan
  // (or the only plan); with several live plans the list is the honest answer.
  useEffect(() => {
    if (autoSelectedRef.current || loading || snapPending) return
    let match = null
    if (initialPlanId) match = taxPlans.find(p => p.id === initialPlanId)
    else if (openSinglePlan) {
      const live = taxPlans.filter(p => p.status !== 'stopped' && p.status !== 'completed')
      match = live.length === 1 ? live[0] : taxPlans.length === 1 ? taxPlans[0] : null
    }
    if (match) { autoSelectedRef.current = true; setSelectedPlan(match) }
    setDeepLinkPending(false)
  }, [loading, initialPlanId, openSinglePlan, taxPlans, snapPending])

  // Keep the open plan in the URL (?plan=) so a reload re-opens it through the
  // deep link above instead of dropping back to the list (Jake, 2026-10-20).
  // replaceState, like ClientDetail's ?program= / ?tab= self-heal, so no history
  // entries; leaving the tab takes the param with it.
  useEffect(() => {
    if (deepLinkPending) return
    const params = new URLSearchParams(window.location.search)
    if (selectedPlan?.id) params.set('plan', String(selectedPlan.id))
    else params.delete('plan')
    window.history.replaceState(window.history.state, '', window.location.pathname + (params.toString() ? '?' + params.toString() : ''))
  }, [selectedPlan?.id, deepLinkPending])
  useEffect(() => () => {
    const params = new URLSearchParams(window.location.search)
    if (!params.has('plan')) return
    params.delete('plan')
    window.history.replaceState(window.history.state, '', window.location.pathname + (params.toString() ? '?' + params.toString() : ''))
  }, [])


  // Applies the raw responses — fresh from loadData, or the last-seen snapshot.
  function applyLoaded({ plansData, phasesData, map1Progress, perPlan }) {
    // Scope to the current program view before anything downstream sees the
    // list: plan cards, livePlan selection, TrackHero counts, MSM status, the
    // per-plan track view, the Start button, and deep-link resolution all read
    // from taxPlans, so the filter belongs at this single entry point.
    const scopedPlans = plansForProgram(plansData.plans, programId)
    // A ?plan= that belongs to the client's OTHER program (the link named the
    // wrong program, or none): the page re-opens in that plan's program.
    if (initialPlanId && onPlanInOtherProgram && !scopedPlans.some(p => p.id === initialPlanId)) {
      const elsewhere = (plansData.plans || []).find(p => p.id === initialPlanId)
      if (elsewhere) onPlanInOtherProgram(elsewhere.program_id || 1)
    } else if (plannerMode && onPlanInOtherProgram && scopedPlans.length === 0) {
      // A planner's one Tax Priorities tab follows the plans: an empty program
      // view hands over to the program that holds the client's plans.
      const elsewhere = (plansData.plans || [])[0]
      if (elsewhere) onPlanInOtherProgram(elsewhere.program_id || 1)
    }
    setTaxPlans(scopedPlans)
    const scopedIds = new Set(scopedPlans.map(p => p.id))
    setOpenElsewhere((plansData.plans || []).find(p => !scopedIds.has(p.id) && p.status !== 'stopped' && p.status !== 'completed' && plansData.details?.[String(p.id)]?.summary?.state !== 'complete') || null)
    const sums = {}
    scopedPlans.forEach(p => { sums[p.id] = plansData.details?.[String(p.id)]?.summary || null })
    setSummaries(sums)
    const loadedPhases = phasesData.phases || []
    loadedPhases.forEach(p => p.program_client_tasks?.sort((a, b) => a.task_order - b.task_order))
    setPhases(loadedPhases)
    const enabled = programName === 'VFO Tax Planning' || (map1Progress.progress || []).some(p => p.status === 'Tax priorities tab enabled')
    setTaxEnabled(enabled)
    if (!perPlan) return
    const progressMap = {}
    const specialistMap = {}
    scopedPlans.forEach(plan => {
      const { pd, sd } = perPlan[plan.id] || {}
      progressMap[plan.id] = {}
      ;(pd?.progress || []).forEach(p => {
        const key = p.tax_specialist_id ? `${p.task_id}_${p.tax_specialist_id}` : p.task_id
        progressMap[plan.id][key] = p
      })
      specialistMap[plan.id] = sd?.specialists || []
    })
    setAllProgress(progressMap)
    setAllSpecialists(specialistMap)
  }

  async function loadData(quiet = false) {
    if (quiet !== true) setLoading(true)
    const startWrites = getWriteCount()
    let base = null
    try {
      const [plansData, phasesData, map1Progress] = await Promise.all([
        callApi('tax_load_plans', { client_id: clientId, include_details: true }),
        loadCachedAction('msm_load_client_track', { program_id: programId, track_type: 'tax' }),
        callApi('msm_load_client_progress', { client_id: clientId }),
      ])
      base = { plansData, phasesData, map1Progress }
      const scopedPlans = plansForProgram(plansData.plans, programId)
      const perPlan = {}
      // tax_load_plans now returns every plan's progress + specialists in the
      // same response (`details`, only plans this caller may open). A backend
      // without it, or a failed details read, falls back to two calls per plan.
      const details = plansData.details
      if (details) {
        scopedPlans.forEach(plan => {
          const d = details[String(plan.id)]
          perPlan[plan.id] = { pd: { progress: d?.progress || [] }, sd: { specialists: d?.specialists || [] } }
        })
      } else {
        await Promise.all(scopedPlans.map(async plan => {
          const [pd, sd] = await Promise.all([
            callApi('tax_load_progress', { tax_plan_id: plan.id }),
            callApi('tax_load_specialists', { tax_plan_id: plan.id }).catch(() => ({ specialists: [] })),
          ])
          perPlan[plan.id] = { pd, sd }
        }))
      }
      const raw = { plansData, phasesData, map1Progress, perPlan }
      applyLoaded(raw)
      setLastSeen(snapKey, { ...raw, writes: startWrites })
      writesAtLoadRef.current = startWrites
    } catch (err) {
      console.error(err)
      // A failed quiet refresh keeps the snapshot on screen but never auto-opens
      // a deep-linked plan from it. A normal load keeps the list it got, as before.
      if (quiet === true) autoSelectedRef.current = true
      else if (base) applyLoaded({ ...base, perPlan: null })
    }
    finally { setLoading(false); setSnapPending(false) }
  }

  function getPlanState(plan) {
    const prog = allProgress[plan.id] || {}
    // An amend step that is NOT APPLICABLE to this plan must not keep it out of
    // "completed" — it is a step the plan can never answer. Same three-way rule
    // TaxPlanTrackView's isAmendNotApplicable uses, and the same one the backend
    // step machine uses (utils/tax-plan-steps.ts — #339 keeps all three in
    // step): applicable when the plan is on the revised fee process, OR the step
    // is ANSWERED, OR the amendment WINDOW is still open (this stage's client
    // decision not yet recorded).
    // This scope carries everything the rule needs, so it is a full mirror, not
    // an approximation: `prog` is the plan's whole client_tax_progress map
    // (loadData fills it per plan) and `plan` comes from tax_load_plans, which
    // selects *, so the stamps and both decision columns are on it.
    // (Only the Tax 4 step can actually reach this filter — the list drops both
    // Tax 5 phases — but the rule is written stage-blind so it stays correct if
    // that ever changes.)
    const amendNotApplicable = (t) => {
      if (!isAmendStepTask(t) || isNewFeeProcess(plan)) return false
      const tax5 = amendStage(t) === 'tax5'
      // Two-source "answered", exactly as isTaskStatused reads it: the progress
      // row is the normal proof, the fee_amended_at_* stamp the independent one.
      const answered = !!prog[t.id]?.status || !!(tax5 ? plan?.fee_amended_at_tax5 : plan?.fee_amended_at_tax4)
      const decision = tax5 ? plan?.implementation_decision : plan?.post_review_decision
      const windowOpen = decision === null || decision === undefined || decision === ''
      return !answered && !windowOpen
    }
    // The Tax Plan Red Light step exists only on a plan the reviewer STOPPED,
    // so leaving it in the denominator anywhere else would hold the plan out of
    // "completed" on a step it can never answer. Same predicate as the track
    // view's `redLightVisible` and the backend's buildTaxPlanSteps (#339).
    const flat = phases.flatMap(p => p.program_client_tasks || [])
    const planReviewTask = flat.find(t => t.name === 'Tax planner review complete')
    const planRedLightTask = flat.find(t => t.status_options === 'tax_refund')
    const planRedLightStatus = planRedLightTask ? prog[planRedLightTask.id]?.status : null
    const redLightHidden = !!planRedLightTask
      && !(planReviewTask && prog[planReviewTask.id]?.status === 'Stop tax planning')
      && planRedLightStatus !== 'Proceed' && planRedLightStatus !== 'Stopped'
      && plan?.deposit_refund_status !== 'succeeded'
    // Rapid Route: the two TPOM steps it hides are never answered (same
    // predicate as the track view's isRapidHidden and the backend's `rapid`).
    const rapidHidden = (t) => !!plan?.rapid_route && !plan?.roi_meeting_skipped_at
      && (t.status_options === 'tax_presentation_link' || t.name === 'ROI Presentation')
    // The label is the SAME count as the plan view's hero ("N% completed") —
    // it used to require a saved status on every step, which no plan could meet:
    // four steps are proven by a plan stamp instead, the Tax 1 info sub-steps are
    // not counted, and Tax 6 is saved per SPECIALIST, never plan-wide (2026-09-29).
    // Keep in step with TaxPlanTrackView's isTaskStatused / isStepExcluded /
    // heroCountedTasks.
    const roiSkipped = !!plan?.roi_meeting_skipped_at
    const done = (t) => {
      if (t.status_options === 'tax_hlm_confirm') return !!plan?.tax4_meeting_date || !!plan?.tax4_meeting_confirm_skipped_at
      if (t.status_options === 'tax_presentation_link') return !!plan?.presentation_send_date
      if (t.status_options === 'tax_returns_request') return !!plan?.tax_returns_received_at
      if (t.status_options === 'tax_generate_presentation') return !!plan?.generated_presentation_at
      if (t.status_options === 'assess_form' || t.name === 'Assess tax planning opportunities (and enter presentation details)') {
        return !!prog[t.id]?.status || !!plan?.assess_form_submitted_at
      }
      if (t.status_options === 'tax_refund') {
        const st = prog[t.id]?.status
        return st === 'Proceed' || st === 'Stopped' || plan?.deposit_refund_status === 'succeeded'
      }
      if (t.status_options === 'tax_planner_select' || t.name === 'Allocate to Advanced Tax Planner' || t.name === 'Allocate Team Member / Tax Planner') {
        return plan?.tax_planner_id != null
      }
      if (t.name === 'Additional information required') {
        // An answered review closes this step for good (taxPlanRules.js reviewAnswered).
        const rs = planReviewTask ? prog[planReviewTask.id]?.status : null
        if (rs === 'Proceed with tax planning' || rs === 'Stop tax planning') return true
        const st = prog[t.id]?.status
        return !!st && (st !== 'Additional info required' || !!plan?.additional_info_received_at)
      }
      if (t.status_options === 'tax_3_decision') return !!prog[t.id]?.status || roiSkipped
      if (t.status_options === AMEND_FEE_CODE) return !!prog[t.id]?.status || !!plan?.fee_amended_at_tax4
      if (t.status_options === AMEND_FEE_TAX5_CODE) return !!prog[t.id]?.status || !!plan?.fee_amended_at_tax5
      if (t.status_options === 'tax_implement_decision') return !!plan?.implementation_decision
      return !!prog[t.id]?.status
    }
    const roiSkipSet = (t) => ['tax_3_decision', 'assess_form', 'tax_generate_presentation', 'tax_presentation_link'].includes(t.status_options)
      || t.name === 'Assess tax planning opportunities (and enter presentation details)'
      || t.name === 'Generate and download presentation'
      || t.name === 'ROI Presentation'
    const excluded = (t) => (roiSkipped && roiSkipSet(t) && t.status_options !== 'tax_3_decision' && !done(t))
      || (t.status_options === 'tax_hlm_confirm' && !!plan?.tax4_meeting_confirm_skipped_at && !plan?.tax4_meeting_date)
      || amendNotApplicable(t)
      || (redLightHidden && t.status_options === 'tax_refund')
      || (t.status_options === 'tax_presentation_link' && plan?.tax_route === 'direct')
      || rapidHidden(t)
    const specs = allSpecialists[plan.id] || []
    const byName = (n) => phases.find(p => p.name === n)
    const nonAuto = (ph) => (ph?.program_client_tasks || []).filter(t => t.status_options !== 'auto')
    const before = phases.filter(p => ['Set Up', 'Tax 1 - Diagnostic', 'Tax 2 - Deeper Dive', 'Tax 3 - ROI Meeting', 'Tax 4 - Tax Plan Review'].includes(p.name))
      .flatMap(ph => nonAuto(ph).filter(t => !(ph.name === 'Tax 1 - Diagnostic' && ['Email to obtain information required sent', 'Information received', 'Information passed to VFO-L'].includes(t.name))))
      .filter(t => !excluded(t))
    const tax5a = nonAuto(byName('Tax 5 - Education & DD (Specialist Allocation)')).filter(t => t.status_options !== 'specialist_select')
    const tax5b = nonAuto(byName('Tax 5 - Education & DD (Post Allocation)')).filter(t => !excluded(t))
    const tax6 = nonAuto(byName('Tax 6 - Implementation'))
    const perSpec = (tasks) => specs.flatMap(s => tasks.map(t => !!prog[`${t.id}_${s.id}`]?.status))
    const flags = [...before.map(done), ...perSpec(tax5a), ...tax5b.map(done), ...perSpec(tax6)]
    const doneCount = flags.filter(Boolean).length
    const at = (state) => ({ state, done: doneCount, total: flags.length })
    if (flags.length === 0) return at('not started')
    if (flags.every(Boolean)) return at('completed')
    if (flags.some(Boolean)) return at('in progress')
    return at('not started')
  }

  const sectionStyle = cardBox
  // One open plan per client: live or paused, and not finished.
  const planStates = new Map(taxPlans.map(p => [p.id, getPlanState(p)]))
  const isOpenPlan = (p) => p.status !== 'stopped' && p.status !== 'completed' && planStates.get(p.id)?.state !== 'completed'
  const newestFirst = (x, y) => String(y.created_at || '').localeCompare(String(x.created_at || ''))
  const currentPlans = taxPlans.filter(isOpenPlan).sort(newestFirst)
  const closedPlans = taxPlans.filter(p => !isOpenPlan(p)).sort(newestFirst)
  const openPlan = currentPlans[0] || openElsewhere || null
  const nextYearPlan = closedPlans.find(p => p.status === 'stopped' && p.status_kind === 'next_tax_year') || null
  const isAdminView = !readOnly && !plannerMode
  const groupHead = { fontSize: '12.5px', fontWeight: 800, color: 'var(--vfo-muted)', textTransform: 'uppercase', letterSpacing: '1px', margin: '22px 0 10px' }
  const removePlan = async (plan) => {
    if (!window.confirm(`Remove this ${planTitle(plan).toLowerCase()}?\n\nNothing has been done on it. This can't be undone.`)) return
    try {
      await callApi('tax_plan_remove', { tax_plan_id: plan.id })
      loadData(true)
    } catch (err) { alert(err.message || 'The plan was not removed') }
  }
  const renderPlanCard = (plan) => {
    const st = planStates.get(plan.id)
    return (
      <TaxPlanCard key={plan.id} plan={plan} state={st.state} done={st.done} total={st.total} summary={summaries[plan.id]}
        canRemove={isAdminView && st.state === 'not started' && !plan.tax_planner_id && !plan.tax_team_member_id && !plan.deposit_payment_intent_id && !plan.retainer_status && !plan.legacy_migrated_at}
        onOpen={() => snapPending ? setPendingOpenId(plan.id) : setSelectedPlan(plan)}
        onYear={isAdminView ? () => setYearPlan(plan) : null}
        onRemove={() => removePlan(plan)} />
    )
  }

  if (deepLinkPending && !selectedPlan) return <TaxPlanTrackSkeleton back readOnly={readOnly || plannerMode} />
  if (loading) return <TaxPlanListSkeleton action={!readOnly && !plannerMode} />

  // Clicked while the list was still refreshing: go to the page at once and show
  // its skeleton; it opens with the fresh data the moment that lands.
  if (pendingOpenId != null) {
    return (
      <div>
        <BackLink onClick={() => setPendingOpenId(null)}>Back to Tax Plans</BackLink>
        <TaxPlanTrackSkeleton readOnly={readOnly || plannerMode} />
      </div>
    )
  }

  if (selectedPlan) {
    return (
      <TaxPlanTrackView
        onTaxStatusChange={onTaxStatusChange}
        plan={selectedPlan}
        phases={phases}
        progress={allProgress[selectedPlan.id] || {}}
        initialTaxSpecialists={allSpecialists[selectedPlan.id] || null}
        specialists={effectiveSpecialists}
        expertBios={expertBios}
        onBack={() => { setSelectedPlan(null); setSnapPending(getWriteCount() !== writesAtLoadRef.current); loadData(true) }}
        readOnly={readOnly}
        memberNotes={memberNotes}
        memberCanAdd={memberCanAdd}
        mirror={mirror}
        plannerMode={plannerMode}
        directMode={directMode}
        notes={notes}
        onNotesChange={onNotesChange}
        clientId={clientId}
        client={client}
        programName={programName === 'VFO Tax Planning' ? 'VFO Tax Planning' : 'VFO Holistic Planning'}
        initialNoteId={initialNoteId}
      />
    )
  }

  return (
    <div>
      {!taxEnabled && <PrioritiesNotStarted name="Tax Priorities" />}
      {taxEnabled && (
        <>
          <ListHeader
            title="Tax Plans"
            count={taxPlans.length}
            action={!readOnly && !plannerMode && (
              <button onClick={() => { if (!openPlan) setStartOpen(true) }} disabled={!!openPlan}
                title={openPlan ? 'Stop the current tax plan first' : undefined}
                style={btnState({ ...btnPrimary, padding: '9px 20px', fontSize: '13px' }, !!openPlan)}>+ Start Tax Plan</button>
            )}
          />

          {taxPlans.length === 0 && (
            <TrackEmpty>No tax plans started yet.</TrackEmpty>
          )}
          {currentPlans.length > 0 && closedPlans.length > 0 && <div style={groupHead}>Current plan</div>}
          {currentPlans.map(renderPlanCard)}
          {closedPlans.length > 0 && <div style={groupHead}>Closed plans</div>}
          {closedPlans.map(renderPlanCard)}

          {startOpen && <StartPlanModal clientId={clientId} programId={programId} previousPlan={nextYearPlan} onClose={() => setStartOpen(false)}
            onStarted={() => { setStartOpen(false); loadData(true); onTaxStatusChange?.() }} />}
          {yearPlan && <PlanYearModal plan={yearPlan} onClose={() => setYearPlan(null)} onSaved={() => { setYearPlan(null); loadData(true) }} />}
        </>
      )}
    </div>
  )
}

export default TaxPrioritiesTab