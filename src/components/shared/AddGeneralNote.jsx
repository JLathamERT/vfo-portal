import { useState } from 'react'
import { NoteComposer } from './NoteThreads'
import { clientNoteApi } from './clientNoteApi'
import { btnPrimary } from './buttonStyles'

// The profile's "+ Add Note": starts a General Note thread (Portal Backlog #85:
// a kind, who sees it, and Send). `memberMode` (the member's Profile tab, Jake
// 2026-11-12): the note always goes to the team (member_client_note_add signs
// it with the member's name and saves it shared), so there is no picker.
// `stacked` (a phone): the open box drops onto its own full-width row under
// the card title. The card title row must allow wrapping for this.
function AddGeneralNote({ clientId, notes, onNotesChange, programName, memberMode = false, stacked = false }) {
  const [open, setOpen] = useState(false)
  if (!open) return <button onClick={() => setOpen(true)} style={btnPrimary}>+ Add Note</button>

  const api = clientNoteApi({ clientId, memberMode, place: { phase_name: 'General', tab_name: 'General Note', program_name: programName || null } })
  // The box sits in a card title (upper-case, letter-spaced); its own lines read as body text.
  return (
    <div style={{ flex: 1, minWidth: 0, textTransform: 'none', letterSpacing: 0, fontWeight: 400, ...(stacked ? { flexBasis: '100%', marginTop: '10px' } : { marginLeft: '16px' }) }}>
      <NoteComposer api={api} autoFocus memberMode={memberMode} withVisibility={!memberMode} withKinds={!memberMode} mentionTab={memberMode ? null : 'General Note'}
        placeholder={memberMode ? 'Add a note for the VFO team...' : undefined}
        onAdded={(n) => onNotesChange([n, ...(notes || [])])} onCancel={() => setOpen(false)} />
    </div>
  )
}

export default AddGeneralNote
