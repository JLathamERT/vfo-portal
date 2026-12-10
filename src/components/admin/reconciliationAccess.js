// Who may open a "VFO Reconciliation (Free)" member's profile in the admin
// portal. These are the free reconciliation records (the house accounts and the
// "-NRA" / "-NRB" rows); most admins have no reason to open them.
//
// The rule, in one place:
//   - the SuperAdmin opens every one;
//   - an admin on RECONCILIATION_ADMINS opens every one;
//   - any admin opens a member on RECONCILIATION_OPEN_MEMBERS;
//   - every other admin is refused ("Access Denied for this member type").
// Every other member type opens for every admin.
//
// To let another ADMIN in, add their sign-in email to RECONCILIATION_ADMINS.
// To open one MEMBER to every admin, add its member number to
// RECONCILIATION_OPEN_MEMBERS. Never use one list for the other's job.
//
// It covers every way into a profile: a list row click, the profile name links,
// the Member Overview, a ?member= link and a page reload (MembersPanel and
// AdminPortal.openMemberProfile both ask canOpenMember).
// Website only: the backend does not check this (GOTCHAS #245b).
import { getSession } from '../../lib/api'

export const RECONCILIATION_TYPE = 'VFO Reconciliation (Free)'

// Admins (besides the SuperAdmin) who open every reconciliation member.
export const RECONCILIATION_ADMINS = [
  'platham@elitert.com', // Paul Latham
]

// Reconciliation members every admin may open.
export const RECONCILIATION_OPEN_MEMBERS = [
  '00000', // VFO Services' own record: Marketing edits its website plugin
  '11111', // ERT's own house account
]

export function canOpenMember(m, session = getSession()) {
  if (!m || m.member_type !== RECONCILIATION_TYPE) return true
  if (session?.is_superadmin) return true
  if (RECONCILIATION_ADMINS.includes((session?.email || '').toLowerCase())) return true
  return RECONCILIATION_OPEN_MEMBERS.includes(String(m.plugin_member_number))
}
