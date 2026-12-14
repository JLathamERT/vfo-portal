import { createPdf, pdfFilename, PDF_GREEN, PDF_ORANGE } from '../../lib/exportPdf'
import { formatDate } from '../../lib/dates'

// The CIQ as a PDF (Portal Backlog #44). Loaded with a dynamic import on the
// first click, like jsPDF itself. Two documents:
// - saveCiqPdf: admin / owning member, the sections ticked in the Save as PDF
//   window, in CIQ_PDF_SECTIONS order, each on a new page.
// - saveClientPlanPdf: the client's My Plan tab, the One Page Plan on screen.
//
// SECOND COPY: the Diagnostic answers section repeats the questionnaire's wording
// and answer keys from the form in MemberCIQ.jsx (and the Report section its
// report rows). A question changed there is changed here too.

export const CIQ_PDF_SECTIONS = [
  { key: 'diagnostic', label: 'Diagnostic answers' },
  { key: 'report', label: 'Report' },
  { key: 'prioritization', label: 'Prioritization decisions' },
  { key: 'plan', label: 'One Page Plan (latest version)', default: true },
  { key: 'history', label: 'One Page Plan history (all saved versions)' },
]

const PLAN_INTRO = 'Having completed: Client Information Questionnaire to identify areas of interest, and Prioritization Process to determine immediate / later areas of focus.'
const IMMEDIATE = ['Immediate Priorities', 'We will begin to address these priorities with immediate effect']
const PARKED = ['Parked Priorities', 'We will reconsider these parked priorities at our next Partners In Planning Meeting']
const COMPLETED = ['Completed', 'Priorities that have been addressed and completed']

const fullName = (c) => `${c?.first_name || ''} ${c?.last_name || ''}`.trim()
const timeOf = (iso) => String(iso || '').split('T')[1]?.substring(0, 5) || ''
const parseBiz = (answers) => { try { return JSON.parse(answers.businesses || '[]') } catch { return [] } }

// One plan item from either shape: the member's ciq_priorities row (item_key ...)
// or the client payload (key, label, section, detail, progress).
function planItem(p) {
  const key = p.item_key ?? p.key ?? ''
  const label = p.item_label ?? p.label ?? ''
  const section = p.item_section ?? p.section ?? ''
  const detail = p.item_value ?? p.detail ?? ''
  const isOther = key.includes('other_focus')
  const bizMatch = section.match(/Business Advisory — (.+)/)
  const mainText = isOther ? (detail || label) : label
  return {
    decision: p.decision,
    progress: p.progress_status ?? p.progress ?? null,
    main: `${bizMatch ? `${mainText} — ${bizMatch[1]}` : mainText}${p.notes ? ` — ${p.notes}` : ''}`,
    section: bizMatch ? 'Business Advisory' : section,
  }
}

function planItems(pdf, items) {
  if (!items.length) return pdf.none()
  for (const it of items) pdf.item(it.main, it.section, it.progress === 'in_progress' ? { text: 'In Progress', color: PDF_ORANGE } : null)
}

// The One Page Plan's boxes. `showCompleted` (the latest version) lists the
// Completed box when it has items; a history version, like the screen, shows
// Immediate (not completed) and Parked only.
function planBoxes(pdf, rawItems, showCompleted) {
  const items = rawItems.map(planItem)
  const immediate = items.filter(p => p.decision === 'prioritize' && p.progress !== 'completed')
  const parked = items.filter(p => p.decision === 'park')
  const completed = items.filter(p => p.decision === 'prioritize' && p.progress === 'completed')
  pdf.card(...IMMEDIATE); planItems(pdf, immediate)
  pdf.card(...PARKED); planItems(pdf, parked)
  if (showCompleted && completed.length) { pdf.card(...COMPLETED); planItems(pdf, completed) }
}

const snapshotList = (snap) => {
  try { const s = typeof snap.snapshot === 'string' ? JSON.parse(snap.snapshot) : snap.snapshot; return Array.isArray(s) ? s : [] } catch { return [] }
}

