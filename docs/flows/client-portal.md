# Client portal — Basic portal, portal access and introduction requests (portal licensing L2)

Shipped 2026-10-09 (`vfo-admin-api` v953 → v955), **dark behind the Feature Switch `client_basic_portal`**, keyed on the CLIENT's member and seeded Test member only (59524); **On for all since 2026-11-02** (the *VFO Client Portal* card, which stays on the Feature Switches tab). Plan of record and decisions 7-12: [../plans/portal-licensing/README.md](../plans/portal-licensing/README.md) §3 L2. The tax licence that makes a client Premium (L1) is in [tax-planning.md → Client portal licence](tax-planning.md#client-portal-licence-direct-unit-4--portal-licensing-l1-2026-09-28). Code: `utils/client-basic-portal.ts`, `actions/client-portal/send-access.ts`, `actions/client-portal/request-introduction.ts`; frontend `src/components/member/MemberPortalAccessCard.jsx`, `src/pages/ClientPortal.jsx`, `src/components/member/MemberShowroom.jsx`.

**Switch off = the portal as before**: no member button, no introduction button, no tier, and every `client_*` response byte-identical. One frontend change applies to everyone regardless: the client portal's **Vault tab is hidden until the live `client_showroom_load` answer arrives** (see *The Basic gate*).

**Client Mirroring** (portal licensing L5, 2026-10-12 — a member sharing one client with another member, read-only) is a separate feature: see [client-mirroring.md](client-mirroring.md).

## 1. Send portal access (member)

