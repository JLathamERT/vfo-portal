<!-- From VFO Workbench card "Members can upload their own bio" (task pb1-mxqfqrur7mb494), spec "Spec: Members edit their own bio", exported 2026-12-17. -->

> **Build notes (2026-12-17, Paxton; the build differs from this spec here).**
> - **The whole website list moved**, not one Website field: since Portal Backlog #18 (built the same day) the member edits a main website plus extras (`MultiValueInput`), and that list now sits under the Bio in the first card.
> - **`bio: null` is accepted** as well as a string, and clears the bio like an empty string. Any other type is the 400 "Bio must be text".
> - **On a phone the photo column is centred** above the Bio (the admin card has no phone layout; this is the member portal).
> - **The Contact & Company skeleton** is now a `FormGrid`-shaped grid of four fields, matching the card, which had drifted from the old skeleton's two rows of two.
> - **The admin Edit Profile is unchanged**: the member card copies its layout rather than sharing a component, as the spec keeps the admin screen out of scope.
> - **Checked by reading, not clicked:** an admin calling `member_self_profile_save` still gets 403 (the members-only check runs first and was not touched).
> - **"Not yet verified" below, settled:** `self-profile-save.ts` was built from `origin/main`. The Edit Profile tour step anchors on the tab (`anchor: 'tab'`), so moving Website changes no highlight.

# Spec: Members edit their own bio
Source: Portal Backlog #1 (Member Portal), requested 27 Jul 2026; spec written with Paxton, 2026-12-17. Requester: Jena

## User story
As a member,
I want to write and update my own bio on my Edit Profile page,
so that my profile describes me in my own words without having to ask the VFO team to change it.

As an admin,
I want members to keep their own bios up to date,
so that I no longer have to type bios in for them (I can still edit a bio from the admin Edit Profile).

## Goal
Add a Bio field to the member portal's Edit Profile page that saves to the same `members.bio` column admins already edit, going live as soon as the member saves.

## Scope
- In:
  - A Bio textarea on the member's Edit Profile (`MemberEditProfile` in `src/pages/MemberPortal.jsx`), typed or pasted, laid out like the admin Edit Profile: one "Photo, Bio & Website" card with the photo on the left and Bio + Website on the right.
  - `member_self_profile_save` accepts and writes `bio`.
  - The edit is logged in the member's Activity like other self-profile edits.
- Out:
  - Uploading a file (PDF/Word) and extracting text. Type/paste only.
  - Admin approval or admin notification. The bio goes live on save.
  - Showing the bio anywhere new (Showroom, Website Plugin). Where it shows today is unchanged.
  - Any change to the admin Edit Profile bio field (`MembersPanel` "Photo, Bio & Website").
  - Rich text or formatting beyond line breaks.

## Behaviour
1. On the member portal, Profile → Edit Profile opens with a "Photo, Bio & Website" card, matching the admin `MembersPanel` Edit Profile card of the same name: photo, "Change photo" and "Adjust / Zoom" stacked on the left; on the right the Bio textarea (placeholder "A short professional biography. It shows on your Profile page.") and, under it, the Website field. This replaces the member's current "Profile Picture" card, and Website moves out of "Contact & Company" (which keeps Company Name, Preferred Name, Work email and Personal email). On narrow screens the right-hand column wraps under the photo.
2. The textarea is prefilled with the member's current `members.bio` (from `member_profile_load`), or empty if none.
3. Typing in the textarea marks the page dirty and enables "Save Changes", the same as the other fields.
4. On "Save Changes", the bio is sent to `member_self_profile_save` with the other fields in one call.
5. Line breaks the member types are kept and shown on the Profile page (the existing Bio card renders with `white-space: pre-wrap`).
6. Leading/trailing whitespace is trimmed. A bio that is empty after trimming clears it (`members.bio` = NULL), and the Bio card disappears from the member's Profile page.
7. The saved bio is visible straight away wherever `members.bio` shows today: the member's own Profile (`MemberProfileDetails`), the admin member Profile, and the tax planner member view (`tax_planner_member_view`).
8. Length: unlimited, the same as the admin side (decided by Paxton, 2026-12-17). No character cap on the textarea or on the server.
9. A member can only change their own bio; an admin, planner or specialist calling `member_self_profile_save` still gets 403.
10. Saving logs a `profile_edited` row in `member_activity_log` (already wired for this action in `utils/member-activity.ts`), so it shows on the admin's Profile → Activity tab.

## Data
Checked on VFO Staging (`yxolcioazczlhruprmrb`), 2026-12-17:
- `members.bio` exists: `text`, nullable, no length constraint. Documented in `docs/tables/members.md` as "Member biography (long-form), shown full-width on the admin + portal profile. Admin-edited via `member_profile_save`".
- 127 members on staging, 0 with a non-empty bio.
- No migration needed. Update `docs/tables/members.md` to say the member also edits it via `member_self_profile_save`.

