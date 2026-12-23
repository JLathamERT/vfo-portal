import { useEffect, useMemo, useRef, useState } from 'react'
import { callApi } from '../../lib/api'
import { PageHeading } from '../shared/ProfileKit'
import ListTable, { ListName, ListText, listSearchStyle, listSelectStyle, LIST_PAGE_MAX_WIDTH } from '../shared/ListTable'
import Tag from '../shared/Tag'
import Modal from '../shared/Modal'
import { btnPrimary, btnSecondary, btnState } from '../shared/buttonStyles'
import { Skeleton, CardShell, TableSkeleton, PageHeadingSkeleton, SearchFilterSkeleton } from '../shared/skeletons'

// Client Announcements (2026-12-23, Portal Backlog #112; docs/flows/client-announcements.md).
// A superadmin sends one email (an Email Templates row under "Client Announcements") to
// every active Holistic Planning and Tax Planning client: one copy each, To that client
// alone, so nobody sees anyone else's address. The server decides who is on the list,
// claims each copy before sending it, and refuses a second copy to the same address.

const GRID = '36px 1.6fr 1.2fr 1.1fr 150px'
const card = { background: 'var(--vfo-card)', border: '1px solid var(--vfo-border-soft)', borderRadius: '14px', boxShadow: 'var(--vfo-shadow-card)', padding: '16px 20px', marginBottom: '16px' }
const label = { fontSize: '11px', color: '#0a85e8', fontWeight: 700, letterSpacing: '0.6px', textTransform: 'uppercase', marginBottom: '8px' }

function StatusCell({ r }) {
  if (r.status === 'sent') return <span style={{ fontSize: '12.5px', color: 'var(--vfo-success-text)', fontWeight: 600 }}>Sent</span>
  if (r.status === 'sending') return <span style={{ fontSize: '12.5px', color: 'var(--vfo-muted)' }}>Sending…</span>
  if (r.status === 'failed') return <span title={r.error || ''}><Tag color="#e74c3c">Failed</Tag></span>
  if (r.status === 'skipped') return <span style={{ fontSize: '12.5px', color: 'var(--vfo-muted)' }} title={r.error || ''}>Skipped</span>
  return <span style={{ fontSize: '12.5px', color: 'var(--vfo-faint)' }}>Not sent</span>
}

function PanelSkeleton({ embedded }) {
  return (
    <div style={{ padding: '24px', maxWidth: LIST_PAGE_MAX_WIDTH, margin: '0 auto' }}>
      {!embedded && <PageHeadingSkeleton />}
      <CardShell pad={20} style={{ borderRadius: '14px' }}>
        <Skeleton width={160} height={11} />
        <div style={{ display: 'flex', gap: '10px', marginTop: '12px', flexWrap: 'wrap' }}>
          <Skeleton width={260} height={38} style={{ borderRadius: '8px' }} />
          <Skeleton width={130} height={36} style={{ borderRadius: '8px' }} />
          <Skeleton width={170} height={36} style={{ borderRadius: '8px' }} />
        </div>
      </CardShell>
      <CardShell pad={20} style={{ borderRadius: '14px' }}>
        <Skeleton width={90} height={11} />
        <Skeleton height={260} style={{ marginTop: '12px', borderRadius: '10px' }} />
      </CardShell>
      <SearchFilterSkeleton boxes={[]} />
      <TableSkeleton cols={GRID} rows={8} pad="11px 18px" />
    </div>
  )
}

