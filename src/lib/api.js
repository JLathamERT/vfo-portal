const EDGE_URL = import.meta.env.VITE_API_URL || 'https://ejpsprsmhpufwogbmxjv.supabase.co/functions/v1/vfo-admin-api'
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVqcHNwcnNtaHB1ZndvZ2JteGp2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzIwNDcwNjksImV4cCI6MjA4NzYyMzA2OX0.sdMVsnXePSH8zgstt82O1dhpMxYZq5QivyIrCHMbECU'

const REQUEST_TIMEOUT_MS = 20000
// automation_* WRITE actions chain external services (BoldSign, Gmail, Stripe)
// and can legitimately run past 20s — a premature "failed, try again" invites a
// manual resubmit that double-sends. Reads keep the short timeout (they
// auto-retry safely).
const SLOW_WRITE_TIMEOUT_MS = 60000
// Per-action overrides for the handful of calls that legitimately outrun even the
// slow-write budget above. tax_generate_presentation renders the client ROI deck
// and uploads ~27 MB to Google Drive — 30-60s is the normal case, so a 20s (or
// even 60s) abort would report a failure while the deck is still being written.
// These stay WRITES: isReadAction() does not match them, so a timeout still never
// auto-retries.
const LONG_TIMEOUT_ACTIONS = {
  // SDP ATSG (2026-11-17): renders the agreement PDF, sends it through BoldSign and
  // waits up to ~25s for the signing link before the client email goes.
  sdp_atsg_send_agreement: 90000,
  sdp_atsg_agreement_preview: 60000,
  // Held Payouts' Retry now (2026-11-19): chains one leg through its payout
  // engine (Stripe transfer + the payee's email) before it answers. A WRITE,
  // never auto-retried; pressing again is safe (a paid leg is a no-op).
  held_payout_retry: 90000,
  // Change status on a tax plan (2026-11-23): sends the client's email before it
  // answers. A WRITE, never auto-retried.
  tax_plan_status_set: 60000,
  // Re-send client emails (2026-12-22): an agreement re-send asks BoldSign for a fresh
  // signing link (up to five tries) before the email goes. A WRITE, never auto-retried;
  // a second press inside two minutes is refused by the server.
  client_email_resend: 60000,
  tax_direct_email_resend: 60000,
  // The test site's resets: a WRITE, never auto-retried. Pressing again is safe.
  staging_reset_mine: 120000,
  staging_reset_all: 120000,
  staging_refresh_settings: 120000,
  tax_generate_presentation: 90000,
  // The Direct member's twin runs the same generator (#487: the tier follows the
  // NAME, so the twin needs its own entry). tax_save_task carries no entry, so
  // tax_direct_save_task carries none either — the tax_direct_ prefix below
  // already lands it in the slow-write tier.
  tax_direct_generate_presentation: 90000,
  // The detailed tax plan presentation (unit 3b): the same fill + Drive upload
  // on a ~11 MB master. Admins and the Tax Team; there is no member twin.
  tax_generate_bookends: 90000,
  // The member tax-intake submit. On the WAIVED branch it creates the
  // enrollment, client, junction row and tax plan, then drafts the confirmation
  // Gmail (OAuth + drafts.create) before it answers — comfortably past a cold
  // start plus 20s. It is a WRITE: isReadAction() does not match it, so a
  // timeout still never auto-retries.
  tax_intake_submit: 30000,
  // Same shape on the client-link route: it mints the token, writes the row and
  // drafts the TAX_intake_link Gmail (OAuth + drafts.create) before answering.
  tax_intake_send_link: 30000,
  // Tax Diagnostics Confirm: mints the intake row, then either runs the whole
  // waived finalize (client + plan + confirmation Gmail) or drafts the deposit
  // link Gmail before answering. A WRITE — never auto-retried.
  tax_diagnostic_confirm: 30000,
  // The Tax Planning Form card's Download PDF: an html2pdf render with up to two
  // spaced retries on a refusal (utils/html2pdf.ts). Writes nothing, but is not a
  // load_* name, so it is never auto-retried.
  tax_intake_pdf: 45000,
  client_progress_tax_intake_pdf: 45000,
  // A new plan paying from Money Mapping starts on the create click (start_on_mm):
  // activates the plan, pays today's row from the balance and moves the money to
  // ERT before answering (the receipt renders in the background). A WRITE — never
  // auto-retried (a second call finds the plan already started).
  membership_send_setup_link: 60000,
  // An inter-company transfer asks the IAG portal, then makes the Gmail, before it answers;
  // deleting one asks IAG to cancel it first. WRITES: never auto-retried.
  specialist_revenue_send_request: 45000,
  specialist_revenue_delete_request: 30000,
  // Email history's Download PDF: a render at html2pdf.app with its own spaced retries.
  // Writes nothing (the PDF is never stored).
  email_pdf: 45000,
}
// tax_direct_* are the member-callable twins of automation_TAX_* (unit 2 phase
// 5) and chain the same external services, so they share the slow-write tier.
function timeoutFor(action) {
  if (LONG_TIMEOUT_ACTIONS[action]) return LONG_TIMEOUT_ACTIONS[action]
  return (action?.startsWith('automation_') || action?.startsWith('tax_direct_')) && !isReadAction(action)
    ? SLOW_WRITE_TIMEOUT_MS
    : REQUEST_TIMEOUT_MS
}

