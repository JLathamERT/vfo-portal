# Team Time Off (More ▾ → Time Off)

> Built 2026-12-28 by Paxton from Jake's Workbench card *Team Time Off (PTO) tab* and its spec *Spec: Team Time Off (PTO)*, with Paxton's decisions of 12/28, in the spec's five build steps. Plan of record: [plans/team-time-off/README.md](../plans/team-time-off/README.md). Tables: [tables/time-off.md](../tables/time-off.md). Actions: [architecture/05-api-action-catalog.md](../architecture/05-api-action-catalog.md) *Team Time Off*. Switch: `team_time_off` ([flows/feature-switches.md](feature-switches.md)). *(v: 2026-12-28)*

## What it is

The team's PTO and paid sick leave, kept in hours. Anyone with an admin login asks for time off or records a sick day. Jena answers. Everyone sees who is off on a shared calendar. Jena sets each year's company holidays and each person's hours in Settings.

```
Request time off ─► Waiting for Jena ─┬─ Yes ─► Approved (booked, then taken) ─► cancel future days / manager removes
                                      ├─ No ──► Declined (uses nothing)
                                      └─ person cancels every day ─► Cancelled
Record sick day ──► Waiting for Jena ─── Confirm ─► Approved ("Confirmed")      (there is no No)
Manager's Add time off ─────────────────────────► Approved at once, past dates allowed
```

## Who sees what

"Managers" = Jena (`constants/time-off.ts`, `timeOffManager()`) plus the superadmins (`constants/superadmin.ts`). Decided on the server by session email, never by a body field or a notification rule.

