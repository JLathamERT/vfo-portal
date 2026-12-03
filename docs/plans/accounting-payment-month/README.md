# Accounting: file every payment in the month it was made

Plan of record (TEAM_RULES §6). Started 2026-12-03 (Jake). Planned on `claude/accounting-payment-month-date` (react, plan only); built on `claude/accounting-payment-month-plan-ee4f8f` (react) and `claude/accounting-payment-month-plan-fd916b` (edge).

## What Jake wants (2026-12-03)

Every Accounting money screen files a payment under the date the payment was **made**: the day the payer paid or submitted it, even when an ACH payment clears the month after. A **bank transfer or a check** is filed under the date the money **arrived**, which the admin types when marking it received or cleared.

## Decisions (do not re-open)

| # | Decision | Date |
|---|---|---|
| 1 | ~~Past payments are fixed too: fill the made date for past ACH payments from Stripe (the PaymentIntent / Checkout creation time), even though old months' totals move~~ Replaced by decision 7 | 2026-12-03 |
| 2 | Checks (MAP 1, Tax retainer) are filed by the date the money arrived, typed at Check cleared, like bank transfers | 2026-12-03 |
| 3 | All screens in one change (Payments, Specialist Revenue incl. Reconciliation, IAG Inter-Company, Holistic / Tax / PIP, Implementation, Background Checks, Licence, SDP ATSG, GC and Events on Payments) | 2026-12-03 |
| 4 | Only WHERE Accounting files a payment changes. Invoice and receipt dates, renewal dates, charge schedules, reminder ladders, payouts and every latch stay as they are | 2026-12-03 |
| 5 | The made date is stamped only when empty, so a redelivered Stripe event never moves it (#327) | 2026-12-03 |
| 6 | The backfill fills ACH rows only: a card's fallback date already is when it was paid, and checks / bank transfers keep their click date, so writing those changes nothing. MAP 1 takes its own dates (payment 1 `pay1_date`, 2-4 `pay{N}_date`); the rest come from Stripe. Legacy-migrated, sandbox, tracking-only, Growth-Credit-paid and Money Mapping rows are left alone. Live: dry run shown to Jake first | 2026-12-03 |
| 7 | **The rule applies from the release on only** (backend v1169). Past payments stay in the month they were filed in: the backfill was undone on live. Exceptions set by hand: two SpecRev payments in November (a bank transfer that arrived Nov 12, an ACH submitted Nov 30), and the seven bank payments still clearing at the release pinned to December, the month they clear in (Issue #709) | 2026-12-03 |

## Steps

| Step | What | Status |
|---|---|---|
| 1 | Schema: one nullable "made" timestamp per table that lacks one (list below). Show Jake the DDL, test site first, file committed (#196); deny-all RLS untouched (existing tables) | on the test site 2026-12-03 (`20261203210000_accounting_payment_made_at.sql`, 20 columns); on live 2026-12-03, before the backend release (v1169) |
| 2 | Stamp it: card success and ACH start in `router/webhooks.ts` and the off-session sweeps (MAP 1 2-4, membership, SDP ATSG, Tax final retainer: stop relying on the column the clear overwrites) | written 2026-12-03, on `vfo-admin-api-jake`; not yet exercised (Stripe events reach the shared backend only: step 6) |
| 3 | Arrival date: `specialist_revenue_confirm_received`, `automation_CONTRACT_checkcleared`, `automation_TAX_checkcleared` take a typed date (default today, never future); the Mark received / Check cleared buttons ask for it. Prefill a bank transfer from the house-account deposit Stripe shows, when one matches | written 2026-12-03 (`arrived_on`, `utils/arrival-date.ts`, `shared/ArrivalDateDialog.jsx`; prefill = newest house deposit of the exact amount still wholly unused); passed on the test site 2026-12-03 (MAP 1 P2, Tax retainer, SpecRev house transfer incl. the not-funded path) |
| 4 | File by it: every loader and panel listed in the map below; also fix `holisticShared.jsx` `inPeriod` reading a date-only value as UTC midnight (the 1st lands in the previous month in US time) | written 2026-12-03: every loader and panel reads `<made> \|\| <old date>`; Payments months in US Eastern (`lib/dates.js` `easternMonthKey`); `inPeriod` + the six Holistic / Tax / PIP year lists use `yearOf`; the per-client and per-member Payments tabs follow (shared row builder); passed on the test site 2026-12-03 (Payments, SpecRev Revenue, Holistic and Tax Revenue file the step-3 payments in November; the other money tabs load unchanged). Note: Payments leaves out sandbox SpecRev and Tax Revenue leaves out sandbox plans, as before |
| 5 | Backfill past rows (decision 1, narrowed by decision 6): the one-time action `accounting_made_at_backfill` | built 2026-12-03, passed on the test site (dry run, write, re-run = `already_set`, no key = 401). On live 2026-12-03: dry run shown to Jake (77 rows, 10 move month), written, then **undone the same day** (decision 7). The action stays in the code, unused |
| 6 | Test on the test site: card, ACH started then cleared later, bank transfer marked with an earlier date, check cleared with an earlier date, a redelivered event | passed on the shared test backend 2026-12-03: membership sweep card (made at success) and ACH (made at start, kept at clear); SpecRev pay link card (made at the PaymentIntent's creation), failed ACH (made cleared), a resent `payment_intent.succeeded` (made unchanged). Bank transfer / check with a typed date passed in step 3. Not exercised: the Tier 1 month-1 copy and a recurring SpecRev / licence invoice |

## How the made date is stamped (step 2, 2026-12-03)

- `utils/made-at.ts`: `madeAtIso` takes Stripe's own clock (the PaymentIntent's `created`, then the event's), `stampMadeAt` writes only while empty.
- A failed payment (an ACH that fails, a declined pull) clears its made column, so the retry that pays stamps its own moment.
- A hand-keyed bank account (micro-deposits) counts as made at checkout, when the payer submitted it.
- Recurring SpecRev and the specialist licence: the invoice's `finalized_at` (when Stripe charges it).
- Tier 1 month 1: the onboarding's `payment_made_at`, copied onto the opening `member_payment_schedule` row at Create.
- No made date (readers keep their paid date): Money Mapping, Growth-Credit-paid membership rows, legacy-migrated rows.

## The backfill (step 5, 2026-12-03; unused since decision 7)

- `actions/payments/made-at-backfill.ts`, PUBLIC and service-role only (`serviceRoleRefusal`), run from SQL like the sweeps: `net.http_post` to `vfo-admin-api` with the Vault `cron_api_key` and `{"action":"accounting_made_at_backfill","dry_run":true}`, then read `net._http_response`. `dry_run` defaults to true; `include_sandbox:true` only on the test site.
- Per row it returns the slot, the date the row files under now, the made date it found, both months (US Eastern) and the outcome (`would_write`, `written`, `already_set`, `not_ach`, `no_source`, `not_found`, `error`); a summary per slot counts them and the month moves.
- Sources: MAP 1 its own dates at 17:00 UTC; tax retainer / final retainer, PIP, onboarding deposit and fee, BG, SpecRev one-off, membership, SDP ATSG, events: the PaymentIntent's `created`; recurring SpecRev and the licence: the invoice's `finalized_at`; Growth Credits: the Checkout Session's PaymentIntent, only when its charge was a bank payment.
- Writes only while the column is empty. Undo = set the made columns back to NULL; every reader falls back to its old date.

## The map (2026-12-03, verify before relying on it — #399)

**Frontend month logic:** `components/payments/AllPaymentsTab.jsx` `monthKeyOf`; `components/admin/specialistRevenueShared.jsx` `requestDate` = `payment_completed_at || payment_requested_at || created_at`; `components/admin/holisticShared.jsx` `inPeriod` (the UTC bug).

**Already have a made date:** MAP 1 payment 1 (`pay1_date` = submit; a check's `pay1_date` = day recorded), Tax retainer (`retainer_date`), Tax implementation (`implementation_charge_date`), tax intake deposit (`deposit_processing_at`).

**No made date for ACH today:** `specialist_revenue_requests` (one-off; recurring has `created_at` at `invoice.finalized`), `pipeline_map1` payments 2-4 (`pay{N}_date` is the schedule), `client_priority_tracks` (PIP), `advisor_onboarding` / `accountant_onboarding` (deposit and fee), `specialist_onboarding` (bg), `specialist_bg_requests`, `member_payment_schedule`, `gc_transactions` / `gc_orders`, `event_orders`, `sdp_atsg_payments`, `client_tax_plans` final retainer (`final_retainer_charge_date` is overwritten with the clear date in the webhook). `specialist_license_payments` has no row until cleared (`paid_at` = Stripe's paid time).

**Where each screen takes its date today:**
- Payments: `actions/payments/all-payments-load.ts` + `actions/payments/normalize.ts` (one expression per category).
- Specialist Revenue + IAG: `requestDate` in `SpecialistRevenuePanel.jsx`, `SpecialistReconciliationPanel.jsx`, `specialistRevenueShared.jsx`.
- Holistic / Tax / PIP: `holisticShared.jsx` `clearedAt`, `taxShared.jsx`, `pipShared.jsx`.
- Implementation: `ImplementationPanel.jsx` (`payment_completed_at || deposit_completed_at`).
- Licence: `SpecialistLicensePanel.jsx` (`paid_at`).
- Background checks: `SpecialistBgPanel.jsx` (`paidAt`).
- SDP ATSG: `actions/sdp-atsg/revenue-load.ts`, `SdpAtsgRevenuePanel.jsx` (`paid_at`).
- GC: `gc/load-accounting.ts` (`created_at`).
- Membership Fees: laid out by `due_date` (no month filter by paid date).

**Click handlers with no date today:** `actions/specialist-revenue/confirm-received.ts` (`payment_completed_at` = now), `actions/pipeline/contract-checkcleared.ts` (`pay{N}_paid_at` = now; payment 1 relies on the receipt stamp), `actions/tax/checkcleared.ts` (status only). Only `actions/membership/tracking-row-save.ts` takes a typed `paid_date`.

**Do not repurpose** (they drive other things): `pay{N}_date` (charge sweep, check reminders, revshare, receipts), `invoice_email_sent_at` (receipt latch), `retainer_date` (invoice date, check reminder, plan status), `final_retainer_charge_date` / `implementation_charge_date` (printed on receipts), onboarding `payment_completed_at` (sets `renewal_date`), SpecRev `payment_requested_at` (reminder sweeps), SDP `paid_at` (receipt schedule). `documents-audit.ts` reads all of them.
