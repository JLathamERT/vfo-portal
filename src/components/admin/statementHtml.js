// A member statement as one email-safe HTML page (inline styles only), in the portal's
// look: a navy-to-blue strip, one white card, list cards for the month and the year to
// date (Jake 2026-12-07: no boxy grids, no tiles, one order everywhere, Member Share
// first and boldest, no column sized by its words). The sections are
// those of the n8n "Member Revenue Statement" it replaces: the month, then the year to
// date, its summary and the accreditation tiers. The Statements page previews exactly
// this; Send sends exactly this.

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const usd = n => { const v = Number(n) || 0; return `${v < 0 ? '-' : ''}$${Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` }

const NAVY = '#002973', BLUE = '#125ecc', GREEN = '#1b9254', MUTED = '#5b6b8c', PAGE = '#f4f7fd', BORDER = '#e3eaf5', INK = '#1f2a44', LINE = '#edf1f8'
const FONT = "Inter, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
const CARD = `border: 1px solid ${BORDER}; border-radius: 10px; background-color: #ffffff; box-shadow: 0 1px 3px rgba(0, 41, 115, 0.06);`

// The standard sign-off (utils/email-signature.ts VFO_SIGNATURE), placed inside the card
// so the delivery layer finds it and does not add a second one outside the page.
const SIGNATURE = '<p style="color:#00488d;margin-top:24px;border-top:1px solid #00488d;padding-top:16px;margin-bottom:0;"><strong style="font-size:18px;letter-spacing:0.5px;">VFO Services - Proactive Coordinator Team</strong></p>'

// A part of the statement (the month, the year to date, the summary) opens with its own coloured bar: blue for the month, green for the year.
const part = (t, colour = BLUE) => `<div style="margin: 36px 0 4px 0; padding: 11px 16px; border-radius: 8px; background-color: ${colour}; font-size: 13px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: #ffffff;">${esc(t)}</div>`
const heading = t => `<p style="margin: 22px 0 8px 0; font-size: 15px; font-weight: 700; color: ${NAVY};">${esc(t)}</p>`
const none = t => `<p style="margin: 0 0 4px 0; font-size: 13px; color: ${MUTED};">${t}</p>`

// A list card: the first column is who the line is about (left, wider), the rest are
// figures (centred) sharing what is left equally, so a long heading wraps instead of
// widening its column. The column marked `key` (Member Share) is bold.
// With `even`, there is no who-column: every column is a centred figure of the same width
// (the year-to-date rows).
// cols: [label, { key?: true, width?: '34%' }]
function list(cols, rows, totals, { even = false } = {}) {
  const firstWidth = even ? null : cols[0][1]?.width || (cols.length > 3 ? '30%' : '40%')
  const cell = (i, extra = '') => `padding: 10px 12px; text-align: ${i === 0 && !even ? 'left' : 'center'}; vertical-align: middle; ${extra}`
  const head = cols.map(([h], i) => `<th${i === 0 && firstWidth ? ` width="${firstWidth}"` : ''} style="${cell(i, `font-size: 11px; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: ${MUTED}; background-color: ${PAGE}; border-bottom: 1px solid ${BORDER};${i === 0 && firstWidth ? ` width: ${firstWidth};` : ''}`)}">${esc(h)}</th>`).join('')
  const strong = i => cols[i][1]?.key ? `font-weight: 700; color: ${NAVY};` : `color: ${INK};`
  const body = rows.map((r, ri) => `<tr>${r.map((c, i) => `<td style="${cell(i, `font-size: 13px; ${strong(i)}${ri ? ` border-top: 1px solid ${LINE};` : ''}`)}">${c}</td>`).join('')}</tr>`).join('')
  const total = totals ? `<tr>${totals.map((c, i) => `<td style="${cell(i, `font-size: 13px; font-weight: 700; color: ${NAVY}; background-color: ${PAGE}; border-top: 1px solid ${BORDER};`)}">${c}</td>`).join('')}</tr>` : ''
  return `<div style="${CARD} overflow: hidden;"><table role="presentation" cellpadding="0" cellspacing="0" style="width: 100%; table-layout: fixed; border-collapse: collapse; font-family: ${FONT};">
${cols.some(([h]) => h) ? `<thead><tr>${head}</tr></thead>` : ''}<tbody>${body}${total}</tbody></table></div>`
}

// A section with only one figure (introductions, commissions) shows it as one line, not a one-column table.
// Shaded like a table's heading row, with a small grey label, so it does not read as another heading.
const totalLine = v => `<div style="${CARD} background-color: ${PAGE}; padding: 10px 14px;"><span style="font-size: 11px; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: ${MUTED};">Total this year</span>&nbsp;&nbsp;&nbsp;<span style="font-size: 14px; font-weight: 700; color: ${NAVY};">${v}</span></div>`