## API
Extend `member_self_profile_save` (`vfo-edge-functions`: `supabase/functions/vfo-admin-api/actions/members/self-profile-save.ts`). Keep every existing check (members only, row = `auth.callerMemberNumber`, never a body value).
- Accept optional `body.bio`.
  - Must be a string, else 400 "Bio must be text".
  - Normalise CRLF to LF and trim. Do NOT run it through `cleanLine` (that strips line breaks); bios are multi-line.
  - Empty after trim → `updates.bio = null`.
  - No length limit (same as the admin `member_profile_save`; decided by Paxton, 2026-12-17).
- Add `bio` to the `.select(...)` in the returned `profile`.
- `bio` is a member-editable field, so it stays out of the admin-only list (#490).
- Update `docs/architecture/05-api-action-catalog.md` row for `member_self_profile_save` (body fields, returned profile) and `docs/architecture/04-auth-and-sessions.md` / `02-frontend-shell.md` lines that list what the member can edit.
- `member_profile_load` already returns `select("*")`, so `bio` reaches the edit form with no change.

## UI
- `src/pages/MemberPortal.jsx`
  - `editForm(p)`: add `bio: p.bio || ''`.
  - `save()`: add `bio: form.bio` to the payload.
  - `MemberEditProfile`: replace the "Profile Picture" `ProfileCard` with `<ProfileCard icon="camera" title={'Photo, Bio & Website'}>` built like the admin one in `src/components/admin/MembersPanel.jsx` (~line 1355): a wrapping flex row, `gap: 24px`; left column (`flexShrink: 0`, centred) holds the avatar, "Change photo" and "Adjust / Zoom"; right column (`flex: 1, minWidth: 260px`) holds the Bio `<textarea>` (`formInput`, `resize: 'vertical'`, `rows={7}`) with the helper line "Line breaks are kept. Leave it empty to remove your bio.", then the Website input moved from "Contact & Company". Consider pulling the shared layout into a small component in `src/components/shared/` so admin and member can't drift; keep the existing behaviour on each side (admin `handlePhotoPick` / member `pickPhoto`).
  - "Contact & Company": remove the Website field; the remaining four fields stay in the two-column `FormGrid`.
- `src/components/shared/skeletons/portal.jsx` `MemberEditProfileSkeleton`: change it to the new layout (photo + bio card, then Contact & Company); `skeletons/adminPages.jsx` already has a "photo + bio" block to copy.
- `src/components/tours/memberTourSteps.js` (line ~74, the Edit Profile step): add "your bio" to the list of things the member can keep up to date.
- `MemberProfileDetails` Bio card: no change (already shows when `profile.bio` is set).

## Mockups
Canvas: [Member self-edit bio mockups](https://claude.ai/artifact/TMoe1gyYEVEubGKwk1V4JT)
- `MemberEditProfile` (member portal): the Edit Profile page with the "Photo, Bio & Website" card (photo left, Bio and Website right, as on the admin side), Contact & Company without Website, and the save bar showing unsaved changes.
- `MemberProfileDetails`: the member's Profile page showing the saved bio in the existing Bio card, line breaks kept.

## Acceptance
- On staging, sign in as a test member, open Profile → Edit Profile: the first card is "Photo, Bio & Website" with the photo on the left and Bio + Website on the right, laid out like the admin member Edit Profile; Contact & Company no longer has Website.
- Website still saves from its new place.
- At phone width the Bio and Website column drops under the photo with no horizontal scroll.
- Type a two-paragraph bio, Save Changes: "Saved!", and the Profile page shows the bio with the paragraph break.
- Reopen Edit Profile: the textarea holds the saved bio.
- Admin opens the same member: Profile shows the bio; admin Edit Profile's Bio textarea shows the same text; Activity shows an "Edited profile" entry.
- Tax planner member view for that member shows the bio.
- Clear the textarea and save: `members.bio` is NULL and the Bio card no longer shows on the Profile page.
- Save a bio with only spaces/newlines: stored as NULL.
- Call `member_self_profile_save` with `bio: 123`: 400. Call it as an admin: 403.
- Admin edits the bio, member reloads Edit Profile: sees the admin's version.
- Text with `<script>` in it saves and renders as plain text on every view (React text, no HTML).

## Open questions for Jake
- Bios show to tax planners via `tax_planner_member_view`. Is it fine that members can now write what planners see without review? (Paxton chose "live at once".)

## Not yet verified
- The edge-function file was read from the worktree `C:\vfo-edge-functions\.claude\worktrees\ciq-history-hub-page-df7148`, not `origin/main`; confirm `self-profile-save.ts` matches main before building.
- How the admin `member_profile_save` treats an empty bio (NULL vs empty string): it spreads `profile` into `updates` without a bio-specific rule. Not checked in detail.
- Whether moving Website out of "Contact & Company" affects the guided tour's highlight (`data-tour` targets on Edit Profile) — not checked.
- Mockup styling (nav bar, NEW LAYOUT badge, card borders) is illustrative; the real page uses `ProfileCard`/`SaveBar` from `ProfileKit`.