// embedded: drawn under the Emails & Notifications heading and sub-tabs (automationGroups.jsx).
export default function ClientAnnouncementsPanel({ embedded = false }) {
  const [data, setData] = useState(null)
  const [announcement, setAnnouncement] = useState('')
  const [loadError, setLoadError] = useState('')
  const [skipped, setSkipped] = useState(() => new Set())
  const [search, setSearch] = useState('')
  const [rowState, setRowState] = useState({})
  const [confirming, setConfirming] = useState(false)
  const [sending, setSending] = useState(false)
  const [progress, setProgress] = useState({ done: 0, total: 0 })
  const [testMsg, setTestMsg] = useState('')
  const [testBusy, setTestBusy] = useState(false)
  const [message, setMessage] = useState('')
  const stopRef = useRef(false)
  const frameRef = useRef(null)
  const [frameHeight, setFrameHeight] = useState(320)

  useEffect(() => { load('') }, [])

  // Leaving mid-send stops the run; anything claimed shows as failed after five minutes.
  useEffect(() => {
    if (!sending) return
    const warn = e => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [sending])

  async function load(name) {
    try {
      const res = await callApi('client_announcement_load', name ? { announcement: name } : {})
      setData(res)
      setAnnouncement(res.announcement || '')
      setRowState({})
      setLoadError('')
    } catch (err) { setLoadError(err.message || String(err)) }
  }

  const current = data?.announcements?.find(a => a.template_name === announcement) || null
  const recipients = useMemo(() => (data?.recipients || []).map(r => ({ ...r, ...(rowState[r.client_id] || {}) })), [data, rowState])
  const toSend = recipients.filter(r => r.status !== 'sent' && !skipped.has(r.client_id))
  const counts = {
    total: recipients.length,
    sent: recipients.filter(r => r.status === 'sent').length,
    failed: recipients.filter(r => r.status === 'failed').length,
  }
  const q = search.trim().toLowerCase()
  const shown = q ? recipients.filter(r => `${r.name} ${r.email} ${r.member_name || ''} ${r.client_ref || ''}`.toLowerCase().includes(q)) : recipients
  const shownOpen = shown.filter(r => r.status !== 'sent')

  async function sendTest() {
    setTestBusy(true); setTestMsg('')
    try {
      const res = await callApi('client_announcement_test', { announcement })
      setTestMsg(`Test sent to ${res.sent_to}`)
    } catch (err) { setTestMsg(err.message || String(err)) }
    finally { setTestBusy(false) }
  }

  async function sendAll() {
    setConfirming(false)
    const queue = toSend.map(r => r.client_id)
    const batch = data?.batch || 4
    stopRef.current = false
    setSending(true); setMessage('')
    setProgress({ done: 0, total: queue.length })
    let done = 0, failed = 0
    for (let i = 0; i < queue.length; i += batch) {
      if (stopRef.current) break
      const ids = queue.slice(i, i + batch)
      setRowState(s => ({ ...s, ...Object.fromEntries(ids.map(id => [id, { status: 'sending', error: null }])) }))
      try {
        const res = await callApi('client_announcement_send', { announcement, client_ids: ids })
        const next = {}
        for (const x of res.results || []) {
          next[x.client_id] = { status: x.status === 'skipped' ? 'skipped' : x.status, error: x.error || null }
          if (x.status === 'failed') failed++
        }
        setRowState(s => ({ ...s, ...next }))
      } catch (err) {
        // The call itself failed: these copies may or may not have gone. The reload
        // below shows what the server recorded; a claimed one shows failed after 5 min.
        failed += ids.length
        setRowState(s => ({ ...s, ...Object.fromEntries(ids.map(id => [id, { status: 'failed', error: err.message || String(err) }])) }))
      }
      done += ids.length
      setProgress({ done, total: queue.length })
    }
    setSending(false)
    setMessage(stopRef.current
      ? `Stopped after ${done} of ${queue.length}.`
      : failed ? `Finished: ${failed} did not send. Press Send again to retry them.` : `Finished: sent to ${done}.`)
    await load(announcement)
  }

  function toggle(id) {
    setSkipped(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  }

  // The header check box: select or clear every row the search shows (all rows with no
  // search). Sent rows stay checked.
  function selectShown(on) {
    setSkipped(s => {
      const n = new Set(s)
      for (const r of shown) { if (r.status === 'sent') continue; if (on) n.delete(r.client_id); else n.add(r.client_id) }
      return n
    })
  }

  if (!data && !loadError) return <PanelSkeleton embedded={embedded} />

  const columns = [
    {
      key: 'pick', width: '36px', stop: true,
      label: (
        <input type="checkbox" aria-label="Select all" disabled={sending || !shownOpen.length}
          checked={shownOpen.length > 0 && shownOpen.every(r => !skipped.has(r.client_id))}
          onChange={e => selectShown(e.target.checked)} />
      ),
      render: r => (
        <input type="checkbox" aria-label={`Send to ${r.name}`} disabled={r.status === 'sent' || sending}
          checked={r.status === 'sent' || !skipped.has(r.client_id)} onChange={() => toggle(r.client_id)} />
      ),
    },
    { key: 'client', label: 'Client', get: r => r.name, render: r => <ListName sub={r.email} oneLine title={r.name}>{r.name}</ListName> },
    {
      key: 'cc', label: 'Also copied', get: r => r.cc.length,
      render: r => r.cc.length ? <ListText style={{ wordBreak: 'break-all' }}>{r.cc.map(c => c.email).join(', ')}</ListText> : <ListText style={{ color: 'var(--vfo-faint)' }}>—</ListText>,
    },
    {
      key: 'member', label: 'Member (copied)', get: r => r.member_name || '',
      render: r => (r.member_name || r.member_number)
        ? <ListName sub={r.member_email || 'No email on file, not copied'} oneLine title={r.member_name || r.member_number}>{r.member_name || r.member_number}</ListName>
        : <ListText style={{ color: 'var(--vfo-faint)' }}>—</ListText>,
    },
    { key: 'status', label: 'Status', get: r => r.status, render: r => <StatusCell r={r} /> },
  ]

  const sendLabel = toSend.length === 1 ? 'Send to 1 client' : `Send to ${toSend.length} clients`
  const notSendMode = current && !current.send_mode

  return (
    <div style={{ padding: '24px', maxWidth: LIST_PAGE_MAX_WIDTH, margin: '0 auto' }}>
      {embedded ? (
        <p style={{ fontSize: '13px', color: 'var(--vfo-muted)', margin: '0 0 18px', lineHeight: 1.55 }}>One email to every active Holistic Planning and Tax Planning client. Each client gets their own copy, so no one sees anyone else's address, and no one gets it twice.</p>
      ) : <PageHeading eyebrow="Automation & Config" title="Client Announcements"
        sub="One email to every active Holistic Planning and Tax Planning client. Each client gets their own copy, so no one sees anyone else's address, and no one gets it twice." />}

      {loadError && <div style={{ color: '#e74c3c', fontWeight: 600, fontSize: '13px', marginBottom: '16px' }}>{loadError}</div>}

      {data && !current && (
        <div style={card}>
          <div style={{ fontSize: '13px', color: 'var(--vfo-muted)' }}>No announcement email yet. Its wording is added under Email Templates &gt; Client Announcements.</div>
        </div>
      )}

      {current && (
        <>
          <div style={card}>
            <div style={label}>Announcement</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              {data.announcements.length > 1 && (
                <select value={announcement} disabled={sending} onChange={e => { setSkipped(new Set()); load(e.target.value) }} style={listSelectStyle}>
                  {data.announcements.map(a => <option key={a.template_name} value={a.template_name}>{a.template_name}</option>)}
                </select>
              )}
              <span style={{ fontSize: '13px', color: 'var(--vfo-ink)' }}>
                <strong>{counts.total}</strong> on the list · <strong>{counts.sent}</strong> sent{counts.failed ? <> · <strong style={{ color: '#e74c3c' }}>{counts.failed}</strong> failed</> : null}
                {data.sent_elsewhere ? ` · ${data.sent_elsewhere} sent to clients no longer active` : ''}
              </span>
              <span style={{ flex: 1 }} />
              <button onClick={sendTest} disabled={testBusy || sending || notSendMode} style={btnState(btnSecondary, testBusy || sending || notSendMode)}>
                {testBusy ? 'Sending…' : 'Send me a test'}
              </button>
              <button onClick={() => setConfirming(true)} disabled={sending || notSendMode || toSend.length === 0} style={btnState(btnPrimary, sending || notSendMode || toSend.length === 0)}>
                {toSend.length === 0 ? 'Everyone has it' : sendLabel}
              </button>
            </div>
            {notSendMode && <div style={{ fontSize: '12.5px', color: '#e67e22', fontWeight: 600, marginTop: '10px' }}>This email is set to Draft. Set it to Send in Email Templates before sending.</div>}
            {testMsg && <div style={{ fontSize: '12.5px', color: 'var(--vfo-muted)', marginTop: '10px' }}>{testMsg}</div>}
            {sending && (
              <div style={{ marginTop: '14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', color: 'var(--vfo-muted)', marginBottom: '6px' }}>
                  <span>Sending {progress.done} of {progress.total}… keep this page open.</span>
                  <button onClick={() => { stopRef.current = true }} style={{ ...btnSecondary, padding: '3px 10px', fontSize: '11.5px' }}>Stop</button>
                </div>
                <div style={{ height: '8px', borderRadius: '999px', background: 'var(--vfo-tint)', overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${progress.total ? Math.round((progress.done / progress.total) * 100) : 0}%`, background: 'linear-gradient(90deg, #125ecc, #0a85e8)', transition: 'width 0.3s' }} />
                </div>
              </div>
            )}
            {message && !sending && <div style={{ fontSize: '12.5px', color: 'var(--vfo-ink)', fontWeight: 600, marginTop: '10px' }}>{message}</div>}
          </div>

          <div style={card}>
            <div style={label}>Preview</div>
            <div style={{ fontSize: '13px', color: 'var(--vfo-ink)', marginBottom: '10px' }}><span style={{ color: 'var(--vfo-muted)' }}>Subject:</span> {data.preview.subject}</div>
            <iframe ref={frameRef} title="Email preview" srcDoc={data.preview.html} sandbox="allow-same-origin"
              onLoad={() => { const h = frameRef.current?.contentDocument?.body?.scrollHeight; if (h) setFrameHeight(Math.min(h + 24, 1400)) }}
              style={{ width: '100%', height: `${frameHeight}px`, border: '1px solid var(--vfo-border-soft)', borderRadius: '10px', background: '#fff' }} />
            <div style={{ fontSize: '12px', color: 'var(--vfo-faint)', marginTop: '8px' }}>Shown for a client called Jane Smith. {data.preview.html.includes('data-vfo-own-signoff') ? 'It ends with its own sign-off, so the standard VFO Services sign-off is not added.' : 'The standard VFO Services sign-off is added under it.'}</div>
          </div>

          <div style={{ display: 'flex', gap: '10px', marginBottom: '16px' }}>
            <input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search name, email or member" style={listSearchStyle} />
          </div>
          <ListTable columns={columns} rows={shown} rowKey={r => r.client_id} empty="No active clients match." minWidth="760px" />
        </>
      )}

      {confirming && (
        <Modal title="Send the email?" onClose={() => setConfirming(false)}
          footer={<>
            <button onClick={() => setConfirming(false)} style={btnSecondary}>Cancel</button>
            <button onClick={sendAll} style={btnPrimary}>{sendLabel}</button>
          </>}>
          <p style={{ fontSize: '14px', color: 'var(--vfo-ink)', lineHeight: 1.6, margin: 0 }}>
            &ldquo;{data.preview.subject.replace(/ - Jane Smith$/, '')}&rdquo; goes to <strong>{toSend.length}</strong> {toSend.length === 1 ? 'client' : 'clients'}, each on their own.
            Sent emails can&rsquo;t be taken back. Keep this page open until it finishes.
          </p>
        </Modal>
      )}
    </div>
  )
}