const sumOf = (rows, k) => rows.reduce((s, r) => s + (Number(r[k]) || 0), 0)
const KEY = { key: true }

export function statementHtml(st) {
  const label = st.isMoneyMapping ? 'Money Mapping' : 'Member Share'
  const m = st.monthly
  const y = st.ytd
  const nextYear = st.year + 1
  const out = []
  const noMonth = 'No transactions this month.'
  const noYear = 'No transactions this year.'

  // ---- the month. One order everywhere, lists and tiles alike: who, Member Share (what the
  // member gets), the money it came from, then the number of deals.
  const specCols = [['Specialist'], [label, KEY], ['Gross'], ['ERT Net'], ['Deals']]
  const specRow = r => [esc(r.specialist), usd(r.share), usd(r.gross), usd(r.ert), r.deals]
  const specTotal = rows => ['Total', usd(sumOf(rows, 'share')), usd(sumOf(rows, 'gross')), usd(sumOf(rows, 'ert')), sumOf(rows, 'deals')]
  out.push(part(`This month - ${st.monthName} ${st.year}`))
  out.push(heading('VFO Specialist Revenue'))
  out.push(m.specialist.length ? list(specCols, m.specialist.map(specRow), specTotal(m.specialist)) : none(noMonth))
  if (!st.isCorporate) {
    out.push(heading('Corporate Member VFO Revenue'))
    out.push(m.corporate.length ? list([['Corporate Member', { width: '24%' }], ['Specialist'], [label, KEY], ['Gross'], ['ERT Net'], ['Deals']],
      m.corporate.map(r => [esc(r.corporateName), ...specRow(r)]), ['Total', '', ...specTotal(m.corporate).slice(1)]) : none(noMonth))
  }
  out.push(heading('No Rebate Revenue'))
  out.push(m.noRebate.length ? list(specCols, m.noRebate.map(specRow), specTotal(m.noRebate)) : none(noMonth))
  const svcCols = [['Client', { width: '26%' }], [label, KEY], ['Gross'], ['VFOS Share'], ['Strategic Partner'], ['Deals']]
  for (const [rows, title] of [[m.holistic, 'VFOS Holistic Planning Fees'], [m.tax, 'VFOS Tax Planning Fees']]) {
    out.push(heading(title))
    out.push(rows.length ? list(svcCols, rows.map(r => [esc(r.client), usd(r.share), usd(r.gross), usd(r.vfos), usd(r.strategic), r.deals]),
      ['Total', usd(sumOf(rows, 'share')), usd(sumOf(rows, 'gross')), usd(sumOf(rows, 'vfos')), usd(sumOf(rows, 'strategic')), sumOf(rows, 'deals')]) : none(noMonth))
  }
  out.push(heading('Member Introductions'))
  out.push(m.introductions.length ? list([['Introduced'], ['Payment', KEY], ['Type']], m.introductions.map(r => [esc(r.introduced), usd(r.amount), esc(r.type || '—')]),
    ['Total', usd(sumOf(m.introductions, 'amount')), '']) : none(noMonth))
  out.push(heading('Connected Member - VFO Commission'))
  out.push(m.advisorCommission.length ? list([['Advisor Name'], ['Amount', KEY], ['Connection Type']], m.advisorCommission.map(r => [esc(r.name), usd(r.amount), esc(r.connectionType || '—')]),
    ['Total', usd(sumOf(m.advisorCommission, 'amount')), '']) : none(noMonth))
  out.push(heading('Accountant Partner Commission'))
  out.push(m.accountantCommission.length ? list([['Accountant Name'], ['Amount', KEY]], m.accountantCommission.map(r => [esc(r.name), usd(r.amount)]),
    ['Total', usd(sumOf(m.accountantCommission, 'amount'))]) : none(noMonth))

  // ---- the year to date: each section one full-width row in the month's list style, same order
  out.push(`<div style="margin: 40px 0 0 0; border-top: 1px solid ${BORDER};"></div>`)
  out.push(part(`Year to date - ${st.year}`, GREEN))
  const ytdSpec = (title, s) => {
    out.push(heading(title))
    if (![s.share, s.ert, s.gross, s.rebate, s.creditNote, s.deals].some(v => Number(v))) { out.push(none(noYear)); return }
    out.push(list([[label, KEY], ['Gross'], ['ERT Net'], ['Deals'], ['Accreditation Rebate'], ['Accreditation Credit Note']],
      [[usd(s.share), usd(s.gross), usd(s.ert), s.deals || 0, usd(s.rebate), usd(s.creditNote)]], null, { even: true }))
  }
  ytdSpec('VFO Specialist Revenue', y.specialist)
  if (!st.isCorporate) ytdSpec('Corporate Member VFO Revenue', y.corporate)
  out.push(heading('No Rebate Revenue'))
  out.push([y.noRebate.share, y.noRebate.ert, y.noRebate.gross, y.noRebate.deals].some(v => Number(v))
    ? list([[label, KEY], ['Gross'], ['ERT Net'], ['Deals']], [[usd(y.noRebate.share), usd(y.noRebate.gross), usd(y.noRebate.ert), y.noRebate.deals || 0]], null, { even: true })
    : none(noYear))
  for (const [s, title] of [[y.holistic, 'VFOS Holistic Planning Fees'], [y.tax, 'VFOS Tax Planning Fees']]) {
    out.push(heading(title))
    out.push([s.share, s.gross, s.deals].some(v => Number(v))
      ? list([[label, KEY], ['Gross'], ['VFOS Share'], ['Strategic Partner'], ['Deals']], [[usd(s.share), usd(s.gross), usd(s.vfos), usd(s.strategic), s.deals || 0]], null, { even: true })
      : none(noYear))
  }
  for (const [amount, title] of [[y.introductions.amount, 'Member Introductions'], [y.advisorCommission.amount, 'Connected Member - VFO Commission'], [y.accountantCommission.amount, 'Accountant Partner Commission']]) {
    out.push(heading(title))
    out.push(Number(amount) ? totalLine(usd(amount)) : none(noYear))
  }

  // ---- the summary and the tiers (the n8n statement's own wording)
  out.push(part(`Year-to-date summary - ${st.year}`, GREEN))
  const small = t => `<span style="font-size: 12px; color: ${MUTED};"> (${t})</span>`
  out.push(`<div style="margin-top: 12px;">${list([['', { width: '64%' }], ['', KEY]], [
    [`Total ${label}`, usd(st.summary.memberShare)],
    ['Total Deals', st.summary.deals],
    [`Accreditation Rebate${small(`payable January ${nextYear}`)}`, usd(st.summary.rebate)],
    [`Accreditation Credit Note${small(`applied to Membership in ${nextYear}`)}`, usd(st.summary.creditNote)],
  ])}</div>`)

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
  out.push(heading(st.double ? 'ERT Double Accreditation Rebate Tiers' : 'ERT Accreditation Rebate Tiers'))
  out.push(list([['', { width: '40%' }], ['']], tierRows))
  out.push(heading('ERT Accreditation Credit Note Tiers'))
  out.push(list([['', { width: '40%' }], ['']], noteRows))
  out.push(`<p style="margin: 24px 0 0 0; font-size: 12px; line-height: 1.6; color: ${MUTED};">Please Note: Statements follow accrual accounting principles, and reflect activity that has happened in the month (as well as year-to-date), and show what has become payable, based on the calendar month activity. If you have not yet received a particular payment, then please be assured that the payment will be sent to you within a matter of days.</p>
<p style="margin: 8px 0 0 0; font-size: 12px; line-height: 1.6; color: ${MUTED};">If you have any questions about this statement, please contact us.</p>`)

  return `<!DOCTYPE html>
<html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin: 0; padding: 0; background-color: ${PAGE}; font-family: ${FONT}; color: ${INK};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color: ${PAGE}; border-collapse: collapse;"><tr><td style="padding: 24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width: 760px; margin: 0 auto; border-collapse: separate; font-family: ${FONT};">
<tr><td style="background-color: ${NAVY}; background-image: linear-gradient(90deg, ${NAVY} 0%, ${BLUE} 100%); border-radius: 12px 12px 0 0; padding: 22px 28px;">
<div style="font-size: 11px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; color: #cfe0ff;">VFO Services</div>
<div style="font-size: 22px; font-weight: 700; color: #ffffff; margin-top: 4px;">Revenue Statement - ${esc(st.monthName)} ${st.year}</div>
<div style="font-size: 13px; color: #dbe7ff; margin-top: 6px;">${esc(st.name)} &nbsp;|&nbsp; Member ${esc(st.member)}</div>
</td></tr>
<tr><td style="background-color: #ffffff; border: 1px solid ${BORDER}; border-top: 0; border-radius: 0 0 12px 12px; padding: 4px 28px 28px 28px;">
${out.join('\n')}
${SIGNATURE}
</td></tr>
</table>
</td></tr></table>
</body></html>`
}

// Subject as the send builds it (TEAM_RULES §8: ends with the member's name, dropped if there is none).
export const statementSubject = st => `Revenue Statement - ${st.monthName} ${st.year}${st.name && st.name !== st.member ? ` - ${st.name}` : ''}`
