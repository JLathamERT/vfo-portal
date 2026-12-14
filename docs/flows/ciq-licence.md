# CIQ licence — the $25/month Premium client portal (portal licensing L4)

> Flow of record for the member's per-client Premium portal licence. Plan + decisions: [../plans/portal-licensing/README.md](../plans/portal-licensing/README.md) §3 L4 (decisions 35-58). Tables: [../tables/ciq.md](../tables/ciq.md) (`member_portal_billing`, `ciq_licence_subscriptions`) and [../tables/tax.md](../tables/tax.md) (`client_portal_licenses`, `source='ciq'`). Webhook block: [../architecture/07-server-chains.md](../architecture/07-server-chains.md) *VFO Portal CIQ licence*. Built 2026-10-16 on `claude/vfo-session-starter-474d85`. *(v: 2026-10-16)*

## Switches

- **`ciq_licence`** (shown as the **Premium portal, $25 a month**, inside the Feature Switches card *VFO Client Portal* since 2026-10-19 — the card flips it with `portal_licensing`, `client_basic_portal` and `tpom_additional_benefits`; new subscriptions' Stripe description reads `VFO Portal - Premium portal - <client>`, invoices and receipts numbered `INV-PREM` / `REC-PREM` since 2026-11-02 (`INV-CIQ` / `REC-CIQ` before — issued numbers never renamed); **On for all since 2026-11-02**; **renamed Standard → Premium 2026-10-28** — the Stripe product `vfo_portal_ciq_licence` is named *VFO Portal - Premium Portal client license*, and `ensureCiqProduct` renames an older-named product on its next use; the stored tier value stays `standard`), keyed on the client's OWNER. It needs **`client_basic_portal`** on too — the Basic / Premium split only exists under L2. Every member action refuses (403, `FEATURE_OFF_MESSAGE`) unless BOTH are on for the caller. Off = exactly the pre-L4 behaviour: no `ciq_licence` key in any payload, no My One Page Plan tab.
- **`members.ciq_enabled`** is the MSM's "member drives CIQ" switch (decision 37). While `ciq_licence` is on for a member, the admin CIQ Settings toggle reads *Member drives CIQ (training complete)* (`ciq_load_settings` returns `ciq_licence`). While `ciq_licence` is **On for all**, every member INSERT writes `ciq_enabled=false` (`utils/feature-flags.ts newMemberCiqFields`: `members/add-full.ts`, `advisor/create-member.ts`, `accountant/create-member.ts`, and `members/profile-save.ts` for a brand-new member only). Existing members are never touched.

## What the client gets

| Tier | How | What |
|---|---|---|
| Basic | default; the member does the CIQ for free | Showroom only. Recorded as ONE `client_portal_licenses` row `source='ciq'`, `tier='basic'`, `amount 0`, `ends_on NULL` (decision 47), written fail-soft by `ciq_create` / `ciq_add_client_and_create` the first time a CIQ is started while the switch is on (`recordFreeCiqLicence`). Never lights Premium. |
| Premium | the member turns on the $25 (or the client holds a tax licence) | Vault + **My One Page Plan** (read-only, latest + history, never the answers — decision 41; `client_ciq_plan_load`, from the session only). A month is Premium only when a PAID `client_portal_licenses` row (`source='ciq'`, `tier='standard'`, the invoice's billing period) covers today. |

**2026-10-20:** the member client screen's One Page Plan card and its action `member_mirrored_ciq_plan_load` were retired — no member (owner or L5 mirrored) sees a One Page Plan card on the client Profile tab; the owner reaches the CIQs through the client page's CIQ tab. `client_ciq_plan_load` (the client's own *My One Page Plan*) is unchanged.

**Save as PDF (2026-12-14, Portal Backlog #44):** *My One Page Plan* (`OnePagePlanView.jsx`) has a one-click **Save as PDF** at the right of the Latest Version / History pills ("PDF" on a phone). It saves the version on screen, the latest or the history version the client has open (grey on History until one is open), as `One Page Plan - {client} - {YYYY-MM-DD}.pdf`, built in the browser from the `client_ciq_plan_load` answer already on screen (`saveClientPlanPdf` in `shared/ciqPdf.js`). Only the plan on screen, never the answers. The member's copy with sections: [ciq.md Step 10](ciq.md#step-10--save-as-pdf-2026-12-14-portal-backlog-44).

## The member's card (member client Profile tab → CLIENT PORTAL → *Premium portal - $25/month*)

`msm_load_client_home.ciq_licence` = `utils/ciq-licence.ts ciqLicenceView` (never for a mirrored viewer; admins see the card **read-only**, decision 6). States:

| State | Means | Buttons |
|---|---|---|
| `covered` | an active TAX licence — no charge (decision 40) | none |
| `handover` | a paid $25 month is running out and the client's tax licence starts when it ends (row `ending`, `ended_reason='tax_licence'`, 2026-10-22) — *"The $25/month Premium portal runs to the end of the month already paid, [date], then stops - no further charge. From then it is included with [client]'s tax planning until [date]."* | none (Keep it on is refused server-side, 409) |
| `basic` | no open subscription | *Turn on Premium portal* (greyed until portal access is sent — decision 48) |
| `processing` | active/ending but NO paid month covers today: a bank payment clearing (first month, a monthly bank renewal, or a payment just restarted on a new method), or a card payment seconds from confirming | none |
| `active` | paid month covers today | *Turn off*, *Change payment method* |
| `ending` | turned off; runs to the end of the paid month (decision 39) | *Keep it on*, *Change payment method* |
| `past_due` | a payment FAILED (`payment_failed_at` set) | *Update payment method*, *Turn off* |

After a return from Stripe (`?ciq_licence=done` / `?ciq_billing=done`, read once then dropped from the URL) the webhook usually lands a few seconds AFTER the page (#631), so the card shows *"Updating… This page updates on its own"* and polls `member_ciq_licence_status` every 3 s for up to 90 s (also while a card payment is `processing`) — nobody is asked to refresh (Jake, 2026-10-16). Back to Clients from a freshly loaded page goes to the list, never back into Stripe (history `idx`).

## Money

- **One Stripe customer per member** (`member_portal_billing`, per account + mode) and **one subscription per client** on it (decision 35). VFO Services account for now (decision 36), sandbox from the environment, account from the **TAX** `pipeline_sandbox_config` row. Every Stripe-visible text reads `VFO Portal - …`.
- **Price:** card = $25 + 2.9% + $0.30 = **$26.06**; bank = **$25.00** (decision 51, `ciqChargeCents`). Bank is Stripe sign-in only (`verification_method=instant`, #491) — first payment charged at once.
- **Turn on** (`member_ciq_licence_start`): refuses a foreign / mirrored client (403), no login (400), a tax-covered client — a tax licence running OR queued, `liveTaxLicenceWindow` (409 + `covered_until`), an open subscription (409). A saved method → the subscription is created off-session on the fixed product `vfo_portal_ciq_licence` (idempotency `ciq-lic-<row id>`); none (or a decline) → the token page **`/portal-license-pay`** (card / bank tiles, PUBLIC `portal_license_pay_load` / `_checkout`, the row's `checkout_token` is the whole credential, #310) → Checkout `mode=subscription` → back to the member client page.
- **Turn off / Keep it on**: `member_ciq_licence_stop` / `_resume` = `cancel_at_period_end` true / false.
- **Every paid month** writes the licence row (claimed by the unique `stripe_invoice_id`; resolved by the STORED subscription id, falling back to the subscription's own `ciq_subscription_row_id` metadata because Stripe can send `invoice.paid` before `checkout.session.completed`, #630) and chains `automation_PORTAL_ciq_licence_invoicereceipt` — the house INV-/REC-PREM-<member client ref> pair (CIQ before 2026-11-02) + email 319 (decision 46). A first bank payment also sends 320 at submit (#287).
- **Change / Update payment method** (`member_portal_billing_update_card {client_id, method}`): the member picks card or bank IN THE PORTAL first; the panel warns that it changes **ALL** of their Premium portal subscriptions, how many, and the new monthly amount (Jake, 2026-10-16). Checkout `mode=setup` for that one method → `ciqBillingUpdateCompleted` makes it the customer default and moves EVERY billed subscription (active / ending / past_due): sets `default_payment_method`, re-pins `payment_settings.payment_method_types` (#627), re-prices onto `vfo_portal_ciq_licence` when the price changes (#626). An overdue month on a NEW price is voided and restarted today (`billing_cycle_anchor=now`, so that client's date moves); on the SAME price it is retried on the new method. A restarted / retried month clears the failure and reads `processing`. Stamps `member_portal_billing.methods_moved_at` (what the card polls for). Anything Stripe refuses → `FAILURE_ciq_licence` bell to Jake.

## A failed payment (Jake, 2026-10-16: emails only, no bells)

1. `invoice.payment_failed` → row `past_due`; **once per invoice** (the invoice id is claimed in `failure_notified_invoice_id` before sending, #611 — Stripe re-sends the event on every retry) → email **321** `MEMBER_ciq_licence_payment_failed` (Update payment method button → the member client page; *"updating it once fixes every one of them"*). Stamps `payment_failed_at`, `failed_amount`.
2. **2 business days later**, still `past_due` → ONE reminder, email **323** `MEMBER_ciq_licence_payment_failed_reminder`. Run by the daily membership sweep (**pass 6**, inside the ET business-hours window, #552) through `utils/ciq-licence-reminder.ts`; `automation_PORTAL_ciq_payment_reminders` (PUBLIC, service-role ONLY) runs that pass alone, without the sweep's money passes.
3. A paid invoice clears `payment_failed_at` / `failure_reminder_sent_at`. Stripe's own `past_due` status no longer flips a row back to past_due unless a failure is on record — a replacement bank payment keeps the subscription past_due at Stripe for 3-5 days (#628).

The paid month already covers the client until its `ends_on`, so a renewal failure drops them to Basic at the renewal date; a member with several clients gets one failure email per client as each renews (they share one method, so one update fixes all — option 1, Jake).

## A tax licence takes over (decision 40, changed 2026-10-22 — Jake)

`tax/invoice-receipt.ts`, only when `grantTaxLicence` returns **`granted`** (never `already` — a later payment on the same plan must not stop a $25 turned on after the tax licence ended) → `utils/ciq-licence-supersede.ts supersedeCiqLicence(client, taxYear)`. The tax year itself always costs the full $300 at the retainer payment ([tax-planning.md → Client portal licence](tax-planning.md#client-portal-licence-direct-unit-4--portal-licensing-l1-2026-09-28)).

- **Hand-over — a PAID $25 month covers the payment day** (`paidCiqMonthEnd`): `grantTaxLicence` starts the tax year on that month's end, and the subscription is set to stop there — `cancel_at_period_end` at Stripe, row `ending` + `ended_reason='tax_licence'`. Nothing is refunded because nothing more is charged. The member card reads `handover`; `member_ciq_licence_resume` refuses (409); a payment-method move keeps the hand-over; the `.deleted` webhook at the period end keeps `ended_reason='tax_licence'` (2026-10-22: sandbox subscription row 5, Test Client 62, LIVE-PROVEN — year 11/22/26-11/22/27, $300).
- **Anything else open** (a failed payment, a first bank payment still clearing, a payment page still open): stopped AT ONCE as before — claimed `superseded` first (so the `.deleted` webhook finds it settled), the subscription cancelled (no proration, no refund) or the Checkout expired; the tax year started today. Code-only.
- A row already handing over (`ended_reason='tax_licence'`) is skipped, so a second retainer queued behind the first never touches it.
- A Stripe refusal leaves the row as it was and bells Jake (`FAILURE_ciq_licence`).

Email **322** `MEMBER_ciq_licence_superseded` where a subscription was billing: *"…includes the Premium client portal from [COVERED FROM] until [COVERED UNTIL]."* + `[STOP SENTENCE]` built by the code — *"Your $25/month Premium portal licence for [Client First] runs to the end of the month you've already paid ([date]) and then stops, so you won't be charged for it again."* on a hand-over, *"We've stopped your $25/month Premium portal licence for [Client First], so you won't be charged for it again."* otherwise (migration `20261022160000`). `draftCiqMemberEmail` substitutes the caller's tokens FIRST so a value may carry `[Client First]` (#657).

## Emails (all **Send** since 2026-11-02, migration `20261102150000`; every subject ends ` - [Recipient Name]` = the member, `withSubjectName`; To member, Cc Tracy `tnmiller`, Bcc Paul + Anton; the member's Cc-flagged Additional Contacts join centrally)

| id | Template | When |
|---|---|---|
| 319 | `MEMBER_ciq_licence_invoicereceipt` | every paid month, with the INV + REC PDFs |
| 320 | `MEMBER_ciq_licence_ach_confirmation` | first month paid by bank, at submit |
| 321 | `MEMBER_ciq_licence_payment_failed` | a failed invoice, once |
| 322 | `MEMBER_ciq_licence_superseded` | a new tax licence takes over a billing $25 (hand-over at the paid month's end, or stopped now) |
| 323 | `MEMBER_ciq_licence_payment_failed_reminder` | 2 business days after 321, still unpaid |

**My Progress in the Premium list (2026-10-29, Jake).** 319's *"…on the Premium VFO client portal: [PROGRESS_ITEM]their One Page Plan, their Client Vault and the VFO Showroom"* and 320's *"(…[PROGRESS_ITEM]their One Page Plan and Client Vault)"* (migration `20261029130000`): `progressItem()` (`utils/ciq-licence.ts`) fills *"My Progress, "* only while `client_case_progress` is on for the member, else nothing. The member card's Basic line follows the same rule — *"The Premium portal adds My Progress, their One Page Plan and Client Vault"* — through `ciq_licence.progress_tab`, set inside `ciqLicenceView` so every action reply carries it. 321 / 323 (*"files are kept"*) are unchanged.

**Bells:** only `FAILURE_ciq_licence` (Jake — a Stripe refusal on supersede or a method move) and the reused `FAILURE_ach_first_payment` (a paid month whose INV/REC numbers could not be reserved). Nothing to the member or the team.

## Security

Every member action sits in NO gate list and is fenced in-handler: member caller only (admins read, never write), `denyIfNotOwnClient` on `auth.callerMemberNumber` (a mirrored member is refused, #601), then both switches. `client_ciq_plan_load` is in `CLIENT_ALLOWED_ACTIONS` and reads only `auth.callerClientId`. **Since 2026-10-28 (portal licensing L6) a TIER 1 member cannot give a client the Premium portal:** `member_ciq_licence_start` / `_stop` / `_resume` and `member_portal_billing_update_card` are in `MEMBER_TIER2_ACTIONS` (403 while `member_tiers` is on for them) and the member card's $25 section is hidden on their own clients. The two tables are RLS deny-all. Probe: `scripts/probe-l4-ciq-licence.ps1` (writes nothing).

## Owed at go-live

319-323 SEND since 2026-11-02 (discharged); the switch went On for all 2026-11-02 after a sandbox click-through on 59524 (Portal Testclient: Premium on / invoice + receipt / off, then a new tax plan's paid retainer handing the paid month over to the tax year, 322 sent). Decision 38 (any revenue-share change when a member drives CIQ) is OPEN; the first LIVE subscription should show no `cancel_at` (the sandbox dashboard's 90-day "Auto-cancels" is display-only, #629). The tax takeover is LIVE-PROVEN in sandbox (2026-10-16, Test Client 1457 / plan 280: tax row granted, the $25 cancelled at Stripe, the row stayed `superseded` through the `.deleted` webhook, 322 drafted, no failure bell).
