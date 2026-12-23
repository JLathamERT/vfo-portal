import SubTabs from '../shared/SubTabs'
import { PageHeading } from '../shared/ProfileKit'

// Automation & Config in three entries (Jake, 2026-12-23: the list of thirteen ran off
// the bottom of the screen): the pipeline trackers behind one set of sub-tabs, Growth
// Credits on its own, and the email and notification settings behind another. Each
// sub-tab is still its own section key (adminAutomationSection), so a remembered or
// linked section opens on its own pill.
export const AUTOMATION_GROUPS = [
  {
    key: 'pipelines', label: 'Pipelines', maxWidth: '1500px',
    tabs: [
      { key: 'map1_pipeline', label: 'Holistic - MAP 1' },
      { key: 'tax_pipeline', label: 'Holistic - Tax Priorities' },
      { key: 'pip_pipeline', label: 'Holistic - PIP Meetings' },
      { key: 'standalone_tax_pipeline', label: 'Tax Planning' },
      { key: 'advisor_pipeline', label: 'Advisor Onboarding' },
      { key: 'accountant_pipeline', label: 'Accountant Onboarding' },
      { key: 'pft_pipeline', label: 'Partnership Fast Track' },
      { key: 'specialist_pipeline', label: 'Specialist Onboarding' },
      { key: 'specialist_revenue_pipeline', label: 'VFO Specialist Revenue' },
    ],
  },
  { key: 'growth_credits', label: 'Growth Credits', tabs: [{ key: 'growth_credits', label: 'Growth Credits' }] },
  {
    key: 'emails', label: 'Emails & Notifications', maxWidth: '1200px',
    tabs: [
      { key: 'email_templates', label: 'Email Templates' },
      { key: 'notification_editor', label: 'Notification Editor' },
      { key: 'team_notification_emails', label: 'Team Notification Emails' },
      // Emails every active client at once, so superadmins only (2026-12-23).
      { key: 'client_announcements', label: 'Client Announcements', superadmin: true },
    ],
  },
]

function tabsFor(group, session) {
  return group.tabs.filter(t => !t.superadmin || session?.is_superadmin)
}

/** The Automation & Config menu: one entry per group, opening its first sub-tab. */
export function automationMenuOptions() {
  return AUTOMATION_GROUPS.map(g => ({ key: g.tabs[0].key, label: g.label }))
}

/**
 * The heading and sub-tabs over a grouped section's page. The page under it keeps its
 * own 24px frame at the same width, so the two line up; a group of one draws nothing.
 */
export function AutomationGroupHeader({ section, session, onSelect }) {
  const group = AUTOMATION_GROUPS.find(g => g.tabs.some(t => t.key === section))
  if (!group || group.tabs.length < 2) return null
  return (
    <div style={{ padding: '24px 24px 0', maxWidth: group.maxWidth, margin: '0 auto', fontFamily: 'Inter, sans-serif' }}>
      <PageHeading eyebrow="Automation & Config" title={group.label} />
      <SubTabs tabs={tabsFor(group, session)} active={section} onChange={onSelect} style={{ marginBottom: 0 }} />
    </div>
  )
}