| | Any admin | Managers |
|---|---|---|
| My time off: request, record a sick day, cancel own | Yes | Yes |
| Calendar (the team's) | Yes | Yes |
| Team list, anyone's page, Settings | No | Yes |
| Answer a request, confirm a sick day | No | Yes, their own included |
| Add or remove time off for anyone, past days included | No | Yes |

- **The tab:** More ▾ → **Time Off**, after VFO Certified Nominations, drawn only while the switch is On. `useTimeOffStatus.js` asks `time_off_status` once when the portal opens and keeps the answer (sessionStorage `timeOffStatus1`), so the entry never blinks in. Managers get **Team · Calendar · My time off · Settings** and land on Team; everyone else **My time off · Calendar**.
- **Every action** is in `ADMIN_ONLY_ACTIONS` with no `TAB_ACTIONS` key. Each handler then runs `timeOffGate` (`actions/time-off/shared.ts`): `denyIfNotAdmin` → the switch (403 "Time Off is switched off.") → the session email → manager-only actions 403 "Only Jena and the superadmins can do this." `time_off_status` is the one action that answers while Off.
- **Jena is the approver for everyone, superadmins included.** Every request waits for her and only she gets the bell; a superadmin can answer any request, their own included, but nothing approves itself.
- **The people** are every `allowed_admins` row with role `admin` (or none). A new login shows up on the defaults with nothing to set up. A deleted login leaves the list and the team calendar; its records stay and come back with the same email.

## Hours

Hours, with days in brackets: `120 hours (15 days)`. A day is always 8 hours; days round to two decimals with no trailing zeros. A day off is 1 to 8 **whole** hours, and all of one person's waiting and approved time on one date can't pass 8. Today is the America/New_York date.

| | PTO | Paid sick leave |
|---|---|---|
| Allowance | Settings, 120 by default | Settings, 40 by default |
| Carried forward | Settings, 0 by default | does not carry forward |
| Total | allowance + carried | allowance |
| Used | approved hours dated today or earlier | approved (confirmed) hours |
| Booked | approved hours dated after today | — |
| Left | total − used − booked | total − used |

- Worked out when read, never stored (`actions/time-off/numbers.ts`), so a changed allowance or holiday shows everywhere at once. **MIRROR:** the database function `time_off_left()` does the same sum for the balance checks; change both together.
- Waiting, declined and cancelled time, a cancelled day, and a day that is now a company holiday never count. **Adding a holiday on a booked day gives those hours back; removing it takes them again.**
- Each day counts in the year of its own date: a request from 12/31 to 01/04 takes hours from both years.
- Sick time past the balance is **refused** for now (Jake's open question 1).

## Requesting, answering, cancelling

- **The form** (`TimeOffRequestForm.jsx`, one Modal for *Request time off*, *Record sick day* and a manager's *Add time off*): From and To list each weekday at 8 hours, lowered with a 1 to 8 picker; weekends and holidays are listed as skipped. It shows the hours used and what each year would have left, and says why it can't be sent. PTO dates are today or later; a sick day today or earlier; a manager's add any date. **The server re-checks everything** and never trusts the page's totals.
- **Every write is one Postgres function** that first takes an advisory lock for the person (`time_off:<email>`), so two tabs or two managers can't spend the same hours: `time_off_request_save`, `time_off_request_decide`, `time_off_days_cancel`. They return `{ error_code }` and `actions/time-off/write.ts` words it ("You have 104 hours (13 days) left, so this can't be sent.", "2028 isn't set up yet. Ask Jena to open it.", "This was already answered.").
- **The request card** sits on top of the person's page for a manager: the days, what was skipped, the hours, what is left after a Yes, and who else is off those days (names only). **Yes / No** for PTO, **Confirm** for a sick day; one click, no second confirm. Yes and Confirm re-check the balance (two waiting requests can each fit alone).
- **Cancel** (the person): any day while it waits, or approved PTO dated after today. The pop-up lists the days, all checked. A confirmed sick day or a past day can't be cancelled by the person.
- **Remove days** (a manager): any approved days, past ones included. A request with every day gone shows Cancelled; otherwise History lists which days went, by whom and when.

## Calendars

- `TimeOffCalendar.jsx` is the month grid for both: twelve full-width month buttons, a Year dropdown of the open years that keeps the month, and Previous / Today / Next that cross into the next open year and grey out at the ends. Color is never the only difference: the words are in each chip.
- **A person's own calendar** comes from `time_off_person_load` (every request with its days): PTO taken, PTO booked, Waiting, Sick leave, Company holiday.
- **The team calendar** (`TimeOffTeamCalendar.jsx`, `time_off_calendar_load`, any admin): **PRIVACY** — each day carries only the names of the people off, as "Name · Off". The response never holds the type, hours or status, so sick leave can't show; waiting time is left out. Months already opened draw at once; the month on screen stays across sub-tabs.

## Settings by year

- One mini-tab per open year and **+ Open &lt;year&gt;** (this year or next, one after the last open year). Opening a year writes only its `time_off_years` row: everyone starts on 120 / 40 / 0 because a missing allowance row means the defaults, and no holiday is copied. A year is never closed.
- **Company holidays:** a name and a date in that year, one per date.
- **Each person's hours:** PTO, sick and carried forward in whole hours with the days beside them; from the second open year, "Left in &lt;last year&gt;: N hours" sits beside carried forward. Jena types the carry-forward; nothing comes over by itself. Lowering an allowance below what is used is allowed: Left shows below zero in red.

## Bells

Bells only, never email. All go through `notifyByRule` with `forceRecipients: true`, pipeline `TIME_OFF`, link `/admin?tab=time_off&request=<id>` (managers open that person's page on Team; anyone else their own page). A Notification Editor recipient list can't move a Time Off bell; the editor can still switch a rule off. A failed bell never undoes the change.

| Rule | When | To | Kind |
|---|---|---|---|
| `TIMEOFF_request_waiting` | a PTO request is sent | Jena | Action; cleared when answered or fully cancelled |
| `TIMEOFF_sick_to_confirm` | a sick day is recorded | Jena | Action; cleared when confirmed or cancelled |
| `TIMEOFF_request_answered` | Yes, No or Confirm by someone else | the person | FYI |
| `TIMEOFF_cancelled` | the person cancels days | Jena | FYI |
| `TIMEOFF_changed_by_manager` | a manager adds or removes | the person | FYI |

On the test site every bell goes to the tester, starting "TEST - meant for:".

## Open questions for Jake (from the spec, Issue JLathamERT/vfo-edge-functions#831)

Sick time past the balance (built as blocked) · own approvals for superadmins · managers' past-day corrections · who is on the list (every admin login) · mid-year starters (full hours until Jena changes them) · California rules (not built) · unpaid time off (not built).
