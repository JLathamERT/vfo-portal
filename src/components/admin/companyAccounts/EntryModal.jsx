import { useState } from 'react'
import { callApi } from '../../../lib/api'
import { formatDate } from '../../../lib/dates'
import Modal, { fieldLabel, inputStyle, errorText } from '../../shared/Modal'
import { ChoiceButtons } from '../../shared/ProfileKit'
import { btnPrimary, btnSecondary, btnState } from '../../shared/buttonStyles'
import { CO_LABEL, lineLabel, sectionEntryLines } from './plLines'

// Company Accounts > Profit & Loss, each section's Add button (2026-12-18, Portal Backlog
// #95; Jake: the entry is added where it shows, so it cannot land in the wrong place).
// Money made outside the portal, such as a sponsorship paid by check: one amount on one
// line of one company on one day. The pop-up offers only that section's lines, for the
// company the P&L is showing (both, on Combined). The server checks it again
// (actions/company-accounts/entries.ts) and keeps every change; Remove keeps the record.

// "VFO Services' Other costs", "ERT's Events".
const coOf = co => (CO_LABEL[co].endsWith('s') ? `${CO_LABEL[co]}'` : `${CO_LABEL[co]}'s`)
const Req = () => <span style={{ color: '#d93025' }}> *</span>
const hint = { fontSize: '12px', color: 'var(--vfo-muted)', marginTop: '6px', lineHeight: 1.5 }
const readOnly = { ...inputStyle, background: 'var(--vfo-tint)', color: 'var(--vfo-muted)' }

export const fmtMoney = v => {
  const n = Math.round(Number(v || 0) * 100) / 100
  const s = Math.abs(n).toLocaleString('en-US', { style: 'currency', currency: 'USD' })
  return n < 0 ? `(${s})` : s
}
const parseMoney = v => {
  const n = parseFloat(String(v ?? '').replace(/[,$\s]/g, ''))
  return Number.isFinite(n) ? n : NaN
}

/** The companies a section's Add button can post to, in the view being shown. */
export function sectionCompanies(section, viewCos, entryLines) {
  return viewCos.filter(co => sectionEntryLines(section, co, entryLines?.[co] || []).some(g => g.lines.length))
}

/**
 * Add (section, no entry) or Edit (entry, its section). `limits` = { firstDay, today, year }:
 * the date stays inside the year the P&L is showing.
 */
