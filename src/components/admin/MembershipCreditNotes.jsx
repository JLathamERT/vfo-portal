import { useEffect, useMemo, useState } from 'react'
import { callApi } from '../../lib/api'
import { formatDate } from '../../lib/dates'
import { money } from './specialistRevenueShared'
import { ProfileCard } from '../shared/ProfileKit'
import ListTable, { ListText, ONE_LINE, listSelectStyle } from '../shared/ListTable'
import { MemberNameLink } from '../shared/personLinks'
import { memberTypeLabel } from '../shared/memberTypes'
import { btnPrimary, btnSecondary, btnDanger, BTN_SMALL, btnState } from '../shared/buttonStyles'
import { errorStyle, refreshBtnStyle, toolbarStyle } from './accountingTable'
import { AccountingRowsSkeleton } from '../shared/Skeleton'
import { useFlash } from '../../lib/flash'

// Membership Fees > Credit Notes (2026-12-17, GitHub Issue 780). One credit per member
// per calendar year, typed in here and kept year after year. A credit runs January to
// December whatever the member's renewal date: saving one takes a twelfth of it off each
// payment still to be taken that year (a month already paid is made up on the next one),
// never below $0, and the member is emailed their new payments
// (MEMBERSHIP_credit_note_confirmed). Removing it puts the payments back, with no email. The server does the maths
// (utils/membership-credit-notes.ts); this page only records the figure.

