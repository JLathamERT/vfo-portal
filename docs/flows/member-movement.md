# Advisor / Accountant Movement (added 2026-12-04)

The monthly member report from the team's month-end email, as a sub-tab: Advisors ▾ → Advisor KPIs → **Advisor Movement**, and the same under Accountants. For a picked month (or a whole year), the total on the books before it starts, who joined, who was lost or removed, who moved between member types, the total at its close, and every renewal, itemised. No email, no bell, no money, no chain. Admins only. Strategic Members has no Movement sub-tab.

## The page

[MemberMovementPanel.jsx](../../src/components/admin/MemberMovementPanel.jsx), the third sub-tab of `MemberKpiPanel` (after **Advisor Count** / **Accountant Count** and **Suspended, Paused & Arrears**). A detailed KPI page (HOUSE_STYLE §4).

- **Toolbar:** the title with the period, Accounting's year `<select>` (2026 to this year) and month `<select>` (**All months** = the whole year), Refresh. It opens on last month.
- **Navy strip:** the total at the close of the day before the period, the movement (full paying, new, lost or removed, renewed), the total at the close of the last day (or today, while the period is running).
- **Table:** one row per member-type family, grouped under navy bands: **Full Members - Advisors / Accountants** (advisors: Implementation, Catalyst, Accelerator, Fusion, Corporate Members; accountants: Implementation — VFO FT, VFO FT, Plus, Advanced), **Limited Members - Advisors / Accountants** (Financial Collaborator; VFO Associate). Each group ends on a blue-ruled tinted total, then **All advisors / accountants** on a solid navy bar. No other type is counted (below). Columns: Opening · New · Lost · Removed · Up / Downgrade · Closing · Movement.
- **Cards** (names only, in the table's row order, then by name): New members · Renewals (with **Add a renewal** and a **Remove** on rows added by hand) · Non-renewals (Lost) · Removed · Upgrades · Downgrades · Moved into or out of the counted types (only when there are any).
- **A name** opens the member's profile; its **Back** returns to this sub-tab and period (`origin=advisor_kpis` / `accountant_kpis` on the link, `PROFILE_ORIGIN_TABS` in `AdminPortal.jsx`). The page keeps its sub-tab and period for the session (`adminKpiSubTab:<category>`, `adminMovementPeriod:<category>`).

## How it counts

Worked out in the browser from the member list the page already has (`load_data`: `join_date`, `leave_date`, `elite_status`, `member_type`) and `member_movement_load`.

- **Who is counted:** the Count sub-tab's pool (advisors = not accountant and not strategic, so corporate members are advisors), and only members whose type on the day is one of the table's rows (Jake 2026-12-04): Legacy TBM, Survey, FAC Historic, VFO Reconciliation, Team Member and any unmapped type are left out. Moving between a counted type and an uncounted one is ±1 in Up / Downgrade and is listed under *Moved into or out of the counted types*. The renewals and the member picker use the members counted today.
- **On the books on a day:** joined on or before it (no join date = always), and not Lost / Removed with a leave date on or before it (Lost / Removed with no leave date = never).
- **Type on a day:** the type now, with every later `member_type_history` row undone. History starts in August 2026 on live, so the footnote says type changes before its first row are not shown.
- **Rows add up by construction:** a member on the books at both ends counts in their opening family and their closing family, and a move between the two is −1 / +1 in Up / Downgrade. A joiner counts New in their closing family; a leaver counts Lost (status Lost) or Removed (status Removed) in their opening family; someone who joined and left inside the period counts both in their joining family.
- **Upgrade or downgrade** by the ladder (lowest first, Jake 2026-12-04): advisors Financial Collaborator, Corporate Member, Implementation, Catalyst, Accelerator, Fusion; accountants VFO Associate, Implementation — VFO FT, VFO FT, Plus, Advanced. Every counted type is on the ladder. Moves inside one family (VFO FT (Advisor) → (Direct)) are not movements.
- **A number change** (a member re-numbered, such as a corporate member moved under a new lead) shows as a lost member and a new one, because the records are keyed by number.

## Renewals

Itemised only; a renewal changes no total.

- **What the portal can see** (`member_movement_load`, one per member per day, cancelled plans never): a plan's second and later membership years (the renewal sweep's new year); a transfer plan whose first year starts after it was set up (renewed onto the portal); a non-transfer plan for someone who joined 11+ months before it starts (a new membership year set up on the portal).
- **Added by hand** for a renewal outside the portal (a member still billed on the old system): member (from the pool, not Lost / Removed), date, optional note. One row per member per date (`member_manual_renewal_add` refuses a second). **Remove** deletes it (`member_manual_renewal_remove`).

## Backend

[actions/members/movement.ts](../../../vfo-edge-functions/supabase/functions/vfo-admin-api/actions/members/movement.ts): `member_movement_load`, `member_manual_renewal_add`, `member_manual_renewal_remove`, all in `ADMIN_ONLY_ACTIONS` with an in-handler `callerRole === 'admin'` check. The loader pages through `member_type_history`, `member_payment_plans`, `member_payment_schedule` (membership rows' `year_start`), `members.join_date` and `member_manual_renewals`, and returns `{ type_history, portal_renewals: [{member_number, renewed_on, plan_id, how}], manual_renewals }`.

## Data

`member_manual_renewals` — [tables/members.md](../tables/members.md). RLS deny-all.
