// The Profit & Loss page's layout (Company Accounts, 2026-12-17), from the accountant's
// spreadsheet: which lines sit under which heading, in what order, and what each total
// adds up. The figures are entries from company_accounts_pl_load; every line key here
// must be one of PL_LINES in the edge repo's utils/profit-loss.ts. An entry on a key that
// is not here shows as "Not placed on a line", so nothing can drop out of the net.
//
// co: the companies a line belongs to. quiet: hidden while it has no figure in the year.

const ERT = ['ERT']
const VFOS = ['VFOS']
const BOTH = ['ERT', 'VFOS']
const line = (key, label, co, extra) => ({ key, label, co, ...extra })

export const VIEWS = [
  { key: 'ERT', label: 'ERT', co: ERT },
  { key: 'VFOS', label: 'VFO Services', co: VFOS },
  { key: 'ALL', label: 'Combined', co: BOTH },
]
export const CO_LABEL = { ERT: 'ERT', VFOS: 'VFO Services' }

export const SECTIONS = [
  {
    key: 'membership', title: 'Membership', total: 'Total membership',
    blocks: [
      {
        key: 'advisor', title: 'Advisor membership', total: 'Total advisor membership',
        lines: [
          line('adv_corporate', 'Corporate Member', ERT),
          line('adv_fc', 'Financial Collaborator', ERT),
          line('adv_catalyst', 'Catalyst', ERT),
          line('adv_fusion', 'Fusion', ERT),
          line('adv_implementation', 'Advisor Implementation', ERT),
          line('adv_other', 'Other advisor types', ERT, { quiet: true }),
        ],
      },
      {
        key: 'accountant', title: 'Accountant membership', total: 'Total accountant membership',
        lines: [
          line('acc_corporate', 'Corporate Member', ERT),
          line('acc_associate', 'VFO Associates', ERT),
          line('acc_vfo_ft', 'VFO FT', ERT),
          line('acc_advanced', 'Advanced', ERT),
          line('acc_implementation', 'Accountant Implementation', ERT),
          line('acc_other', 'Other accountant types', ERT, { quiet: true }),
        ],
      },
    ],
  },
  {
    key: 'events', title: 'Events and Growth Credits', total: 'Total events and Growth Credits',
    blocks: [{
      key: 'events', lines: [
        line('events', 'Events & Sponsorship', ERT),
        line('growth_credits', 'Growth Credits purchased', ERT),
      ],
    }],
  },
  {
    key: 'specialists', title: 'VFO Specialist Revenue', total: 'Total VFO Specialist revenue',
    blocks: [
      {
        key: 'specrev', title: 'Specialist revenue', total: 'Net VFO Specialist revenue',
        lines: [
          line('spec_gross', 'Gross revenue', BOTH),
          line('spec_share', 'Member revenue share', BOTH),
          line('spec_mm', 'Member Money Mapping', BOTH),
        ],
      },
      {
        key: 'specother', title: 'Other specialist revenue', total: 'Total other specialist revenue',
        lines: [
          line('spec_bg_checks', 'Background checks', VFOS),
          line('spec_licences', 'Specialist licenses', VFOS),
        ],
      },
    ],
  },
  {
    key: 'services', title: 'VFO Services', total: 'Total VFO Services',
    blocks: [
      {
        key: 'holistic', title: 'Holistic Planning', total: 'Net Holistic Planning',
        lines: [
          line('hol_gross', 'Gross revenue', VFOS),
          line('hol_share', 'Member revenue share', VFOS),
          line('hol_mm', 'Member Money Mapping', VFOS),
          line('hol_strategic', 'Strategic partner share', VFOS),
        ],
      },
      {
        key: 'tax', title: 'Tax Planning', total: 'Net Tax Planning',
        lines: [
          line('tax_gross', 'Gross revenue, deposits included', VFOS),
          line('tax_refunds', 'Refunds', VFOS),
          line('tax_held', 'Held until approved', VFOS),
          line('tax_share', 'Member revenue share', VFOS),
          line('tax_mm', 'Member Money Mapping', VFOS),
          line('tax_team', 'Tax planning team share', VFOS),
          line('tax_strategic', 'Strategic partner share', VFOS),
        ],
      },
      {
        key: 'pip', title: 'Additional PIP', total: 'Net Additional PIP',
        lines: [
          line('pip_gross', 'Gross revenue', VFOS),
          line('pip_share', 'Member revenue share', VFOS),
          line('pip_mm', 'Member Money Mapping', VFOS),
        ],
      },
      {
        key: 'intercompany', title: 'IAG inter-company', total: 'Net inter-company',
        lines: [
          line('ic_gross', 'Gross revenue', VFOS),
          line('ic_payments', 'Payments out', VFOS),
        ],
      },
      {
        key: 'sdp', title: 'SDP ATSG', total: 'Net SDP ATSG',
        lines: [
          line('sdp_gross', 'Gross revenue', VFOS),
          line('sdp_share', 'Member revenue share', VFOS),
          line('sdp_mm', 'Member Money Mapping', VFOS),
          line('sdp_sdp', 'SDP share', VFOS),
        ],
      },
    ],
  },
  // Paul, 2026-12-18: two separate categories. What members and clients pay for a
  // licence (VFO Services only: ERT's member payments are Membership), and the monthly
  // charge VFO Services makes ERT, a cost to one and the same income to the other.
  {
    key: 'portal', title: 'Portal', total: 'Total portal',
    blocks: [
      {
        key: 'portal_received', title: 'Portal licence received from members or clients', total: 'Total portal licences received',
        lines: [
          line('client_portal', 'Premium client portal ($25 a month)', VFOS),
          line('portal_tax_licence', 'Tax planning portal licence', VFOS),
        ],
      },
      { key: 'mgmt', title: 'VFOS Management Charge to ERT', lines: [line('mgmt_charge', 'VFOS Management Charge to ERT', BOTH)] },
    ],
  },
  // Money outside the portal that fits no other line, typed in on Add an entry (2026-12-18).
  {
    key: 'other', title: 'Other income and costs', total: 'Total other income and costs',
    blocks: [{
      key: 'other', lines: [
        line('other_income', 'Other income', BOTH),
        line('other_costs', 'Other costs', BOTH),
      ],
    }],
  },
  {
    key: 'fees', title: 'Card fees',
    blocks: [{ key: 'fees', lines: [line('card_fees', 'Card fees collected from payers', BOTH)] }],
  },
]

