// The partner commission on a specialist deal line, as a PREVIEW for the New Payment
// form. The backend stamps the real figure when the deal is saved, with the same rule:
// utils/specialist-revenue-commission.ts in the edge repo — change both together.
//   - an accountant's partner is the one member they are connected to, at 10%;
//   - anyone else's partner is who introduced them, at their Introducer Benefit %.
// No commission on a No Rebate deal, a deal with no ERT / VFOS share,
// or an accountant connected to more than one member.

export const ACCOUNTANT_PARTNER_RATE = 10

export function ratePercentOf(connectionType) {
  const m = String(connectionType ?? '').match(/^\s*(\d+(?:\.\d+)?)\s*%/)
  return m ? Number(m[1]) : 0
}

const numberOf = (m) => String(m?.member_number ?? m?.plugin_member_number ?? '')

// Returns { partner, rate, amount } or { note } (why there is none, when it is worth
// saying) or null.
export function previewCommission({ member, memberConnections = [], allMembers = [], ertShare = 0, vfosShare = 0, noRebate = false }) {
  if (!member || noRebate) return null
  const base = (Number(ertShare) || 0) + (Number(vfosShare) || 0)
  if (!(base > 0)) return null
  const me = numberOf(member)
  let partnerNumber = null
  let rate = 0
  if (member.member_category === 'accountant') {
    const set = new Set()
    for (const c of memberConnections) {
      if (String(c.member_a) === me) set.add(String(c.member_b))
      else if (String(c.member_b) === me) set.add(String(c.member_a))
    }
    if (set.size > 1) return { note: 'No partner commission: this accountant is connected to more than one member' }
    if (set.size === 1) { partnerNumber = [...set][0]; rate = ACCOUNTANT_PARTNER_RATE }
  } else if (member.introduced_by_member_number) {
    partnerNumber = String(member.introduced_by_member_number)
    rate = ratePercentOf(member.connection_type)
    if (!(rate > 0)) return { note: 'No partner commission: the introducer has no Introducer Benefit %' }
  }
  if (!partnerNumber || !(rate > 0)) return null
  const partner = allMembers.find(m => numberOf(m) === partnerNumber)
  const name = partner ? `${partner.first_name || ''} ${partner.last_name || ''}`.trim() || partner.name || partnerNumber : partnerNumber
  return { partner: { number: partnerNumber, name }, rate, amount: Math.round(base * rate) / 100 }
}