// ─── Diagnostic answers ────────────────────────────────
const TAX_AREAS = ['Income Tax Planning', 'Capital Gains Tax', 'Retirement / Estate', 'Charitable / Gift', 'Business Tax Planning']
const PERSONAL_RISKS = ['Long-term Sickness (Insufficient Income)', 'Live too Long (Insufficient Income)', 'Die too Soon (Impact Dependents)', 'Asset Protection (Personally Sued)']
const BUSINESS_RISKS = ['Loss of Key Person', 'Asset Protection (Business Sued)', 'Technology Advancements']
const PERSONAL_LEGAL = ['Trusts and Wills (Estate Planning)']
const BUSINESS_LEGAL = ['Contract / Corporate Law', 'Structuring Entities', 'Buy / Sell Agreements', 'Joint Venture Agreements', 'Intellectual Property']
const taxKey = (area) => `tax_interest_${area.toLowerCase().replace(/[\s/]/g, '_')}`
const gridKey = (prefix, area) => `${prefix}_${area.toLowerCase().replace(/[\s/()]/g, '_')}`

// [title, entries]: an entry is ['q', question, answer] or ['grid', question,
// [[area, answer]]] or ['label', text]. Unanswered questions are left out.
function diagnosticSections(answers) {
  const a = (k) => answers[k]
  const biz = answers.has_business === 'Yes' ? parseBiz(answers) : []
  const grid = (q, rows) => ['grid', q, rows]
  return [
    ['Personal Information', [
      ['q', 'Marital Status', a('marital_status')],
      ['q', 'Number of children', a('children')],
      ['q', 'Children - additional details', a('children_details')],
      ['q', 'Income', a('income')],
      ['q', 'Federal Income taxes paid', a('federal_tax')],
    ]],
    ['Business Information', [
      ['q', 'Do you have a business?', a('has_business')],
      ...biz.flatMap((b, i) => [
        ['label', b.name || `Business ${i + 1}`],
        ['q', 'Business Name', b.name],
        ['q', 'Business Type', b.type],
        ['q', 'Ownership %', b.ownership ? `${b.ownership}%` : ''],
        ['q', 'Business Revenue', b.revenue],
        ['q', 'Business Taxes Paid', b.taxes],
      ]),
    ]],
    ['Business Advisory', biz.flatMap((b, i) => {
      const name = b.name || `Business ${i + 1}`
      return [
        ['label', name],
        ['q', `What is your key business focus next year for ${b.name || 'this business'}?`, a(`biz_focus_${i}`)],
        ['q', 'Rate your level of interest', a(`biz_interest_${i}`)],
        ['q', `Any other business focus for ${name}?`, a(`biz_other_focus_${i}`)],
      ]
    })],
    ['Tax Planning', [
      ['q', 'Where is your primary focus?', a('tax_primary_focus')],
      ['q', 'Is your primary tax focus relating to', a('tax_focus_type')],
      ['q', 'Aside from anyone in this meeting, are there any other professionals that you would typically run financial decisions by (particularly when it comes to tax planning)?', a('tax_other_professionals')],
      ['q', 'How would you rate the primary professional referenced above?', a('tax_professional_rating')],
      grid('Please rate your level of interest in the following areas of tax planning', TAX_AREAS.map(t => [t, a(taxKey(t))])),
      ['q', 'Which business?', a('tax_which_business')],
      ['q', 'Any other tax focus?', a('tax_other_focus')],
    ]],
    ['Risk Mitigation', [
      grid('Personal Risks — What are your principal concerns?', PERSONAL_RISKS.map(r => [r, a(gridKey('risk_personal', r))])),
      grid('Business Risks — What are your principal concerns?', BUSINESS_RISKS.map(r => [r, a(gridKey('risk_business', r))])),
      ['q', 'Which business do the above business risks relate to?', a('risk_which_business')],
      ['q', 'Any other risk mitigation focus?', a('risk_other_focus')],
    ]],
    ['Wealth Management', [
      ['q', 'Is your primary focus short term or long term Wealth Management (or both)?', a('wealth_term_focus')],
      ['q', 'Please rate your level of interest Short / Long Term Planning', a('wealth_term_interest')],
      ['q', 'Is your primary focus to grow or retain wealth (or both)?', a('wealth_grow_retain')],
      ['q', 'Please rate your level of interest of Grow or Retain Wealth', a('wealth_grow_retain_interest')],
      ['q', 'Where is your primary Wealth Management focus (in terms of your "phase of life")?', a('wealth_life_phase')],
      ['q', 'Please rate your level of interest in that primary focus of Key Life Phase', a('wealth_life_phase_interest')],
      ['q', 'Do you have any interest in alternative investments (real estate, crypto, etc)? Note the area you are primarily interested in', a('wealth_alt_investments')],
      ['q', 'Please rate your level of interest in Alternative Investments', a('wealth_alt_interest')],
      ['q', 'Any other wealth management focus?', a('wealth_other_focus')],
    ]],
    ['Legal Services', [
      grid('Please rate your level of interest in the following areas of Personal Legal Services', PERSONAL_LEGAL.map(l => [l, a(gridKey('legal_personal', l))])),
      grid('Please rate your level of interest in the following areas of Business Legal Services', BUSINESS_LEGAL.map(l => [l, a(gridKey('legal_business', l))])),
      ['q', 'Which business do the above business legal services relate to?', a('legal_which_business')],
      ['q', 'Any other legal services focus?', a('legal_other_focus')],
    ]],
  ]
}

