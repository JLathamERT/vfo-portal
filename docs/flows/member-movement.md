# Advisor / Accountant Movement (added 2026-12-04; Still discussing and members who come back, 2026-12-11)

The monthly member report from the team's month-end email, as a sub-tab: Advisors ▾ → Advisor KPIs → **Advisor Movement**, and the same under Accountants. For a picked month (or a whole year), the total on the books before it starts, who joined, who was lost or removed, who moved between member types, the total at its close, and every renewal, itemised. No email, no bell, no money, no chain. Admins only. Strategic Members has no Movement sub-tab.

## The page

[MemberMovementPanel.jsx](../../src/components/admin/MemberMovementPanel.jsx), the third sub-tab of `MemberKpiPanel` (after **Advisor Count** / **Accountant Count** and **Suspended, Paused & Arrears**). A detailed KPI page (HOUSE_STYLE §4).

- **Toolbar:** the title with the period, Accounting's year `<select>` (2026 to this year) and month `<select>` (**All months** = the whole year), Refresh. It opens on last month.
- **Navy strip:** the total at the close of the day before the period, the movement (full paying, new, lost or removed, renewed), the total at the close of the last day (or today, while the period is running).
- **Table:** one row per member-type family, grouped under navy bands: **Full Members - Advisors / Accountants** (advisors: Implementation, Catalyst, Accelerator, Fusion, Corporate Members; accountants: Implementation — VFO FT, VFO FT, Plus, Advanced), **Limited Members - Advisors / Accountants** (Financial Collaborator; VFO Associate). Each group ends on a blue-ruled tinted total, then **All advisors / accountants** on a solid navy bar. No other type is counted (below). Columns: Opening · New · Lost · Removed · Still discussing · Up / Downgrade · Closing · Movement. **Still discussing** is a plain count of the Lost / Removed in the period whose discussing window is open at the close (below); it is not added to any total. The strip's movement line adds "(N still discussing)" when there are any.
- **Cards** (names only, in the table's row order, then by name): New members (a member who came back reads "Came back <date>") · Renewals (with **Add a renewal** and a **Remove** on rows added by hand) · Non-renewals (Lost) · Removed (on either card, a member still discussing at the close ends "· Still discussing") · Still discussing options (only when there are any: left on, can sign in until) · Upgrades · Downgrades · Moved into or out of the counted types (only when there are any).
- **A name** opens the member's profile; its **Back** returns to this sub-tab and period (`origin=advisor_kpis` / `accountant_kpis` on the link, `PROFILE_ORIGIN_TABS` in `AdminPortal.jsx`). The page keeps its sub-tab and period for the session (`adminKpiSubTab:<category>`, `adminMovementPeriod:<category>`).

## How it counts

Worked out in the browser from the member list the page already has (`load_data`: `join_date`, `leave_date`, `elite_status`, `member_type`, and for admins `discussing_from`, `discussing_until`, `returned_on`, `left_status`) and `member_movement_load`.

- **Who is counted:** the Count sub-tab's pool (advisors = not accountant and not strategic, so corporate members are advisors), and only members whose type on the day is one of the table's rows (Jake 2026-12-04): Legacy TBM, Survey, FAC Historic, VFO Reconciliation, Team Member and any unmapped type are left out. Moving between a counted type and an uncounted one is ±1 in Up / Downgrade and is listed under *Moved into or out of the counted types*. The renewals and the member picker use the members counted today.
- **On the books on a day:** joined on or before it (no join date = always), and not gone on it. Gone = Lost / Removed with a leave date on or before it (Lost / Removed with no leave date = always gone), or, for an Active member who came back (`returned_on`), the days from `leave_date` up to the day before `returned_on`. So a member who comes back counts Lost / Removed (`left_status`) in the month they left and New in the month they returned, and neither month changes later. Leaving and coming back inside one period nets out (at most an Up / Downgrade). Only the latest leave and return are kept: a member who leaves a second time gets a new leave date and the first gap is forgotten.
- **Still discussing at a day:** gone on it (as above) and `discussing_from` ≤ day ≤ `discussing_until`. A window opened and switched off the same day (`Switch off now` sets `discussing_until` to the day before) never counts.
- **Type on a day:** the type now, with every later `member_type_history` row undone. History starts in August 2026 on live, so the footnote says type changes before its first row are not shown.
- **Rows add up by construction:** a member on the books at both ends counts in their opening family and their closing family, and a move between the two is −1 / +1 in Up / Downgrade. A joiner counts New in their closing family; a leaver counts Lost (status Lost) or Removed (status Removed) in their opening family; someone who joined and left inside the period counts both in their joining family.
- **Upgrade or downgrade** by the ladder (lowest first, Jake 2026-12-04): advisors Financial Collaborator, Corporate Member, Implementation, Catalyst, Accelerator, Fusion; accountants VFO Associate, Implementation — VFO FT, VFO FT, Plus, Advanced. Every counted type is on the ladder. Moves inside one family (VFO FT (Advisor) → (Direct)) are not movements.
- **A number change** (a member re-numbered, such as a corporate member moved under a new lead) shows as a lost member and a new one, because the records are keyed by number.

## Lost or Removed, still discussing options (2026-12-11, Jake + Paul)

For a member whose membership has ended while the team talks to them about another one (the first case: a VFO Associate (Advisor) whose advisor moved to Financial Collaborator). Choosing Lost or Removed on Edit Profile adds a **Sign-in** row with two choices:

- **Switch off now** (the default): exactly the old Lost / Removed.
- **Still discussing options**: still Lost / Removed everywhere (the counts, this report, client connections, member search, the Tax Diagnostic, their program records), but they can **sign in** for 15 days, up to and including `discussing_until` (ET). On day 16 they are switched off with no scheduled job: sign-in checks the date. A corporate member whose lead is still discussing signs in too.

While it runs, the lists and the profile header read "Lost - discussing" / "Removed - discussing", and the row offers **Switch off now** to end it early. Once ended (either way) it reads "Switched off on <date>" and cannot be reopened; the window opens once, on the departure or later for a member who never had one (members marked Lost / Removed before 2026-12-11). Setting the member back to Active is the "they came back" path (`returned_on`, `left_status`; the form then shows "Came back <date>, after leaving <date> (Lost)"). It changes nothing about billing (end the plan in Membership Fees as before) or payouts, and a member already signed in when they are switched off keeps that session until it expires (8 hours), as with any Lost / Removed member. While discussing, the member's own portal shows their status as **Membership ended** in grey, never "Lost" / "Removed" (internal words no member saw before, Jake 2026-12-11: `memberFacingStatus`), with their Leave Date.

The rule lives in `utils/member-discussing.ts` (edge) and `src/lib/memberDiscussing.js`; `member_profile_save` owns all four dates (the form sends only `discussing: true | false`), and `load_data` sends them to admins only.

## Renewals

Itemised only; a renewal changes no total.

- **What the portal can see** (`member_movement_load`, one per member per day, cancelled plans never): a plan's second and later membership years (the renewal sweep's new year); a transfer plan whose first year starts after it was set up (renewed onto the portal); a non-transfer plan for someone who joined 11+ months before it starts (a new membership year set up on the portal).
- **Added by hand** for a renewal outside the portal (a member still billed on the old system): member (from the pool, not Lost / Removed), date, optional note. One row per member per date (`member_manual_renewal_add` refuses a second). **Remove** deletes it (`member_manual_renewal_remove`).

## Backend

[actions/members/movement.ts](../../../vfo-edge-functions/supabase/functions/vfo-admin-api/actions/members/movement.ts): `member_movement_load`, `member_manual_renewal_add`, `member_manual_renewal_remove`, all in `ADMIN_ONLY_ACTIONS` with an in-handler `callerRole === 'admin'` check. The loader pages through `member_type_history`, `member_payment_plans`, `member_payment_schedule` (membership rows' `year_start`), `members.join_date` and `member_manual_renewals`, and returns `{ type_history, portal_renewals: [{member_number, renewed_on, plan_id, how}], manual_renewals }`.

## Data

`member_manual_renewals` — [tables/members.md](../tables/members.md). RLS deny-all.
