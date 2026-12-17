# Meeting scheduling tables

> More ▾ → Meetings ([flows/meetings.md](../flows/meetings.md)). Migrations `20261216100000_meeting_scheduling.sql` (the six tables, the switch), `20261216101000` (emails, two bells), `20261216103000` (`allowed_admins.zoom_email`), `20261216104000` (reminder columns, two emails, two rules), `20261216105000` (the scheduled job), `20261216106000` (the calendar-connected email), in the edge repo. All RLS deny-all; only `vfo-admin-api` (`actions/meetings/`) reads and writes them. All are on `STAGING_WIPE_TABLES`. *(v: 2026-12-17)*

## `scheduled_meetings`

One row per meeting.

| Column | Notes |
|---|---|
| `title`, `minutes`, `timezone` | 15 to 480 minutes; the zone the organizer chose, used for days and for *Move the meeting* |
| `organiser_email`, `organiser_name`, `organiser_attends` | who set it up. `organiser_attends` false = no row in `scheduled_meeting_people`, never invited |
| `status` | `collecting` / `client` / `needs_times` / `booking` / `booked` / `cancelled` (check constraint). `booking` older than 2 minutes = a request that died; booking by hand may take it over |
| `round` | goes up each time new times are offered; answers count for their own round only |
| `min_days` | how many different days each person has to offer (1 to 20, default 3) |
| `start_at`, `booked_at`, `booked_by_name` | set when booked; *Move the meeting* changes `start_at` and `booked_by_name` |
| `google_event_id` | `vfomtg<id>a<round>`, the same on a retry, so there is never a second event |
| `zoom_account`, `zoom_meeting_id`, `join_link` | the Zoom meeting. A booked row with no `join_link` = Zoom failed |
| `client_asked_at`, `cancelled_at`, `cancelled_by_name`, `last_error` | `last_error` is what the organizer is shown |

## `scheduled_meeting_people`

One row per person; `kind` `admin` / `member` / `client` / `planner` / `specialist` / `other`, `ref_id` their record (no foreign key).

| Column | Notes |
|---|---|
| `step` | 1 = asked first, 2 = a client, asked last |
| `token` | the emailed page's whole credential. Never sent to the admin page |
| `optional`, `is_organiser` | an optional person is invited, never asked |
| `asked_at`, `answered_at`, `answered_round` | answered = `answered_round` equals the meeting's `round` |
| `none_suit`, `note` | they said none work, and what they wrote |
| `from_calendar` | their answer was read from a connected calendar |
| `asked_again` | asked the second time, once a round |
| `reminders_sent`, `reminded_at`, `no_answer_bell_at` | reset by every new ask, not by *Send again* |

## `scheduled_meeting_times` and `scheduled_meeting_answers`

A time row is one possible start, every quarter hour (`unique (meeting_id, round, start_at)`); `for_client` = one of the few the client was given. Weeks of them pass the 1,000 rows one read returns, so `loadBundle` reads in pages. An answer row is a person and a time: `ok` true = suits them, false = turned down, **null = asked again and not answered yet**; no row = never asked.

## `calendar_connections` and `calendar_connect_states`

`calendar_connections`: one per lower-case portal `email`. `account_email` is the Google account, `token_sealed` the sign-in, encrypted with a key derived from `CALENDAR_GOOGLE_CLIENT_SECRET` (change that secret and everyone has to connect again). `hours_from` / `hours_to` / `timezone` = when they take meetings. `status` `broken` = Google ended the sign-in. `calendar_connect_states`: a one-time row while someone is on Google's page, used once, gone in 20 minutes.

## `allowed_admins.zoom_email`

The email an admin uses for Zoom when it isn't their portal one. Null = the same.
