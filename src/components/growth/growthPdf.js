import { createPdf, pdfFilename, pdfText, pdfRgb, PDF_GREEN, PDF_ORANGE, PDF_NAVY, PDF_MUTED } from '../../lib/exportPdf'
import { formatDate, formatDateTime } from '../../lib/dates'
import { getGrowthConfig, FOUR_WAYS_PRINCIPLES } from './constants'
import { orderOnePage, displayNumbers } from './grouping'
import { STATUS_OPTIONS, VALUE_ROWS, EFFORT_COLS, cellBg, G3_STATUS, G3_TYPE, EVENT_LABEL, eventDetail } from './planLabels'

// The Growth Plan as a PDF (Portal Backlog #44). The admin picks sections (in hub
// order); the member gets the One Page Growth Plan in one click. Built only from
// what the screens load. The One Page Growth Plan draws the value / effort matrix
// with the same cell blues and status dot colours as the screen, and the action
// tables; no accountability control (switch, dropdown, date picker) is printed,
// only the values they hold.

export const GROWTH_PDF_SECTIONS = [
  { key: 'fourways', label: '4 Ways to Grow a Business' },
  { key: 'score', label: 'Scoring Growth' },
  { key: 'prioritize', label: 'Prioritize Growth Actions' },
  { key: 'onepage', label: 'One Page Growth Plan', default: true },
  { key: 'history', label: 'Growth History' },
]

const STATUS = Object.fromEntries(STATUS_OPTIONS.map(o => [o.value, o]))
const WHITE = [255, 255, 255]
const RING = [209, 215, 229] // the screen's rgba(0,41,115,0.18) ring on white
const GRID = [233, 238, 248]
const cap = (s) => s ? s.charAt(0).toUpperCase() + s.slice(1) : ''

function msmName(bundle) {
  return bundle.four_ways?.assigned_admin_name || bundle.four_ways?.assigned_admin_email
    || bundle.score?.assigned_admin_name || bundle.score?.assigned_admin_email || ''
}

// state = { bundle, statuses, dues, acct }: the screen's live values, so a
// progress change not yet reloaded still prints as shown.
export async function saveGrowthPdf(keys, { variant, memberName, history = [], archived = [], ...state }) {
  const cfg = getGrowthConfig(variant)
  const { bundle } = state
  const score = bundle.score
  const pdf = await createPdf()
  const msm = msmName(bundle)
  pdf.docHeader({
    title: `Growth Plan for ${memberName || 'Member'}`,
    lines: [msm && `Assigned MSM ${msm}`, score && `Plan completed on ${formatDate(score.completed_at || score.created_at)}`],
  })
  for (const k of keys) {
    if (k === 'fourways') fourWaysSection(pdf, bundle, cfg)
    if (k === 'score') scoreSection(pdf, bundle, cfg)
    if (k === 'prioritize') prioritizeSection(pdf, bundle, cfg)
    if (k === 'onepage') onePageSection(pdf, state)
    if (k === 'history') historySection(pdf, history, archived)
  }
  pdf.save(pdfFilename('Growth Plan', memberName))
}

export async function saveMemberGrowthPdf({ memberName, ...state }) {
  const pdf = await createPdf()
  const score = state.bundle.score
  pdf.docHeader({
    title: `One Page Growth Plan for ${memberName || 'Member'}`,
    lines: [score && `Plan for the road ahead · ${formatDate(score.completed_at || score.created_at)}`],
  })
  onePageSection(pdf, state, false)
  pdf.save(pdfFilename('One Page Growth Plan', memberName))
}

