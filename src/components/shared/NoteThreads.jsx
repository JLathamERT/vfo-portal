import { useEffect, useMemo, useRef, useState } from 'react'
import { getSession } from '../../lib/api'
import { formatDate } from '../../lib/dates'
import Tag from './Tag'
import { isMemberNote } from './NoteVisibility'
import { Initials } from './ProfileKit'
import { MentionTextarea, NoteText, pickedFromNote } from './MentionTextarea'
import { btnPrimary, btnSecondary, BTN_SMALL, btnState } from './buttonStyles'

// Notes as threads (Portal Backlog #85, Jake 2026-12-09), for every notes list:
// client phase notes, the client profile, the 90 Day Plan / program notes and
// the onboarding steps.
//
// - Starting a note: pick its kind (General by default, Process, Key info) and,
//   where members can read notes, who sees it. Send carries a small line saying
//   who will see it, so nobody is surprised.
// - Replying: no picker. A reply takes the thread's kind and visibility (the
//   server copies them from the first note), and its Send button says which.
// - Replies fold under the first note; threads sort by their latest activity.
// - Delete hides a note (a first note hides its thread). An admin can bring
//   deleted notes back into view with Show deleted; nobody else ever gets them.
//
// The caller owns the notes array (starters + replies for this one place) and
// passes `api`, which talks to its own actions:
//   add({ text, kind, visibility, picked })  -> saved note
//   reply(starter, { text, picked })         -> saved reply
//   update(note, { text, kind, visibility, picked }) -> saved note
//   remove(note)                             -> nothing
//   loadDeleted()  (optional, admins)        -> this place's notes, deleted included
// and onAdded / onUpdated / onRemoved to change its state.

export const NOTE_KINDS = [
  { key: 'general', label: 'General' },
  { key: 'process', label: 'Process' },
  { key: 'key_info', label: 'Key info' },
]
const KIND_HINT = { general: 'Anything else', process: 'How the team does things', key_info: 'Numbers, dates, decisions' }
// Every kind has its own tag (Jake 2026-12-09), one per thread.
const KIND_COLORS = { general: '#5b6b8c', process: '#7c5cd6', key_info: '#125ecc' }
export function NoteKindMark({ kind }) {
  const k = NOTE_KINDS.find(x => x.key === (kind || 'general')) || NOTE_KINDS[0]
  return <Tag color={KIND_COLORS[k.key]}>{k.label}</Tag>
}

const latestAt = (thread) => thread.replies.reduce((t, r) => (r.created_at > t ? r.created_at : t), thread.starter.created_at || '')

// Starters with their replies (oldest reply first), newest activity first. A
// reply whose first note is not in the list (deleted and hidden) is dropped
// with it, as the delete meant.
export function buildThreads(notes) {
  const byId = new Map()
  const replies = []
  for (const n of notes || []) {
    if (n.parent_note_id) replies.push(n)
    else byId.set(n.id, { starter: n, replies: [] })
  }
  for (const r of replies) byId.get(r.parent_note_id)?.replies.push(r)
  const threads = [...byId.values()]
  threads.forEach(t => t.replies.sort((a, b) => String(a.created_at).localeCompare(String(b.created_at))))
  return threads.sort((a, b) => String(latestAt(b)).localeCompare(String(latestAt(a))))
}

// The Send button with its small line: who will read what is sent.
export function SendButton({ shared, withVisibility = true, onClick, saving = false, disabled = false, label = 'Send', memberMode = false }) {
  const off = saving || disabled
  const sub = memberMode ? 'The VFO team will see it' : !withVisibility ? null : shared ? 'Member will see' : 'Team only'
  const base = shared && withVisibility && !memberMode
    ? { ...btnPrimary, background: 'linear-gradient(135deg, #1b9254 0%, #23b268 100%)', boxShadow: '0 2px 8px rgba(27,146,84,0.28)' }
    : btnPrimary
  return (
    <button type="button" onClick={onClick} disabled={off}
      style={{ ...btnState({ ...base, ...BTN_SMALL, padding: sub ? '4px 14px 5px' : BTN_SMALL.padding }, off), display: 'inline-flex', flexDirection: 'column', alignItems: 'center', lineHeight: 1.2 }}>
      <span>{saving ? 'Sending...' : label}</span>
      {sub && <span style={{ fontSize: '9.5px', fontWeight: 500, opacity: 0.9 }}>{sub}</span>}
    </button>
  )
}

