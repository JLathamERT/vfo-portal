# Company Accounts: Profit & Loss

> Built 2026-12-17 (Portal Backlog #95). More ▾ → **Company Accounts**, opening on **Profit & Loss**; the Balance Sheet is the second sub-tab, not built yet. The existing Accounting pages are unchanged and stay the place to work; this is the accountant's summary of both companies.

## Who sees it

- **Its own tick**, *Company Accounts* in the Admin Editor (`company_accounts` in `TAB_ACTIONS` and `adminTabs.js`). Having *Accounting* does not give it. Superadmins always see it.
- **Its own switch**, `company_accounts` ([feature-switches.md](feature-switches.md)). Off = the menu item goes and the action refuses, for everyone. On from the start (Jake).

## Where the figures come from

`company_accounts_pl_load` `{ year }` (`actions/company-accounts/profit-loss-load.ts`) reads the portal's own payment records and hands them to **`utils/profit-loss.ts`**, which is pure and holds every rule. It returns entries: one amount, one line, one company, one day, with the person and where it stands. Money in is positive, money out or owed is negative. The page (`src/components/admin/companyAccounts/`) only adds them up; `plLines.js` holds the lines, their order and their totals.

- A read that fails is an error on the page, never a missing figure.
- A line key the page does not know shows as *Not placed on a line*, so nothing can drop out of the net.
- **A new payment kind must be added to `utils/profit-loss.ts`** as well as the Payments ledger, or the P&L will miss it.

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
| **Portal licenses** are the $25 transfers actually sent from ERT to VFO Services: out of one, into the other, $0 combined. | |
| The **card fee** a payer covered is its own line, never inside the gross. | Paul, 2026-12-17 |
| Background checks, specialist licenses and the $25 client portal are VFO Services income. | Jake, 2026-12-17 |

## Not in it yet

What Stripe really charges, money outside the portal (an entry form is planned), commissions, wages and overheads. Rebates and credit notes are left out until year end: they are a cost only when paid in January (Paul, 2026-12-17). **2026 is not complete**: payments taken before they moved into the portal are missing, and a deposit paid by the old payment link has its $250 team share but no income.

## Checking it

Holistic gross, member and strategic figures equal Accounting → Holistic Planning for the same year, and the specialist net equals the ERT $ and VFOS $ totals on VFO Specialist Revenue (both to the cent on live's records, 2026-12-17). Tax differs from Accounting → Tax Planning by exactly the shares on retainers still held, plus the deposits and a re-engaged plan's first retainer, which that page does not list.
