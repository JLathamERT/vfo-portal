// Phase notes on the MSM training track (Issue #661 part 5): the member's own
// program notes (member_program_notes) with a phase_name. The program's Notes tab
// still lists every note; a phase's Notes button shows that phase's. A member
// loading these gets only the notes an admin shared (the backend filters).
import { useEffect, useState } from 'react'
import { callApi, getSession } from '../../lib/api'

export function useProgramPhaseNotes(memberNumber, programName) {
  const [notes, setNotes] = useState([])
  useEffect(() => {
    if (!memberNumber || !programName) return
    let live = true
    callApi('load_member_program_notes', { member_number: memberNumber, program_name: programName })
      .then(d => { if (live) setNotes((d.notes || []).filter(n => n.phase_name)) })
      .catch(err => console.error(err))
    return () => { live = false }
  }, [memberNumber, programName])

  function forPhase(phaseName) {
    const list = notes.filter(n => n.phase_name === phaseName)
    return {
      count: list.length,
      notes: list,
      onNotesChange: (next) => setNotes(all => [...next, ...all.filter(n => n.phase_name !== phaseName)]),
      // The NoteThreads api (Portal Backlog #85): kinds, replies, kept deletes.
      api: programNoteApi(memberNumber, programName, { phase_name: phaseName }, n => n.phase_name === phaseName),
    }
  }
  return forPhase
}

// The NoteThreads api for program notes (member_program_notes), shared by the
// phase panels above and the program's Notes tab. `place` is where a new
// thread is filed ({ phase_name } or nothing for the whole program).
export function programNoteApi(memberNumber, programName, place = {}, inPlace = () => true) {
  const base = { member_number: memberNumber, program_name: programName }
  return {
    add: async ({ text, kind, visibility }) => (await callApi('add_member_program_note', { ...base, ...place, note_text: text, created_by: getSession()?.name || 'Admin', visibility, note_kind: kind })).note,
    reply: async (starter, { text }) => (await callApi('add_member_program_note', { ...base, note_text: text, created_by: getSession()?.name || 'Admin', parent_note_id: starter.id })).note,
    update: async (note, { text, kind, visibility }) => (await callApi('update_member_program_note', { note_id: note.id, note_text: text, visibility, note_kind: kind })).note,
    remove: async (note) => { await callApi('delete_member_program_note', { note_id: note.id }) },
    loadDeleted: async () => ((await callApi('load_member_program_notes', { ...base, include_deleted: true })).notes || []).filter(inPlace),
  }
}
