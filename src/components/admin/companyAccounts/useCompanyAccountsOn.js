import { useEffect, useState } from 'react'
import { callApi } from '../../../lib/api'
import { canSeeAdminTab } from '../adminTabs'

// Whether the menu offers Company Accounts: the admin is ticked for it AND the Feature
// Switch is on. The last answer is kept for the session, so the item does not blink in on
// every page. The backend refuses both cases by itself; this only decides what is drawn.
const KEY = 'companyAccountsOn'

export function useCompanyAccountsOn(session) {
  const ticked = canSeeAdminTab(session, 'company_accounts')
  const [on, setOn] = useState(() => { try { return sessionStorage.getItem(KEY) === '1' } catch { return false } })
  useEffect(() => {
    if (!ticked) return undefined
    let live = true
    callApi('company_accounts_status').then(res => {
      if (!live || res?.error) return
      setOn(!!res.enabled)
      try { sessionStorage.setItem(KEY, res.enabled ? '1' : '0') } catch { /* private mode */ }
    }).catch(() => { /* keep the last answer */ })
    return () => { live = false }
  }, [ticked])
  return ticked && on
}
