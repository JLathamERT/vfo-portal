<!-- From VFO Workbench card "Members can have multiple company names and website URLs" (task pb18-mxqfqrjd7g9iyp), spec "Spec: Multiple company names and websites per member", exported 2026-12-17. -->

> **Build notes (2026-12-17, Paxton; the build differs from this spec here).**
> - **`load_data` carries the two arrays** (`extra_company_names`, `extra_website_urls`) beside `trading_name` / `website_url`: its `members` blob is an additive whitelist (#207), so without them the list search and the CSV export never saw the extras. Every caller gets them, like the two main fields.
> - **`tax_planner_member_view`** builds its `member` object field by field, so the arrays are added to that object as well as to `MEMBER_COLUMNS`. The planner view does render the shared `MemberProfileDetails` (with `omit`), so it shows the extras with no frontend change.
> - **`member_profile_save` (admin)** runs the helper only when the payload carries one of the four fields (the CIQ switches send a partial profile); a field left out keeps the stored value, so a partial save still promotes and de-duplicates. The same rule holds in `member_self_profile_save`.
> - **The helper also caps after cleaning:** blanks and repeats are dropped first, so "more than 15" counts distinct extras.
> - **Member Details**: one entry keeps the original single tile; several are one per line (each cut with "…" when too long, whole on hover), and the Website tile spans the row when any website is over 34 characters.
# Spec: Multiple company names and websites per member
Source: Portal Backlog #18 (Member Portal), requested 10 Aug 2026; spec session with Paxton, 2026-12-17. Requester: Lindsay

## User story
As a member,
I want to list every company I run and every website I use on my profile,
so that VFO and the people I work with see my whole business, not just one name and one link.

As an admin,
I want to add and edit a member's extra company names and websites from their Edit Profile page,
so that the profile stays complete when a member asks us to update it.

## Goal
Let a member have any number of company names and website URLs. The first of each stays the "main" one, stored where it is today, so agreements, branding and the tax intake form keep working unchanged. Also tidy the Member Details box so it has three clear sub-headings instead of one.

## Scope
- In:
  - Two new list columns on `members` for the extra company names and websites.
  - "+ Add Company Name" and "+ Add Website" small text links under the existing fields, on both the member's Edit Profile (`MemberEditProfile` in `MemberPortal.jsx`) and the admin Edit Profile (`MembersPanel.jsx`).
  - Member Details box (`MemberProfileDetails.jsx`) gets sub-headings **Companies & Websites**, **Emails**, **Membership** (then Certifications as today).
  - Extras show in the tax planner's member view and in the Members list CSV export.
  - The Members list search (Advisors, Accountants and Strategic Members pages) matches company names: the main one and the extras.
- Out:
  - Agreements, ROI-presentation branding, `MemberBrandingCard` and `TaxIntakeForm` (they keep using the main `trading_name` only).
  - Linking a company to a website (the two lists are independent).
  - Reordering rows or choosing a different "main" entry (to change the main one, edit the top box).
  - The Add Advisor / Accountant / Strategic Member forms (`AddMemberCards`): one company name, as today.
  - Members list filters (only the search box changes).
  - URL checks on websites (they stay free text, as today).

## Behaviour
1. The main company name stays in `members.trading_name` and the main website in `members.website_url`. Extras are stored in order in `members.extra_company_names` and `members.extra_website_urls`.
2. Under the Company Name box, each extra name is its own input with a × remove button. Below the last one is a small text link "+ Add Company Name". The same applies to websites, with "+ Add Website".
3. Clicking "+ Add …" adds one empty row at the end and focuses it. There is no limit in the UI until the server cap (behaviour 7).
4. The top (main) box has no × button. Clearing it and saving while extras exist promotes the first extra to the main box (done on the server, see API).
5. On save, blank rows are dropped. Values are trimmed, and a value that repeats the main one or an earlier extra (case-insensitive) is dropped too.
6. Each value is cleaned like today's single fields: CR/LF and `<` `>` are stripped, a company name is at most 120 characters and a website at most 300.
7. Each list holds at most 15 extras (16 including the main one). Going over this returns the error "You can add up to 15 extra company names" (or "… websites"), and nothing is saved. Websites stay free text: no URL format check, same as today.
8. The rule that blocks removing the company name while agreements use it (`contract_name_mode = 'company'`) still applies to the main name only. Extras can always be removed.
9. Member Details box order: **Companies & Websites** (Company Name and Website fields, each listing the main entry first and then the extras, one per line, websites as links opening in a new tab), **Emails** (Work email, Personal email), **Membership** (Join, Renewal, Leave dates as today), **Certifications** (when held, as today).
10. The same box renders on the admin Details tab, the member's own Profile tab and the tax planner's member view, because all three use `MemberProfileDetails`.
11. The Members list search box matches a member's name, number, main company name or any extra company name (case-insensitive, part of a word is enough). Its placeholder becomes "Search by name, number or company...". Websites are not searched.
12. In the Members list CSV export, the "Trading Name" and "Website" columns list every entry with the main one first, joined by "; ". The headers and the off-by-default setting stay as they are.
13. In the admin Edit Profile, the company list sits where Company Name is today (Basic Info, accountants and advisors only). The website list sits where Website URL is today (Photo, Bio & Website).

## Data
Checked on VFO Staging on 2026-12-17: `members.trading_name`, `website_url`, `email`, `personal_email`, `contract_name_mode` are nullable text. On staging, 1 of 127 members had a company name and 1 a website; none had `contract_name_mode = 'company'`. No existing value held several names in one field, so no data split is needed.

Migration (`20261217200000_member_extra_companies_websites.sql`):
```sql
alter table public.members
  add column extra_company_names text[] not null default '{}',
  add column extra_website_urls  text[] not null default '{}';

alter table public.members
  add constraint members_extra_company_names_max check (cardinality(extra_company_names) <= 15),
  add constraint members_extra_website_urls_max  check (cardinality(extra_website_urls)  <= 15);
```
No backfill needed.

## API
All in `vfo-edge-functions/supabase/functions/vfo-admin-api/`.
- **New helper** `utils/member-companies.ts`, `normalizeCompanyLists`: applies behaviour 4–7 and returns the four values or an `{ error }`. Both writers below use it.
- **`actions/members/self-profile-save.ts`** (`member_self_profile_save`, member only, own row from `auth.callerMemberNumber`): accepts the two optional arrays (a non-array is a 400), runs them through the helper with `trading_name` and `website_url`, keeps the `contract_name_mode === 'company'` check (after promotion), and returns the two columns.
- **`actions/members/profile-save.ts`** (`member_profile_save`, admin): runs the helper before the upsert when the profile carries any of the four; 400 with the helper's error.
- **`actions/members/profile-load.ts`**: `select("*")`, no change.
- **`actions/tax-planners/member-view.ts`**: the two columns added (see build notes).
- **`actions/data/load-data.ts`**: the two columns added (see build notes).

## UI
In `vfo-react`.
- **New** `src/components/shared/MultiValueInput.jsx`: the main input, extra rows each with a × (with an `aria-label`), and the small "+ Add …" link. Used in both edit forms.
- **`src/pages/MemberPortal.jsx`** `MemberEditProfile`: both arrays in `editForm` and the save payload; Company Name and Website in "Contact & Company" become `MultiValueInput`.
- **`src/components/admin/MembersPanel.jsx`**: Website URL ("Photo, Bio & Website") and Company Name ("Basic Info") become `MultiValueInput`; the list search also matches company names, with the new placeholder; the CSV "Trading Name" and "Website" columns join every entry with "; ".
- **`src/components/shared/MemberProfileDetails.jsx`**: the three sub-headings; one entry per line.
- **`src/components/shared/skeletons/adminPages.jsx`**: `MemberProfileDetailsSkeleton` follows the new layout.

## Acceptance
On staging, as your own test member, then as admin:
- [ ] Member Edit Profile: add two company names and a website, Save, reload: all kept, in order.
- [ ] Profile tab: Companies & Websites → Emails → Membership, every entry listed (main first), websites open in a new tab.
- [ ] Remove an extra with × and save: gone after reload.
- [ ] Clear the main Company Name while an extra exists and save: the first extra becomes the main one, and "Name in tax planning agreements" shows it.
- [ ] A blank row, or a duplicate in different case, is dropped on save without an error.
- [ ] A 16th extra company name returns "You can add up to 15 extra company names" and saves nothing.
- [ ] A website like `not a url` saves as typed.
- [ ] The Advisors (or Accountants) list search finds the member by part of the main or an extra company name, not by a website.
- [ ] With Branding naming the company in agreements, clearing the main name with no extras is still refused with the existing message.
- [ ] Admin Edit Profile shows and edits the same lists; admin and member see the same Details box.
- [ ] Members list → Export CSV with Trading Name and Website ticked: all entries joined by "; ".
- [ ] Tax planner portal → that member's view shows the extras.
- [ ] `member_self_profile_save` with another member's `member_number` in the body still changes only the caller's own row.
- [ ] Tax intake form, branding card and the ROI-presentation logo use the main name only, as before.

## Open questions for Jake
1. Should any agreement or document ever be able to name a company other than the main one? (Out of scope for now.)
