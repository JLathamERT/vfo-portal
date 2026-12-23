import { useState } from 'react'
import { PageHeading } from '../shared/ProfileKit'
import SubTabs from '../shared/SubTabs'
import EmailHistory from '../shared/EmailHistory'
import { LIST_PAGE_MAX_WIDTH } from '../shared/ListTable'

// More ▾ Sent Emails (Email history, 2026-12-23, Portal Backlog #56): every email the
// portal saved, for the team. All; No match (nobody on To or Cc is a member or
// client, so only the team can ever see it); Drafts (waiting in the mailbox, or
// deleted there without being sent). A Section page: heading, pills, the list.

const TABS = [
  { key: 'all', label: 'All' },
  { key: 'no_match', label: 'No match' },
  { key: 'drafts', label: 'Drafts' },
]
const KEY = 'sentEmailsTab'

export default function SentEmailsPage() {
  const [tab, setTab] = useState(() => {
    try { const t = sessionStorage.getItem(KEY); return TABS.some(x => x.key === t) ? t : 'all' } catch { return 'all' }
  })
  function choose(t) {
    setTab(t)
    try { sessionStorage.setItem(KEY, t) } catch { /* private mode */ }
  }
  const label = TABS.find(t => t.key === tab)?.label
  return (
    <div style={{ padding: 'var(--vfo-gutter, 24px)', maxWidth: LIST_PAGE_MAX_WIDTH, margin: '0 auto', boxSizing: 'border-box', minWidth: 0 }}>
      <PageHeading eyebrow="More" title="Sent Emails" />
      <SubTabs tabs={TABS} active={tab} onChange={choose} />
      <EmailHistory key={tab} scope="all" tab={tab} title={tab === 'all' ? 'All emails' : label} />
    </div>
  )
}
