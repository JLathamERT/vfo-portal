import { BLUE, GREEN, AMBER, GREY } from './ui'

// Growth Plan words and colours shared by the screens and the PDF (growthPdf.js),
// so the two never drift apart.

// Accountability progress statuses + their dot colors (light dots — yellow,
// light green — carry a `dark` flag so the matrix number stays navy/legible).
// These keys satisfy the growth_plan_actions.accountability_status CHECK constraint.
export const STATUS_OPTIONS = [
  { value: 'not_started', label: 'Not Started', color: '#f1c40f', dark: true },
  { value: 'behind', label: 'Behind Expectations', color: '#e74c3c' },
  { value: 'progressing', label: 'Progressing on Plan', color: '#86d6a0', dark: true },
  { value: 'ahead', label: 'Ahead of Expectations', color: '#16a34a' },
  { value: 'completed', label: 'Completed', color: BLUE },
]

// Rows top→bottom = High/Medium/Low Value; cols left→right = Low/Medium/High Effort
// (matches the legacy matrix orientation: top-left = high value / low effort).
export const VALUE_ROWS = [{ key: 'high', label: 'High Value' }, { key: 'medium', label: 'Medium Value' }, { key: 'low', label: 'Low Value' }]
export const EFFORT_COLS = [{ key: 'low', label: 'Low Effort' }, { key: 'medium', label: 'Medium Effort' }, { key: 'high', label: 'High Effort' }]

// Blue gradient scale across the 9 quadrants: deepest at high-value/high-effort
// (top-right) → lightest at low-value/low-effort (bottom-left).
const V_WEIGHT = { high: 2, medium: 1, low: 0 }
const E_WEIGHT = { high: 2, medium: 1, low: 0 }
const CELL_BLUES = ['#eef2f9', '#c3d9f7', '#94bbef', '#5b93e4', '#2f6fd6']
export function cellBg(vKey, eKey) {
  const d = (V_WEIGHT[vKey] ?? 1) + (E_WEIGHT[eKey] ?? 1)
  return CELL_BLUES[d]
}

// Prioritize Growth Actions. Left column = destination (default One Page Plan);
// only "one_page_plan" carries to G4.
export const G3_STATUS = [
  { value: 'drop', label: 'Drop this Issue', color: GREY },
  { value: 'park', label: 'Park this Issue', color: AMBER },
  { value: 'one_page_plan', label: 'One Page Plan', color: GREEN },
]
// Right column = type (default New Action); used to split the One Page Plan in G5.
export const G3_TYPE = [
  { value: 'new', label: 'New Action', color: BLUE },
  { value: 'continuing', label: 'Continuing or Existing Action', color: BLUE },
]

// Growth History: each audit event's words.
export const EVENT_LABEL = {
  scored: 'Plan scored',
  summary_updated: 'Summary score updated',
  actions_edited: 'Possible actions edited',
  prioritized: 'Priorities updated',
  plan_built: 'One-page plan built',
  parking_moved: 'Parking Garage updated',
  progress_set: 'Progress updated',
  accountability_on: 'Accountability Mode turned on',
  accountability_off: 'Accountability Mode turned off',
  due_date_set: 'Due dates set',
}

export function eventDetail(h) {
  const d = h.detail || {}
  if (h.event === 'scored' && d.composite != null) return ` — score ${d.composite}`
  if (d.count != null) return ` — ${d.count} ${d.count === 1 ? 'item' : 'items'}`
  return ''
}