const has = (v) => v != null && String(v).trim() !== ''

function drawDiagnostic(pdf, answers) {
  pdf.section('Diagnostic answers', 'The questionnaire as answered. Questions left blank are not listed.')
  for (const [title, entries] of diagnosticSections(answers)) {
    // A business's label prints only when one of its questions has an answer.
    const shown = entries.filter((e, i) => {
      if (e[0] === 'q') return has(e[2])
      if (e[0] === 'grid') return e[2].some(([, v]) => has(v))
      const next = entries.slice(i + 1)
      const end = next.findIndex(n => n[0] === 'label')
      return (end === -1 ? next : next.slice(0, end)).some(n => n[0] === 'q' ? has(n[2]) : n[0] === 'grid' && n[2].some(([, v]) => has(v)))
    })
    pdf.card(title)
    if (!shown.length) { pdf.none('No answers'); continue }
    for (const e of shown) {
      if (e[0] === 'label') pdf.label(e[1])
      else if (e[0] === 'q') pdf.row(e[1], e[2])
      else { pdf.label(e[1]); for (const [area, v] of e[2]) if (has(v)) pdf.row(area, v) }
    }
  }
}

// ─── Report (the Report view's boxes and rows) ─────────
function drawReport(pdf, answers, client, ciq) {
  const a = answers
  const biz = parseBiz(a)
  pdf.section(`CIQ Report — ${fullName(client)}`, [client?.client_ref, ciq?.completed_at ? `Completed ${formatDate(ciq.completed_at)}` : ''].filter(Boolean).join(' · '))
  pdf.card('Client Information')
  pdf.row('Client Name', fullName(client))
  pdf.row('Client Ref', client?.client_ref)
  pdf.row('Email', client?.email)
  pdf.row('Marital Status', a.marital_status)
  pdf.row('Children', a.children || '0')
  pdf.row('Income', a.income)
  pdf.row('Federal Income Taxes Paid', a.federal_tax)

  pdf.card('Business Overview')
  pdf.row('Has a Business', a.has_business)
  if (a.has_business === 'Yes') biz.forEach((b, i) => {
    pdf.label(b.name || `Business ${i + 1}`)
    pdf.row('Business Name', b.name)
    pdf.row('Business Type', b.type)
    pdf.row('Ownership %', b.ownership ? `${b.ownership}%` : '')
    pdf.row('Business Revenue', b.revenue)
    pdf.row('Business Taxes Paid', b.taxes)
  })

  if (a.has_business === 'Yes' && biz.length) {
    pdf.card('Business Advisory')
    biz.forEach((b, i) => {
      pdf.label(b.name || `Business ${i + 1}`)
      pdf.row('Key Business Focus', a[`biz_focus_${i}`])
      if (a[`biz_focus_${i}`] === 'Business Growth' || a[`biz_focus_${i}`] === 'Business Exit') pdf.row('Level of Interest', a[`biz_interest_${i}`])
      pdf.row('Other Business Focus', a[`biz_other_focus_${i}`])
    })
  }

  pdf.card('Tax Planning')
  pdf.row('Primary Focus', a.tax_primary_focus)
  pdf.row('Tax Focus Type', a.tax_focus_type)
  pdf.row('Other Professionals', a.tax_other_professionals)
  pdf.row('Professional Rating', a.tax_professional_rating)
  pdf.label('Interest Levels')
  pdf.row('Income Tax Planning', a.tax_interest_income_tax_planning)
  pdf.row('Capital Gains Tax', a.tax_interest_capital_gains_tax)
  pdf.row('Retirement / Estate', a.tax_interest_retirement___estate)
  pdf.row('Charitable / Gift', a.tax_interest_charitable___gift)
  pdf.row('Business Tax Planning', a.tax_interest_business_tax_planning)
  if (a.tax_which_business) pdf.row('Which Business', a.tax_which_business)
  pdf.label('Other')
  pdf.row('Other Tax Focus', a.tax_other_focus)

  pdf.card('Risk Mitigation')
  pdf.label('Personal Risks')
  pdf.row('Long-term Sickness', a['risk_personal_long-term_sickness__insufficient_income_'])
  pdf.row('Live too Long', a.risk_personal_live_too_long__insufficient_income_)
  pdf.row('Die too Soon', a.risk_personal_die_too_soon__impact_dependents_)
  pdf.row('Asset Protection (Personal)', a.risk_personal_asset_protection__personally_sued_)
  pdf.label('Business Risks')
  pdf.row('Loss of Key Person', a.risk_business_loss_of_key_person)
  pdf.row('Asset Protection (Business)', a.risk_business_asset_protection__business_sued_)
  pdf.row('Technology Advancements', a.risk_business_technology_advancements)
  if (a.risk_which_business) pdf.row('Which Business', a.risk_which_business)
  pdf.label('Other')
  pdf.row('Other Risk Focus', a.risk_other_focus)

  pdf.card('Wealth Management')
  pdf.row('Short/Long Term Focus', a.wealth_term_focus)
  pdf.row('Short/Long Term Interest', a.wealth_term_interest)
  pdf.row('Grow or Retain Wealth', a.wealth_grow_retain)
  pdf.row('Grow/Retain Interest', a.wealth_grow_retain_interest)
  pdf.row('Phase of Life Focus', a.wealth_life_phase)
  pdf.row('Life Phase Interest', a.wealth_life_phase_interest)
  pdf.row('Alternative Investments', a.wealth_alt_investments)
  pdf.row('Alt Investment Interest', a.wealth_alt_interest)
  pdf.label('Other')
  pdf.row('Other Wealth Focus', a.wealth_other_focus)

  pdf.card('Legal Services')
  pdf.label('Personal')
  pdf.row('Trusts and Wills (Estate Planning)', a.legal_personal_trusts_and_wills__estate_planning_)
  pdf.label('Business')
  pdf.row('Contract / Corporate Law', a.legal_business_contract___corporate_law)
  pdf.row('Structuring Entities', a.legal_business_structuring_entities)
  pdf.row('Buy / Sell Agreements', a.legal_business_buy___sell_agreements)
  pdf.row('Joint Venture Agreements', a.legal_business_joint_venture_agreements)
  pdf.row('Intellectual Property', a.legal_business_intellectual_property)
  if (a.legal_which_business) pdf.row('Which Business', a.legal_which_business)
  pdf.label('Other')
  pdf.row('Other Legal Focus', a.legal_other_focus)
}

