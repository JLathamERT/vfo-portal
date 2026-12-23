# Company Accounts: Profit & Loss + Management Charge

> Built 2026-12-17/18 (Portal Backlog #95, GitHub Issue 780). More ▾ → **Company Accounts**, opening on **Profit & Loss**, with a second sub-tab **Management Charge**. The existing Accounting pages are unchanged and stay the place to work; this is the accountant's summary of both companies. Commissions / rebates, the Balance Sheet and a free-portal table are parked (Issue #800 for the last).

## Who sees it

- **Its own tick**, *Company Accounts* in the Admin Editor (`company_accounts` in `TAB_ACTIONS` and `adminTabs.js`). Having *Accounting* does not give it. Superadmins always see it. Every action below is also in `ADMIN_ONLY_ACTIONS`.
- **Its own switch**, `company_accounts` ([feature-switches.md](feature-switches.md)). Off = the menu item goes and the actions refuse, for everyone. On from the start (Jake), On for good and off the Feature Switches tab since 2026-12-22 (flip by SQL only).

## Where the figures come from

`company_accounts_pl_load` `{ year }` (`actions/company-accounts/profit-loss-load.ts`) reads the portal's own payment records, plus the hand entries below, and hands them to **`utils/profit-loss.ts`**, which is pure and holds every rule. It returns entries: one amount, one line, one company, one day, with the person and where it stands. Money in is positive, money out or owed is negative. The page (`src/components/admin/companyAccounts/`) only adds them up; `plLines.js` holds the sections, lines, their order and their totals.

- A read that fails is an error on the page, never a missing figure.
- A line key the page does not know shows as *Not placed on a line*, so nothing can drop out of the net.
- **A new payment kind must be added to `utils/profit-loss.ts`** as well as the Payments ledger, or the P&L will miss it.
- Sandbox rows (`sandbox = true`) are skipped, so test-site testing never shows on a P&L.

## The rules

| Rule | Who / when |
|---|---|
| A payment counts in the month it was **made** ([accounting-payment-month.md](accounting-payment-month.md)), as soon as it is **clearing**. If it then fails it comes back out. | Paul, 2026-12-17 |
| A **specialist** payment counts while clearing only if it was made on or after **1 January 2027**; before that, once received. The same rule now drives the VFO Specialist Revenue and Reconciliation totals (`specRevCounts`, both repos). | Jake, 2026-12-17 |
| Months are US Eastern, as on the Payments ledger. | |
| A specialist deal sits under its own company: `ert_share` → ERT, `vfos_share` → VFO Services, with its member share beside it. A deal with neither follows the rest of its payment. | Paul, 2026-12-17 |
| A **share** comes off when its income counts, sent or not. *Still owed* = not sent yet. A Money Mapping member's share is on its own line. | Jake, 2026-12-17 |
| The **$500 tax deposit** is held (in and straight back out) until *Tax planner review complete*; then it is released and the tax team's $250 comes off. An international case pays the specialist instead. | Jake, 2026-12-17 |
| A **tax retainer** is held until the client decides to go on (Step 5), then it is released and its shares come off. A refund releases it and shows under *Refunds*. One settled on the old system was never held here. | Jake, 2026-12-17 |
| **Memberships** sit on the member's type on the day they paid. Accelerator counts as Fusion and Plus as Advanced. A membership paid from Money Mapping is ERT income; one paid in Growth Credits is not. | Jake, 2026-12-17 |
| The **Portal** section: VFO Services' licence income (the $25 client portal, and the $300 tax portal licence, moved out of tax gross) against the **VFOS Management Charge to ERT** (below): out of ERT, into VFO Services, $0 combined. The $25 sent after each VFO Associate / FC month (before 2027) sits there too. | Paul, 2026-12-18 |
| The **card fee** a payer covered is its own line, never inside the gross. What Stripe really charges is not shown (Jake dropped it, 2026-12-18). | Paul, 2026-12-17 |
| Background checks, specialist licenses and the $25 client portal are VFO Services income. | Jake, 2026-12-17 |

## Money outside the portal: each section's **+ Add entry** *(2026-12-18, Jake)*

Every P&L section band has a **+ Add entry** button (only for admins who can see the page), so an entry lands in the right place. It opens a Modal: company (read-only when the section has one), money in or out, amount (more than $0, whole cents), the line (only the section's lines that company may take, `ENTRY_LINES` in `constants/company-account-entries.ts`), the day (in the year being viewed, from 1 January 2026, never in the future), a name and a note. The entry shows as a row with Status **Entered by [name]** and the note under *For*; **Edit** and **Remove** (soft: `removed_at` / `removed_by`, the row is kept) sit on that row. The section **Other income and costs** (`other_income` / `other_costs`, both companies) is for anything with no other home.

Actions `company_accounts_entry_save` `{ id?, company, day, direction, amount, line, name?, note? }` and `company_accounts_entry_remove` `{ id }` (`actions/company-accounts/entries.ts`); out amounts are saved negative. The P&L load returns `entry_lines` and `entry_first_day` so the page offers only what the save accepts. Every save and removal is logged with who did it.

## VFOS Management Charge to ERT *(Paul, 2026-12-18)*

VFO Services charges ERT **$25 a month for every Active member of the counted types** for running the portal. A management charge, not a licence: nothing is reconciled to it, and the wording always says *Management Charge*.

- **Who counts** (`constants/vfos-management-charge.ts`): `elite_status = Active` and a type on `PORTAL_TYPE_GROUPS` (Advisors, Accountants, Corporate). Paused and suspended members count; Lost, Removed and Pending do not. A type on no list is not counted, so a new type that should be is added there. No 11111 rule.
- **Count**, on the **last day of the month** (`vfos-management-charge-month-end` job, 03:55 UTC on the 1st = about 11pm Eastern the night before; `automation_MEMBERSHIP_month_end_count`, service-role only): saves the next month's `vfos_management_charges` row with every counted member. 31 December 2026 counts January 2027, the first month. Backstop: the nightly membership sweep counts the month on its first run in it if the job did not run.
- **Send**, from the **15th**, by the nightly membership sweep: count × $25 from ERT to VFO Services (its connected account, `VFOS_CONNECT_ACCOUNT_ID` / `_SANDBOX`) as **one** transfer out of ERT's balance. Safe to re-run: the month's `transfer_group` is looked for first. A failure bells Jake (`VFOS_management_charge_failed`), is retried nightly and clears once sent.
- **The per-payment $25 stops**: a VFO Associate / FC month **due** on or after 1 January 2027 sends nothing and is stamped `vfos_licence_transfer_status = management_charge` (`PER_PAYMENT_LICENCE_UNTIL`, `utils/tier1-licence-transfer.ts`). A December 2026 month keeps its own $25 however late it is paid.
- **The sub-tab** (`company_accounts_portal_licences_load`): month by month, the members counted, the status, and what the next count would be today. On the test site only, a superadmin's **run as if today were…** (`company_accounts_mgmt_charge_run`, refused on live) tries a count or a 15th transfer. The test site's ERT sandbox balance needs funds (Stripe → Balances → Add funds) before a transfer can send.

## Tables

- **`company_account_entries`** (migration `20261218160000`, RLS on, deny-all): `company` (`ERT` / `VFOS`), `day`, `line`, `amount` (signed, never 0; positive = money in), `name`, `note`, `sandbox`, `created_by/_at`, `updated_by/_at`, `removed_by/_at`.
- **`vfos_management_charges`** (migration `20261218140000`, RLS on, deny-all): one row per `month` (its first day) and `sandbox`; `counted_on`, `counted_at`, `member_count`, `rate`, `amount`, `members` (who was counted), `status` (`due` / `awaiting_link` / `failed` / `sent` / `none`), `transfer_id`, `sent_at`, `failed_at`, `failure_reason`.

## Not in it yet

What Stripe really charges (dropped), commissions and rebates, the Balance Sheet, wages and overheads unless entered by hand. Rebates and credit notes are a cost only when paid in January (Paul, 2026-12-17). **2026 is not complete**: payments taken before they moved into the portal are missing, and a deposit paid by the old payment link has its $250 team share but no income.

## Checking it

Holistic gross, member and strategic figures equal Accounting → Holistic Planning for the same year, and the specialist net equals the ERT $ and VFOS $ totals on VFO Specialist Revenue (both to the cent on live's records, 2026-12-17). Tax differs from Accounting → Tax Planning by exactly the shares on retainers still held, plus the deposits and a re-engaged plan's first retainer, which that page does not list.
