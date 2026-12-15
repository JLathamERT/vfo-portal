// How a client that belongs to someone else is labelled in the member portal: a
// plain Client Mirroring one, or one seen through the lead / corporate member link
// (Portal Backlog #100, 2026-12-15). kind = 'corporate' | 'lead' | anything else.
export function sharedClientLabel(kind, ownerName) {
  const name = ownerName || 'another member'
  if (kind === 'corporate') return `Corporate member: ${name}`
  if (kind === 'lead') return `Lead member: ${name}`
  return `Mirrored from ${name}`
}
