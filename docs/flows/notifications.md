# Notifications flow

The portal's bell-icon notification feed. A small, simple flow: handlers insert rows; the bell polls and displays; click marks read; admin actions clear them in bulk.

> **2026-07-10 additions (see [tables/notifications.md](../tables/notifications.md) for full detail):** the bell now has a **View all** link to a full-page Notifications view (`NotificationsPage.jsx`, `/admin?tab=notifications`, every admin) with **Current** (unread) / **Archive** (read) / **Reminders** pills (the house Accounting layout since 2026-11-25), All/Action/FYI/**Reminders** kind filters, pagination, and bulk clear (`load_notifications_page` / `mark_notifications_read`). Read rows are hard-deleted after 90 days by the daily `automation_NOTIFICATIONS_purge` cron (jobid 15) — so the old "rows accumulate forever / hard LIMIT 20" caveats below are bounded now. Admins can also self-schedule **personal reminders** (`personal_reminders` table; delivered every 5 minutes by `automation_REMINDER_sweep`, cron jobid 14, via a DIRECT insert — the one documented exception to the notifyByRule rule; pipeline `REMINDER`, violet styling). Gotchas #212–#213.

> Pipelines that emit notifications: `MAP 1`, `TAX`, `ADVISOR_ONBOARDING`, `ACCOUNTANT_ONBOARDING`, `PIP`. Each pipeline uses a distinct `link` value pointing back at the relevant admin section so a click lands the admin on the right page (e.g. accountant onboarding notifications link to `/admin?tab=accountants&section=accountant_onboarding&onboarding=<id>`, opening that record directly). **CORRECTED 2026-08-13 — the list above is incomplete:** `VAULT` (two rules), `REMINDER`, `SPECIALIST` and `MIGRATION` also emit.
>
> **Advisor/Accountant onboarding route to the chosen "Team Member Responsible," not the shared `admin` bell** (2026-06-15). Each onboarding now carries an `onboarding_team_member` name (Stage-1 dropdown). `constants/onboarding-team.ts::teamMemberRecipient(name)` maps that name → the person's `@elitert.com` login email (the bell filters on `session.email`), falling back to `'admin'` when unset/unmapped. See the dedicated subsection below.

> **EVERY sweep reminder / stall ladder counts BUSINESS DAYS (2026-08-14).** A tier's configured
> `notification_rules.delay_days` is unchanged as a number, but the sweeps now walk backward over weekdays
> only (Mon–Fri UTC, **no holiday calendar**) via `businessDelayCutoffIso(days)` in
> [`utils/notify.ts`](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/utils/notify.ts); forward
> horizons (countdowns / look-aheads) use its sibling `businessDayHorizonDateOnly(fromDateOnly, days)`. So
> "2 days" now means **2 business days** — a step that stalls on a Friday is chased the following week, not
> over the weekend. The old calendar helper `delayCutoffIso` still exists but has **zero callers**; a new
> ladder that reaches for it is a bug. Converted sweeps: `pipeline/contract-revshare-sweep` (MAP 1, 6 tiers),
> `pipeline/contract-check-reminder-sweep` (uncleared-check bells + the Payment Continuation setup-link
> ladder, plus its forward payment look-ahead), `advisor/sweep` and `accountant/sweep` (6 tiers each),
> `onboarding/sweep` (14 tiers through a shared wrapper), `pft/sweep` (6), `specialist-revenue/payout-sweep`
> (5, including the bank-verification bell), `regular/map4-followup-sweep` (3 chained tiers) and
> `tax/revshare-sweep` (Tax 3 / Tax 4 / Tax 5). `growth/overdue-sweep` has no delay offset to convert, so it
> instead **early-returns on Saturday and Sunday UTC ticks**. Bell bodies interpolate their own delay and
> now read *"N business day(s) have passed"*.
>
> **Deliberate CALENDAR survivors — the unit is NOT global, and these must stay calendar:** the advisor +
> accountant **14-day auto-decline** (an owner decision, and a business action rather than a notification),
> the **Tax 4 "meeting has passed" nudge**, the **membership 30-day renewal notice** and membership charging
> generally (that sweep was not touched), the **`chargescheduled` sweep** (charges land on their real due
> dates, weekends included — owner decision), the **notifications purge**, **personal reminders**, and every
> **token / session expiry window**. ACH settlement prose ("2-4 business days") was already correct and is
> unrelated to this rule.

> **TAX notification links carry program context** (added this session). All 12 tax notification `link`s append `&program=${plan.program_id}` to the `/admin/client/<id>?tab=tax` deep-link. Without it, a client enrolled in BOTH VFO Holistic (program 1) and VFO Tax Planning (program 4) opened their DEFAULT enrollment (Holistic) instead of the program the notification was about. `ClientDetail.jsx` reads `?program=` and passes it to `msm_load_client_home`, which resolves the matching enrollment before falling back to `clients.enrollment_id`. MAP1/PFT/Advisor/Accountant links are unaffected (single default program).

## Data model

Single table: [`notifications`](../tables/notifications.md). Key columns:
- `recipient` (text): routing key — typically `'admin'`, an email, or `'all'`.
- `client_id`, `pipeline`, `title`, `message`, `link`.
- `read` (boolean, default `false`).

### On staging: every bell goes to the tester, or nowhere (2026-11-03, re-ruled 2026-11-13)

On every project that is not live, `notifyByRule` passes each bell through `stagingBellRoute` (`utils/staging-email-guard.ts`) before saving it. It goes to: the admin or member who clicked; else the owner of the test member the bell's client belongs to; else the owner of a test record the bell names (a test member's number, or a test member's / client's / specialist's / planner's / group's / onboarding's full name — a Growth Credits purchase finishes in a Stripe webhook with no client); **else no bell is saved.** Never the live recipients and never `admin` / `all`: since 2026-11-11 every staff member has a test-site login, so those reached real people (Jake 2026-11-13). A failed lookup also saves no bell. Several live recipients collapse into one row. The one bell written outside `notifyByRule`, a personal reminder (`automation_REMINDER_sweep`), goes to the admin who set it for themselves. Since 2026-11-05 the member and tax planner bells on the test site load nothing and say the notifications arrive in the admin account (`NotificationBell.jsx`); a member login shares the admin's email, so it would otherwise list the same bells. **The title never changes** — the completing step clears a bell by its title (#411); the message gains a first line `TEST - meant for: <live recipients>`, which the staging build renders teal with a TEST chip (`src/components/shared/testBell.js`) (the **Clear (test)** button went on 2026-11-25: every action bell now has Clear, on live too). The few clears that also filter on a fixed staff recipient (specialist onboarding's Tracy / exec votes, the Tray meeting FYI) go through `liveRecipientEq`, which drops that filter on staging. Live is untouched (#720).

## Frontend display

[NotificationBell.jsx](src/components/NotificationBell.jsx) is mounted in [AdminPortal.jsx:203](src/pages/AdminPortal.jsx), in [TaxPlannerPortal.jsx](src/pages/TaxPlannerPortal.jsx)'s header, and — **since 2026-09-21 (unit 2 phase 5e)** — in [MemberPortal.jsx](src/pages/MemberPortal.jsx)'s header. One component, three portals. The **View all** link is hidden for `tax_planner` and `member` sessions (`VIEW_ALL_HIDDEN_ROLES`): it opens `/admin?tab=notifications`, a page only the admin portal has. It is also mounted on the member's client-detail route (`/member/client/:id`): since 2026-09-21 `ClientDetail.jsx` renders the same bar as the portal home for a member — bell + the account menu (Settings, Sign Out) — so a Direct member working their own plan sees the asks addressed to them without going back to `/member`.

```
useEffect(() => {
  loadNotifications()
  // every 60s, only while the tab is visible; returning to the tab refreshes at once (2026-10-02)
  setInterval(() => { if (!document.hidden) loadNotifications() }, 60000)
  document.addEventListener('visibilitychange', onVisible)
}, [])
```

The bell renders a count badge + dropdown of titles. Click an item → navigates to `notification.link` (typically `/admin/client/<id>?tab=map1`) plus `_n=<nonce>&_from=bell`.

**Tax bells open the PLAN, not the plan list (2026-09-26).** Every tax bell link — admin `link`, the member-portal `links` from `taxMemberLinks(routing, clientId, programId, "tax", planId)` (5th arg new), and the planner-portal links (which also gained `tab=tax`) — carries `&plan=<client_tax_plans.id>`, written guarded (`${plan?.id ? `&plan=…` : ""}`) so a missing id degrades to the list. **A new tax bell must do the same.** ClientDetail reads `?plan=` at mount (`initialPlanId` → `TaxPrioritiesTab` auto-opens it). For bells written BEFORE the change (no `plan=`), `_from=bell` makes the tax tab open the client's one live plan (or only plan); several live plans → the list. `App.jsx` keys `ClientDetail` on `clientId|_n`, so a bell clicked while already on a client page remounts it and the deep link applies (it did not before). "Mark all read" iterates over all visible notifications and calls `mark_notification_read` for each in parallel.

## Step 1 — Load (filtered, server-side)

**Handler:** `load_notifications` ([NotificationBell.jsx:28](src/components/NotificationBell.jsx) → [admin-api:4364-4374](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/index.ts)).

Returns up to 20 unread notifications matching the caller. Filter: `recipient = session.email OR recipient = 'admin' OR recipient = 'all'`. Sorted by `created_at DESC`.

**Own-email-only roles (`OWN_EMAIL_ONLY_ROLES` = `tax_planner`, `member`).** A restricted portal role gets `recipient = session.email` ONLY — never the `'admin'` / `'all'` internal broadcasts (#259). `mark_notification_read` carries the mirror-image scoping, so such a caller can only retire a row addressed to them; anything else 404s. Since 2026-11-25 an admin is scoped too: their own rows plus `'admin'` / `'all'` (before, any admin could mark any row by id). Every other role is own-email only there, so a new admin-like role must be added by hand (#259).

**Gate note (2026-09-21).** `load_notifications` and `mark_notification_read` were removed from `ADMIN_ONLY_ACTIONS` when the member bell shipped. They stay on `TAX_PLANNER_ALLOWED_ACTIONS` and are in no `TAB_ACTIONS` list; the narrowing lives in the handlers, not in the gate (#490). `load_notifications_page` and `mark_notifications_read` remain ADMIN_ONLY — members have no notifications page and no bulk clear.

```sql
SELECT * FROM notifications
WHERE (recipient = '<session.email>' OR recipient = 'admin' OR recipient = 'all')
  AND read = false
ORDER BY created_at DESC
LIMIT 20
```

> **SUPERSEDED 2026-09-21.** The old note here said members would see an empty bell because nothing addressed a row to a member. That is no longer true — see **Direct tax plans: the PF IS the member** below. A member's address is their `member_logins.email`, which is exactly what `admin_sessions.email` carries for a member session.

### Direct tax plans: the PF IS the member (2026-09-21, unit 2 phase 5e)

On a **Direct** tax plan `clients.pf_member_number` names the MEMBER who runs their own case, so every bell addressed to "the PF" belongs to them and not to a VFO Services login. The resolution moved out of the PF **name** and into the **client row**:

| helper (`utils/tax-notify.ts`) | what it answers |
| --- | --- |
| `resolveTaxPf(sb, client)` | `pf_member_number` set → that member's `member_logins.email`; else `taxPfLoginEmail(assigned_pf)`. A Direct member with no portal login resolves to `null` → Tracy, **never** to `assigned_pf` (on a Direct plan that name is the member's own and no VFO login answers to it). |
| `taxPfRecipientsFor(sb, client)` | the async twin of `taxPfRecipients` — `{ recipients, pfEmail, isMember, memberNumber }`, same Tracy fallback. |
| `taxDecisionRecipientsFor(sb, client, plannerEmails)` | the async twin of `taxDecisionRecipients`. |
| `taxMemberLinks(routing, clientId, programId?, tab?, planId?)` | the per-recipient `links` entry a member bell needs: `/member/client/<id>?tab=tax&program=<n>&plan=<id>` (the member portal has no `/admin` route; `plan` since 2026-09-26). Vault bells use `?tab=vault`. |

Three rules that come with it:

1. **`pf_member_number` is now part of every bell site's `.select(...)` contract** (#448). A handler that omits it resolves as a classic plan for every Direct plan, silently and forever, because the FALSE branch is the pre-existing correct-looking behaviour.
2. **`links` carries the member's route**, keyed by lowercase email, so the admin/Tray/planner rows keep their own links in the same insert.
3. **`forceRecipients`** (new on `NotifyByRuleArgs`) is passed on a Direct fire only. It tells `notifyByRule` to ignore the rule's `recipients` override for that call: a Notification Editor list can only ever name VFO logins, so on a Direct plan it cannot describe the audience (`TAX_planner_review_complete` carries a live Tray+Tracy override that would otherwise win — #413). `enabled` and `delay_days` still apply, so the editor can still silence the rule. **Classic plans are byte-identical** — `forceRecipients` is false and the whole override path runs exactly as before.

The five bells that read as "Tray's" but are really the PF's next step route to the member on a Direct plan and stay Tray's on a classic one: `TAX_planner_review_complete` (book the TPOM — on a Rapid plan, send the Rapid Route confirmation email — / the Red Light instruction), `TAX_deposit_refund_issued`, `TAX_plan_stopped_no_deposit`, `TAX_assess_completed_pf` (download the ROI presentation), `TAX_planner_hlm_ready` + `TAX_roi_skipped_hlm_ready` (send the detailed tax plan meeting confirmation email). **Titles are unchanged**, so every clear site retires either vintage untouched (#411 — recipient is data, title is API).

**The exceptions to the rule above — FOUR bells go to the allocated Tax Planner + Team Member on Direct, not the member.** A bell asks for a STEP, so it is addressed to that step's OWNER on every route (#521), and decision 29 made the client's tax planning decision, the pricing form and the extra-meeting outcome the allocated planner's on a Direct plan. So on Direct `TAX_client_decision_needed` (`save-task.ts`, on "ROI Presentation" answered), `TAX_roi_skipped_decision_needed` (both fire sites — `skip-roi-meeting.ts` and `save-task.ts`), `TAX_client_decided_yes` and `TAX_client_extra_meeting_requested` (`final-decision.ts`, v873 — these two were found still following the member on the first live fixture) go through `notifyAllocatedPlanner` with the planner-portal link, exactly how `TAX_planner_assess_needed` is addressed. Classic plans keep the assigned PF. Titles are identical on both routes, so each single clear site (`decision.ts` for the first two; `pricing.ts` / `extra-meeting.ts` clear every unread TAX bell on the client for the last two) retires either. A Direct plan with no allocated planner raises nothing at all. Census method when a step changes owner: grep `actions/` + `utils/` for the step NAME and the bell TITLE prefix, never the rule key alone, and treat every `taxPfRecipientsFor(` site as a candidate.

## Step 2 — Insertion points

> **Stale-claim correction (2026-06-09):** the line below — "the only handler that inserts is `automation_PCADMIN_finaldecision`" — is **wrong**. Many handlers across MAP 1 / TAX / Advisor / Accountant / PFT / Specialist insert notifications. For the **complete TAX inventory** (every insert + clear across Tax 3/4/5, recipient, dismissible, how cleared, plus the email-only nag ladders), see [tax-planning.md § Notification inventory (TAX pipeline)](tax-planning.md#notification-inventory-tax-pipeline--audit-2026-06-09). The MAP 1 example below is retained as an illustration only.

The original MAP 1 insertion example, `automation_PCADMIN_finaldecision` ([admin-api:705-738](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/index.ts)). Two cases:

- Decision = `Yes` (with chosen service level):
  ```
  recipient: 'admin'
  client_id: <id>
  pipeline:  'MAP 1'
  title:     "<Client name> chose <Service level>"
  message:   "<Client name> selected <Service level> Membership — complete the pricing form"
  link:      "/admin/client/<id>?tab=map1"
  ```
- Decision = `ExtraMeeting`:
  ```
  recipient: 'admin'
  client_id: <id>
  pipeline:  'MAP 1'
  title:     "<Client name> requested extra meeting"
  message:   "<Client name> wants an additional meeting before deciding"
  link:      "/admin/client/<id>?tab=map1"
  ```

Beyond this MAP1 example, the TAX / Advisor / Accountant / PFT pipelines also insert notifications. Recipient routing varies: TAX routes per-person via `utils/tax-notify.ts`; **Advisor/Accountant onboarding route to the chosen Team Member** (see subsection below); the rest use `recipient='admin'` (plus, for the Tax 4 reminder below, specific staff emails). Status changes elsewhere in the system (CIQ, MSM, contracts) do **not** generate notifications — **except the 90 Day Plan (MSM) training bells** (subsection below).

### Tax 4 meeting-passed reminder (action-required, in-app)

**Rule `TAX_tax4_decision_needed` — the three-recipient "Client decision 1 needed — \<client\>" bell — is DORMANT since 2026-08-11 (#170).** Its call site is gone; the rule row stays enabled for rollback + Editor visibility, and its clear stays in `actions/tax/postreview-decision.ts` (`.ilike("title","Client decision 1 needed%")`) because unread rows of that shape survive in production. Per gotcha #178, removing the call site — not deleting the rule — is what stopped the bell. The planner FYI `TAX_planner_post_meeting` went dormant in the same change.

What fires now, on the same trigger: the `tax-revshare-sweep-daily` cron (13:10 UTC) raises **ONE persistent action-required in-app notification to the ALLOCATED PLANNER (and the allocated team member, via `notifyAllocatedPlanner`)** — rule **`TAX_planner_tax4_steps_needed`** — when `tax4_meeting_date < today` and a planner is allocated:

```
recipient: <allocated planner email> (+ allocated team member)   (one row each)
pipeline:  'TAX'
title:     "Complete the tax plan review steps for <client>"
message:   asks for BOTH steps the meeting produces —
           "Detailed tax plan presentation" AND "Client decision 1";
           while generated_bookends_at AND generated_bookends_skipped_at
           (2026-10-20) are both NULL it ends
           ' Start with "Generate detailed tax plan presentation", which unlocks it.'
link:      "/tax-planner/client/<id>?program=<program_id||1>"   (gotcha #292)
dismissible: false
```

Fired once per plan (same guard column, `client_tax_plans.tax4_meeting_reminder_last_sent_at`, which `automation_TAX_highlevelmeeting_confirm` nulls on every re-confirm), and **skipped outright when both steps are already done** — an already-satisfied action-required bell would be unretirable. **Cleared** when BOTH halves land, whichever is second: `save-task.ts` (the presentation dropdown) and `postreview-decision.ts` (Client decision 1, every branch) both call `clearTax4StepBellsWhenBothDone`.

### Tax 4 — generate the detailed tax plan presentation (action-required, in-app, 2026-09-25)

Rule **`TAX_planner_bookends_needed`** (area `Tax Planners`, sort 220, `action_required`, `default_recipients '["ALLOCATED_TAX_PLANNER"]'`; migrations `20260925180000_…` + `20260925190000_…`). Raised by `actions/tax/highlevel-meeting-confirm.ts` — and its Direct twin `tax_direct_highlevelmeeting_confirm`, which wraps the same handler — the moment the detailed tax plan meeting confirmation email is drafted, **unless `generated_bookends_at` or (2026-10-20) `generated_bookends_skipped_at` is already set** (a re-send / reschedule, or a skipped step, is not asked again):

```
recipient: the allocated planner + the allocated team member   (notifyAllocatedPlanner; planner-portal link)
pipeline:  'TAX'
title:     "Generate the detailed tax plan presentation for <client>"
message:   'The detailed tax plan meeting with <client> is confirmed for <date time tz>.
            Please complete the "Generate detailed tax plan presentation" step before the meeting.'
dedupe:    'unread'
dismissible: false
```

**Cleared** only by `actions/tax/generate-bookends.ts` on a successful generate and (2026-10-20) `actions/tax/skip-bookends.ts` on a Skip (`clearBookendsNeededBells`, prefix `BOOKENDS_NEEDED_BELL_TITLE_PREFIX` in `utils/tax-review-bell.ts`). `allocate-planner.ts` does **not** re-address it on a planner change (same as the Tax 4 steps bell above).

### Tax plan status and the forms picker (2026-11-24)

`TAX_plan_check_back` (a paused plan's check-back date) → the PF, the member on a Direct plan. `TAX_form_plan_pick` / `TAX_form_on_existing_plan` / `TAX_form_on_paused_plan` → **Tracy Miller only**. `FAILURE_tax_intake_deposit_ach` → **Jake only** since 2026-11-24; `FAILURE_stripe_payment_unmatched` (a tax payment the webhook could not match, 2026-12-04) → **Jake only**. Closing a plan clears its step bells by title allowlist (`utils/tax-plan-bells.ts`): **a new action-required tax step bell belongs on that list.** Since 2026-11-25 that runs on every close (the Status bar, every automatic stop, and Lost, which also clears MAP 1's two step bells), and `notifyByRule` reads the same list the other way: an action-required step bell whose link names a stopped or completed plan is not raised (#791). [tax-plan-status.md](tax-plan-status.md).

### Ended agreements (2026-11-25)

`<AREA>_agreement_declined` (tax, MAP 1, advisor, accountant, specialist; `actions/agreements/declined.ts`) is a dismissible FYI: no step completes it, so as action-required it never cleared. None is raised when the tax plan is stopped or completed, MAP 1 or the onboarding is stopped, or the client is Lost (BoldSign expires a document 60 days after it was sent, long after many cases close). The tax one points at **Re-send agreement** ([tax-planning.md](tax-planning.md) Step 4), which clears it, as does closing the plan.

### TAX pipeline — no shared `admin` bell (rerouted 2026-06-09; recipients re-cut 2026-07-27)

Every TAX notification routes to a specific person via [`utils/tax-notify.ts`](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/utils/tax-notify.ts) — none use `recipient:'admin'`. Tax 3 / Setup-phase → **assigned PF** (`taxPfRecipients`, **Tracy** fallback — `TAX_OWNERS` is `[TRACY_EMAIL]` alone since Tim Gacsy left); Tax 4/5 client-decision FYIs → **assigned PF + the allocated tax planner AND the allocated team member** (`taxDecisionRecipients(pf, taxPlanPeopleEmails(plan).emails)` — widened to both slot-holders 2026-09-16, `plannerEmails` accepting `string | string[]`; Tracy fallback; EACH planner-portal row link-overridden into the planner portal); the Tax 4 meeting-passed bell → **the allocated planner alone** since #170 (its own trigger is the CALENDAR meeting date, not a business-day ladder; the old PF + planner + Tracy tier is dormant); the Tax 4/5 stall "reach out" escalations (default **4 business days**) → **assigned PF**. **Since 2026-09-21 "assigned PF" is resolved off the CLIENT ROW (`taxPfRecipientsFor` / `taxDecisionRecipientsFor`), so on a DIRECT plan it means the member** — see § Direct tax plans above. **Two PF asks were added the same day, on every plan:** `TAX_roi_meeting_confirm_needed` (rule sort 271 — the 5-minute `reminder-sweep-5min` job asks the PF to confirm a booked ROI meeting happened once its tz-correct instant has passed and "ROI Presentation" is unanswered; once per plan via `client_tax_plans.roi_confirm_bell_sent_at`; cleared by answering the step, a refund, a no-deposit stop or a skip) and `TAX_client_decision_needed` (sort 272 — `save-task.ts` the moment "ROI Presentation" is answered with no decision; cleared by any decision). Plus one FYI, `TAX_plan_stopped_no_deposit` (sort 270 — a waived plan stopped from the Tax Plan Red Light step). **2026-09-25:** the confirm ask is titled *"Confirm the TPOM happened for…"* and the PF's `TAX_assess_completed_pf` ask *"Download the TPOM presentation for…"* (both ROI-titled before; the clears retire both vintages, #411); and the **Rapid Route** added three Tax rules routed by `notifyRapidOwner` (assigned PF on classic, both planner slots on Direct) — `TAX_rapid_email_needed` (273, action-required), `TAX_rapid_question_asked` (274, action-required, no email to the PF, no question text in the message) and `TAX_rapid_client_decided_yes` (275, FYI). Gotchas #291 (the four-layer departed-staffer checklist) + #292 (the per-recipient `links` map). Full per-notification inventory: [tax-planning.md § Notification inventory](tax-planning.md#notification-inventory-tax-pipeline--audit-2026-06-09).

### Advisor / Accountant onboarding — route to the "Team Member Responsible" (2026-06-15)

Each `advisor_onboarding` / `accountant_onboarding` row carries an `onboarding_team_member` name (Stage-1 dropdown). [`constants/onboarding-team.ts`](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/constants/onboarding-team.ts) `teamMemberRecipient(name)` maps it to that person's login email, or `'admin'` when unset/unmapped. The mapped names mirror the frontend's `SALES_TEAM_NAMES` and the two must move together — read the map rather than a count written here (#402); Vanessa Smith was added 2026-09-03. A name present only in the frontend array is selectable and then routes silently to the shared `admin` bell, with nothing on screen to say so (#466). Which onboarding notifications use it:

| Insert point | Recipient | Notes |
|---|---|---|
| Client clicked **Yes** (`*/client-decision.ts`) | **team member** | "<name> clicked Yes on the advisor/accountant-onboarding email" |
| Client clicked **No** (`*/client-decision.ts`) | **team member** | "<name> clicked No on the …-onboarding email" — rerouted alongside the Yes click (2026-06-15) |
| Client clicked **Request Additional Meeting** (`*/client-decision.ts`, `decision='ExtraMeeting'`) | **team member** | **action-required** (`dismissible:false`), rules `ADVISOR_extra_meeting_requested` / `ACCOUNTANT_extra_meeting_requested` (recipient token `TEAM_MEMBER`; added 2026-07-14). Title "Extra meeting requested…"; link deep-links to the onboarding record. **Cleared** by the extra-meeting outcome handler (see the extra-meeting subsection below). |
| Stall escalations (`*/sweep.ts`, `addAdvisorNotif`/`addAccountantNotif`) | **team member** | the three stall notices (Undecided / agreement / payment), default **4 business days** each — formerly `admin` |
| **NEW** "Ready to create" action-required (`*/invoice-receipt.ts`) | **team member** | `dismissible:false`; `title: "Ready to create <name> — onboarding complete"`. Fired when payment + invoice/receipt are done so the Stage-3 "Create Advisor/Accountant" button is available — **since 2026-11-20 already when a bank payment is IN** (*Ready to create <name> — bank payment clearing*, `utils/onboarding-ready-bell.ts`), one unread per record, taken back when the payment fails. **Cleared** by `*/create-member.ts` (`.like("title","Ready to create%")`) once the member is created. |
| CEO-countersign FYI (`*/ceo-countersign.ts`) | `admin` (unchanged) | not rerouted this session |

(The sweep's 14-day implicit-No auto-decline updates the row + chains the decline email but inserts **no** notification. **Its 14 days stay CALENDAR days** — a deliberate survivor of the 2026-08-14 business-day conversion, because it is an owner decision about how long a prospect gets, not a chase cadence. A `final_decision='ExtraMeeting'` parked at the decision stage suppresses both that auto-decline and the decision-stall reminders.)

### Advisor / Accountant onboarding — extra-meeting mechanism (2026-07-14)

Mirrors MAP 1's extra-meeting flow, on BOTH onboarding pipelines. The original Undecided decision email and all three sweep reminder emails carry a blue **"Request Additional Meeting"** button (the `/advisor-decide` | `/accountant-decide` token URL with `decision=ExtraMeeting`; the sweeps mint a `decision_token` via `ensureDecisionToken()` for straight-Yes rows that never had one, omitting the button if minting fails). Flow: client clicks the button → `automation_ADVISOR_clientdecision` / `automation_ACCOUNTANT_clientdecision` derives the stage from row state (`payment_link_sent_at`→`'payment'`, else `agreement_sent_at`→`'signing'`, else `'decision'`), stamps `extra_meeting_requested_at` / `extra_meeting_stage` (nulls `extra_meeting_completed_at` on repeat requests), and at the decision stage also parks `final_decision='ExtraMeeting'` → fires the action-required `TEAM_MEMBER` bell (above). The admin books/holds the meeting, then records the outcome via `automation_ADVISOR_extrameeting` / `automation_ACCOUNTANT_extrameeting`; every outcome path clears the bell (by pipeline + `dismissible=false` + `read=false` + `link LIKE '%onboarding=<id>%'` — onboarding notifications have no `client_id`).

### Cross-pipeline: Tracy "client has paid" FYI (repurposed 2026-06-30; sheet check removed 2026-07-01)

[`utils/revshare-tracy-notify.ts`](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/utils/revshare-tracy-notify.ts) `notifyTracyClientPaid()` — an FYI (dismissable, deduped once per payment) to **Tracy** (`tnmiller@`) that a client has paid and the case is cleared to proceed, fired once per payment from MAP 1 (`contract-revshare.ts`, with the client's chosen priorities) and Tax (`revshare.ts`), **independent of any rev-share sheet**. The old `notifyTracyRevShareNeeded()` ("enter the split into the VFO Services - Private Info sheet", fired on the Tracy-sheet `pending` branch) was repurposed to this — the Tracy Revenue-Master cross-check that produced the `pending` branch was removed (gotcha #164). No auto-clear.

### Cross-pipeline: vault-drop FYI — Tracy + the client's assigned PF (2026-08-13, v738; recipients widened 2026-08-19, v760; **TRIGGERS widened to member drops 2026-08-27, v796**)

[`utils/vault-planner-notify.ts`](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/utils/vault-planner-notify.ts) `notifyPlannerVaultDrop()` — rule **`VAULT_planner_document_added`**, pipeline **`VAULT`**, `dismissible: true`, link `/admin/client/<client_id>?tab=vault`.

> **The rule now serves TWO callers, and its own prose is out of date (2026-08-27, v796).** The member client Vault tab's minter fires the **same key** through a sibling helper, **`notifyMemberVaultDrop`** in `actions/vault/member-client-vault-shared.ts` — a sibling rather than a branch inside `notifyPlannerVaultDrop`, because that one resolves a TAX PLANNER session first and would **silently no-op** for a member caller. Everything else matches: same title shape (*"«Member» dropped a document in «Client»'s vault"*), same Tracy + assigned-PF recipients via `taxPfLoginEmail`, same `dynamic: { ASSIGNED_PF }`, same mint-time firing, same whole-body try/catch. **OWED, no code involved:** the `notification_rules` row's **label, description and trigger_note still say "planner"** (*"Planner added a document to a client vault (Tracy)"*) — a one-row text update. Per **#411** the bell TITLE and the rule KEY are deliberately left alone: this is an FYI with no title-prefix clear site, and the key is what the Editor keys enable/recipients on.
>
> **A MEMBER's drop rings only while the tax process waits on it (2026-11-13, Tracy / Jake).** Members were dropping returns into a client's vault believing it started tax planning, and every drop belled Tracy and the PF. `notifyMemberVaultDrop` now returns early unless `memberDropInTaxProcess` (`member-client-vault-shared.ts`) finds a plan waiting: a program-4 plan, or a Holistic plan whose Request Tax Returns went out, with no `tax_returns_received_at` (or one stamped under an hour ago, so a batch of files counts once), or an additional-information request whose *Tax planner review complete* step is unanswered — the same two windows `fireUploadNotification` rings its tax bells in. A failed read rings (fail open: a waited-for drop is never silenced). The planner / Team Member drop (`notifyPlannerVaultDrop`) and the tax bells from `member_client_vault_upload_notify` (*Allocate a team member*, *uploaded additional information*) are unchanged. The member's Vault tab now says the Vault is storage and offers the Tax Diagnostic instead ([tax-intake.md](tax-intake.md)).

**Recipients (changed 2026-08-19; the PF is conditionally dropped since 2026-09-09):** `TRACY_EMAIL` **plus the client's assigned PF**. Tracy owns the vault, but the person running the engagement is the PF, and relaying every drop by hand was the whole friction. The PF address is resolved **server-side from the `clients` row** — `assigned_pf` now rides along on the name lookup the function already did (one row, one round-trip, never from `body`) and goes through **`taxPfLoginEmail`**, the PORTAL LOGIN address, *not* the `utils/pf-emails.ts` correspondence map the email templates use. An absent or unmapped PF resolves to `null` and the list falls back to **Tracy alone** — exactly the pre-change behaviour, never a throw. The list is `Set`-deduped so a PF who is also the vault owner is not bell-ed twice. Per **#324/#413** the handler also passes `dynamic: { ASSIGNED_PF: pfEmail }`, because a rule-level `ASSIGNED_PF` recipient override does nothing unless this handler supplies the value — and is dropped silently if it does not. Fired from **both** planner-reachable signed-upload-url minters: `actions/vault/tax-admin-upload-url.ts` (Sensitive Documents) and `actions/vault/gen-upload-url.ts` (General Documentation).

> **`suppressPf` — one person, one file, one bell (2026-09-09, v820)** *(v: 2026-09-09)*. `notifyPlannerVaultDrop` takes a sixth parameter `suppressPf` (default **false**), and when it is true the assigned PF is dropped from THIS bell — `pfEmail` resolves to `null`, so the recipients are Tracy alone and `dynamic.ASSIGNED_PF` is null. Its only caller-supplied value is the return of **`utils/assess-vault-stamp.ts maybeStampAssessVaultUpload`**, which now returns `Promise<boolean>` — true iff it actually raised that PF's **action-required** *"Tax Assessment PDF added for «client»"* ask about the SAME file. On an ICG (vault-assess group) drop while the assess form is still outstanding the PF therefore gets **ONE** bell, the action-required one, instead of that plus a dismissible FYI beside it (user decision). **Tracy is never suppressed** — she does not receive the action-required bell, so this stays her only signal that a file landed. Every other case (a later ICG drop, a drop once the assess form is in, any non-ICG planner, any member drop through `notifyMemberVaultDrop`) passes false and is byte-identical to before. **This required reordering the two minters: the stamp now runs BEFORE the notify** in both `gen-upload-url.ts` and `tax-admin-upload-url.ts`, where it used to run after; they are independent (one reads/writes tax-plan rows, the other only notifies) and each has its own try/catch, and a throw in the stamp returns false, i.e. "send the ordinary FYI". Gotcha **#481**.

Title: `<Planner Full Name> dropped a document in <Client First Last>'s vault`. Message adds the filename and the section label.