// ─── Prioritization decisions ──────────────────────────
const SECTION_ORDER = ['Business Advisory', 'Tax Planning', 'Risk Mitigation', 'Wealth Management', 'Legal Services']
const DECISION = { prioritize: ['Prioritize', PDF_GREEN], park: ['Park', PDF_ORANGE], drop: ['Drop', [91, 107, 140]] }

function drawPrioritization(pdf, priorities) {
  pdf.section('Prioritization decisions', 'Every opportunity from the questionnaire, with its decision and notes.')
  const list = Object.values(priorities || {})
  if (!list.length) return pdf.none('No prioritization decisions yet.')
  const rank = (s) => { const i = SECTION_ORDER.findIndex(x => String(s).startsWith(x)); return i === -1 ? SECTION_ORDER.length : i }
  const sections = []
  list.forEach(p => { if (!sections.includes(p.item_section)) sections.push(p.item_section) })
  sections.sort((x, y) => rank(x) - rank(y))
  for (const s of sections) {
    pdf.card(s)
    for (const p of list.filter(x => x.item_section === s)) {
      const [word, color] = DECISION[p.decision] || DECISION.drop
      const sub = [p.item_value, p.notes ? `Notes: ${p.notes}` : ''].filter(Boolean).join(' · ')
      pdf.item(p.item_label, sub || null, { text: word, color, right: true })
    }
  }
}

