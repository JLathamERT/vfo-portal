# Member revenue statements (Accounting → Statements)

Added 2026-12-07 (Portal 2027 piece 4; plan → [../plans/portal-2027/README.md](../plans/portal-2027/README.md), Portal Backlog #79). Replaces the n8n "Monthly Member Revenue Statements" workflow, which made Gmail drafts from the revenue sheets. On live, statements start with **January 2027** (the first goes out early February 2027); before then the page reads "Statements start with January 2027." The test site also offers 2026, to have data.

## Who and what

- **Where:** More ▾ → Accounting ▸ **Statements** (`accountingSection` `statements`, `StatementsPanel.jsx`). The Accounting grant is the whole gate (#338): all three actions are in `ADMIN_ONLY_ACTIONS` and `TAB_ACTIONS.accounting`, and each handler also refuses a non-admin.
- **The list:** pick a year and a month. One row per member with **any activity that year** (a figure or a deal anywhere in their year to date), with the month's share, the year-to-date share and the Sent column. Open a row to see the statement exactly as it will be emailed (an `iframe` of the same HTML, `sandbox=""`), with its subject and the Send button.
- **Built on the page, not the server.** `statementsShared.js` (`buildStatements`) reads `specialist_revenue_load`, `holistic_planning_load`, `tax_planning_load` and `member_statements_load` (members' accreditation settings and the year's introduction payments), and runs them through the Revenue pages' own `requestDate`, `clearedPayments` and `clearedTaxPayments`, so a statement always agrees with VFO Specialist / Holistic / Tax Revenue, refunds included (a refund takes a deal off, decision 28). On live, sandbox specialist payments are left out; the test site counts them (`includeSandbox: IS_STAGING`).
- **Nothing sends by itself** (decision 10): no job, no sweep.

## The sections

The statement keeps n8n's sections, every one shown even when empty ("No transactions this month." / "No transactions this year.", Jake 2026-12-07):

| Part | Sections |
|---|---|
| **This month** (blue bar) | VFO Specialist Revenue · Corporate Member VFO Revenue (not on a corporate member's own statement) · No Rebate Revenue · VFOS Holistic Planning Fees · VFOS Tax Planning Fees · Member Introductions · Connected Member - VFO Commission · Accountant Partner Commission |
| **Year to date** (green bar) | The same sections, one row each; Introductions and the two commissions as one line, "Total this year" |
| **Year-to-date summary** (green bar) | Total Member Share, Total Deals, Accreditation Rebate (payable January next year), Accreditation Credit Note (applied to Membership next year); then the rebate tiers (single or double) and the credit-note tiers, in n8n's wording |

- **Figures:** a specialist line's Member Share is `member_share` (a No Rebate line's is `no_rebate_member_share`), ERT Net is ERT + VFOS share, Gross is the two added. Holistic / tax: the member, strategic partner and VFOS shares of each cleared payment, Gross its amount. Introductions: `member_introduction_payments` with status `sent` or `recorded`, under the introducer. Commissions: the `commission_amount` stamped on SpecRev lines ([specialist-revenue-records.md](specialist-revenue-records.md)), split into advisor and accountant by the connected member's `member_category`.
- **Accreditation:** each member number's own Elite Net for the year (ERT + VFOS share, No Rebate lines apart) goes through the tiers on its own, then a corporate member's rebate and credit note are added to its lead's (as the sheets did). `double_accreditation` (the lead's, for a corporate member) picks the double table. The tier rates are constants in `statementsShared.js` (`SINGLE_TIERS`, `DOUBLE_TIERS`, `CREDIT_NOTE_TIERS`), checked against all 88 rows of the sheets' 2026 accreditation tab. **Whether the rebate is paid out is still open** (decision 8).
- **Corporate members** (`-C` / `-FC`, `leadMemberNumberOf`): their deals appear on the lead's statement under Corporate Member VFO Revenue; a corporate member with activity also gets its own statement, without that section.
- **Money Mapping members** (`revenue_decision = 'Money Mapping'`): every "Member Share" label reads "Money Mapping".
- **Order everywhere** (Jake 2026-12-07): who, Member Share (bold), Gross, the ERT / VFOS / strategic split, Deals.

## The look

`statementHtml.js` builds one email-safe page (inline styles, layout tables): a navy-to-blue strip with "Revenue Statement - <Month> <Year>" and the member's name and number, one white card, the portal's list cards for every table (header row shaded, faint row lines, no grid lines, the who-column left and the figures centred on equal columns so a long heading wraps instead of widening its column). Approved by Jake 2026-12-07 after four rounds ([../HOUSE_STYLE.md](../HOUSE_STYLE.md) *Emailed statements*). The standard sign-off (`VFO_SIGNATURE`) sits inside the card, so the delivery layer does not add a second one after `</html>` (#825).

## Sending

- **Send statement** (in an open row; **Send again** once sent) and **Send all not yet sent (N)** (the month, one at a time, "Sending 3 of 40…", then "Sent N of N" or how many failed). Each asks first.
- `member_statement_send` (`actions/members/statement-send.ts`), body `{ member_number, year, month (1-12), html, resend? }`. It refuses a future month, HTML that does not start `<!DOCTYPE html>`, is over 600,000 characters or holds a `<script`, a missing or inactive template, and a month already sent unless `resend: true` (409 `already`).
- **The email** is `email_templates` `MEMBER_STATEMENTS` / `STATEMENT_monthly` (migration `20261207220000_member_statements.sql`; listed under Automation & Config → Email Templates → Miscellaneous):
  - **Subject** `Revenue Statement - [Month] [Year] - [Member Name]`: the server fills it from the month and the member's first + last name (`withSubjectName`, TEAM_RULES §8), never from the page.
  - **Body** `[STATEMENT]`: replaced by the page's HTML with a function replacer (the `$` amounts would otherwise be read as patterns).
  - **To** the member (`RECIPIENT`, member contacts not added), plus one **Cc** and one **Bcc**: two VFO staff addresses set on the template row (Jake 2026-12-07; the addresses are in the migration, in the private edge repo, not in this public one).
  - Sent through `deliverRaw`, which honours the template's Draft / Send switch (a Draft leaves it in Gmail Drafts and the row says so). On the test site the email guard sends To, Cc and Bcc to the admin who clicked, and nobody else.
- **`member_statement_sends`** (tables → [../tables/members.md](../tables/members.md)): one row per member per month (`sent` / `draft` / `failed`, to whom, by whom, `send_count`). `member_statement_sends_load` feeds the Sent column.

**Checked by Jake on the test site (2026-12-07, `vfo-admin-api-jake`):** the preview against the sheets (rebates and credit notes match), Send statement, Send again ("2 times"), and Send all for November 2026 (every statement sent, none failed).
