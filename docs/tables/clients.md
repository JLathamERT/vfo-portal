# Clients tables

A client is a member's **end customer** — the person whose tax/financial planning the advisor manages. Owned by a member; tracked through programs, priorities, and tax engagements.

## `clients`

| Column | Type | Notes |
|---|---|---|
| `id` | integer | pk |
| `client_ref` | text | Human-friendly reference (e.g., `VFO-XYZ-123`). |
| `enrollment_id` | integer | fk → `member_enrollments.id` (SET NULL). Which member enrollment owns this client. |
| `member_number` | text | fk → `members.member_number` (CASCADE). |
| `preferred_name` | text | nullable. **Added 2026-11-25** (`20261125170000_onboarding_agreement_name_preferred_name.sql`). What the client goes by when it is not their first name. Shown in the client page's header (*Preferred name: …*) and edited on Edit Profile (`msm_update_client`); a tax form's q43 fills it when blank (`fillClientPreferredName`). Nothing else reads it: emails, agreements and documents keep first / last (Jake). |
| `first_name` / `last_name` / `email` / `phone` | text | No brackets or quotation marks in a name since 2026-11-25 (`nameProblem`, #792), judged on a CHANGE; stored legacy names keep. Tidied on every write since 2026-10-19 (v1014, `utils/person-format.ts` ↔ `src/lib/formatters.js`, #635): trimmed, an all-lower / ALL-CAPS name re-cased, a US phone stored `(234) 234-2343` (existing rows normalised by migration `20261019140000`). `email` is the duplicate key across ALL clients (case-insensitive, `utils/client-duplicates.ts`, #636) because `client_logins.email` is unique — not a DB constraint (three legacy pairs share one). |
| `status` | text | default `'pending'`. Status field. Values seen: `'pending'`, `'active'`, `'lost'`, others — **not DB-constrained** (the value set is a code convention only). **AUTO-ACTIVATES since 2026-08-03 (v694, gotcha #320):** a row flips `'pending'` → `'active'` on the client's first tracking activity, via `activateClientIfPending` (`utils/client-status.ts`) called from exactly THREE writers — `msm_save_client_task` (covering every MAP 1 dropdown, every PFT dropdown and the admin MSMTracking inline holistic track), `tax_save_task` (via its hoisted plan lookup) and `savePftProgress` (`actions/pft/_shared.ts`). The update is strictly conditional (`.eq("status","pending")`), so `'active'`/`'lost'` are **never** overwritten — PFT's No→`'lost'` write lands afterwards and correctly wins. It is fire-and-forget and never fails the caller's save. **Any NEW tracking-progress writer must call it, or its clients sit at Pending forever.** Member callers cannot set it (`msm_update_client` ignores `status` from members — admin-controlled). **`'lost'` IS A MONEY GATE since 2026-10-26 (v1045, #670) and stops every reminder since 2026-12-17 (#852):** setting a client to Lost on the profile's Client Status dropdown runs `closeLostClientEngagements` (`utils/client-lost.ts`, from `msm_update_client` on the CHANGE only) — every MAP 1 row and tax plan not already fully paid gets the "Cancel all remaining payments" close and `status='stopped'`; and every client charge and pay link reads `isClientLost` / `lostClientIds` and refuses a Lost client (the nightly MAP 1 charge sweep, the tax final-retainer and implementation charges, the two tax client-click decision handlers, `/pay`, `/tax-pay`, `/pip-pay`, `/connect-card`, the Payment Continuation set-up reminders). Back to Active re-opens nothing (decision, Jake). Every other value stays display-only (KPI tiles, pills, filters). Full chain: [../architecture/07-server-chains.md](../architecture/07-server-chains.md) *A Lost client is never charged*. |
| `auto_status` | text | **NEW 2026-11-23** (`20261123180200_client_auto_status.sql`). `pending` / `active` / `paused` / `next_tax_year` / `inactive`, worked out from the client's programs (`actions/clients/auto-status.ts`). Shown while `client_auto_status` is On, and the only status that picks clients: Client Announcements' list reads it (2026-12-23, [client-announcements](../flows/client-announcements.md)); nothing else gates on it; NULL until first worked out; `status = 'lost'` wins. [tax-plan-status](../flows/tax-plan-status.md). |
| `assigned_pf` | text | Planning Facilitator assigned to this client — a NAME, resolved to an email by the maps in `utils/pf-emails.ts` (correspondence) and `utils/tax-notify.ts` (portal-login bells). **On a DIRECT tax case (2026-09-18) it holds the MEMBER's display name** (written by `utils/tax-intake-finalize.ts`), which is in neither map — `pf_member_number` below is what makes that resolve. The Proactive Facilitator card renders it read-only with "(Member — Direct)" and offers no dropdown, because a select whose value has no option silently reads "-- Select --". |
| `pf_member_number` | text | **NEW 2026-09-18** (migration `20260918210000_clients_pf_member_number.sql`; nullable text, no FK, no index — the column comment on the table is the contract). **The member who is this client's Planning Facilitator on the DIRECT route** — set by `utils/tax-intake-finalize.ts` when the intake carried `tax_route='direct'`, NULL on every classic client. It is the discriminator behind #514: `utils/pf-emails.ts resolvePfEmail(sb, client)` returns that member's `members.email` when set (else the admin name map), and `utils/tax-notify.ts resolveTaxPf` returns their `member_logins.email` for bells (#519) — so **every `clients` select that feeds a PF email token or a PF bell must include it** (#448; an omission resolves as classic, silently). Also the Direct fence for a member's client-scoped actions: `denyIfNotDirectClient` (own client AND `pf_member_number` = the session member) guards `tax_direct_note_add` (and guarded `msm_add/update/delete_client_contact` until 2026-11-11, which now take any own client); `ClientDetail.jsx` compares it against the session to enter `directMode`. The plan-side twin of the same fact is `client_tax_plans.tax_route` ([tax.md](tax.md)). |
| `tax_upload_token` | text | Per-client token for the public `/tax-upload` link. **Durable, per-CLIENT and SHARED across flows — never per-request** (#331): the "Request Tax Returns" step (both tax programs since 2026-08-07) and the "Request additional information" step mint-if-absent and then reuse the same value, so every link ever emailed to a client is the same URL. **Since 2026-10-07 the MAP 1 first-payment email mints it again (if absent) for a tax-priority client** — its Tax Form button is the client's personal VFO Tax Diagnostic link `/tax-diagnostic?client=<token>` (`tax_holistic_form_load` / `_submit`, where this token is the whole credential); it never links `/tax-upload` (#341). Links already sent still resolve, which is exactly why Holistic's `tax_returns_received_at` stamp is request-gated (#340). |
| `client_setup_token` | text | Per-client token for the `/client-setup` portal-login link. **NO WRITER as of 2026-08-26 (v789).** Its only two minters were the first-payment handlers — `actions/tax/invoice-receipt.ts` (`[PORTAL_SETUP]`) and `actions/pipeline/contract-invoice-receipt.ts` (the button inside `[TAX_UPLOAD]`) — and both lost the button that day, the TAX pair also losing the token from their `email_templates` bodies by live SQL. **Nothing in the codebase writes this column now, so every value in it is historical.** The READ side is deliberately intact: `load_client_setup` / `submit_client_setup` still resolve on it, so links already emailed keep working — **do not treat the column, the `/client-setup` route or those two handlers as dead code and drop them.** New clients reach the portal via the manual login-setup email (`/set-password`, `login_setup_tokens`) instead — flagged decision, see [../architecture/04-auth-and-sessions.md](../architecture/04-auth-and-sessions.md). |
| `client_setup_completed_at` | timestamptz | Stamped when the client creates their `client_logins` row. |
| `tax_intake_requested_at` | timestamptz | **History only since 2026-10-19 — no reader or writer.** Was the once-only stamp of the member's *"Please complete the Tax Planning Form"* email (template 276) after a Holistic client's first MAP 1 payment; that email, its sender and template were removed (the client's own Tax Form button is the one ask). Kept for the rows already stamped. |
| `created_at` | timestamptz | default `now()` |

**Status fields:** `status`.

**Deleted by (2026-11-11):** `member_remove_prospect` / `admin_remove_prospect` (`utils/prospect-removal.ts`) — only a client nothing has happened to: no PF, no row in any table on its `PROSPECT_BLOCKING_TABLES` list, no completed CIQ, no paid portal licence, no vault file. The delete cascades to the draft CIQ, the contacts and the $0 CIQ licence record. **A new table with a `client_id` must join that list** (#743).

**Touched by:** `msm_load_clients`, `msm_load_member_clients`, `msm_add_client`, `msm_link_existing_client`, `msm_update_client`, `msm_load_client_track`, `msm_load_client_progress`, `msm_load_client_home`, `msm_load_client_detail`, `msm_update_assigned_msm`, `automation_*` (most read `clients`), and indirectly anywhere `client_id` is used. Frontend: [ClientDetail.jsx](src/pages/ClientDetail.jsx), [MSMTracking.jsx](src/components/admin/MSMTracking.jsx), [MemberMSMTracking.jsx](src/components/member/MemberMSMTracking.jsx).

---

## `client_contacts`

Additional contacts attached to a client (spouse, business partner, etc.). **Since 2026-08-20 this table also drives who gets Cc'd on the client's automation emails** — full mechanism → [flows/additional-contacts.md](../flows/additional-contacts.md).

> **There is a MEMBER-side twin: `member_contacts`** ([members.md](members.md), 2026-09-16). It is a different table with different wiring — one switch (no greeting), a `phone` column, admin-managed only, and resolved **centrally inside `resolveTemplateRecipients`** rather than per-handler via `loadAdditionalContacts`. Do not reason about one from the other.

| Column | Type | Notes |
|---|---|---|
| `id` | integer | pk |
| `client_id` | integer | fk → `clients.id` (CASCADE) |
| `first_name` / `last_name` | text | |
| `email` | text | **REQUIRED on every NEW row since 2026-08-20** (`msm_add_client_contact` 400s without it, validated against the same regex `dedupeEmails` uses). Pre-existing rows may still be blank — they keep working but can never enable `cc_on_emails`. |
| `cc_on_emails` | boolean | `NOT NULL DEFAULT false` (2026-08-20). Cc this contact on **every** client-facing email for this client. Read at send time by `utils/additional-contact.ts loadAdditionalContacts`. **Requires a non-empty `email`.** |
| `use_in_greeting` | boolean | `NOT NULL DEFAULT false` (2026-08-20). Also fold this contact's `first_name` into the `[Client First]` body token (*"Dane and Veronica"*). **Requires `cc_on_emails`.** |
| `created_at` | timestamptz | default `now()` |

Both toggles are **admin-only** (`msm_update_client_contact` gates on `auth.callerRole === "admin"` — a tax planner is `"tax_planner"`, not an admin). Both invariants are enforced on the **final state**, not the incoming fields. Migration: `20260820190148_client_contacts_cc_toggles`; the legacy `extra_cc` backfill: `20260820193959` + `20260820200601`.

**Member callers since 2026-11-11:** all three contact writes require `denyIfNotOwnClient` for a `member` session — any client the member owns (Direct clients only, via `denyIfNotDirectClient`, 2026-09-18 to 2026-11-11), Tier 2 only (`MEMBER_TIER2_ACTIONS`); a member edits name/email only, the two switches stay admin-only. **Touched by:** `msm_add_client_contact`, `msm_update_client_contact` (2026-08-20), `msm_delete_client_contact`, `load_member_contacts`, `msm_load_client_home`, `ciq_add_client_and_create`, `msm_add_client`, and **every emailing handler that calls `loadAdditionalContacts`** (53 sites at ship — derive it, don't trust the count).

---

## `client_notes`

Phase/tab-scoped notes on a client. Used by the program-tracking UI to attach notes to specific phase steps.

| Column | Type | Notes |
|---|---|---|
| `id` | integer | pk |
| `client_id` | integer | not null. fk → `clients.id` (CASCADE). |
| `phase_name` | text | not null |
| `tab_name` | text | not null |
| `program_name` | text | |
| `note_text` | text | not null |
| `created_by` | text | not null. **A Direct member's note (`tax_direct_note_add`, 2026-09-18) is signed with the member's own name from `members`, never a body value.** |
| `visibility` | text | `'internal'` (default) / `'shared'` (migration `20260710190000_notes_visibility.sql`). `client_notes_load_shared` returns shared rows only — the member view. **`tax_direct_note_add` forces `'shared'`**, so a Direct member's note is always visible to the team on the client profile and readable back by the member. |
| `priority_track_id` | integer | nullable, fk → `client_priority_tracks.id` **ON DELETE SET NULL** (2026-10-02, migration `20261002130000`). The ONE Regular Priority a phase note was written in. |
| `tax_plan_id` | integer | nullable, fk → `client_tax_plans.id` **ON DELETE SET NULL** (same migration). The ONE tax plan a phase note was written in. |
| `author_type` | text | not null, default `'admin'`, check `in ('admin','member')` (2026-11-12, migration `20261112150000_client_notes_author.sql`). `'member'` = a member wrote it: `member_client_note_add` or `tax_direct_note_add`. Set only by the server (`addClientNote`'s 4th argument), never from the body. No backfill (live had 0 member-written notes). |
| `author_member_number` | text | nullable; required when `author_type='member'` (check `client_notes_member_author_check`). The member who wrote it — the only member who may edit or delete it. |
| `note_kind` | text | not null, default `'general'`, check `in ('general','process','key_info')` (2026-12-09, migration `20261209200000_notes_kind_replies_deleted.sql`). The kind the first note's author picks: **General** (default when nothing is picked), **Process** (how the tax team and VFOS do things), **Key info** (numbers, dates, decisions). `parseNoteKind` (`utils/note-threads.ts`) turns anything else into `'general'`. A reply always copies its first note's kind. |
| `parent_note_id` | integer | nullable, fk → this table's `id` **ON DELETE CASCADE**, check `client_notes_not_own_parent`. NULL = a first note (every note before 2026-12-09); set = a reply. One level only: `loadStarter` refuses a reply to a reply, or to a deleted note. Index `client_notes_parent_idx` (partial, where not null). |
| `deleted_at` / `deleted_by` | timestamptz / text | nullable. **Delete is soft** (`softDeleteNote`): the row stays, stamped with when and who; deleting a first note stamps its live replies too. Loads drop stamped rows; only an admin's load with `include_deleted: true` (`wantsDeleted`) gets them back. Tax planners and members never do. |
| `created_at` / `updated_at` | timestamptz | default `now()` |

**Threads (2026-12-09, Portal Backlog #85):** every note list is a set of threads, drawn by `shared/NoteThreads.jsx` (also used for `member_program_notes` and `onboarding_phase_notes`). The first note's author picks its kind and who sees it; a reply copies the kind, visibility and place (client, program, tab, phase, priority, plan) from its first note on the server, whatever the body sends. Who sees a thread is shown on the Send button's small second line (*Member will see* / *Team only*), not a warning. Visibility is locked once a thread has a live reply (`threadSafeEdit` answers 409); changing a first note's kind changes its replies too (`applyStarterKind`). Notes from before the change became first notes, General, keeping their visibility. A member replies only on a shared thread of their own client (`member_client_note_add` with `parent_note_id`). @tags work in replies and are the only bells (see `client_note_mentions` below). Admins see a small **Show deleted notes** under a list only when that list has a deleted note.

**Member notes (2026-11-12):** a Tier 2 member writes notes on their OWN client — on any phase of MAP 1, Regular Priorities, Tax Priorities (Set Up + Tax 1-6), PIP Meetings and PFT, and on the Profile tab (`tab_name='General Note'`, `phase_name='General'`). Always `'shared'`, signed with the member's name. The member edits / deletes only their own; the team may delete a member's note but never edit it (`update_client_note` refuses, 403). Both portals show a violet **Member** tag (`MemberBadge`). The member's Profile card is **All Notes** (2026-11-13, Paxton; it was "Notes from your team", without the member's phase notes): every note the member can see, their own phase notes included, with the same program / tab / phase tags as the admin list. Mirrored members and Tier 1 read only.

**Scope (2026-10-02):** a phase note written inside a Regular Priority or a tax plan carries that track's / plan's id, so a client with two of either sees each note only where it was written — `PhaseNotesPanel`'s `scope` prop + the exported `noteInScope` (the panel AND every Notes-button count). **NULL = written before the change, shown in every priority / plan** (Jake's call); 18 such notes on multi-track clients were assigned by hand in the migration. The client profile's notes list ignores both columns; each first note's ⋯ menu there names where it was written and has **Open in …**, which opens that tab with the thread expanded (2026-12-09). `add_client_note` refuses (400) an id belonging to another client. **Not scoped: PIP Meetings** — a client's three meetings share the same three phase names, so their notes still show in all three (open decision).

**Touched by:** `load_client_notes`, `add_client_note`, `update_client_note`, `delete_client_note` (all four are admin-only AND — as of 2026-07-23 — planner-callable from the Tax Planner portal per-phase Notes, with in-handler group-scope guards on the writes; gotcha #273), `client_notes_load_shared` (members), `member_client_note_add` / `_update` / `_delete` (members, 2026-11-12), `tax_direct_note_add` (Direct members). Frontend: [PhaseNotes.jsx](src/components/shared/PhaseNotes.jsx), [AddGeneralNote.jsx](src/components/shared/AddGeneralNote.jsx), [MentionTextarea.jsx](src/components/shared/MentionTextarea.jsx).

### `client_note_mentions` (2026-11-13)

Who a client note tags with `@` (migration `20261113120000_client_note_mentions.sql`; RLS deny-all + the "Deny all access" policy, anon probe `*/0` on the test site). Written only by `processNoteMentions` (`utils/note-mentions.ts`) from `add_client_note` / `update_client_note`; read by `load_client_notes` (admin + planner) as an embedded `client_note_mentions` array. **The member's `client_notes_load_shared` never selects it**, so no staff email reaches a member. The bell it drives is in [flows/notifications.md](../flows/notifications.md) *Client notes — @mentions*.

| Column | Type | Notes |
|---|---|---|
| `id` | bigint | identity pk |
| `note_id` | integer | not null, fk → `client_notes.id` **ON DELETE CASCADE** |
| `recipient_email` | text | not null, the person's LOGIN email, lowercased (check `client_note_mentions_email_lower`) |
| `recipient_name` | text | not null; the highlighted `@Name` in the text |
| `recipient_type` | text | not null, check `in ('admin','tax_planner','team_member')` |
| `created_at` | timestamptz | default `now()` |

`unique(note_id, recipient_email)`. A save diffs the sent emails against these rows: new ones are inserted and belled (not the author), missing ones deleted.

---

## `client_enrollments`

Many-to-many bridge linking a `client` to a `member_enrollments` row. Allows one client to participate in multiple enrollments.

| Column | Type | Notes |
|---|---|---|
| `id` | integer | pk |
| `client_id` | integer | not null. fk → `clients.id` (CASCADE). |
| `enrollment_id` | integer | not null. fk → `member_enrollments.id` (CASCADE). |
| `created_at` | timestamptz | default `now()` |

**Touched by:** indirectly via `msm_load_clients`, `msm_add_client`.

---

## `client_member_connections`

**Client Mirroring** (portal licensing L5, 2026-10-12, migration `20261012120000_mirrored_clients.sql`): one row per (client, member the client is MIRRORED to). The client's owner stays `clients.member_number`; a row here lets one OTHER member read that client, view-only and money-masked. Behind the `mirrored_clients` Feature Switch, keyed on the client's OWNER (seeded Test member only, 59524; On for all since 2026-11-02). Not to be confused with `member_connections` (a member's normal partners, [members.md](members.md)). Flow: [../flows/client-mirroring.md](../flows/client-mirroring.md).

| Column | Type | Notes |
|---|---|---|
| `id` | bigserial | pk |
| `client_id` | integer | not null. fk → `clients.id` (CASCADE). |
| `member_number` | text | not null. fk → `members.member_number` (CASCADE). The mirrored member — never the owner (refused in-handler). |
| `source` | text | not null, CHECK `'partner'` (one of the owner's `member_connections` partners) \| `'one_off'` (any other Active member from the search) \| `'auto'` (made by an Auto-Mirror, 2026-12-11). |
| `auto_mirror_id` | bigint | fk → `member_auto_mirrors.id` (SET NULL). The rule that made an `auto` row; NULL otherwise. |
| `connected_at` | timestamptz | not null, default `now()` |
| `connected_by_name` | text | Who mirrored it — a NAME (`gcActorFor`), never an email. |
| `removed_at` / `removed_by_name` | timestamptz / text | Set on removal; the row is KEPT. NULL `removed_at` = active. |
| `email_result` | text | `'sent'` \| `'drafted'` \| `'failed'` — the `MEMBER_client_connected` email to the mirrored member. |

**Indexes:** unique `(client_id, member_number) WHERE removed_at IS NULL` (one ACTIVE row per pair — the same member can be mirrored again after removal; it also decides a double-click race), plus `(member_number) WHERE removed_at IS NULL`. **RLS:** enabled, deny-all policy in the same migration; service role only.

**Touched by:** writers `member_client_connection_add` (insert, then `email_result`) and `member_client_connection_remove` (stamps `removed_at` / `removed_by_name`). Readers `member_client_connections_load`, `member_connect_candidates` and `_add` (`activeConnections` in `utils/client-connections.ts`), `member_client_overview_load` (the caller's mirrored clients), and `memberClientAccess` in `utils/client-ownership.ts` — behind every `mirrorReadGate` read and `denyIfNotOwnOrMirroredClient`. Frontend: [ClientConnectedMembersCard.jsx](src/components/shared/ClientConnectedMembersCard.jsx). **Auto-Mirror (2026-12-11):** `auto` rows are written by the SQL function `auto_mirror_clients` (from `member_auto_mirror_add`, and from the trigger `clients_auto_mirror` on every new or moved client) and stamped removed by `member_auto_mirror_remove` or a move; Remove prospect ignores them.

## `member_auto_mirrors`

**Auto-Mirror** (Portal Backlog #80, 2026-12-11, migration `20261211180000_auto_mirror.sql`): one row per (owner, receiving member) — every client of `owner_member_number` is mirrored to `member_number`, now and later. Flow: [../flows/client-mirroring.md](../flows/client-mirroring.md) §2b.

| Column | Type | Notes |
|---|---|---|
| `id` | bigserial | pk |
| `owner_member_number` | text | not null. fk → `members.member_number` (CASCADE). Whose clients. |
| `member_number` | text | not null. fk → `members.member_number` (CASCADE). Who sees them. CHECK ≠ the owner. |
| `created_at` / `created_by_name` | timestamptz / text | Who turned it on — a NAME (`gcActorFor`), never an email. |
| `removed_at` / `removed_by_name` | timestamptz / text | Set on Stop / Leave; the row is KEPT. NULL `removed_at` = active. |
| `email_result` | text | `'sent'` \| `'drafted'` \| `'failed'` — the `MEMBER_auto_mirror_on` email. |

**Indexes:** unique `(owner_member_number, member_number) WHERE removed_at IS NULL`, plus `(member_number) WHERE removed_at IS NULL`. **RLS:** enabled, deny-all in the same migration; service role only. **Functions:** `auto_mirror_clients(p_owner, p_client_id)` (inserts the `auto` rows, skips accountant refs, inactive targets and pairs already mirrored) and the trigger function `clients_auto_mirror()`; execute revoked from `public, anon, authenticated`, granted to `service_role`. **On the test site** the Reset wipes it (`constants/staging-tables.ts`).

**Touched by:** `member_auto_mirrors_load`, `member_auto_mirror_candidates`, `member_auto_mirror_add`, `member_auto_mirror_remove` (`actions/client-connections/auto-mirror.ts`).

---

## `client_progress`

Per-task progress tracking for "client" (non-training) program tasks. Drives the MAP1 / regular / PF tracks UI.

| Column | Type | Notes |
|---|---|---|
| `id` | integer | pk |
| `client_id` | integer | fk → `clients.id` (CASCADE) |
| `task_id` | integer | fk → `program_client_tasks.id` (NO ACTION) |
| `status` | text | Status field. Values defined per-task in `program_client_tasks.status_options`. |
| `completed_date` | date | |
| `completed_by` | text | |
| `notes` | text | |

**Touched by:** `msm_load_client_progress`, `msm_save_client_task`, `msm_load_client_track`, **`ciq_complete`** (2026-08-03 — stamps the MAP 1 "CIQ complete" row). Frontend: [PFTEngagementTrack.jsx](src/components/admin/pft/PFTEngagementTrack.jsx), [ClientTrackViewV2.jsx](src/components/admin/map1/ClientTrackViewV2.jsx).

> **This table has NO enrollment column — it is keyed `(client_id, task_id)` alone, and one writer depends on that.** `ciq_complete`'s MAP 1 step sync (2026-08-03, v695) writes the "CIQ complete" row **whether or not the client's MAP 1 track has been set up yet**; the row simply pre-exists and is picked up when the track is later created. Do not add an enrollment guard to this table's writes. **The guard lives on the READ side instead (2026-10-13, v979):** Client Overview's MAP 1 tab (`overview-map1.ts`) lists a client whose only MAP 1 row is this one only while the client is enrolled in program 1 — before that, every CIQ-finished client in no program or another program showed under MAP 1 (#616). See [../flows/ciq.md](../flows/ciq.md) and gotcha #323.

---

## `client_priority_tracks`

> **Made date (2026-12-03):** `pip_payment_made_at` — when the payment was made (card success, ACH start) or arrived (typed at Check cleared / Mark received). Only where Accounting files the payment reads it; NULL = fall back to the old date. See [flows/accounting-payment-month.md](../flows/accounting-payment-month.md).

Each client can have multiple "priority tracks" — e.g., a regular priority and a tax priority. Each track has its own progression through tasks.

| Column | Type | Notes |
|---|---|---|
| `id` | integer | pk |
| `client_id` | integer | fk → `clients.id` (CASCADE) |
| `priority_name` | text | |
| `track_type` | text | default `'regular'`. Distinguishes track types (e.g., `'regular'`, `'partnership_fast_track'`). |
| `specialist_name` | text | Normally the name of a directory specialist, stored as free text (no FK). **Since 2026-08-20 it may also hold `"Custom - <name>"`** — an off-directory specialist typed into the Add Regular Priority form's trailing **"Custom"** picker option. **The server owns the prefix:** `msm_add_priority_track` takes `custom: true` + `custom_name`, strips any user-supplied `custom -` lead-in, collapses whitespace, caps at 80 chars and prepends `"Custom - "` itself, using the same sanitizer shape as tax add-specialist — so a client can never choose the stored format. Anything reading this column must treat it as free text and must not assume it matches a specialists row. **It reaches a CLIENT since 2026-08-27 (v798):** `actions/regular/map4-confirm-email.ts` renders it into the MAP 4 confirmation email's `[Specialist Name]` token — so it strips the `"Custom - "` prefix (an internal marker that must never appear in client-facing copy), falls back to *"your VFO Specialist"* when empty, and substitutes through a replacer **function** because free text may contain `$&`/`$1` (#438). Any future consumer owes the same three things. **Renamable on a Custom row only (2026-10-20)** through `msm_rename_custom_priority_specialist` (admin-only; the stored value must start `Custom - `; same sanitizer, server-built prefix). Regular notes key on `priority_track_id`, so a rename moves nothing else. |
| `status` | text | default `'live'`. Status field. |
| `created_at` | timestamptz | default `now()` |

**Touched by:** `msm_load_priority_tracks`, `msm_load_regular_phases`, `msm_add_priority_track`, `msm_update_priority_status`, `msm_rename_custom_priority_specialist`. Frontend: [RegularPrioritiesTab.jsx](src/components/admin/regular/RegularPrioritiesTab.jsx).

---

## `priority_progress`

Per-task progress within a priority track (parallel to `client_progress` but scoped to a `client_priority_tracks` row).

| Column | Type | Notes |
|---|---|---|
| `id` | integer | pk |
| `priority_track_id` | integer | fk → `client_priority_tracks.id` (CASCADE) |
| `task_id` | integer | fk → `program_client_tasks.id` (NO ACTION) |
| `status` | text | Status field. |
| `completed_date` | date | |
| `completed_by` | text | |
| `notes` | text | |
| `created_at` | timestamptz | default `now()` |

**Touched by:** `msm_load_priority_progress`, `msm_save_priority_task`.

## `pft_engagement`

Per-accountant state for the Partnership Fast Track engagement track (added 2026-06-05). One row per PFT client; the DB-driven track tasks themselves live in `program_client_phases`/`program_client_tasks` (`track_type='partnership_fast_track'`) with status in `client_progress`. See [../flows/partnership-fast-track.md](../flows/partnership-fast-track.md).

| Column | Type | Notes |
|---|---|---|
| `id` | bigint | pk (generated always as identity) |
| `client_id` | integer | **UNIQUE** fk → `clients.id` (CASCADE) |
| `discovery_token` | text | token for the Meeting-2 discovery form (`/pft-discovery`) |
| `discovery_data` | jsonb | submitted discovery answers |
| `discovery_submitted_at` | timestamptz | |
| `discovery_email_sent_at` | timestamptz | Meeting-2 send timer (drives the 2-day reminder / 4-day PF notice) |
| `discovery_reminder_sent_at` | timestamptz | 2-day reminder guard |
| `discovery_pf_notified_at` | timestamptz | 4-day PF-notice guard |
| `ft_response_token` | text | token for the VFO Fast Track email buttons (`/pft-ft-decide`). **History only since 2026-12-01** (this and the other `ft_*` columns): the follow-up email was removed and nothing writes them. |
| `ft_email_sent_at` | timestamptz | FT decision-email send timer |
| `ft_response` | text | `confirm` \| `another_meeting` (idempotency) |
| `ft_response_at` | timestamptz | |
| `ft_reminder_sent_at` | timestamptz | 2-day reminder guard |
| `ft_pf_notified_at` | timestamptz | 4-day PF-notice guard |
| `accountant_onboarding_id` | bigint | fk → `accountant_onboarding(id)` `ON DELETE SET NULL`; the handoff record created on a VFO FT / VFO Associate decision |
| `created_at` | timestamptz | default `now()` |
| `discovery_pf_ack_at` / `ft_pf_ack_at` / `decision_pf_ack_at` | timestamptz | **2026-08-12 (v734).** "Reached out?" acknowledgements — one per stall ladder, recording that a human chased the 4-day PF notice. **ONLY writer `automation_stall_ack`** (`pipeline:'pft'`, `stall` ∈ `discovery` / `ft` / `decision`); un-ticking writes NULL. Nothing reads them. Backfilled `now()` where the PF notice had fired AND the response arrived (`decision_response` / `ft_response` non-null) — **0 rows matched on both**; `discovery` got no backfill statement. **The 2-day / 4-day rows themselves used to render ALWAYS on this surface and are now conditional on their own stamp** — and `PFTEngagementTrack.jsx` dropped its `!decResp`/`!ftResp` guards at the same time, so the chase history now SURVIVES the response instead of vanishing when the accountant replies. Gotcha **#381**. |

> **`decision_options`** (text, nullable — **2026-09-14**, migration `20260914180000`): `ft_no` | `ft_associate_no` | NULL (= legacy = all three) — which paths the Undecided email offered; read by the sweep re-send and by `automation_PFT_undecided_response`, which refuses a choice outside the set.
>
> **Tailored Route for Accountants (2026-11-12, migration `20261112130000`)** — the same row serves a second program, told apart by **`track`** (text NOT NULL DEFAULT `'pft'` | `'tailored_route'`; every reader branches or filters on it, #751). Its decision email adds `decision_message` (text, the team's typed middle), `decision_questions` (jsonb `[{question, asked_at, reply, replied_at}]`, the "I have questions" loop), `decision_question_open_at` (timestamptz, the open-question latch; reminders pause while set) and `decision_ladder_from_at` (timestamptz, a reply restarts the reminder clock from here). `decision_options` also takes `associate_no`. See [../flows/partnership-fast-track.md](../flows/partnership-fast-track.md) *Tailored Route for Accountants*.
>
> **The `decision_*` family is not itemised above and predates this session** — `decision_email_sent_at` / `decision_reminder_sent_at` / `decision_pf_notified_at` / `decision_response` exist and are read by `automation_PFT_sweep` and `PFTAutomationPanel.jsx`. Pre-existing doc drift, noted rather than fixed here.

**Touched by:** `automation_PFT_meetingemail`, `automation_PFT_decisionemail`, `automation_PFT_ftresponse`, `automation_PFT_loaddiscovery`, `automation_PFT_submitdiscovery`, `automation_PFT_sweep`, `pft_load_engagement`, `automation_stall_ack`.

> Also added 2026-06-05: `accountant_onboarding.accountant_type` (`'VFO FT'` | `'VFO Associate'` | NULL) — associates skip Stages 1-2; and `accountant_onboarding.prelim_meeting_status` gained the value `'Request no meeting'` (auto-set by the PFT FT "confirm" response). **2026-12-01:** on both `accountant_onboarding` and `advisor_onboarding` the column also holds the Stage 1 meeting QUESTION — `'Meeting requested'` (outcome still to come) or `'Request no meeting'` (skip) — and an outcome replaces `'Meeting requested'`; read it through `meetingWanted` / `prelimOutcome` (#811, [flows/advisor-accountant-onboarding.md](../flows/advisor-accountant-onboarding.md)).