// ─── One Page Plan + history ───────────────────────────
function drawPlan(pdf, items, completedAt) {
  pdf.section('One Page Plan', `Plan Completed on ${formatDate(completedAt)}`)
  pdf.text(PLAN_INTRO, { size: 9.5, color: [91, 107, 140], after: 4 })
  planBoxes(pdf, items, true)
}

function drawHistory(pdf, snapshots) {
  pdf.section('One Page Plan history', 'Every saved version, newest first.')
  const list = [...(snapshots || [])].sort((x, y) => String(y.saved_at).localeCompare(String(x.saved_at)))
  if (!list.length) return pdf.none('No history yet. A version is saved each time priorities are updated.')
  list.forEach((snap, i) => {
    if (i > 0) pdf.space(14)
    pdf.ensure(60)
    pdf.text(`Version from ${formatDate(snap.saved_at)} at ${timeOf(snap.saved_at)}`, { size: 12.5, style: 'bold', color: [0, 41, 115], after: 1 })
    if (snap.saved_by) pdf.text(`Saved by ${snap.saved_by}`, { size: 9, color: [91, 107, 140], after: 2 })
    planBoxes(pdf, snap.items || snapshotList(snap), false)
  })
}

// selected: keys of CIQ_PDF_SECTIONS. data: what MemberCIQ already holds.
export async function saveCiqPdf(selected, { ciq, answers, priorities, snapshots, memberName, vfosManaged }) {
  const client = ciq?.clients
  const name = fullName(client)
  const pdf = await createPdf()
  pdf.docHeader({
    title: `CIQ for ${name}`,
    lines: [memberName ? `working with ${memberName}` : '', ciq?.priorities_completed_at ? `Plan Completed on ${formatDate(ciq.priorities_completed_at)}` : ''],
    powered: vfosManaged,
  })
  const on = new Set(selected)
  if (on.has('diagnostic')) drawDiagnostic(pdf, answers || {})
  if (on.has('report')) drawReport(pdf, answers || {}, client, ciq)
  if (on.has('prioritization')) drawPrioritization(pdf, priorities)
  if (on.has('plan')) drawPlan(pdf, Object.values(priorities || {}), ciq?.priorities_completed_at)
  if (on.has('history')) drawHistory(pdf, snapshots)
  pdf.save(pdfFilename('CIQ', name))
}

// The client's one click: `version` = the history version open on screen, else
// the latest plan.
export async function saveClientPlanPdf({ plan, version, clientName, memberName }) {
  const pdf = await createPdf()
  pdf.docHeader({
    title: `One Page Plan for ${clientName}`,
    lines: [memberName ? `working with ${memberName}` : '', version ? `Version from ${formatDate(version.saved_at)}` : `Plan Completed on ${formatDate(plan.priorities_completed_at)}`],
  })
  if (!version) pdf.text(PLAN_INTRO, { size: 9.5, color: [91, 107, 140], after: 4 })
  planBoxes(pdf, version ? version.items : plan.items, !version)
  pdf.save(pdfFilename('One Page Plan', clientName))
}
