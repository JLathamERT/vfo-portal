import AccountingCombinedPanel from '../AccountingCombinedPanel'
import ProfitLossPanel from './ProfitLossPanel'
import ManagementChargePanel from './ManagementChargePanel'

// More > Company Accounts (2026-12-17, Portal Backlog #95): the accountant's summary of
// both companies. Gated on its own tick (adminTabs.js company_accounts), not on
// Accounting. Management Charge (2026-12-18) is the VFOS Management Charge to ERT. Money
// made outside the portal is added on the P&L itself, with each section's Add button. The
// Balance Sheet will be a later pill.
const TABS = [
  { key: 'profit_loss', label: 'Profit & Loss', render: () => <ProfitLossPanel /> },
  { key: 'management_charge', label: 'Management Charge', render: () => <ManagementChargePanel /> },
]

export default function CompanyAccountsPage() {
  return <AccountingCombinedPanel breadcrumb="Accounting · Both companies" title="Company Accounts" tabs={TABS} maxWidth="1100px" />
}
