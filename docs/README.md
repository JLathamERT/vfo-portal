# VFO architecture documentation

Read-only architecture map of the VFO portal system. Documents what exists in the code, where, and what triggers what — with `file:line` citations to the actual source.

> This documentation describes the system as it stood when the map was generated (2026-05-07). It does not prescribe changes. Where uncertainties exist, they are flagged explicitly rather than papered over with assumptions.

## What's in this system

Two repos, one Supabase project, four external integrations, one static-hosted SPA — held together by a modular `vfo-admin-api` edge function (123-line orchestrator + ~563 handler files under `actions/`) dispatching **565 actions** (6 logins + 559 dispatched: 158 PUBLIC + 401 AUTH) *(v: 2026-10-05 — derive it, do not trust it: see the hub's DERIVE block)*. See [architecture/01-system-map.md](architecture/01-system-map.md) for the high-level picture.

The central business flow is the **MAP1 contract-and-payment chain**: PIP1 reconfirmation → PF decision → PCADMIN pricing → BoldSign agreement → CEO countersign → Stripe payment → confirmation/invoice/receipt → revenue share. State lives in a single 143-column row of `pipeline_map1`, with each handler advancing specific columns. See [flows/contract-and-payment.md](flows/contract-and-payment.md) for the end-to-end trace.

Four parallel automation chains follow the same pattern: **Tax Planning** ([flows/tax-planning.md](flows/tax-planning.md) — on `client_tax_plans`), **Advisor Onboarding** ([flows/advisor-accountant-onboarding.md](flows/advisor-accountant-onboarding.md) — on `advisor_onboarding`; `ADVISOR_ONBOARDING_RESUMPTION.md` at the edge repo root is the older build log), **Accountant Onboarding** (`ACCOUNTANT_ONBOARDING_RESUMPTION.md` at repo root — on `accountant_onboarding`; mirrors advisor with a new Partnership? step gating pricing $4,000/$2,000 + dual agreement_templates rows; **since 2026-08-12 / v730 it also mirrors advisor on `revenue_decision`, writing `'Money Mapping'` rather than omitting the field** — gotcha #375) — same file, the two pipelines being file-for-file clones, and **PIP Meetings** ([flows/pip-meetings.md](flows/pip-meetings.md) — on `client_priority_tracks` rows with `track_type='pip'`; mirrors MAP1 payment + invoice/receipt + revshare but without BoldSign + with 1-time payment only).

## Doc tree

```
docs/
├── README.md                         (this file — start here)
├── TEAM_RULES.md                     (every standing rule for everyone + the TEAM table — read in FULL at session start, before the hub)
├── ACCESS.md                         (where every login, password and key lives — never a value)
├── SESSION_REFERENCE.md              (the LEAN live-state hub, capped at 50 KB — read in full at session start; owed work is in GitHub Issues, TEAM_RULES §6)
├── prompts/                          (SESSION_STARTER / SESSION_HANDOFF / SESSION_WRAPUP — run by /start, /handoff, /wrapup)
├── GOTCHAS-curated-full.md          (the full wording of the hub's curated gotchas)
├── CHANGELOG.md                      (archived session-by-session history — newest-first; read on demand)
├── GOTCHAS.md                        (full numbered gotcha registry, #1 upward — read on demand; append-only, never renumbered, so the top number moves every session — #487 as of 2026-09-11)
├── NOTIFICATION_AUDIT.md             (every bell notification: who/type/timing, editable in Automation → Notification Editor; + gap analysis)
├── glossary.md                       (MAP1, PIP, PCADMIN, MSM, CIQ, etc.)
├── GROWTH_PLAN_HANDOFF.md            (Advisor Growth Plan — full feature build state; Phases 1–8 + custom priorities/sub-tasks)
├── SPECIALIST_DOC_SHARING_HANDOFF.md (spec-only — future per-document client→specialist sharing feature; not built)
│
├── architecture/                     (the "where" layer — files, routes, dispatchers)
│   ├── 01-system-map.md              (top-level diagram)
│   ├── 02-frontend-shell.md          (routes + AdminPortal/MemberPortal/ClientDetail)
│   ├── 03-edge-functions.md          (vfo-admin-api + boldsign-webhook structure)
│   ├── 04-auth-and-sessions.md       (token model, session storage, role gates)
│   ├── 05-api-action-catalog.md      (every dispatched action, concise table format)
│   └── 06-orchestration-files.md     (file ranking by feature ownership)
│
├── tables/                           (the "noun" layer — 87 public-schema tables as of 2026-08-14; derive with MCP list_tables, never from this line)
│   ├── README.md                     (table index by group)
│   ├── auth.md                       (admin_sessions, allowed_admins, member_logins)
│   ├── pipeline.md                   (pipeline_map1 — 143 columns)
│   ├── membership-fees.md            (member_payment_plans/schedule/pauses + renewal meetings + money_mapping_ledger)
│   ├── members.md                    (members + plugin settings + history + member_contacts)
│   ├── clients.md                    (clients + contacts + notes + progress)
│   ├── ciq.md                        (client_ciqs + answers + priorities + snapshots)
│   ├── tax.md                        (client_tax_* + tax_planners / groups / logins + tax_intake_requests)
│   ├── programs.md                   (programs + phases + tasks + enrollments + portal_feature_flags)
│   ├── specialists.md                (experts + onboarding workflow)
│   ├── coaching.md                   (coaching meetings + renewals)
│   ├── events.md                     (events, event_*)
│   ├── marketplace-gc.md             (gc_*)
│   ├── faq.md                        (faq_items — member Help button content)
│   ├── documents.md                  (agreement_templates + email_templates + document_numbers)
│   ├── growth.md                     (growth_plan_scores/actions/partnerships/history — Advisor Growth Plan)
│   └── notifications.md
│
├── flows/                            (the "verb" layer — end-to-end business processes)
│   ├── README.md                     (flow index + global open questions)
│   ├── contract-and-payment.md       (the master MAP1 flow — all 13 steps)
│   ├── tax-planning.md               (the Tax Planning flow within Holistic Planning — parallel to MAP1)
│   ├── tax-fee-process.md            (the tax fee/pricing flow — one total in, derived amounts, the 3-payment split, the amend steps)
│   ├── tax-intake.md                 (the member-run tax intake — Tax Planning Form, $500 card-or-ACH deposit on /tax-deposit-pay / waiver, routes A / B / Holistic, deposit docs, $250 team share, linked refund)
│   ├── tax-diagnostic.md             (the public no-login VFO Tax Diagnostic + its admin confirm queue)
│   ├── sdp-atsg.md                   (SDP - Advanced Tax Strategy Governance — SDP's own clients, agreement, retainer + Strategy Impact Fees, the sweep, kept apart from ours)
│   ├── client-portal.md              (portal licensing L2 — member Send portal access, client Request an introduction, the Basic portal gate)
│   ├── boldsign-webhook.md           (sign events → pipeline updates → chains)
│   ├── stripe-webhook.md             (payment events → pipeline updates → chains)
│   ├── ciq.md                        (intake questionnaire workflow)
│   ├── specialist-onboarding.md      (multi-stage vetting workflow)
│   ├── specialist-license-continuation.md (existing specialist → portal $99/mo ACH licence)
│   ├── specialist-bg-requests.md     (admin-sent one-time background-check payment links)
│   ├── inter-company-transfers.md    (VFOS IAG Inter-Company Transfer, the signed link to IAG's portal)
│   ├── msm-tracking.md               (32-action MSM subsystem map)
│   ├── coaching-renewals.md          (coaching meeting + renewal log)
│   ├── gift-credits.md               (GC marketplace buy/redeem)
│   ├── member-help-faq.md            (member Help button + FAQ Editor tab)
│   ├── pip-meetings.md               (PIP Meetings purchase + payment + invoice/receipt + revshare + unlock)
│   ├── partnership-fast-track.md     (PFT accountant engagement track + meeting emails + discovery form + onboarding handoff)
│   ├── advisor-accountant-onboarding.md (Stage 1 cascade + preliminary-meeting reminder ladder + Membership Deposit + balance charge)
│   ├── membership-fees.md            (member annual/monthly membership fee billing + renewal / pause / cancel)
│   ├── money-mapping.md              (Money Mapping balances: earned legs → ledger → paying membership → VFO Services → ERT, 2026-10-30)
│   ├── feature-switches.md           (every portal_feature_flags key, what it gates, how it is flipped)
│   ├── payment-method-change.md      (Phase D admin-initiated card/bank change — the only mode:'setup' flow)
│   ├── notifications.md              (in-portal bell feed)
│   └── additional-contacts.md        (per-client email Cc + greeting — replaces the old per-form extra_cc)
│
├── operations/                       (runbooks)
│   └── test-client-reset.md          (which tables to wipe per pipeline to re-run a test client)
│
└── integrations/                     (the "external" layer — APIs and secrets)
    ├── stripe.md                     (Customer/Checkout/PaymentIntent/Transfer/webhook)
    ├── boldsign.md                   (document/send + getEmbeddedSignLink + webhook)
    ├── gmail.md                      (drafts API + token-refresh pattern)
    ├── google-sheets.md              (HISTORICAL — Revenue-Master read removed 2026-07-01, gotcha #164; no code reads Sheets now)
    ├── google-drive.md               (per-client folder PDF uploads)
    ├── supabase.md                   (project, RLS, storage buckets, migrations)
    ├── sentry.md                     (frontend error monitoring; DSN hardcoded, not a secret)
    └── env-vars.md                   (complete env-var inventory + action matrix)
```

## How to navigate

### "I want to understand X"

| If you want... | Start with |
|---|---|
| The 30-second pitch of the system | [architecture/01-system-map.md](architecture/01-system-map.md) |
| What the React app looks like | [architecture/02-frontend-shell.md](architecture/02-frontend-shell.md) |
| What every action does | [architecture/05-api-action-catalog.md](architecture/05-api-action-catalog.md) |
| The MAP1 contract flow specifically | [flows/contract-and-payment.md](flows/contract-and-payment.md) |
| What a column in `pipeline_map1` means | [tables/pipeline.md](tables/pipeline.md) |
| What env vars need to be set | [integrations/env-vars.md](integrations/env-vars.md) |
| How auth works | [architecture/04-auth-and-sessions.md](architecture/04-auth-and-sessions.md) |
| Definitions of MAP1, PIP, MSM, etc. | [glossary.md](glossary.md) |

### "I want to trace through a specific scenario"

| Scenario | Read in this order |
|---|---|
| Client signs an agreement | [flows/contract-and-payment.md](flows/contract-and-payment.md) (Steps 4-7) → [flows/boldsign-webhook.md](flows/boldsign-webhook.md) → [integrations/boldsign.md](integrations/boldsign.md) |
| Client pays first quarterly payment | [flows/contract-and-payment.md](flows/contract-and-payment.md) (Steps 9-12) → [flows/stripe-webhook.md](flows/stripe-webhook.md) → [integrations/stripe.md](integrations/stripe.md) |
| Admin changes a client/member/specialist's card or bank on file | [flows/payment-method-change.md](flows/payment-method-change.md) → [integrations/stripe.md](integrations/stripe.md) |
| Member buys credits | [flows/gift-credits.md](flows/gift-credits.md) → [flows/stripe-webhook.md](flows/stripe-webhook.md#sub-branch-a1--gc-credit-purchase) |
| A Money Mapping member's balance — what they earned, an admin adjustment, paying their membership from it, the move to ERT | [flows/money-mapping.md](flows/money-mapping.md) → [flows/membership-fees.md](flows/membership-fees.md) → [tables/membership-fees.md](tables/membership-fees.md) |
| Admin logs in | [architecture/04-auth-and-sessions.md](architecture/04-auth-and-sessions.md) |
| Member fills out a CIQ | [flows/ciq.md](flows/ciq.md) → [tables/ciq.md](tables/ciq.md) |
| Member clicks the Help (?) button / admin edits the FAQs | [flows/member-help-faq.md](flows/member-help-faq.md) → [tables/faq.md](tables/faq.md) |
| A member starts a tax client from the portal (the Tax Planning Form + $500 deposit) | [flows/tax-intake.md](flows/tax-intake.md) → [tables/tax.md](tables/tax.md#tax_intake_requests-added-2026-09-17) → [integrations/stripe.md](integrations/stripe.md#checkout-session-shape--tax-intake-deposit-2026-09-17) |
| Someone fills in the public VFO Tax Diagnostic / the team confirms it | [flows/tax-diagnostic.md](flows/tax-diagnostic.md) → [flows/tax-intake.md](flows/tax-intake.md#the-choice-page--tax-deposit-pay-2026-09-23) → [tables/tax.md](tables/tax.md) |
| A member runs a tax case themselves (the DIRECT route: the member is the PF, the `tax_direct_*` twins, the member bell) | [plans/direct-tax-planning/README.md](plans/direct-tax-planning/README.md) (decisions 26–29) → [flows/tax-intake.md](flows/tax-intake.md#feature-flag-and-the-direct-choice-unit-2-2026-09-18) → [flows/tax-planning.md](flows/tax-planning.md) → [flows/notifications.md](flows/notifications.md#direct-tax-plans-the-pf-is-the-member-2026-09-21-unit-2-phase-5e) → [architecture/05-api-action-catalog.md](architecture/05-api-action-catalog.md) (the DIRECT member twins table) |
| A member runs Holistic Planning with their own client (started 2026-12-21, in build): decisions, agreement and email wording, the $300 Holistic licence | [plans/member-run-holistic/README.md](plans/member-run-holistic/README.md) |
| Client portal LICENCES — the $300 tax / Holistic licence, the $25/month CIQ licence, Basic vs Premium client portal, introductions, mirrored clients, VFO-A / FC portals, suspension (every unit dark behind its own Feature Switch) | [plans/portal-licensing/README.md](plans/portal-licensing/README.md) → the tax licence's detail in [plans/direct-tax-planning/README.md](plans/direct-tax-planning/README.md) §9 → the switches in [flows/tax-planning.md](flows/tax-planning.md#feature-switches-2026-09-28) |
| A member sends a client portal access, a client asks for an introduction to a specialist, or a Basic client is kept to the Showroom (portal licensing L2, `client_basic_portal`) | [flows/client-portal.md](flows/client-portal.md) → [tables/tax.md](tables/tax.md) (`client_portal_licenses` basic row, `client_intro_requests`) → plan [plans/portal-licensing/README.md](plans/portal-licensing/README.md) §3 L2 |
| A plan replaces the TPOM with a customized video (the **Rapid Route**: q38, the route bar, the Rapid email, the client's questions, the auto-sent agreement) | [flows/tax-planning.md](flows/tax-planning.md#rapid-route--the-tpom-replaced-by-a-customized-video-2026-09-25) → [tables/tax.md](tables/tax.md) (*Rapid Route* columns) → [architecture/07-server-chains.md](architecture/07-server-chains.md) (the public → service-role-only chain) |
| A tax client gets a client portal licence (the $300 "VFO Portal" disbursement, the automatic login + its email, the client Home screen, revoke on refund) or the tax reminder chases fire | [flows/tax-planning.md](flows/tax-planning.md#client-portal-licence-direct-unit-4--portal-licensing-l1-2026-09-28) → [tables/tax.md](tables/tax.md) (`client_portal_licenses`) → plan [plans/portal-licensing/README.md](plans/portal-licensing/README.md) |
| The team asks a tax client something AFTER the tax planner review (the locked *Additional information required* step, the *Questions for the client* card, the `/tax-question` link, its bells and one reminder) | [flows/tax-planning.md](flows/tax-planning.md#questions-for-the-client-2026-10-15) → [tables/tax.md](tables/tax.md#tax_client_questions-questions-for-the-client-2026-10-15) → [architecture/05-api-action-catalog.md](architecture/05-api-action-catalog.md) |
| A member-facing feature is released or held back (feature flags; the superadmin **Feature Switches** tab; the pre-benefits agreement / TPOM benefits slide) | [flows/tax-planning.md](flows/tax-planning.md#feature-switches-2026-09-28) → [tables/programs.md](tables/programs.md#portal_feature_flags-new-2026-09-18-migration-20260918200000_portal_feature_flagssql-deny-all-rls-from-creation) → [flows/tax-intake.md](flows/tax-intake.md#feature-flag-and-the-direct-choice-unit-2-2026-09-18) |
| A second person on the client's side gets Cc'd (or named in the greeting) | [flows/additional-contacts.md](flows/additional-contacts.md) → [integrations/gmail.md](integrations/gmail.md) → [tables/clients.md](tables/clients.md) |
| Admin reviews the pipeline state | [architecture/02-frontend-shell.md](architecture/02-frontend-shell.md#what-automationpanel-shows) → [tables/pipeline.md](tables/pipeline.md) |

### "I want to find a specific file"

The biggest files in the codebase are catalogued in [architecture/06-orchestration-files.md](architecture/06-orchestration-files.md), tier-ranked by feature surface.

## Open questions (cross-cutting)

These items are flagged across multiple docs and remain unresolved without external confirmation:

1. **BoldSign webhook URL** — both standalone and embedded handlers exist; only the standalone chains downstream. Live URL must be confirmed in BoldSign's account settings. See [flows/boldsign-webhook.md](flows/boldsign-webhook.md).
2. **Stripe quarterly payments 2-4** — no observed code path creates them with `metadata.payment_number`. May be manual / external / unimplemented. See [flows/stripe-webhook.md](flows/stripe-webhook.md#sub-branch-b1--quarterly-subsequent-payment).
3. ~~Reminder followup columns~~ — **RESOLVED 2026-05-21.** The reminder ladder is now implemented for the three MAP 1 stalls (as of 2026-08-14 its tiers count **2 / 4 BUSINESS days**, not the calendar 48h/96h it launched with — #396; the anchor below keeps its original slug); the legacy unimplemented columns were dropped and replaced with active `*_email_sent_at` / `*_reminder_sent_at` / `*_pf_notified_at` timestamptz columns driven by `automation_CONTRACT_revshare_sweep`. See [flows/contract-and-payment.md](flows/contract-and-payment.md#reminder-ladder-48h-client-reminder--96h-pf-notification).
4. **`gc_create_checkout` admin-only gate** — gated by `ADMIN_ONLY_ACTIONS` but invoked from a member-mounted React component. Members would currently get HTTP 403. See [flows/gift-credits.md](flows/gift-credits.md#auth).
5. ~~Gmail OAuth account identity~~ — **RESOLVED 2026-10-31 (Jake):** live's drafts land in `aipc@vfo-services.com`. Staging has its own account, `staging@vfo-services.com` ([integrations/gmail.md](integrations/gmail.md)).
6. **`boldsign_template_id` column** — read but never used in the BoldSign API request. Vestigial?
7. **`stripe_test_mode` column** — exists on `pipeline_sandbox_config` but no code reads it.

## Verification

This doc map can be audited against the source:

- Every `file:line` citation should resolve to the claimed handler — try opening any link.
- The action catalog count (**544** in [05-api-action-catalog.md](architecture/05-api-action-catalog.md), *v: 2026-09-25*) is the sum of the **6** logins in `index.ts` + the **538** dispatch entries (`(c) =>`) in `router/dispatch.ts`. **Derive it rather than trusting it** — the anchored greps live in the hub's DERIVE block (#402).
- The table inventory in [tables/README.md](tables/README.md) is a grouped index, **not a count** — `SELECT count(*) FROM information_schema.tables WHERE table_schema='public'` returns **87** as of 2026-08-14, and several of those have no per-column doc (notably `advisor_onboarding` / `accountant_onboarding`). Always derive; a hard number on this page will be wrong within a week.
- The 15-migration list in [integrations/supabase.md](integrations/supabase.md) is a **2026-05-05 snapshot and is long out of date** — `vfo-edge-functions/supabase/migrations/` now holds **114** git-tracked migration files (2026-08-14). Every migration applied live via MCP must also be committed there (#196).
- Pick any flow doc and trace a "Trigger → Step-by-step → Tables touched → Chains" sequence; every code reference should resolve.

## What this doc explicitly does NOT cover

- **Recommendations** — this is a description of what exists, not what should exist.
- **RLS policy correctness** — `get_advisors` was not run; out of scope.
- **Data inspection** — only structural data was queried (table list, column metadata, the 1-row `pipelines` registry).
- **Remote-system configuration** — BoldSign / Stripe / Gmail OAuth client setup is external to the repos and was not inspected.
- **The biggest React components in detail** — files like [MemberCIQ.jsx](src/components/shared/MemberCIQ.jsx) (111KB), [MSMTracking.jsx](src/components/admin/MSMTracking.jsx) (90KB) were grepped for `callApi` calls but not read in full. Their UI logic is summarized rather than transcribed.

## Source-of-truth notes

When this map and the code disagree, **the code wins**. Memory of past states (e.g., a comment in this doc tree mentioning a column name) becomes stale the moment a handler is rewritten. To verify any claim:
- Open the `file:line` citation
- Run the SQL counterpart against Supabase
- Read the actual handler

Project ID: `ejpsprsmhpufwogbmxjv`. Postgres 17. Edge functions: `vfo-admin-api`, `boldsign-webhook` (current live versions in Supabase Dashboard → Edge Functions). Originally drafted 2026-05-07; updated per feature as the system evolves.
