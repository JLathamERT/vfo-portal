# Gift-Credit (GC) marketplace tables

A points-style marketplace where members earn / buy credits and redeem them against `gc_services`. Credits are integer-only; balances and per-tx amounts are integers (no money type — represents credits, not currency).

## `gc_services`

Catalog of redeemable services.

| Column | Type | Notes |
|---|---|---|
| `id` | integer | pk |
| `name` | text | not null |
| `description` | text | |
| `credit_cost` | integer | not null |
| `category` | text | |
| `active` | boolean | default `true`. Status field. |
| `allocated_admin_email` | text | The team member who handles this service. Validated against `allowed_admins.email` in `gc_manage_service`. When set it receives the `GC_credits_spent` bell and is CC'd on the redemption confirmation email; when null the bell falls back to the member's assigned MSM. Stripped from the member payload by `gc_load_services`. |
| `scheduling_link` | text | Booking URL offered to the member in the redemption confirmation email (only when `allocated_admin_email` is also set). Stripped from the member payload. |
| `billing_interval` | text | not null, default `'one_time'`, CHECK `one_time \| monthly \| yearly` (2026-08-27). The default is what makes every pre-existing row, and the whole one-time path, unchanged. A `monthly`/`yearly` service opens a `gc_subscriptions` row on redemption and is then charged by `automation_GC_recurring_sweep`. Edited as **Frequency** in the Growth Credits panel; validated again in `gc_manage_service` (400 on anything else). NOT stripped from the member payload — the marketplace renders `credits / month`. |
| `created_at` | timestamptz | default `now()` |

**Touched by:** `gc_load_services`, `gc_manage_service`, `gc_redeem` (reads `billing_interval`), `automation_GC_recurring_sweep` (re-reads the row every night — the sweep charges the CURRENT `credit_cost`, so a price change applies from the next renewal). Frontend: [GCMarketplaceViews.jsx](src/components/shared/GCMarketplaceViews.jsx) (the shared Services view mounted by `MemberGCMarketplace.jsx` and the admin per-member tab), [GrowthCreditsPanel.jsx](src/components/admin/GrowthCreditsPanel.jsx) (allocation editor), [GrowthCreditsRedemptionsPage.jsx](src/components/admin/GrowthCreditsRedemptionsPage.jsx) (read-only menu, under its "Menu" sub-tab).

A row can be hard-deleted via `gc_manage_service` `mode: 'delete'`, but only while it has no `gc_redemptions` history — the FK is `NO ACTION`. Retiring a service that has been redeemed means `active = false`.

---

## `gc_balances`

Current credit balance per member. PK is `member_number`. FK references `member_plugin_settings.plugin_member_number` (CASCADE).

