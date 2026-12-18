import { Fragment, useState, useEffect, useLayoutEffect } from 'react'
import { callApi, getLastSeen, setLastSeen } from '../../lib/api'
import { TableSkeleton } from '../shared/Skeleton'
import { MemberNameLink } from '../shared/personLinks'
import GCPurchasesTable from './GCPurchasesTable'
import GCRecurringView from '../shared/GCRecurringView'
import SubTabs from '../shared/SubTabs'
import { cardBox, PageHeading, ProfileCard } from '../shared/ProfileKit'
import { formatDate } from '../../lib/dates'
import Modal from '../shared/Modal'
import { btnDanger, btnSecondary, btnState, BTN_SMALL } from '../shared/buttonStyles'
import Tag from '../shared/Tag'
import { FLASH_MS } from '../../lib/flash'

// Growth Credits page (top-level admin tab, open to every admin since 2026-11-25).
// Sub-tabs: Redemptions (every redemption, completed unless rejected since
// 2026-12-08), Purchases, Recurring (2026-12-08)
// and Menu (read-only view
// of the marketplace).
// Packages/services/sandbox editing lives in Automation & Config, and the money
// view lives in Accounting > Members > Growth Credits.
//
// The sub-tab pill strip is format-identical to Accounting > Members >
// Membership Fees (MembershipFeesPanel.jsx) — same paddings, radius, border,
// gradient active state, and type scale.

const NAVY = '#002973'
const BLUE = '#125ecc'

const SUBTABS = [
  { key: 'redemptions', label: 'Redemptions' },
  // Every Growth Credits sale + allocating public Black Friday orders (2026-11-20).
  { key: 'purchases', label: 'Purchases' },
  // Every member's monthly / yearly services, their charges and next charge (2026-12-08).
  { key: 'recurring', label: 'Recurring' },
  { key: 'menu', label: 'Menu' },
]