// ── 4 Ways to Grow a Business ────────────────────────────────────────────
function fourWaysSection(pdf, bundle, cfg) {
  pdf.section('4 Ways to Grow a Business')
  pdf.card('The Growth Plan is built around the principles of 4 Ways to Grow Business Profits')
  FOUR_WAYS_PRINCIPLES.forEach((p, i) => pdf.text(`${i + 1}.  ${p}`, { size: 10, after: 3 }))

  const fw = bundle.four_ways
  const type = fw?.member_type || ''
  pdf.card(cfg.typeLabel)
  pdf.row(cfg.typeLabel, cfg.memberTypeOptions.find(o => o.value === type)?.label || 'Not set')
  if (!type) return

  // Locked-to-N/A rows for the chosen type (advisor Type 3), as the screen does.
  const eff = { ...(fw.priorities || {}) }
  if (type === 'type3') for (const f of cfg.fourWaysFocuses) if (f.lockedForType3) eff[f.key] = 'na'
  pdf.card('Your Priority Order')
  for (const f of cfg.fourWaysFocuses) {
    const r = eff[f.key]
    pdf.row(f.row, r === 'na' ? 'N/A' : r ?? 'Not ranked')
  }
  const cond = cfg.fourWaysConditional
  const trig = eff[cond.triggerKey]
  if (trig === 1 || trig === 2) {
    pdf.space(6)
    pdf.row(cond.question, cond.optionsFor(type).find(o => o.value === fw.accountant_interest)?.label || 'Not answered')
  }

  const ranked = cfg.fourWaysFocuses
    .map((f, i) => ({ f, i, rank: eff[f.key] }))
    .filter(r => typeof r.rank === 'number')
    .sort((a, b) => a.rank - b.rank || a.i - b.i)
  pdf.card('Growth Plan Big Picture Focus in Summary')
  if (!ranked.length) { pdf.none('No focus ranked yet.'); return }
  for (const { f, rank } of ranked) {
    pdf.ensure(44)
    pdf.text(`GROWTH FOCUS - Priority ${rank}`, { size: 7.5, style: 'bold', color: [0, 149, 255], after: 2 })
    pdf.text(f.title, { size: 12, style: 'bold', color: PDF_NAVY, after: f.sub ? 1 : 8 })
    if (f.sub) pdf.text(f.sub, { size: 9, color: PDF_MUTED, after: 8 })
  }
}

// ── Scoring Growth ───────────────────────────────────────────────────────
function scoreSection(pdf, bundle, cfg) {
  const score = bundle.score
  pdf.section('Scoring Growth', score ? `Score completed on ${formatDateTime(score.completed_at || score.created_at)}` : null)
  if (!score) { pdf.none('Not scored yet.'); return }
  const on = (s) => score[`${s.key}_enabled`] !== false
  const vals = cfg.sections.filter(on).map(s => score[`${s.key}_score`]).filter(v => v != null).map(Number)
  const composite = vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null

  const rings = cfg.sections.filter(on).map(s => ({ label: s.label, value: score[`${s.key}_score`] }))
  scoreRings(pdf, composite, rings)

  const answers = score.raw_answers?.answers || {}
  const pref = score.raw_answers?.q10_preference || ''
  cfg.sections.forEach((s, idx) => {
    pdf.card(s.label, `SECTION ${idx + 1}`)
    for (const q of s.questions) pdf.row(q.text, answerText(q, answers[q.id], bundle.partnerships, pref, cfg))
  })
}

// The Growth Summary Score screen's ScoreRing, drawn: the Overall Growth Score
// in one big circle, then a "By section" row of one smaller circle per section
// that is scored on. jsPDF has no blurred shadow, so a pale ring behind the big
// circle stands in for it. The heading and the whole block move to a new page
// together, so a circle is never split.
const SCORE_RING = [219, 228, 242] // ScoreRing's #dbe4f2 border
const SCORE_HALO = [238, 242, 249]
const SCORE_RULE = [227, 234, 245]
const BIG_R = 54
const HALO = 6
const SMALL_R = 39
const COL_W = 148
const COL_GAP = 24
const LABEL_SIZE = 8.5
const LABEL_LH = LABEL_SIZE * 1.3

