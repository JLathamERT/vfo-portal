import PortalHeader from './PortalHeader'
import CollapsibleNavBar from './CollapsibleNavBar'
import { TopTab, SPECIALIST_TABS } from './topBarTabs'
import AdminNavBar from '../admin/AdminNavBar'
import MemberNavBar, { memberNavSnapshot } from '../member/MemberNavBar'
import PlannerNavBar from '../tax-planner/PlannerNavBar'
import { getSession } from '../../lib/api'

// The top bar drawn while a portal page's code is still downloading (App.jsx
// RouteFallback, Jake 2026-12-09: the bar never goes blank). The same bar the page
// is about to draw, from what the browser already holds: the session (initials,
// the admin's tabs), the tab last open (sessionStorage), the member's last-seen
// snapshot. It asks the server nothing new (the bell shows no count), and a click
// does nothing: the real bar replaces it in the same place a moment later.
const noop = () => {}
const stored = key => { try { return sessionStorage.getItem(key) || null } catch { return null } }

export default function PortalShellHeader({ path }) {
  const session = getSession()
  const role = session?.role
  const name = session ? (session.name || session.email || '') : ''
  let nav = null
  let showBell = true
  if (/^\/admin(\/|$)/.test(path) && role === 'admin') {
    nav = <AdminNavBar session={session} activeTab={stored('adminActiveTab')} onSelect={noop} />
  } else if (/^\/member(\/|$)/.test(path) && role === 'member') {
    const m = memberNavSnapshot(session)
    nav = <MemberNavBar activeTab={stored('memberActiveTab')} onSelect={noop} programs={m.programs} websiteEnabled={m.websiteEnabled} tier1={m.tier1} eventsEnabled={m.eventsEnabled} />
  } else if (/^\/tax-planner(\/|$)/.test(path) && role === 'tax_planner') {
    // The planner's member view draws no tab bar.
    if (!/^\/tax-planner\/member\//.test(path)) nav = <PlannerNavBar activeTab={stored('taxPlannerActiveTab')} onSelect={noop} />
  } else if (/^\/specialist(\/|$)/.test(path) && role === 'specialist') {
    showBell = false
    nav = (
      <CollapsibleNavBar items={SPECIALIST_TABS.map(([key, label]) => ({ key, label, onSelect: noop }))}>
        {SPECIALIST_TABS.map(([key, label]) => <TopTab key={key} onClick={noop}>{label}</TopTab>)}
      </CollapsibleNavBar>
    )
  } else if (/^\/client(\/|$)/.test(path)) {
    // The client's tabs follow its licence, which only the page loads.
    showBell = false
  } else {
    // No session for this portal: the page sends you to its sign-in.
    showBell = false
  }
  return <PortalHeader name={name} shell showBell={showBell} onTitleClick={noop}>{nav}</PortalHeader>
}
