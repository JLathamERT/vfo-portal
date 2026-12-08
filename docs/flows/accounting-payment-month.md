# Accounting: which month a payment is filed under (the made date)

> Built 2026-12-03 (Jake), plan of record [plans/accounting-payment-month/README.md](../plans/accounting-payment-month/README.md). Read this before adding a payment kind, a money table, or an Accounting screen that groups money by month.

## The rule

Every Accounting money screen files a payment under the day it was **made**:

| Method | Made = | Written by |
|---|---|---|
| Card | when the card succeeded | the Stripe webhook / the off-session charge |
| ACH (bank pull) | when the payer submitted it, even if it clears next month | the webhook at `payment_intent.processing` / the off-session charge at start |
| Hand-keyed bank (micro-deposits) | at checkout, when the payer submitted it | the webhook |
| Check | the day the money **arrived**, typed by the admin | Check cleared |
| SpecRev bank transfer | the day of the newest deposit the admin ticked as paying it (2026-12-08) | Mark payment received |

**From the release on only** (backend v1169, 2026-12-03; plan decision 7): a payment made before then has no made date and stays in the month it was always filed in. Made dates set by hand on live on 2026-12-03 (Issue #709): two SpecRev payments kept in November, and the seven bank payments still clearing at the release pinned to December, the month they clear in.

Only WHERE Accounting files a payment changed. Invoice and receipt dates, renewal dates, charge schedules, reminder ladders, payouts and every latch keep their own columns (plan decision 4). Never repurpose `pay{N}_date`, `invoice_email_sent_at`, `retainer_date`, `final_retainer_charge_date`, `implementation_charge_date`, onboarding `payment_completed_at`, SpecRev `payment_requested_at` or SDP `paid_at` for this.

## The columns (migration `20261203210000_accounting_payment_made_at`)

One nullable `timestamptz`, no default (#469): NULL means "not known", and every reader then falls back to the date it used before.

| Table | Column(s) |
|---|---|
| `pipeline_map1` | `pay1_made_at` … `pay4_made_at` |
| `client_tax_plans` | `retainer_made_at`, `final_retainer_made_at` (the implementation already had `implementation_charge_date`) |
| `client_priority_tracks` | `pip_payment_made_at` |
| `advisor_onboarding`, `accountant_onboarding` | `deposit_made_at`, `payment_made_at` |
| `specialist_onboarding` | `bg_payment_made_at` |
| `specialist_bg_requests` | `payment_made_at` |
| `specialist_revenue_requests` (and IAG Inter-Company) | `payment_made_at` |
| `specialist_license_payments` | `made_at` |
| `member_payment_schedule` | `made_at` |
| `sdp_atsg_payments` | `made_at` |
| `gc_orders`, `gc_transactions` | `made_at` (the order is stamped when the purchase starts; the ledger row Accounting reads copies it) |
| `event_orders` | `made_at` |

The tax intake deposit already had `deposit_processing_at`.

## How it is stamped (edge repo)

- `utils/made-at.ts`: `madeAtIso(...)` takes Stripe's own clock: the PaymentIntent's `created`, then the event's `created`, else now. `stampMadeAt` writes a column **only while it is empty**, in its own statement, and never throws. A redelivered or late event never moves the date (#327, #470).
- Stamp sites: `router/webhooks.ts` (card success, ACH processing, the first-payment branches, the GC / events / BG request / SDP ATSG helpers), the off-session charges (MAP 1 payments 2-4 sweep, membership sweep and arrears, Tax final retainer, advisor / accountant balance).
- Recurring SpecRev and the specialist licence: the invoice's `status_transitions.finalized_at` (when Stripe pulls it). An ACH recurring SpecRev row is stamped at finalize; a card one when paid.
- Tier 1 month 1: the onboarding's `payment_made_at` is copied onto the opening `member_payment_schedule` row at Create (`utils/tier1-membership.ts`).
- **A failure clears the made column** (an ACH that fails, a declined off-session pull), so the retry that pays stamps its own moment.
- Not stamped, readers keep their paid date: Money Mapping, Growth-Credit-paid membership rows, legacy-migrated rows.

## The typed arrival date (checks, bank transfers)

`automation_CONTRACT_checkcleared` and `automation_TAX_checkcleared` take `arrived_on` (`YYYY-MM-DD`): empty = today in US Eastern (an older page sends none), never in the future, not before 2020. `utils/arrival-date.ts` stores the day at **17:00 UTC**, the same calendar day in every US zone and in UTC. The website asks for it in `shared/ArrivalDateDialog.jsx`.

SpecRev's Mark payment received types no date since 2026-12-08: the admin ticks the house-account deposit(s) that paid the request (`admin/DepositPickDialog.jsx`), and `specialist_revenue_confirm_received` stores the newest ticked deposit's US Eastern day the same way (17:00 UTC). The links are kept in `specialist_revenue_deposit_links` ([tables/specialists.md](../tables/specialists.md)).

The SpecRev "Already paid" method asks for no date (open decision, Issue in the edge repo).

## Where it is read

Every reader takes `<made> || <its old date>`:
- Payments ledger: `actions/payments/all-payments-load.ts` + `normalize.ts` (one expression per category); months in US Eastern (`src/lib/dates.js` `easternMonthKey`, in `AllPaymentsTab.jsx`).
- Specialist Revenue, Reconciliation and IAG Inter-Company: `requestDate` in `specialistRevenueShared.jsx`.
- Holistic / Tax / PIP Revenue and Reconciliation: `holisticShared.jsx`, `taxShared.jsx`, `pipShared.jsx`; `inPeriod` and the year lists use `yearOf`, so a date-only value is no longer read as UTC midnight (the 1st had landed in the previous month in US time).
- Implementation, Licence, Background Checks, SDP ATSG, Growth Credits: their own panels / loaders.
- The per-client and per-member Payments tabs follow (shared row builder). The per-specialist Payments tab does not yet (open decision).

## The backfill action (unused: past payments stay as they were)

Run once on live on 2026-12-03 (77 rows written) and undone the same day, when Jake decided the rule applies from the release on (plan decision 7). It stays in the code, unused; running it again would move past payments, so it needs Jake's fresh word. How it works, for reference:

`accounting_made_at_backfill` (`actions/payments/made-at-backfill.ts`), PUBLIC and service-role only (`serviceRoleRefusal`), called from SQL like the sweeps: `net.http_post` to `vfo-admin-api` with the Vault `cron_api_key`, then read `net._http_response`.

- Body: `dry_run` (default **true**: every Stripe read, no write), `include_sandbox` (test site only).
- Fills **ACH rows only** (plan decision 6): a card's fallback date already is its paid moment, and checks / bank transfers keep their click date. MAP 1 from its own dates (payment 1 `pay1_date`, 2-4 `pay{N}_date`, at 17:00 UTC); everything else from Stripe (PaymentIntent `created`; invoice `finalized_at` for recurring SpecRev and the licence; Growth Credits through the Checkout Session, only when its charge was a bank payment). Skips legacy-migrated, sandbox, tracking-only, Growth-Credit-paid and Money Mapping rows.
- Returns per row the slot, the date it files under now, the made date found, both months (US Eastern) and the outcome (`would_write`, `written`, `already_set`, `not_ach`, `no_source`, `not_found`, `error`), plus a summary per slot with the month moves.
- Writes only while the column is empty, so a re-run moves nothing. **Undo:** set the made columns back to NULL.