The member's view of their client (`/member/client/:id`, Profile tab) carries a **CLIENT PORTAL** card holding one button (since 2026-11-02 the member's view stacks it above Client Mirroring and both above the notes card; the admin view keeps Client Mirroring above the notes and Client Portal last), present only when `msm_load_client_home` carries `portal_access` (member/admin caller AND the switch on for the client's member; planners never get it, and neither does a member the client is only mirrored to). One click, no confirm, no success message — the button just becomes **Resend portal access** (the sent date on hover). Only a refusal is shown, in red.

`member_client_portal_access_send { client_id }` (members + admins; in NO gate list, confined by `denyIfNotOwnClient` right after the role check):

1. Switch check on the client's member (403 off).
2. Sandbox: `loadSandboxConfigForMember(sb, "TAX", member)` — the environment decides (test site: sandbox; live: never).
3. **The login** — `ensureBasicPortalLogin` wraps L1's `ensureClientPortalLogin` (token `created_by='basic-portal'`):
   - no login → a `client_logins` row with a random passcode + a 30-day `/set-password` link → the email's **Set up my portal login** button;
   - an existing login **never set up** (every client setup token auto-minted — `portal-licence` / `basic-portal` — and none completed) → a FRESH 30-day link, so a client whose first link expired, or whose first email failed after the login was made, can still get in;
   - any other existing login → **Sign in to my portal** (no token).
   - Every link stays usable for its 30 days until a password is set through ANY of them; since 2026-10-22 `submit_login_setup` then expires all the others for that login (#655 — LIVE-PROVEN on Test Direct, the older link expired 0.1 s after the newer one was used).
   - no email → 400; the email already belongs to ANOTHER client's login (`client_logins.email` is unique) → 409. Both go back to the member, never a bell.
4. **The email** — template **311** `CLIENT_PORTAL/CLIENT_portal_access` (**Send** since 2026-11-02; subject ends ` - [Recipient Name]` = the client, filled by `withSubjectName`), To the CLIENT, with **the member who sent it in Cc since 2026-12-11** (Jake, Portal Backlog #92: the owning member's `members.email`, passed as `extraCc` — so the member holds a copy of the set-up link, as on the tax portal login email; #655 kills every other link once one sets a password). Still `skipMemberContacts`, so the member's own contacts never get it; no Bcc. The handler drafts it and then calls `maybeSendDraft`, so it knows truthfully whether Gmail sent it (`delivery: sent | drafted`).
5. **The licence** — after a successful email, `recordBasicLicence` writes the ONE `source='basic'` row ($0, `tier='basic'`, `starts_on` = today, `ends_on` NULL; unique per client). A resend adopts it. It never makes a client Premium. There is **no revoke** (decision 9 / decision 6).

## 2. The Basic gate (client)

`clientPortalTier(clientId)`: switch off → `null` (no tiers); otherwise **Premium** when `clientLicenceStatus` says an unrevoked Premium licence covers today (L1 tax rows, and since 2026-10-16 a PAID month of the member's $25 CIQ licence — L4, [ciq-licence.md](ciq-licence.md); L3 will add Holistic), else **Basic** — never held, expired, revoked, or the $0 Basic row only. **Decision 11 (revised 2026-10-09):** the gate needs only `client_basic_portal`; with `portal_licensing` off no client of that member can ever be Premium, accepted by Jake.

- `client_showroom_load` carries `tier` (and `intro_requests`) while the switch is on.
- **Server guard:** the five `client_vault_*` actions call `denyIfBasicClient` right after their client check → **403** *"The Client Vault is not part of your portal."* Live-probed 2026-10-09: all five 403 for Basic client 365, all pass for Premium client 62.
- **Frontend:** `ClientPortal.jsx` starts with the Vault tab OFF (`vaultAllowed=false`) and only the LIVE answer may grant it; a last-seen snapshot can only take it away (an old snapshot from before the switch would otherwise flash the tab, #596). A failed load with no snapshot leaves it off.
- Document requests are unaffected: clients upload through the emailed `/vault-upload` links, not the portal Vault tab.

## 3. Request an introduction (client)

In the client portal only (`MemberShowroom` gets `introRequest` from `ClientPortal.jsx`; the member and admin Showrooms never pass it), the specialist pop-up shows a white / VFO-blue **Request an introduction** button under the header. Once requested it is the same button, inert, with a `not-allowed` cursor, reading **Introduction requested MM/DD/YYYY**.

`client_request_introduction { expert_id }` (`CLIENT_ALLOWED_ACTIONS`):

1. Client and member from the SESSION (`auth.callerClientId` → `clients.member_number`); switch check (403).
2. The specialist must be Active, not a VFO Accredited Professional Specialist (`vfo_accredited`, 2026-11-10), not hidden from showrooms (`hidden_from_showrooms`, 2026-12-03) and not in the member's `member_exclusions` (404) — the same set the Showroom shows.
3. Insert into `client_intro_requests` — the unique `(client_id, expert_id)` index is the duplicate guard: a second request is **409** with `requested_at`.
4. Template **312** `CLIENT_PORTAL/CLIENT_intro_request` (**Send** since 2026-11-02; subject ends ` - [Recipient Name]` = the member) To the MEMBER, **Tracy Bcc'd** (`tnmiller@vfo-services.com` in the template's `bcc_list`), member contacts Cc'd as usual: *"Your client [Client Name] ([Client Email]) has asked, through their VFO client portal, for an introduction to [Specialist Name] ([Specialism]). Please make the introduction when you can."* + an **Open client** button (`/member/client/<id>`). Specialists have no company field, so the specialism is `experts.short_bio`. If the email cannot be created the request row is DELETED so the client can try again; otherwise `email_result` = `sent` / `drafted`.
5. Bell **`CLIENT_intro_requested`** (area *Client Portal*, FYI, dismissible) to Tracy `tnmiller@elitert.com`: *"Introduction requested: [Client] → [Specialist]"*, linking to `/admin/client/<id>` (decision 7).

## 4. My Progress (portal licensing L8, 2026-10-28 — `vfo-admin-api` v1055)

Switch **`client_case_progress`**, keyed on the client's OWNER, seeded Test member only, **On for all since 2026-11-02**, shown as its own row inside the Feature Switches card *VFO Client Portal* (decision 73). A client sees the tab only while that switch is on AND they are **Premium** (`clientPortalTier` = `standard`, so `client_basic_portal` must be on too). Plan + decisions 63-67: [../plans/portal-licensing/README.md](../plans/portal-licensing/README.md) §3 L8.

- **What they see:** the mirrored-member view of their member's own client screen — the same program strip, with ONE rule for every program and section (decision 118, 2026-12-10, which replaced decision 76's always-on Tax Priorities for clients): a section shows once it has started — MAP 1 when a MAP 1 pipeline row exists or any MAP 1 step is recorded other than a lone *CIQ complete* stamp (Client Overview's rule, #616), Regular Priorities / PIP Meetings when such tracks exist, Tax Priorities once MAP 1's "Move to Tax Priorities" step has turned it on, Tax Planning once the client has a plan; Partnership Fast Track never. A program with nothing started is a plain button that opens one card, the same words for every program: **Your <program> hasn't started yet** / "Your progress will show here once your VFO team gets it under way." (no programs at all: **Your planning hasn't started yet**, the same line) and the same track tabs (`ClientTrackViewV2`, `RegularPrioritiesTab`, `TaxPrioritiesTab`, `PipMeetingsTab`) with `readOnly` + `mirror`. Completed and stopped plans show. No notes, no step-email chips (`StepEmailsChip` returns nothing for a client session), no buttons. Frontend: `src/components/client/ClientProgressTab.jsx` (lazy chunk, `src/lib/lazyPage.js`), `ClientPortal.jsx` tab **My Progress**, granted only by the LIVE `client_showroom_load` answer (`case_progress: true`, like the Vault, #596).
- **The reads:** a client session's `callApi` sends the 13 member-screen reads to their client TWINS (`src/lib/api.js` `routedAction` → `client_progress_<read>`): `msm_load_client_home`, `msm_load_client_track`, `msm_load_client_progress`, `member_load_pipeline`, `msm_load_priority_tracks`, `msm_load_priority_progress`, `msm_load_regular_phases`, `msm_load_pip_phases`, `tax_load_plans`, `tax_load_progress`, `tax_load_specialists`, `tax_intake_load`, `tax_intake_pdf`. The originals still 403 for a client.
- **The fence** (`utils/client-case-progress.ts clientProgressHandler`, the twins in `router/dispatch.ts`, named only in `CLIENT_ALLOWED_ACTIONS`): client caller only; My Progress on (owner's switch + Premium) or 403; the body REBUILT from the twin's key list with `client_id` = `auth.callerClientId`, and a `tax_plan_id` / `priority_track_id` that is not the client's → 403 (#689); the inner read runs as the owner's member view and answers through `clientProgressBody` = the L5 money mask (incl. JSON step data, #688) + every note removed (a `notes` step-data column keeps its JSON fields minus note / comment ones, or a date; any other note / comment key → null, a notes list → `[]`). `msm_load_client_home` answers an allowlist only: `client {id, first_name, last_name, status, member_name}`, `program`, `programs`.
- **Known difference from the mirrored member:** the staff planner list (`tax_planners_load`) is not opened to clients, so the allocated Tax Planner shows by the name stored on the plan, without the certification suffix.
- **Probe:** `scripts/probe-l8-case-progress.ps1` (writes nothing).

## 5. Help (?) button (2026-11-27)

The client portal (`/client`) has the member portal's floating Help button, showing only the CLIENT portal's FAQs ticked for the client's tier (Basic or Premium; Premium too while the member's `client_basic_portal` switch is off). Admins write them in FAQ Editor → Client Portal. `faq_load` is in `CLIENT_ALLOWED_ACTIONS` and picks the portal and tier from the session. Flow → [member-help-faq.md](member-help-faq.md).

## Emails and rollout

Both templates **SEND** since 2026-11-02 (migration `20261102130000`, edge repo; decision 10's flip-before-switch-on, done the same day the switch went On for all) and live in the Email Editor's **Client Portal** section. The training / customer-experience video line is to be added to template 311 in the Email Editor once the URL exists (no code).

## Live-proven (2026-10-09, Test Member 59524, sandbox)

Send portal access on Test Client 62 (existing login → Sign in; Basic row written once, resend adopted it) and Test Person 365 (new login → Set up link, token `basic-portal` completed); 365 sees Showroom only with no Vault flash on a fresh or a return visit, 62 keeps Showroom + Vault + Home; the five Vault 403s; an introduction request (Test Person → Todd Lofgren, `drafted`, Tracy bell 3049 — marked read); the member Showroom shows no button; smoke 5/5 vs v953, v954 and v955.

**Not exercised (code-only):** a member sending for ANOTHER member's client (403), the email-taken 409, the never-set-up RESEND minting a fresh link on a real expired link, a duplicate request through the API (409 — the UI makes it inert), an excluded / inactive specialist (404), the request rollback when the email fails, the switch-off 403s, and any real (Send-mode) delivery of either template.
