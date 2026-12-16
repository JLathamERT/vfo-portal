import { useState } from 'react'
import { TrackHero } from './TrackKit'
import { HubMenuBar } from './HubKit'
import { ProfileCard, subLabel } from './ProfileKit'
import PdfExportButton from './PdfExportButton'
import { saveClientPlanPdf } from './ciqPdf'
import { formatDateTime } from '../../lib/dates'

const INK = 'var(--vfo-ink)', MUTED = 'var(--vfo-muted)'
const rowRule = (i) => ({ borderTop: i > 0 ? '1px solid var(--vfo-border-soft)' : 'none' })

function snapshotItems(snap) {
  try {
    const items = typeof snap.snapshot === 'string' ? JSON.parse(snap.snapshot) : snap.snapshot
    return Array.isArray(items) ? items : []
  } catch { return [] }
}

function splitItems(items) {
  return {
    immediate: items.filter(p => p.decision === 'prioritize' && p.progress_status !== 'completed'),
    parked: items.filter(p => p.decision === 'park'),
  }
}

// The One Page Plan's label rules (MemberCIQ renderPlanItems).
function itemText(item) {
  const isOther = item.item_key?.includes('other_focus')
  const bizMatch = item.item_section?.match(/Business Advisory — (.+)/)
  const mainText = isOther ? (item.item_value || item.item_label) : item.item_label
  return {
    label: bizMatch ? `${mainText} — ${bizMatch[1]}` : mainText,
    section: bizMatch ? 'Business Advisory' : item.item_section,
  }
}

// CIQ History (2026-12-16): every saved version of the One Page Plan, newest
// first, laid out like Growth Plan > Growth History. The versions are the
// ciq_priority_snapshots MemberCIQ already loaded when the CIQ opened.
export default function CiqHistory({ ciq, snapshots, memberName, readOnly, onBack }) {
  const client = ciq.clients
  const clientName = `${client?.first_name || ''} ${client?.last_name || ''}`.trim()
  return (
    <div>
      <HubMenuBar label="CIQ Menu" onBack={onBack} />
      <TrackHero eyebrow="CIQ" title="CIQ History" meta={<>Every saved version of {clientName}'s One Page Plan, newest first.</>} />

      <ProfileCard icon="layers" title="Past Versions" bodyStyle={snapshots.length ? { paddingTop: '2px', paddingBottom: '2px' } : undefined}>
        {snapshots.length === 0
          ? <div style={emptyText}>No saved versions yet. A version is saved each time priorities are updated.</div>
          : snapshots.map((s, i) => <VersionRow key={s.id} s={s} i={i} ciq={ciq} clientName={clientName} memberName={memberName} readOnly={readOnly} />)}
      </ProfileCard>
    </div>
  )
}

function VersionRow({ s, i, ciq, clientName, memberName, readOnly }) {
  const [open, setOpen] = useState(false)
  const items = snapshotItems(s)
  const { immediate, parked } = splitItems(items)

  return (
    <div style={rowRule(i)}>
      <button onClick={() => setOpen(o => !o)} style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', padding: '12px 0', background: 'none', border: 'none', cursor: 'pointer', textAlign: 'left', fontFamily: 'Inter, sans-serif' }}>
        <span style={{ minWidth: 0 }}>
          <span style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: INK }}>{formatDateTime(s.saved_at)}</span>
          <span style={{ display: 'block', fontSize: '11.5px', color: MUTED, marginTop: '3px' }}>Saved by {s.saved_by || 'Unknown'}</span>
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: '14px', flexShrink: 0 }}>
          <span style={{ fontSize: '12px', color: MUTED }}>{immediate.length} immediate · {parked.length} parked</span>
          <span style={{ color: MUTED, fontSize: '11px' }}>{open ? '▲' : '▼'}</span>
        </span>
      </button>
      {open && (
        <div style={{ padding: '0 0 14px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '12px' }}>
            <ItemBox title="Immediate Priorities" items={immediate} />
            <ItemBox title="Parked Priorities" items={parked} />
          </div>
          {!readOnly && (
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '12px' }}>
              <PdfExportButton oneClick
                onDownload={() => saveClientPlanPdf({ plan: { priorities_completed_at: ciq.priorities_completed_at }, version: { saved_at: s.saved_at, items }, clientName, memberName })} />
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function ItemBox({ title, items }) {
  return (
    <div style={{ border: '1px solid var(--vfo-border-soft)', borderRadius: '12px', padding: '12px 14px', background: 'var(--vfo-input)' }}>
      <div style={{ ...subLabel, marginBottom: '8px' }}>{title}</div>
      {items.length === 0
        ? <div style={emptyText}>None</div>
        : items.map((item, i) => {
          const { label, section } = itemText(item)
          return (
            <div key={item.item_key || i} style={{ padding: '8px 0', ...rowRule(i) }}>
              <div style={{ fontSize: '13px', color: INK }}>{label}{item.notes ? ` — ${item.notes}` : ''}</div>
              <div style={{ fontSize: '11px', color: MUTED, marginTop: '2px' }}>{section}</div>
            </div>
          )
        })}
    </div>
  )
}

const emptyText = { fontSize: '12.5px', color: MUTED }
