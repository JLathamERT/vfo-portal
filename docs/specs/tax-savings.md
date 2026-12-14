<!-- From VFO Workbench card "Tax savings page" (task c5dge7ovbol0ewikby06), spec "Spec: Tax Savings sub-tab (Tax Planner KPIs)", exported 2026-12-14. Sample client names from Jake's sheet are replaced with Case A / B / C (public repo). -->

> **Build notes (2026-12-14, Paxton; the build differs from this spec here).**
> - **No migration** (Paxton approved, 2026-12-14): `tax_plan_kpi_summary_rows()` is unchanged. The handler reads `client_tax_plans.assess_form` / `assess_form_submitted_at` / `program_id` for the plans past Step 1 and the plan-level risk progress row itself (`loadSavingsFigures` in `actions/clients/tax-plan-kpi-summary.ts`); the maths is `utils/tax-savings.ts`.
> - **The base set** is the summary's cases (plans past Step 1, Behaviour 2's figure test on top). A plan still in Step 1 is not counted and not in the "no TPOM figures" count.
> - **Planner** = the tax planner, else the team member, as on Success Formula. "Not allocated" shows its one *Not allocated* planner row, so its cases can be opened (the spec had no planner rows there).
> - **The table fits the 1200 px page without a sideways scroll** (Paxton, 2026-12-14): fixed widths for the nine number columns, headers that wrap, the team name cut with "…" (whole on hover).
> - **A planner row opens on a click anywhere on it** (Paxton, 2026-12-14): it turns `--vfo-accent-tint` on hover and stays tinted while open; the ▼ beside the count shows the state. The opened case list is the shared `ListTable dense` itself: sortable headers, rows that lift on hover, the client's name opens the profile and the row opens the tax plan (#632).
> - Jake's four open questions below are built on the stated defaults (fee ÷ net; any Yes counts at a step, as #625; risk over graded cases only; the TPOM fee).