// A small dropdown (Jake 2026-12-09: little dropdowns, not big buttons).
// `hints` gives each option a tooltip.
function Picker({ options, value, onChange, label, hints = null }) {
  return (
    <select aria-label={label} title={hints ? hints[value] : label} value={value} onChange={e => onChange(e.target.value)} style={SELECT}>
      {options.map(o => <option key={o.key} value={o.key}>{o.label}</option>)}
    </select>
  )
}

const VIS_OPTIONS = [{ key: 'internal', label: 'Team only' }, { key: 'shared', label: 'Member can see' }]

// The box that starts a thread. `mentionTab` (a client note's tab) turns on
// @tagging; without it the box is a plain textarea.
export function NoteComposer({ api, onAdded, withVisibility, withKinds = true, mentionTab = null, memberMode = false, placeholder, onCancel = null, autoFocus = false }) {
  const [text, setText] = useState('')
  const [kind, setKind] = useState('general')
  const [visibility, setVisibility] = useState('internal')
  const [picked, setPicked] = useState([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function send() {
    if (!text.trim()) return
    setSaving(true); setError('')
    try {
      const note = await api.add({ text: text.trim(), kind, visibility: withVisibility ? visibility : undefined, picked })
      onAdded(note)
      setText(''); setPicked([]); setKind('general'); setVisibility('internal')
      onCancel?.()
    } catch (err) { console.error(err); setError(err.message || 'Your note was not sent. Try again.') }
    finally { setSaving(false) }
  }

  const ph = placeholder || (mentionTab !== null ? 'Start a note... Type @ to tag someone' : 'Start a note...')
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      {mentionTab !== null && !memberMode
        ? <MentionTextarea value={text} onChange={e => setText(e.target.value)} tabName={mentionTab} picked={picked} onPickedChange={setPicked} placeholder={ph} rows={2} style={BOX} autoFocus={autoFocus} />
        : <textarea value={text} onChange={e => setText(e.target.value)} placeholder={ph} rows={2} maxLength={5000} style={BOX} autoFocus={autoFocus} />}
      <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
        {withKinds && <Picker label="Kind" options={NOTE_KINDS} hints={KIND_HINT} value={kind} onChange={setKind} />}
        {withVisibility && !memberMode && <Picker label="Who sees it" options={VIS_OPTIONS} value={visibility} onChange={setVisibility} />}
        <SendButton shared={visibility === 'shared'} withVisibility={withVisibility} memberMode={memberMode} onClick={send} saving={saving} disabled={!text.trim()} />
        {onCancel && <button type="button" onClick={onCancel} style={{ ...btnSecondary, ...BTN_SMALL }}>Cancel</button>}
      </div>
      {error && <div style={{ fontSize: '12px', color: '#e74c3c' }}>{error}</div>}
    </div>
  )
}

// The thread list. `rowPlace(note)` is where a note was written (the profile's
// program / tab / phase), shown in its ... menu. `onOpen(note)` (the profile)
// adds Open in ... to that menu, taking the person to where a note lives; `canOpen(note)` says which can. `focusNoteId` opens the thread
// holding that note (a tag bell's link). `mentionTab` is a tab name, or a
// function of the first note (the profile lists every tab's notes).
export function NoteThreads({
  notes, api, onAdded, onUpdated, onRemoved,
  withVisibility = false, withKinds = true, mentionTab = null, memberMode = false,
  canEdit = () => true, canDelete = () => true, canReply = () => true,
  rowPlace = null, emptyText = 'No notes yet', focusNoteId = null, onOpen = null, canOpen = null,
}) {
  const isAdmin = getSession()?.role === 'admin'
  const tabFor = (n) => typeof mentionTab === 'function' ? mentionTab(n) : mentionTab
  const [open, setOpen] = useState(() => new Set())
  const [replyTo, setReplyTo] = useState(null)
  const [editingId, setEditingId] = useState(null)
  const [filter, setFilter] = useState('all')
  const [showDeleted, setShowDeleted] = useState(false)
  const [deleted, setDeleted] = useState([])
  const [error, setError] = useState('')

  const shown = useMemo(() => {
    const live = (notes || []).filter(n => !n.deleted_at)
    if (!showDeleted) return live
    const ids = new Set(live.map(n => n.id))
    return [...live, ...deleted.filter(n => !ids.has(n.id))]
  }, [notes, showDeleted, deleted])
  const threads = useMemo(() => buildThreads(shown), [shown])
  const focusThread = focusNoteId ? threads.find(t => t.replies.some(r => String(r.id) === String(focusNoteId))) : null
  const isOpen = (t) => open.has(t.starter.id) || focusThread === t || replyTo === t.starter.id
  const kindsPresent = new Set(threads.map(t => t.starter.note_kind || 'general'))
  const showFilter = withKinds && !memberMode && kindsPresent.size > 1
  const visible = filter === 'all' ? threads : threads.filter(t => (t.starter.note_kind || 'general') === filter)

  // Admins only: look up this place's deleted notes whenever the list changes,
  // so Show deleted notes is there only when something was deleted, and turns
  // up the moment a note is (Jake 2026-12-10).
  const canSeeDeleted = isAdmin && !!api.loadDeleted
  const apiRef = useRef(api)
  apiRef.current = api
  const liveKey = (notes || []).filter(n => !n.deleted_at).map(n => n.id).join(',')
  useEffect(() => {
    if (!canSeeDeleted) return
    let gone = false
    apiRef.current.loadDeleted()
      .then(all => { if (!gone) setDeleted((all || []).filter(n => n.deleted_at)) })
      .catch(err => console.error(err))
    return () => { gone = true }
  }, [canSeeDeleted, liveKey])
  const hasDeleted = canSeeDeleted && deleted.length > 0

  async function remove(note, replyCount) {
    const msg = replyCount > 0
      ? `Delete this note and its ${replyCount} ${replyCount === 1 ? 'reply' : 'replies'}?`
      : 'Delete this note?'
    if (!window.confirm(msg)) return
    setError('')
    try {
      await api.remove(note)
      onRemoved(note)
    } catch (err) { console.error(err); setError(err.message || 'The note was not deleted. Try again.') }
  }

  const toggle = (id) => setOpen(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })

  return (
    <div>
      {showFilter && (
        <Segmented value={filter} onChange={setFilter}
          options={[{ key: 'all', label: 'All', count: threads.length }, ...NOTE_KINDS.filter(k => kindsPresent.has(k.key)).map(k => ({ key: k.key, label: k.label, count: threads.filter(t => (t.starter.note_kind || 'general') === k.key).length }))]} />
      )}
      {error && <div style={{ fontSize: '12px', color: '#e74c3c', marginBottom: '8px' }}>{error}</div>}
      {visible.length === 0 && emptyText && <div style={{ fontSize: '12px', color: 'var(--vfo-muted)', padding: '4px 0' }}>{emptyText}</div>}
      {visible.map(t => {
        const s = t.starter
        const liveReplies = t.replies.filter(r => !r.deleted_at)
        const expanded = isOpen(t)
        const shared = s.visibility === 'shared'
        const rowProps = (n, isStarter) => ({
          note: n, isStarter, memberMode, withKinds: isStarter && withKinds, mentionTab: tabFor(s), api,
          withVisibility: isStarter && withVisibility,
          editing: editingId === n.id, onEdit: () => setEditingId(n.id), onCancelEdit: () => setEditingId(null),
          canEdit: canEdit(n), canDelete: canDelete(n), place: rowPlace ? rowPlace(n) : null,
          onOpen: onOpen && (!canOpen || canOpen(n)) ? () => onOpen(n) : null,
          onSaved: (x) => { onUpdated(x); setEditingId(null) },
          onDelete: () => remove(n, isStarter ? liveReplies.length : 0),
        })
        return (
          <div key={s.id} style={{ ...CARD, ...(s.deleted_at ? GONE : {}) }}>
            <NoteRow {...rowProps(s, true)} lockedVisibility={liveReplies.length > 0} />
            {!s.deleted_at && (t.replies.length > 0 || canReply(s)) && (
              <div style={{ display: 'flex', gap: '14px', alignItems: 'center', marginLeft: '38px', marginTop: '6px' }}>
                {t.replies.length > 0 && (
                  <button type="button" onClick={() => toggle(s.id)} style={{ ...LINK, display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '12px' }}>
                    <Chevron open={expanded} />
                    {expanded ? 'Hide replies' : `${t.replies.length} ${t.replies.length === 1 ? 'reply' : 'replies'}`}
                  </button>
                )}
                {canReply(s) && <button type="button" onClick={() => { setReplyTo(s.id); setOpen(o => new Set(o).add(s.id)) }} style={{ ...LINK, color: 'var(--vfo-muted)', fontSize: '12px' }}>Reply</button>}
              </div>
            )}
            {expanded && (t.replies.length > 0 || replyTo === s.id) && (
              <div style={{ marginLeft: '38px', marginTop: '8px', display: 'grid', gap: '10px' }}>
                {t.replies.map(r => (
                  <div key={r.id} style={r.deleted_at && !s.deleted_at ? GONE : null}><NoteRow {...rowProps(r, false)} /></div>
                ))}
                {replyTo === s.id && (
                  <ReplyBox starter={s} api={api} shared={shared} withVisibility={withVisibility} memberMode={memberMode} mentionTab={tabFor(s)}
                    onSent={(n) => { onAdded(n); setReplyTo(null) }} onCancel={() => setReplyTo(null)} />
                )}
              </div>
            )}
          </div>
        )
      })}
      {/* Tucked under the last note, small and faint (Jake 2026-12-09). */}
      {hasDeleted && (
        <button type="button" onClick={() => setShowDeleted(v => !v)} style={{ ...LINK, display: 'block', padding: '2px 0', marginTop: '6px', color: 'var(--vfo-faint)', fontWeight: 500, fontSize: '10.5px' }}>
          {showDeleted ? 'Hide deleted notes' : 'Show deleted notes'}
        </button>
      )}
    </div>
  )
}

