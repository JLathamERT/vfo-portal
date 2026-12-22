# Gift Credits (GC) marketplace flow

A points-economy where members buy "Growth Credits" via Stripe and redeem them against a service catalog. The Stripe purchase → credit-balance update is handled in the same Stripe webhook that handles MAP1 payments — disambiguated by Checkout Session metadata.

Since 2026-08-27 a service can also bill on a **repeating cadence** (`gc_services.billing_interval`). The first charge of a recurring service is the ordinary redemption below, unchanged in every respect; what is added is a `gc_subscriptions` row and a nightly sweep that charges it again — see **Flow E**.

---

## Which Stripe account a purchase lands on *(2026-09-11, v829)*

Growth Credit purchases are one of the three money flows now billed on the **ERT** Stripe account (Elite Resource Team LLC). Full rules: [../integrations/stripe.md](../integrations/stripe.md#two-stripe-accounts-2026-09-11).

**CONFIG MINTS.** `pipeline_sandbox_config` row **`GROWTH_CREDITS`** gained **`stripe_account`** (`'vfos'` default, `CHECK IN ('vfos','ert')`). `gc_create_checkout` reads both axes from that one row — `const { isSandbox, stripeAccount } = await loadSandboxConfig(supabase, "GROWTH_CREDITS")` — and mints the Checkout Session with `getStripeKeyFor(stripeAccount, isSandbox)`. It is flipped **by SQL, never from the UI**.

> **LIVE ON ERT since 2026-09-11 ~16:10Z.** The `GROWTH_CREDITS` row was flipped by SQL to **`stripe_account='ert'` with `sandbox_mode=false`**, so **every new credit purchase mints on ERT**. Nothing needed migrating: a GC purchase is a one-shot session with no saved customer, so there is no equivalent of the membership remap and none is needed. Historic rows keep their `'vfos'` stamp purely as a record of which dashboard holds them.

**THE ROW STAMP GOVERNS.** `gc_transactions.stripe_account` is nullable; **NULL = legacy = `vfos`**. `fulfillGrowthCredits()` in `router/webhooks.ts` writes `stripe_account: stripeAccount` on the `purchased` row — **the account taken from whichever signing secret verified the session's webhook**, not from the config — so a later reader knows which Stripe dashboard holds the purchase. The stamp is **never re-written**.

A GC purchase is a **one-shot Checkout Session**: there is no saved customer and nothing to charge again, so the stamp is a record, not a routing key. **An admin comp (`gc_add_credits`) takes no money and leaves both `stripe_session_id` and `stripe_account` NULL** — which is consistent with the `#466` discriminator rule (`stripe_session_id` present = a real sale).

> **The mode guard (2026-11-20, Issue #410).** Every session from 2026-11-20 names its `gc_orders` row (`metadata.gc_order_id`) and the webhook acts only when that row carries THIS session's id — so an event from the other Stripe mode, or the other environment (whose order ids overlap), is refused. An older session with no order falls back to `event.livemode === !GROWTH_CREDITS.sandbox_mode`.

**VERIFIED LIVE 2026-09-11** (sandbox ON + `stripe_account='ert'` for a short window, then reverted): a **1-credit purchase on Test Member 59524** minted on ERT, `gc_transactions` **86** stamped `ert`, **$103.30**, balance **950 → 951**.

## Trigger

Member opens [MemberPortal](src/pages/MemberPortal.jsx) → GC Marketplace tab → mounts [MemberGCMarketplace.jsx](src/components/member/MemberGCMarketplace.jsx).

## Flow A — Buying credits

### Step 1 — Initiate Stripe Checkout

**Handler:** `gc_create_checkout({member_number, amount, payment_method})` ([MemberGCMarketplace.jsx](src/components/member/MemberGCMarketplace.jsx) → [actions/gc/create-checkout.ts](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/actions/gc/create-checkout.ts)).

**Four fixed packages, priced SERVER-SIDE.** `GC_PACKAGES` in [utils/gc-promotions.ts](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/utils/gc-promotions.ts) (moved there 2026-11-20 so the public checkout shares it) is the single source of truth; the client-sent `amount` must be one of its keys and **any client-sent price is ignored**.

| Credits | Price | vs. the $100-per-credit headline |
|---|---|---|
| 1 | `$100` | — |
| 10 | `$950` | **5% off** ($1,000) |
| 20 | `$1,800` | **10% off** ($2,000) |
| 50 | `$4,000` | **20% off** ($5,000) *(added 2026-09-01)* |

The **member** GC Marketplace Dashboard ([MemberGCMarketplace.jsx](src/components/member/MemberGCMarketplace.jsx), redesigned 2026-11-20) shows a slim **Credit Balance** card and, straight under it with no button to press, a **Buy Credits** card of four **package cards** (credits, price, the struck $100-a-credit value, the price per credit, *Save N%*). A card opens **`/growth-credits-pay?credits=<n>`** ([GrowthCreditsPayPage.jsx](src/pages/GrowthCreditsPayPage.jsx)) — the bank-or-card choice as a house pay page (a copy of `MembershipPayPage`'s option cards) — which calls `gc_create_checkout`. Display prices come from `src/lib/gcPackages.js` (`GC_NET_PRICES`, display only). The **admin** panel ([GrowthCreditsPanel.jsx](src/components/admin/GrowthCreditsPanel.jsx)) shows the same four as reference cards with a *"Save N%"* line. **All three lists must move together when a package changes**, and the server one is the only one that decides what is charged.

**ACH or card, and the card price is grossed up.** `payment_method` is required and must be `'ach'` or `'card'`. ACH charges the flat package price; **card grosses the charge up so Stripe's 2.9% + $0.30 nets to the flat price** — `chargeCents = round((price + 0.30) / (1 - 0.029) * 100)`, the same formula as `tax/stripe-checkout.ts` and `pipeline/contract-stripe-checkout.ts`. The gross-up amount rides along as `metadata.card_processing_fee`. `payment_method_types[]` is `card` or `us_bank_account`, and the ACH session additionally sets `payment_method_options[us_bank_account][verification_method] = instant`.

Creates a Stripe Checkout Session:

```
mode: payment
success_url: <base>/member?gc_success=1&m=<payment_method>
cancel_url:  <base>/member
payment_method_types[]: card | us_bank_account
line_items[0]:
  price_data.currency: usd
  price_data.unit_amount: <chargeCents>   # grossed up on card, flat on ACH
  price_data.product_data.name: "<credits> Growth Credits - (<member_number>) <Member Name>"
  quantity: 1
payment_intent_data.description: <same memo as the product name>
metadata.member_number: <member_number>
metadata.credits: <credits>
metadata.pipeline: GROWTH_CREDITS          # what the webhook routes on
metadata.card_processing_fee: <fee>        # card only
```

Returns the Checkout URL. Frontend redirects via `window.location.href`.

Since 2026-11-20 every checkout also writes a **`gc_orders`** row (`source='portal'`, `status='checkout'`, the session id once Stripe answers) and carries `metadata.gc_order_id`; during a sale it also stamps `metadata.bonus_credits` / `promo_key` / `promo_title` and the memo reads *"1 Growth Credit + 1 Free (Black Friday) - (59012) Name"* — see **Flow F**.

**The return (2026-11-20).** The package click saves `gcPendingBuy` (`{credits, bonus, balance}` BEFORE buying) in sessionStorage. Back on `?gc_success=1`, the Dashboard shows a **purchase card** (blue *Adding your credits…* → green *Purchase complete* with the credits added and the new balance; amber *Your bank payment is on its way* for ACH; *Payment processed* if 30 s pass) and polls `gc_load_balance` until it passes the SAVED balance — never the first read on return, which a card purchase has usually already raised (#778).

> **`<base>` is the REQUEST's Origin when allowlisted.** The handler reads the `Origin` header and uses it when it appears in `ALLOWED_ORIGINS` (`constants/allowed-origins.ts`), else falls back to `https://vfoportal.com` — so local dev returns to localhost rather than production.

> **GC purchases DO have a sandbox path — and, since 2026-09-11, an account path too.** The Stripe key comes from **`getStripeKeyFor(stripeAccount, isSandbox)`**, with **both** `isSandbox` and `stripeAccount` loaded from the **`GROWTH_CREDITS`** row of `pipeline_sandbox_config` via `loadSandboxConfig`. (An older note here claimed `STRIPE_SECRET_KEY` unconditionally with no sandbox path; that is no longer true.)

### Step 2 — Client pays on Stripe-hosted page

External to this codebase. Stripe redirects back to `success_url` after payment — `/member?gc_success=1&m=<method>`, so the portal knows which method was used and can say "credits added" for a card versus "settling" for ACH.

### Step 3 — Stripe webhook fulfills the purchase

**Handler:** `fulfillGrowthCredits()` in [router/webhooks.ts](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/router/webhooks.ts), reached through `maybeHandleStripeWebhook()` in the same file (gated by the `stripe-signature` header).

**Routed on `session.metadata.pipeline === "GROWTH_CREDITS"`**, and called from **two** event types so card and ACH cannot drift:

- `checkout.session.completed` — only when `session.payment_status === "paid"`, i.e. **card**. An ACH session completes as `processing`, with the money not yet settled.
- `checkout.session.async_payment_succeeded` — **ACH**, when it settles later.

The helper is **idempotent against Stripe retries** via a `stripe_session_id` guard: it looks for an existing `gc_transactions` row for that session id before crediting. Then:
1. Reads existing `gc_balances.balance` (or 0).
2. UPSERTs `gc_balances` with `balance = current + credits`.
3. INSERTs `gc_transactions` row: `type='purchased'`, `amount=<credits>`, `balance_after=<new>`, `description="<credits> credits purchased via Stripe"`, and since 2026-11-10 **`payment_method`** (`ach` when the session's `payment_method_types` holds `us_bank_account`, else `card`) and **`card_fee`** (the session's `metadata.card_processing_fee`, card only). **No `actor_name` / `actor_role`** — the webhook has no caller session, so a purchase reads *"—"* in the History tab's **By** column (see [Who did it](#who-did-it--the-actor-stamp-2026-10-02-v937)).
4. Chains the invoice + receipt (below), then the FYI bell to the member's MSM.

Steps 1-4 live in [utils/gc-fulfil.ts](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/utils/gc-fulfil.ts) `creditGcPurchase` since 2026-11-20, shared with `gc_allocate_order` (Flow F). A sale's free credits go in as a SECOND row, **`type='bonus'`** (no session id, no money, actor *System*, *"Black Friday bonus: 1 free credit"*), so Revenue and Credits Sold stay true (#466); the order row moves to `paid` with its `transaction_id`.

See [stripe-webhook.md](stripe-webhook.md#sub-branch-a1--gc-credit-purchase) for full handler detail.

**Tables written:** `gc_balances` (insert/update), `gc_transactions` (insert).
**Chains:** `automation_GC_purchase_invoicereceipt` (server-to-server, service role).

### Step 4 — The purchase emails *(2026-11-10, #287)*

Growth Credits sent no purchase email until 2026-11-10. It now follows the system-wide policy (#287). Both templates are pipeline `GROWTH_CREDITS`, **Send** mode, To the MEMBER, Cc Tray (`tvaldes@elitert.com`), Bcc Paul, Anton and Daniel, and the subject ends with the member's name (`withSubjectName`, #679).

| When | Template | What |
|---|---|---|
| Card: at fulfilment. Bank: when the payment clears (`async_payment_succeeded` → fulfilment) | `GC_purchase_invoicereceipt` — *Growth Credits - Invoice & Receipt - <member>* | `automation_GC_purchase_invoicereceipt {transaction_id}` ([actions/gc/purchase-invoice-receipt.ts](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/actions/gc/purchase-invoice-receipt.ts)), PUBLIC but service-role or admin session only. Claims `gc_transactions.docs_emailed_at` before sending and releases it on any failure (#611). Numbers **`INV-GC-<member>-NNNN`** / **`REC-GC-<member>-NNNN`** per member through `allocateDocNumber` (owner `document_numbers.gc_transaction_id`), verifies both are reserved (#282; else a `FAILURE_ach_first_payment` bell to Jake and no email), keeps them on the row so a re-run reuses them. Renders both PDFs ([utils/gc-purchase-html.ts](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/utils/gc-purchase-html.ts), the portal-licence layout: Credits, Credits Price, and a Card fee row only when one was charged, #607), attaches them, then files both in the member's ERT/VFOS documents vault (`member-ert-docs`, best-effort). Tokens `[Member First]` `[Credits]` `[AMOUNT]` (*"103.30 (including a $3.30 card processing fee)"*) `[Credit Balance]`. |
| Bank only: `checkout.session.completed` while the payment is still clearing | `GC_purchase_ach_confirmation` — *Growth Credits - Bank payment started - <member>* | `sendGcAchConfirmation` ([utils/gc-purchase-emails.ts](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/utils/gc-purchase-emails.ts)), in the webhook. A bank purchase has no `gc_transactions` row until it clears, so the once-per-session latch is its own deny-all table **`gc_purchase_notices`** (claimed by an `ignoreDuplicates` upsert, deleted on failure). No attachments. |

An admin's comp (`gc_add_credits`, no `stripe_session_id`) gets neither. To resend a lost invoice + receipt: blank `docs_emailed_at` on the row and call `automation_GC_purchase_invoicereceipt` with its id. **Test-site proven 2026-11-11** (card tx 100001, bank tx 100002); not yet seen on live.

## Flow B — Redeeming credits

### Step 1 — Browse services

**Handler:** `gc_load_services` ([GCMarketplaceViews.jsx](src/components/shared/GCMarketplaceViews.jsx), the shared Services view that `MemberGCMarketplace.jsx` mounts → [actions/gc/load-services.ts](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/actions/gc/load-services.ts)). Reads all `gc_services` rows.

The payload splits by caller role. A **member** gets the active services with `allocated_admin_email` and `scheduling_link` stripped — the allocation is internal routing and the scheduling link reaches them in the confirmation email instead. An **admin** additionally gets `allocated_admin_name` resolved per service (email → `allowed_admins.name`) and a top-level `admins: [{name, email}]` list for the allocation dropdown.

### Step 2 — Initiate redemption

**Handler:** `gc_redeem({member_number, service_id})` ([MemberGCMarketplace.jsx](src/components/member/MemberGCMarketplace.jsx) → [actions/gc/redeem.ts](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/actions/gc/redeem.ts)).

Roughly:
1. Reads `gc_services` for `credit_cost`. **If the service is `monthly`/`yearly`, first refuses a duplicate** — an `active`/`on_hold` `gc_subscriptions` row for this member+service returns **400** *"You already have this recurring service"*, because a second subscription would have the sweep charging twice. (This is what a stale browser tab hits.)
2. Reads `gc_balances` for current balance. Returns error if insufficient.
3. INSERTs `gc_redemptions` row with `status='fulfilled'` (completed at once since 2026-12-08 — it was `'pending'` until then, and nobody ticked the queue), `credits=<credit_cost>`.
4. UPDATEs `gc_balances.balance` -= credit_cost.
5. INSERTs `gc_transactions` row: `type='redeemed'`, `amount=-credits`, `balance_after=<new>`, **stamped with the caller as actor** (2026-10-02) — the member's name when they redeem for themselves, the admin's name + `actor_role='admin'` when an admin redeems on their behalf from MembersPanel (dispatch passes `c.auth` for exactly this).

**Tables read:** `gc_services`, `gc_balances`.
**Tables written:** `gc_redemptions`, `gc_balances`, `gc_transactions`.

Then two best-effort side effects, each in its own `try/catch` — neither may fail the redemption, since the credits are already spent:

6. **Bell** — `notifyByRule('GC_credits_spent')`. If the service has an `allocated_admin_email`, the bell goes to THAT person ("<Member> has redeemed Growth Credits for <Service>"). Only an unallocated service falls back to the historical routing: the member's assigned MSM, or the whole MSM team with an "assign an MSM" prompt if they have none. The rule's `ASSIGNED_MSM` dynamic token name is retained in all three branches because the `notification_rules` row still refers to it — under allocation it simply carries the allocated team member's address.
7. **Confirmation email** — [utils/gc-redemption-email.ts](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/utils/gc-redemption-email.ts) drafts pipeline `GROWTH_CREDITS` / template `GC_redemption_confirmation` to the member, CC the allocated team member (`TEAM_MEMBER` role token). Draft mode by default (`send_mode = false`) and sandbox-aware via `pipeline_sandbox_config` for `GROWTH_CREDITS`. Tokens: `[Member Name]`, `[Member First]`, `[Service Name]`, `[Credits Spent]` (singular / plural / "0 Growth Credits (free of charge)"), `[Team Member Name]` (falls back to "Our team" when unallocated, which also drops the CC), and `[MEETING_LINK_TEXT]` (the service's `scheduling_link` as a sentence + anchor, empty when there is no link or no allocation).

8. **Subscription open — recurring services only.** A third best-effort step: INSERTs `gc_subscriptions` with `status='active'`, `last_charged_at=now()` and `next_charge_date = addInterval(today, billing_interval)`, then stamps the step-5 `gc_transactions` row with the new `subscription_id` (2026-12-08, the Recurring tab's history) from the shared [utils/gc-recurring.ts](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/utils/gc-recurring.ts) (UTC, month-end clamped — Jan 31 + monthly is Feb 28/29, **not** Mar 3, which is where a naive `setUTCMonth()` rolls over to). On success the response carries `recurring: {billing_interval, next_charge_date}`, which is what the frontend's success banner reads; on failure it is logged and omitted, never returned as an error, because the credits are already spent.

### Step 3 — Admin rejects a redemption (completed by default since 2026-12-08)

**Handler:** `gc_update_redemption({redemption_id, status})` ([actions/gc/update-redemption.ts](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/actions/gc/update-redemption.ts)). `status` must be `fulfilled` or `rejected` (400 otherwise); the stored `gc_redemptions.status` column itself is not DB-constrained.

**Since 2026-12-08 (Jake, Portal Backlog #81) a redemption is completed the moment it is made** — 46 of 47 live redemptions had sat at Pending since August — so Growth Credits → Redemptions is one list, newest first, with **Reject** (red outline, "Reject & refund" confirm) on every row not yet rejected and no Mark completed. Reject works from `pending` (older rows) or `fulfilled`, with no time limit. **It refunds exactly once:** the flip to `rejected` is claimed first (`update … where status in ('pending','fulfilled') returning`), and only the call that claims it refunds; a repeat returns `{success, already: true}`. **Recurring:** a redemption is always a subscription's FIRST charge, so only that charge is refunded (renewals already taken stand), and the live subscription is canceled only when the rejected row is the member's **newest** redemption of that service — an older one belonged to a subscription since canceled and taken again. The rules below are otherwise unchanged.

**Rejecting** a redemption (`pending` or, since 2026-12-08, `fulfilled`) refunds the credits — `gc_balances` is put back and a `gc_transactions` row of `type='refunded'` is filed (*"Redemption rejected — credits refunded"*), stamped with the rejecting admin as actor since 2026-10-02. **Fulfilling** writes no ledger row and records no actor anywhere (`gc_redemptions` has no actor column). Since 2026-08-27 it **also cancels the member+service `gc_subscriptions` row** (`status='cancelled'` + `cancelled_at`, matched on `active`/`on_hold`), or the sweep would keep charging for something VFO has just declined to deliver. Renewals never file a redemption row, so a *rejectable pending* redemption is always the INITIAL one — there is no ambiguity about which subscription is meant.

## Flow C — Admin manual credit adjustment

**Handler:** `gc_add_credits({member_number, amount, description})` ([MembersPanel.jsx](src/components/admin/MembersPanel.jsx) → [actions/gc/add-credits.ts](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/actions/gc/add-credits.ts)).

Updates `gc_balances` and inserts a `gc_transactions` row of **`type='purchased'`** with `description` defaulting to *"Credits added"*. It is **not** `'added'`, as this line claimed until 2026-09-03 — the handler reuses the SALE's type for a comp, so a granted credit is indistinguishable from a bought one by type, and `amount_usd` / `stripe_session_id` are left NULL because no money is taken. Used to manually credit (or, with negative `amount`, debit) a member's balance.

**Quarter credits (2026-10-13, v974).** Balances and the ledger hold **0.25 steps** (`numeric(10,2)` + quarter CHECKs, migration `20261013120000`); service costs and redemptions stay whole. Add and Deduct take any positive multiple of 0.25 (`isQuarterCredits`, refused otherwise, the inputs step 0.25), and every balance read — the purchase webhook, redeem, the renewal sweep, the rejected-redemption refund, `gc_load_balance`, add, deduct — goes through `gcCredits()` (`utils/gc-credits.ts`) so a numeric never meets `+` as text (#609). Proven on Test Member 59524: +0.25 → 937.25, −0.75 → 936.50, a 6-credit redeem → 930.50 and its reject-refund → 936.50, 0.3 refused.

**Deduct credits (2026-10-13, v973).** `gc_deduct_credits({member_number, amount, description})` ([MembersPanel.jsx](src/components/admin/MembersPanel.jsx) *Deduct Credits* box under Add Credits → [actions/gc/deduct-credits.ts](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/actions/gc/deduct-credits.ts)), ADMIN_ONLY like add: a positive amount in QUARTERS (since v974; whole numbers only in v973), a REQUIRED reason (the history description the member sees), never more than the balance (400), and the balance UPDATE is guarded `.eq('balance', <value read>)` so a concurrent redemption / renewal is never overwritten (409 *refresh and try again*). It writes its OWN type **`deducted`** (negative `amount`, actor stamped) — never a negative `purchased` row, which would be counted as a grant (#466). Shown as an orange *Deducted* pill in both histories and counted in `load-accounting`'s `credits_deducted` total. **Since 2026-10-21 Accounting → Growth Credits shows four headline tiles only — Revenue, Credits Sold, Credits Spent, Outstanding Balance — and its ledger uses the member History tab's own chip (`gcTypeChip`, exported from `GCMarketplaceViews.jsx`) plus a By column (`gcActorLabel`).** Its first real use is planned for Kwesi Robotham 59151's mid-contract Fusion → Catalyst downgrade (Tray: 133 − 43.75 = 89.25, now possible with quarter credits). **Note:** `gc_add_credits` still accepts a negative `amount` (recorded as an *Added* row) — deduct is the proper path.

**This conflation reached members.** Both credit histories keyed their label on `type` and so told 27 members across 31 rows that they had *purchased* credits they were given — one of them reported buying credits that appear nowhere in Stripe, correctly, because the portal said so. Since 2026-09-03 every reader derives the word from `stripe_session_id` instead (absent ⇒ *"added"*), and `load-accounting.ts` splits the totals the same way: `credits_purchased` counted 3,257 when 2 credits had ever been sold. **The row is still written as `purchased`** — the fix is at the readers, so anything new reading this table must apply the same test (#466). **Who granted a credit is recorded only from 2026-10-02:** `gc_add_credits` now stamps the calling admin's name on the row (`actor_name` / `actor_role='admin'`, see [Who did it](#who-did-it--the-actor-stamp-2026-10-02-v937)). Every grant before that date carries no actor and stays unanswerable (#466e) — the stamp is not backfillable.

In `ADMIN_ONLY_ACTIONS`. Member callers cannot.

## Flow D — Service catalog management

**Handler:** `gc_manage_service({service_id?, name, credit_cost, description?, category?, active?, allocated_admin_email?, scheduling_link?})` ([actions/gc/manage-service.ts](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/actions/gc/manage-service.ts)). Flat fields, not a `{mode, service}` envelope. Insert or update on `gc_services`. `name` is required and `credit_cost` must be a finite number `>= 0` (0 is a legitimate cost — "Website Exploratory Meeting" is free).

**Delete branch:** `{service_id, mode: 'delete'}`. Runs before the name/cost validation (a delete carries neither), and requires only `service_id`. `gc_redemptions.service_id` is `ON DELETE NO ACTION`, so a service anyone has ever redeemed cannot be deleted — the handler catches Postgres `23503` and returns **400** "This service has redemption history — set it Inactive instead." Redemptions are never cascaded or deleted. The panel surfaces that message through its existing flash.

Also accepts **`billing_interval`** on both insert and update — `one_time` (the default, applied when the key is absent, null or empty) | `monthly` | `yearly`, anything else 400s, and the DB carries the same CHECK. It is the **Frequency** dropdown in the Growth Credits panel (*1 time / Monthly / Yearly*), on both the add-row and every existing row.

Also accepts the two allocation fields, on both insert and update: `allocated_admin_email` and `scheduling_link`. Both are trimmed, an empty string becomes `null`, and a non-null `allocated_admin_email` is rejected with a 400 unless it matches a row in `allowed_admins` — a typo here would silently orphan every redemption of the service. Edited in Automation & Config → Growth Credits ([GrowthCreditsPanel.jsx](src/components/admin/GrowthCreditsPanel.jsx)); the caller always sends the current values alongside whatever it is changing, so saving one field never wipes the others.

Admin-only.

## Flow E — Recurring services (2026-08-27)

### E1 — Making a service recurring

Flow D's `billing_interval`. **One-time is the not-null default, so every pre-existing service is untouched and the whole one-time path above is unchanged.** Nothing about a *service's* cadence retroactively affects redemptions already made — the sweep re-reads the service each night, and flipping a live service back to `one_time` (or inactive) makes its subscriptions skip in place (E3).

### E2 — Subscribing

There is no separate "subscribe" action: **the member redeems the service in the ordinary way** (Flow B), which pays for the first period and files the `gc_redemptions` row the Redemptions list shows (completed at once since 2026-12-08). Step 8 of that flow opens the `gc_subscriptions` row. A duplicate redeem while a live subscription exists is refused (Flow B step 1).

### E3 — The nightly sweep

**Handler:** `automation_GC_recurring_sweep` ([actions/gc/recurring-sweep.ts](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/actions/gc/recurring-sweep.ts)), `PUBLIC_HANDLERS`, service-role `Authorization` gate — modelled on `automation_GROWTH_overdue_sweep`. Cron `gc-recurring-sweep-daily` @ **12:30 UTC**. Returns `{ok, charged, held, skipped}`.

Candidates: `status in ('active','on_hold') AND next_charge_date <= today`. Per row:

1. **Re-read the service.** Missing, `active=false`, or back to `one_time` → **skip in place**, counted in `skipped`. The row keeps its now-past `next_charge_date`, so restoring the service charges it once on the next tick rather than back-billing the gap.
2. **Charge the service's CURRENT `credit_cost`** — a price change applies from the next renewal; nothing is snapshotted on the subscription.
3. **Claim the period optimistically, BEFORE spending anything.** The UPDATE advances `next_charge_date`, stamps `last_charged_at`, sets `status='active'` and clears `on_hold_notified_at`, filtered with `.eq("next_charge_date", <the value this run read>)`, then `.select()`s. Zero rows = another run already claimed this period → skip, balance untouched. Only after the claim lands is `gc_balances` decremented and the `gc_transactions` row filed.
4. **Re-anchor from TODAY, never from the stored due date** (gotcha **#456**). A row funded weeks after going on hold is charged **once** and lands a full period in the future; anchoring on the due date would have it charged every night until it "caught up".
5. **Insufficient balance** → `status='on_hold'` + `on_hold_notified_at` stamped (behind `.is("on_hold_notified_at", null)`, so exactly **one** out-of-credits email per hold episode; later ticks just count as `skipped`). **`next_charge_date` is deliberately NOT advanced** — the member is charged for the period they are actually starting, whenever they fund it.
6. **Renewals write `gc_transactions` ONLY** — `type='redeemed'`, description `"<Service Name> (renewal)"`, actor `GC_SYSTEM_ACTOR` (`"System"` / `system`, since 2026-10-02) — and **never** a `gc_redemptions` row. Charge 2..n is not a new request for the fulfilment queue to work, so from the second charge on the ledger is the entire audit trail.

**No weekend skip**, deliberately — unlike the growth-overdue sweep it was cloned from. These are date-anchored charges and member-facing emails, not admin bells landing on a Saturday.

### E4 — The two emails

[utils/gc-recurring-email.ts](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/utils/gc-recurring-email.ts), pipeline `GROWTH_CREDITS`, both fire-and-forget from the sweep and both **draft mode** (`send_mode=false`), To `RECIPIENT` (the member) / Cc `TEAM_MEMBER` (the service's allocated admin). Sandbox-aware via `pipeline_sandbox_config`; a missing or inactive template is a **logged skip**, never an error — the money has already moved. Function replacers throughout (#438).

| Template | Row | When | Tokens |
|---|---|---|---|
| `GC_recurring_renewal` | 244 | Charge 2..n succeeded | `[Member Name]` `[Member First]` `[Service Name]` `[Credits Spent]` `[Credit Balance]` (balance AFTER) `[Team Member Name]` |
| `GC_recurring_out_of_credits` | 245 | The renewal could not be taken; row parked `on_hold` | same, but `[Credits Needed]` in place of `[Credits Spent]`, and `[Credit Balance]` is the balance that fell short |

**No new `notification_rules` key.** The existing `GC_credits_spent` bell fires on the initial redemption only — a renewal is not a new ask, so nobody is rung.

### E5 — Cancelling

Three routes, all landing on `status='cancelled'` + `cancelled_at`:

- **The member**, from the Services tab — `gc_cancel_subscription`.
- **An admin on their behalf**, from MembersPanel → member → Growth Credits → Services — the same action with that member's number.
- **Automatically**, when an admin **rejects** the initial redemption (Flow B step 3).

**No refund and no proration** — the period already paid for stands; cancelling only stops the next charge. `gc_cancel_subscription` sits in `MEMBER_SCOPED_ACTIONS`, which rewrites **only `body.member_number`** — so the handler's `.eq("member_number", …)` **is** the ownership guard (#455), and a zero-row `.select()` returns 404 rather than a false success.

### E5b — Re-anchoring the schedule: `gc_update_subscription_date` (2026-09-09, v820) — ADMIN ONLY

An admin can move a live subscription's schedule from the *"Subscribed - renews «date»"* row (a borderless **Edit date** link beside Cancel, `adminMode` only — a member never sees it). Body `{subscription_id, start_date}`, `start_date` as `YYYY-MM-DD`. The action is in **`ADMIN_ONLY_ACTIONS`** and **deliberately NOT in `MEMBER_SCOPED_ACTIONS`**: it is addressed by subscription id and reads the owning member off the row, so there is no `member_number` in the body for that list to rewrite (#455 — name the field the handler filters on).

**`start_date` IS DAY 1 OF THE CURRENT PERIOD, NOT THE NEXT CHARGE DATE, AND THAT IS THE WHOLE POINT (user decision, "Option B").** `gc_redeem` deducts the service's credits **synchronously** and sets `next_charge_date` one interval out, so a subscriber is **already paid for the period they are sitting in**. Editing `next_charge_date` directly therefore invites a second deduction: a yearly service redeemed 2026-09-09 and "rescheduled" to 09/17/2026 would have taken another 10 credits eight days later — caught by Jake before Save, and indistinguishable from a legitimate renewal afterwards (**#478**). So the handler stores **`next_charge_date = addInterval(start_date, gc_services.billing_interval)`** using the **same `utils/gc-recurring.ts addInterval`** the redeem path and the sweep use, and **no credits move**.

**Refusals:** a date that is not a real calendar date; a `cancelled` subscription; a service that is no longer recurring (`billing_interval='one_time'`); and a `start_date` whose computed renewal is **before today UTC**, which would charge on the very next sweep. The UPDATE also carries an optimistic **`.eq("next_charge_date", <the value just read>)`** and returns **409** if the sweep moved the row underneath the edit.

**What the admin sees.** Dialog *"Reschedule recurring service"*: *"Set the date «service» starts. It currently starts «renewal minus one interval»."* + a date input + a live derived line *"Renews «start + interval», then every month|year. No additional credits are taken."* — red, with Save disabled, when the computed renewal is already past. On success the banner reads *"«service» now starts «d» and renews «the SERVER-derived renewal». No additional credits were taken."* `addIntervalLocal` / `subIntervalLocal` in `GCMarketplaceViews.jsx` mirror the backend's month-end clamping and say so in a comment; the displayed renewal after Save is the server's value, not the mirror's.

### E6b — The Recurring tab (2026-12-08, Portal Backlog #81)

What has been charged and what is due, on three screens through ONE component, [GCRecurringView.jsx](src/components/shared/GCRecurringView.jsx): the member portal's GC Marketplace and the admin member profile's Growth Credit Marketplace (**Dashboard · Services · Recurring · History**, `gc_load_subscriptions`), and More ▾ → Growth Credits (**Redemptions · Purchases · Recurring · Menu**, `gc_recurring_load`, ADMIN_ONLY, with search and an All statuses filter). Laid out exactly like Accounting → Members → Advisor Membership Fees (Jake): one card per subscription — the member's name (admin page) or the service, the credits per month/year, the next charge, how many charges were taken, a status tag (Active / On hold / Paused = the service is off or no longer recurring / Canceled), and **Not enough credits** on an ACTIVE one the balance will not cover however far off the charge is (Jake: keep it) — that opens to its schedule: every charge (`gc_transactions` with its `subscription_id`: First charge, Renewal, Refund), then **only the next charge** (Jake: up to the next renewal, the one date `next_charge_date` holds), Scheduled, On hold - needs credits or Paused. View only: Cancel and Edit date stay on Services. Proven on the test site 2026-12-08: a first charge linked, a renewal linked and stamped System, an on-hold, a reject → refund linked and the subscription canceled.

### E6 — What the member and the admin see

Both surfaces render the **same component**, [GCMarketplaceViews.jsx](src/components/shared/GCMarketplaceViews.jsx) (`GCServicesView` + `GCTransactionHistory`), so they cannot drift; `adminMode` only changes copy and hides Buy-credits. A recurring row reads `N credits / month|year`; a live subscription replaces Redeem with a **Subscribed — renews \<date\>** pill (or **On hold — add credits to resume**) plus a Cancel behind a confirm modal, and the recurring redeem modal spells the repeat charge out before anything is spent.

## Flow F — Sales, the public Black Friday page, and Purchases (2026-11-20)

**The switch.** `portal_feature_flags.gc_black_friday` (Off / On for all; On for good and off the Feature Switches tab since 2026-12-22 (flip by SQL only)). Released **Off** on live. Off = `loadCurrentPromotion` returns null, so there is no sale ANYWHERE: no bar, no bonus at checkout, and `/black-friday` reads *"Growth Credits - There is no sale running right now"* with nothing about Black Friday (nor while it loads, nor in the tab title). Orders already checked out keep their bonus and Allocate still works.

**The sale window.** `gc_promotions` (one row per sale: `starts_at`, `ends_at`, `bonus` = the deal, `{"max_free": 10, "credit_price": 100}` since 2026-11-21 — `{"1": 1, "10": 10}`, a bonus on two fixed packs, before). Live row `black_friday_2026`: Fri 27 Nov 2026 12:00am PT → Tue 1 Dec 12:00am PT (`08:00Z` both ends). **`bonus.first_ends_at`** (2026-11-24, display only, optional) is the FIRST ending, `2026-11-30T08:00Z` = Sun 29 Nov 11:59 PM PST: the website counts down to it, then restarts as *Extended* to `ends_at`; the server ignores it and sells the deal from `starts_at` to `ends_at` without a break. Read by [utils/gc-promotions.ts](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/utils/gc-promotions.ts). To end a sale early, set `ends_at` to now; on the test site the dates are moved freely to test each phase.

**Rules (Jake, 2026-11-20, after the client asked "can they just buy 3 and get 6?").** The deal is separate from the packages: buy **any number of credits from 1 to 10 at $100 each and get the same number free**, up to **10 free credits per member per sale across any number of purchases** (2 + 6 + 1 + 1 is fine). The usual packages (1 / 10 / 20 / 50) keep their normal prices and NEVER carry a bonus. `promoDeal` reads the row; `promoFreeUsedByMember` / `promoFreeUsedByEmail` add up `bonus_credits` of orders `clearing`, `paid` or `allocated` (a failed bank payment frees them). The bonus is decided at CHECKOUT (`gc_create_checkout` with `deal: true`, refused over what is left) and stamped on the session, so a bank payment that clears after the sale still gets it. A new deal checkout expires the member's (or the public email's) older unpaid deal checkouts (Stripe `…/expire`), so the cap holds. *(Shipped first, 2026-11-20 only: a bonus on the 1 and 10 packs, each once per member.)*

**What a member sees** ([BlackFridayPromo.jsx](src/components/shared/BlackFridayPromo.jsx), [src/lib/gcPromo.js](src/lib/gcPromo.js) — one shared `gc_promo_status` fetch, the countdown runs on the server's clock; **no answer is not "no sale"**: a failed fetch is tried again after 1.5 s, 3 s, 6 s and then every 10 s, and at once when the browser comes back online, until it answers or nothing on screen uses it, and `failed` counts the misses (2026-11-24), so the bar and banner appear once the connection is back): a bar under the member portal header on EVERY tab for members with the marketplace (not Tier 1) — *"Starts in"* before the sale, *"Ends in"* during it, gone after; a dark band on a light portal, a LIGHT band in dark mode. Click (the gold *Shop Black Friday Deal* button, or anywhere on the bar) = GC Marketplace with the packages in view. **The phases** (`useGcPromo`, each flips by itself on an open page): (1) before `starts_at` — *"Starts in"*, *"Starts Fri, Nov 27 at 12:00 AM PST"*; (2) to `bonus.first_ends_at` — *"Ends in"*, *"Weekend offer ends Sunday, November 29 at 11:59 PM PST"*; (3) `extended`, to `ends_at` — big gold **EXTENDED** lettering (`BfExtended`, drawn in code, never an image), *Through Cyber Monday* / a *Cyber Monday* tag, *Shop Cyber Monday Deal*, *"Offer ends Monday, November 30 at 11:59 PM PST"* (`endsLine`); (4) after `ends_at` the bar and banner are gone and the page says the sale has ended. With no `first_ends_at` there is no phase 3 and phase 2 reads *"Offer ends …"* (Jake, 2026-11-24). On the GC Marketplace the Black Friday banner above the (plain) packages holds a **− n +** picker (1 to the member's free credits left), *"6 Growth Credits, 3 + 3 free for $300 · 7 free left"* and **Get the deal** → `/growth-credits-pay?credits=<n>&deal=1`; with none left it reads *"You've had all 10 free credits in this sale."* `gc_promo_member_claims` (MEMBER_SCOPED) returns `{free_used, max_free, remaining}`.

**The public page `/black-friday`** ([BlackFridayPage.jsx](src/pages/BlackFridayPage.jsx), no sign-in, emitted as a route file): countdown hero (*"Whether you're looking to strengthen your brand, expand your network, or generate more VFO opportunities, Growth Credits can help you put the right resources in place for 2027."*, wording by Jake 2026-11-24); **before the sale that top section is the whole page**, filling the screen with the countdown, the start time and the list below, no picker and no form; **under the timer, before and during the sale, "Redeem your Growth Credits for services like..."** and six ticked lines (`GC_USES`, marketing's text word for word, drawn in code; not on the thank-you, not with no sale - 2026-11-24); during the sale a gold **Get the deal** button between the timer and the list scrolls to the picker, which the list pushes off the first screen; during it a *"How many credits would you like?"* card with buttons 1-10 and the total / price / struck value, then first name, last name, email and phone (all required) under *"Enter your information below to add your Growth Credits to your VFO Portal…"* / *"This offer is available to ERT members only. Each member may get up to 10 free credits in total."*; the button reads *Select a Growth Credit Package* until a number is picked (wording by Jake, 2026-11-20). *Continue to payment* saves the details in sessionStorage `gcPublicBuyer` and opens `/growth-credits-pay?credits=<n>&public=1&deal=1`, which calls **`gc_public_checkout`** (PUBLIC, rate-limited 10/h per platform IP #531, the deal only, refused over the free credits the EMAIL has left — counting a member who used the deal in the portal under that email). Its session has `metadata.payment_kind='gc_public'` and **no member number**; memo *"1 Growth Credit + 1 Free (Black Friday) - Public page - <name as typed>"*. Stripe returns to `/black-friday?paid=1&m=<method>` (a thank-you card). **Loading and a dropped connection (2026-11-24):** the page is one full dark screen from the first paint (its route file paints the same background until React draws, then `RouteFallback`, then the page; the background is `src/lib/bfHeroBg.js`), a small spinner shows after half a second, and the content fades in, with no *"Loading..."* and no white. After three missed tries, or 12 seconds, it says *"We're having trouble connecting"* with **Try again** while the tries go on; *"There is no sale running right now"* is only ever the server's answer. A buyer back from paying gets the thank-you either way. `/growth-credits-pay` for the deal shows the same message when the sale status or the member's free-credits check gets no answer (it used to say the sale was not running, or that the free credits were used up).

**The webhook for a public order credits NOBODY.** `checkout.session.completed` → order `paid` (card) or `clearing` (bank); `async_payment_succeeded` → `paid`; `async_payment_failed` → `failed` (frees the deal). The first of these sends the buyer **`GC_public_order_received`** (*"Growth Credits - Black Friday order received - <buyer>"*, To the typed email, Cc Tray, Bcc Paul/Anton/Daniel; `[PAYMENT_LINE]` card vs bank; latch `gc_orders.buyer_email_sent_at`, #611).

**Growth Credits → Purchases** (admin, open to every admin since 2026-11-25; sub-tabs **Redemptions · Purchases · Menu**, all 1320 wide; [GCPurchasesTable.jsx](src/components/admin/GCPurchasesTable.jsx) in the Advisor Onboarding list's style). `gc_purchases_load` lists every sale — `gc_orders` from 2026-11-20 plus older portal sales from `gc_transactions` — Name (a portal buyer's name opens their profile, no member number shown, 2026-11-30) · Email · Source (Portal / Public page) · Amount Paid (method + card fee) · Credits (*"10 + 10 free"*) · Date · Member. A public order that has cleared reads **Needs allocation**, opened on the best suggestion from [utils/name-match.ts](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/utils/name-match.ts) (email on any member address/login/contact, phone on contacts, last name + first name / ~100 nickname groups such as *Jacob = Jake* / first 3 letters, company email domain) with its reasons, and a search over every member. **Allocate → Confirm** = `gc_allocate_order` (ADMIN_ONLY + tab): claims the order `paid → allocated` first, refuses a member with no `member_plugin_settings` row, and if that member has fewer free credits left than the order carries returns `already_used` + `remaining` — the screen then offers **Add N + R free** (or **Add N paid only** when none are left; `cap_bonus`, the order's bonus cut to what is left). Credits through `creditGcPurchase`, so the member gets the usual invoice + receipt, Cc'd to the buyer's typed email when it is not theirs. No bell (Jake).

**Email wording.** `[PROMO]` in `GC_purchase_invoicereceipt` and `GC_purchase_ach_confirmation` (subject *"Growth Credits - [PROMO]Invoice & Receipt - …"*, body *"Thank you for your [PROMO]purchase of [Credits]…"*) fills as *"Black Friday "* on a sale purchase and blank otherwise; `[Credits]` reads *"1 Growth Credit + 1 free"*; both PDFs gain a *"Black Friday Bonus: N free"* line.

**Not exercised on the test site:** a portal BOGO paid by BANK (the `[PROMO]` bank-started email), a failed bank payment freeing a deal, the older-session expiry, the rate limit — JLathamERT/vfo-edge-functions#609.

## Who did it — the actor stamp (2026-10-02, v937)

`gc_transactions` gained **`actor_name`** + **`actor_role`** (`member` | `admin` | `system`, nullable) in `20261002190000_gc_transactions_actor.sql`. Resolved by [utils/gc-actor.ts](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/utils/gc-actor.ts) `gcActorFor(supabase, auth)`, which never throws (an unresolvable caller stamps NULL). **The actor is stored as a NAME, never an email**, because `gc_load_transactions` is `select("*")` and member-callable — whatever is in the row reaches the member's own portal (#577).

| Writer | Row | `actor_name` | `actor_role` |
|---|---|---|---|
| `gc_redeem` — member self-redeem | `redeemed` | `members.first_name + last_name` | `member` |
| `gc_redeem` — admin on the member's behalf | `redeemed` | `allowed_admins.name` (session email if the admin row has no name) | `admin` |
| `gc_add_credits` | `purchased` (a comp) | `allowed_admins.name` | `admin` |
| `gc_deduct_credits` (2026-10-13) | `deducted` | `allowed_admins.name` | `admin` |
| `membership_gc_plan_save` (2026-10-21) — a Corporate Member's membership paid in credits | `membership` | `allowed_admins.name` | `admin` |
| `automation_MEMBERSHIP_sweep` — that membership's yearly renewal | `membership` | `"System"` (`GC_SYSTEM_ACTOR`) | `system` |
| `gc_update_redemption` reject → refund | `refunded` | `allowed_admins.name` | `admin` |
| `automation_GC_recurring_sweep` renewal | `redeemed` | `"System"` (`GC_SYSTEM_ACTOR`) | `system` |
| `fulfillGrowthCredits` (Stripe webhook) | `purchased` (a sale) | — not stamped | — |

**Rows written before 2026-10-02 carry no actor and cannot be backfilled.** The gap this partly closes is #466e: a grant, redemption, refund or renewal from 2026-10-02 records who; nothing earlier does, `gc_redemptions` itself still records no actor, and the fulfil path of `gc_update_redemption` writes nothing at all.

**The History sub-tab** (`GCTransactionHistory` in [GCMarketplaceViews.jsx](src/components/shared/GCMarketplaceViews.jsx) — the same component on the member portal and on admin Members → member → GC Marketplace) is a grid with a header row **Description | Date | By | Type | Credits | Balance**. **By** reads the member's name, *"«Name» (admin)"*, *"System (renewal)"*, or *"—"* when the row has no actor. **Type** is a capitalised pill — **Redeemed / Added / Purchased / Refunded** — with Added vs Purchased still derived from `stripe_session_id`, not from `type` (#466). Credits and Balance share one 13px semibold style.

**Live status.** Proven 2026-10-02 on Test Member 59524: an admin redemption read *"Jake Latham (admin)"* and its reject → refund row likewise. **Not yet exercised:** a member self-redeem stamp, a `gc_add_credits` stamp, and a renewal *"System"* stamp (no sweep has charged since deploy).

## Tables touched (composite)

- **Read:** `gc_services`, `gc_balances`, `gc_transactions`, `gc_redemptions`, `gc_subscriptions`, `gc_promotions`, `gc_orders`, `portal_feature_flags` (`gc_black_friday`), and for the Allocate suggestions `members`, `member_logins`, `member_contacts`.
- **Written:** `gc_orders` (insert/update, 2026-11-20), `public_rate_hits` (the public checkout), `gc_balances` (upsert), `gc_transactions` (insert incl. `type='bonus'`; `docs_emailed_at` / `invoice_number` / `receipt_number` update), `gc_purchase_notices` (insert/delete), `document_numbers` (insert), `gc_redemptions` (insert/update), `gc_services` (insert/update/delete), `gc_subscriptions` (insert/update).

## Downstream chains

- Stripe purchase → Stripe webhook is the only chain trigger. It chains `automation_GC_purchase_invoicereceipt` (the member's invoice + receipt, Step 4), sends the bank "payment started" email in-process, and raises the MSM FYI bell.
- `automation_GC_recurring_sweep` chains nothing; its two emails are drafted in-process.

## Frontend touch-points

- [MemberGCMarketplace.jsx](src/components/member/MemberGCMarketplace.jsx) — member view: balance card + package cards (no Buy button), its own loading skeleton (`GCMarketplaceSkeleton`, also the portal's while it loads on this tab). Calls `gc_load_balance`, `gc_load_transactions`, `gc_promo_member_claims`; the purchase itself is `/growth-credits-pay` (`gc_create_checkout`). Its Services/History tabs are the shared views below.
- [GrowthCreditsPayPage.jsx](src/pages/GrowthCreditsPayPage.jsx) (`/growth-credits-pay`), [BlackFridayPage.jsx](src/pages/BlackFridayPage.jsx) (`/black-friday`), [BlackFridayPromo.jsx](src/components/shared/BlackFridayPromo.jsx) (the bar + banner), [GCPurchasesTable.jsx](src/components/admin/GCPurchasesTable.jsx) (Purchases) — Flow F.
- [GCMarketplaceViews.jsx](src/components/shared/GCMarketplaceViews.jsx) — the shared Services + History views (2026-11-20: a balance card, then each category under the portal's card heading with services as tiles — cost pill, *Renews every month* pill, two-line Objective, *Details* inside the tile, Redeem / Cancel). Calls `gc_load_services`, `gc_load_subscriptions`, `gc_redeem`, `gc_cancel_subscription`.
- [MembersPanel.jsx](src/components/admin/MembersPanel.jsx) `MemberGC` — admin view per-member, sub-tabs **Dashboard | Services | History**. Dashboard is admin-only (balance, stats, `gc_add_credits`); Services and History are the shared views, passed the member's number so an admin can redeem or cancel on their behalf.

## Auth

- `gc_add_credits` and `gc_deduct_credits` ARE in `ADMIN_ONLY_ACTIONS` (corrected 2026-10-13 — this line said otherwise); `gc_redeem` and `gc_create_checkout` are NOT. `gc_create_checkout` sits in **`MEMBER_SCOPED_ACTIONS`** ([constants/role-gates.ts](C:/vfo-edge-functions/supabase/functions/vfo-admin-api/constants/role-gates.ts)), so a member calls it for their own `member_number` — the router rewrites `body.member_number` to the caller's — and the price is derived server-side from `GC_PACKAGES` rather than from the request. An earlier admin-only gate here **did** 403 the member purchase flow; it was fixed together with server-side pricing (**GOTCHAS #210**).
- 2026-11-20: `gc_promo_status` and `gc_public_checkout` are PUBLIC and in no gate list by design (the first reads only `gc_promotions` and the switch; the second chooses nothing but a sale package and the buyer's own details, credits nobody, and is rate-limited). `gc_promo_member_claims` is in `MEMBER_SCOPED_ACTIONS` + `MEMBER_TIER2_ACTIONS` (reads by `member_number` alone, so the rewrite is its fence). `gc_purchases_load` and `gc_allocate_order` are `ADMIN_ONLY_ACTIONS` (no tab key since 2026-11-25). So is `gc_recurring_load` (2026-12-08); the member's own Recurring tab reads `gc_load_subscriptions` (MEMBER_SCOPED, its charges fenced to the same member).

## Failure modes

1. **Purchase lag between the redirect and fulfillment — real, but no longer silent.** The balance still only rises when the webhook lands, so there is always a window after Stripe returns the buyer. **The size of it depends entirely on the method, and the UI now says so** (`MemberGCMarketplace.jsx`, off the `&m=` param on the return URL): a **card** payment settles in seconds, so the portal shows *"Payment received. Adding your credits…"* and **polls `gc_load_balance` every 3s for up to 30s**, confirming with the new balance the moment it rises; an **ACH** payment settles over **days**, so it shows a persistent (non-dismissing) banner explaining that the credits will appear automatically once the transfer clears. The remaining exposure is a card purchase whose webhook takes longer than the 30s poll — the banner simply stops updating and the balance is correct on the next load.
2. **Webhook double-credit — GUARDED.** `fulfillGrowthCredits()` in `router/webhooks.ts` looks for an existing `gc_transactions` row carrying the same **`stripe_session_id`** before crediting anything, so Stripe's at-least-once redelivery cannot double-credit a purchase. Routing is on **`session.metadata.pipeline === "GROWTH_CREDITS"`**, and the helper is shared by the two events that can fulfill one — `checkout.session.completed` **only when `session.payment_status === "paid"`** (card; an ACH session completes as `processing`) and `checkout.session.async_payment_succeeded` (ACH, on settlement) — so the card and ACH paths cannot drift and cannot both credit the same session. *(This doc previously said the handler did NOT check for prior fulfillment. That is stale.)*
3. **`gc_redeem` race** — the balance check + decrement are not in a DB transaction. Two concurrent redemptions could oversell. Probably benign at low volume. **Still open** — unlike the purchase path, there is no session-id equivalent to latch on.
4. **Rejected redemption — REFUNDED AUTOMATICALLY, no admin action needed.** *(Since 2026-12-08 a `fulfilled` row is rejectable too and the refund is guarded by claiming the status flip first — Flow B step 3; the text below is the older read-then-check.)* `actions/gc/update-redemption.ts` on `status='rejected'` re-reads the redemption, and **only if it is still `pending`** credits `gc_redemptions.credits` back to `gc_balances` and appends a `gc_transactions` row of type **`refunded`** (*"Redemption rejected — credits refunded"*). It also **cancels any `active`/`on_hold` `gc_subscriptions` row** for that member + service, so the recurring sweep stops charging for something VFO just declined to deliver (renewals never file a redemption row, so a rejectable pending one is always the INITIAL redemption). The `pending` test is what stops a second rejection click from refunding twice. *(This doc previously said an admin had to refund by hand with `gc_add_credits`; that contradicted Flow B step 3, and step 3 was the correct one.)*

## Open questions

1. ~~The admin-only gate on `gc_create_checkout`~~ — **resolved**: it is `MEMBER_SCOPED`, see the Auth note (#210).
2. ~~Webhook idempotency~~ — **resolved**: the `stripe_session_id` lookup in `fulfillGrowthCredits()` is the dedupe, so Stripe's `delivery_attempt` header does not need to be read. See failure mode 2.

## Cross-references

- Marketplace tables: [../tables/marketplace-gc.md](../tables/marketplace-gc.md)
- Stripe webhook handler detail: [stripe-webhook.md](stripe-webhook.md#sub-branch-a1--gc-credit-purchase)
- Stripe API: [../integrations/stripe.md](../integrations/stripe.md)
