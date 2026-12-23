import { useEffect, useState } from 'react'
import { callApi } from '../../lib/api'
import { formatDateTime } from '../../lib/dates'
import Modal from './Modal'
import Tag from './Tag'
import { btnOutline, btnPrimary, btnSecondary, btnState, BTN_SMALL } from './buttonStyles'

// Email history (2026-12-23, Portal Backlog #56): the saved copy of a sent email.
// `items` = the emails to choose from, newest first ({ id, subject, status, at }):
// one opens straight away, several start on a short list with the newest tagged
// Latest (a step that sent more than once). The server cleans the email and switches
// its links off for anyone not on its To line (email_open); it is drawn in a
// sandboxed frame that runs no script. Download PDF is made on the click, never stored.

const MAILBOX = 'aipc@vfo-services.com'
const LATEST_GREEN = '#14713f'
const DRAFT_AMBER = '#8a5a00'
const FRAME_HEIGHT = 'min(56vh, 520px)'

const grid = { display: 'grid', gridTemplateColumns: '74px minmax(0, 1fr)', gap: '7px 10px', fontSize: '13px', lineHeight: 1.45, color: 'var(--vfo-ink)' }
const label = { color: 'var(--vfo-muted)', fontWeight: 600 }
const note = { fontSize: '12.5px', lineHeight: 1.5, padding: '9px 12px', borderRadius: '8px', background: 'var(--vfo-tint)', color: 'var(--vfo-ink)' }
const errorLine = { fontSize: '12.5px', color: '#e74c3c', fontWeight: 600 }

function addressText(list) {
  if (!list?.length) return 'None'
  return list.map(a => (a.name ? `${a.name} <${a.address}>` : a.address)).join(', ')
}

function fromText(from) {
  return !from || from.toLowerCase() === MAILBOX ? `VFO Services <${MAILBOX}>` : from
}

function sizeText(n) {
  if (!n) return ''
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}

function downloadBase64Pdf(b64, filename) {
  const bin = atob(b64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename || 'Email.pdf'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}

function EmailList({ items, onOpen }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      {items.map((it, i) => (
        <div key={it.id} style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '10px 0', borderTop: i ? '1px solid var(--vfo-border-soft)' : 'none', fontSize: '13px', color: 'var(--vfo-ink)' }}>
          <span style={{ flex: 1, minWidth: 0 }}><strong>{formatDateTime(it.at)}</strong> · {it.subject}</span>
          {it.status === 'draft' && <Tag color={DRAFT_AMBER}>Draft, not sent</Tag>}
          {i === 0 && <Tag color={LATEST_GREEN}>Latest</Tag>}
          <button type="button" onClick={() => onOpen(it.id)} style={{ ...btnOutline, ...BTN_SMALL }}>Open</button>
        </div>
      ))}
    </div>
  )
}

function DetailSkeleton() {
  const bar = (w) => <div style={{ height: '13px', width: w, borderRadius: '6px', background: 'var(--vfo-tint)' }} />
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <div style={grid}>{['Sent', 'From', 'To', 'Cc', 'Bcc'].map(k => [<span key={k} style={label}>{k}</span>, <span key={`${k}v`}>{bar('60%')}</span>])}</div>
      <div style={{ height: FRAME_HEIGHT, border: '1px solid var(--vfo-border-soft)', borderRadius: '10px', background: 'var(--vfo-tint)' }} />
    </div>
  )
}

