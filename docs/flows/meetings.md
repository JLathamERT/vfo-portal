# Meetings (More ▾ → Meetings): find a time across companies, ask the client last

> Built 2026-12-15 to 2026-12-17 (Portal Backlog #102, by Jake). Why it works this way, and every decision with its date: [plans/meeting-scheduling/README.md](../plans/meeting-scheduling/README.md). Tables: [tables/meetings.md](../tables/meetings.md). Actions: [architecture/05-api-action-catalog.md](../architecture/05-api-action-catalog.md) *Meetings*. Switch: `meetings`, **Off on live** ([feature-switches.md](feature-switches.md)). *(v: 2026-12-17)*

## What it is

Any admin sets up a meeting between any mix of team, members, tax planners, specialists, clients and people who are not in the portal. The portal finds a time that suits them, whatever calendar each one uses, and **the client is asked last**, with only times everyone else can make.

```
set up ─► collecting ─► client ─► booking ─► booked ─► (moved, or cancelled)
              │            │
              └────────────┴─► needs_times ─► Offer new times (round + 1) ─► collecting
```

1. **Set up** (`meetings_create`): title, people (each can be *Optional*: invited, never asked), length, the dates to look between, the number of days each person has to offer (`min_days`, 3), and **I'm not in this meeting** for an admin who only arranges it. The organizer picks dates, never times, unless they are in the meeting with no calendar connected.
2. **Everyone but the client** is asked at once, by email (tax planners too; the team by bell). A connected calendar answers for its owner, who is not asked. Otherwise they check the days they are free and set from and to for each, to the quarter hour, any time of day, weekdays.
3. **3 separate times that suit everyone** (`ENOUGH_CLIENT_TIMES`) are enough. With fewer, each person is asked **once** more about only the hours the others gave (`asked_again`). After that the client is asked with whatever suits everyone, even one time.
4. **The client** gets up to 5 times, each with a Choose button, and confirms one on the page. Two or more separate clients check all that suit (up to 10) and the best shared one is booked. **No client:** the best shared time books itself.
5. **Booking** (`book`): claims the row, makes the Zoom meeting, sends the calendar invite. Zoom failing never costs the booking: the invite goes without a link and **Add the Zoom link** appears.

Every move between statuses is a claim (`update … where status = what it was`), so two answers at once can't ask the client or book twice.

## When it stops

`needsTimes` sets `needs_times` and rings `MEETINGS_needs_you` for **whoever set it up**: someone says none of the days work, nothing suits everyone, the client says none of the times work (they are told we'll contact them), or the remaining times pass unanswered. The organizer then offers new times, books one by hand, or cancels.

- **Offer new times** (`meetings_offer_times`): a new round. Earlier answers stop counting and everyone is asked again, with a different email.
- **Book a time agreed on a call** (`meetings_book`): any time of this round, the day then the time.
- **Move the meeting** (`meetings_move`, booked only): a day and time already agreed with everyone, any day. Nobody is asked; the invite changes in every calendar and the Zoom link stays. A connected calendar that is busy then answers `{busy: names}` and nothing moves until it is sent again with `anyway`.
- **Cancel** (`meetings_cancel`): out of every calendar and Zoom. Before booking, the links just stop working.

## Emails, bells and reminders

Pipeline `MEETINGS`, all sent (`send_mode`), every one **Cc Tracy and Tray, Bcc Anton and Paul**. The template body is only `[MEETING CARD]`; the card and its one line of text are code (`utils/meeting-email.ts`, `actions/meetings/shared.ts`). Each time shows its day, then Eastern and Pacific with start and end.

| Template | Sent |
|---|---|
| `MEETINGS_choose_times` | the first ask |
| `MEETINGS_more_times` | the second ask, about the others' times |
| `MEETINGS_new_dates` | the first ask of any later round |
| `MEETINGS_client_times` | the one client, to choose |
| `MEETINGS_reminder` | not answered: up to twice (several clients get this one too, once) |
| `MEETINGS_client_reminder` | the one client, once |
| `MEETINGS_calendar_connected` | a calendar was connected from an emailed link |

**A Cc'd copy carries the person's own link.** Whoever uses it answers as them.

| Rule | Bell |
|---|---|
| `MEETINGS_choose_times` | the team member who is asked, and their reminders. Forced to them |
| `MEETINGS_needs_you` | whoever set it up. Forced to them |
| `MEETINGS_reminder` | not a bell: the 2 business days between reminders (`delay_days`), and their on / off |
| `MEETINGS_no_answer` | Tracy and Tray, 2 business days after the last reminder |

**`automation_MEETINGS_sweep`** (`actions/meetings/sweep.ts`): service-role only, `meetings-sweep-hourly`, 8 AM to 6 PM Eastern on weekdays. A client is reminded once, everyone else twice, then one bell and nothing more. *Send again* by hand restarts the wait, not the count; a new ask restarts both. It also moves on a meeting whose remaining times have all passed. Nobody is chased about a meeting with a client set to Lost (2026-12-17). It does nothing while the switch is Off. Hourly and not daily on purpose (#848).

## The emailed page

`/meeting-times?token=` (`src/pages/MeetingTimesPage.jsx`). The person's 64-character token is the whole credential (#310). Opening it saves nothing (#665); `&time=` only picks, `&none=1` only opens the "None of these work" form, `&disconnect=1` only shows the disconnect button. Modes: `blocks` (days and hours), `again` (the second ask), `pick` (one client), `check` (several clients). Times the client was offered are checked against connected calendars again on every open and on confirm; one that has gone stays, greyed out.

## Connected calendars

**My calendar** in the Settings of the admin, member, tax planner and specialist portals, or the button on the emailed page (never for a client). Google only, busy times only (`calendar.freebusy`): the portal never sees what a meeting is. One connection per **email address**, so someone with two logins on one email connects once. Its owner sets the hours they keep for meetings.

- Connecting from an emailed link emails that person which account it was, with a page to undo it. If that meeting is still collecting, the times read from the calendar are forgotten and they can give their own.
- Disconnecting tells Google to end its permission only when no other login uses the same Google account (#849).
- **Hidden until the `CALENDAR_GOOGLE_*` secrets are set.** On live they are not, by decision (plan, decision 18): everyone gives their times by hand.

## Zoom and the invite

- **Zoom:** a Server-to-Server app (`ZOOM_ERT_*`); ERT and VFO Services share one account. The host is the organizer, by the Zoom email in Settings → **My Zoom** (`allowed_admins.zoom_email`, null = their portal email).
- **The invite** is an event on the portal mailbox's own calendar (`CALENDAR_INVITE_*`, separate from the Gmail sign-in); Google emails each guest, a client's additional contacts included.
- **The test site invites only the admin who set the meeting up** (`utils/calendar-invite.ts`): an invite does not pass the email guard (#847).

## Before the switch goes On on live

The secrets above (`ZOOM_ERT_*`, `CALENDAR_INVITE_*`), and each admin's Zoom email where it differs. Without the invite sign-in no meeting can be booked.
