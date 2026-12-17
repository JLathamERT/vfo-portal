import { useState } from 'react'
import { callApi } from '../../lib/api'
import { btnDanger, btnSecondary, btnState } from '../shared/buttonStyles'
import Modal, { errorText } from '../shared/Modal'

// Events > Attendees > Refund (2026-11-25): tick whose tickets go back. The ticket
// price only (events_refund_order), and each person loses their place with it -
// unless Keep their place is ticked (2026-12-04): a public purchase linked to a
// complimentary lead, refunded and moved onto the lead's free registration while the
// lead has free places (row.keep_offer, from events_admin_load).
const money = (n) => '$' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export default function EventRefundDialog({ row, onClose, onDone }) {
  const [people] = useState(() => row.people.filter(p => !p.cancelled && !p.checked_in_at))
  const [ids, setIds] = useState(() => people.map(p => p.id))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const offer = row.keep_offer || null
  const [keep, setKeep] = useState(false)
  // The lead's own ticket takes their own free place; everyone else a free guest place.
  const selfIds = offer?.self_free ? people.filter(p => p.kind === 'buyer').map(p => p.id) : []
  const guestsChosen = ids.filter(id => !selfIds.includes(id)).length
  const keepProblem = !keep || !offer ? ''
    : guestsChosen > offer.free_left
      ? (offer.free_left === 0 ? `${offer.lead_name} has no free guest places left, so these guests pay.` : `${offer.lead_name} has ${offer.free_left} free guest ${offer.free_left === 1 ? 'place' : 'places'} left. Uncheck ${guestsChosen - offer.free_left} ${guestsChosen - offer.free_left === 1 ? 'person' : 'people'}.`)
      : ''
  const off = busy || !ids.length || !!err || !!keepProblem

  async function refund() {
    setBusy(true); setErr('')
    try {
      const res = await callApi('events_refund_order', { order_id: row.order_id, attendee_ids: ids, keep_place: keep }, 1)
      await onDone(`${money(res.amount)} refunded to ${row.name}.${keep ? ` Their place is kept as ${offer.lead_name}'s free ${guestsChosen === 0 ? 'registration' : 'guests'}.` : ''}`)
      onClose()
    } catch (e) {
      setErr(e?.message || 'The refund failed.')
      setBusy(false)
      await onDone('')   // refused, or not confirmed yet: the list says which
    }
  }

  const close = () => { if (!busy) onClose() }
  return (
    <Modal title="Refund tickets" onClose={close} width={460} footer={<>
      <button type="button" disabled={busy} onClick={onClose} style={btnState(btnSecondary, busy)}>{err ? 'Close' : 'Cancel'}</button>
      <button type="button" disabled={off} onClick={refund} style={btnState(btnDanger, off)}>{busy ? 'Refunding...' : `Refund ${money(ids.length * row.unit_price)}`}</button>
    </>}>
      <p style={{ fontSize: '13.5px', color: 'var(--vfo-ink)', margin: '0 0 14px', lineHeight: 1.5 }}>Which of <strong>{row.name}</strong>'s tickets? {keep ? 'Each person keeps their place, free' : 'Each person loses their place'}, and {row.name} is emailed.</p>
      <div style={{ display: 'grid', gap: '8px', marginBottom: '14px' }}>
        {people.map(p => (
          <label key={p.id} style={{ display: 'flex', alignItems: 'center', gap: '9px', fontSize: '13.5px', color: 'var(--vfo-ink)', cursor: 'pointer' }}>
            <input type="checkbox" checked={ids.includes(p.id)} onChange={() => setIds(ids.includes(p.id) ? ids.filter(x => x !== p.id) : [...ids, p.id])} style={{ accentColor: '#125ecc', cursor: 'pointer' }} />
            {p.name} <span style={{ color: 'var(--vfo-muted)' }}>{money(row.unit_price)}</span>
          </label>
        ))}
      </div>
      {offer && (
        <div style={{ border: '1px solid var(--vfo-border-soft)', borderRadius: '10px', padding: '10px 12px', marginBottom: '14px' }}>
          <label style={{ display: 'flex', alignItems: 'flex-start', gap: '9px', fontSize: '13.5px', color: 'var(--vfo-ink)', cursor: busy ? 'default' : 'pointer', fontWeight: 600 }}>
            <input type="checkbox" checked={keep} disabled={busy} onChange={() => { setKeep(!keep); setErr('') }} style={{ accentColor: '#125ecc', cursor: 'pointer', marginTop: '2px' }} />
            <span>Keep their place: move them to {offer.lead_name}'s free {offer.self_free && people.length === 1 ? 'registration' : 'guests'}</span>
          </label>
          <div style={{ fontSize: '12px', color: 'var(--vfo-muted)', margin: '4px 0 0 25px', lineHeight: 1.5 }}>
            {offer.lead_name} has {offer.free_left} free guest {offer.free_left === 1 ? 'place' : 'places'} left{offer.self_free ? ', and their own free place' : ''}. Anyone past those pays.
          </div>
          {keepProblem && <div style={{ ...errorText, margin: '8px 0 0 25px' }}>{keepProblem}</div>}
        </div>
      )}
      <p style={{ fontSize: '12.5px', color: 'var(--vfo-muted)', margin: 0, lineHeight: 1.5 }}>The ticket price goes back to how they paid{row.card_fee > 0 ? '. The card fee is not refunded' : ''}. This cannot be undone.</p>
      {err && <div style={errorText}>{err}</div>}
    </Modal>
  )
}