function EmailDetail({ email }) {
  const [fileError, setFileError] = useState('')
  const [opening, setOpening] = useState(null)
  const draft = email.status === 'draft'

  async function openFile(index) {
    if (opening !== null) return
    setOpening(index); setFileError('')
    try {
      const res = await callApi('email_attachment', { id: email.id, index })
      if (res?.error) setFileError(res.error)
      else if (res?.url) window.open(res.url, '_blank', 'noopener')
    } catch (err) { setFileError(err?.message || 'The file could not be opened.') }
    finally { setOpening(null) }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <div style={grid}>
        {draft && <><span style={label}>Status</span><span><Tag color={DRAFT_AMBER}>Draft, not sent</Tag></span></>}
        <span style={label}>{draft ? 'Made' : 'Sent'}</span><span>{formatDateTime(draft ? email.created_at : email.sent_at || email.created_at)}</span>
        <span style={label}>From</span><span>{fromText(email.from)}</span>
        <span style={label}>To</span><span>{addressText(email.to)}</span>
        <span style={label}>Cc</span><span>{addressText(email.cc)}</span>
        <span style={label}>Bcc</span><span>{addressText(email.bcc)}</span>
        {email.attachments?.length > 0 && <>
          <span style={label}>Files</span>
          <span style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {email.attachments.map(a => (
              <span key={a.index} style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span>{a.name}{a.size ? <span style={{ color: 'var(--vfo-muted)' }}> ({sizeText(a.size)})</span> : null}</span>
                <button type="button" onClick={() => openFile(a.index)} disabled={opening !== null} style={btnState({ ...btnOutline, ...BTN_SMALL }, opening !== null)}>{opening === a.index ? 'Opening…' : 'Open'}</button>
              </span>
            ))}
            {fileError && <span style={errorLine}>{fileError}</span>}
          </span>
        </>}
      </div>
      {draft && <div style={{ ...note, background: `${DRAFT_AMBER}14`, border: `1px solid ${DRAFT_AMBER}40` }}>This email is waiting in the {MAILBOX} Drafts folder. The copy here is updated to the final version once someone sends it.</div>}
      {!email.links_on && <div style={note}>Its links are switched off here so nobody can answer or pay for them by mistake. Each one shows where it goes.</div>}
      {email.link_removed && <div style={note}>The portal sign-in link in this email was removed before it was saved.</div>}
      <iframe title={email.subject} srcDoc={email.html || '<p style="font-family:Arial,sans-serif;color:#5b6b8c">This email has no text.</p>'}
        sandbox={email.links_on ? 'allow-popups allow-popups-to-escape-sandbox' : ''}
        style={{ width: '100%', height: FRAME_HEIGHT, border: '1px solid var(--vfo-border-soft)', borderRadius: '10px', background: '#fff' }} />
    </div>
  )
}

export default function EmailViewer({ items, onClose }) {
  const list = items || []
  const [openId, setOpenId] = useState(list.length === 1 ? list[0].id : null)
  const [email, setEmail] = useState(null)
  const [error, setError] = useState('')
  const [pdfBusy, setPdfBusy] = useState(false)
  const [pdfError, setPdfError] = useState('')

  useEffect(() => {
    if (!openId) return
    let live = true
    setEmail(null); setError(''); setPdfError('')
    callApi('email_open', { id: openId })
      .then(res => { if (!live) return; if (res?.email) setEmail(res.email); else setError(res?.error || 'This email could not be opened.') })
      .catch(err => { if (live) setError(err?.message || 'This email could not be opened.') })
    return () => { live = false }
  }, [openId])

  async function downloadPdf() {
    if (!email || pdfBusy) return
    setPdfBusy(true); setPdfError('')
    try {
      const res = await callApi('email_pdf', { id: email.id })
      if (res?.pdf_base64) downloadBase64Pdf(res.pdf_base64, res.filename)
      else setPdfError(res?.error || 'The PDF could not be made just now. Please try again.')
    } catch (err) { setPdfError(err?.message || 'The PDF could not be made just now. Please try again.') }
    finally { setPdfBusy(false) }
  }

  const opened = list.find(i => i.id === openId)
  const title = openId ? (email?.subject || opened?.subject || 'Email') : 'Emails sent from this step'
  const footer = (
    <>
      {pdfError && <span style={{ ...errorLine, alignSelf: 'center', marginRight: 'auto' }}>{pdfError}</span>}
      {openId && list.length > 1 && <button type="button" onClick={() => { setOpenId(null); setEmail(null) }} style={{ ...btnSecondary, marginRight: pdfError ? 0 : 'auto' }}>Back to the list</button>}
      <button type="button" onClick={onClose} style={btnSecondary}>Close</button>
      {openId && <button type="button" onClick={downloadPdf} disabled={!email || pdfBusy} style={btnState(btnPrimary, !email || pdfBusy)}>{pdfBusy ? 'Preparing…' : 'Download PDF'}</button>}
    </>
  )

  return (
    <Modal title={title} onClose={onClose} width={760} footer={footer}>
      {!openId
        ? <EmailList items={list} onOpen={setOpenId} />
        : error
          ? <div style={errorLine}>{error}</div>
          : email ? <EmailDetail email={email} /> : <DetailSkeleton />}
    </Modal>
  )
}
