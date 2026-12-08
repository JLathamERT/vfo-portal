# Portal 2027: the revenue sheets, leaderboards and statements move into the portal

Plan of record (TEAM_RULES §6). Started 2026-12-07 (Jake). Portal Backlog item **#79** (*Move the revenue sheets, leaderboards and member statements into the portal*, Accounting & Payments). Built on `claude/portal-migration-2027-6dacf9` (react) and `claude/portal-migration-2027-2a7def` (edge).

## What Jake wants (2026-12-07)

The Google Sheets accounting keeps running to the end of 2026; from 1 January 2027 the portal is the only record. The portal must hold **all of 2026 as well**: everything the sheets know about this year is brought in, so the counts carry on into 2027 without a break.

- **Leaderboards:** the sheets' boards, ranking only. Elite Resource Team (11111) stays on them.
- **Money Mapping balances:** right from the start, including the Money Mapping the sheets recorded before the portal took it over.
- **VFO Specialist revenue that did not come through the portal** is entered in the portal, so it holds 100% of specialist revenue.
- **Member receipts that came in the old way** are entered the same way.
- **Member statements** are built in the portal. An admin sees every statement first, then clicks to send them. The first goes out early February 2027, for January. Nothing sends by itself.

**Do not copy the old Apps Script / n8n code** (it is old and out of date). Read it only to learn the end result, build it the portal's way, and match the results.

## Decisions (do not re-open)

