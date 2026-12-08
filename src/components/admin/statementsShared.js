// Member revenue statements (Portal 2027 piece 4, plan docs/plans/portal-2027/README.md).
// One statement per member per month, for every member with any activity that year,
// built from the same loads and calculations as the Accounting Revenue pages (so a
// statement always agrees with Specialist / Holistic / Tax Revenue, refunds included)
// plus member_statements_load (accreditation settings, introduction payments).
// Replaces the n8n "Monthly Member Revenue Statements" workflow's end result.

import { requestDate, isInterCompanyRequest } from './specialistRevenueShared'
import { clearedPayments, inPeriod } from './holisticShared'
import { clearedTaxPayments } from './taxShared'
import { leadMemberNumberOf } from '../shared/corporateMember'

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

// ERT accreditation rebate on a member's yearly Elite Net (the ERT / VFOS income from
// their specialist payments), marginal like a tax band. Checked against all 88 rows
// of the sheets' 2026 accreditation tab (2026-12-07).
export const SINGLE_TIERS = [[0, 0], [50000, 0.10], [75000, 0.25], [125000, 0.50], [250000, 0.60], [375000, 0.70]]
export const DOUBLE_TIERS = [[0, 0.10], [50000, 0.25], [125000, 0.50], [250000, 0.60], [375000, 0.70]]
export const CREDIT_NOTE_TIERS = [[50000, 6000], [75000, 9000], [100000, 18000]]

export function accreditationRebate(eliteNet, double) {
  const tiers = double ? DOUBLE_TIERS : SINGLE_TIERS
  let total = 0
  tiers.forEach(([start, rate], i) => {
    const end = i + 1 < tiers.length ? tiers[i + 1][0] : Infinity
    if (eliteNet > start) total += rate * (Math.min(eliteNet, end) - start)
  })
  return Math.round(total * 100) / 100
}

export function accreditationCreditNote(eliteNet) {
  let note = 0
  for (const [from, amount] of CREDIT_NOTE_TIERS) if (eliteNet >= from) note = amount
  return note
}

const num = v => Number(v) || 0
const NR = /-NR[AB]$/
const monthOf = d => {
  const day = /^(\d{4})-(\d{2})-\d{2}$/.exec(String(d))
  return day ? Number(day[2]) - 1 : new Date(d).getMonth()
}
const nameOf = m => (m ? `${m.first_name || ''} ${m.last_name || ''}`.trim() : '') || ''

