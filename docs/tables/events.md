# Events tables *(NEW 2026-11-25)*

Migration `20261125210000_events.sql`. All five are RLS on + deny-all (anon probe `*/0` on the test site, 2026-11-25). Flow: [../flows/events.md](../flows/events.md).

## `events`

One row per event. `key` (unique), `name`, `starts_on`, `ends_on` (CHECK not before the start), `location`, `date_note` (*"Dates and location to be confirmed"*), `description` (since 2026-12-02 the header's small italic line, the accredited sessions' dates; not in emails), `free_guests` (default 4), `active`. The current event is the first active one that is not over, Pacific date (`loadActiveEvent`). Seeded: `vfo_collective_2027`.

## `event_tickets`

The price phases. `event_id`, `key` (unique per event: `early_bird`, `regular`, `late`), `name`, `price`, `opens_at` (NULL = open from the start), `closes_at` (exclusive), `sort_order`. Seeded Pacific: $395 to 12/31/2026, $549 to 04/30/2027, $699 to 06/21/2027. Early Bird moved to end 02/28/2027 11:59 PM, Regular from 03/01/2027, on both sites (Lindsay, 2026-12-02). Regular to end 05/31/2027 11:59 PM and Late to run 06/01 to 08/01/2027 11:59 PM, on both sites (Lindsay, 2026-12-03).

## `event_orders`

> **Made date (2026-12-03):** `made_at` — when the payment was made (card success, ACH start) or arrived (typed at Check cleared / Mark received). Only where Accounting files the payment reads it; NULL = fall back to the old date. See [flows/accounting-payment-month.md](../flows/accounting-payment-month.md).

| Column | Notes |
|---|---|
| `kind` | `paid` \| `complimentary` (one per event and member, partial unique index) |
| `source` | `portal` \| `public` |
| `ticket_id`, `ticket_name`, `unit_price`, `quantity` | what was bought, as sold |
| `member_number`, `link_type` | `member` (the buyer IS that member) \| `guest_of` \| `none` \| NULL (a public order not answered yet). CHECK: a link other than `none` needs a member. No foreign key |
| `claimed_link`, `claimed_member_name` | what a public buyer said: `member` \| `invited` \| `none`, and the name they picked |
| `buyer_first_name` / `_last_name` / `_email` / `_phone` | |
| `price`, `card_fee`, `amount_total`, `payment_method` | tickets, the card gross-up, what Stripe charged, `card` \| `ach` |
| `stripe_session_id` (unique), `stripe_payment_intent_id`, `stripe_account`, `sandbox` | |
| `status` | `checkout` \| `clearing` \| `paid` \| `failed` \| `expired` \| `refunded` (every ticket); complimentary: `registered` \| `cancelled` (CHECK) |
| `paid_at`, `allocated_at`, `allocated_by` | `allocated_by` is a NAME |
| `invoice_number`, `receipt_number`, `docs_emailed_at`, `confirmation_sent_at` | the documents and the two latches |
| `refunded_amount` | follows Stripe's total |
| `staging_tester` | TEST SITE ONLY: who was signed in when a public-page order was placed; its emails go to them. Always null on live (2026-12-04, migration `20261204180000`) |

## `event_attendees`

One row per PERSON (a paid order has exactly one per ticket). `order_id` (cascade), `kind` `buyer` \| `guest` \| `corporate`, `member_number` (the buyer who is a member, a corporate member), `first_name`, `last_name`, `email`, `phone`, `guest_type` (a guest only: `Accountant Partner` \| `CFP` \| `EA Partner` \| `Personal Guest` \| `VFO Specialist`, check-constrained; null for everyone else and for guests saved before 2026-12-02, `20261202190000_event_attendees_guest_type.sql`; CFP added 2026-12-03), `designations` (`text[]`, anyone coming: any of `CPA` \| `CFP` \| `EA`, check-constrained, null = none ticked or saved before 2026-12-03; `20261203190000_event_attendees_designations.sql`), `refund_id` (→ `event_refunds`, set null), `cancelled_at` (no longer coming), `checked_in_at`, `checked_in_by` (a NAME).

## `event_refunds`

One row per Refund click. `order_id` (cascade), `amount`, `stripe_refund_id` (unique), `status` `pending` (claimed, Stripe not answered) \| `succeeded` \| `failed`, `error`, `refunded_by` (a NAME), `email_sent_at`, `keep_place` (boolean, not null, default false: the refund kept the people's places by moving them to their Tier 3 member's free registration; 2026-12-04, migration `20261204170000`).

Also: `document_numbers.event_order_id` ([documents.md](documents.md)), `pipeline_sandbox_config` row `EVENTS` (`stripe_account='ert'`), switch `events`, six `email_templates` rows (pipeline `EVENTS`: four in `20261125211000_event_email_templates.sql`, `EVENT_registration_link` in `20261202120000_event_registration_link_template.sql`, `EVENT_corporate_registration_confirmation` in `20261204150000_...`; wording changes in `20261202120100_...`, `20261204120000_...` (tickets email), `20261204150000_...` (registration) and `20261204170100_...` (refund)).
