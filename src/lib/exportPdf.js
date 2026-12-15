// PDF downloads (Portal Backlog #44), built in the browser with jsPDF and saved
// straight away - no print dialog. jsPDF is loaded on the first click only
// (dynamic import), so it is never in the main bundle. Text-based PDF: the text
// is selectable and searchable. Plain look (Paxton 2026-12-14): navy headings,
// muted labels, hairlines; the VFO Services logo at the top (Paxton 2026-12-15).
//
// jsPDF's built-in Helvetica draws Latin-1 only, and ONE character outside it
// switches the whole line to a two-byte encoding that renders as gaps. So every
// string goes through pdfText(): dashes, quotes and arrows become their plain
// equivalents and anything else outside Latin-1 is dropped.

import { formatDate } from './dates'
import { RINGS, ringR } from '../components/shared/VfoWordmark'

const NAVY = [0, 41, 115]
const INK = [24, 34, 56]
const MUTED = [91, 107, 140]
const SKY = [0, 149, 255]
const LINE = [227, 234, 245]
const BRAND = [18, 94, 204]      // VfoWordmark's #125ecc
const BRAND_SOFT = [122, 163, 224] // VfoWordmark's #7aa3e0 (SERVICES)
export const PDF_GREEN = [27, 146, 84]
export const PDF_ORANGE = [224, 103, 23]
export const PDF_NAVY = NAVY
export const PDF_MUTED = MUTED
const HEAD_FILL = [244, 247, 252]

// '#2f6fd6' -> [47, 111, 214]
export function pdfRgb(hex) {
  const h = String(hex || '').replace('#', '')
  return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) || 0)
}

const CHAR_MAP = {
  '—': '-', '–': '-', '−': '-', '‐': '-', '‑': '-',
  '‘': "'", '’': "'", '‚': "'", '′': "'",
  '“': '"', '”': '"', '„': '"', '″': '"',
  '•': '·', '…': '...', '→': '->', '←': '<-', '↳': '-',
  '≤': '<=', '≥': '>=', '€': 'EUR', '™': '(TM)',
}

export function pdfText(value) {
  return String(value ?? '')
    .replace(/[‐-≤€↳]/g, c => CHAR_MAP[c] ?? c)
    .replace(/[^\n\x20-\x7E\xA0-\xFF]/g, '')
}