| Column | Type | Notes |
|---|---|---|
| `member_number` | text | pk. fk → `member_plugin_settings.plugin_member_number` (CASCADE). |
| `balance` | numeric(10,2) | default `0`. **Quarters since 2026-10-13** (was integer; migration `20261013120000`): CHECKs `gc_balances_balance_quarter_check` (`balance*4 = trunc(balance*4)`) + `gc_balances_balance_nonneg_check` (`>= 0`). Read it through `utils/gc-credits.ts gcCredits()` — never do `+` on the raw value (#609). |

**Touched by:** `gc_load_balance`, `gc_redeem`, `gc_add_credits`, `membership_gc_payers_load` / `membership_gc_plan_save` / `automation_MEMBERSHIP_sweep` (Growth Credit memberships, 2026-10-21 — the spend is guarded like deduct's), `gc_deduct_credits` (guarded on the read value), `gc_create_checkout` (post-payment).

---

## `gc_transactions`

> **Made date (2026-12-03):** `made_at` (copied from the `gc_orders` row) — when the payment was made (card success, ACH start) or arrived (typed at Check cleared / Mark received). Only where Accounting files the payment reads it; NULL = fall back to the old date. See [flows/accounting-payment-month.md](../flows/accounting-payment-month.md).

Append-only credit ledger. `balance_after` is captured per-tx so audits don't need to recompute.

| Column | Type | Notes |
|---|---|---|
| `id` | integer | pk |
| `member_number` | text | not null. fk → `member_plugin_settings.plugin_member_number` (CASCADE). |
| `type` | text | not null. Bare text, no CHECK. The values actually written are **`purchased`** / **`redeemed`** / **`refunded`** / **`deducted`** (an admin removal by `gc_deduct_credits`, negative amount, since 2026-10-13) / **`membership`** (a Corporate Member's annual membership paid in credits — `membership_gc_plan_save` at creation, actor = the admin, and the membership sweep's renewal, actor `System`; negative amount, since 2026-10-21; counted as `credits_membership` by `load-accounting.ts`) / **`bonus`** (a sale's FREE credits, 2026-11-20 — `creditGcPurchase` writes it right after the paid `purchased` row, positive amount, no `stripe_session_id`, no `amount_usd`, actor `System`; counted as `credits_bonus`, never as sold) — NOT `'add'`/`'purchase'`, which this row claimed until 2026-09-03 and which nothing has ever written. **`purchased` covers TWO different events and cannot tell them apart:** a real Stripe sale (`fulfillGrowthCredits`) and an admin comp (`gc_add_credits`, which takes no money). The discriminator is **`stripe_session_id`** — present on a sale, NULL on a grant — and every reader that cares must test it, because the type alone reports a comp as a sale (#466). `load-accounting.ts` splits `credits_purchased` / `credits_granted` on exactly that test, and both credit-history renderers label the row from it. |
| `amount` | numeric(10,2) | not null. Signed (positive = credit, negative = debit). Quarter steps since 2026-10-13 (CHECK `gc_transactions_amount_quarter_check`). |
| `balance_after` | numeric(10,2) | not null. Snapshot of `gc_balances.balance` after this tx. Quarter steps since 2026-10-13 (CHECK `gc_transactions_balance_after_quarter_check`). |
| `description` | text | |
| `stripe_account` | text | **NEW 2026-09-11** (`20260911120000_second_stripe_account.sql`, additive nullable, named CHECK `gc_transactions_stripe_account_check IN ('vfos','ert')`). **Which Stripe account this transaction's checkout session was minted on. NULL = legacy = `'vfos'` (VFO Services).** Written by `fulfillGrowthCredits()` in `router/webhooks.ts` from **the account that signed the webhook** — i.e. whichever of the four signing secrets verified the event — not from the config. **Never re-stamped** (a GC purchase is a one-shot session; there is no saved customer to charge again, so this is a record, not a routing key). An **admin comp** via `gc_add_credits` moves no money and leaves this **NULL alongside `stripe_session_id`**, which is consistent with the #466 discriminator rule. **Backfill: `'vfos'` onto every row with a non-NULL `stripe_session_id` — 4 purchases.** Gotcha **#485**. |
| `actor_name` | text | **NEW 2026-10-02** (`20261002190000_gc_transactions_actor.sql`, additive nullable on the existing deny-all table, v937). **Who wrote the row — stored as a NAME, never an email**, because members read this ledger in their own portal (`gc_load_transactions` is `select("*")` and in `MEMBER_SCOPED_ACTIONS`). Resolved by `utils/gc-actor.ts gcActorFor(supabase, auth)`: an admin caller → `allowed_admins.name` (falls back to the session email only if the admin row has no name); a member caller → `members.first_name + last_name` (fallback `Member <number>`); the renewal sweep → the constant `GC_SYSTEM_ACTOR` (`"System"`). Never throws — an unresolvable caller stamps NULL. Gotcha **#577**. |
| `actor_role` | text | **NEW 2026-10-02**, same migration. Nullable, CHECK `actor_role IN ('member','admin','system')`. Drives the History tab's **By** suffix: `member` → the name alone, `admin` → *"«name» (admin)"*, `system` → *"System (renewal)"*, NULL → *"—"*. |
| `payment_method` | text | **NEW 2026-11-10** (migration `20261110140000`), nullable, no CHECK. `card` \| `ach`, written by the Stripe webhook on a member purchase only; NULL on comps, spends and older rows. |
| `card_fee` | numeric(10,2) | **NEW 2026-11-10**, nullable. The card processing fee inside `amount_usd` (card purchases only, from the session's `metadata.card_processing_fee`). |
| `invoice_number` / `receipt_number` | text | **NEW 2026-11-10**, nullable. The purchase's `INV-GC-…` / `REC-GC-…`, kept so a re-run reuses them. |
| `docs_emailed_at` | timestamptz | **NEW 2026-11-10**, nullable. The invoice + receipt latch: claimed before the send, released on failure (#611). |
| `subscription_id` | bigint | **NEW 2026-12-08** (`20261208120000_gc_transactions_subscription_id.sql`, additive nullable, fk → `gc_subscriptions.id` ON DELETE SET NULL, partial index). **Which recurring service a charge belongs to**, so the Recurring tab lists a subscription's charges without matching on the service NAME (#554). Written by `gc_redeem` (the first charge, linked once the subscription row exists), `automation_GC_recurring_sweep` (every renewal) and `gc_update_redemption`'s reject → `refunded` row when it cancels the subscription. The migration backfills older rows by member + service name + the subscription's open window (3 rows on live). NULL on every non-recurring row. **Apply on live BEFORE the backend release:** the sweep writes it on every renewal insert, and on a database without the column that insert fails after the credits are already taken. |
| `created_at` | timestamptz | default `now()` |

**Read for Accounting → Growth Credits by `gc_load_accounting`.**

## `gc_purchase_notices` *(NEW 2026-11-10)*

The once-per-checkout latch for the bank "payment started" email (`GC_purchase_ach_confirmation`). A bank purchase has no `gc_transactions` row until it clears, so the claim lives here. RLS on + deny-all policy (anon probe 0 rows on the test site, 2026-11-11). Migration `20261110140000`.

| Column | Type | Notes |
|---|---|---|
| `stripe_session_id` | text | pk. The Checkout Session. |
| `member_number` | text | not null. No foreign key. |
| `ach_confirmation_sent_at` | timestamptz | Stamped by the claim. |
| `created_at` | timestamptz | not null, default `now()` |

**Touched by:** `sendGcAchConfirmation` (`utils/gc-purchase-emails.ts`, from the Stripe webhook): an `ignoreDuplicates` upsert claims, a delete releases on failure.

## `gc_promotions` *(NEW 2026-11-20)*

One row per Growth Credits sale ([flows/gift-credits.md](../flows/gift-credits.md) Flow F). RLS on + deny-all (anon probe `*/0` on the test site, 2026-11-20). Migration `20261120120000_gc_promotions_orders.sql`, which also inserts the live row and the `gc_black_friday` switch (Off). Read through `utils/gc-promotions.ts` only, and only while `gc_black_friday` is On.

| Column | Type | Notes |
|---|---|---|
| `key` | text | pk. `black_friday_2026`. |
| `title` | text | not null. Shown everywhere: *"Black Friday"*. |
| `starts_at` / `ends_at` | timestamptz | not null, CHECK `ends_at > starts_at`. Live: `2026-11-27 08:00Z` / `2026-12-01 08:00Z` (midnight to midnight PT, Fri-Mon). The test site's dates are moved by hand to test each phase. |
| `bonus` | jsonb | not null. The deal: `{"max_free": 10, "credit_price": 100}` — buy 1 to `max_free` credits at `credit_price` each, the same number free, up to `max_free` free per member per sale (`utils/gc-promotions.ts promoDeal`; migration `20261121120000`). Optional `first_ends_at` (an ISO time between `starts_at` and `ends_at`; migration `20261124150000`): the ending the website shows first, after which it counts to `ends_at` as *Extended* (`src/lib/gcPromo.js promoFirstEnd`); the server never reads it. Until 2026-11-21 it was a package → bonus map, `{"1": 1, "10": 10}`. |
| `created_at` | timestamptz | default `now()` |

## `gc_orders` *(NEW 2026-11-20)*

> **Made date (2026-12-03):** `made_at` (stamped when the purchase starts) — when the payment was made (card success, ACH start) or arrived (typed at Check cleared / Mark received). Only where Accounting files the payment reads it; NULL = fall back to the old date. See [flows/accounting-payment-month.md](../flows/accounting-payment-month.md).

Every Growth Credits checkout from 2026-11-20 — the member portal's (`source='portal'`) and the public Black Friday page's (`source='public'`). RLS on + deny-all (anon probe `*/0`, 2026-11-20). Same migration. The 10-free-per-member cap adds up its `bonus_credits` (statuses `clearing`, `paid`, `allocated` count), and Growth Credits → Purchases lists it.

| Column | Type | Notes |
|---|---|---|
| `id` | bigserial | pk. Stamped on the session as `metadata.gc_order_id`; the webhook acts only when this row's `stripe_session_id` is the event's session (#410). |
| `source` | text | not null, CHECK `portal` \| `public`. |
| `promo_key` | text | fk → `gc_promotions.key`. Set only when a bonus was given. |
| `member_number` | text | Portal: at checkout. Public: set by `gc_allocate_order`. No foreign key. |
| `buyer_first_name` / `buyer_last_name` / `buyer_email` / `buyer_phone` | text | Public only, as typed (names tidied by `formatPersonName`, phone by `formatPhone`, email lowercased). |
| `credits` / `bonus_credits` | integer | The paid credits / the free ones decided at checkout (cut to what the member has left by an Allocate with `cap_bonus`). |
| `price` / `card_fee` / `amount_total` | numeric(10,2) | Package price, the card gross-up, what Stripe charged. |
| `payment_method` | text | CHECK `card` \| `ach`. |
| `stripe_session_id` | text | unique. |
| `stripe_account` | text | CHECK `vfos` \| `ert`. |
| `status` | text | not null, CHECK `checkout` (session open) \| `clearing` (bank on its way) \| `paid` (portal: credited; public: waiting to be allocated) \| `allocated` \| `failed` \| `expired` (replaced by a newer checkout, or Stripe refused it). |
| `transaction_id` | bigint | The `purchased` `gc_transactions` row (no fk). The invoice handler finds the bonus through it. |
| `paid_at` / `allocated_at` | timestamptz | |
| `allocated_by` | text | The admin's NAME (`gcActorFor`). |
| `buyer_email_sent_at` | timestamptz | The `GC_public_order_received` latch, claimed before the send (#611). |
| `created_at` | timestamptz | default `now()` |

**Touched by:** `gc_create_checkout`, `gc_public_checkout`, the Stripe webhook (GC branch + `async_payment_failed`), `gc_promo_member_claims`, `gc_purchases_load`, `gc_allocate_order`, `utils/gc-fulfil.ts`, `automation_GC_purchase_invoicereceipt` (reads the bonus), `sendGcPublicOrderEmail`.

**Touched by:** `gc_load_transactions`, `gc_redeem`, `gc_add_credits`, `gc_deduct_credits`, `membership_gc_plan_save` + `automation_MEMBERSHIP_sweep` (type `membership`, 2026-10-21, via `utils/membership-gc.ts`), `gc_create_checkout` (after Stripe webhook confirms payment), `gc_update_redemption` (reject → `refunded` row), `automation_GC_recurring_sweep` (renewal `redeemed` rows).

**Who wrote a row (2026-10-02, v937).** Four writers stamp `actor_name` / `actor_role` on their insert: `gc_redeem` (the member self-redeeming, or an admin redeeming on their behalf — dispatch now passes `c.auth`), `gc_add_credits` (admin), `gc_update_redemption`'s reject → refund row (admin) and `automation_GC_recurring_sweep`'s renewal rows (`system`). **Not stamped:** the Stripe purchase rows `fulfillGrowthCredits` writes from the webhook (there is no caller session), and **every row written before 2026-10-02 — not backfillable**, so those read *"—"*. This supersedes the old *"`gc_transactions` has no `created_by`, so who granted a credit is unanswerable"* note (#466e) **from 2026-10-02 forward only**; older grants stay unanswerable. Two gaps remain: `gc_redemptions` itself records no actor, and `gc_update_redemption`'s **fulfil** path writes no ledger row and so records nothing. **Live-proven 2026-10-02 on Test Member 59524** (an admin redemption read *"Jake Latham (admin)"*, its reject → refund row likewise); the member self-redeem, add-credits and renewal stamps are code-only so far.

---

## `gc_redemptions`

Pending/completed redemption requests linking a member to a `gc_services` row.

| Column | Type | Notes |
|---|---|---|
| `id` | integer | pk |
| `member_number` | text | not null. fk → `member_plugin_settings.plugin_member_number` (CASCADE). |
| `service_id` | integer | not null. fk → `gc_services.id` (NO ACTION). |
| `credits` | integer | not null. Snapshot of `gc_services.credit_cost` at redemption time. |
| `status` | text | default `'pending'`, bare text. **`fulfilled` from the moment of redemption since 2026-12-08** (`gc_redeem` writes it; nobody ticked the old Pending queue, and migration `20261208130000` turned the 46 live `pending` rows `fulfilled`), or **`rejected`** once an admin rejects it (which refunds). A `pending` row can only be older than that change and means the same as `fulfilled`. |
| `created_at` | timestamptz | default `now()` |

**Touched by:** `gc_load_redemptions`, `gc_load_all_redemptions`, `gc_redeem`, `gc_update_redemption`.

**Renewals of a recurring service deliberately file NO row here** — charge 2..n is not a new request for the fulfilment queue to work, so `gc_transactions` is the entire audit trail from the second charge on. The corollary the code relies on: a redemption of a recurring service is always a subscription's **first** charge. Since 2026-12-08 every non-rejected redemption stays rejectable, so `gc_update_redemption` cancels the live subscription only when the rejected row is the member's **newest** redemption of that service (an older one belonged to a subscription since canceled).

---

## `gc_subscriptions`

One live recurring service per member (2026-08-27, migration `20260827150000_gc_recurring_services.sql`). **RLS enabled + deny-all policy in the same migration** (#141); all access is via the service-role edge function.

| Column | Type | Notes |
|---|---|---|
| `id` | bigint | pk, generated always as identity |
| `member_number` | text | not null. fk → `member_plugin_settings.plugin_member_number` (**CASCADE**) — mirrors `gc_balances` / `gc_redemptions`. |
| `service_id` | integer | not null. fk → `gc_services.id` (**NO ACTION**) — mirrors `gc_redemptions.service_id`, so a service anyone has ever subscribed to cannot be deleted and history keeps resolving. |
| `status` | text | not null, default `'active'`, CHECK `active \| on_hold \| cancelled`. **A real CHECK, unlike the bare-`text` status columns #431/#444 warn about.** |
| `next_charge_date` | date | not null. **Deliberately NOT advanced while `on_hold`** — a funded hold charges once at the next sweep and is re-anchored one full period from THAT day, so missed periods never stack (#456). **NEVER EDIT THIS AS IF IT WERE A START DATE (#478).** It is the date the sweep DEDUCTS CREDITS AGAIN; the member has already paid for the period they are in, because `gc_redeem` deducts synchronously and sets this one interval out. The admin re-schedule action `gc_update_subscription_date` therefore takes **`start_date` = day 1 of the current period** and stores `addInterval(start_date, billing_interval)` here, using the same `utils/gc-recurring.ts addInterval` the sweep uses; a UI that let an admin type this column's value directly would have taken a second year's credits eight days after a redemption. |
| `last_charged_at` | timestamptz | Set at redemption (the first period) and on every successful renewal. |
| `on_hold_notified_at` | timestamptz | One out-of-credits email per hold episode: stamped when the row goes `on_hold`, cleared by the charge that releases it. The sweep's `.is(…, null)` filter on the hold UPDATE is the dedupe. |
| `created_at` | timestamptz | not null, default `now()` |
| `cancelled_at` | timestamptz | Stamped by all three cancel routes (member, admin-on-behalf, redemption rejection). |

**Indexes:** `(status, next_charge_date)` for the sweep's candidate query; `(member_number)` for the portal + cancel handler.

**Touched by:** `gc_redeem` (insert, and the duplicate-subscription refusal), `gc_load_subscriptions`, `gc_cancel_subscription`, `gc_update_subscription_date` (admin-only re-anchor of `next_charge_date`, with an optimistic `.eq` on the value it read → 409 on a race with the sweep), `gc_update_redemption` (reject → cancel), `automation_GC_recurring_sweep`.

No unique constraint enforces one live subscription per (member, service) — `gc_redeem`'s `active`/`on_hold` lookup is the guard, and the sweep's optimistic `next_charge_date` claim is what makes a double charge impossible if one ever slipped through.

---

## Stripe checkout flow for buying credits

`gc_create_checkout` ([actions/gc/create-checkout.ts](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/actions/gc/create-checkout.ts)):
0. **Four fixed packages, priced server-side** in that file's `GC_PACKAGES` map — **1 / `$100`, 10 / `$950`, 20 / `$1,800`, 50 / `$4,000`** (0 / 5 / 10 / 20% off the `$100`-per-credit headline; the 50-credit package was added 2026-09-01). The client-sent `amount` must be one of those keys; **any client-sent price is ignored** (#210). The frontend lists in `MemberGCMarketplace.jsx` and `GrowthCreditsPanel.jsx` mirror them **for display only**.
1. Frontend ([MemberGCMarketplace.jsx](src/components/member/MemberGCMarketplace.jsx), a 4-column comparison table) calls with `{member_number, amount, payment_method}`.
2. **`payment_method` must be `'ach'` or `'card'`.** ACH charges the flat package price; **card grosses it up so Stripe's 2.9% + $0.30 nets to the flat price** (`round((price + 0.30) / (1 - 0.029) * 100)` cents — the same formula as `tax/stripe-checkout.ts`), with the gross-up carried as `metadata.card_processing_fee`. `payment_method_types[]` is `card` or `us_bank_account`; the ACH session sets `verification_method = instant`.
3. **The Stripe key follows BOTH the sandbox flag and the Stripe account** — `getStripeKeyFor(stripeAccount, isSandbox)` as of **2026-09-11 (v829)**, with **both** values destructured from `loadSandboxConfig(supabase, "GROWTH_CREDITS")` — i.e. the `sandbox_mode` and `stripe_account` columns of the **`GROWTH_CREDITS`** `pipeline_sandbox_config` row. *(An earlier version of this doc said `STRIPE_SECRET_KEY` only, no sandbox path. That is stale.)* **`stripe_account` is `'vfos'` by default and is flipped by SQL, never from the UI.** The session carries `metadata: {member_number, credits, pipeline: 'GROWTH_CREDITS'}`.
4. **Return URLs derive from the request `Origin`** when it is in `ALLOWED_ORIGINS`, else `https://vfoportal.com`: `success_url = <base>/member?gc_success=1&m=<payment_method>`, `cancel_url = <base>/member`. Local dev therefore returns to localhost.
5. Returns the Checkout URL; client redirects to Stripe.
6. After payment, Stripe hits the signature-gated webhook — `maybeHandleStripeWebhook()` in [router/webhooks.ts](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/router/webhooks.ts). The GC case is disambiguated by **`session.metadata.pipeline === "GROWTH_CREDITS"`** and fulfilled by the shared `fulfillGrowthCredits()` helper in the same file, which updates `gc_balances` and inserts a `gc_transactions` row of type `'purchased'` — **stamped with `stripe_account` as of 2026-09-11**, taken from whichever signing secret verified the event. It is called from **two** events so card and ACH cannot drift: `checkout.session.completed` **only when `payment_status === "paid"`** (card — an ACH session completes as `processing`), and `checkout.session.async_payment_succeeded` (ACH, on settlement). A `stripe_session_id` lookup makes it idempotent against Stripe's at-least-once retries.
7. Same Stripe webhook also handles MAP 1 payments, in a **separate `checkout.session.completed` branch** that matches `session.customer` against `pipeline_map1.stripe_customer_id` rather than reading metadata. The two flows share the webhook URL; what distinguishes them is the GC branch's `metadata.pipeline` check versus MAP 1's customer lookup.
