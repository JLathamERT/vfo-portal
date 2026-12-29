# Tables

Public-schema tables in Supabase project `ejpsprsmhpufwogbmxjv` (VFO Showroom), indexed by group below. **The "52" this line used to assert is stale and was not re-counted at the 2026-07-31 audit** — many sessions have added tables since (most recently `member_connections`); **verify the real count with MCP `list_tables`, never from this line.**

Read-only schema mapping — column lists, types, defaults, FKs, and which actions/files touch each table. No commentary about whether the design is "good," only about what exists.

## Index

| Doc | Tables | One-liner |
|---|---|---|
| [auth.md](auth.md) | `admin_sessions`, `allowed_admins`, `member_logins`, `client_logins`, `specialist_logins`, `login_attempts`, `public_rate_hits` | Session tokens + login credentials for all four portals + the login brute-force throttle ledger + the public-action rate-limit log |
| [members.md](members.md) | `members`, `member_connections`, `member_plugin_settings`, `member_type_history`, `member_contacts`, `member_exclusions`, `member_introduction_payments`, `member_statement_sends` (2026-12-07), `corporate_member_access` (2026-12-15) | The advisor/accountant member roster + the mutual member-connection pairs (2026-07-31) + per-member website widget config |
| [clients.md](clients.md) | `clients`, `client_contacts`, `client_notes`, `client_enrollments`, `client_member_connections`, `member_auto_mirrors`, `client_progress`, `client_priority_tracks`, `priority_progress` | The advisor's clients (downstream of members) + Client Mirroring + program/priority progress |
| [ciq.md](ciq.md) | `client_ciqs`, `ciq_answers`, `ciq_priorities`, `ciq_priority_snapshots`, `ciq_assignments`, `member_portal_billing`, `ciq_licence_subscriptions` | Client Intake Questionnaire data + ranked priority decisions + snapshots; the $25/month CIQ licence's billing customer + per-client subscriptions (L4, 2026-10-16) |
| [tax.md](tax.md) | `client_tax_plans`, `client_tax_progress`, `client_tax_specialists`, `client_tax_fee_amendments`, `tax_intake_requests`, `tax_diagnostics`, `client_portal_licenses`, `client_intro_requests`, `tax_client_questions`, `decision_codes` | Tax engagement plan + per-specialist progress + the member-run intake + the public Tax Diagnostic queue + the client portal licence record and introduction requests + the post-review Questions for the client |
| [tax.md](tax.md) — SDP ATSG section | `sdp_atsg_cases`, `sdp_atsg_payments`, `sdp_atsg_strategies` | SDP - Advanced Tax Strategy Governance (2026-11-17): SDP's own clients, their payments and the Strategy Impact Fee names, kept apart from ours ([flows/sdp-atsg.md](../flows/sdp-atsg.md)) |
| [programs.md](programs.md) | `programs`, `program_client_phases`, `program_client_tasks`, `program_training_phases`, `program_training_tasks`, `member_program_enabled`, `member_program_notes`, `member_enrollments`, `member_training_progress`, `training_tracker_entries`, `training_roleplays`, `training_roleplay_attempts`, `member_meetings`, `portal_feature_flags` | Program template (phases/tasks) + per-enrollment progress (incl. the 90 Day Plan tracker and Proactive Facilitator Roleplay step tables, 2026-07-21 / 2026-10-02) + the portal feature-flag release switches (2026-09-18; flipped from the superadmin Feature Switches tab since 2026-09-28) |
| [specialists.md](specialists.md) | `experts`, `vfo_ecosystem_assignments`, `specialist_onboarding`, `specialist_onboarding_meetings`, `specialist_onboarding_progress`, `specialist_onboarding_votes`, `specialist_bg_requests` | Specialist roster, ecosystem tags, onboarding workflow, admin-sent background-check payment requests |
| [coaching.md](coaching.md) | `coaching_meetings`, `coaching_renewals` | Member-coaching meetings and renewal log |
| [marketplace-gc.md](marketplace-gc.md) | `gc_balances`, `gc_redemptions`, `gc_services`, `gc_transactions` | "Gift credit" marketplace — credits balance, services catalog, ledger |
| [pipeline.md](pipeline.md) | `pipelines`, `pipeline_map1`, `advisor_onboarding` / `accountant_onboarding` (the 2026-09-04 meeting + deposit + balance column families only), `onboarding_phase_notes` (the onboarding trackers' phase Notes, 2026-11-28), `pipeline_sandbox_config`, `card_update_tokens`, `manual_connect_payments`, `vault_upload_tokens` | The automation pipeline registry + the **central MAP1 row** (`pipeline_map1`) driving the contract/payment chain + the Phase D admin card-update token + (2026-10-05) the Accounting manual Stripe Connect payment log + (2026-07-30) the durable vault "Request documentation" upload token (and, since 2026-10-01, each vault's permanent drop link). **NOTE:** `advisor_onboarding` / `accountant_onboarding` have **no column-by-column table doc** — despite the long-standing claim on this line, `pipeline.md` never documented them. Their columns are described per-handler in [../architecture/05-api-action-catalog.md](../architecture/05-api-action-catalog.md) (the Advisor / Accountant onboarding sections) and in the gotcha registry. Newest advisor columns: `implementation_value_vfo_ft` / `implementation_value_pft` / `implementation_value_at` (migration `20260730100000`, gotcha #307), and — on **both** tables — `status` (`'active'` \| `'stopped'`, NOT NULL DEFAULT `'active'`; migration `20260826181000_advisor_accountant_onboarding_status.sql`, see [../flows/partnership-fast-track.md](../flows/partnership-fast-track.md)). |
| [documents.md](documents.md) | `agreement_templates`, `email_templates`, `document_numbers`, `client_email_resends`, `client_email_reasons`, `client_announcement_sends`, `portal_emails`, `portal_email_people`, `portal_email_sync` | BoldSign agreement templates, automation email copy, sequential invoice/receipt numbers, the Re-send email record and its saved reasons, the Client Announcements send record, the saved copy of every email sent (Email history) |
| [notifications.md](notifications.md) | `notifications` | In-portal notification feed |
| [events.md](events.md) | `events`, `event_tickets`, `event_orders`, `event_attendees`, `event_refunds` | Event tickets and free registrations (2026-11-25) |
| [portal-backlog.md](portal-backlog.md) | `portal_requests`, `portal_request_events` | The admin Portal Backlog (2026-11-17): portal update requests and superadmin tasks, their review, board column and history |
| [meetings.md](meetings.md) | `scheduled_meetings`, `scheduled_meeting_people`, `scheduled_meeting_times`, `scheduled_meeting_answers`, `calendar_connections`, `calendar_connect_states` | Meeting scheduling (2026-12-17): the meeting, who is asked, the times, the answers, connected Google calendars |
| [time-off.md](time-off.md) | `time_off_years`, `time_off_holidays`, `time_off_allowances`, `time_off_requests`, `time_off_days` + the `time_off_*` functions | Team Time Off (2026-12-28): open years, company holidays, each person's hours per year, requests and their days |
| [vfo-certified.md](vfo-certified.md) | `vfo_certified_nominations`, `vfo_certified_nomination_votes` | VFO Certified Nominations (2026-12-15): the nomination form, the reviewer's decision, and each executive's private vote with its hashed email-link token |
| [faq.md](faq.md) | `faq_items` | Member Help button content — question + answer / Wistia video, admin-ordered (2026-09-14) |
| [membership-fees.md](membership-fees.md) | `member_payment_plans`, `member_payment_schedule`, `membership_renewal_meetings`, `member_payment_plan_pauses`, `money_mapping_ledger` | Member membership plans + their payment rows, renewal meetings, pauses, and the Money Mapping balance ledger + `money_mapping_apply_to_row` (2026-10-30) |

## Conventions used in column tables

- `pk` — primary key
- `fk → table.col` — foreign key (delete rule shown when not the default)
- `not null` — explicit `NOT NULL`; columns marked nullable have no `not null` annotation
- `default ...` — column default
- "Status field" — value drives state-machine transitions in the application
- "Automation field" — read or written by an `automation_*` action

## CHECK constraints (whole DB)

Six non-null CHECK constraints exist (the first three verified against `pg_catalog`; the next two added by migration `20260730120000_vault_request_docs.sql` and the last by `20260731130000_member_connections.sql`, neither re-verified against the catalog at their audits):

- `ciq_priorities.decision IN ('drop', 'park', 'prioritize')`
- `client_ciqs.status IN ('draft', 'completed')`
- `card_update_tokens.person_type IN ('client', 'member', 'specialist')` (Phase D)
- `vault_upload_tokens.entity_type IN ('client', 'member', 'specialist', 'tax_planner')` (2026-07-30; `tax_planner` added by `20261001130000_vault_drop_links.sql` — **widen this together with `resolveVaultPerson` and `VAULT_REQUEST_BUCKETS`**, gotcha #310)
- `vault_upload_tokens.section IN ('sensitive', 'general', 'any')` (2026-07-30; `'any'` = the per-vault permanent drop link, added by `20261001130000_vault_drop_links.sql` — the ERT/VFOS third vault section is deliberately not addressable, #204)
- `member_connections.member_a < member_b` (`member_connections_ordered`, 2026-07-31 — the canonical-pair guarantee; **every writer must sort the two member numbers first**, #312)

Every other status/decision column is **convention-only** — values like `'Yes'/'No'`, `'pending'/'live'/'paid'`, etc. are not constrained at the DB level; the admin-api enforces them.

## FK delete-rule summary

- Most FKs are `ON DELETE CASCADE` from a parent (client/member/onboarding/ciq/enrollment) — deleting a parent removes all dependent rows.
- `clients.enrollment_id → member_enrollments.id` is `SET NULL`.
- `client_tax_progress.tax_specialist_id` is `SET NULL`.
- `members.connected_member_number → members.member_number` is `SET NULL` (legacy corporate-parent pointer since 2026-07-31, #312).
- `members.introduced_by_member_number → members.member_number` is `SET NULL` (2026-07-31) — deleting an introducer un-introduces their members rather than deleting them.
- `member_connections.member_a` / `member_b → members.member_number` are both `ON DELETE CASCADE` (2026-07-31) — deleting a member drops every pair naming them, on either side.
- `client_progress.task_id`, `client_tax_progress.task_id`, `priority_progress.task_id`, `member_training_progress.task_id`, `program_*_tasks.phase_id`, `program_*_phases.program_id`, `member_enrollments.program_id`, `member_program_enabled.program_id`, `gc_redemptions.service_id` are all `NO ACTION` (deleting a parent task/phase/program/service errors).
- `pipeline_map1.client_id → clients.id` is `NO ACTION` — deleting a client will fail if a pipeline row exists, or orphan it. **Worth verifying behavior in practice.**
- `notifications.client_id → clients.id` is `NO ACTION`.

## RLS / access posture (2026-06-18 security remediation)

All application data is reached through `vfo-admin-api` with the service-role key (which bypasses RLS); auth is enforced application-side. The intended baseline is therefore **RLS-on, no public policies (service-role only)** on every table. This session closed the gaps where that wasn't true:

- **RLS enabled (C1)** on `card_update_tokens`, `document_numbers`, `member_number_baselines`, and `pft_engagement` — they had been reachable by the public anon key via PostgREST.
- **Over-permissive policies replaced with deny-all (C1)** on `pipeline_map1`, `email_templates`, `pipelines`, and `pipeline_sandbox_config` — their `{public} USING(true)` "Allow all for authenticated" policies became `"Deny all access" USING(false)`, matching the service-role-only pattern.
- `login_attempts` (new — see [auth.md](auth.md)) ships RLS-on / deny-all from creation.
- `portal_feature_flags` (2026-09-18 — see [programs.md](programs.md)) ships RLS-on / deny-all in its own migration; advisor GREEN at the strong check, anon `*/0`.
- `training_roleplays` + `training_roleplay_attempts` (2026-10-02 — see [programs.md](programs.md)) ship RLS-on / deny-all in the same migration that creates them (`20261002150000`); advisor GREEN at the strong check, anon `*/0`.
- `manual_connect_payments` (2026-10-05 — see [pipeline.md](pipeline.md)) ships RLS-on / deny-all in the same migration that creates it (`20261005120000`).
- `onboarding_phase_notes` (2026-11-28 — see [pipeline.md](pipeline.md)) ships RLS-on / deny-all in the same migration that creates it (`20261128120000`); anon `*/0` on the test site.
- **`storage.objects` (M7a):** the `"Allow public reads from headshots"` policy was dropped — the `headshots` bucket is no longer listable (public object-URL access is unchanged).
- **Functions (M7b):** `cleanup_expired_sessions()` and `trigger_cleanup_on_login()` now set `search_path=''` and have EXECUTE revoked from `public`/`anon`/`authenticated` (service_role retains it; the login-fired cleanup trigger still works).
