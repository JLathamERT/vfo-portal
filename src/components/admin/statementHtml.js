// A member statement as one email-safe HTML page (inline styles only), laid out like
// the n8n "Member Revenue Statement" it replaces: the month's sections (blue), then the
// year to date (green) and its summary box with the accreditation tiers. The Statements
// page previews exactly this; sending (when built) sends exactly this.


const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const usd = n => { const v = Number(n) || 0; return `${v < 0 ? '-' : ''}$${Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` }

const BLUE = { head: '#00488d', border: '#003d73' }
const GREEN = { head: '#27ae60', border: '#229954' }
const td = 'padding: 8px 10px; border: 1px solid #dddddd; text-align: center; white-space: nowrap;'
const tdTotal = `${td} background-color: #ecf0f1; font-weight: bold;`
const th = c => `background-color: ${c.head}; color: #ffffff; padding: 10px; text-align: center; border: 1px solid ${c.border}; white-space: nowrap;`
const h2 = t => `<h2 style="color: #00488d; margin-top: 30px; margin-bottom: 15px; font-size: 18px;">${esc(t)}</h2>`
const h3 = t => `<h3 style="color: #27ae60; margin-top: 25px; margin-bottom: 10px;">${esc(t)}</h3>`
const none = t => `<p style="color: #7f8c8d; font-style: italic; margin-bottom: 20px;">${t}</p>`

function table(colour, headers, rows, totals) {
  return `<div style="overflow-x: auto; -webkit-overflow-scrolling: touch;"><table style="min-width: 550px; width: 100%; border-collapse: collapse; margin-bottom: 20px;">
<thead><tr>${headers.map(h => `<th style="${th(colour)}">${esc(h)}</th>`).join('')}</tr></thead>
<tbody>${rows.map(r => `<tr>${r.map(c => `<td style="${td}">${c}</td>`).join('')}</tr>`).join('')}${totals ? `<tr>${totals.map(c => `<td style="${tdTotal}">${c}</td>`).join('')}</tr>` : ''}</tbody></table></div>`
}

const sumOf = (rows, k) => rows.reduce((s, r) => s + (Number(r[k]) || 0), 0)

