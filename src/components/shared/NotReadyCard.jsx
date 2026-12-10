import { getSession } from '../../lib/api'
import { cardBox } from './ProfileKit'

// "This isn't here yet" (2026-12-10, Jake): the one look for a part of a portal
// that is not turned on, not started or not part of someone's portal - a plain
// white card, a short bold heading and one grey line, centred, with an optional
// button under them. Never a red or orange edge, and never staff wording for a
// member or client: clients and members get everyday words, the team gets the
// one plain instruction it needs (HOUSE_STYLE.md, Empty, loading and error states).
// `page` = the card is the whole page, so it sits in the page's usual width.

export default function NotReadyCard({ title, children, action = null, page = false }) {
  const card = (
    <div style={{ ...cardBox, textAlign: 'center', padding: '36px 24px' }}>
      {title && <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--vfo-heading)', marginBottom: children ? '6px' : 0 }}>{title}</div>}
      {children && <div style={{ fontSize: '13px', color: 'var(--vfo-muted)', lineHeight: 1.55, maxWidth: '520px', margin: '0 auto' }}>{children}</div>}
      {action && <div style={{ marginTop: '16px' }}>{action}</div>}
    </div>
  )
  return page ? <div style={{ maxWidth: '980px', margin: '0 auto', padding: 'var(--vfo-gutter)' }}>{card}</div> : card
}

/** Who is looking, for the wording: 'client', 'member' or 'team' (admins, planners, team members). */
function viewerKind() {
  const role = getSession()?.role
  return role === 'client' ? 'client' : role === 'member' ? 'member' : 'team'
}

// A client's priorities tab before MAP 1 turns it on. `name` is the tab's name;
// the team is told the MAP 1 step by the name it shows there ("Move to Tax
// Priorities", code C26; "Move to Regular Priorities", C25), never by its code.
export function PrioritiesNotStarted({ name }) {
  const who = viewerKind()
  if (who === 'client') {
    return <NotReadyCard title={`Your ${name} hasn't started yet`}>Your progress will show here once your VFO team gets it under way.</NotReadyCard>
  }
  if (who === 'member') {
    return <NotReadyCard title={`${name} hasn't started for this client yet`}>It opens once the VFO team gets it under way.</NotReadyCard>
  }
  return <NotReadyCard title={`${name} isn't turned on for this client`}>Turn it on with the "Move to {name}" step in MAP 1.</NotReadyCard>
}
