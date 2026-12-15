# VFO Certified Nominations tables

> The More ▾ → VFO Certified Nominations tab ([flows/vfo-certified.md](../flows/vfo-certified.md)). Migrations `20261215220000_vfo_certified_nominations.sql` (both tables, their deny-all policies, the five `VFOCERT_*` notification rules) and `20261215230000_vfo_certified_vote_email.sql` (the `VFOCERT_vote_request` email template), in the edge repo. Both tables are RLS deny-all; only `vfo-admin-api` (service role, `actions/vfo-certified/`) reads and writes them. *(v: 2026-12-15)*

## `vfo_certified_nominations`

One row per nomination.

| Column | Notes |
|---|---|
| `id` | bigint identity |
| `created_at`, `created_by_email`, `created_by_name` | who started it, from the session |
| `member_number` | not null, fk → `members.member_number` |
| `member_name`, `member_email` | copied in at submit; later changes to the member don't touch them |
| `member_category` | `advisor` / `accountant` |
| `msm_name` | not null; the API takes only `CERT_MSM_NAMES` (`constants/vfo-certified.ts`) |
| `nomination_date`, `growth_plan_date` | date, not null |
| `gp_rating_at_creation`, `gp_rating_at_nomination` | numeric(5,2), 0 to 100 (check) |
| `relationship_meetings_completed` | boolean, not null |
| `strikes` | `0` / `1` / `2+` |
| `strikes_reason` | required when `strikes = '2+'` (`vfo_cert_strikes_reason_when_2plus`) |
| `gp_top_achievements`, `supporting_notes` | text, not null (the API caps each at 4000) |
| `status` | `awaiting_jena` (default) / `awaiting_votes` / `approved` / `not_approved` |
| `jena_decision`, `jena_decision_at`, `jena_decision_by`, `jena_note` | the reviewer's `approved` / `denied`, when, their name, the optional note |
| `vote_emails_sent_at` | set when every vote email went out on approval; empty if any failed or there was no template |
| `outcome_at` | when it closed: on a deny, or after the second vote |

Indexes: `vfo_cert_one_open_per_member` (unique on `member_number` where `status` is `awaiting_jena` or `awaiting_votes`), `vfo_cert_nominations_created_idx` (`created_at desc`).

## `vfo_certified_nomination_votes`

One row per voter per nomination, made when the reviewer approves (if making them fails, the approval is rolled back to `awaiting_jena`).

| Column | Notes |
|---|---|
| `id` | bigint identity |
| `nomination_id` | not null, fk → `vfo_certified_nominations.id` |
| `voter_email`, `voter_name` | from `certVoters()` at approval |
| `vote` | `yes` / `no`; null = not voted yet. Written once (`.is('vote', null)`) |
| `voted_at`, `voted_via` | when, and `portal` / `email`; all three are set together or none (`vfo_cert_vote_complete`) |
| `token_hash` | SHA-256 (hex) of the emailed link's token; the token itself is never stored. Unique (`vfo_cert_votes_token_hash_idx`) |
| `token_expires_at` | 30 days after approval |
| `created_at` | |

Unique on `(nomination_id, voter_email)`. `vfo_certified_load` returns votes only to superadmins, and to a voter once both have voted; it never returns `token_hash`.