export function EntryModal({ section, entry, viewCos, entryLines, limits, onClose, onSaved }) {
  const companies = entry ? [entry.co] : sectionCompanies(section, viewCos, entryLines)
  const thisYear = limits.today.slice(0, 4) === String(limits.year)
  const [form, setForm] = useState(() => (entry ? {
    company: entry.co, line: entry.line, direction: entry.amount < 0 ? 'out' : 'in', day: entry.day,
    amount: String(Math.abs(entry.amount)), name: entry.hand?.name || '', note: entry.hand?.note || '',
  } : {
    company: companies.length === 1 ? companies[0] : '', line: '', direction: '', day: thisYear ? limits.today : '',
    amount: '', name: '', note: '',
  }))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = change => { setForm(f => ({ ...f, ...change })); setError('') }

  const groups = form.company ? sectionEntryLines(section, form.company, entryLines?.[form.company] || []).filter(g => g.lines.length) : []
  const options = groups.flatMap(g => g.lines)
  const line = options.length === 1 ? options[0].key : form.line
  const min = [limits.firstDay, `${limits.year}-01-01`].sort().pop()
  const max = [limits.today, `${limits.year}-12-31`].sort()[0]
  const amount = parseMoney(form.amount)
  const problem = !form.company || !line || !form.direction || !form.day || !form.amount ? 'missing'
    : !(amount > 0) ? 'Enter an amount more than $0.'
    : Math.round(amount * 100) !== amount * 100 ? 'Enter the amount in dollars and cents.'
    : form.day < min || form.day > max ? `The date must be in ${limits.year}, up to today.`
    : null

  async function save() {
    if (problem || busy) return
    setBusy(true)
    setError('')
    try {
      const res = await callApi('company_accounts_entry_save', {
        id: entry?.hand?.id ?? null, company: form.company, day: form.day, direction: form.direction,
        amount, line, name: form.name, note: form.note,
      })
      if (res?.error) throw new Error(res.error)
      const signed = form.direction === 'out' ? -amount : amount
      onSaved(`${entry ? 'Changed' : 'Added'}: ${fmtMoney(signed)} on ${coOf(form.company)} ${lineLabel(line)}, ${formatDate(form.day)}.`)
    } catch (e) {
      setError(e?.data?.error || e?.message || 'Could not save the entry.')
      setBusy(false)
    }
  }

  return (
    <Modal title={entry ? 'Change an entry' : `Add to ${section.title}`} width={560} onClose={() => { if (!busy) onClose() }}
      footer={<>
        <button type="button" onClick={onClose} disabled={busy} style={btnSecondary}>Cancel</button>
        <button type="button" onClick={save} disabled={!!problem || busy} style={btnState(btnPrimary, !!problem || busy)}>{busy ? 'Saving...' : entry ? 'Save changes' : 'Add entry'}</button>
      </>}>
      <div style={{ fontSize: '13px', color: 'var(--vfo-muted)', lineHeight: 1.5, marginBottom: '14px' }}>
        Only for money that did not come through the portal. A payment made in the portal is here already, so entering it again counts it twice.
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
        <div>
          <label style={fieldLabel}>Company<Req /></label>
          {companies.length > 1
            ? <ChoiceButtons small options={companies.map(co => [co, CO_LABEL[co]])} value={form.company} onChange={v => set({ company: v, line: '' })} disabled={busy} />
            : <div style={readOnly}>{CO_LABEL[form.company] || '—'}</div>}
        </div>
        <div>
          <label style={fieldLabel}>Money in or out<Req /></label>
          <ChoiceButtons small options={[['in', 'Money in'], ['out', 'Money out']]} value={form.direction} onChange={v => set({ direction: v })} disabled={busy} />
        </div>
        <div style={{ gridColumn: '1 / -1' }}>
          <label style={fieldLabel} htmlFor="entry-line">Line<Req /></label>
          {options.length === 1
            ? <div style={readOnly}>{lineLabel(line)}</div>
            : (
              <select id="entry-line" value={form.line} onChange={e => set({ line: e.target.value })} style={inputStyle} disabled={busy || !form.company}>
                <option value="">{form.company ? 'Select a line...' : 'Pick the company first'}</option>
                {groups.map(g => g.label
                  ? <optgroup key={g.label} label={g.label}>{g.lines.map(l => <option key={l.key} value={l.key}>{l.label}</option>)}</optgroup>
                  : g.lines.map(l => <option key={l.key} value={l.key}>{l.label}</option>))}
              </select>
            )}
        </div>
        <div>
          <label style={fieldLabel} htmlFor="entry-day">Date<Req /></label>
          <input id="entry-day" type="date" value={form.day} min={min} max={max} onChange={e => set({ day: e.target.value })} style={inputStyle} disabled={busy} />
        </div>
        <div>
          <label style={fieldLabel} htmlFor="entry-amount">Amount ($)<Req /></label>
          <input id="entry-amount" value={form.amount} onChange={e => set({ amount: e.target.value })} inputMode="decimal" placeholder="e.g. 2500.00" style={inputStyle} disabled={busy} />
        </div>
        <div>
          <label style={fieldLabel} htmlFor="entry-name">From or to</label>
          <input id="entry-name" value={form.name} onChange={e => set({ name: e.target.value })} placeholder="e.g. a sponsor's name" style={inputStyle} disabled={busy} />
        </div>
        <div>
          <label style={fieldLabel} htmlFor="entry-note">Note</label>
          <input id="entry-note" value={form.note} onChange={e => set({ note: e.target.value })} placeholder="e.g. paid by check" style={inputStyle} disabled={busy} />
        </div>
      </div>
      {problem && problem !== 'missing' && <div style={{ ...hint, color: '#b45309' }}>{problem}</div>}
      {error && <div style={errorText}>{error}</div>}
    </Modal>
  )
}

/** Remove: the entry leaves the P&L; its record stays, with who removed it. */
export function RemoveEntryModal({ entry, onClose, onRemoved }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function remove() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const res = await callApi('company_accounts_entry_remove', { id: entry.hand.id })
      if (res?.error) throw new Error(res.error)
      onRemoved(`Removed: ${fmtMoney(entry.amount)} on ${coOf(entry.co)} ${lineLabel(entry.line)}, ${formatDate(entry.day)}.`)
    } catch (e) {
      setError(e?.data?.error || e?.message || 'Could not remove the entry.')
      setBusy(false)
    }
  }
  return (
    <Modal title="Remove this entry?" onClose={() => { if (!busy) onClose() }}
      footer={<>
        <button type="button" onClick={onClose} disabled={busy} style={btnSecondary}>Cancel</button>
        <button type="button" onClick={remove} disabled={busy} style={btnState(btnPrimary, busy)}>{busy ? 'Removing...' : 'Remove'}</button>
      </>}>
      <div style={{ fontSize: '14px', lineHeight: 1.6, color: 'var(--vfo-ink)' }}>
        {fmtMoney(entry.amount)} on {coOf(entry.co)} {lineLabel(entry.line)}, {formatDate(entry.day)}{entry.hand?.name ? `, ${entry.hand.name}` : ''}.
        It comes off the Profit &amp; Loss. The record of it is kept.
      </div>
      {error && <div style={errorText}>{error}</div>}
    </Modal>
  )
}