# Spec: Tax Savings sub-tab (Tax Planner KPIs)
Source: Paxton, VFO Workbench spec session, 2026-12-14 (built from Jake's "Tax Savings" sheet and the TPOM *What You Keep* slide). Requester: Jake via Paxton

## User story
As an admin with Client Overview access,
I want a Tax Savings sub-tab that averages the TPOM "What You Keep" figures across cases, by tax team and by tax planner,
so that I can compare tax savings across the tax teams at a glance, and see how much our plans save clients, what that costs them, and how each planner compares.

## Goal
Let admins **compare tax savings across tax teams**, with the per-case averages as the most prominent figures on the page. Add a fifth sub-tab, **Tax Savings**, to Tax Planner KPIs (after Success Formula). It is laid out like Success Formula and reads the figures each plan's TPOM deck already shows (Total Taxes – No Planning, Total Taxes – with Tax Plan, Gross Tax Benefit, Total Cash Outlay, Planning Fee, Total Net Tax Benefit), plus the plan's risk grade.

## Mockup
Design canvas: [Tax Savings KPI tab mockup](https://claude.ai/artifact/T7hhFexyaqiZxye5HETz9R). Main artboard = the tab with Step 5 selected and [Planner A] opened; the side artboard shows the "Cases that reached…" dropdown open. Team and planner names are placeholders. Where the mockup and this spec differ, this spec wins.

## Scope
- In: the new sub-tab; a "Cases that reached…" selector; the headline; the team tiles; a team → planner table whose planner rows open to show their cases; a server-side aggregate in the existing summary load.
- In: the same Tax team, Plan created date and Refresh controls as the other summary sub-tabs.
- Out: editing any figure (read-only); the VFOS / Direct split; export (later, if wanted); amended / final fees (see Behaviour 6).

## Behaviour
1. **Where:** `TaxPlannerKpiPanel` `SUB_TABS` gains `{ key: 'savings', label: 'Tax Savings' }` after `formula`. `TaxPlanningKpiSummary` renders `<TaxSavings data={data} />` for `tab === 'savings'` with the title "Tax Savings".
2. **A case** is a non-sandbox `client_tax_plans` row with a submitted Assess form in the new shape: `assess_form_submitted_at` set and `fee`, `taxes_without_plan`, `taxes_with_plan`, `cash_outlay` all numeric (the same test as the Generate TPOM Presentation gate). Plans without TPOM figures are left out. The headline states how many were left out: "N cases in the filter have no TPOM figures".
3. Stopped and refunded plans are **not** excluded. They count as long as they reached the selected step.
4. **"Cases that reached…" selector** (a single-select dropdown next to the filters). The labels match Jake's Options box; the default is **Step 3** (built as Step 5; changed to Step 3 by Paxton on 2026-12-14, because most plans past Step 3 have old-style Assess forms with no figures):
   - *All cases with a TPOM*: every case under rule 2.
   - *Step 3: went to Step 3 (Pay)*: Step 3 total (any Yes status) from `tax_plan_kpis`. **Default.**
   - *Step 4: paid retainer at 3 and moved to 4 (G-tee refund offered)*: Step 4 total.
   - *Step 5: moved to education (No refund)*: Step 5 total.
   - *Step 6: moved to implementation*: Step 6 total (Completed).
   "Total" means the same step total the Cumulative Summary uses, so the counts on the two tabs agree.
5. **Per-case figures.** For a single-year form (no `year2`):
   - Total Tax No Plan = `taxes_without_plan`
   - Tax With Plan = `taxes_with_plan`
   - Total Tax Benefit (gross) = No Plan − With Plan
   - Cash Outlay = `cash_outlay`
   - Planning Fee = `fee`
   - Net Tax Benefit = Gross − Cash Outlay − Fee
   - Fee as % of Net = Fee ÷ Net × 100 (shown as "—" when Net ≤ 0)
   For a **two-year** form (`year2` present), No Plan, With Plan, Gross and Cash Outlay are the **sums of Year 1 + Year 2**. The fee is counted **once**, as on the deck. With the sheet's figures, Case A comes to 684,659 / 48,977 / 635,682 / 152,999 / 13,500 / 469,183 / 2.88%.
6. **Planning Fee is the TPOM fee** (`assess_form.fee`), so Net Tax Benefit matches the What You Keep slide. Fee amendments at Tax 4/5 are not reflected.
7. **Tax Risk Mindset** = the plan-level risk grade 1–5: `client_tax_progress` where `tax_specialist_id IS NULL`, task "Client risk profile complete", parsed with `/Risk\s*([1-5])/` (the same source as the deck generator). No grade → "—", and the case is left out of the risk average only.
8. **Group rows** (team, planner, All) show **averages per case** for every dollar column, plus:
   - Cases = count.
   - Risk = mean grade over graded cases, to 2 decimals.
   - Fee % = **sum of fees ÷ sum of net** for the group (ratio of totals, not the average of each case's %). Uses only cases with Net > 0; "—" if the summed net ≤ 0.
9. **Headline** — the Success Formula `Headline` exactly (`heroGradient`, three equal columns, 44 px figures, 0.75-opacity labels, footer rule). The **averages are the big figures**:
   - Average Tax Benefit (sub-line: "per case · total $X")
   - Average Net Tax Benefit (sub-line: "per case · total $X")
   - Fee as % of Net Tax Benefit, rule 8 (sub-line: "avg fee $X · $fees ÷ $net")
   Footer: "All N cases that reached <selected option> · K cases in the filter have no TPOM figures · the same figures are shaded in the table below". Under it is the Success Formula explainer box (`--vfo-tint`, 12 px corners), which says how Net and Fee % are worked out.
9a. **Team tiles** (comparing tax teams): one tile per tax team in the filter (three today, in a `repeat(3, minmax(0, 1fr))` grid with a 10 px gap; "Not allocated" gets a tile when it has cases), sorted by Avg Net Tax Benefit, highest first. Each tile copies the Cumulative Summary `StepTile` look: `card` with 12 px corners, a **3 px rail** along the top in a `KPI_TONES` colour, a 10.5 px uppercase eyebrow ("Tax team · N cases"), the team name at 12.5 px bold, then the **Avg Net Tax Benefit at 28 px** in `--vfo-heading` with "avg net tax benefit" beside it, then a tone pill ("+6.9% vs all-teams avg"). The rail and pill are **green** when the team's Avg Net is at or above the all-teams average and **red** when it is below. Under a hairline are label/value lines (11.5 px) for Avg tax benefit, Avg planning fee, Fee % of net, Avg cash outlay and Avg risk mindset. A legend line under the strip names the two colours and the all-teams average.
10. **Team and planner table** — the Success Formula table exactly: `card` (14 px corners), title in `cardTitle` ("By tax team and planner · average per case, with team totals"), `thStyle` header with grid lines, a tinted subtotal row per team with its planners indented under it (no planner rows under "Not allocated"), and **"All tax teams"** last with a 2 px `--vfo-border-mid` rule. Columns: Team · Planner | Cases | Total Tax No Plan | Tax With Plan | Total Tax Benefit | **Net Tax Benefit** | Tax Risk Mindset | Cash Outlay | Planning Fee | **Fee % of Net**. The two bold columns are the highlighted measure (`--vfo-accent-tint`, 14 px, 800 weight, `--vfo-accent-text` header). Every dollar column is an average per case. Rows are sorted by average Net Tax Benefit, highest first. Rows with fewer than `LOW_N` (3) cases are greyed (`--vfo-faint`) with the "Low n" tooltip, as HOUSE_STYLE §4 requires. A `footNote` row under the table says how it is counted. **Team total rows** (Paxton 2026-12-14): straight under each team's averages row, and under *All tax teams* (labelled "All teams total"), a smaller tinted row with dashed top border adds up the team's cases in the six dollar columns; an opened planner gets the same row ("Planner total", indented) between their row and their case list (gross, net and fee from the backend's totals; no plan, with plan and outlay as average × cases, since every case has all four figures). Cases, Risk and Fee % stay blank on it.
11. **Cases under each planner** (the Member Overview pattern, HOUSE_STYLE §2): there is **no separate Cases card**. On each planner row the Cases count is followed by the house `ExpandChevron` (20 px square, ▼ turned over while open), the ▼ sitting next to the count it opens, as Member Overview's Clients count does. A count of 0 shows no chevron. **Closed** (the default), the planner row shows only its own line: name, case count and the averages. **Opened**, a full-width row appears under the planner row (`--vfo-input` fill, inset `4px 18px 14px 52px`, like `ListTable`'s opened row). It holds a **dense** case list in the `ListTable dense` look (10 px corners, 10 px uppercase header on `--vfo-input`, 12.5 px rows): Client (a `ClientNameLink` to the client's tax plan) | Total Tax No Plan | Tax With Plan | Total Tax Benefit | Net Tax Benefit | Tax Risk Mindset | Cash Outlay | Planning Fee | Fee % of Net, each with that case's own values. It is sorted by Net Tax Benefit, highest first, and two-year cases carry a small "2-yr" `Tag`. Several planners can be open at once. Which rows are open is kept in component state (reset by Refresh or a filter change). Team rows and the "All tax teams" row don't open. The cases arrive with the load (`savings[option].teams[].planners[].cases`), so opening needs no second call.
12. The Tax team filter and Plan created date filter narrow the headline, the team tiles and the table, the same way as the other sub-tabs. The selector changes nothing on the other sub-tabs.
13. Money is formatted with `fmtKpiMoney` (whole dollars, right-aligned, tabular figures, "—" for nothing), risk to 2 dp, and Fee % with `fmtPct` (1 dp; the opened case list shows 2 dp to match the sheet). A negative net shows a minus sign in the KPI red (`KPI_TONES.red.text`).
14. A filter that leaves zero cases shows the standard empty message ("No tax plans match these filters.").

## Data
Checked on VFO Staging (`yxolcioazczlhruprmrb`), 2026-12-14:
- `client_tax_plans.assess_form` (jsonb): flat `fee`, `taxes_without_plan`, `taxes_with_plan`, `cash_outlay`, optional `notes`, optional `year2 { taxes_without_plan, taxes_with_plan, cash_outlay }`. Written by `tax_save_assess_form` from `TaxPrioritiesTab.jsx` (`ASSESS_YEAR_FIELDS`). `assess_form_submitted_at` stamps it.
- `client_tax_plans.sandbox`, `tax_team_member_id`, `tax_planner_id` exist. `risk_mindset` (text) exists but is set on only 1 of 68 rows, so the risk source is the progress row (Behaviour 7). Staging progress statuses look like "Yes — Risk 3 — Average Risk Mindset".
- **Staging has 0 plans with an Assess form** (68 plans, 66 non-sandbox). Test data must be entered before acceptance (see Acceptance).
- `public.tax_plan_kpi_summary_rows()` (setof jsonb) already returns one merged row per non-sandbox plan for the summary.
- **Migration:** extend `tax_plan_kpi_summary_rows()` additively with `assess_form`, `assess_form_submitted_at` and `risk_grade` (int, parsed server-side). No existing key changes. No new table. *(Not built: see the build notes.)*

## API
- Extend **`tax_plan_kpi_summary_load`** (vfo-edge-functions) with an additive `summary.savings` block, computed server-side for **every** selector option, so changing the option needs no reload:
  `savings: { [option]: { headline, teams:[{ team, metrics, planners:[{ planner_id, planner_name, metrics, cases:[{ plan_id, client_id, client_name, two_year, figures }] }] }], excluded_no_tpom } }` with `option ∈ all | step3 | step4 | step5 | step6`.
- The maths in Behaviour 5–8 lives in one helper (e.g. `utils/tax-savings.ts`), with the two-year sum and fee-once rule mirroring `generate-presentation.ts`.
- Access is unchanged: the same Client Overview permission check the handler already runs (403 → the existing "Needs Client Overview access" panel). Client names are returned only to callers who pass that check.
- Sandbox plans are excluded server-side, never by the UI.

## UI
Page type: **KPI, detailed** (HOUSE_STYLE §4). The models are the sibling sub-tabs **Success Formula** (headline, explainer, table) and **Cumulative Summary** (tiles). Build only from the shared pieces: `card`, `cardTitle`, `heroGradient`, `thStyle`, `num`, `footNote`, `KPI_TONES` (`admin/KpiKit.jsx`), `SubTabs`, `ListFilterButton`, `ExpandChevron`, `Tag`, and the `var(--vfo-*)` tokens, so dark mode works. Don't type out any new colours, card styles or pills. The page takes the KPI page width (1200 px) and the existing toolbar row. The new "Cases that reached" `<select>` uses the same `ctrl` style and label as "Plan created". The loading state is a skeleton in `Loading` shaped like this page: the hero, three tiles and a 10-column table (no opened rows).
- `src/components/admin/TaxPlannerKpiPanel.jsx`: add the `savings` sub-tab.
- `src/components/admin/tax/TaxPlanningKpiSummary.jsx`: add `TITLES.savings`, a `Loading` skeleton for it, the selector (state kept in this component next to `preset`, shown only on `savings`), and the render branch.
- New `src/components/admin/tax/kpiSummary/TaxSavings.jsx`: Headline, the team tiles (`TeamTile`), the team/planner table with the opening planner rows (`PlannerCases`, the dense case list), reusing `card`, `cardTitle`, `heroGradient`, `thStyle`, `num`, `LOW_N`, `fmtPct` from `kpiSummary/shared.jsx` and `fmtKpiMoney` from `../kpiFormat`.

## Acceptance
On staging, first enter Assess forms on three non-sandbox test plans using the sheet's figures (Case A 684,659 / 48,977 / 152,999 / fee 13,500, risk 3; Case B 129,268 / 29,844 / 75,000 / 6,000, risk 3; Case C 520,000 / 76,000 / 237,500 / 10,000, risk 2), plus one two-year plan.
- With "All cases with a TPOM", opening each planner's ▼ shows Case A net 469,183 · 2.88%, Case C 196,500 · 5.09% and Case B 18,424 · 32.57%, each under its own planner. Closed, only the planner line shows.
- Opening one planner doesn't open the others, and a team row has no ▼.
- "All tax teams" row: 444,642 / 51,607 / 393,035 / 228,036 / 2.67 / 155,166 / 9,833 / **4.3%**. The headline shows totals of 1,179,106 benefit, 684,107 net and 29,500 fees.
- The two-year plan's figures equal Year 1 + Year 2, with the fee once, and match its generated deck's What You Keep slide.
- Selector counts equal the Cumulative Summary's Step 3 / 4 / 5 / 6 totals for the same filters (where those plans have TPOM figures). The default is Step 3.
- A plan with no Assess form is never counted and appears in the "no TPOM figures" count. A sandbox plan is never counted.
- Side by side with Success Formula on the dev server, light and dark mode, the hero, explainer, table header, subtotal rows, highlight columns and low-n greying look identical, and the team tiles match the Cumulative Summary step tiles.
- The team filter narrows the headline, the team tiles and the table (opened case lists included). The "All tax teams" row equals the headline averages.
- Team tiles: there are three tax teams, so the strip shows three tiles side by side at 1280 px and up. With one sample case per team (Cases A, C, B) they read $469,183 "+105.7% vs all-teams avg" (green rail), $196,500 "−13.8%" (red) and $18,424 "−91.9%" (red), in that order. Each team tile's figures equal that team's row in the table.
- A user without Client Overview access gets the existing access message, and the API returns 403.
- No console errors. The table scrolls horizontally at 1024 px.

## Open questions for Jake
1. On the sheet, the average "Fee as a % of Net" (6.34%) is total fee ÷ total **cash outlay**. The spec uses total fee ÷ total **net** (4.31%), as Paxton chose. Confirm.
2. Should the "Step 4/5" options count only *Paid / Move to 5* rather than any Yes (incl. Payment Pending)? The spec follows the Cumulative Summary's step totals (any Yes), which is the same open question as #625.
3. Should risk be averaged only over cases with a grade (the spec's default), or should missing grades block the case?
4. Should a later version show the final / amended fee next to the TPOM fee?