function scoreRings(pdf, composite, rings) {
  const labels = rings.map(r => pdf.lines(r.label, LABEL_SIZE, 'bold', COL_W))
  const labelH = Math.max(1, ...labels.map(l => l.length)) * LABEL_LH
  const bigH = 8 + (BIG_R + HALO) * 2
  const restH = rings.length ? 24 + 10 + 20 + SMALL_R * 2 + 10 + labelH : 20 + 12
  pdf.ensure(40 + bigH + restH + 10)
  pdf.card('Overall Growth Score')

  const doc = pdf.doc
  const cx = pdf.left + pdf.width / 2
  let y = pdf.y + 8

  const bigCy = y + BIG_R + HALO
  doc.setFillColor(...SCORE_HALO)
  doc.circle(cx, bigCy, BIG_R + HALO, 'F')
  scoreCircle(doc, cx, bigCy, BIG_R, composite, 39)
  y += (BIG_R + HALO) * 2

  if (!rings.length) {
    y += 20
    pdf.font(9.5, 'normal', PDF_MUTED)
    doc.text('No sections are included in the score.', cx, y, { align: 'center' })
    pdf.y = y + 12
    pdf.fresh = false
    return
  }

  // "BY SECTION" between two hairlines.
  y += 24
  pdf.font(7.5, 'bold', PDF_MUTED)
  const eyebrow = 'BY SECTION'
  const space = 0.9
  const ew = doc.getTextWidth(eyebrow) + space * (eyebrow.length - 1)
  doc.text(eyebrow, cx - ew / 2, y + 2.5, { charSpace: space })
  const half = 180
  doc.setDrawColor(...SCORE_RULE)
  doc.setLineWidth(0.75)
  doc.line(cx - half, y, cx - ew / 2 - 10, y)
  doc.line(cx + ew / 2 + 10, y, cx + half, y)
  y += 10 + 20

  // One column per enabled section, the row centred whatever the count.
  const rowW = rings.length * COL_W + (rings.length - 1) * COL_GAP
  const x0 = cx - rowW / 2
  const cy = y + SMALL_R
  rings.forEach((r, i) => {
    const colCx = x0 + i * (COL_W + COL_GAP) + COL_W / 2
    scoreCircle(doc, colCx, cy, SMALL_R, r.value, 28)
    pdf.font(LABEL_SIZE, 'bold', PDF_MUTED)
    labels[i].forEach((ln, li) => doc.text(ln, colCx, cy + SMALL_R + 10 + LABEL_SIZE + li * LABEL_LH, { align: 'center' }))
  })
  pdf.y = cy + SMALL_R + 10 + labelH + 12
  pdf.fresh = false
}

// A white circle with the ring, the score (or N/A) in bold navy in the middle.
function scoreCircle(doc, cx, cy, r, value, size) {
  doc.setFillColor(...WHITE)
  doc.setDrawColor(...SCORE_RING)
  doc.setLineWidth(1)
  doc.circle(cx, cy, r, 'FD')
  const text = value == null ? 'N/A' : String(Math.round(Number(value)))
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(text.length > 2 ? size * 0.9 : size)
  doc.setTextColor(...PDF_NAVY)
  doc.text(text, cx, cy + (text.length > 2 ? size * 0.9 : size) * 0.35, { align: 'center' })
}