function ReplyBox({ starter, api, shared, withVisibility, memberMode, mentionTab, onSent, onCancel }) {
  const [text, setText] = useState('')
  const [picked, setPicked] = useState([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  async function send() {
    if (!text.trim()) return
    setSaving(true); setError('')
    try { onSent(await api.reply(starter, { text: text.trim(), picked })) }
    catch (err) { console.error(err); setError(err.message || 'Your reply was not sent. Try again.') }
    finally { setSaving(false) }
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', margin: '6px 0' }}>
      {mentionTab !== null && !memberMode
        ? <MentionTextarea value={text} onChange={e => setText(e.target.value)} tabName={mentionTab} picked={picked} onPickedChange={setPicked} placeholder="Reply... Type @ to tag someone" rows={2} style={BOX} autoFocus />
        : <textarea value={text} onChange={e => setText(e.target.value)} placeholder="Reply..." rows={2} maxLength={5000} style={BOX} autoFocus />}
      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
        <SendButton shared={shared} withVisibility={withVisibility} memberMode={memberMode} onClick={send} saving={saving} disabled={!text.trim()} label="Send reply" />
        <button type="button" onClick={onCancel} style={{ ...btnSecondary, ...BTN_SMALL }}>Cancel</button>
      </div>
      {error && <div style={{ fontSize: '12px', color: '#e74c3c' }}>{error}</div>}
    </div>
  )
}

// One comment: who and when on top, the text, and a small ... menu holding
// Edit, Delete and where the note was written (Jake 2026-12-09: like comment
// threads usually work). A first note also shows its kind and who sees it.
function NoteRow({ note, isStarter = false, memberMode, withVisibility, withKinds, mentionTab, editing, onEdit, onCancelEdit, canEdit, canDelete, lockedVisibility = false, api, onSaved, onDelete, place = null, onOpen = null }) {
  const gone = !!note.deleted_at
  const size = isStarter ? 28 : 22
  const menu = gone ? [] : [canEdit && { label: 'Edit', onClick: onEdit }, canDelete && { label: 'Delete', onClick: onDelete, danger: true }].filter(Boolean)
  return (
    <div data-note-id={note.id} style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
      <Initials name={note.created_by} size={size} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', minHeight: size }}>
          <span style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--vfo-ink)' }}>{note.created_by}</span>
          {isMemberNote(note) && <span style={{ fontSize: '11px', color: 'var(--vfo-muted)' }}>Member</span>}
          <span style={{ fontSize: '11px', color: 'var(--vfo-faint)' }}>{formatDate(note.created_at)}</span>
          <span style={{ flex: 1 }} />
          {withKinds && !memberMode && <NoteKindMark kind={note.note_kind} />}
          {withVisibility && !memberMode && <SeenBy shared={note.visibility === 'shared'} />}
          {(menu.length > 0 || place) && <MoreMenu items={menu} place={place} onOpen={gone ? null : onOpen} />}
        </div>
        {editing ? (
          <div style={{ marginTop: '6px' }}>
            <EditBox note={note} isStarter={isStarter} api={api} withVisibility={withVisibility} withKinds={withKinds} mentionTab={mentionTab} memberMode={memberMode} lockedVisibility={lockedVisibility} onSaved={onSaved} onCancel={onCancelEdit} />
          </div>
        ) : (
          <div style={{ fontSize: '13px', color: 'var(--vfo-ink)', lineHeight: '1.5', marginTop: '2px', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{memberMode ? note.note_text : <NoteText note={note} />}</div>
        )}
        {gone && <div style={{ fontSize: '11px', color: '#e74c3c', marginTop: '4px' }}>Deleted by {note.deleted_by || 'someone'} · {formatDate(note.deleted_at)}</div>}
      </div>
    </div>
  )
}

// Who sees a thread, as words with a small icon, not a tag.
function SeenBy({ shared }) {
  const color = shared ? '#0d9488' : 'var(--vfo-muted)'
  return (
    <span title={shared ? 'The member can see this thread' : 'Only the team can see this thread'} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11px', fontWeight: 600, color }}>
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {shared
          ? <><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z" /><circle cx="12" cy="12" r="3" /></>
          : <><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>}
      </svg>
      {shared ? 'Member can see' : 'Team only'}
    </span>
  )
}

function Chevron({ open }) {
  return (
    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }}>
      <path d="M6 9l6 6 6-6" />
    </svg>
  )
}

// The kind filter: one slim segmented control (Jake 2026-12-09: sleeker than
// a row of tab buttons). The chosen segment is a white chip on a grey track.
function Segmented({ options, value, onChange }) {
  return (
    <div role="group" aria-label="Filter notes" style={{ display: 'inline-flex', gap: '2px', padding: '2px', borderRadius: '8px', background: 'var(--vfo-tint)', border: '1px solid var(--vfo-border-soft)', marginBottom: '10px' }}>
      {options.map(o => {
        const on = o.key === value
        return (
          <button key={o.key} type="button" aria-pressed={on} onClick={() => onChange(o.key)}
            style={{ border: 'none', borderRadius: '6px', padding: '3px 10px', fontSize: '11.5px', fontWeight: on ? 600 : 500, fontFamily: 'Inter, sans-serif', cursor: 'pointer', background: on ? 'var(--vfo-card)' : 'transparent', color: on ? 'var(--vfo-ink)' : 'var(--vfo-muted)', boxShadow: on ? '0 1px 3px rgba(0,41,115,0.12)' : 'none' }}>
            {o.label} <span style={{ color: 'var(--vfo-faint)', fontWeight: 500 }}>{o.count}</span>
          </button>
        )
      })}
    </div>
  )
}

// The small ... menu: where the note was written, then its actions.
function MoreMenu({ items, place, onOpen = null }) {
  const [open, setOpen] = useState(false)
  return (
    <span style={{ position: 'relative', display: 'inline-flex' }}>
      <button type="button" aria-label="More" onClick={() => setOpen(o => !o)}
        style={{ border: 'none', background: open ? 'var(--vfo-tint)' : 'transparent', borderRadius: '6px', width: '24px', height: '22px', cursor: 'pointer', color: 'var(--vfo-muted)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg>
      </button>
      {open && (
        <>
          <div onClick={() => setOpen(false)} style={{ position: 'fixed', inset: 0, zIndex: 40 }} />
          <div style={{ position: 'absolute', top: '24px', right: 0, zIndex: 41, minWidth: '180px', maxWidth: '280px', background: 'var(--vfo-card)', border: '1px solid var(--vfo-border-soft)', borderRadius: '10px', boxShadow: '0 8px 24px rgba(0,41,115,0.14)', padding: '4px' }}>
            {place && !onOpen && <div style={{ padding: '6px 10px', fontSize: '11px', color: 'var(--vfo-muted)', lineHeight: 1.4, borderBottom: items.length ? '1px solid var(--vfo-border-soft)' : 'none' }}>Written on {place}</div>}
            {onOpen && (
              <button type="button" onClick={() => { setOpen(false); onOpen() }}
                style={{ display: 'block', width: '100%', textAlign: 'left', padding: '7px 10px', border: 'none', borderBottom: items.length ? '1px solid var(--vfo-border-soft)' : 'none', background: 'transparent', cursor: 'pointer', fontSize: '12px', fontFamily: 'Inter, sans-serif', color: 'var(--vfo-accent-text, #125ecc)', lineHeight: 1.4 }}>
                Open in {place || 'its tab'}
              </button>
            )}
            {items.map(it => (
              <button key={it.label} type="button" onClick={() => { setOpen(false); it.onClick() }}
                style={{ display: 'block', width: '100%', textAlign: 'left', padding: '7px 10px', border: 'none', background: 'transparent', borderRadius: '6px', cursor: 'pointer', fontSize: '12.5px', fontFamily: 'Inter, sans-serif', color: it.danger ? '#e74c3c' : 'var(--vfo-ink)' }}>
                {it.label}
              </button>
            ))}
          </div>
        </>
      )}
    </span>
  )
}

function EditBox({ note, isStarter, api, withVisibility, withKinds, mentionTab, memberMode, lockedVisibility, onSaved, onCancel }) {
  const [text, setText] = useState(note.note_text || '')
  const [kind, setKind] = useState(note.note_kind || 'general')
  const [visibility, setVisibility] = useState(note.visibility || 'internal')
  const [picked, setPicked] = useState(() => pickedFromNote(note))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const pickKind = isStarter && withKinds && !memberMode
  const pickVis = isStarter && withVisibility && !memberMode && !lockedVisibility
  async function save() {
    if (!text.trim()) return
    setSaving(true); setError('')
    try {
      onSaved(await api.update(note, { text: text.trim(), kind: pickKind ? kind : undefined, visibility: pickVis ? visibility : undefined, picked }))
    } catch (err) { console.error(err); setError(err.message || 'Your change was not saved. Try again.') }
    finally { setSaving(false) }
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      {mentionTab !== null && !memberMode
        ? <MentionTextarea value={text} onChange={e => setText(e.target.value)} tabName={mentionTab} picked={picked} onPickedChange={setPicked} rows={2} style={EDIT_BOX} />
        : <textarea value={text} onChange={e => setText(e.target.value)} rows={2} maxLength={5000} style={EDIT_BOX} />}
      {(pickKind || pickVis) && (
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
          {pickKind && <Picker label="Kind" options={NOTE_KINDS} hints={KIND_HINT} value={kind} onChange={setKind} />}
          {pickVis && <Picker label="Who sees it" options={VIS_OPTIONS} value={visibility} onChange={setVisibility} />}
        </div>
      )}
      {isStarter && withVisibility && !memberMode && lockedVisibility && (
        <span style={{ fontSize: '10.5px', color: 'var(--vfo-faint)' }}>This thread has replies, so who sees it stays {note.visibility === 'shared' ? 'the member and the team' : 'the team only'}.</span>
      )}
      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
        <button type="button" onClick={save} disabled={saving || !text.trim()} style={btnState({ ...btnPrimary, ...BTN_SMALL }, saving || !text.trim())}>{saving ? 'Saving...' : 'Save'}</button>
        <button type="button" onClick={onCancel} style={{ ...btnSecondary, ...BTN_SMALL }}>Cancel</button>
      </div>
      {error && <div style={{ fontSize: '12px', color: '#e74c3c' }}>{error}</div>}
    </div>
  )
}

const SELECT = { padding: '3px 6px', borderRadius: '6px', border: '1px solid var(--vfo-border-strong)', background: 'var(--vfo-input)', color: 'var(--vfo-ink)', fontSize: '11.5px', fontFamily: 'Inter, sans-serif', cursor: 'pointer', height: '26px' }
const CARD = { padding: '12px 14px', marginBottom: '10px', borderRadius: '12px', border: '1px solid var(--vfo-border-soft)', background: 'var(--vfo-card)' }
// A deleted note is just faded, with its "Deleted by" line (no box: Jake 2026-12-10).
const GONE = { opacity: 0.6 }
const LINK = { padding: '2px 4px', borderRadius: '4px', border: 'none', background: 'transparent', color: '#0095ff', fontWeight: 600, fontSize: '11px', cursor: 'pointer', fontFamily: 'Inter, sans-serif' }
const BOX = { padding: '8px 12px', borderRadius: '8px', border: '1px solid var(--vfo-border-strong)', background: 'var(--vfo-input)', color: 'var(--vfo-ink)', fontSize: '13px', fontFamily: 'Inter, sans-serif', resize: 'vertical' }
const EDIT_BOX = { ...BOX, border: '1px solid rgba(0,149,255,0.4)' }