**Three properties differ from every other bell in this doc and are the reason it has its own section:**

1. **It fires at signed-URL MINT time, not on the upload.** The browser PUTs the file straight to storage, so the minter is the only backend touchpoint — a PUT that then fails leaves one slightly early bell. Accepted deliberately for an FYI; the alternative is no signal at all.
2. **Several drops close together make ONE bell (2026-12-09, Portal Backlog #70).** Until then every document drop was its own bell (51 of 111 on live in the 60 days before came within 30 minutes of the one before). Now `notifyByRule`'s `merge` option (`{ withinMinutes, line }`) folds a repeat into the recipient's own UNREAD bell with the same title, link and `client_id` from the last 30 minutes: the bell gains an *Also: "<file>" in <section>.* line and moves back to the top (`created_at` is bumped, so the window runs from the latest drop). A read bell, or one older than 30 minutes, means a new bell. `UPLOAD_BELL_MERGE_MINUTES` and `uploadMergeLine` live in `utils/vault-planner-notify.ts`; the same merge is used by the member drop (`notifyMemberVaultDrop`), the `/vault-upload` bell (`VAULT_requested_doc_uploaded`) and the generic `UPLOAD_tax_return_uploaded` FYI. The action-required tax bells an upload raises keep their own `dedupe: 'unread'`. Every upload path sends its files one after another, so two merges for one person never race. No email goes out per upload.
3. **Admin uploads are excluded in CODE, not by a rule setting.** `resolveCallerPlanner` gates on `isPlannerSession()`, so an admin who also holds a planner login resolves to `null` and fires nothing — mirroring however `middleware/auth.ts` decides the caller's role. **Updated 2026-08-20 (v772):** that decision is now `admin_sessions.login_type`-first — a session minted at the admin portal is silent and one minted at the planner portal fires, *even for the same email*; the old `allowed_admins`-before-`tax_planner_logins` email probe remains only as the fallback for legacy NULL-`login_type` sessions. Gotcha #425.

FYI only: **no clear site, and its title is NOT load-bearing** — it sits outside the tax-track title-prefix clearing chain described above. Live-tested three ways on v738: Team Member → General fires, Tax Planner → Sensitive fires, admin → silent. Gotcha **#393**.

### Cross-pipeline: `/vault-upload` arrivals — Request-documentation links and permanent vault drop links (2026-10-01)

Two kinds of public link land on [`/vault-upload`](../architecture/02-frontend-shell.md) (`VaultUploadPage.jsx`), both `vault_upload_tokens` rows (see [tables/pipeline.md](../tables/pipeline.md)):

1. **Request link** (`section` `sensitive` / `general`) — emailed by an admin's *Request documentation* (`vault_request_docs`); the section is fixed by the row.
2. **Drop link** (`section = 'any'`) — every ADMIN vault page (client, member, specialist, tax planner) shows its vault's one permanent link at the top (`VaultDropLink` → `vault_drop_link_get`, `ADMIN_ONLY`; never on the member's, planner's or specialist's own view). The admin copies and shares it by hand. Anyone holding it can only ADD files — the page lists, reads and deletes nothing, and names no person.