function answerText(q, a, partnerships, pref, cfg) {
  const notes = a?.notes ? `\nNotes: ${a.notes}` : ''
  if (q.type === 'partnerships') {
    const rows = (partnerships || []).map(p => `${p.name || 'Unnamed'}: ${p.is_na ? 'N/A' : p.score ?? '-'}`)
    return (rows.length ? rows.join('\n') : 'None added') + notes
  }
  if (q.type === 'areas') {
    const word = (e) => {
      if (!e || e.na) return 'N/A'
      if (e.value === '' || e.value == null) return '-'
      return q.scale === 'words' ? (q.options.find(o => String(o.value) === String(e.value))?.label || e.value) : e.value
    }
    const line = (label, e) => `${label}: ${word(e)}${q.hasManager && e?.manager ? ` (${e.manager})` : ''}`
    const rows = [
      ...(q.areas || []).map(ar => line(ar.label, a?.areas?.[ar.key])),
      ...(a?.others || []).map(r => line(r.label || 'Other', r)),
    ]
    return rows.join('\n') + notes
  }
  let v
  if (a?.na) v = 'N/A'
  else if (a?.value === '' || a?.value == null) v = '-'
  else if (q.type === 'words') v = q.options.find(o => String(o.value) === String(a.value))?.label || a.value
  else v = String(a.value)
  if (q.preference && !a?.na) {
    const p = (cfg.q10PreferenceOptions || []).find(o => o.value === pref)
    if (p) v += `\nPreference: ${p.label}`
  }
  return v + notes
}

// ── Prioritize Growth Actions ────────────────────────────────────────────
function prioritizeSection(pdf, bundle, cfg) {
  pdf.section('Prioritize Growth Actions', "Each action's destination and type - only One Page Plan items continue.")
  const potential = (bundle.actions || []).filter(a => a.g2_status === 'potential' && !a.parent_action_id)
  if (!potential.length) { pdf.none('No actions were marked "Potential Action".'); return }
  const destColor = { one_page_plan: PDF_GREEN, park: PDF_ORANGE, drop: PDF_MUTED }
  for (const cat of cfg.categoryOrder) {
    const rows = potential.filter(a => a.category === cat).sort((a, b) => a.action_number - b.action_number)
    if (!rows.length) continue
    pdf.card(cfg.categoryLabels[cat])
    for (const a of rows) {
      const dest = a.g3_status || 'one_page_plan'
      const type = G3_TYPE.find(t => t.value === (a.g3_action_type || 'new'))?.label
      const sub = [`Type: ${type}`, a.g3_notes && `Notes: ${a.g3_notes}`].filter(Boolean).join(' · ')
      pdf.item(`${a.action_number}.  ${a.action_text || ''}`, sub, { text: G3_STATUS.find(s => s.value === dest)?.label || dest, color: destColor[dest] || PDF_MUTED, right: true })
    }
  }
}

// ── One Page Growth Plan ─────────────────────────────────────────────────
function onePageSection(pdf, { bundle, statuses = {}, dues = {}, acct = false }, withTitle = true) {
  const score = bundle.score
  if (withTitle) pdf.section('One Page Growth Plan', score ? `Plan for the road ahead · ${formatDate(score.completed_at || score.created_at)}` : null)
  const op = (bundle.actions || []).filter(a => a.g3_status === 'one_page_plan').sort((a, b) => a.action_number - b.action_number)
  if (!op.length) { pdf.none('No actions are in the One Page Plan yet.'); return }

  // Same split and numbering as the screen (GrowthOnePage).
  const byIdAll = new Map(op.map(a => [a.id, a]))
  const labels = displayNumbers(op)
  const active = op.filter(a => statuses[a.id] !== 'completed')
  const done = op.filter(a => statuses[a.id] === 'completed')
    .sort((a, b) => (a.plan_number ?? Infinity) - (b.plan_number ?? Infinity) || a.action_number - b.action_number)
    .map(a => ({ ...a, num: labels.get(a.id) || '', isSub: !!a.parent_action_id, parentText: byIdAll.get(a.parent_action_id)?.action_text || '' }))
  const ordered = orderOnePage(active, byIdAll)

  matrix(pdf, ordered, acct, statuses)
  if (acct) legend(pdf)
  actionTable(pdf, 'New Action Items', ordered.filter(a => a.section === 'new'), acct, statuses, dues)
  actionTable(pdf, 'Ongoing Action Items', ordered.filter(a => a.section === 'ongoing'), acct, statuses, dues)
  if (done.length) actionTable(pdf, 'Completed Action Items', done, acct, statuses, dues)
}

