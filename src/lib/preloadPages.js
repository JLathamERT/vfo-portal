import { useEffect } from 'react'

// The client page is its own chunk, so the first client opened from a portal
// waited for its download behind the loading bar. A portal fetches it in the
// background once it is up (Jake 2026-12-09: the bar never goes blank), a moment
// after its own first loads, so it never competes with them. A failed fetch is
// ignored: the page then loads on the click, as before.
const PAGES = {
  client: () => import('../pages/ClientDetail'),
  plannerMember: () => import('../pages/PlannerMemberView'),
}

export function usePreloadPages(...names) {
  useEffect(() => {
    const t = setTimeout(() => { names.forEach(n => PAGES[n]?.().catch(() => {})) }, 1500)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
}
