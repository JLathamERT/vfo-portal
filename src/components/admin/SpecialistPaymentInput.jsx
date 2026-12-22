import { useState, useMemo, useRef, useEffect } from 'react'
import { callApi } from '../../lib/api'
import { readable } from '../shared/readableColor'
import { MarkReceivedButton } from './specialistRevenueShared'
import { cardBox, ProfileCard, Switch, tintBox } from '../shared/ProfileKit'
import { previewCommission } from '../../lib/specialistCommission'
import { currentMonthKey, cycleMonths, cycleOfMonth, firstMonthOptions, firstQuarterlyCharge, joinMonths, longDate, quarterlyDatesFrom } from '../../lib/recurringSchedule'

// Accounting → VFO Specialist Payment Input.
// Pick a specialist to charge, add recipient lines (recipient + ERT share + VFOS share +
// member share + deals), watch the live totals, then Send Payment Request (= total gross)
// to the specialist. On payment the backend splits the member shares via Stripe Connect.
// A line's house share goes to ERT or to VFOS, never to both.

const NAVY = '#002973'
const BLUE = '#125ecc'

function money(n) {
  return `$${(Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function amount(v) {
  return parseFloat(String(v).replace(/[,$]/g, '')) || 0
}

function ordinal(n) {
  const v = Number(n) || 0
  const s = ['th', 'st', 'nd', 'rd']
  const m = v % 100
  return `${v}${s[(m - 20) % 10] || s[m] || s[0]}`
}

// Self-contained searchable single-select dropdown.
function SearchSelect({ options, value, onChange, placeholder }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const boxRef = useRef(null)

  useEffect(() => {
    function onDoc(e) { if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [])

  const selected = options.find(o => o.key === value)
  const filtered = query.trim()
    ? options.filter(o => o.label.toLowerCase().includes(query.trim().toLowerCase()))
    : options

  return (
    <div ref={boxRef} style={{ position: 'relative' }}>
      <button type="button" onClick={() => setOpen(o => !o)}
        style={{ width: '100%', textAlign: 'left', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--vfo-border-strong)', background: 'var(--vfo-card)', fontSize: '13px', color: selected ? 'var(--vfo-ink)' : 'var(--vfo-faint)', cursor: 'pointer', fontFamily: 'Inter, sans-serif', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{selected ? selected.label : (placeholder || 'Select…')}</span>
        <span style={{ fontSize: '10px', opacity: 0.6 }}>▾</span>
      </button>
      {open && (
        <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, marginTop: '4px', background: 'var(--vfo-card)', border: '1px solid var(--vfo-border)', borderRadius: '10px', zIndex: 50, boxShadow: '0 14px 36px rgba(20,45,95,0.16)', overflow: 'hidden' }}>
          <input type="search" name="search" autoComplete="off" autoFocus value={query} onChange={e => setQuery(e.target.value)} placeholder="Search…"
            style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', border: 'none', borderBottom: '1px solid var(--vfo-tint)', fontSize: '13px', outline: 'none', fontFamily: 'Inter, sans-serif' }} />
          <div style={{ maxHeight: '240px', overflowY: 'auto' }}>
            {filtered.length === 0 && <div style={{ padding: '12px', fontSize: '12px', color: 'var(--vfo-faint)' }}>No matches</div>}
            {filtered.map(o => (
              <button key={o.key} type="button" onClick={() => { onChange(o.key); setOpen(false); setQuery('') }}
                style={{ display: 'block', width: '100%', textAlign: 'left', padding: '9px 12px', border: 'none', background: o.key === value ? 'var(--vfo-tint)' : 'transparent', color: 'var(--vfo-ink)', fontSize: '13px', cursor: 'pointer', fontFamily: 'Inter, sans-serif' }}
                onMouseEnter={e => e.currentTarget.style.background = 'var(--vfo-tint)'}
                onMouseLeave={e => e.currentTarget.style.background = o.key === value ? 'var(--vfo-tint)' : 'transparent'}>
                {o.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

// A labelled value with a small Copy button (house account details).
function AccountField({ label, value }) {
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

function RevenueBadge({ decision }) {
  const isMM = decision === 'Money Mapping'
  const color = isMM ? '#d97706' : '#16a34a'
  const label = isMM ? 'Money Mapping' : 'Revenue Share'
  return (
    <span style={{ display: 'inline-block', marginTop: '6px', padding: '2px 9px', borderRadius: '99px', fontSize: '11px', fontWeight: 600, background: `${color}18`, color: readable(color), border: `1px solid ${color}33` }}>{label}</span>
  )
}

let lineSeq = 1

const PAYMENT_METHODS = [
  { key: 'link', title: 'Payment link', tag: 'Card or ACH', desc: 'Specialist gets an email with a secure Stripe link and pays by ACH (no fee) or card (2.9% + $0.30).' },
  { key: 'recurring', title: 'Recurring monthly', tag: 'Send setup link', desc: 'Emails the specialist a setup link to authorize an automatic monthly payment by ACH or card on a day you choose.' },
  { key: 'recurring_quarterly', title: 'Recurring quarterly', tag: 'Send setup link', desc: 'Emails the specialist a setup link to authorize an automatic quarterly payment by ACH or card on the day and months you choose.' },
  { key: 'pending', title: 'Bank transfer', tag: 'Email our details, or no email', desc: 'The specialist pushes the money to our bank transfer account. You mark it received once the money has cleared, and the invoice, receipt and shares go out.' },
  { key: 'external', title: 'Already paid', tag: 'Send revenue shares only', desc: 'We have the money somewhere else (an old account, a check). Nothing is requested and the specialist gets no email, invoice or receipt; the shares are paid out now from the VFO Services Stripe balance.' },
  { key: 'none', title: 'Record deals', tag: 'No payment', desc: 'Records deals where no money changed hands. All money columns are $0. Nothing is charged and no email is sent.' },
  { key: 'inter_company', title: 'VFOS IAG Inter-Company Transfer', tag: 'Request in IAG portal', desc: 'For the Specialist’s implementation fee split, not the revenue share: the full amount goes to the members. IAG gets an email and a notification that open the request in their own portal. If they accept, the amount moves from their Stripe balance to ours, and the invoice, receipt and shares go out.' },
]

// Every inter-company transfer is billed to the one IAG specialist. Mirrors INTER_COMPANY_EXPERT_ID
// in the edge repo's constants/iag-portal.ts, which ignores whatever the form sends.
const INTER_COMPANY_EXPERT_ID = 6146

const BANK_CHOICES = [
  { key: 'email', title: 'Email our bank details', desc: 'The specialist is emailed the amount and our account and routing numbers.' },
  { key: 'direct', title: 'They pay on their own, no email', desc: 'For specialists who already pay into our bank transfer account, and for money that is already there. Nothing is sent until you mark it received.' },
]

// interCompanyOnly: the New Payment sub-tab of Accounting → VFOS IAG Inter-Company Transfers,
// where that is the one method, chosen and fixed. Without it the method is not offered:
// inter-company transfers are sent only from their own tab (Jake 2026-12-03).
export default function SpecialistPaymentInput({ allExperts = [], allMembers = [], memberConnections = [], onSent, embedded = false, interCompanyOnly = false }) {
  const startMethod = interCompanyOnly ? 'inter_company' : 'link'
  const methods = PAYMENT_METHODS.filter(o => (o.key === 'inter_company') === interCompanyOnly)
  const [expertKey, setExpertKey] = useState('')
  const [paymentMethod, setPaymentMethod] = useState(startMethod)
  const [bankChoice, setBankChoice] = useState('email')
  const [chargeDay, setChargeDay] = useState(1)
  // A quarterly plan's first charge month, 'YYYY-MM': this month by default, up to 12 ahead.
  const [firstMonth, setFirstMonth] = useState(() => currentMonthKey())
  const [lines, setLines] = useState([])
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')

  // Specialist (the payer) dropdown — all experts, sorted by name.
  const specialistOptions = useMemo(() => (
    [...allExperts]
      .filter(e => e && e.name)
      .sort((a, b) => (a.name || '').localeCompare(b.name || ''))
      .map(e => {
        const note = e.status && e.status !== 'Active' ? e.status : e.hidden_from_showrooms ? 'Hidden' : ''
        return { key: `e:${e.id}`, label: `${e.name}${note ? ` — ${note}` : ''}`, expert: e }
      })
  ), [allExperts])

  // Recipient dropdown — advisors + accountants + strategic members + specialists, one list.
  const recipientOptions = useMemo(() => {
    const memberOpts = [...allMembers]
      .filter(m => m && (m.first_name || m.last_name))
      .map(m => {
        const name = `${m.first_name || ''} ${m.last_name || ''}`.trim()
        const cat = m.member_category === 'accountant' ? 'Accountant'
          : m.member_category === 'strategic_member' ? 'Strategic'
          : 'Advisor'
        return {
          key: `m:${m.member_number}`, label: `${name} (${m.member_number}) — ${cat}`,
          recipient_type: 'member', member_number: m.member_number, expert_id: null,
          recipient_name: name, recipient_email: m.email || '',
          revenue_decision: m.revenue_decision || 'Revenue Share',
          member: m,
        }
      })
    const specOpts = [...allExperts]
      .filter(e => e && e.name)
      .map(e => ({
        key: `e:${e.id}`, label: `${e.name} — Specialist`,
        recipient_type: 'specialist', member_number: null, expert_id: e.id,
        recipient_name: e.name, recipient_email: e.email || '',
        revenue_decision: e.revenue_decision || 'Revenue Share',
      }))
    return [...memberOpts, ...specOpts].sort((a, b) => a.label.localeCompare(b.label))
  }, [allMembers, allExperts])

  const recipientByKey = useMemo(() => {
    const map = {}
    recipientOptions.forEach(o => { map[o.key] = o })
    return map
  }, [recipientOptions])

  function addLine() {
    setLines(ls => [...ls, { id: lineSeq++, recipientKey: '', ert_share: '', vfos_share: '', member_share: '', deals: '', transaction_details: '', no_rebate: false }])
  }
  function removeLine(id) { setLines(ls => ls.filter(l => l.id !== id)) }
  function updateLine(id, patch) { setLines(ls => ls.map(l => l.id === id ? { ...l, ...patch } : l)) }

  const totals = useMemo(() => {
    let member = 0, ert = 0, vfos = 0, deals = 0
    lines.forEach(l => {
      // A No Rebate member share is tracked only: never charged or paid (#79).
      if (!(l.no_rebate && !interCompanyOnly)) member += amount(l.member_share)
      ert += amount(l.ert_share)
      vfos += amount(l.vfos_share)
      deals += parseInt(String(l.deals).replace(/[^0-9]/g, '')) || 0
    })
    return { member, ert, vfos, deals, gross: member + ert + vfos }
  }, [lines])

  const interCompany = paymentMethod === 'inter_company'
  const interCompanyExpert = useMemo(() => allExperts.find(e => e && Number(e.id) === INTER_COMPANY_EXPERT_ID) || null, [allExperts])
  const selectedExpert = interCompany ? interCompanyExpert : expertKey ? specialistOptions.find(o => o.key === expertKey)?.expert : null
  // Every line needs a recipient, a member share, deals, and exactly ONE of the two house
  // shares. "One" is counted on the text, not the number, so the long-standing habit of
  // typing a literal 0 in VFOS still completes a line; what is rejected is real money in
  // both boxes at once.
  const noMoney = paymentMethod === 'none'
  // An inter-company transfer is the Specialist's implementation fee split: all of it goes to the members.
  const lineComplete = (l) => noMoney
    ? (!!l.recipientKey && (parseInt(String(l.deals).replace(/[^0-9]/g, '')) || 0) > 0)
    : !!l.recipientKey
    && String(l.member_share).trim() !== ''
    && String(l.deals).trim() !== ''
    && (interCompany || String(l.ert_share).trim() !== '' || String(l.vfos_share).trim() !== '')
    && !(amount(l.ert_share) > 0 && amount(l.vfos_share) > 0)
  const allLinesComplete = lines.length > 0 && lines.every(lineComplete)
  // Already-paid emails nobody, so it is the one method that does not need the specialist's email.
  const alreadyPaid = paymentMethod === 'external'
  const isQuarterlyMethod = paymentMethod === 'recurring_quarterly'
  const isRecurring = paymentMethod === 'recurring' || isQuarterlyMethod
  const canSend = !!selectedExpert && (alreadyPaid || !!selectedExpert.email) && allLinesComplete && (noMoney ? totals.deals > 0 : totals.gross > 0) && !sending

  async function send() {
    if (!canSend) return
    setSending(true); setError(''); setResult(null)
    try {
      const mappedLines = lines.map(l => {
        const r = recipientByKey[l.recipientKey]
        return {
          recipient_type: r.recipient_type, member_number: r.member_number, expert_id: r.expert_id,
          recipient_name: r.recipient_name, recipient_email: r.recipient_email,
          revenue_decision: r.revenue_decision,
          ert_share: l.ert_share, vfos_share: l.vfos_share, member_share: l.member_share, deals: l.deals,
          transaction_details: l.transaction_details,
          no_rebate: !!l.no_rebate,
        }
      })
      let res
      if (isRecurring) {
        res = await callApi('specialist_revenue_recurring_create', {
          expert_id: selectedExpert.id, charge_day: chargeDay, lines: mappedLines,
          ...(isQuarterlyMethod ? { billing_interval: 'quarter', first_charge_month: firstMonth } : null),
        })
      } else {
        res = await callApi('specialist_revenue_send_request', {
          expert_id: selectedExpert.id, lines: mappedLines, payment_method: paymentMethod,
          ...(paymentMethod === 'pending' ? { email_details: bankChoice === 'email' } : null),
        })
      }
      if (res?.error) { setError(res.error); return }
      setResult(res)
      setLines([]); setExpertKey(''); setPaymentMethod(startMethod); setBankChoice('email'); setChargeDay(1); setFirstMonth(currentMonthKey())
      onSent?.(res)
    } catch (e) {
      setError(e?.message || 'Failed to send payment request')
    } finally {
      setSending(false)
    }
  }

  // Embedded = the New Payment sub-tab of VFO Specialist Revenue, which draws the page header.
  const wrap = embedded ? { fontFamily: 'Inter, sans-serif' } : { padding: '24px', maxWidth: '1100px', margin: '0 auto', fontFamily: 'Inter, sans-serif' }
  const card = { ...cardBox, marginBottom: '20px' }
  const numInput = { width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--vfo-border-strong)', fontSize: '13px', fontFamily: 'Inter, sans-serif', outline: 'none' }
  const reqBorder = (filled) => filled ? '1px solid var(--vfo-border-strong)' : '1px solid #f3c0c0'
  const offInput = { background: 'var(--vfo-tint)', color: 'var(--vfo-faint)', cursor: 'not-allowed' }
  const colLabel = { fontSize: '10.5px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '1px', color: 'var(--vfo-muted)' }
  const grid = '1.3fr 115px 115px 115px 70px 1fr 36px'

  return (
    <div style={wrap}>
      {!embedded && (
        <div style={{ marginBottom: '20px' }}>
          <p style={{ fontSize: '12px', color: '#0a85e8', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '2px', margin: '0 0 6px' }}>Accounting</p>
          <h2 style={{ fontSize: '24px', fontWeight: 800, color: 'var(--vfo-heading)', margin: 0 }}>VFO Specialist Payment Input</h2>
        </div>
      )}

      {result && result.no_email && (
        <div style={{ ...card, borderColor: '#bbf7d0', background: '#f0fdf4' }}>
          <div style={{ fontSize: '14px', fontWeight: 700, color: '#166534', marginBottom: '4px' }}>Bank transfer recorded{result.sandbox ? ' (sandbox)' : ''}</div>
          <div style={{ fontSize: '13px', color: '#166534', marginBottom: '14px' }}>The {money(result.gross_amount)} is recorded and no email was sent. If the money is already in our bank transfer account, mark it received now. If not, do it later from Bank Transfer Account.</div>
          <MarkReceivedButton request={{ id: result.request_id, gross_amount: result.gross_amount, sandbox: result.sandbox, stripe_customer_id: result.stripe_customer_id, account: result.account }} onDone={() => onSent?.(true)} />
        </div>
      )}
      {result && result.pending && !result.no_email && (
        <div style={{ ...card, borderColor: '#bbf7d0', background: '#f0fdf4' }}>
          <div style={{ fontSize: '14px', fontWeight: 700, color: '#166534', marginBottom: '4px' }}>Expected payment recorded{result.sandbox ? ' (sandbox)' : ''}</div>
          <div style={{ fontSize: '13px', color: '#166534', marginBottom: '14px' }}>
            {result.email_drafted
              ? <>An email with the VFO account details below was drafted to <strong>{result.to_email}</strong> so they can push the {money(result.gross_amount)} transfer from their own bank. Review &amp; send it from the Gmail drafts folder. </>
              : <>The bank details email could not be drafted{result.email_error ? ` (${result.email_error})` : ''} — give the specialist the VFO account details below so they can push the {money(result.gross_amount)} transfer from their own bank. </>}
            Once the transfer has cleared, mark it received in Accounting → VFO Specialist Revenue (Automation).
          </div>
          {result.account && (
            <div style={{ padding: '14px 16px', background: 'var(--vfo-card)', border: '1px solid #bbf7d0', borderRadius: '10px' }}>
              <div style={{ fontSize: '10.5px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '1px', color: 'var(--vfo-muted)', marginBottom: '12px' }}>VFO house account — give these to the specialist</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '14px' }}>
                <AccountField label="Bank name" value={result.account.bank_name} />
                <AccountField label="Routing number" value={result.account.routing_number} />
                <AccountField label="Account number" value={result.account.account_number} />
                <AccountField label="Account holder" value={result.account.holder_name} />
              </div>
            </div>
          )}
        </div>
      )}
      {result && result.recurring && (
        <div style={{ ...card, borderColor: '#bbf7d0', background: '#f0fdf4' }}>
          <div style={{ fontSize: '14px', fontWeight: 700, color: '#166534', marginBottom: '4px' }}>Recurring payment plan created{result.sandbox ? ' (sandbox)' : ''}</div>
          <div style={{ fontSize: '13px', color: '#166534' }}>
            A setup email was drafted to <strong>{result.to_email}</strong>.{' '}
            {result.billing_interval === 'quarter' && result.first_charge_on
              ? <>The first charge of {money(result.monthly_amount)} lands on {longDate(result.first_charge_on)} once the specialist completes setup (ACH or card), then quarterly on the {ordinal(result.charge_day)} of {joinMonths(result.charge_months || cycleMonths(result.quarter_cycle))}. If they complete setup after that date, it lands on the next of those dates instead.</>
              : result.billing_interval === 'quarter'
              ? <>The first charge of {money(result.monthly_amount)} lands on the next of the {ordinal(result.charge_day)} of {joinMonths(result.charge_months || cycleMonths(result.quarter_cycle))} after the specialist completes setup (ACH or card), then quarterly on those dates.</>
              : <>The first charge of {money(result.monthly_amount)} lands on the {ordinal(result.charge_day)} after the specialist completes setup (ACH or card), then monthly on that day.</>}
            {' '}Track it in Accounting → VFO Specialist Recurring Revenue Payments.
          </div>
          {result.email_skipped && (
            <div style={{ fontSize: '12.5px', color: '#b45309', marginTop: '10px', padding: '8px 12px', borderRadius: '8px', border: '1px solid #fde68a', background: '#fffbeb' }}>The recurring setup email template is not seeded yet, so no email was drafted. Seed <strong>SPECREV_recurring_setup</strong> in Email Templates, then re-send the link.</div>
          )}
        </div>
      )}
      {result && result.recorded && (
        <div style={{ ...card, borderColor: '#bbf7d0', background: '#f0fdf4' }}>
          <div style={{ fontSize: '14px', fontWeight: 700, color: '#166534', marginBottom: '4px' }}>Deals recorded</div>
          <div style={{ fontSize: '13px', color: '#166534' }}>{result.total_deals} deal{result.total_deals === 1 ? '' : 's'} recorded with no payment. Nothing was charged and no email was sent. It shows in Accounting → VFO Specialist Revenue as "Deals Recorded".</div>
        </div>
      )}
      {result && result.inter_company && (
        <div style={{ ...card, borderColor: '#bbf7d0', background: '#f0fdf4' }}>
          <div style={{ fontSize: '14px', fontWeight: 700, color: '#166534', marginBottom: '4px' }}>Inter-company transfer requested{result.sandbox ? ' (sandbox)' : ''}</div>
          <div style={{ fontSize: '13px', color: '#166534' }}>The {money(result.gross_amount)} request is in the IAG portal{result.email_drafted ? <> and the email to <strong>{result.to_email}</strong> was made</> : ''}. Its status changes below when they accept or deny it.</div>
          {!result.email_drafted && (
            <div style={{ fontSize: '12.5px', color: '#b45309', marginTop: '10px', padding: '8px 12px', borderRadius: '8px', border: '1px solid #fde68a', background: '#fffbeb' }}>The email could not be made{result.email_error ? ` (${result.email_error})` : ''}. IAG still has the request and its notification.</div>
          )}
        </div>
      )}
      {result && result.external && (
        <div style={{ ...card, borderColor: '#bbf7d0', background: '#f0fdf4' }}>
          <div style={{ fontSize: '14px', fontWeight: 700, color: '#166534', marginBottom: '4px' }}>Revenue shares sent{result.sandbox ? ' (sandbox)' : ''}</div>
          <div style={{ fontSize: '13px', color: '#166534' }}>The {money(result.gross_amount)} was recorded as already paid. Nothing was requested and the specialist was not emailed. The revenue share payouts are running now — check each recipient's status in Accounting → VFO Specialist Revenue (Automation) in a minute.</div>
        </div>
      )}
      {result && !result.pending && !result.recurring && !result.recorded && !result.external && !result.inter_company && (
        <div style={{ ...card, borderColor: '#bbf7d0', background: '#f0fdf4' }}>
          <div style={{ fontSize: '14px', fontWeight: 700, color: '#166534', marginBottom: '4px' }}>Payment request created{result.sandbox ? ' (sandbox)' : ''}</div>
          <div style={{ fontSize: '13px', color: '#166534' }}>A {money(result.gross_amount)} payment request was drafted to <strong>{result.to_email}</strong>. Review &amp; send it from the Gmail drafts folder. Track its status in Accounting → VFO Specialist Revenue.</div>
        </div>
      )}
      {error && (
        <div style={{ ...card, borderColor: '#fecaca', background: '#fef2f2', color: '#b91c1c', fontSize: '13px' }}>{error}</div>
      )}

      {/* Specialist picker */}
      <ProfileCard icon="user" title="Who is paying">
        <div style={{ maxWidth: '420px' }}>
          {interCompany ? (
            <div style={{ ...numInput, ...offInput, color: 'var(--vfo-ink)' }}>{interCompanyExpert ? interCompanyExpert.name : 'The IAG specialist is not set up in this portal'}</div>
          ) : (
            <SearchSelect options={specialistOptions} value={expertKey} onChange={setExpertKey} placeholder="Select a specialist…" />
          )}
        </div>
        {selectedExpert && !selectedExpert.email && !alreadyPaid && (
          <div style={{ marginTop: '10px', fontSize: '12px', color: '#b45309' }}>This specialist has no email on file — add one in their profile before sending a request.</div>
        )}
      </ProfileCard>

      {/* Payment method */}
      <ProfileCard icon="dollar" title="Payment method">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '10px' }}>
          {methods.map(opt => {
            const active = paymentMethod === opt.key
            return (
              <button key={opt.key} type="button" title={opt.desc} disabled={interCompanyOnly} onClick={() => { setPaymentMethod(opt.key); if (opt.key === 'none') setLines(ls => ls.map(l => ({ ...l, ert_share: '', vfos_share: '', member_share: '' }))); if (opt.key === 'inter_company') setLines(ls => ls.map(l => ({ ...l, ert_share: '', vfos_share: '' }))) }}
                style={{ textAlign: 'left', padding: '10px 12px', borderRadius: '10px', border: active ? `2px solid ${BLUE}` : '1px solid var(--vfo-border-strong)', background: active ? 'var(--vfo-tint)' : 'var(--vfo-card)', cursor: interCompanyOnly ? 'default' : 'pointer', fontFamily: 'Inter, sans-serif', display: 'flex', gap: '8px', alignItems: 'flex-start', minWidth: 0 }}>
                <span style={{ marginTop: '2px', width: '14px', height: '14px', borderRadius: '50%', border: active ? `4px solid ${BLUE}` : '2px solid var(--vfo-border-strong)', boxSizing: 'border-box', flexShrink: 0 }} />
                <span style={{ minWidth: 0 }}>
                  <span style={{ display: 'block', fontSize: '13px', fontWeight: 700, color: 'var(--vfo-ink)' }}>{opt.title}</span>
                  <span style={{ display: 'block', fontSize: '11.5px', color: 'var(--vfo-muted)', marginTop: '2px' }}>{opt.tag}</span>
                </span>
              </button>
            )
          })}
        </div>
        <div style={{ marginTop: '10px', fontSize: '12.5px', color: 'var(--vfo-muted)', lineHeight: 1.45 }}>
          {PAYMENT_METHODS.find(o => o.key === paymentMethod)?.desc}
        </div>
        {paymentMethod === 'pending' && (
          <div style={{ marginTop: '14px', display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '10px' }}>
            {BANK_CHOICES.map(opt => {
              const active = bankChoice === opt.key
              return (
                <button key={opt.key} type="button" onClick={() => setBankChoice(opt.key)}
                  style={{ textAlign: 'left', padding: '10px 12px', borderRadius: '10px', border: active ? `2px solid ${BLUE}` : '1px solid var(--vfo-border-strong)', background: active ? 'var(--vfo-tint)' : 'var(--vfo-card)', cursor: 'pointer', fontFamily: 'Inter, sans-serif', display: 'flex', gap: '8px', alignItems: 'flex-start', minWidth: 0 }}>
                  <span style={{ marginTop: '2px', width: '14px', height: '14px', borderRadius: '50%', border: active ? `4px solid ${BLUE}` : '2px solid var(--vfo-border-strong)', boxSizing: 'border-box', flexShrink: 0 }} />
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: 'block', fontSize: '13px', fontWeight: 700, color: 'var(--vfo-ink)' }}>{opt.title}</span>
                    <span style={{ display: 'block', fontSize: '11.5px', color: 'var(--vfo-muted)', marginTop: '2px', lineHeight: 1.4 }}>{opt.desc}</span>
                  </span>
                </button>
              )
            })}
          </div>
        )}
        {paymentMethod === 'recurring' && (
          <div style={{ marginTop: '16px', maxWidth: '260px' }}>
            <div style={{ ...colLabel, marginBottom: '6px' }}>Charge day of month</div>
            <select value={chargeDay} onChange={e => setChargeDay(Number(e.target.value))}
              style={{ ...numInput, cursor: 'pointer', background: 'var(--vfo-card)', color: 'var(--vfo-ink)' }}>
              {Array.from({ length: 20 }, (_, i) => i + 1).map(d => (
                <option key={d} value={d}>{ordinal(d)}</option>
              ))}
            </select>
            <div style={{ fontSize: '12px', color: 'var(--vfo-muted)', marginTop: '8px', lineHeight: 1.4 }}>
              The first charge lands on the next occurrence of this day after the specialist completes setup.
            </div>
          </div>
        )}
        {isQuarterlyMethod && (() => {
          const monthOptions = firstMonthOptions()
          const firstIso = firstQuarterlyCharge(firstMonth, chargeDay)
          const chosenLabel = (monthOptions.find(o => o.value === firstMonth) || {}).label || ''
          const moved = !!firstIso && firstIso.slice(0, 7) !== firstMonth
          const qCycle = cycleOfMonth(Number(firstMonth.slice(5, 7)) - 1)
          return (
            <div style={{ marginTop: '16px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 320px) minmax(0, 160px)', gap: '12px' }}>
                <div>
                  <div style={{ ...colLabel, marginBottom: '6px' }}>First charge month</div>
                  <select value={firstMonth} onChange={e => setFirstMonth(e.target.value)}
                    style={{ ...numInput, cursor: 'pointer', background: 'var(--vfo-card)', color: 'var(--vfo-ink)' }}>
                    {monthOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </div>
                <div>
                  <div style={{ ...colLabel, marginBottom: '6px' }}>Charge day of month</div>
                  <select value={chargeDay} onChange={e => setChargeDay(Number(e.target.value))}
                    style={{ ...numInput, cursor: 'pointer', background: 'var(--vfo-card)', color: 'var(--vfo-ink)' }}>
                    {Array.from({ length: 20 }, (_, i) => i + 1).map(d => (
                      <option key={d} value={d}>{ordinal(d)}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div style={{ ...tintBox, marginTop: '12px', marginBottom: 0, padding: '12px 14px' }}>
                <div style={{ ...colLabel, marginBottom: '6px' }}>Charge schedule</div>
                <div style={{ fontSize: '13px', color: 'var(--vfo-ink)', lineHeight: 1.45 }}>
                  {moved && <>The {ordinal(chargeDay)} of {chosenLabel} has passed, so the first charge is {longDate(firstIso)}. </>}
                  Charges on the {ordinal(chargeDay)} of {joinMonths(cycleMonths(qCycle))}, starting {longDate(firstIso)}. If the specialist completes setup after that date, the first charge moves to the next of these dates.
                </div>
                <div style={{ fontSize: '12.5px', color: 'var(--vfo-muted)', marginTop: '6px' }}>
                  First four charges: {quarterlyDatesFrom(firstIso, 4).map(longDate).join(' · ')}
                </div>
              </div>
            </div>
          )
        })()}
      </ProfileCard>

      {/* Recipient lines */}
      <ProfileCard icon="users" title="Revenue shares">
        <div style={{ display: 'grid', gridTemplateColumns: grid, gap: '12px', alignItems: 'end', paddingBottom: '10px', borderBottom: '1px solid var(--vfo-tint)' }}>
          <div style={colLabel}>Member / Recipient</div>
          <div style={colLabel}>ERT Share $</div>
          <div style={colLabel}>VFOS Share $</div>
          <div style={colLabel}>Member Share $</div>
          <div style={colLabel}>Deals</div>
          <div style={colLabel}>Transaction details</div>
          <div />
        </div>

        {lines.length === 0 && (
          <div style={{ padding: '20px 0', textAlign: 'center', color: 'var(--vfo-faint)', fontSize: '13px' }}>No recipients yet — click "Add member" to start.</div>
        )}

        {lines.map(l => {
          const r = l.recipientKey ? recipientByKey[l.recipientKey] : null
          // The house share lands on ERT or on VFOS. A real amount in one locks the other
          // box; a typed 0 locks nothing, so "0 in VFOS" still means "no house share here".
          const ertLocked = noMoney || interCompany || amount(l.vfos_share) > 0
          const vfosLocked = noMoney || interCompany || amount(l.ert_share) > 0
          const houseFilled = String(l.ert_share).trim() !== '' || String(l.vfos_share).trim() !== ''
          return (
            <div key={l.id} style={{ display: 'grid', gridTemplateColumns: grid, gap: '12px', alignItems: 'start', padding: '14px 0', borderBottom: '1px solid var(--vfo-tint)' }}>
              <div>
                <SearchSelect options={recipientOptions} value={l.recipientKey} onChange={k => updateLine(l.id, { recipientKey: k })} placeholder="Select a member…" />
                {r && <RevenueBadge decision={r.revenue_decision} />}
                {r && r.recipient_type === 'member' && !interCompany && (() => {
                  const c = noMoney ? null : previewCommission({ member: r.member, memberConnections, allMembers, ertShare: amount(l.ert_share), vfosShare: amount(l.vfos_share), noRebate: l.no_rebate })
                  return (
                    <>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '8px' }}>
                        <Switch on={!!l.no_rebate} label="No Rebate" onClick={() => updateLine(l.id, { no_rebate: !l.no_rebate })} />
                        <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--vfo-ink)' }}>No Rebate</span>
                      </div>
                      {l.no_rebate && (
                        <div style={{ marginTop: '6px', fontSize: '11.5px', color: 'var(--vfo-muted)', lineHeight: 1.4 }}>The member share is tracked only: the member already has it, so it is not charged or paid. The ERT / VFOS share is charged as normal.</div>
                      )}
                      {c && (
                        <div style={{ marginTop: '6px', fontSize: '11.5px', color: 'var(--vfo-muted)', lineHeight: 1.4 }}>
                          {c.note || <>Partner commission: <strong style={{ color: 'var(--vfo-ink)' }}>{money(c.amount)}</strong> to {c.partner.name} ({c.rate}%), recorded only</>}
                        </div>
                      )}
                    </>
                  )
                })()}
              </div>
              <input style={{ ...numInput, border: noMoney || interCompany ? '1px solid var(--vfo-border-strong)' : reqBorder(houseFilled), ...(ertLocked ? offInput : null) }} disabled={ertLocked} inputMode="decimal" placeholder="0.00" value={l.ert_share} onChange={e => updateLine(l.id, { ert_share: e.target.value })} />
              <input style={{ ...numInput, border: noMoney || interCompany ? '1px solid var(--vfo-border-strong)' : reqBorder(houseFilled), ...(vfosLocked ? offInput : null) }} disabled={vfosLocked} inputMode="decimal" placeholder="0.00" value={l.vfos_share} onChange={e => updateLine(l.id, { vfos_share: e.target.value })} />
              <input style={{ ...numInput, border: noMoney ? '1px solid var(--vfo-border-strong)' : reqBorder(String(l.member_share).trim() !== ''), ...(noMoney ? offInput : null) }} disabled={noMoney} inputMode="decimal" placeholder="0.00" value={l.member_share} onChange={e => updateLine(l.id, { member_share: e.target.value })} />
              <input style={{ ...numInput, border: reqBorder(String(l.deals).trim() !== '') }} inputMode="numeric" placeholder="0" value={l.deals} onChange={e => updateLine(l.id, { deals: e.target.value })} />
              <input style={numInput} placeholder="Optional" value={l.transaction_details} onChange={e => updateLine(l.id, { transaction_details: e.target.value })} />
              <button type="button" onClick={() => removeLine(l.id)} title="Remove"
                style={{ width: '36px', height: '38px', borderRadius: '8px', border: '1px solid #f3d0d0', background: '#fff5f5', color: '#dc2626', cursor: 'pointer', fontSize: '16px', lineHeight: 1 }}>×</button>
            </div>
          )
        })}

        {/* Totals row aligned to columns */}
        {lines.length > 0 && (
          <div style={{ display: 'grid', gridTemplateColumns: grid, gap: '12px', alignItems: 'center', padding: '14px 0 4px', borderTop: '2px solid var(--vfo-border-soft)', marginTop: '2px' }}>
            <div style={{ fontWeight: 700, color: 'var(--vfo-heading)', fontSize: '13px' }}>Totals</div>
            <div style={{ fontWeight: 700, color: 'var(--vfo-ink)', fontSize: '13px' }}>{money(totals.ert)}</div>
            <div style={{ fontWeight: 700, color: 'var(--vfo-ink)', fontSize: '13px' }}>{money(totals.vfos)}</div>
            <div style={{ fontWeight: 700, color: 'var(--vfo-ink)', fontSize: '13px' }}>{money(totals.member)}</div>
            <div style={{ fontWeight: 700, color: 'var(--vfo-ink)', fontSize: '13px' }}>{totals.deals}</div>
            <div />
            <div />
          </div>
        )}

        <button type="button" onClick={addLine}
          style={{ marginTop: '14px', padding: '9px 16px', borderRadius: '8px', border: `1px solid ${BLUE}`, background: 'var(--vfo-card)', color: BLUE, fontWeight: 600, fontSize: '13px', cursor: 'pointer', fontFamily: 'Inter, sans-serif' }}>
          + Add member
        </button>
      </ProfileCard>

      {/* Gross + send */}
      <div style={{ ...card, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <div style={colLabel}>{noMoney ? 'Total gross (nothing is charged)' : alreadyPaid ? 'Total gross (already received — nothing is charged)' : interCompany ? 'Total gross (requested from IAG)' : 'Total gross (charged to specialist)'}</div>
          <div style={{ fontSize: '28px', fontWeight: 800, color: 'var(--vfo-heading)', marginTop: '4px' }}>{money(totals.gross)}</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '6px' }}>
          <button type="button" disabled={!canSend} onClick={send}
            style={{ padding: '14px 28px', borderRadius: '10px', border: 'none', background: canSend ? `linear-gradient(90deg, ${NAVY} 0%, ${BLUE} 100%)` : '#c7d2e4', color: '#fff', fontWeight: 700, fontSize: '15px', cursor: canSend ? 'pointer' : 'not-allowed', fontFamily: 'Inter, sans-serif' }}>
            {sending ? 'Sending…' : noMoney ? `Record ${totals.deals} deal${totals.deals === 1 ? '' : 's'} — no payment` : (paymentMethod === 'pending' ? (bankChoice === 'direct' ? `Record bank transfer, no email — ${money(totals.gross)}` : `Email bank details — ${money(totals.gross)}`) : alreadyPaid ? `Send revenue shares — ${money(totals.gross)}` : interCompany ? `Send transfer request to IAG — ${money(totals.gross)}` : paymentMethod === 'recurring' ? `Send recurring payment link — ${money(totals.gross)}/mo` : isQuarterlyMethod ? `Send recurring payment link — ${money(totals.gross)}/qtr` : `Send Payment Request — ${money(totals.gross)}`)}
          </button>
          {lines.length > 0 && !allLinesComplete && (
            <div style={{ fontSize: '12px', color: '#b45309' }}>{noMoney ? 'Pick a recipient and enter at least 1 deal on every line before recording.' : interCompany ? 'Fill in a recipient, Member $, and Deals for every line before sending.' : 'Fill in a recipient, an ERT $ or VFOS $ (not both), Member $, and Deals for every line before sending.'}</div>
          )}
        </div>
      </div>
    </div>
  )
}