| # | Decision | Date |
|---|---|---|
| 1 | **No Rebate** is a tick on each SpecRev line, not a separate "-NRA / -NRB" member number. A No Rebate line never counts toward the member's rebate | 2026-12-07 |
| 2 | A No Rebate **member share is never charged or paid**: the member already has the money. It is kept for tracking only, in its own column (`no_rebate_member_share`), and `member_share` is 0. The ERT / VFOS share on the line is charged and paid as normal | 2026-12-07 |
| 3 | **Management fee is gone from the portal.** No Type dropdown, nothing stored. The column added on the test site was dropped the same day | 2026-12-07 |
| 4 | **Partner commission is recorded only** (nobody is paid by the portal yet). It is stamped on the line when the request or plan is saved: rate × (ERT share + VFOS share), never on a No Rebate line | 2026-12-07 |
| 5 | **One partner per member.** An accountant's partner is their one member connection, at 10%. Anyone else's partner is their introducer (`introduced_by_member_number`), at the % in `connection_type` (Introducer Benefit). No new partner fields: the existing ones are reused | 2026-12-07 |
| 6 | **Introduction payments:** Edit profile → Introductions tab on the introducer, with a *Pay this introducer?* button that sends a manual Stripe payment. Tracy types the amount each month; it is pre-filled from the last payment. One payment per introduced member per month | 2026-12-07 |
| 7 | The holistic / tax **"ERT Fees" column is not brought over** | 2026-12-07 |
| 8 | The **accreditation rebate and credit note** appear on statements and start again each year. **Whether the rebate is paid out is an OPEN question** (the old statement says "payable January next year") | 2026-12-07 |
| 9 | Revenue share payouts: the portal already took them over from the sheet; nothing to bring in | 2026-12-07 |
| 10 | Statements are preview-then-send, by an admin's click only. First run early February 2027 (January) | 2026-12-07 |
| 11 | **Everything brought in from the sheets says so.** Each record piece 2 writes carries a stored source (`sheet`), and every screen that lists it shows a small, quiet "Migrated from sheets" marker beside it: visible, but not a badge that breaks the layout. Records entered by hand in the portal show nothing | 2026-12-07 |
| 12 | **The import never changes anything already on live.** It only adds, into its own separate tables (not the portal's own payment tables), so the payout jobs, emails and Money Mapping spending can never see it. Existing live rows stay exactly as they are, including the four SpecRev lines on "-NRA" member numbers: readers treat those as No Rebate for the base member | 2026-12-07 |
| 13 | **Holistic and tax receipts from the sheets** are kept as their own list (not rebuilt as portal clients and payments) and shown on the Holistic / Tax Revenue pages with the marker | 2026-12-07 |
| 14 | The sheets' February **Management Fee** row is left out | 2026-12-07 |
| 15 | **Money Mapping is handled separately, not in piece 2.** The sheets cannot explain every balance (one member redeemed $9,143.41 on 2026-08-31, more than the sheets and portal show earned before then) | 2026-12-07 |
| 17 | **Members in the sheets who left before the portal** are added as new member rows with their status from the Elite Members Master List (Lost / Removed), so their 2026 revenue has a home. Existing members untouched | 2026-12-07 |
| 18 | **Where the sheet and the portal disagree, the portal is right:** 59014-C1 in the sheet is 59014 in the portal (lead and corporate member swapped; the sheets keep the old numbers for n8n), 59452-J2 is 59452. The 59524 rows were a test: ignored | 2026-12-07 |
| 19 | **Specialists:** names as the portal spells them; the sheet's "Chris Hall" rows are Joshua Chichoni's. Old specialists who left before the portal keep the sheet's name | 2026-12-07 |
| 20 | Every sheet row from August on that is not already in the portal is added, with the marker | 2026-12-07 |
| 21 | **Piece 2 is CANCELLED** (Jake, 2026-12-07, after testing it): importing 2026 from the sheets "will just be a mess". Decisions 11-20 are void, the import was taken out of both repos and nothing was ever written to live. The portal keeps only what it recorded itself. Kept from that work: decisions 22 and 23 | 2026-12-07 |
| 22 | **Refunds always show** on the Accounting revenue pages: each one its own row, in the month the money went back, negative in every column, so a period's totals are net of refunds | 2026-12-07 |
| 23 | **Received always equals the sum of the other money columns** on a revenue row (the card fee column is separate) | 2026-12-07 |
| 24 | **Leaderboards: admins only** (those with the Accounting grant, since the boards read the Accounting loads), under More ▾ for now, not inside Accounting | 2026-12-07 |
| 25 | **Leaderboards count from 1 January 2027.** On live, until then, the page shows only "Portal leaderboard count starts in 2027." The test site shows the boards with 2026, to have data | 2026-12-07 |
| 26 | **Leaderboards: three ranking boards only** (Revenue, Deals, Specialist Count). The sheets' Combined boards were only the Total column ranked the same way; the two Reconciliation tabs are not boards and are not built | 2026-12-07 |
| 28 | **A refund takes a deal off** (-1) on the Deals board and in statements, where the sheets counted it as 0. Jake 2026-12-07, after comparing the test site with the sheets | 2026-12-07 |
| 27 | **A switch on every board** adds corporate members (-C / -FC) into their lead, or shows them on their own rows. On by default | 2026-12-07 |
| 16 | Every sheet value that does not match the portal (member numbers, specialist names, rows not found) is listed for Jake / Tracy to confirm **before** anything is written. Tested on the test site with a made-up file on test members; on live a dry run is shown to Jake first, then the write on his word | 2026-12-07 |
| 29 | **Statements look like the portal** (Jake, after four rounds): a navy-to-blue strip, one white card, a blue bar for the month and a green bar for the year, every table a portal list card (no grid lines, no tiles, no highlighted box), a one-figure section as one shaded "Total this year" line. Recorded in `HOUSE_STYLE.md` *Emailed statements* | 2026-12-07 |
| 30 | **One order everywhere** on the statement: who, Member Share (bold), Gross, the ERT / VFOS / strategic split, Deals | 2026-12-07 |
| 31 | **Every section shows**, even when empty ("No transactions this month / year.") | 2026-12-07 |
| 32 | **Subject** `Revenue Statement - <Month> <Year> - <member name>` (the house rule, TEAM_RULES §8) | 2026-12-07 |
| 33 | **Recipients:** To the member, one staff Cc and one staff Bcc (the addresses are on the template row, in the private edge repo) | 2026-12-07 |
| 34 | **The statement email is listed on Email Templates** (Miscellaneous), so its Draft / Send switch can be seen and changed | 2026-12-07 |

## Pieces

| Piece | What | Status |
|---|---|---|
| 1 | **Record everything:** No Rebate per line, partner commission per line, Double Accreditation and Introduction Type on the member, the Introductions tab with its Pay button | **passed on the test site 2026-12-07** (Jake, `vfo-admin-api-jake` + dev server). Shipping in the Portal 2027 PR; **live migrations at release** (Issue JLathamERT/vfo-edge-functions#727) |
| 2 | ~~**Bring in 2026 from the sheets as records only:** no payouts, no emails; skip what the portal already has (match before writing). No Rebate deals, introduction payments (`source='sheet'`, status `recorded`), members who left before the portal. Money Mapping handled separately (decision 15)~~ | **CANCELLED 2026-12-07** (decision 21): built, tested on the test site, then taken out. Never run on live. Test site cleaned 2026-12-07 on Jake's OK: both tables dropped, the 19 test introduction payments deleted, the migration's history row removed |
| 3 | **Leaderboards** (decisions 24-27) | **passed on the test site 2026-12-07** (Jake). Website only. Shipping in the Portal 2027 PR |
| 4 | **Statements:** each member's monthly statement, previewed, then sent by a click (decisions 10, 29-34) | **passed on the test site 2026-12-07** (Jake: the preview against the sheets, Send, Send again, Send all for November 2026). Shipping in the Portal 2027 PR; first live run early February 2027 (Issue JLathamERT/vfo-edge-functions#729) |

## Piece 1: what was built (2026-12-07)

Flow doc: [flows/specialist-revenue-records.md](../../flows/specialist-revenue-records.md).

- **Migrations** (edge, applied on the test site in this order): `20261207180000_revenue_records_2027.sql`, `20261207190000_drop_revenue_type.sql` (removes the test site's management-fee column; a no-op on live), `20261207200000_no_rebate_member_share.sql`.
- **SpecRev lines** (`specialist_revenue_lines` and `specialist_revenue_recurring_lines`): `no_rebate`, `no_rebate_member_share`, `commission_member_number`, `commission_amount`. Written by `specialist_revenue_send_request` and `specialist_revenue_recurring_create`; the monthly plan copy in `router/webhooks.ts` carries them onto each month's lines.
- **Members:** `double_accreditation` (Revenue card, Yes / No) and `introduction_type` (Introductions card, six values).
- **`member_introduction_payments`** + the actions `member_introductions_load` and `member_introduction_pay` (action count 753 → 755).
- **Website:** the No Rebate switch and the partner-commission preview under each member line in the SpecRev form (`lib/specialistCommission.js` mirrors the server rule for the preview only); the request detail shows both; `MemberIntroductionsTab.jsx`.

**Checked by Jake on the test site (2026-12-07):** a bank-transfer request with three member lines: a plain line (commission 10% to the introducer), an accountant line (10% to the connected member) and a No Rebate line (member share tracked only, left out of the totals and the charge, no commission); the request detail; the Introductions tab; a $25 sandbox payment for the month (Paid, confirmation email); a second payment for the same month refused.

## Piece 3 and the two rules: what was built (2026-12-07)

**Leaderboards** (`components/admin/LeaderboardsPanel.jsx`, More ▾ → Leaderboards, `activeTab` `leaderboards`). No backend: it calls `specialist_revenue_load`, `holistic_planning_load` and `tax_planning_load` and runs them through the Revenue pages' own `requestDate`, `clearedPayments` and `clearedTaxPayments`, so a board always agrees with those pages, refunds included. Per member, for a year or one month:
- **Revenue:** VFO Specialists (member share of received / recorded SpecRev payments, Money Mapping included; inter-company transfers and, on live, sandbox payments left out), No Rebate (`no_rebate_member_share`), Holistic and Tax Planning (the member share of each cleared payment, refund rows taking it back off), Total. Ranked by Total.
- **Deals:** specialist deals as entered; holistic / tax: each payment in counts 1, each refund -1. A `-NRA` / `-NRB` number counts for the member.
- **Specialist Count:** different specialists the member had a deal or a share with; its Totals row is the different specialists across everyone.
- Elite Resource Team (11111) is always listed. Table, Totals row and header are the Accounting revenue pages' own (`accountingTable.js`).
- How the sheets built the same boards (worked out 2026-12-07 by recomputing them from the masters): corporate members added into the lead on the revenue boards but kept apart on the deals boards; No Rebate deals counted for the member; Money Mapping counted as member share.

**Refunds always show** (decision 22): `clearedTaxPayments` (`taxShared.jsx`) adds a **Refund** row per refunded retainer (`refund_status='succeeded'`, dated `refund_date`, negative in every column; the retainer is only ever refunded before any share is paid, so it takes the retainer row's shares back off and that row's legs read "refunded") and a **Fee reduction refund** row (out of Elite VFO Income only). `tax_planning_load` now also selects `refund_status`, `refund_amount`, `refund_date`, `fee_reduction_refund_status`, `fee_reduction_refunded_at`. `ShareCell` prints a negative slice instead of a dash, and `money()` reads -$1,100.00. Holistic payments have no refund path in the portal, so nothing to show there. Checked on four live refunded plans (each nets to $0.00); 9 refunds, $80,364, were showing as money in.

**Received = sum of the columns** (decision 23): Holistic already held (all 37 live engagements). Tax, fixed: a 3-payment plan's retainer split is now shared between the Initial and Final Retainer rows in proportion to the cash each brought in (the Initial part reads "awaiting" until the final settles, when they all pay); a portal licence's cash stays in Elite VFO Income (the note under Received still says where it goes). Same rows feed Tax Reconciliation and the Tax KPI VFO revenue figure.

## Piece 4: what was built (2026-12-07)

Flow doc: [flows/member-statements.md](../../flows/member-statements.md).

- **Accounting → Statements** (`StatementsPanel.jsx`, after Specialists in the Accounting menu): a year and month, one row per member with any activity that year, the month's and year-to-date share, the Sent column; open a row for the statement exactly as emailed. Live from January 2027; the test site also offers 2026.
- **Built on the page** (`statementsShared.js`) from the Revenue pages' own loads and calculations, plus `member_statements_load` (accreditation settings, introduction payments). Accreditation per member number on its own, then corporate members added to the lead (as the sheets did).
- **The email** (`statementHtml.js`, decisions 29-31): `MEMBER_STATEMENTS` / `STATEMENT_monthly`, subject made on the server (decision 32), sent by `member_statement_send` through `deliverRaw`; `member_statement_sends` keeps one row per member per month (Send again is deliberate). Action count 755 → 758.
- **Migration** `20261207220000_member_statements.sql` (edge): the template row and the send-log table (deny-all RLS). Test site applied, with the Cc and the new subject on its row; live at release.

## Facts found (2026-12-07, verify before relying on them — #399)

- The commission rule matches all 15 commission rows in the 2026 sheets (10% for accountants and accredited introducers, 5% for a regular advisor).
- On live, 255 of 258 accountants have exactly one member connection; **3 have two** (the portal records no commission for them until Jake picks one partner).
- On live, `introduced_by_member_number` is set on only **2** members, while the sheet has **16** advisor partnerships. They must be entered from the sheet at release, or no advisor commission is recorded.
- SpecRev in the portal since August 2026 matches the specialist master for September to November.

## At release (owed)

1. Live migrations, the four files in order (`20261207180000`, `190000`, `200000`, `220000`), one per message, **before** the backend release.
2. Enter the 16 advisor partnerships from the sheet (`introduced_by_member_number`, `connection_type`, `introduction_type`) and the double-accreditation members.
3. Jake picks one partner for each of the 3 accountants with two connections.
4. Filed 2026-12-07 in the private edge repo: the release jobs (items 1-3) JLathamERT/vfo-edge-functions#727, the rebate payout question (decision 8) #728, the first live statement run #729, the test site's 2026 sheet copy #730.

## The sheets (read-only sources)

"VFO Services - Private Info" (holistic + tax master), "VFO Specialist - Private Info V2" (specialist master), "Member Leaderboard", "Member Introductions". The statements are Gmail drafts made by an n8n workflow from the masters. Names, ids and amounts stay out of this public repo.