export default function GrowthCreditsRedemptionsPage() {
  const [redemptions, setRedemptions] = useState(null)
  const [services, setServices] = useState(null)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const [section, setSection] = useState('redemptions')
  const [confirmReject, setConfirmReject] = useState(null)

  // Re-open draws the last queue + menu at once, refreshes behind them.
  useLayoutEffect(() => {
    const snap = getLastSeen('gcredemptions:list')
    if (snap) setRedemptions(snap.redemptions || [])
    const menuSnap = getLastSeen('gcredemptions:menu')
    if (menuSnap) setServices(menuSnap.services || [])
    load(!!snap); loadMenu(!!menuSnap)
  }, [])

  async function load(quiet = false) {
    if (quiet !== true) setError('')
    try {
      const res = await callApi('gc_load_all_redemptions')
      if (res?.error) { if (quiet === true) console.error(res.error); else setError(res.error); return }
      setRedemptions(res.redemptions || [])
      setLastSeen('gcredemptions:list', res)
    } catch (e) { if (quiet === true) console.error(e); else setError(e?.message || 'Failed to load') }
  }

  // Read-only reference copy of the live marketplace. Its own loader so a
  // failure here never blanks the fulfillment queue above it.
  async function loadMenu(quiet = false) {
    try {
      const res = await callApi('gc_load_services')
      if (res?.error) { if (quiet === true) console.error(res.error); else setServices([]); return }
      setServices(res.services || [])
      setLastSeen('gcredemptions:menu', res)
    } catch (e) { if (quiet === true) console.error(e); else setServices([]) }
  }

  function flash(msg) { setStatus(msg); setTimeout(() => setStatus(''), FLASH_MS) }

  async function update(redemption_id, newStatus) {
    setBusy(true)
    try {
      await callApi('gc_update_redemption', { redemption_id, status: newStatus })
      flash(newStatus === 'fulfilled' ? 'Marked completed.' : 'Rejected - credits refunded to the member.')
      await load()
    } catch (e) {
      flash('Error: ' + e.message)
    } finally {
      setBusy(false)
      setConfirmReject(null)
    }
  }

  const memberOf = r => r.member_plugin_settings?.name || `Member ${r.member_number}`
  const serviceOf = r => r.gc_services?.name || `Service ${r.service_id}`

  const newestFirst = (rows) => [...rows].sort((a, b) => new Date(b.created_at) - new Date(a.created_at))

  // Saved completed since 2026-12-08 (rows from before read 'pending', the same
  // thing): one list, newest first, Reject on every row not yet rejected.
  const rows = newestFirst(redemptions || [])

  const card = { ...cardBox, marginBottom: '20px' }
  const rowGrid = { display: 'grid', gridTemplateColumns: '1.5fr 1.7fr 100px 120px 120px 100px', gap: '10px', alignItems: 'center', padding: '12px 4px', borderBottom: '1px solid var(--vfo-border-soft)', fontSize: '13px', color: 'var(--vfo-ink)' }
  // The whole menu is ONE grid: header cells, full-width category dividers and
  // every data cell are siblings in the same flow, so all four columns line up
  // from the top of the card to the bottom. Row rules are drawn per cell, which
  // is what keeps the hairline continuous across the full width.
  const menuCols = 'minmax(0, 1fr) 88px 170px 132px'
  const menuCell = { padding: '10px 12px', borderBottom: '1px solid var(--vfo-border-soft)', fontSize: '13px', color: 'var(--vfo-ink)', minWidth: 0 }
  const menuHead = { ...menuCell, fontSize: '10.5px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '1px', color: 'var(--vfo-muted)', paddingTop: '4px', paddingBottom: '8px' }
  const menuMuted = { ...menuCell, color: 'var(--vfo-faint)', whiteSpace: 'nowrap' }

  const menuGroups = (() => {
    const byCat = new Map()
    for (const s of (services || []).filter(s => s.active !== false)) {
      const cat = s.category || 'Other Services'
      if (!byCat.has(cat)) byCat.set(cat, [])
      byCat.get(cat).push(s)
    }
    return [...byCat.entries()]
  })()

  return (
    <div style={{ padding: '24px', maxWidth: '1500px', margin: '0 auto', fontFamily: 'Inter, sans-serif' }}>
      <PageHeading eyebrow="More" title="Growth Credits" />

      <SubTabs tabs={SUBTABS} active={section} onChange={setSection} />

      {status && <div style={{ background: 'var(--vfo-accent-tint)', border: '1px solid var(--vfo-border-mid)', color: 'var(--vfo-accent-text)', borderRadius: '12px', padding: '12px 16px', fontSize: '13px', marginBottom: '14px' }}>{status}</div>}
      {error && <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', borderRadius: '12px', padding: '14px', fontSize: '13px', marginBottom: '14px' }}>{error}</div>}

      {section === 'purchases' && <GCPurchasesTable />}

      {section === 'recurring' && <GCRecurringView all />}

      {section === 'redemptions' && (
      <ProfileCard icon="clipboard" title={`Redemptions (${redemptions === null ? '…' : rows.length})`}>
        <p style={{ fontSize: '12.5px', color: 'var(--vfo-muted)', margin: '0 0 14px' }}>Every redemption counts as completed. Reject one the team will not deliver; rejecting refunds its credits and stops a recurring service.</p>
        {redemptions === null && !error && <TableSkeleton card={false} header={false} cols={rowGrid.gridTemplateColumns} rows={3} pad="14px 4px" />}
        {redemptions !== null && !error && (
          <div>
            <div style={{ ...rowGrid, padding: '6px 4px', fontSize: '10.5px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '1px', color: 'var(--vfo-muted)' }}>
              <span>Member</span><span>Service</span><span>Credits</span><span>Redeemed</span><span>Status</span><span />
            </div>
            {rows.length === 0 && <div style={{ textAlign: 'center', padding: '28px', color: 'var(--vfo-faint)', fontSize: '13px' }}>No redemptions yet.</div>}
            {rows.map(r => {
              const rejected = r.status === 'rejected'
              return (
                <div key={r.id} style={{ ...rowGrid, opacity: rejected ? 0.65 : 1 }}>
                  <span><MemberNameLink memberNumber={r.member_number} style={{ fontWeight: 600 }}>{memberOf(r)}</MemberNameLink></span>
                  <span>{serviceOf(r)}</span>
                  <span style={{ color: 'var(--vfo-muted)' }}>{r.credits}</span>
                  <span style={{ color: 'var(--vfo-muted)' }}>{formatDate(r.created_at)}</span>
                  <span>{rejected ? <Tag color="#d93025">Rejected</Tag> : <span style={{ color: 'var(--vfo-muted)' }}>Completed</span>}</span>
                  <span style={{ justifySelf: 'end' }}>
                    {!rejected && (
                      <button type="button" onClick={() => setConfirmReject(r)} disabled={busy} style={btnState({ ...btnDanger, ...BTN_SMALL }, busy)}>Reject</button>
                    )}
                  </span>
                </div>
              )
            })}
          </div>
        )}
      </ProfileCard>
      )}

      {section === 'menu' && (
      <ProfileCard icon="layers" title="Marketplace menu">
        <p style={{ fontSize: '12.5px', color: 'var(--vfo-muted)', margin: '0 0 14px' }}>The active services members can redeem against, and who on the team handles each one. Allocations are edited in Automation &amp; Config &rarr; Growth Credits.</p>
        {services === null && <TableSkeleton card={false} header={false} cols={menuCols} rows={6} pad="12px 0" />}
        {services !== null && services.length === 0 && (
          <div style={{ textAlign: 'center', padding: '28px', color: 'var(--vfo-faint)', fontSize: '13px' }}>No active services.</div>
        )}
        {services !== null && services.length > 0 && (
          <div style={{ display: 'grid', gridTemplateColumns: menuCols, alignItems: 'center' }}>
            <div style={menuHead}>Service</div>
            <div style={{ ...menuHead, textAlign: 'center' }}>Credits</div>
            <div style={menuHead}>Team Member</div>
            <div style={menuHead}>Scheduling Link</div>

            {menuGroups.map(([cat, rows], gi) => (
              <Fragment key={cat}>
                <div style={{ gridColumn: '1 / -1', padding: gi === 0 ? '14px 12px 8px' : '26px 12px 8px', fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.8px', color: 'var(--vfo-muted)', borderBottom: '1px solid var(--vfo-border-soft)' }}>
                  {cat}
                </div>
                {rows.map(s => (
                  <Fragment key={s.id}>
                    <div style={{ ...menuCell, fontWeight: 600 }}>{s.name}</div>
                    <div style={{ ...menuCell, textAlign: 'center', color: 'var(--vfo-muted)' }}>{s.credit_cost}</div>
                    {s.allocated_admin_name
                      ? <div style={{ ...menuCell, whiteSpace: 'nowrap' }}>{s.allocated_admin_name}</div>
                      : <div style={menuMuted}>&mdash;</div>}
                    {s.scheduling_link
                      ? <div style={{ ...menuCell, whiteSpace: 'nowrap' }}>
                          <a href={s.scheduling_link} target="_blank" rel="noopener noreferrer" style={{ color: BLUE, fontSize: '12px', fontWeight: 600 }}>Scheduling link</a>
                        </div>
                      : <div style={menuMuted}>&mdash;</div>}
                  </Fragment>
                ))}
              </Fragment>
            ))}
          </div>
        )}
      </ProfileCard>
      )}

      {confirmReject && (
        <Modal title="Reject redemption" width={440} onClose={() => { if (!busy) setConfirmReject(null) }} footer={<>
          <button onClick={() => setConfirmReject(null)} disabled={busy} style={btnState(btnSecondary, busy)}>Cancel</button>
          <button onClick={() => update(confirmReject.id, 'rejected')} disabled={busy} style={btnState(btnDanger, busy)}>{busy ? 'Rejecting…' : 'Reject & refund'}</button>
        </>}>
          <p style={{ fontSize: '14px', color: 'var(--vfo-ink)', margin: 0, lineHeight: 1.5 }}>
            Reject <strong>{serviceOf(confirmReject)}</strong> for <strong>{memberOf(confirmReject)}</strong>? The {confirmReject.credits} {confirmReject.credits === 1 ? 'credit' : 'credits'} will be refunded to their balance.
          </p>
        </Modal>
      )}
    </div>
  )
}