// An action is considered an idempotent READ if it matches one of the load-style
// naming conventions (load_*, *_load_*, *_load) or appears in the explicit list
// below. Read actions are safe to auto-retry on timeout because re-running them
// has no server-side side effects.
// Email history (2026-12-23): the saved-email reads (email_pdf is slow and stays out).
const EMAIL_HISTORY_READS = new Set(['emails_for_steps', 'email_open', 'email_attachment'])
function isReadAction(action) {
  if (!action) return false
  if (/^load_|_load(_|$)/.test(action)) return true
  return action === 'vault_list' || EMAIL_HISTORY_READS.has(action)
}

// Login actions return 401 on bad credentials — that's a wrong-password, NOT an
// expired session, so callApi must surface it inline on the login page instead of
// redirecting to the portal-selection page. login_code_verify is the emailed-code
// step of the admin and tax planner sign-in (2026-12-02): a wrong code is a 401 too.
const LOGIN_ACTIONS = ['admin_login', 'member_login', 'client_login', 'specialist_login', 'tax_planner_login', 'login', 'login_code_verify']

// Counts every non-read call this tab has made. A screen that remembers the
// count when it loaded can tell whether anything was saved or sent since.
// Actions fetched through loadCachedAction are reads by definition (that cache
// is for idempotent reads), even when their name misses isReadAction's pattern.
let writeCount = 0
const cachedReadActions = new Set()
export function getWriteCount() { return writeCount }

// Portal licensing L8 (2026-10-28): a CLIENT session's My Progress tab draws the
// member client screen's own track tabs, whose reads a client may not call. Each
// one goes to its client twin, client_progress_<read> - fenced server-side to the
// session's client, money masked, notes removed (utils/client-case-progress.ts).
// Every other name, and every other role, passes through unchanged.
const CLIENT_PROGRESS_READS = new Set([
  'msm_load_client_home', 'msm_load_client_track', 'msm_load_client_progress', 'member_load_pipeline',
  'msm_load_priority_tracks', 'msm_load_priority_progress', 'msm_load_regular_phases', 'msm_load_pip_phases',
  'tax_load_plans', 'tax_load_progress', 'tax_load_specialists', 'tax_intake_load', 'tax_intake_pdf',
])
function routedAction(action, session) {
  return session?.role === 'client' && CLIENT_PROGRESS_READS.has(action) ? `client_progress_${action}` : action
}

