import { useState } from 'react'
import { btnPrimary, btnSecondary, btnState } from '../shared/buttonStyles'
import Modal, { errorText } from '../shared/Modal'
import { formatDate } from '../../lib/dates'

// Mark payment received for a SpecRev bank transfer (Jake 2026-12-08): the admin ticks the
// deposit(s) in the bank transfer account that paid it, instead of typing a date. One
// payment can take several deposits, and a deposit can be split across payments. The
// request takes what it needs oldest first, so only the newest ticked deposit can be
// partly used, and a deposit the others already cover can't be ticked. The server re-reads
// every deposit from Stripe and does the same sums (specialist_revenue_confirm_received).

const money = (n) => `$${(Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const cents = (n) => Math.round((Number(n) || 0) * 100)

// The deposits that still have money to link, oldest first. A deposit from before linking
// began counts only what Stripe says is still unused in the account.
export function linkableDeposits(movements) {
  return (movements || [])
    .filter(m => m.type === 'funded')
    .map(m => ({ ...m, left: m.before_linking ? Math.min(Number(m.unlinked) || 0, Number(m.unmatched) || 0) : (Number(m.unlinked) || 0) }))
    .filter(m => cents(m.left) > 0)
    .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)) || String(a.id).localeCompare(String(b.id)))
}

// What each ticked deposit gives, oldest first.
function allocate(deposits, ticked, neededCents) {
  let toCover = neededCents
  const take = {}
  for (const d of deposits) {
    if (!ticked.has(d.id)) continue
    const t = Math.max(0, Math.min(cents(d.left), toCover))
    take[d.id] = t
    toCover -= t
  }
  return { take, short: Math.max(0, toCover) }
}

export default function DepositPickDialog({ request, deposits, onConfirm, onClose }) {
  const neededCents = cents(request.gross_amount)
  const [ticked, setTicked] = useState(() => {
    const exact = [...deposits].reverse().find(d => cents(d.left) === neededCents)
    return new Set(exact ? [exact.id] : [])
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const { take, short } = allocate(deposits, ticked, neededCents)
  const idle = Object.entries(take).filter(([, t]) => t === 0).map(([id]) => id)
  const tickedList = deposits.filter(d => ticked.has(d.id))
  const newest = tickedList[tickedList.length - 1]
  const ok = tickedList.length > 0 && short === 0 && idle.length === 0 && !busy

  const toggle = (id) => {
    if (busy) return
    setError('')
    setTicked(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id); else next.add(id)
      return next
    })
  }

  const submit = async () => {
    if (!ok) return
    setBusy(true); setError('')
    try { await onConfirm(tickedList.map(d => d.id)) } catch (e) { setError(e?.message || String(e)); setBusy(false) }
  }

  const grid = '28px 96px minmax(0, 1fr) 100px 100px 100px'
  const head = { display: 'grid', gridTemplateColumns: grid, gap: '10px', padding: '8px 10px', fontSize: '10.5px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.6px', color: 'var(--vfo-muted)', borderBottom: '1px solid var(--vfo-border-soft)' }
  const row = { display: 'grid', gridTemplateColumns: grid, gap: '10px', padding: '10px', alignItems: 'center', fontSize: '13px', color: 'var(--vfo-ink)', borderBottom: '1px solid var(--vfo-border-soft)', cursor: busy ? 'default' : 'pointer' }
  const right = { textAlign: 'right' }
  const tickedTotal = tickedList.reduce((s, d) => s + cents(d.left), 0)

  return (
    <Modal title="Mark payment received" width={680} onClose={() => { if (!busy) onClose() }}
      footer={(
        <>
          <button style={btnState(btnSecondary, busy)} disabled={busy} onClick={onClose}>Cancel</button>
          <button style={btnState(btnPrimary, !ok)} disabled={!ok} onClick={submit}>{busy ? 'Confirming…' : 'Mark received'}</button>
        </>
      )}>
      <div style={{ fontSize: '13px', color: 'var(--vfo-muted)', marginBottom: '14px', lineHeight: 1.5 }}>
        Check the box next to the deposit or deposits in the bank transfer account that paid this {money(request.gross_amount)}{request.specialist_name ? ` from ${request.specialist_name}` : ''}. It pulls {money(request.gross_amount)} from the VFO account and pays out the member shares.
      </div>

      {deposits.length === 0
        ? <div style={{ fontSize: '13px', color: 'var(--vfo-faint)', padding: '20px 10px', textAlign: 'center' }}>No deposit in the bank transfer account has money left to link. Wait until the transfer has cleared, then try again.</div>
        : (
          <div style={{ border: '1px solid var(--vfo-border-soft)', borderRadius: '10px', overflow: 'hidden' }}>
            <div style={head}><span /><span>Date</span><span>Sent by</span><span style={right}>Deposit</span><span style={right}>Left</span><span style={right}>Uses</span></div>
            {deposits.map(d => {
              const on = ticked.has(d.id)
              const extra = on && take[d.id] === 0
              return (
                <div key={d.id} style={{ ...row, background: on ? 'var(--vfo-tint)' : 'transparent' }} onClick={() => toggle(d.id)}>
                  <input type="checkbox" checked={on} disabled={busy} onChange={() => toggle(d.id)} onClick={(e) => e.stopPropagation()} aria-label={`Deposit of ${money(d.amount)} on ${formatDate(d.created_at)}`} />
                  <span style={{ color: 'var(--vfo-muted)' }}>{formatDate(d.created_at, '—')}</span>
                  <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                    <span style={{ fontWeight: 600 }}>{d.sender_name || 'Unknown sender'}</span>
                    {d.reference && <div style={{ fontSize: '11.5px', color: 'var(--vfo-muted)', marginTop: '2px' }}>{d.reference}</div>}
                  </span>
                  <span style={right}>{money(d.amount)}</span>
                  <span style={{ ...right, color: 'var(--vfo-muted)' }}>{money(d.left)}</span>
                  <span style={{ ...right, fontWeight: 700, color: extra ? '#b45309' : 'var(--vfo-heading)' }}>{on ? (extra ? 'Not needed' : money(take[d.id] / 100)) : ''}</span>
                </div>
              )
            })}
          </div>
        )}

      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap', marginTop: '12px', fontSize: '13px' }}>
        <span style={{ color: 'var(--vfo-muted)' }}>
          Checked: <b style={{ color: 'var(--vfo-heading)' }}>{money(tickedTotal / 100)}</b> of {money(request.gross_amount)}
          {short > 0 && tickedList.length > 0 && <span style={{ color: '#b45309' }}> · {money(short / 100)} still to cover</span>}
        </span>
        {newest && short === 0 && <span style={{ color: 'var(--vfo-muted)' }}>Accounting files it on {formatDate(newest.created_at)}</span>}
      </div>
      {idle.length > 0 && <div style={{ fontSize: '12.5px', color: '#b45309', marginTop: '8px' }}>The older checked deposits already cover the payment. Uncheck the one marked Not needed.</div>}
      {tickedTotal > neededCents && idle.length === 0 && newest && <div style={{ fontSize: '12px', color: 'var(--vfo-faint)', marginTop: '8px' }}>The {money((tickedTotal - neededCents) / 100)} left of the {formatDate(newest.created_at)} deposit stays open for another payment.</div>}
      {error && <div style={errorText}>{error}</div>}
    </Modal>
  )
}
