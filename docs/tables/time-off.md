# Team Time Off tables

> The More ▾ → Time Off tab ([flows/time-off.md](../flows/time-off.md)). Migrations `20261228120000_team_time_off.sql` (the five tables, their deny-all policies, the `team_time_off` switch row Off, the five `TIMEOFF_*` notification rules) and `20261228130000_team_time_off_functions.sql` (the four functions), in the edge repo. Every table is RLS deny-all; only `vfo-admin-api` (service role, `actions/time-off/`) reads and writes them. People are keyed by lowercase email plus a copied name, with no foreign key to `allowed_admins`, so deleting a login keeps the history. *(v: 2026-12-28)*

## `time_off_years`

One row per year opened for booking. A year can't be closed.

| Column | Notes |
|---|---|
| `year` | integer primary key, 2026 to 2100 (check) |
| `opened_at`, `opened_by_email` | who opened it |

## `time_off_holidays`

| Column | Notes |
|---|---|
| `id` | bigint identity |
| `holiday_date` | date, **unique** (one holiday per date) |
| `name` | not blank |
| `created_at`, `created_by_email` | not null |

## `time_off_allowances`

A person's hours for one year. **A missing row means the defaults** (120 PTO, 40 sick, 0 carried; `constants/time-off.ts`), so a new admin needs no insert.

| Column | Notes |
|---|---|
| `id` | bigint identity |
| `year` | fk → `time_off_years`; unique with `person_email` |
| `person_email` (lowercase check), `person_name` | |
| `pto_hours`, `sick_hours`, `carried_hours` | integer ≥ 0, defaults 120 / 40 / 0 |
| `updated_at`, `updated_by_email` | |

## `time_off_requests`

| Column | Notes |
|---|---|
| `id` | bigint identity |
| `person_email`, `person_name` | whose time off |
| `kind` | `pto` / `sick` |
| `status` | `waiting` / `approved` / `declined` / `cancelled`; a confirmed sick day is `approved`. Check: `waiting` ⇔ `decided_at` null, except `cancelled` |
| `created_at`, `created_by_email`, `created_by_name` | who entered it; differs from the person when a manager added it |
| `decided_at`, `decided_by_email`, `decided_by_name` | the answer (set at once on a manager's add) |

Indexes: `(person_email, created_at desc)`, `(status)`.

## `time_off_days`

| Column | Notes |
|---|---|
| `id` | bigint identity |
| `request_id` | fk → `time_off_requests`; unique with `day` |
| `day` | date, indexed |
| `hours` | smallint 1 to 8 |
| `cancelled_at`, `cancelled_by_email`, `cancelled_by_name` | empty while the day stands; set together (check) |

## Functions

All `language plpgsql` / `sql`, security invoker, `search_path = public, pg_temp`, EXECUTE revoked from `public`, `anon`, `authenticated` and granted to `service_role` only. Each write takes `pg_advisory_xact_lock(hashtextextended('time_off:' || person_email, 0))` first and returns `{ ok, ... }` or `{ error_code, ... }`.

| Function | Does |
|---|---|
| `time_off_left(email, year, kind)` | Left for one person, year and kind. **MIRROR** of `numbersFor` in `actions/time-off/numbers.ts` |
| `time_off_request_save(...)` | A request (`waiting`) or a manager's add (`approved`, `p_manager` lifts the today rules). Checks duplicate dates, 1-8 whole hours, weekday, open year, holiday, PTO not past / sick not future, 8 hours a date, the balance per year |
| `time_off_request_decide(id, answer, ...)` | `yes` / `no` on PTO, `confirm` on sick, only from `waiting` (`answered` otherwise); Yes / Confirm re-check the balance |
| `time_off_days_cancel(id, day_ids, mode, ...)` | `self`: own request, waiting or approved PTO after today. `manager`: any approved days. No day left → `cancelled` |

## Test-site reset

`constants/staging-tables.ts`: *Reset everyone* wipes `time_off_days`, `time_off_requests`, `time_off_allowances` (in that order) and keeps `time_off_years`, `time_off_holidays`.