// "CIQ - Jane O'Neil - 2026-12-14.pdf": characters a file name can't hold become
// a space.
export function pdfFilename(prefix, name) {
  const d = new Date()
  const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const clean = (s) => pdfText(s).replace(/[\\/:*?"<>|\x00-\x1F]+/g, ' ').replace(/\s+/g, ' ').trim()
  return `${[clean(prefix), clean(name) || 'Untitled', ymd].join(' - ')}.pdf`
}

// A page writer: a y cursor that starts a new page when the next block will not
// fit, and a footer (page X of Y, date generated) stamped on every page at save.
export async function createPdf() {
  const { jsPDF } = await import('jspdf')
  return new PdfWriter(new jsPDF({ unit: 'pt', format: 'letter' }))
}

class PdfWriter {
  constructor(doc) {
    this.doc = doc
    this.left = 54
    this.right = doc.internal.pageSize.getWidth() - 54
    this.width = this.right - this.left
    this.top = 54
    this.bottom = doc.internal.pageSize.getHeight() - 64
    this.y = this.top
    this.fresh = true // nothing drawn on this page yet
  }

  font(size, style = 'normal', color = INK) {
    this.doc.setFont('helvetica', style)
    this.doc.setFontSize(size)
    this.doc.setTextColor(...color)
  }

  lines(text, size, style, width) {
    this.doc.setFont('helvetica', style)
    this.doc.setFontSize(size)
    return this.doc.splitTextToSize(pdfText(text), width)
  }

  newPage() {
    this.doc.addPage()
    this.y = this.top
    this.fresh = true
  }

  ensure(h) { if (this.y + h > this.bottom) this.newPage() }

  space(h) { if (!this.fresh) this.y += h }

  // Wrapped text; each line keeps to the page.
  text(value, { size = 10, style = 'normal', color = INK, indent = 0, width, after = 0 } = {}) {
    const w = (width ?? this.width) - indent
    const lh = size * 1.32
    for (const ln of this.lines(value, size, style, w)) {
      this.ensure(lh)
      this.font(size, style, color)
      this.doc.text(ln, this.left + indent, this.y + size)
      this.y += lh
      this.fresh = false
    }
    this.y += after
  }

  rule(color = LINE, after = 8) {
    this.doc.setDrawColor(...color)
    this.doc.setLineWidth(0.75)
    this.doc.line(this.left, this.y, this.right, this.y)
    this.y += after
  }

  // The VFO Services logo, drawn like the portal's VfoWordmark: the five-ring
  // mark, then "VFO" bold and "SERVICES" light. Vector, so it stays sharp.
  // Helvetica stands in for Inter, the only font the PDF has.
  logo(size = 15) {
    const doc = this.doc
    const w = size * 1.15
    const s = w / 154
    const cx = this.left + 77 * s
    const cy = this.y + 79 * s
    doc.setDrawColor(...BRAND)
    doc.setLineWidth(8 * s)
    for (const [x, y] of RINGS) doc.circle(cx + x * s, cy + y * s, ringR(8) * s, 'S')
    const tx = this.left + w + size * 0.45
    const ty = this.y + (151 * s) / 2 + size * 0.36
    const space = size * 0.04
    this.font(size, 'bold', BRAND)
    doc.text('VFO', tx, ty, { charSpace: space })
    const vw = doc.getTextWidth('VFO') + space * 3
    this.font(size, 'normal', BRAND_SOFT)
    doc.text('SERVICES', tx + vw, ty, { charSpace: space })
    this.y += 151 * s
    this.fresh = false
  }

  // The document's own header, on its first page.
  docHeader({ title, lines = [], powered = false }) {
    this.logo()
    this.y += 10
    this.text(title, { size: 19, style: 'bold', color: NAVY, after: 4 })
    for (const l of lines.filter(Boolean)) this.text(l, { size: 10, color: MUTED, after: 1 })
    if (powered) this.text('Powered by VFO Services', { size: 10, style: 'bold', color: SKY, after: 1 })
    this.y += 8
    this.rule(NAVY, 18)
  }

  // A section of the document; every section after the first starts a new page.
  section(title, sub) {
    if (!this.fresh && this.started) this.newPage()
    this.started = true
    this.text(title, { size: 15, style: 'bold', color: NAVY, after: sub ? 2 : 6 })
    if (sub) this.text(sub, { size: 9.5, color: MUTED, after: 6 })
    this.rule(LINE, 12)
  }

  // A box's heading (the screen's ProfileCard header): title + optional sub.
  // Room for the heading AND its first line, so a heading never ends a page alone.
  card(title, sub) {
    this.space(10)
    this.ensure(90)
    this.text(title, { size: 11.5, style: 'bold', color: NAVY, after: sub ? 1 : 3 })
    if (sub) this.text(sub, { size: 8.5, color: MUTED, after: 3 })
    this.rule(LINE, 6)
  }

  // A small uppercase label (a box's sub-group: Personal, a business's name).
  label(value) {
    this.space(4)
    this.ensure(30)
    this.text(String(value).toUpperCase(), { size: 7.5, style: 'bold', color: MUTED, after: 3 })
  }

  // A label / value row in two columns, with a hairline under it.
  row(label, value) {
    const lw = this.width * 0.45
    const vw = this.width - lw - 12
    const size = 9.5
    const lh = size * 1.32
    const l = this.lines(label, size, 'normal', lw)
    const v = this.lines(value == null || value === '' ? '-' : value, size, 'normal', vw)
    const h = Math.max(l.length, v.length) * lh + 7
    this.ensure(h)
    this.font(size, 'normal', MUTED)
    l.forEach((ln, i) => this.doc.text(ln, this.left, this.y + size + i * lh))
    this.font(size, 'normal', INK)
    v.forEach((ln, i) => this.doc.text(ln, this.left + lw + 12, this.y + size + i * lh))
    this.y += h - 3
    this.fresh = false
    this.rule(LINE, 4)
  }

  // One list item: main line, its sub-label, and an optional coloured status -
  // under the item, or (`status.right`) at the right of its first line.
  item(main, sub, status) {
    const right = !!status?.right
    const width = right ? this.width - 80 : this.width
    const est = this.lines(main, 10.5, 'normal', width).length * 14 + (sub ? 12 : 0) + (status && !right ? 12 : 0) + 8
    this.ensure(Math.min(est, 80))
    if (right) {
      this.font(9, 'bold', status.color)
      this.doc.text(pdfText(status.text), this.right, this.y + 10, { align: 'right' })
    }
    this.text(main, { size: 10.5, width, after: 1 })
    if (sub) this.text(sub, { size: 8.5, color: MUTED, width, after: status && !right ? 1 : 0 })
    if (status && !right) this.text(status.text, { size: 8.5, style: 'bold', color: status.color })
    this.y += 7
  }

  // A table: columns [{ label, width }] (width in points; one column may leave it
  // out and takes what is left). A cell is a string or { text, sub, color, bold,
  // dot } - `dot` is an [r, g, b] status dot drawn before the text.
  // The header row repeats on every page the table runs onto.
  table(columns, rows) {
    const fixed = columns.reduce((n, c) => n + (c.width || 0), 0)
    const widths = columns.map(c => c.width || (this.width - fixed))
    const xs = widths.map((_, i) => this.left + widths.slice(0, i).reduce((a, b) => a + b, 0))
    const pad = 5
    const size = 9.5
    const lh = size * 1.3
    const head = () => {
      this.ensure(22 + lh * 2)
      this.doc.setFillColor(...HEAD_FILL)
      this.doc.rect(this.left, this.y, this.width, 18, 'F')
      this.font(7.5, 'bold', MUTED)
      columns.forEach((c, i) => this.doc.text(pdfText(c.label).toUpperCase(), xs[i] + pad, this.y + 12))
      this.y += 18
      this.fresh = false
      this.rule(LINE, 0)
    }
    head()
    for (const row of rows) {
      const cells = row.map((c, i) => {
        const cell = c && typeof c === 'object' ? c : { text: c }
        const w = widths[i] - pad * 2 - (cell.dot ? 11 : 0)
        return {
          ...cell,
          main: this.lines(cell.text == null || cell.text === '' ? '-' : cell.text, size, cell.bold ? 'bold' : 'normal', w),
          subLines: cell.sub ? this.lines(cell.sub, 8, 'normal', w) : [],
        }
      })
      const h = Math.max(...cells.map(c => c.main.length * lh + c.subLines.length * 10.5)) + 10
      if (this.y + h > this.bottom) { this.newPage(); head() }
      cells.forEach((c, i) => {
        const x = xs[i] + pad + (c.dot ? 11 : 0)
        if (c.dot) {
          this.doc.setFillColor(...c.dot)
          this.doc.circle(xs[i] + pad + 3.5, this.y + 5 + size * 0.62, 3.5, 'F')
        }
        this.font(size, c.bold ? 'bold' : 'normal', c.color || INK)
        c.main.forEach((ln, j) => this.doc.text(ln, x, this.y + 5 + size + j * lh))
        this.font(8, 'normal', MUTED)
        c.subLines.forEach((ln, j) => this.doc.text(ln, x, this.y + 5 + c.main.length * lh + 8 + j * 10.5))
      })
      this.y += h
      this.rule(LINE, 0)
    }
    this.y += 6
  }

  none(value = 'None') { this.text(value, { size: 10, color: MUTED, after: 4 }) }

  save(filename) {
    const n = this.doc.getNumberOfPages()
    const stamp = `Generated ${formatDate(new Date().toISOString())}`
    const footY = this.doc.internal.pageSize.getHeight() - 32
    for (let i = 1; i <= n; i++) {
      this.doc.setPage(i)
      this.font(8, 'normal', MUTED)
      this.doc.text(stamp, this.left, footY)
      this.doc.text(`Page ${i} of ${n}`, this.right, footY, { align: 'right' })
    }
    this.doc.save(filename)
  }
}