**The page:** `vault_request_upload_context` first (`drop_link`, `needs_section`, the section choices — "Tax Documents" / "General Documentation"); on a two-section drop link the uploader must pick one before a drop. Each file then goes `vault_request_upload_url` (signed PUT URL; bucket + path from the token row, section from the row or — `'any'` rows only — the uploader's pick, via `resolveTokenSection`) → PUT → `vault_request_upload_notify`. Neither kind of link can ever target a specialist's **Showroom Documents** section (`specialist-showroom-docs`, 2026-10-05 — visible to every member who views that specialist in the showroom, and admins): `VAULT_REQUEST_BUCKETS` omits it, and that section shows no Request documentation card.

**What the notify raises:** always the **`VAULT_requested_doc_uploaded`** FYI bell (Tray): *"<name> uploaded requested documentation"* on a request link, *"<name> uploaded documentation"* on a drop link; link per entity (client vault tab, member vault feature tab, specialist detail, or the Tax Planner Search list for a tax planner). **For a CLIENT + Sensitive upload it then also calls `fireUploadNotification`** (`actions/vault/upload-notify.ts`, `{ skipGenericFyi: true }`) — the same notifier as the client portal and `/tax-upload` — so an outstanding *Request Tax Returns* / *Request additional information* is stamped (`tax_returns_received_at` / `additional_info_received_at`) and `TAX_returns_allocate_team_member` / `TAX_additional_info_received` / the planner-review bell fire exactly as for a portal upload (#549). The generic `UPLOAD_tax_return_uploaded` FYI is skipped because the VAULT bell already announced the file. Every other entity/section raises the VAULT bell and nothing else.

### Cross-pipeline: the client's member hears when the client sends the tax team something (2026-12-14, Portal Backlog #41)

Rule **`MEMBER_client_upload`** (area *Uploads*, sort 16, migration `20261214120000`), FYI, `dismissible: true`, pipeline `TAX`. One helper sends it: [`utils/member-client-upload-bell.ts`](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/utils/member-client-upload-bell.ts) `notifyOwnerOfClientUpload(sb, clientId, event)`. It goes to the member who **owns** the client (`clients.member_number`, #592), at that member's **`member_logins.email`** (the address a member session's bell reads) with `forceRecipients` — no login, no bell. Mirrored members (Auto-Mirror included) and corporate leads are **not** told (Jake 2026-12-14). Bell only, no email (Tracy's request said portal notifications). The team bells for the same events are unchanged.

| The client... | Fired from | Member's bell title | Opens |
|---|---|---|---|
| uploads to Sensitive while a plan waits on returns (or within 30 min of the upload that stamped them, so a batch is one bell) | `fireUploadNotification` (`/tax-upload`, client portal, `/vault-upload` client + Sensitive) | *"&lt;client&gt; uploaded their tax returns"* | `/member/client/<id>?tab=vault` |
| uploads while an additional-information request is on a plan | same | *"&lt;client&gt; sent the additional information"* | Vault |
| writes the explanation box on `/tax-upload` | `vault_tax_text_submit` | *"&lt;client&gt; sent the additional information"* | `?tab=tax&program=&plan=` |
| uploads anything else to Sensitive | `fireUploadNotification` | *"&lt;client&gt; uploaded a tax document"* | Vault |
| answers a *Questions for the client* question (file or words) | `bellAnswered` in `actions/tax/client-questions.ts` | *"&lt;client&gt; answered the tax team's question"* | the tax plan |

**Never for the member's own upload:** `member_client_vault_upload_notify` passes `fireUploadNotification(..., { byMember: true })`. Admin and planner uploads never reach `fireUploadNotification`. Several files close together fold into one bell with an *Also:* line (`merge`, the 30 minutes of Portal Backlog #70), which keys on title + link, so each kind keeps one title and one link. The member bell fires in a `finally` after the team bells, so a failure in the team stamping still tells the member, and the helper never throws. The messages promise nothing the member's read-only tax tab cannot show: a classic member does not see *Questions for the client* or the written reply text, so the bell only says the tax team has it. On the test site the bell lands in the clicker's admin bell like every member bell (*TEST - meant for*).

### Cross-pipeline: Jake payment/transfer-failure alerts (2026-06-09)

[`utils/notify-jake-failure.ts`](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/utils/notify-jake-failure.ts) `notifyJakeFailure()` — an alert (deduped) to **`jlatham@elitert.com`** on every detectable money-movement failure, IN ADDITION to any existing notification: revshare Connect-transfer failed (MAP 1/Tax/PIP), MAP 1 quarterly off-session charge failed, Tax implementation charge failed, Specialist bg + license payment failed (`router/webhooks.ts`). **Expanded 2026-06-15** to also cover ACH first-payment bounces (`checkout.session.async_payment_failed`, all pipelines), failed first-payment PaymentIntents (broadened beyond Specialist), Specialist license lapse/cancel (`customer.subscription.updated`/`deleted`), chargebacks (`charge.dispute.*`), refunds + failed refunds (`charge.refunded` / `refund.*`), and rev-share clawbacks (`transfer.reversed`). Gained an `actionRequired` flag (non-dismissible) + `clearJakeFailure`/`clearChargebackOpened` (`clearJakeFailuresContaining` until 2026-12-15) auto-clear — action-required + auto-clear for rev-share/license/disputes, dismissible FYI for the rest.

**Third "share held" sibling: `SPECREV_member_share_held` (2026-08-24)** *(v: 2026-08-24)*. `utils/specialist-revenue-payout.ts` raises a held bell (dismissible since 2026-10-15) through the same helper when a Specialist Revenue **member** line has no payable Stripe payout account — the SpecRev twin of `MAP1_member_share_held` and `TAX_member_share_held`. Its title comes from the shared `memberShareHeldTitle("Specialist Revenue", name, member#)` and is built from the values **frozen on the line**, not the live `members` row, so it reconstructs byte-identically and self-clears (#122) even if the member is renamed between the hold and the transfer. Two clear sites: the successful transfer, and the `$0`-line close (a zero line never reaches the transfer, so that is its only chance). **What is NOT a bell:** the member suspended/paused revenue-share hold shipped the same day notifies **by internal Gmail DRAFT only** (`MEMBERS`/`MEMBER_revshare_held` → Paul, Cc Anton/Tray/Tracy), deduped once per hold episode. It raises no notification row at all, and the held member is deliberately told nothing. **Fourth sibling: `SPECREV_ert_transfer_failed` (2026-09-11)** *(v: 2026-09-11)*. The same engine raises it through the same `notifyJakeFailure` helper when the line's **ERT** leg — the new `ert_share`, forwarded from the VFO Services platform balance to ERT's connected account — fails to transfer, or when `ERT_CONNECT_ACCOUNT_ID[_SANDBOX]` is unset. It is deliberately modelled one-for-one on `SPECREV_transfer_failed`, because it is the same kind of event on the other leg of the same row: one title per request (`Specialist revenue ERT transfer FAILED — request #N`), retried by the nightly sweep, and auto-cleared via `clearJakeFailure` only when a run sends at least one ERT leg and fails none. It has a **third trigger** besides a Stripe failure and a missing secret: a destination whose **transfers capability is not yet active**, detected by a `connectTransfersActive` probe that runs *before* any Stripe call (gotcha #489). Unlike the member leg, **nothing is ever emailed on the ERT leg**: ERT is a sister company, not a payout recipient being onboarded. **Proven in live 2026-09-11:** raised once for request 37 line 86 and auto-cleared on the successful retry.

**A fifth relative, and it is not a `notifyJakeFailure` sibling: `TAX_amended_invoice_not_sent` (2026-09-17)** *(v: 2026-09-17)*. It belongs here because it answers the same question — *who finds out when an automated document does not go out?* — but it routes to the **assigned PF**, not to Jake, and it is a **dismissible FYI** rather than an action-required alert. `utils/tax-amended-invoice-chain.ts` raises it through `insertTaxNotifications` / `taxPfRecipients` whenever `automation_TAX_amendedinvoice` refuses (`ok:false`), throws, or skips for any reason other than the three routine ones — *"fee not amended"*, *"revised invoice already drafted for this amendment"*, *"no email drafted"* — which are the chain working correctly and stay silent. Title *"Revised invoice not sent for &lt;Client Name&gt;"*, message = the reason verbatim, link to the client's tax tab, `dedupe:"unread"` so a redelivered chain or a re-sent decision email cannot stack copies. Nothing clears it automatically: re-issuing the document by hand (`scripts/tax-revised-invoice.ps1 -PlanId N`) is a judgement call, so there is no completing handler to own a clear site (#365 does not apply to an FYI). It is fail-soft in the strongest sense — awaited inside its own try/catch and returning nothing, so it can neither change nor delay the value the chain reports (#176). **Why it exists:** a best-effort chain that refuses is invisible — `console.error` was the only trace, and Petrus Phoa's plan 71 sat refused for **eight days** before anyone knew (**#507**). **NEVER FIRED LIVE** as at 2026-09-17: testing ended before a refusal was provoked.

**Sixth sibling: `FAILURE_tax_deposit_team_share` (2026-09-17)** *(v: 2026-09-17)*. Raised through `notifyJakeFailure` by `utils/tax-deposit-team-share.ts` whenever the **$250 Tax Planning Team share of the $500 tax intake deposit** cannot be forwarded to the planning group's Connect account — the planner has no group, the group has no `stripe_account_id`, its transfers capability is not active (the `connectTransfersActive` probe, #489, runs before the key is spent), Stripe is unconfigured for the mode, or Stripe refused. Seeded by migration `20260917120000_tax_intake.sql` with the shape copied from `FAILURE_tax_planner_share`: area **Payment Failure Alerts**, sort **52**, `kind='bell'`, **`action_required=true`**, `default_recipients ["jlatham@elitert.com"]`, enabled, no delay. The row exists so the alert can be re-routed or disabled from the Notification Editor like every other bell; Jake is also the code default. One title per plan (`Tax deposit team share FAILED — <Client> (<ref>)`), `dedupe:"unread"`, the message carries the specific reason and *"The daily tax sweep will retry."*; `clearJakeFailure` retires it on the successful transfer, whether that comes from a re-saved review Proceed, `tax_allocate_planner` or the sweep's third pass. The rule's stored trigger note was re-worded by SQL at the 2026-09-21 wrap-up to name the review step's Proceed (it had still said Green/Red Light Proceed after the trigger moved — decision 27). Full leg: [tax-intake.md](tax-intake.md#the-250-tax-planning-team-share--the-review-steps-proceed). **Never fired live** — the one live Proceed on 2026-09-18 transferred first time.

**And one with NO rule row: `FAILURE_tax_deposit_docs` (2026-09-17)** *(v: 2026-09-17)*. `utils/tax-deposit-docs.ts` calls `notifyJakeFailure` with this key when a freshly allocated deposit invoice/receipt number is **not found in `document_numbers` after allocation** (#282 — `allocateDocNumber` returns its candidate even when the reservation insert failed); the documents are skipped rather than risk a duplicate accounting number and the confirmation email goes out without attachments. There is **no `notification_rules` row for this key**: `notifyByRule` finds no rule and falls back to the call's `defaultRecipients` — Jake — as an action-required bell that the Notification Editor can neither re-route nor disable. Title `Tax deposit document number not reserved — <Client>`, link to the client's tax tab, nothing clears it (the pair is issued by hand). Never fired.

**And a second with NO rule row: `FAILURE_tax_intake_finalize` (2026-09-18)** *(v: 2026-09-18)*. `router/webhooks.ts` calls `notifyJakeFailure` with this key when the resumable `finalizeTaxIntake` returns `ok:false` or throws on a `paid` intake row — the $500 cleared in Stripe and nothing downstream exists, and a `console.error` is not a notification (#507). Action-required, title `Tax intake finalize FAILED — intake <id>`, link `/admin?tab=automation`, message names the member and the error and says the nightly tax sweep will retry — which it does (pass 4, `paid` rows older than 10 minutes), clearing this title on success; the webhook clears it too on a later successful redelivery. Jake by code default, a decision. Never fired (the forced-failure proof was not run).

### Cross-pipeline: ACH manual bank entry ("verification pending") bells

One family, three pipelines, one shape: an ACH payer who **typed their account and routing numbers** instead of signing in to their bank leaves Stripe holding the money-movement object for micro-deposit verification, and **no money moves** until they enter the deposit code. Each pipeline records that sub-state in a nullable **side column** rather than a status value (**#475**) and raises a **dismissible, `dedupe:"unread"`** FYI so an admin can see the wait rather than reading a healthy-looking row.

| Rule key | Pipeline | Raised by | Default recipients |
|---|---|---|---|
| `MAP1_ach_bank_verification_pending` | MAP 1 payment 1 | `checkout.session.completed`, PaymentIntent `requires_action` | Jake + Tim |
| `TAX_ach_bank_verification_pending` | Tax retainer / final retainer | `checkout.session.completed`, PaymentIntent `requires_action` | Jake + Tim |
| `SPECIALIST_lic_bank_verification_pending` (2026-09-14) | Specialist **licence continuation** | `checkout.session.completed`, subscription's **`pending_setup_intent`** `requires_action` | Tracy |

**The licence arm is the one with an outcome ladder**, because a $0-today subscription resolves through `setup_intent.*` rather than the PaymentIntent lifecycle: `setup_intent.succeeded` clears the stamp and releases the held confirmation email; `setup_intent.setup_failed` / `.canceled` cancels the subscription and raises **`SPECIALIST_lic_bank_verification_failed`**; and in between, sweep tier 7c raises **`SPECIALIST_lic_bank_verification_stalled`** at 3 business days. MAP 1 and Tax deliberately have **no stall sweep** — the checkout-time bell plus Stripe's own reminder emails are their whole coverage. All three licence bells default to Tracy and are wrapped in try/catch, so a bell failure never fails the money write (**#176**).

**The held bells fire once per NEW hold and are dismissible; the member is emailed automatically (2026-10-15, v991-v993)** *(v: 2026-10-15)*. `MAP1_` / `TAX_` / `SPECREV_` / **`PIP_member_share_held`** (new) are all `action_required=false` now. Each engine that parks a member leg at `Awaiting Connect Setup` / `awaiting_connect` (no account, or a half-built one — the `capabilities.transfers` probe, #159/#479) calls `utils/member-held-shares.ts` `recordHeldShareForConnect`, which records the leg in `member_held_shares` and, ONLY when the row is new, emails the member every share waiting for them + the total (`member_share_waiting`, Draft) and raises ONE dismissible bell to Jake linking the engine's Accounting *Held Payouts* pill (*Held - No Payout Account* until 2026-11-19; same section keys) — its message says whether the member was emailed or why not (borrowed lead account, no email on file). Later sweep ticks over the same leg raise nothing, so a dismissed bell stays dismissed (**#625**); the success path still `clearJakeFailure()`s the held title (#122). The ladder (pass 4 of the SpecRev payout sweep): `MEMBER_share_waiting_reminder_email` (2 business days after the ask) and the dismissible `MEMBER_share_waiting_tracy_bell` (4). The 2026-09-09 `connect_setup_email_sent_at` gate is gone (the auto email now stamps that column instead). See [architecture/07-server-chains.md](../architecture/07-server-chains.md).

### 90 Day Plan (MSM) — training bells to the assigned MSM

Area **`90 Day Plan`** in the Notification Editor, pipeline `MSM`, every bell routed to the member's **assigned MSM** (`resolveAssignedMsmEmail` + the `ASSIGNED_MSM` dynamic token) with **`MSM_TEAM_EMAILS`** as the call-site fallback when the member has none, link `/admin?member=<n>&feature=msm_program_holistic|msm_program_partnership&sub=training`. The member-driven FYIs (`TRAINING_tracker_*`, `TRAINING_member_phase_completed`) are listed in [msm-tracking.md](msm-tracking.md).

**`TRAINING_roleplay_outcome_needed` (2026-10-02, v935) — the one ACTION-REQUIRED training bell.** The day after a confirmed Proactive Facilitator roleplay with no outcome recorded, the MSM is asked to mark it Completed or No-show:

```
recipient:   <assigned MSM> (MSM_TEAM_EMAILS fallback)
pipeline:    'MSM'
title:       "Record the roleplay outcome for <Member Name>"
message:     "The Proactive Facilitator roleplay was scheduled for MM/DD/YYYY. Mark it Completed or No-show on the 90 Day Plan."
link:        /admin?member=<n>&feature=msm_program_holistic|msm_program_partnership&sub=training
dedupe:      'unread'
dismissible: false
```

Raised by `runRoleplayOutcomePass`, a pass of the weekday growth overdue sweep (cron jobid 12, 10:00 UTC — see [07-server-chains.md](../architecture/07-server-chains.md)); once per attempt via `training_roleplay_attempts.outcome_bell_sent_at`; skipped when the MSM set the step `Stopped` / `N/A`. **Cleared by title + the plan's own link** (a member in both programs clears per plan) by `training_roleplay_set_outcome`, and by `training_roleplay_confirm` on a reschedule, which also resets the latch so a new date can bell again. The title is load-bearing (#365).

### Client notes — @mentions (2026-11-13)

Typing `@` in any team-side client note box (every phase Notes panel, the Profile **+ Add Note** box, and Edit in the Profile **All Notes** list, in the admin portal and the tax planner portal) lists the team. Picking a name inserts `@Full Name`. Saving bells each person the note newly tags. **Bell only, no email:** team notifications are bells (TEAM_RULES §8).

```
rule:        NOTES_mention (area 'Notes', kind 'bell', FYI, migration 20261113120000_client_note_mentions.sql)
recipient:   each newly tagged person's LOGIN email (allowed_admins.email / tax_planner_logins.email)
pipeline:    'NOTES'
title:       "<author> has tagged you in <client>'s <phase_name> phase"
             "<author> has tagged you in a note on <client>'s profile"   (a Profile note, tab_name 'General Note')
message:     the note text, first 200 characters
link:        /admin/client/<id>?tab=<map1|regular|tax|pip|pft|home>[&program=<n>&plan=<id>][&track=<id>]&note=<note id>
links:       a tax planner / team member gets /tax-planner/client/<id>?tab=tax&program=<n>&plan=<id>&note=<note id>
dismissible: true
```

- **Who can be tagged** (`utils/note-mentions.ts` `loadMentionDirectory`, action `mention_directory_load`): every `allowed_admins` row with `role='admin'`, on every note. Active `tax_planners` (`Tax Planner` / `Team Member`) that have a `tax_planner_logins` row are listed only on **Tax Priorities** notes, because the tax plan is the only client page their portal opens. One list, deduped by lowercased email, Admin first.
- **The server decides.** The page sends `mentions: [emails]` with `add_client_note` / `update_client_note`. `processNoteMentions` keeps only emails in the directory for that note's tab (at most 20) and ignores anything else, including names typed in the text. The result is stored in `client_note_mentions` ([tables/clients.md](../tables/clients.md)).
- **Who is belled:** only people this save ADDS (diffed against `client_note_mentions`), never the author (`auth.session.email`). Re-saving an unchanged note bells nobody. A name taken out of the text is untagged (its row is deleted). Delete sends nothing.
- `forceRecipients: true`, so the Notification Editor can switch the rule off but cannot re-route it.
- **Fail-soft:** a mention or bell failure is logged and never fails the note save.
- **Member notes never tag.** The member actions (`member_client_note_*`, `tax_direct_note_add`) call `addClientNote` with an `author` and skip mentions. The member portal shows `@Name` as plain text, and `client_notes_load_shared` returns no mention data.
- **The link opens the note.** `?note=<id>` (`ClientDetail` `initialNoteId`) makes the track view expand the note's phase and its Notes panel (`useOpenLinkedNote` in `PhaseNotes.jsx`), or scrolls the Profile list to it (`useScrollToLinkedNote`). PIP notes are not per meeting (#386), so a PIP note opens once a meeting is opened.
- On the test site every bell goes to the tester with the `TEST - meant for:` line, so a planner's planner-portal link only shows on live.
- **Replies (2026-12-09, Portal Backlog #85).** A reply tags the same way and its link carries the reply's id, so the thread opens with that reply in view. **@tags are the only note bells:** a reply bells nobody who is not tagged, not even the first note's author. If a note link ever lands on the Profile, the page opens the note where it lives (`ClientDetail` `noteHome` / `openNote`).

### Portal Backlog (2026-11-17)

Six FYI bells for the team, never email (TEAM_RULES §8), area **Portal Backlog**, pipeline `PORTAL_BACKLOG`, link `/admin?tab=portal_backlog&request=<id>`: `BACKLOG_new_request` (the superadmins), `BACKLOG_approved` / `BACKLOG_denied` / `BACKLOG_ready_to_announce` (the requester; "Your portal request is done" since 2026-12-03), `BACKLOG_assigned` (the new assignee), `BACKLOG_done_following` (the item's Also tell list, 2026-12-03). `bellAdmin` (`actions/portal-backlog/shared.ts`) sends each with `forceRecipients`, never to the actor and never to an address no longer in `allowed_admins`. Titles and triggers: [flows/portal-backlog.md](portal-backlog.md) *Bells*.

## Step 3 — Mark read (single)

**Handler:** `mark_notification_read({notification_id})` ([NotificationBell.jsx:41](src/components/NotificationBell.jsx) → `actions/notifications/mark-read.ts`). UPDATEs `notifications.read=true` for one id. An action-required row (`dismissible=false`) is refused (400) unless the call carries **`confirm_action: true`** (2026-11-25), which only the **Clear** button's second click sends (*Are you sure?* → *Yes, clear*; `src/components/shared/ClearActionButton.jsx`, in the bell and on the Notifications page, for everyone with a bell). A row click, *Mark all read* and *Clear selected* never send it. A one-off ask cleared by hand does not come back; a bell a sweep raises again (a failure, a held share) can return on its next run. A clear by hand is logged, not stored.

## Step 4 — Bulk clear (per-client, by handlers)

Two handlers clear all unread notifications for a `client_id` after the admin completes a follow-up:

| Handler | Where | Effect |
|---|---|---|
| `automation_PCADMIN_pricing` | [actions/pipeline/pcadmin-pricing.ts:33-38](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/actions/pipeline/pcadmin-pricing.ts) | `UPDATE notifications SET read=true WHERE client_id=<id> AND dismissible=false AND read=false` |
| `automation_PCADMIN_extrameeting` | [actions/pipeline/pcadmin-extra-meeting.ts:163-168](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/actions/pipeline/pcadmin-extra-meeting.ts) | same |

**CORRECTED 2026-08-18 — both clears carry `dismissible=false`** (the row above previously showed them as clearing by `client_id` alone). Only action-required rows are swept; a PF's dismissible FYIs for that client survive for them to clear themselves. Neither clear is pipeline-scoped, so an action-required TAX/PFT bell for the same client is swept too — a known blunt edge, not a fix made here.

This avoids leaving the "client chose Yes" notification in the bell after the admin actually completes the pricing form.

> **The "Reached out?" stall checkbox now clears its step's bells too (2026-08-18).** `automation_stall_ack` ([actions/automation/stall-ack.ts](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/actions/automation/stall-ack.ts)) used to only stamp a `*_pf_ack_at` column that nothing read. Checking the box (`ack !== false`) now ALSO marks read every unread bell belonging to that step — the reach-out stall bell, plus the step's "requested extra meeting" bell where one exists — **regardless of `dismissible`**, across all seven pipelines (MAP 1 / TAX / advisor / accountant / specialist / PFT / regular). Scoping: client pipelines by `pipeline + client_id + read=false + title suffix` (TAX additionally by the link's `&program=<id>`, REGULAR additionally by the priority name quoted in the message, because one client can hold several plans/tracks minting identical titles); onboarding pipelines by `pipeline + read=false + link LIKE '%onboarding=<id>' + title suffix`, since those bells carry `client_id NULL`. Extra-meeting coupling is narrow, and the four mint sites do **not** share one wording — MAP 1 / advisor / accountant end in `requested extra meeting`, TAX ends in `requested extra meeting (tax)` ([final-decision.ts:159](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/actions/tax/final-decision.ts)) — so each is listed as its own literal. MAP 1 `c14` and TAX `tax_decision` own theirs outright; advisor/accountant mint ONE bell serving all three steps, so it clears only when the row's `extra_meeting_stage` equals the stall being acked. The TAX extra-meeting bell's other clear site, `actions/tax/extra-meeting.ts:46-51` (fired when the admin records the meeting outcome), reads EVERY unread TAX row for the client — far blunter; the stall-ack clear is narrower and the two are idempotent together. The clears are **fail-soft** (logged, swallowed — the ack write must never fail because a clear did), and **unchecking is one-way**: it nulls the ack column and restores nothing. Every sweep that mints a stall bell now also filters `.is("<stall>_pf_ack_at", null)`, so a checked box is a genuine satisfied-on-fire guard rather than something the next nightly tick undoes. The matched title fragments are copied byte-for-byte from the insert sites — **these stall titles are now load-bearing strings** on the same terms as the tax hand-off prefixes above.

> **The narrower, and now more common, form is a TITLE-PREFIX clear.** An action-required row (`dismissible=false`) is cleared by its completing step (the by-hand Clear of 2026-11-25 is the person's override, never a substitute for a clear site), so its completing handler must write `read=true` itself — and where several such bells can coexist for one client, the write is scoped by **pipeline + `client_id` + `dismissible=false` + `read=false` + `title ILIKE '<prefix>%'`** rather than by client alone. The **tax-track hand-off chain** is the largest instance: **eleven fixed prefixes** cleared from `allocate-planner`, `save-task`, `ready-for-tax3`, `deposit-refund`, `save-assess-form`, `presentation-schedule`, `presentation-sweep`, `highlevel-meeting-confirm` and `postreview-decision` (the two vault fire sites share one prefix; the Tax 4 extension of #170 added three more; the #400 vault hand-off added an eleventh, the only one not registered in `tax-review-bell.ts`) — which makes those titles load-bearing strings — reword one without moving its clear and the bell becomes permanent. **The authoritative prefix → clear-site map lives in [`utils/tax-review-bell.ts`](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/utils/tax-review-bell.ts)'s header**, which also owns the clear helpers every one of those handlers calls. Two consequences worth internalising: **a bell whose instruction is already satisfied is never minted** (nothing would clear it), and **a rule row's `action_required` column does not create or remove this behaviour** — only the call site's `dismissible:false` does. See [tax-planning.md § In-app notification CLEARS](tax-planning.md#in-app-notification-clears-targeted-update-readtrue) and gotcha **#357**.

## Tables touched

- **Read:** `notifications`.
- **Written:** `notifications` (insert + read flag updates).

## Downstream chains

**None.** Notifications are purely informational.

## Auth

- `load_notifications` LEFT `ADMIN_ONLY_ACTIONS` on 2026-09-21 (it had been there since the gate existed): admins, tax planners and members may read — a `tax_planner` or `member` session only its own rows (`OWN_EMAIL_ONLY_ROLES`, `recipient = session.email`; for a member that is `member_logins.email`, #519).
- `mark_notification_read` left with it — a planner or member may mark only a row addressed to them, an admin only their own and the shared ones (anything else 404s).
- `load_notifications_page` / `mark_notifications_read` (the page + bulk clear) stay `ADMIN_ONLY_ACTIONS`.
- The handler that *inserts* (`automation_PCADMIN_finaldecision`) is public-token-authed (no session required), so the insertion is gated by knowing a valid `c15_token`.

## Failure modes

1. **Polling load on expired session** — every 60s (visible tabs only, since 2026-10-02; it was 30s and ran in hidden tabs, ~40% of all API calls) the bell calls `load_notifications`. If the admin's session expired since the page loaded, the next poll returns 401 → triggers global redirect → admin gets bumped to login mid-session. Documented in [04-auth-and-sessions.md](../architecture/04-auth-and-sessions.md).
2. **Mark all read race** — the "Mark all read" UI iterates with `Promise.all(notifications.map(n => callApi('mark_notification_read', ...)))`. With 20 items that's 20 parallel HTTP requests. If any one fails, the bell still clears in UI but the row stays unread server-side. Refresh would re-surface it.
3. **No dedup** — multiple `Yes` decisions for the same client (e.g., admin re-runs the flow, or test data) insert duplicate notifications. The bell shows them all.
4. **Hardcoded LIMIT 20** — if more than 20 unread notifications accumulate (which would imply admin neglect), the oldest are silently dropped from view. They still exist in the table; admin must mark some read to surface the rest.

## Open questions

1. **Member notifications** — the schema and `load_notifications` filter both contemplate per-email recipients, but no insertion path uses that. Was member-side notification a planned feature?
2. ~~**Cleanup** — read notifications are never deleted. The table will grow indefinitely. No retention policy observed.~~ **ANSWERED (2026-07-10):** read rows are hard-deleted after 90 days by the daily `automation_NOTIFICATIONS_purge` cron (`notifications-purge-daily`, jobid 15, 10:30 UTC). See the banner at the top of this file.

## Not here: per-client and per-member email Cc

**In-app bell recipients and email recipients are different mechanisms and this doc covers only the first.** There are now TWO Additional-Contact mechanisms and **neither touches a bell**:

- **Client contacts** (since 2026-08-20). `client_contacts.cc_on_emails` adds a **per-client leg to EMAIL recipient resolution** — `loadAdditionalContacts` → `resolveTemplateRecipients`'s `extraCc` parameter — and can be folded into the `[Client First]` body salutation. Login-setup / password-reset emails and the planner-facing assess reminders are deliberately excluded; the `send_mode=true` vault documentation request is wired and **real-sends**.
- **Member contacts** (since 2026-09-16). `member_contacts.cc_on_emails` is resolved **centrally inside `resolveTemplateRecipients`**: whenever the member's own email lands in **To or Cc** (never Bcc) of any templated send, their flagged contacts are appended to Cc. Admin-managed, one switch, no greeting toggle. Opted out of on the five credential handlers via `options.skipMemberContacts`.

**No bell recipient is affected by either**: an additional contact — client or member — never receives a notification, never appears in `notification_rules.default_recipients`, and never clears an action-required bell. **Member contacts are email-only, exactly like client contacts.** Full mechanism → [additional-contacts.md](additional-contacts.md).

## Cross-references

- Notifications table: [../tables/notifications.md](../tables/notifications.md)
- The two handlers that insert/clear: [contract-and-payment.md](contract-and-payment.md#step-3a--client-clicks-decision-button-on-decide-undecided-path-only)
- Action catalog: [../architecture/05-api-action-catalog.md](../architecture/05-api-action-catalog.md)