// The statements for one month (0-11) of a year. includeSandbox: the test site's
// specialist payments are all sandbox, so it counts them; live never does.
export function buildStatements({ requests = [], holistic = [], tax = [], members = [], introductions = [], year, month, includeSandbox = false }) {
  const byNo = {}
  for (const m of members) byNo[String(m.member_number)] = m
  const leadOf = n => leadMemberNumberOf(byNo[n]) || null

  // Every specialist line of the year up to and including the month.
  const lines = []
  for (const r of requests) {
    if (isInterCompanyRequest(r)) continue
    if (!includeSandbox && r.sandbox) continue
    if (r.payment_status !== 'received' && r.payment_status !== 'recorded') continue
    const d = requestDate(r)
    if (!inPeriod(d, year, -1)) continue
    const mon = monthOf(d)
    if (mon > month) continue
    for (const l of r.lines || []) {
      if (l.recipient_type === 'specialist' || !l.member_number) continue
      const raw = String(l.member_number)
      const member = raw.replace(NR, '')
      const nr = !!l.no_rebate || NR.test(raw)
      const share = nr ? num(l.no_rebate_member_share) : num(l.member_share)
      const ert = num(l.ert_share) + num(l.vfos_share)
      lines.push({
        mon, date: d, member, nr, share, ert, gross: share + ert, deals: num(l.deals),
        specialist: r.specialist_name || '—',
        commissionTo: l.commission_member_number ? String(l.commission_member_number) : null,
        commission: num(l.commission_amount),
      })
    }
  }

  // Holistic / tax payments, as the Revenue pages draw them (refund rows included).
  const service = []
  for (const [list, program] of [[clearedPayments(holistic), 'holistic'], [clearedTaxPayments(tax), 'tax']]) {
    for (const p of list) {
      if (!p.memberNumber || !inPeriod(p.clearedAt, year, -1)) continue
      const mon = monthOf(p.clearedAt)
      if (mon > month) continue
      service.push({
        program, mon, member: String(p.memberNumber), client: p.clientName + (p.kind && program === 'tax' ? ` · ${p.kind}` : ''),
        share: num(p.member), strategic: num(p.strategic), vfos: num(p.vfos), gross: num(p.amount),
        deals: p.amount > 0 ? 1 : p.amount < 0 ? -1 : 0, date: p.clearedAt,
      })
    }
  }

  const intros = introductions
    .filter(p => includeSandbox || !p.sandbox)
    .map(p => ({ ...p, mon: monthOf(String(p.period_month).slice(0, 10)) }))
    .filter(p => String(p.period_month).startsWith(String(year)) && p.mon <= month)

  // Elite Net per member number for the year so far: own lines and No Rebate lines
  // apart. Each person goes through the tiers on their own (as the sheets do), then
  // a corporate member's figures are added to their lead's statement.
  const elite = {}
  for (const l of lines) {
    const e = elite[l.member] || (elite[l.member] = { own: 0, nr: 0 })
    if (l.nr) e.nr += l.ert; else e.own += l.ert
  }
  const doubleFor = n => !!(byNo[leadOf(n) || n]?.double_accreditation)
  const accred = n => {
    const e = elite[n] || { own: 0, nr: 0 }
    return {
      rebate: accreditationRebate(e.own, doubleFor(n)),
      creditNote: accreditationCreditNote(e.own) + accreditationCreditNote(e.nr),
    }
  }

  const sum = (rows, k) => rows.reduce((s, r) => s + num(r[k]), 0)
  const numbers = new Set([
    ...lines.map(l => l.member), ...service.map(s => s.member),
    ...intros.map(p => String(p.introducer_member_number)),
    ...lines.filter(l => l.commissionTo && l.commission).map(l => l.commissionTo),
  ])

  const out = []
  for (const n of numbers) {
    const m = byNo[n]
    const isCorporate = !!leadOf(n)
    const corporateNos = isCorporate ? [] : members.filter(x => leadOf(String(x.member_number)) === n).map(x => String(x.member_number))
    const corpSet = new Set(corporateNos)
    const own = lines.filter(l => l.member === n && !l.nr)
    const corp = lines.filter(l => corpSet.has(l.member) && !l.nr).map(l => ({ ...l, corporateName: nameOf(byNo[l.member]) || l.member }))
    const noRebate = lines.filter(l => l.member === n && l.nr)
    const hol = service.filter(s => s.member === n && s.program === 'holistic')
    const tx = service.filter(s => s.member === n && s.program === 'tax')
    const intro = intros.filter(p => String(p.introducer_member_number) === n).map(p => {
      const who = byNo[String(p.introduced_member_number)]
      return { mon: p.mon, amount: num(p.amount), introduced: nameOf(who) || p.introduced_member_number, type: who?.introduction_type || '' }
    })
    const comm = lines.filter(l => l.commissionTo === n && l.commission).map(l => {
      const who = byNo[l.member]
      return { mon: l.mon, amount: l.commission, name: nameOf(who) || l.member, accountant: who?.member_category === 'accountant', connectionType: who?.connection_type || '' }
    })
    const advisorComm = comm.filter(c => !c.accountant)
    const accountantComm = comm.filter(c => c.accountant)

    const ownAccred = accred(n)
    const corpAccred = corporateNos.reduce((a, c) => { const x = accred(c); return { rebate: a.rebate + x.rebate, creditNote: a.creditNote + x.creditNote } }, { rebate: 0, creditNote: 0 })

    const inMonth = rows => rows.filter(r => r.mon === month)
    const st = {
      member: n, name: nameOf(m) || n, year, month, monthName: MONTHS[month],
      isCorporate, isMoneyMapping: m?.revenue_decision === 'Money Mapping', double: doubleFor(n),
      monthly: {
        specialist: inMonth(own), corporate: inMonth(corp), noRebate: inMonth(noRebate), holistic: inMonth(hol), tax: inMonth(tx),
        introductions: inMonth(intro), advisorCommission: inMonth(advisorComm), accountantCommission: inMonth(accountantComm),
      },
      ytd: {
        specialist: { share: sum(own, 'share'), ert: sum(own, 'ert'), gross: sum(own, 'gross'), deals: sum(own, 'deals'), ...ownAccred },
        corporate: { share: sum(corp, 'share'), ert: sum(corp, 'ert'), gross: sum(corp, 'gross'), deals: sum(corp, 'deals'), ...corpAccred },
        noRebate: { share: sum(noRebate, 'share'), ert: sum(noRebate, 'ert'), gross: sum(noRebate, 'gross'), deals: sum(noRebate, 'deals') },
        holistic: { share: sum(hol, 'share'), strategic: sum(hol, 'strategic'), vfos: sum(hol, 'vfos'), gross: sum(hol, 'gross'), deals: sum(hol, 'deals') },
        tax: { share: sum(tx, 'share'), strategic: sum(tx, 'strategic'), vfos: sum(tx, 'vfos'), gross: sum(tx, 'gross'), deals: sum(tx, 'deals') },
        introductions: { amount: sum(intro, 'amount'), count: intro.length },
        advisorCommission: { amount: sum(advisorComm, 'amount') },
        accountantCommission: { amount: sum(accountantComm, 'amount') },
      },
    }
    const y = st.ytd
    st.summary = {
      memberShare: y.specialist.share + y.corporate.share + y.noRebate.share + y.holistic.share + y.tax.share,
      deals: y.specialist.deals + y.corporate.deals + y.noRebate.deals + y.holistic.deals + y.tax.deals,
      rebate: y.specialist.rebate + y.corporate.rebate,
      creditNote: y.specialist.creditNote + y.corporate.creditNote,
    }
    st.monthShare = [st.monthly.specialist, st.monthly.corporate, st.monthly.noRebate, st.monthly.holistic, st.monthly.tax].reduce((s, rows) => s + sum(rows, 'share'), 0)
    const active = Object.values(y).some(sec => Object.values(sec).some(v => num(v) !== 0))
    if (active) out.push(st)
  }
  return out.sort((a, b) => a.name.localeCompare(b.name))
}
