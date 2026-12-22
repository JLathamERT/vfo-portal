# Specialist revenue records: No Rebate, partner commission, introduction payments

Added 2026-12-07 (Portal 2027, piece 1; plan → [../plans/portal-2027/README.md](../plans/portal-2027/README.md)). The details the revenue sheets tracked that the portal did not: which specialist deals are **No Rebate**, the **partner commission** on each member share, and the monthly **introduction payments**. The leaderboards and member statements (pieces 3 and 4) read these.

## 1. Trigger

- **Accounting → Specialist Revenue → New Payment** (`SpecialistPaymentInput.jsx`): Save on any method calls `specialist_revenue_send_request`, or `specialist_revenue_recurring_create` for a monthly or quarterly plan (a quarterly plan's first charge month, this month to 12 ahead, since 2026-12-22).
- **Members → a member → Profile ▾ → Introductions** (`MemberIntroductionsTab.jsx`): the tab loads with `member_introductions_load`, and **Pay** calls `member_introduction_pay`.

## 2. Step by step

### No Rebate (per member line)

- The form shows a **No Rebate** switch (house `Switch`) under each member recipient, except on a VFOS IAG Inter-Company Transfer. When it is on, the note reads: *The member share is tracked only: the member already has it, so it is not charged or paid. The ERT / VFOS share is charged as normal.* The form's Member total and the gross leave that share out.
- **Server** (`send-request.ts`, `recurring-create.ts`): `no_rebate` is honoured only on a member line and never on an inter-company request. The typed member figure is stored in **`no_rebate_member_share`**, and **`member_share` = 0**. So the line adds nothing to the gross charged, and the payout engine closes it as `no_payout_due` (no transfer, no email, no Money Mapping). The line's `ert_share` / `vfos_share` are charged and paid exactly as on any line.
- A No Rebate line never earns partner commission and never counts toward the accreditation rebate (decision 1).

### Partner commission (recorded only)

`utils/specialist-revenue-commission.ts` `commissionsFor(supabase, lines)`, run once when the request or plan is saved (not for *Record deals*, `payment_method:'none'`):

- **Base** = `ert_share + vfos_share` of the line. Nothing when the base is 0, on a No Rebate line, or on a non-member line.
- **Accountant** (`members.member_category='accountant'`): the partner is the one member on the other end of their `member_connections` row, at **10%** (`ACCOUNTANT_PARTNER_RATE`). An accountant with no connection or more than one gets nothing (one partner per member, decision 5).
- **Everyone else:** the partner is `members.introduced_by_member_number`, at the leading % of `members.connection_type` (`5% - Regular Advisor` → 5, `10% - …` → 10, `20% - …` → 20). No introducer, or no % → nothing.
- Amount = `round(base × rate) / 100`, stamped as `commission_member_number` + `commission_amount` on the line. A later change of partner does not move commission already stamped. The function never throws: a failed read records no commission and the save goes ahead.
- **Monthly plans:** stamped on `specialist_revenue_recurring_lines` at create. The two copies in `router/webhooks.ts` (`invoice.finalized` and the `invoice.paid` fallback) carry `no_rebate`, `no_rebate_member_share`, `commission_member_number` and `commission_amount` onto each month's `specialist_revenue_lines`.
- The form previews the same rule (`lib/specialistCommission.js`, preview only; the server's figure is the record): *Partner commission: $X to <partner> (N%), recorded only*, or a note when an accountant has more than one connection or an introducer's benefit has no %.
- The request detail (`specialistRevenueShared.jsx` `RequestDetail`) shows "· No Rebate" by the name, "$X No Rebate, tracked" under the member column, and "Partner commission $X to <member>".

### Introduction payments

- **`member_introductions_load`** `{member_number}` (the introducer): every member whose `introduced_by_member_number` is this member, with type, category, status, join date, Introducer Benefit, Introduction Type, the last paid amount (newest `sent` or `recorded` payment) and every payment; plus whether the introducer can be paid (`has_stripe_account`, `borrowed_from`) and `max_amount` ($50,000, the manual payment cap).
- **`member_introduction_pay`** `{introduced_member_number, month:'YYYY-MM', amount}`:
  1. Refuses a month that has not started, an amount of 0 or less, or more than $50,000. The introducer is read on the server from the introduced member's `introduced_by_member_number` (400 if there is none); the page never names who gets paid.
  2. **Locks first:** inserts a `pending` row, unique on (introduced member, month). If a row already exists: `sent` / `recorded` / `pending` → 409 (*already paid*, or *being sent / outcome unknown: check Stripe*); `failed` → claimed for a retry (`status='failed'` guard, `attempt + 1`).
  3. Calls `manualConnectPaymentSend` (the Manual payment engine: destination resolved server-side, a borrowed Stripe account refused, the usual payment confirmation email to the introducer, a `manual_connect_payments` row) with `client_ref = intro-<id>-a<attempt>` (a failed Idempotency-Key replays for 24 hours, so each retry gets a new attempt, #489) and the memo *Introduction payment - <name> - <Month YYYY>*.
  4. Success → `sent` + `stripe_transfer_id`, `paid_at`, `sandbox`. An error → `failed` with the message, or stays `pending` when Stripe's outcome is unknown ("could not confirm").
- **The tab:** a list of the introduced members (chevron opens the payment history), and a **Pay** button for admins with the Accounting tab. Pay is grey when the introducer has no Stripe account, or a borrowed one. The modal *Pay this introducer?* takes the Month (this month or earlier) and the Amount (pre-filled with the last payment), and refuses a month already paid. History labels: Paid, Recorded from the sheets, Failed, Outcome unknown: check Stripe.

## 3. Tables touched

| Table | Reads | Writes |
|---|---|---|
| `specialist_revenue_lines`, `specialist_revenue_recurring_lines` | webhooks.ts copy | `no_rebate`, `no_rebate_member_share`, `commission_member_number`, `commission_amount` |
| `members` | `member_category`, `introduced_by_member_number`, `connection_type`, `introduction_type`, `stripe_account_id`, `stripe_account_linked_from` | `double_accreditation`, `introduction_type` (via `member_profile_save`) |
| `member_connections` | the accountant's partner | — |
| `member_introduction_payments` | the tab | the Pay button |
| `manual_connect_payments` | — | through `manualConnectPaymentSend` |

## 4. Downstream

- Payouts: unchanged. A No Rebate line's member leg closes as `no_payout_due`; its ERT leg pays as normal.
- Pieces 3 and 4 (leaderboards, statements) are the readers. **A reader that wants the member's No Rebate figure must read `no_rebate_member_share`, not `member_share`** (which is 0 on those lines).

## 5. Failure modes / open questions

- Commission is recorded only. Nothing pays it yet.
- An accountant with two connections gets no commission until one is removed (3 on live, 2026-12-07).
- Advisor partnerships exist on live for only 2 members; the sheet's 16 are entered at release (plan, *At release*).
- `member_introduction_payments.status='recorded'` / `source='sheet'` were for the 2026 sheet import, which was cancelled (plan decision 21): unused, every row is the portal's own.
- Open: whether the accreditation rebate is paid out (plan decision 8).
