# Plan of record — Team Time Off (PTO)

> Jake's Workbench card *Team Time Off (PTO) tab* (2026-12-22) and its spec *Spec: Team Time Off (PTO)*, settled with Paxton 2026-12-28, built by Paxton the same day. How it works now: [flows/time-off.md](../../flows/time-off.md). *(v: 2026-12-28)*

## Ground rules from Jake

- **Add on, never reshape.** New files, tables and options; existing files get added lines only.
- The work merges into main as it is built, so the `team_time_off` switch is the only thing hiding it on live. Every action checks it.
- Bells only, never email. No Portal Backlog entry (Jake asked for none).

## Build steps — all five built and tested on the test site, 2026-12-28

| # | Step | Status |
|---|---|---|
| 1 | Switch and tab: the switch, the menu entry, who sees what, enforced on the server | Done |
| 2 | Settings and a person's page: opening a year, holidays, hours, carry-forward, the numbers table | Done |
| 3 | Requests: request, bell, Yes / No, answer bell, sick days, cancelling, Jena's add and remove, own calendar and history | Done |
| 4 | The team calendar (names and "Off" only) | Done |
| 5 | The new year: last year's hours left beside carry-forward, old years end to end | Done |

Holidays and opening a year moved from Jake's step 5 to step 2, because requests skip holidays and are refused in a year that isn't open.

## Decisions (Paxton, 12/28)

- Jena answers everyone's requests, superadmins' and her own included; superadmins are the backup and can answer any, their own included. Nothing approves itself.
- Whole hours only, 1 to 8 a day.
- Jena and the superadmins can add or remove anyone's time off, past days included.
- Calendars jump straight to any month (Jan to Dec buttons, a Year dropdown).
- A request into a year that isn't open is refused ("Ask Jena to open it").
- Admin screens get no phone layout (TEAM_RULES §9), so the spec's phone wrap of the month buttons was not built as a separate layout.

## Open questions for Jake (Issue JLathamERT/vfo-edge-functions#831)

1. Sick time with none left: block, go below zero, or take from PTO? **Built as blocked.**
2. Own approvals: Jena answers her own; Jake and Paxton can answer their own if needed. All right?
3. Managers correcting past days for anyone. All right?
4. Is every admin login on the team's PTO (a contractor, say)?
5. Someone starting mid-year: full hours until Jena changes them (built), or a share of the year?
6. California rules: not built; confirm with Jena or payroll before anyone in California relies on this.
7. Unpaid time off past the balance: not built.

## Not verified (Issue JLathamERT/vfo-edge-functions#830)

- **The ordinary-admin side** was not clicked: only My time off and Calendar showing, the server's 403s for the manager actions, and the answer bell reaching the person. The test site has no non-superadmin login to sign in with. The code paths are the same gate every action uses.
- On the test site, 2026 was opened by hand (one `time_off_years` row) to test recording a sick day in December; the screens only offer the year after the last open one.
- The test site's **Refresh settings** copies live's switches and would turn `team_time_off` back Off there.
- The holidays are examples; Jena supplies the real list after release.