const label = { fontSize: '10.5px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '1px', color: 'var(--vfo-muted)', marginBottom: '5px' }
const input = { width: '100%', boxSizing: 'border-box', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--vfo-border-strong)', background: 'var(--vfo-card)', fontSize: '13px', color: 'var(--vfo-ink)', fontFamily: 'Inter, sans-serif', outline: 'none' }
const note = (tone) => ({
  fontSize: '12.5px', padding: '9px 12px', borderRadius: '8px', marginTop: '12px', lineHeight: 1.5,
  color: tone === 'error' ? '#b91c1c' : '#166534',
  border: `1px solid ${tone === 'error' ? '#fecaca' : '#bbf7d0'}`,
  background: tone === 'error' ? '#fef2f2' : '#f0fdf4',
})

const parseMoney = (v) => {
  const n = parseFloat(String(v ?? '').replace(/[,$\s]/g, ''))
  return Number.isFinite(n) ? n : NaN
}

// What the server will take off each month: whole dollars, the odd dollars on December.
const perMonthText = (amount) => {
  const per = Math.floor(amount / 12)
  const dec = amount - per * 11
  return dec === per ? `${money(per)} a month` : `${money(per)} a month (${money(dec)} in December)`
}

// The member's payments in that year after the save, in one line.
const paymentsText = (payments) => {
  const left = (payments || []).filter(p => p.status === 'scheduled')
  if (!left.length) return 'They have no payments left to take that year, so nothing changed.'
  return `Their payments still to come that year: ${left.map(p => `${formatDate(p.due_date)} ${money(p.amount_due)}`).join(' · ')}.`
}

export default function MembershipCreditNotes({ category }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [reloadKey, setReloadKey] = useState(0)
  const [year, setYear] = useState(null)
  const [form, setForm] = useState({ member: '', amount: '', reason: '' })
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)
  useFlash(msg, () => setMsg(null), m => m?.tone === 'success')

  useEffect(() => {
    let live = true
    setLoading(true)
    setError('')
    callApi('membership_credit_notes_load', { category })
      .then(res => {
        if (!live) return
        if (res?.error) { setError(res.error); return }
        setData(res)
        setYear(y => y ?? res.this_year)
      })
      .catch(e => { if (live) setError(e?.data?.error || e?.message || 'Unknown error') })
      .finally(() => { if (live) setLoading(false) })
    return () => { live = false }
  }, [category, reloadKey])

  const members = useMemo(() => [...(data?.members || [])].sort((a, b) => a.name.localeCompare(b.name)), [data])
  const memberOf = useMemo(() => Object.fromEntries(members.map(m => [String(m.member_number), m])), [members])
  const years = useMemo(() => {
    const set = new Set((data?.credits || []).map(c => Number(c.year)))
    const now = data?.this_year || new Date().getFullYear()
    for (let y = now + 1; y >= 2026; y--) set.add(y)
    return [...set].sort((a, b) => b - a)
  }, [data])
  const rows = useMemo(() => (data?.credits || []).filter(c => Number(c.year) === year)
    .map(c => ({ ...c, member: memberOf[String(c.member_number)] || null })), [data, year, memberOf])

  const picked = memberOf[form.member] || null
  const amount = parseMoney(form.amount)
  const price = Number(picked?.plan?.annual_amount) || 0
  const existing = rows.find(r => String(r.member_number) === form.member)
  const tooBig = picked?.plan && Number.isFinite(amount) && amount > price
  const problem = !form.member ? 'Pick a member.'
    : !(amount > 0) ? 'Enter the credit in dollars.'
    : amount !== Math.round(amount) ? 'Enter the credit in whole dollars.'
    : picked?.plan?.no_credit ? 'This membership has no credit note: it is month to month, or paid in Growth Credits.'
    : tooBig ? `That is more than their ${money(price)} membership. A credit is never paid out: move them up to Fusion for the year instead.`
    : null

  async function save() {
    if (problem || busy) return
    setBusy(true)
    setMsg(null)
    try {
      const res = await callApi('membership_credit_note_save', { member_number: form.member, year, amount, reason: form.reason })
      if (res?.error) throw new Error(res.error)
      const who = picked?.name || form.member
      const head = `${res.updated ? 'Changed' : 'Saved'}: ${who}'s ${year} credit of ${money(amount)}.`
      const tail = !res.has_plan ? 'They have no membership billed in the portal, so it is kept on record only.'
        : !res.applied ? `Their payments could not be updated (${res.apply_error}). Tonight's run tries again.`
        : `${paymentsText(res.payments)}${res.email === 'sent' ? ' They have been emailed their new payments.' : res.email === 'failed' ? ' The email to them could not be sent: check Gmail.' : ''}`
      setMsg({ tone: res.applied === false ? 'error' : 'success', text: `${head} ${tail}` })
      setForm({ member: '', amount: '', reason: '' })
      setReloadKey(k => k + 1)
    } catch (e) {
      setMsg({ tone: 'error', text: e?.data?.error || e?.message || 'Could not save the credit.' })
    } finally {
      setBusy(false)
    }
  }

  async function remove(r) {
    const who = r.member?.name || r.member_number
    if (!window.confirm(`Remove ${who}'s ${r.year} credit of ${money(r.amount)}?\n\nTheir payments still to come in ${r.year} go back to the full price. Payments already taken do not change.`)) return
    setBusy(true)
    setMsg(null)
    try {
      const res = await callApi('membership_credit_note_remove', { id: r.id })
      if (res?.error) throw new Error(res.error)
      setMsg({ tone: res.applied === false ? 'error' : 'success', text: `Removed ${who}'s ${r.year} credit. ${res.applied === false ? `Their payments could not be updated (${res.apply_error}). Tonight's run tries again.` : paymentsText(res.payments)}` })
      setReloadKey(k => k + 1)
    } catch (e) {
      setMsg({ tone: 'error', text: e?.data?.error || e?.message || 'Could not remove the credit.' })
    } finally {
      setBusy(false)
    }
  }

  const edit = (r) => {
    setForm({ member: String(r.member_number), amount: String(r.amount), reason: r.reason || '' })
    setMsg(null)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const columns = [
    { key: 'name', label: 'Member', width: '1.5fr', get: r => r.member?.name || r.member_number, render: r => (
      <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        <MemberNameLink memberNumber={r.member_number} style={{ fontWeight: 600, ...ONE_LINE }}>{r.member?.name || r.member_number}</MemberNameLink>
        <span style={{ fontSize: '11px', color: 'var(--vfo-muted)' }}>{r.member_number}{r.member?.member_type ? ` · ${memberTypeLabel(r.member.member_type)}` : ''}</span>
      </span>
    ) },
    { key: 'price', label: 'Membership', width: '0.9fr', type: 'number', align: 'right', get: r => r.member?.plan?.annual_amount ?? -1, render: r => (
      <ListText>{r.member?.plan ? `${money(r.member.plan.annual_amount)}/yr` : 'Not billed here'}</ListText>
    ) },
    { key: 'amount', label: 'Credit', width: '0.8fr', type: 'number', align: 'right', get: r => r.amount, render: r => <span style={{ fontWeight: 700, color: '#7c3aed' }}>{money(r.amount)}</span> },
    { key: 'monthly', label: 'Off each month', width: '1fr', align: 'right', render: r => <ListText>{perMonthText(Number(r.amount)).replace(' a month', '')}</ListText> },
    { key: 'reason', label: 'Reason', width: '1.4fr', get: r => r.reason, render: r => <ListText style={ONE_LINE}>{r.reason}</ListText> },
    { key: 'added', label: 'Last changed', width: '1fr', type: 'date', get: r => r.updated_at, render: r => (
      <ListText style={ONE_LINE}>{formatDate(r.updated_at)}{r.updated_by ? ` · ${String(r.updated_by).split('@')[0]}` : ''}</ListText>
    ) },
    { key: 'act', label: '', width: '150px', align: 'right', stop: true, render: r => (
      <span style={{ display: 'inline-flex', gap: '6px' }}>
        <button type="button" onClick={() => edit(r)} disabled={busy} style={btnState({ ...btnSecondary, ...BTN_SMALL }, busy)}>Change</button>
        <button type="button" onClick={() => remove(r)} disabled={busy} style={btnState({ ...btnDanger, ...BTN_SMALL }, busy)}>Remove</button>
      </span>
    ) },
  ]

  if (error) return <div style={errorStyle}>Could not load the credit notes: {error}</div>
  if (!data || year === null) return <AccountingRowsSkeleton search={160} boxes={[120]} blocks={[110, 90]} pill={110} />

  const total = rows.reduce((s, r) => s + Number(r.amount || 0), 0)
  return (
    <div style={{ opacity: loading ? 0.6 : 1, transition: 'opacity .15s' }}>
      <div style={toolbarStyle}>
        <select style={listSelectStyle} value={year} aria-label="Year" onChange={e => { setYear(Number(e.target.value)); setMsg(null) }}>
          {years.map(y => <option key={y} value={y}>{y}</option>)}
        </select>
        <div style={{ flex: '1 1 auto' }} />
        <button type="button" onClick={() => setReloadKey(k => k + 1)} disabled={loading} style={refreshBtnStyle}>Refresh</button>
      </div>

      <ProfileCard icon="dollar" title={existing ? `Change a ${year} credit note` : `Add a ${year} credit note`}
        sub={`A credit runs January to December ${year}, whatever the member's renewal date. A twelfth comes off each payment still to be taken; a month already paid is made up on the next payment.`}
        style={{ marginBottom: '18px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px' }}>
          <div style={{ gridColumn: 'span 2', minWidth: 0 }}>
            <div style={label}>Member</div>
            <select value={form.member} onChange={e => setForm(f => ({ ...f, member: e.target.value }))} style={input}>
              <option value="">Select a member...</option>
              {members.map(m => (
                <option key={m.member_number} value={String(m.member_number)}>
                  {m.name} ({m.member_number}){m.plan ? ` · ${money(m.plan.annual_amount)}/yr` : ' · not billed here'}
                </option>
              ))}
            </select>
          </div>
          <div>
            <div style={label}>Credit for {year} ($)</div>
            <input value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))} inputMode="numeric" placeholder="e.g. 6000" style={input} />
          </div>
          <div>
            <div style={label}>Reason (optional)</div>
            <input value={form.reason} onChange={e => setForm(f => ({ ...f, reason: e.target.value }))} placeholder={`e.g. ${year - 1} accreditation`} style={input} />
          </div>
        </div>
        {form.member && (
          <div style={{ fontSize: '12.5px', color: problem && form.amount ? '#b45309' : 'var(--vfo-muted)', marginTop: '10px', lineHeight: 1.5 }}>
            {problem && form.amount ? problem
              : amount > 0 ? `${perMonthText(amount)} off ${picked?.name || 'their'} ${year} payments${picked?.plan ? `, against ${money(price)} a year` : ''}.${existing ? ` This replaces their ${money(existing.amount)} credit.` : ''}`
              : existing ? `They already have a ${money(existing.amount)} credit for ${year}: saving replaces it.` : null}
          </div>
        )}
        <div style={{ display: 'flex', gap: '8px', marginTop: '14px' }}>
          <button type="button" onClick={save} disabled={!!problem || busy} style={btnState(btnPrimary, !!problem || busy)}>{busy ? 'Saving...' : existing ? 'Change credit' : 'Save credit'}</button>
          {(form.member || form.amount || form.reason) && (
            <button type="button" onClick={() => { setForm({ member: '', amount: '', reason: '' }); setMsg(null) }} disabled={busy} style={btnSecondary}>Clear</button>
          )}
        </div>
        {msg && <div style={note(msg.tone)}>{msg.text}</div>}
      </ProfileCard>

      <ListTable columns={columns} rows={rows} rowKey={r => r.id} minWidth="900px" empty={`No credit notes for ${year}.`}
        footer={{ name: `${rows.length} ${rows.length === 1 ? 'member' : 'members'}`, amount: <span style={{ color: '#7c3aed' }}>{money(total)}</span> }} />
    </div>
  )
}