function matrix(pdf, items, acct, statuses) {
  const doc = pdf.doc
  const labelW = 84
  const colW = (pdf.width - labelW) / EFFORT_COLS.length
  const headH = 24
  const dot = 20
  const gap = 5
  const perLine = Math.max(1, Math.floor((colW - 12 + gap) / (dot + gap)))
  const cells = VALUE_ROWS.map(vr => EFFORT_COLS.map(ec => items.filter(a => (a.value_level || 'medium') === vr.key && (a.effort_level || 'medium') === ec.key)))
  const rowH = cells.map(r => Math.max(58, ...r.map(c => Math.ceil(c.length / perLine) * (dot + gap) - gap + 18)))
  const total = headH + rowH.reduce((a, b) => a + b, 0)
  pdf.space(4)
  pdf.ensure(total + 8)
  const x0 = pdf.left
  const y0 = pdf.y

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(7.5)
  doc.setTextColor(...PDF_NAVY)
  EFFORT_COLS.forEach((c, i) => doc.text(c.label.toUpperCase(), x0 + labelW + colW * i + colW / 2, y0 + 15, { align: 'center' }))
  doc.setDrawColor(...GRID)
  doc.setLineWidth(0.75)
  doc.line(x0, y0 + headH, x0 + pdf.width, y0 + headH)

  let y = y0 + headH
  VALUE_ROWS.forEach((vr, ri) => {
    const h = rowH[ri]
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8.5)
    doc.setTextColor(...PDF_NAVY)
    doc.text(vr.label, x0 + labelW - 10, y + h / 2 + 3, { align: 'right' })
    EFFORT_COLS.forEach((ec, ci) => {
      const x = x0 + labelW + colW * ci
      doc.setFillColor(...pdfRgb(cellBg(vr.key, ec.key)))
      doc.rect(x, y, colW, h, 'F')
      const list = cells[ri][ci]
      const nLines = Math.ceil(list.length / perLine)
      const top = y + h / 2 - (nLines * (dot + gap) - gap) / 2
      for (let li = 0; li < nLines; li++) {
        const part = list.slice(li * perLine, (li + 1) * perLine)
        const start = x + colW / 2 - (part.length * dot + (part.length - 1) * gap) / 2
        part.forEach((a, k) => matrixDot(doc, start + k * (dot + gap) + dot / 2, top + li * (dot + gap) + dot / 2, dot / 2, a.num, acct ? STATUS[statuses[a.id]] : null))
      }
    })
    y += h
  })
  // White seams between the cells, a hairline beside the labels, the outer edge.
  doc.setDrawColor(...WHITE)
  doc.setLineWidth(1)
  for (let i = 1; i < EFFORT_COLS.length; i++) doc.line(x0 + labelW + colW * i, y0 + headH, x0 + labelW + colW * i, y0 + total)
  let ly = y0 + headH
  rowH.slice(0, -1).forEach(h => { ly += h; doc.line(x0 + labelW, ly, x0 + pdf.width, ly) })
  doc.setDrawColor(...GRID)
  doc.setLineWidth(0.75)
  ly = y0 + headH
  rowH.slice(0, -1).forEach(h => { ly += h; doc.line(x0, ly, x0 + labelW, ly) })
  doc.line(x0 + labelW, y0 + headH, x0 + labelW, y0 + total)
  doc.setDrawColor(214, 224, 238)
  doc.rect(x0, y0, pdf.width, total, 'S')

  pdf.y = y0 + total + 10
  pdf.fresh = false
}

// A white dot with a navy number, or (Accountability Mode) the status colour
// with a white ring; light colours keep a navy number.
function matrixDot(doc, cx, cy, r, num, status) {
  const label = pdfText(num)
  if (status) {
    doc.setFillColor(...pdfRgb(status.color))
    doc.setDrawColor(...WHITE)
  } else {
    doc.setFillColor(...WHITE)
    doc.setDrawColor(...RING)
  }
  doc.setLineWidth(1.5)
  doc.circle(cx, cy, r, 'FD')
  const size = label.length >= 4 ? 6.5 : label.length === 3 ? 7.5 : 9.5
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(size)
  doc.setTextColor(...(status && !status.dark ? WHITE : PDF_NAVY))
  doc.text(label, cx, cy + size * 0.35, { align: 'center' })
}

