import AccountingCombinedPanel from '../AccountingCombinedPanel'
import ProfitLossPanel from './ProfitLossPanel'

// More > Company Accounts (2026-12-17, Portal Backlog #95): the accountant's summary of
// both companies. Gated on its own tick (adminTabs.js company_accounts), not on
// Accounting. The Balance Sheet will be its second pill.
const TABS = [
  { key: 'profit_loss', label: 'Profit & Loss', render: () => <ProfitLossPanel /> },
]

export default function CompanyAccountsPage() {
  return <AccountingCombinedPanel breadcrumb="Accounting · Both companies" title="Company Accounts" tabs={TABS} maxWidth="1100px" />
}
