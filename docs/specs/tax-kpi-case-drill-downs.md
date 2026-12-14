<!-- From VFO Workbench card "Case drill-downs on the Tax Planner KPI sub-tabs" (task mxnpx4m7uhx0hm), spec "Spec: Case drill-downs on the Tax Planner KPI sub-tabs", exported 2026-12-14. Portal Backlog #96. -->

> **Build notes (2026-12-14, Paxton; the build differs from this spec here).**
> - **Counted in Avg reasons:** four, not three. `timing_eligible` is one flag (and on the test site every plan's `timing_blocked_reason` reads "Awaiting deposit", eligible or not), so before 12 Aug / migrated / deposit unpaid share one reason, **No day counts**. Added **Not finished**: a case in the step total whose step is not green (*Yes – Payment Pending*, *Yes – Agreement Pending*) is never in an Avg. The others: **Not passed**, **No day count** (for this step).
> - **A status row's total row** shows that row's own Avg and Cumulative (the server sends `avg_days` / `avg_cum_days` on every row); only a tile's list equals the tile's Avg · n. On live (2026-12-14) every case counted in a step's Avg is inside that step's total, so a tile list's counted rows are exactly the Avg's n.
> - **`in_total`** is the nested step total (passed every step 1..N), not `passed(c, n)` alone, so it matches the step totals.
> - **The total row** is a new `footer` option on `ListTable` (HOUSE_STYLE §2: add to `ListTable`, never copy its look).
> - **Compare teams** also closes every open list, with Refresh and the filters.
> - **Access:** the action has been open to every admin since 2026-11-25 (`ADMIN_ONLY_ACTIONS`, no tab key), so the "admin without Client Overview" acceptance line does not apply.
> - Every case now carries `program_id` (a third light read of `client_tax_plans`).

# Spec: Case drill-downs on the Tax Planner KPI sub-tabs
Source: Paxton, VFO spec session, 14 Dec 2026. Requester: Paxton

## User story
As an admin with Client Overview access,
I want to click a status row, step tile, team or planner row, or fee component on the Tax Planner KPI pages and see the cases behind that figure,
so that I can check the numbers against the actual cases and trust what the KPIs say.

## Goal
Bring the Tax Savings drill-down (a planner row opens its cases underneath) to the other three Tax Planning KPI Summary sub-tabs: **Cumulative Summary**, **Success Formula** and **Average Fees**. Every list shows the inputs that make up the figure it opens from, plus a total row, so an admin can recompute the figure by eye.

## Scope
- In:
  - Cumulative Summary: each Step · Status row, and each of the six Step tiles.
  - Success Formula: each team row and each planner row.
  - Average Fees: the three rows of the "Fees paid · by component" table (Initial retainer, Final retainer, Implementation fee).
  - A total row under every opened list.
  - Extending `tax_plan_kpi_summary_load` so each case carries the per-case inputs, already worked out by the server.
- Out:
  - Tax Savings (already has the drill-down; unchanged).
  - The Average Fees hero (anticipated fee, collection success) and the VFO revenue card. See Open questions.
  - The Cumulative "Average days per step" timeline bar.
  - CSV export.
  - Showing cases left out of a figure (for example, cases not counted in Avg days). The list shows a "Counted in Avg" column instead (Behaviour 6).

## Behaviour
General (all three sub-tabs)
1. A clickable area shows `cursor: pointer`, lifts to `var(--vfo-accent-tint)` on hover, and shows an `ExpandChevron` beside its count, as `TaxSavings.jsx` `Row` does. An area with 0 cases is not clickable.
2. Clicking a row opens its case list in a full-width row right under it (`colSpan` = the table's column count), using the dense `ListTable`, as `PlannerCases` does. Clicking it again closes it. Several rows can be open at once.
3. In every list, the client's **name** opens their profile (`ClientNameLink`), and the **row** opens the tax plan (`clientPagePath(client_id, { program, tab: 'tax', plan: plan_id })`). This is the same #632 rule as Tax Savings.
4. Every list ends with a **total row**. It shows the case count and the same aggregate as the figure it opened from, worked out by the server (see Data). The total row must equal the clicked figure exactly. A mismatch is a bug.
5. A Refresh, a team or date filter change, or switching sub-tabs closes every open list (same as the `useEffect` reset in `TaxSavings`).

Cumulative Summary
6. Clicking a **Step · Status row** (for example Step 3 · Stop) lists the cases in the previous step's total whose Step N status falls in that row's bucket. Buckets use the server's rules: Stop variants → Stop, an unlisted Step 2 status → Pending, any other unlisted status → Not Decided. The row's case count equals the row's All Count. Step 1's single "Total Submitted" row lists every case.
7. With **Compare teams** on, clicking a team's Count cell lists only that team's cases in that bucket. Clicking the All cell, or the row label, lists all of them.
8. Clicking a **Step tile** opens one list card straight under the tile grid (above the legend), listing every case in that step's total. Only one tile list is open at a time. Clicking the same tile again, or the card's close button, closes it. The open tile gets a 2px `var(--vfo-primary)` outline.
9. Cumulative list columns: Client · Team · Planner · Plan created · Step N status · Step N days · Counted in Avg (Yes / No + reason: "Before 12 Aug / migrated / deposit unpaid", "Not passed", "No day count") · Cumulative days (plan start → end of Step N, or —).
10. Cumulative total row: count · Avg of the counted Step N days with n (equals the tile/chip Avg and n) · Avg cumulative days (equals the Cumulative figure).

Success Formula
11. Clicking a **team row** or a **planner row** lists its cases. The "Not allocated" team row is clickable, even though its planners are hidden.
12. Columns: Client · Planner (team rows only) · Step 2 status · Step 3 status · In Step 2 total · In Step 3 total · Anticipated fee · Speed steps 2–4 (days, or — when not counted) · Days to ROI Yes (cumulative to Step 3, or —).
13. Total row: cases · Step 2 total · Step 3 total · ROI % (Step 3 ÷ Step 2) · Avg anticipated fee (n) · Avg speed 2–4 (n) · Avg days to ROI Yes (n). It must equal the row's Cases, Avg anticipated fee, ROI %, Speed and Days to ROI.

Average Fees
14. Clicking a **component row** lists the cases whose payment for that component **succeeded** (the n in the table). A row with n = 0 is not clickable.
15. Columns: Client · Team · Planner · Amount paid (this component) · Payment status · Anticipated fee · Total paid net of refunds · % of anticipated.
16. Total row: n · Average paid (equals the row's Average paid) · Sum paid.

## Data
Checked on VFO Staging (`yxolcioazczlhruprmrb`), 14 Dec 2026:
- No migration. Everything comes from `tax_plan_kpi_summary_rows()` (`SETOF jsonb`, SECURITY INVOKER, so it runs as the service role in the handler) and `client_tax_plans`.
- Staging has 66 plans, 63 past Step 1. 62 are "Not allocated" with no planner, and the test groups hold 1–2 each. Initial retainer has succeeded on 63, the final retainer on 3, and the implementation fee on 0. So the Implementation list can only be tested as "not clickable" on staging.
- `program_id` is loaded today only for plans with a submitted Assess form (`loadSavingsFigures`). Load it for every case, so plan links do not fall back to program 4.

## API
Extend `taxPlanKpiSummaryLoad` (`vfo-edge-functions/supabase/functions/vfo-admin-api/actions/clients/tax-plan-kpi-summary.ts`). No new action. The gate stays `ADMIN_ONLY_ACTIONS` (`constants/role-gates.ts`, with `tax_plan_kpis_load`), and the page's existing 403 → "Needs Client Overview access" handling stays as it is.

1. Each entry in `cases` gains the per-case inputs, all worked out on the server so the list never re-derives a rule:
   - `program_id`
   - `steps[n]`: add `bucket` (the status after the Stop / Pending / Not Decided normalising used by `cumulative()`), `in_total` (`passed(c, n)`), `counted_in_avg` (`greenValue(c, n)`), `avg_reason` when it is not counted, and `cum_days` (the sum used in `stepDays`, or null)
   - `speed_2_4` (or null), `days_to_roi` (cumulative to Step 3, or null)
   - `initial_paid`, `final_paid`, `implementation_paid`, `net_paid`, `collection_pct`
2. Lists are built in the client by filtering `cases` with plan-id lists the server returns, so a list cannot disagree with its figure:
   - `summary.cumulative.all.steps[i].plan_ids` (step total) and `rows[j].plan_ids`. The same applies in each `by_team` entry.
   - `summary.success.teams[i].plan_ids`, and `planners[k].plan_ids`
   - `summary.fees.initial_retainer.plan_ids`, `final_retainer.plan_ids`, `implementation.plan_ids`
3. The total rows read the aggregates the server already returns (avg_days, roi_pct, etc.). The client sums nothing except the fee "Sum paid", which the server can return as `sum` on each fee component. Prefer that.
4. The payload carries only what is already filtered (dates, teams). No new inputs, so no new validation.

## UI
In `vfo-react/src/components/admin/tax/`:
- `kpiSummary/CumulativeSummary.jsx`: status rows and count cells become toggles, `StepTile` becomes a button, and there is a new tile list card under the grid.
- `kpiSummary/SuccessFormula.jsx`: `Row` gets `open` / `onToggle` as in `TaxSavings.jsx`. Every row, team rows included, gets the inline list.
- `kpiSummary/AverageFees.jsx`: the component rows become toggles with the inline list.
- New `kpiSummary/CaseList.jsx`: a shared wrapper around `ListTable` dense with the name/row click rules and a `totalRow` slot. `TaxSavings`' `PlannerCases` can move onto it later (not required).
- `kpiSummary/shared.jsx`: shared toggle-row hover style, if it is factored out.
- Follow `docs/HOUSE_STYLE.md` and the `KpiKit` table look. No new colours.

## Acceptance
On https://staging.vfoportal.com/, signed in as an admin with Client Overview, on Tax Planner KPIs:
- Cumulative: click Step 1 · Total Submitted. The list shows 63 cases (All time, all teams), and the total equals the Total Cases row.
- Cumulative: click each Step 3 status row in turn. Each list's count equals that row's All Count, and the counts add up to the Step 2 total.
- Cumulative: turn Compare teams on and click a test group's Step 2 · Completed – Yes cell. Only that team's cases are listed.
- Cumulative: click the Step 2 tile. The list card opens under the tiles, its count equals the tile's big number, and its total row's Avg and n equal the tile's Avg · n=. Click Step 3. The Step 2 list closes and the Step 3 list opens.
- Success Formula: open "Not allocated" and a planner row. The total row's ROI %, Avg anticipated fee, Speed and Days to ROI equal that row's cells.
- Average Fees: open Initial retainer (n = 63) and Final retainer (n = 3). Each total row's Average paid equals the table's figure. Implementation (n = 0) is not clickable.
- In any list, clicking a client name opens their profile, and clicking elsewhere on the row opens that tax plan.
- Change the Plan created filter or press Refresh. Every open list closes.
- Signed in as an admin without Client Overview, the page still shows the access message (the action returns 403).

## Open questions for Jake
- Should the Average Fees hero (anticipated fee and collection success) and the VFO revenue card also open their cases? Left out for now.
- Cumulative "Counted in Avg" reasons: are the reason labels right?
- With bigger live volumes (hundreds of cases), is returning every case's inputs in one load still fine, or should lists load on demand?

## Not yet verified
- The live payload size and load time with production plan counts (only staging was checked).