const KNOWN = new Set(SECTIONS.flatMap(s => s.blocks.flatMap(b => b.lines.map(l => l.key))))

// A section's Add button (2026-12-18): a line's name with the heading it sits under
// ("Holistic Planning: Gross revenue"), the section a line is in, and the lines of one
// section a company can take, by block. `allowed` is the server's list for that company
// (constants/company-account-entries.ts in the edge repo, sent with the P&L).
const LABELS = Object.fromEntries(SECTIONS.flatMap(s => s.blocks.flatMap(b => b.lines.map(l => [l.key, { group: b.title || s.title, label: l.label }]))))
export const lineLabel = key => (LABELS[key] ? `${LABELS[key].group}: ${LABELS[key].label}` : key)
export const sectionOfLine = key => SECTIONS.find(s => s.blocks.some(b => b.lines.some(l => l.key === key))) || null
export function sectionEntryLines(section, co, allowed) {
  const ok = new Set(allowed)
  return section.blocks.map(b => ({ label: b.title || null, lines: b.lines.filter(l => l.co.includes(co) && ok.has(l.key)) }))
}
const cents = n => Math.round(n * 100) / 100
const sum = list => cents(list.reduce((a, e) => a + Number(e.amount || 0), 0))

/**
 * The page's rows for one view. `month` is 0-11, or -1 for the whole year.
 * A figure is { period, ytd }: the picked month, and January to the end of it (the same
 * thing when the whole year is picked). `entries` on a line are its year-to-date entries.
 */
export function buildStatement(allEntries, viewKey, month) {
  const view = VIEWS.find(v => v.key === viewKey) || VIEWS[0]
  const monthOf = e => Number(e.day.slice(5, 7)) - 1
  const mine = (allEntries || []).filter(e => view.co.includes(e.co))
  const inYtd = month < 0 ? mine : mine.filter(e => monthOf(e) <= month)
  const inPeriod = month < 0 ? inYtd : inYtd.filter(e => monthOf(e) === month)
  const figure = keys => ({ period: sum(inPeriod.filter(e => keys.has(e.line))), ytd: sum(inYtd.filter(e => keys.has(e.line))) })

  const lineRow = l => {
    const year = mine.filter(e => e.line === l.key)
    return { ...l, figure: figure(new Set([l.key])), entries: inYtd.filter(e => e.line === l.key), any: year.length > 0 }
  }
  const sections = SECTIONS.map(s => {
    const blocks = s.blocks.map(b => {
      const lines = b.lines.filter(l => l.co.some(c => view.co.includes(c))).map(lineRow).filter(l => !l.quiet || l.any)
      return { ...b, lines, figure: figure(new Set(lines.map(l => l.key))) }
    }).filter(b => b.lines.length > 0)
    return { ...s, blocks, figure: figure(new Set(blocks.flatMap(b => b.lines.map(l => l.key)))) }
  }).filter(s => s.blocks.length > 0)

  const unplaced = inYtd.filter(e => !KNOWN.has(e.line))
  if (unplaced.length) {
    const keys = new Set(unplaced.map(e => e.line))
    const row = { key: 'unplaced', label: 'Not placed on a line', figure: figure(keys), entries: unplaced, any: true }
    sections.push({ key: 'unplaced', title: 'Other', blocks: [{ key: 'unplaced', lines: [row], figure: row.figure }], figure: row.figure })
  }
  const net = { period: sum(inPeriod), ytd: sum(inYtd) }
  const perCompany = view.co.map(co => ({ co, period: sum(inPeriod.filter(e => e.co === co)), ytd: sum(inYtd.filter(e => e.co === co)) }))
  return { sections, net, perCompany }
}

export const inMonth = (entries, month) => (month < 0 ? entries : entries.filter(e => Number(e.day.slice(5, 7)) - 1 === month))
export const entriesTotal = sum

// How an entry's state reads, and its tag colour.
export const STATES = {
  cleared: { label: 'Cleared', color: '#1b9254' },
  clearing: { label: 'Clearing', color: '#b45309' },
  refunded: { label: 'Refunded', color: '#6b7280' },
  paid: { label: 'Sent', color: '#1b9254' },
  owed: { label: 'Still owed', color: '#b45309' },
  money_mapping: { label: 'Money Mapping', color: '#7c3aed' },
  settled: { label: 'Settled on old system', color: '#6b7280' },
  held: { label: 'Held', color: '#b45309' },
  released: { label: 'Released', color: '#1b9254' },
  entered: { label: 'Entered by hand', color: '#5b6b8c' },
}
