import { callApi, getSession } from '../../lib/api'
import { mentionEmails } from './MentionTextarea'

// The `api` NoteThreads needs, for client notes (client_notes): the team's
// actions, or the member's twins in `memberMode`. `place` is where a new
// thread is filed ({ phase_name, tab_name, program_name, ...scope });
// `inPlace(note)` picks this place's notes out of a full load (Show deleted).
// A reply needs only its first note: the server files it beside it.
export function clientNoteApi({ clientId, place, inPlace = () => true, memberMode = false }) {
  const name = () => getSession()?.name || 'Admin'
  return {
    add: async ({ text, kind, visibility, picked }) => memberMode
      ? (await callApi('member_client_note_add', { client_id: clientId, ...place, note_text: text })).note
      : withMentions((await callApi('add_client_note', { client_id: clientId, ...place, note_text: text, created_by: name(), visibility, note_kind: kind, mentions: mentionEmails(text, picked) })).note, text, picked),
    reply: async (starter, { text, picked }) => memberMode
      ? (await callApi('member_client_note_add', { client_id: clientId, note_text: text, parent_note_id: starter.id })).note
      : withMentions((await callApi('add_client_note', { client_id: clientId, note_text: text, parent_note_id: starter.id, created_by: name(), mentions: mentionEmails(text, picked) })).note, text, picked),
    update: async (note, { text, kind, visibility, picked }) => memberMode
      ? (await callApi('member_client_note_update', { note_id: note.id, note_text: text })).note
      : withMentions((await callApi('update_client_note', { note_id: note.id, note_text: text, note_kind: kind, visibility, mentions: mentionEmails(text, picked) })).note, text, picked),
    remove: async (note) => { await callApi(memberMode ? 'member_client_note_delete' : 'delete_client_note', { note_id: note.id }) },
    loadDeleted: memberMode ? undefined : async () => ((await callApi('load_client_notes', { client_id: clientId, include_deleted: true })).notes || []).filter(inPlace),
  }
}

// The saved row comes back without its mentions; put the ones sent on it so the
// highlight shows straight away (the next load reads them from the database).
export function withMentions(note, text, picked) {
  const emails = new Set(mentionEmails(text, picked))
  const client_note_mentions = (picked || []).filter(p => emails.has(p.email)).map(p => ({ recipient_email: p.email, recipient_name: p.name, recipient_type: p.type }))
  return { ...note, client_note_mentions }
}

// The list changes the three callbacks make to a caller's full notes array.
export const notesAfterAdd = (notes, note) => [note, ...(notes || [])]
export const notesAfterUpdate = (notes, note) => (notes || []).map(n => n.id === note.id ? { ...n, ...note } : n)
export const notesAfterRemove = (notes, note) => (notes || []).filter(n => n.id !== note.id && n.parent_note_id !== note.id)
