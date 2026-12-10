import { useEffect, useRef } from 'react'
import { getSession } from '../../lib/api'
import { isMemberNote } from './NoteVisibility'
import { NoteComposer, NoteThreads } from './NoteThreads'
import { clientNoteApi, notesAfterAdd, notesAfterRemove, notesAfterUpdate } from './clientNoteApi'

export function PhaseNotesButton({ count, isOpen, onClick }) {
  return (
    <button onClick={e => { e.stopPropagation(); onClick() }} style={{ padding: '2px 8px', borderRadius: '4px', border: '1px solid var(--vfo-border-chip)', background: isOpen ? 'rgba(0,149,255,0.15)' : 'var(--vfo-tint)', color: isOpen ? '#0095ff' : 'var(--vfo-muted)', fontSize: '11px', cursor: 'pointer', fontFamily: 'Inter, sans-serif', display: 'flex', alignItems: 'center', gap: '4px', whiteSpace: 'nowrap' }}>
      Notes{count > 0 && <span style={{ background: '#0095ff', color: '#fff', borderRadius: '50%', width: '16px', height: '16px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: '10px', fontWeight: '600' }}>{count}</span>}
    </button>
  )
}

// A note written inside ONE Regular Priority / ONE tax plan carries its id
// (client_notes.priority_track_id / tax_plan_id, 2026-10-02); `scope` is
// { priority_track_id: id } or { tax_plan_id: id }. In scope = that same id, or
// NO id at all (a note from before the change shows everywhere, by decision).
// Counts and panels must both use this, so the badge matches the list.
export function noteInScope(note, scope) {
  if (!scope) return true
  return Object.entries(scope).every(([key, id]) => note[key] == null || String(note[key]) === String(id))
}

// A tag bell links to one note (?note=<id>, 2026-11-13). Once the view's phases
// and the notes are loaded, open what holds that note and scroll to it.
// `resolve(note)` returns the `expanded` keys to open, or null when this view
// does not show the note (another priority, another plan). `phasesKey` is the
// loaded phases array (null while loading): a view that draws a cached copy and
// then re-expands on the fresh load gets the keys applied again, for 5 seconds.
export function useOpenLinkedNote(noteId, notes, phasesKey, resolve, setExpanded) {
  const applied = useRef({ at: 0, key: null })
  useEffect(() => {
    if (!noteId || !phasesKey) return
    const last = applied.current
    if (last.at && (last.key === phasesKey || Date.now() - last.at > 5000)) return
    const note = (notes || []).find(n => n.id === noteId)
    if (!note) return
    const keys = resolve(note)
    if (!keys || !keys.length) return
    const first = !last.at
    applied.current = { at: last.at || Date.now(), key: phasesKey }
    setExpanded(p => { const next = { ...p }; keys.forEach(k => { next[k] = true }); return next })
    if (first) scrollToNote(noteId, 20)
  })
}

// The Profile tab's notes list has nothing to expand: just scroll to the note.
export function useScrollToLinkedNote(noteId, notes) {
  const done = useRef(false)
  useEffect(() => {
    if (done.current || !noteId || !(notes || []).some(n => n.id === noteId)) return
    done.current = true
    scrollToNote(noteId, 20)
  })
}

function scrollToNote(id, tries) {
  const el = document.querySelector(`[data-note-id="${id}"]`)
  if (!el) { if (tries > 0) setTimeout(() => scrollToNote(id, tries - 1), 150); return }
  el.scrollIntoView({ block: 'center', behavior: 'smooth' })
  el.animate?.([{ boxShadow: '0 0 0 2px #0095ff' }, { boxShadow: '0 0 0 2px rgba(0,149,255,0)' }], { duration: 2400, easing: 'ease-out' })
}

// `phaseName` is the phase notes are WRITTEN under. `phaseNames` optionally
// widens what's READ back, for a card that merges several stored phases into
// one thread (the tax track's Tax 5) — new notes still land on `phaseName`, but
// notes filed under the merged-away phase stay visible.
//
// `memberMode` (the member portal, 2026-11-12): the member reads the team's
// shared notes (the only ones the member loader returns) and adds their own,
// which always go to the team (member_client_note_*). They edit / delete only
// notes they wrote. `canAdd` false (a mirrored client, a Tier 1 member) shows the
// thread without the add box; the server refuses those writes anyway. On the
// admin side a member's note carries the Member tag and can be deleted, never
// edited.
// Threads, kinds and kept deletes (Portal Backlog #85): NoteThreads draws the
// list; this panel files a new thread on this phase.
export function PhaseNotesPanel({ clientId, phaseName, phaseNames, tabName, programName, notes, onNotesChange, scope = null, memberMode = false, canAdd = true }) {
  const session = getSession()
  const readPhases = (phaseNames && phaseNames.length) ? phaseNames : [phaseName]
  const inPlace = (n) => readPhases.includes(n.phase_name) && n.tab_name === tabName && noteInScope(n, scope)
  const phaseNotes = (notes || []).filter(inPlace)
  const api = clientNoteApi({ clientId, memberMode, inPlace, place: { phase_name: phaseName, tab_name: tabName, program_name: programName || null, ...(scope || {}) } })

  const ownNote = (note) => isMemberNote(note) && String(note.author_member_number ?? '') === String(session?.member_number ?? '')
  const canEdit = (note) => memberMode ? ownNote(note) : !isMemberNote(note)
  const canDelete = (note) => memberMode ? ownNote(note) : true
  const canReply = (note) => canAdd && (!memberMode || note.visibility === 'shared')

  return (
    <div onClick={e => e.stopPropagation()} style={{ borderTop: '1px solid var(--vfo-border-chip)', padding: '12px 18px', background: 'var(--vfo-tint)' }}>
      {canAdd ? (
        <div style={{ marginBottom: '10px' }}>
          <NoteComposer api={api} onAdded={(n) => onNotesChange(notesAfterAdd(notes, n))} withVisibility={!memberMode} withKinds={!memberMode} mentionTab={memberMode ? null : tabName} memberMode={memberMode} />
        </div>
      ) : (
        <div style={{ fontSize: '11px', color: 'var(--vfo-faint)', marginBottom: '8px' }}>View only. Notes from the client's team are shown below.</div>
      )}
      <NoteThreads notes={phaseNotes} api={api} memberMode={memberMode} withVisibility={!memberMode} withKinds={!memberMode} mentionTab={memberMode ? null : tabName}
        canEdit={canEdit} canDelete={canDelete} canReply={canReply} focusNoteId={linkedNoteId()}
        onAdded={(n) => onNotesChange(notesAfterAdd(notes, n))}
        onUpdated={(n) => onNotesChange(notesAfterUpdate(notes, n))}
        onRemoved={(n) => onNotesChange(notesAfterRemove(notes, n))} />
    </div>
  )
}

// The note a tag bell links to (?note=<id>), so a reply's thread opens.
function linkedNoteId() {
  try { return new URLSearchParams(window.location.search).get('note') } catch { return null }
}

// Phase notes on a tracker with no client (the onboardings, the MSM training
// track; Issue #661 part 5): the same threads as PhaseNotesPanel, without
// @mentions. `api` is the NoteThreads api (useOnboardingNotes /
// useProgramPhaseNotes build it). `withVisibility` (MSM) lets a thread be
// shared with the member; an onboarding is only ever seen by the team.
// `readOnly` shows the threads with no add, reply, edit or delete (the
// member's own MSM view).
export function RecordPhaseNotesPanel({ notes, onNotesChange, api, withVisibility = false, readOnly = false }) {
  const list = notes || []
  return (
    <div onClick={e => e.stopPropagation()} style={{ borderTop: '1px solid var(--vfo-border-chip)', padding: '12px 18px', background: 'var(--vfo-tint)' }}>
      {!readOnly && (
        <div style={{ marginBottom: '10px' }}>
          <NoteComposer api={api} onAdded={(n) => onNotesChange([n, ...list])} withVisibility={withVisibility} />
        </div>
      )}
      <NoteThreads notes={list} api={readOnly ? { ...api, loadDeleted: undefined } : api} withVisibility={withVisibility} withKinds={!readOnly} memberMode={readOnly}
        canEdit={() => !readOnly} canDelete={() => !readOnly} canReply={() => !readOnly}
        onAdded={(n) => onNotesChange([n, ...list])}
        onUpdated={(n) => onNotesChange(list.map(x => x.id === n.id ? { ...x, ...n } : x))}
        onRemoved={(n) => onNotesChange(list.filter(x => x.id !== n.id && x.parent_note_id !== n.id))} />
    </div>
  )
}