export function statementHtml(st) {
  const label = st.isMoneyMapping ? 'Money Mapping' : 'Member Share'
  const m = st.monthly
  const y = st.ytd
  const nextYear = st.year + 1
  const out = []

  // ---- the month
  const specRows = rows => rows.map(r => [usd(r.share), usd(r.ert), usd(r.gross), esc(r.specialist), r.deals])
  out.push(h2('VFO Specialist Revenue'))
  out.push(m.specialist.length ? table(BLUE, [label, 'ERT Net', 'Gross', 'Specialist', 'Deals'], specRows(m.specialist),
    [usd(sumOf(m.specialist, 'share')), usd(sumOf(m.specialist, 'ert')), usd(sumOf(m.specialist, 'gross')), 'TOTAL', sumOf(m.specialist, 'deals')]) : none('No transactions this period'))
  if (!st.isCorporate && m.corporate.length) {
    out.push(h2('Corporate Member VFO Revenue'))
    out.push(table(BLUE, ['Corporate Member', label, 'ERT Net', 'Gross', 'Specialist', 'Deals'], m.corporate.map(r => [esc(r.corporateName), ...specRows([r])[0]]),
      ['TOTAL', usd(sumOf(m.corporate, 'share')), usd(sumOf(m.corporate, 'ert')), usd(sumOf(m.corporate, 'gross')), '', sumOf(m.corporate, 'deals')]))
  }
  if (m.noRebate.length) {
    out.push(h2('No Rebate Revenue'))
    out.push(table(BLUE, [label, 'ERT Net', 'Gross', 'Specialist', 'Deals'], specRows(m.noRebate),
      [usd(sumOf(m.noRebate, 'share')), usd(sumOf(m.noRebate, 'ert')), usd(sumOf(m.noRebate, 'gross')), 'TOTAL', sumOf(m.noRebate, 'deals')]))
  }
  const svcRows = rows => rows.map(r => [usd(r.share), usd(r.strategic), usd(r.vfos), usd(r.gross), esc(r.client), r.deals])
  const svcTotals = rows => [usd(sumOf(rows, 'share')), usd(sumOf(rows, 'strategic')), usd(sumOf(rows, 'vfos')), usd(sumOf(rows, 'gross')), 'TOTAL', sumOf(rows, 'deals')]
  for (const [rows, title] of [[m.holistic, 'VFOS Holistic Planning Fees'], [m.tax, 'VFOS Tax Planning Fees']]) {
    if (!rows.length) continue
    out.push(h2(title))
    out.push(table(BLUE, [label, 'Strategic Partner', 'VFOS Share', 'Gross', 'Client', 'Deals'], svcRows(rows), svcTotals(rows)))
  }
  if (m.introductions.length) {
    out.push(h2('Member Introductions'))
    out.push(table(BLUE, ['Type', 'Payment', 'Introduced'], m.introductions.map(r => [esc(r.type || '—'), usd(r.amount), esc(r.introduced)]),
      ['TOTAL', usd(sumOf(m.introductions, 'amount')), '']))
  }
  if (m.advisorCommission.length) {
    out.push(h2('Connected Member - VFO Commission'))
    out.push(table(BLUE, ['Amount', 'Connection Type', 'Advisor Name'], m.advisorCommission.map(r => [usd(r.amount), esc(r.connectionType || '—'), esc(r.name)]),
      [usd(sumOf(m.advisorCommission, 'amount')), 'TOTAL', '']))
  }
  if (m.accountantCommission.length) {
    out.push(h2('Accountant Partner Commission'))
    out.push(table(BLUE, ['Amount', 'Accountant Name'], m.accountantCommission.map(r => [usd(r.amount), esc(r.name)]),
      [usd(sumOf(m.accountantCommission, 'amount')), 'TOTAL']))
  }

  // ---- the year to date
  out.push(`<h1 style="color: #27ae60; border-bottom: 2px solid #27ae60; padding-bottom: 10px; margin-top: 40px;">Year-to-Date Summary (${st.year})</h1>`)
  const ytdSpec = (title, s) => {
    out.push(h3(title))
    out.push([s.share, s.ert, s.gross, s.rebate, s.creditNote, s.deals].some(v => Number(v))
      ? table(GREEN, [label, 'ERT Net', 'Gross', 'Accreditation Rebate', 'Accreditation Credit Note', 'Deals'], [[usd(s.share), usd(s.ert), usd(s.gross), usd(s.rebate), usd(s.creditNote), s.deals]])
      : none('No transactions year-to-date'))
  }
  ytdSpec('VFO Specialist Revenues', y.specialist)
  if (!st.isCorporate && [y.corporate.share, y.corporate.ert, y.corporate.rebate, y.corporate.creditNote, y.corporate.deals].some(v => Number(v))) ytdSpec('Corporate Member VFO Revenues', y.corporate)
  if ([y.noRebate.share, y.noRebate.ert, y.noRebate.deals].some(v => Number(v))) {
    out.push(h3('No Rebate Revenues'))
    out.push(table(GREEN, [label, 'ERT Net', 'Gross', 'Deals'], [[usd(y.noRebate.share), usd(y.noRebate.ert), usd(y.noRebate.gross), y.noRebate.deals]]))
  }
  for (const [s, title] of [[y.holistic, 'VFOS Holistic Planning Fees'], [y.tax, 'VFOS Tax Planning Fees']]) {
    out.push(h3(title))
    out.push([s.share, s.gross, s.deals].some(v => Number(v))
      ? table(GREEN, [label, 'Strategic Partner', 'VFOS Share', 'Gross', 'Deals'], [[usd(s.share), usd(s.strategic), usd(s.vfos), usd(s.gross), s.deals]])
      : none('No transactions year-to-date'))
  }
  for (const [amount, title] of [[y.introductions.amount, 'Member Introductions'], [y.advisorCommission.amount, 'Connected Member - VFO Commission'], [y.accountantCommission.amount, 'Accountant Partner Commission']]) {
    out.push(h3(title))
    out.push(Number(amount) ? table(GREEN, ['Amount'], [[usd(amount)]]) : none('No transactions year-to-date'))
  }

  // ---- summary box and the tiers (the n8n statement's own wording)
  const tierRows = st.double ? [
    ['$0 to $49,999', '10% Rebate on entire amount'],
    ['$50,000 to $124,999', '25% Rebate on excess above $50,000'],
    ['$125,000 to $249,999', '50% Rebate on excess above $125,000'],
    ['$250,000 to $374,999', '60% Rebate on excess above $250,000'],
    ['$375,000+', '70% Rebate on excess above $375,000'],
  ] : [
    ['$0 to $49,999', '$0 Rebate'],
    ['$50,000 to $74,999', '10% Rebate on excess above $50,000'],
    ['$75,000 to $124,999', '25% Rebate on excess above $75,000'],
    ['$125,000 to $249,999', '50% Rebate on excess above $125,000'],
    ['$250,000 to $374,999', '60% Rebate on excess above $250,000'],
    ['$375,000+', '70% Rebate on excess above $375,000'],
  ]
  const noteRows = [
    ['$0 to $49,999', '$0 Credit Note'],
    ['$50,000 to $74,999', '$6,000 Membership Fees Credit Note'],
    ['$75,000 to $99,999', '$9,000 Membership Fees Credit Note'],
    ['$100,000+', '$18,000 Membership Fees Credit Note'],
  ]
  const line = (t, v) => `<tr><td style="padding: 8px 0; font-size: 14px;">${t}</td><td style="padding: 8px 0; text-align: right; font-size: 14px;">${v}</td></tr>`
  out.push(`<div style="margin-top: 30px; padding: 20px; background-color: #e8f5e9; border-radius: 5px; border: 2px solid #27ae60;">
<h3 style="color: #27ae60; margin-top: 0; margin-bottom: 15px;">Year-to-Date Summary</h3>
<table style="width: 100%; border-collapse: collapse;">
${line(`Total ${label}`, usd(st.summary.memberShare))}
${line('Total Deals', st.summary.deals)}
${line(`Total Accreditation Rebate (payable January ${nextYear})`, usd(st.summary.rebate))}
${line(`Total Accreditation Credit Note (applied to Membership in ${nextYear})`, usd(st.summary.creditNote))}
</table></div>`)
  const plain = rows => `<table style="width: 100%; border-collapse: collapse; margin-bottom: 20px;">${rows.map(([a, b]) => `<tr><td style="padding: 6px 10px; border: 1px solid #dddddd;">${a}</td><td style="padding: 6px 10px; border: 1px solid #dddddd;">${b}</td></tr>`).join('')}</table>`
  out.push(`<div style="margin-top: 20px;"><h4 style="color: #27ae60; margin-top: 0; margin-bottom: 15px; font-size: 14px;">${st.double ? 'ERT Double Accreditation Rebate Tiers' : 'ERT Accreditation Rebate Tiers'}</h4>
${plain(tierRows)}
<h4 style="color: #27ae60; margin-top: 0; margin-bottom: 15px; font-size: 14px;">ERT Accreditation Credit Note Tiers</h4>
${plain(noteRows)}</div>
<p style="color: #7f8c8d; font-size: 12px; margin-top: 25px; line-height: 1.5;">Please Note: Statements follow accrual accounting principles, and reflect activity that has happened in the month (as well as year-to-date), and show what has become payable, based on the calendar month activity. If you have not yet received a particular payment, then please be assured that the payment will be sent to you within a matter of days.</p>
<p style="color: #7f8c8d; font-size: 12px;">This statement was automatically generated. If you have any questions, please contact us.</p>`)

  return `<!DOCTYPE html>
<html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="font-family: Arial, sans-serif; font-size: 14px; color: #333333; max-width: 800px; margin: 0 auto; padding: 20px; background-color: #ffffff;">
<h1 style="color: #2c3e50; border-bottom: 2px solid #00488d; padding-bottom: 10px; margin-top: 0;">Member Revenue Statement</h1>
<p style="margin: 5px 0;"><strong>Member:</strong> ${esc(st.name)} (${esc(st.member)})</p>
<p style="margin: 5px 0 20px 0;"><strong>Period:</strong> ${esc(st.monthName)} ${st.year}</p>
${out.join('\n')}
</body></html>`
}

export const statementSubject = st => `Revenue Statement - ${st.monthName} ${st.year}`