export async function callApi(action, payload = {}, retries = 3) {
  const session = JSON.parse(sessionStorage.getItem('vfo_session') || 'null')
  action = routedAction(action, session)
  if (!isReadAction(action) && !cachedReadActions.has(action)) writeCount++
  for (let attempt = 1; attempt <= retries; attempt++) {
    let res = null
    let timedOut = false
    const controller = new AbortController()
    const timeoutMs = timeoutFor(action)
    const timeoutId = setTimeout(() => { timedOut = true; controller.abort() }, timeoutMs)
    try {
      res = await fetch(EDGE_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${ANON_KEY}`
        },
        body: JSON.stringify({ action, token: session?.token, ...payload }),
        signal: controller.signal
      })
      clearTimeout(timeoutId)
      const data = await res.json()
      if (res.status === 401) {
        // A 401 on a login action means bad credentials — surface it inline rather
        // than treating it as an expired session and bouncing to the portal.
        if (LOGIN_ACTIONS.includes(action)) {
          throw new Error(data.error || 'Invalid credentials')
        }
        clearSession()
        window.location.href = window.location.origin + '/'
        throw new Error('Session expired — please log in again.')
      }
      if (!res.ok) {
        // status + body ride along for callers that branch on them (e.g. the 409
        // duplicate-client reply's `duplicate` object).
        const e = new Error(data.error || 'Request failed')
        e.status = res.status
        e.data = data
        throw e
      }
      return data
    } catch (err) {
      clearTimeout(timeoutId)
      if (timedOut) {
        // Idempotent reads can safely retry on timeout — the server may have just
        // been cold-starting. Writes never retry on timeout because the server
        // may have already processed the request and a retry would double-write.
        if (isReadAction(action) && attempt < 2) {
          await new Promise(r => setTimeout(r, 1000))
          continue
        }
        throw new Error(`Request timed out after ${timeoutMs / 1000}s. Please try again.`)
      }
      // Only retry if the request never reached the server (fetch itself failed —
      // network blip, CORS, offline). If we got ANY response, the server may have
      // already processed the request; retrying could double-write non-idempotent
      // actions like ciq_create, msm_add_client, etc.
      const fetchFailed = res === null
      if (!fetchFailed || attempt === retries) throw err
      await new Promise(r => setTimeout(r, 2000))
    }
  }
}

// ─── Outstanding Payment Links — manual "Resend email" actions ───
// Both are WRITES (each drafts a Gmail), so they deliberately do NOT match the
// isReadAction() naming convention above and never auto-retry on timeout: a retry
// after the server already processed the call would double-draft the email.

// Payment-continuation setup link: mints a FRESH 7-day /connect-card token and drafts
// the CLIENT_PAYMENT_CONTINUATION `setup_link_reminder` copy. pipeline is the migration
// action's own spelling — 'MAP 1' (with the space) or 'TAX'.
export function resendContinuationSetupLink({ pipeline, rowId }) {
  return callApi('migration_send_setup_link', { pipeline, row_id: rowId, reminder: true })
}

// First payment link: re-runs the nightly first-payment reminder for one row.
// pipeline is 'MAP1' or 'TAX'.
export function resendFirstPaymentLink({ pipeline, rowId }) {
  return callApi('accounting_resend_first_payment_link', { pipeline, row_id: rowId })
}

// Failed MAP 1 quarterly installment: re-drafts the charge-failure email carrying the
// /pay link. Which installment is DERIVED server-side from the same resolver the /pay
// page runs, so no payment number is sent — the button cannot ask for one the link
// would not collect.
export function redraftInstallmentEmail({ rowId }) {
  return callApi('accounting_redraft_installment_link', { row_id: rowId })
}

export function getSession() {
  return JSON.parse(sessionStorage.getItem('vfo_session') || 'null')
}

export function setSession(session) {
  sessionStorage.setItem('vfo_session', JSON.stringify(session))
}

export function clearSession() {
  sessionStorage.removeItem('vfo_session')
  cachedDataPromise = null
  keyedCaches.clear()
  lastSeen.clear()
}

// Sign out: ends the session on the server too (logout, 2026-12-02), so the token
// stops working at once instead of living out its 8 hours. A trusted device (below)
// is kept: signing out does not make the next sign-in ask for a code.
// The browser copy is cleared and the caller moves on AT ONCE (Jake 2026-12-09: Sign
// Out waited on the server's answer). The logout request goes out in the background
// with keepalive, so it still lands if the tab closes. A plain fetch, never callApi:
// callApi's 401 path reloads the site to '/', which would pull the person off the
// sign-in page they had just reached.
export async function endSession() {
  const token = getSession()?.token
  clearSession()
  if (!token) return
  try {
    fetch(EDGE_URL, {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${ANON_KEY}` },
      body: JSON.stringify({ action: 'logout', token }),
    }).catch(() => { /* signing out locally is enough */ })
  } catch { /* signing out locally is enough */ }
}

// "Trust this device for 30 days" on the admin and tax planner sign-in
// (2026-12-02). The server keeps only a hash; this browser keeps the token, one per
// portal and email, and sends it with the passcode so the emailed code is skipped.
// The server forgets it after 30 days or on a passcode change, and the next
// sign-in then asks for a code again and this copy is dropped.
function trustedDeviceKey(portal, email) {
  return `vfo_trusted_device:${portal}:${String(email || '').toLowerCase().trim()}`
}
export function getTrustedDevice(portal, email) {
  try { return localStorage.getItem(trustedDeviceKey(portal, email)) || undefined } catch { return undefined }
}
export function setTrustedDevice(portal, email, token) {
  try {
    if (token) localStorage.setItem(trustedDeviceKey(portal, email), token)
    else localStorage.removeItem(trustedDeviceKey(portal, email))
  } catch { /* private mode: the code is simply asked each time */ }
}

let cachedDataPromise = null

export function loadCachedData({ refresh = false } = {}) {
  if (refresh || !cachedDataPromise) {
    cachedDataPromise = callApi('load_data').catch(err => {
      cachedDataPromise = null
      throw err
    })
  }
  return cachedDataPromise
}

export function clearCachedData() {
  cachedDataPromise = null
}

export function hasCachedData() {
  return !!cachedDataPromise
}

// Last-seen snapshots: a screen re-opened in the same session (e.g. Back from a
// client page) renders what it showed last time at once, then refreshes in the
// background. Keyed to the session token so another login never sees them.
const lastSeen = new Map()

export function getLastSeen(key) {
  const entry = lastSeen.get(key)
  return entry && entry.token && entry.token === getSession()?.token ? entry.value : null
}

export function setLastSeen(key, value) {
  lastSeen.set(key, { token: getSession()?.token, value })
}

// After a delete (Remove prospect), so no list redraws the removed row from its snapshot.
export function clearLastSeen() {
  lastSeen.clear()
}

const keyedCaches = new Map()

export function loadCachedAction(action, payload = {}, { refresh = false } = {}) {
  cachedReadActions.add(action)
  let bucket = keyedCaches.get(action)
  if (!bucket) { bucket = new Map(); keyedCaches.set(action, bucket) }
  const key = JSON.stringify(payload)
  if (refresh || !bucket.has(key)) {
    const p = callApi(action, payload).catch(err => {
      bucket.delete(key)
      throw err
    })
    bucket.set(key, p)
  }
  return bucket.get(key)
}

export function clearActionCache(action) {
  if (action) keyedCaches.delete(action)
  else keyedCaches.clear()
}