function legend(pdf) {
  const doc = pdf.doc
  const entries = [{ label: 'Not set' }, ...STATUS_OPTIONS.filter(o => o.value !== 'completed')]
  pdf.ensure(20)
  let x = pdf.left
  const y = pdf.y + 6
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  for (const e of entries) {
    if (e.color) { doc.setFillColor(...pdfRgb(e.color)); doc.circle(x + 5, y, 5, 'F') }
    else { doc.setFillColor(...WHITE); doc.setDrawColor(...RING); doc.setLineWidth(1.5); doc.circle(x + 5, y, 4.25, 'FD') }
    doc.setTextColor(...PDF_MUTED)
    doc.text(e.label, x + 14, y + 3)
    x += 14 + doc.getTextWidth(e.label) + 16
  }
  pdf.y = y + 14
}

function actionTable(pdf, title, rows, acct, statuses, dues) {
  pdf.card(title)
  if (!rows.length) { pdf.none(); return }
  const columns = [
    { label: '#', width: 34 },
    { label: 'Action' },
    { label: 'Owned By', width: acct ? 82 : 112 },
    { label: 'Assisted By', width: acct ? 82 : 112 },
    ...(acct ? [{ label: 'Update By', width: 64 }, { label: 'Progress', width: 92 }] : []),
  ]
  pdf.table(columns, rows.map(a => {
    const st = STATUS[statuses[a.id]]
    return [
      { text: a.num, bold: true, color: PDF_NAVY },
      { text: a.action_text, sub: a.isSub && a.parentText ? `sub-task of: ${a.parentText}` : null },
      a.owned_by,
      a.assisted_by,
      ...(acct ? [
        dues[a.id] ? formatDate(dues[a.id]) : '-',
        st ? { text: st.label, dot: pdfRgb(st.color) } : { text: 'Not set', color: PDF_MUTED, dot: [205, 216, 234] },
      ] : []),
    ]
  }))
}

// ── Growth History ───────────────────────────────────────────────────────
function historySection(pdf, history, archived) {
  pdf.section('Growth History', 'Every change to this growth plan, newest first.')
  pdf.card('Activity Log')
  if (!history.length) pdf.none('No activity recorded yet.')
  for (const h of history) {
    pdf.item(`${EVENT_LABEL[h.event] || h.event}${eventDetail(h)}`,
      `${formatDateTime(h.created_at)} · ${h.actor_name || 'Unknown'} · ${h.actor_role === 'member' ? 'Member' : 'Admin'}`)
  }

  pdf.card('Past Plans')
  if (!archived.length) { pdf.none('No archived plans yet.'); return }
  for (const s of archived) {
    pdf.space(4)
    pdf.ensure(60)
    pdf.text(`${formatDate(s.completed_at || s.created_at)}  ·  Score ${s.composite_score ?? 'N/A'}`, { size: 10.5, style: 'bold', color: PDF_NAVY, after: 4 })
    const op = (s.actions || []).filter(a => a.g3_status === 'one_page_plan').sort((a, b) => a.action_number - b.action_number)
    if (!op.length) { pdf.none('No one-page items in this plan.'); continue }
    pdf.table(
      [{ label: '#', width: 30 }, { label: 'Action' }, { label: 'Owned By', width: 110 }, { label: 'Value', width: 60 }, { label: 'Effort', width: 60 }],
      op.map((a, i) => [{ text: String(i + 1), bold: true, color: PDF_NAVY }, a.action_text, a.owned_by, cap(a.value_level), cap(a.effort_level)]),
    )
  }
}
