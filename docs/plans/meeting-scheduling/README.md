# Meeting scheduling: find a time across companies, ask the client last

**Status: Release 1 (phases 1 to 3) built and tested by Jake on the test site, 2026-12-17; it ships with the `meetings` switch Off (decision 18).** How it works now: [flows/meetings.md](../../flows/meetings.md). Portal Backlog item 102.

| Phase | What | State |
|---|---|---|
| 0 | Outside setup: Google, portal mailbox permission, privacy page | test site done 2026-12-15 (Calendar API on, `CALENDAR_INVITE_REFRESH_TOKEN` set); live not started |
| 1 | The whole flow, everyone ticking times (the headline) | built 2026-12-15, on the test site (`vfo-admin-api-jake`, switch `meetings` On). The emailed page, the client-last order, a double confirm and a real invite passed by script. The two emails (wording approved by Jake 2026-12-15) and the bell are on the test site. The Zoom keys (`ZOOM_ERT_*`) are on the test site since 2026-12-16 and real Zoom meetings have been made since. The admin screens were tested by Jake, 2026-12-17 |
| 2 | Connect a Google calendar | built 2026-12-15; Jake connected a real calendar on the test site and a booking from it passed. Google project "VFO Calendar Connect Staging" is External + Testing, so its connections end after 7 days |
| 3 | Reminders, change, cancel, bells. **Release 1** | built: the bells, cancel, offer new times, send again, book by hand, optional people, the reminders (`actions/meetings/sweep.ts`, migrations `20261216104000` and `20261216105000`), moving a booked meeting (decision 17), and the email to someone whose calendar is connected from an emailed link, with a page to disconnect it. Left: the live setup (phase 0) |
| 4 | Pasted calendar link | not started |
| 5 | Connect a Microsoft calendar. **Release 2** | not started |
| 6 | Meeting buttons inside Tax, PIP and onboarding. **Release 3** | not started |

## 1. What Jake asked for

1. Schedule a meeting between any mix of team, member, client, tax planner and specialist, who work at different companies and use different calendars. Some have no calendar or booking link.
2. Nobody stops using their own booking link.
3. **Do not annoy the client** (2026-12-15): everyone else agrees times first, then the client is given only those.

## 2. How it works

### The two steps

1. **Everyone except the client.** The portal finds the times free for everyone who has connected a calendar. Anyone not connected ticks all the times that suit them. Once all have answered, the times that suit everybody are the agreed times.
2. **The client.** Gets one email with up to 5 agreed times, picks one and confirms. That books the meeting.

If everyone in step 1 has connected a calendar, step 1 takes no emails and the client is asked straight away.

### Rules that protect the client

| Rule | Detail |
|---|---|
| Asked once | One email. One reminder after 2 business days. Then, after 2 more, a bell asks Tracy and Tray to contact them, and the portal sends nothing more |
| Few choices | 5 times, spread over different days, mornings and afternoons |
| Only real times | Connected calendars are read again when the client opens the page and when they confirm. A time that has gone is greyed out and can't be picked |
| No work for them | No login, no calendar to connect, times in their own time zone |
| A way out | "None of these suit me" with an optional note. The organiser gets a bell and starts a new round |
| One answer per client | A spouse or other contact Cc'd on client emails shares the same email; the first confirmation counts |

A link never books by being opened, because mail scanners open links (#665). The client picks, then presses Confirm.

### Special cases

| Case | What happens |
|---|---|
| No client in the meeting | The earliest agreed time is booked once everyone has answered |
| Two separate clients | Both tick times, and the earliest that suits both is booked |
| Fewer than 5 agreed times | Each person is asked once more, about only the times the others added (section 4a). Still short: the client is not asked yet, and the organiser gets a bell |
| Somebody is useful but not essential | Marked Optional: invited, but never holds the meeting up |
| Somebody never answers | Reminded every 2 business days, twice. Then a bell to Tracy and Tray (Jake, 2026-12-17), who contact them and book a time by hand or offer new ones |
| A person not in the portal | Added by name and email |

### How each person is linked

| They have | They do | From |
|---|---|---|
| Nothing, or do not want to connect | Tick times, each meeting | Release 1 |
| Google | Sign in once | Release 1 |
| Apple, or a firm that blocks connecting | Paste a private calendar link once | Release 2 |
| Microsoft | Sign in once, if their firm allows it | Release 2 |
| Calendly, HubSpot and similar | Connect the calendar behind it. Their link carries on | As above |

The invite needs no connection at all: it is a normal calendar invite sent by email.

## 3. What was checked (2026-12-15)

- **Calendars in use,** from the mail system behind each live portal login: team 17 of 17 Google; planners 14 of 18 Google, 4 unknown; members 42 Google, 49 Microsoft, 22 other or unknown, of 113. No specialist has a login.
- **Google** can give busy times only (`calendar.freebusy`): start and end, no titles. An app left in "Testing" has its sign-ins expire after 7 days, so live needs a published app. Verification needs a public home page, a privacy policy on the same domain and a video, and can take up to 10 days. Until then an unverified app is capped at 100 new users. Whether the busy-only permission counts as sensitive is not confirmed.
- **Microsoft** blocks people at work accounts from approving any calendar permission themselves under its managed default policy, which is the default for new tenants: an IT admin must approve. The smallest permission (`Calendars.ReadBasic`) can technically read titles; we ask only for start, end and free/busy and store nothing else. It covers personal accounts too through `calendarView`, not `getSchedule`.
- **Calendly** gives no availability from a public link; its owner must sign in. Connecting the calendar behind it covers Calendly and every other booking tool at once.
- **Pasted links:** Google, Outlook on the web, Outlook.com and iCloud can all publish a calendar link. Some firms turn it off. The link can show event titles; we read only the times.
- **The portal today:** no calendar code. Meeting dates are typed by hand (`save-meeting-date.ts`, `highlevel-meeting-confirm.ts`, `presentation-schedule.ts`, PIP, onboarding). `TEAM_MEMBER_CALENDAR_LINKS` and `TEAM_MEMBER_ZOOM_LINKS` are blank.

## 4. Decisions

| # | Decision | When |
|---|---|---|
| 1 | Email is what links everyone; connecting a calendar is an optional shortcut | Jake, 2026-12-15 |
| 2 | The client is asked last, and only with times everyone else has agreed | Jake, 2026-12-15 |
| 3 | Only the team sets meetings up at first; members and planners later | Jake, 2026-12-15 (plan approved) |
| 4 | Google and ticking first; Microsoft and pasted links in Release 2. Microsoft was going to be in Release 1, but its default block means most of those members would have to tick times anyway | Jake, 2026-12-15 (plan approved) |
| 5 | Our own connection, not a paid service (Nylas, about $150-170 a month at 100 people) | Jake, 2026-12-15 (plan approved) |
| 7 | Video is **Zoom**, not Google Meet: a new Zoom meeting for each booking, hosted by whoever set it up. ERT and VFO Services may have separate Zoom accounts, so there can be two connections (`utils/zoom-meeting.ts`); the portal looks for the host's email in each. It is always Zoom: no choice on the screen. If Zoom fails at booking, the invite still goes and the organiser adds the link after | Jake, 2026-12-15 |
| 14 | ERT and VFO Services **share one Zoom account**, so one set of keys (`ZOOM_ERT_*`). People's Zoom email can differ from their portal one, so each admin saves theirs once in Settings > **My Zoom**, under My calendar (`allowed_admins.zoom_email`, null = the same; `meetings_zoom_save` saves it only if Zoom knows it) | Jake, 2026-12-16 |
| 15 | Blocks of hours instead of exact start times; 3 shared times are enough to ask the client, 5 is the goal. The page is a plain list of days with from and to, like Calendly's availability ("just do a normal format"): a calendar with the hours beside it, and then buttons for each time, were both tried and confused Jake. See section 4a | Jake, 2026-12-16 |
| 13 | Nobody whittles the choice down: the usual meeting is a tax planner, a member and a client with nobody from the team and no calendar connected. See section 4a | Jake, 2026-12-15 |
| 12 | A meeting can start on any quarter hour, with no setting for it ("we don't care, just want to schedule the meeting"). Any time of day can be chosen on a weekday, midnight to midnight in the meeting's zone (Jake, 2026-12-16; it was 6:00 AM to 5:00 PM Pacific). A connected calendar still keeps to the hours its owner set. Someone with no connected calendar checks the days they're free in a list and sets from and to for each (`shared/DayTimePicker.jsx`, `shared/TimeDropdown.jsx`), on at least a set number of days (3 unless the organizer changes it). The client gets up to 5, spread over the days and hours there are | Jake, 2026-12-15 |
| 11 | The emails are the calendar card alone (`utils/meeting-email.ts`), no greeting or sentences. The client's ends with "None of these times work for me" / "Let us know and we'll contact you to find another time"; whoever set the meeting up then gets a bell (`MEETINGS_needs_you`) | Jake, 2026-12-15 |
| 10 | Emails: every time shows its day, then a line for each coast with the zone first and the start and end beside it ("Eastern 10:00 AM to 11:00 AM", "Pacific 7:00 AM to 8:00 AM"); the client's page shows the same lines, with their own zone first when it is neither; and the meeting's name stands out in its own box. A time that has gone stays on the client's page, greyed out, with "Time no longer available" in red | Jake, 2026-12-15; the time layout 2026-12-17 |
| 16 | Every meeting email is Cc'd to Tracy and Tray and Bcc'd to Anton and Paul. Their copy carries the person's own link, so they could answer for them | Jake, 2026-12-17 |
| 17 | A booked meeting is moved by the team to a time already agreed with everyone (**Move the meeting**, `meetings_move`): nobody is asked, the invite changes in every calendar and the Zoom link stays. A connected calendar that is busy then is a warning. Asking everyone again = cancel it and set up another | Jake, 2026-12-17 |
| 18 | Release 1 goes to live with the `meetings` switch **left Off**. When it is first turned On, it is without Google calendars: their secrets stay unset on live, so the connect button and My calendar stay hidden and everyone gives their times by hand. Google's approval and the privacy page wait, as how calendars connect may change. Before the switch goes On, live needs the Zoom keys (`ZOOM_ERT_*`) and the calendar-invite sign-in (`CALENDAR_INVITE_*`) | Jake, 2026-12-17 |
| 9 | The organiser never picks times, only the dates to look between. The portal reads every connected calendar (the organiser's included) and finds them. The one exception: an organiser who is in the meeting and has not connected their calendar ticks their own | Jake, 2026-12-15 |
| 8 | Someone on the team still sets every meeting up, but doesn't have to be in it: **I'm not in this meeting** on the set-up screen. They are then not invited, no time has to suit them, and Zoom lets everyone in without them | Jake, 2026-12-15 |
| 6 | Tax planners are asked by **email** to tick times. This is an exception to TEAM_RULES §8 (team and planners get bells only) | Jake, 2026-12-15 |

## 4a. Blocks of hours, and 3 shared times before the client is asked (Jake, 2026-12-16)

Replaces the first version (5 exact start times each, and 5 that suit everyone), which Jake tested and found too strict: "don't need to reinvent something here, just replicate what works".

1. Everyone with no connected calendar is asked at the same time. Every day on offer is a row, all on screen at once: they check at least the organizer's number of days (`min_days`, 3) and set the **hours they are free**, from and to, to the quarter hour; the + adds a second stretch to a day. Any time of day can be set: every day checked starts from 9:00 AM to 5:00 PM, never a copy of another day's hours (Jake, 2026-12-22). The zone is in small print under each chosen day. Changing it keeps the hours (9:00 AM to noon stays that, on the new zone's clock), except on an answer already sent, where the moments stay put. Any start whose whole meeting fits inside the hours counts.
2. Whoever opens the page after another has answered sees "Jake is free 9:00 AM to 12:00 PM" on that day's row.
3. **3 separate times** that suit everyone (`ENOUGH_CLIENT_TIMES`; a 3-hour overlap is 3 one-hour times) is enough to ask the client, who gets up to 5 (`MAX_CLIENT_TIMES`), never two closer than half an hour.
4. With fewer, the portal goes back **once** to each person with only the hours the others gave and they didn't. After that the client is asked with whatever suits everyone, even one time.
5. The organizer's bell comes only when nothing suits everyone, when someone says none of the times work at the start, or when the client does. There is no *Ask the client anyway* any more. With no client, one shared time is enough to book.
6. Never ask one person after another (offered, and turned down by Jake: it leaves the client with one or two).

How it is built (`actions/meetings/shared.ts`, `shared/DayTimePicker.jsx`):

- The database holds single starts every quarter hour. Blocks exist only on the page (`blocksOf` in `lib/meetingTimes.js`).
- `scheduled_meeting_answers.ok`: true = suits them, false = turned down, null = asked about it again and not answered yet. `scheduled_meeting_people.asked_again`: set once a round, so nobody is gone back to twice.
- `advance` waits for everyone, and stops early only at a "none of these work". `askAboutOthers` writes the null rows, claims `asked_again`, then emails.
- Page modes: `blocks`, `again` (the second ask), `pick` (the one client), `check` (several clients check from a list).
- A time anyone has turned down, or that a connected calendar rules out, is not offered to the others.
- The second email has its own template (`MEETINGS_more_times`), with a line in the card saying why they are asked again: Jake found two identical emails would be ignored (2026-12-16). *Offer new times* has one too (`MEETINGS_new_dates`), for every round after the first.
- The reminders job (`automation_MEETINGS_sweep`) also moves on a meeting whose remaining times have all passed with nobody answering.
- Tested by Jake on the test site, 2026-12-16 and 17: every path above, with a client, two clients and no client, people who don't agree, new dates, booking by hand, a connected calendar, and an organizer who is in the meeting.

## 5. Screens

| Screen | Page type and model | What is on it |
|---|---|---|
| More ▾ → **Meetings** (every admin) | Section; model Events | Sub-tabs **Waiting**, **Booked**, **Past**, **Calendars** (who is connected). A row opens to who has answered and the agreed times |
| **Set up a meeting** | Form / modal | Title, people, Optional, length, the dates to look between. Says whose calendar was read and who will be asked |
| `/meeting-times` | Emailed link page (`TokenShell`) | One page for both. Step 1: tick every time that suits (and from Phase 2, "Connect your calendar and we'll stop asking"). The client: pick one, Confirm, or "None of these suit me" |
| `/calendar-connected` | Emailed link page (`TokenShell`) | Where Google or Microsoft sends the person back |
| `/privacy` | Emailed link page (`TokenShell`) | What the portal reads from a calendar. Needed by Google. Wording is Jake's to approve |
| **My calendar** card | `ProfileCard`, beside `AppearanceCard` | Connect, disconnect, hours open to meetings, time zone. In Settings of the admin, member, planner and specialist portals; not the client's |

Phone layouts: the emailed pages and the member, specialist and client portals. The tour does not change, because no member tab is added and no tour step points at the card.

## 6. What was planned to be built

> The plan as written before the build. What exists is in [flows/meetings.md](../../flows/meetings.md), and it wins: *answer for someone* became *Book a time agreed on a call*, `utils/free-times.ts` and `utils/calendar-google.ts` became `utils/meeting-times.ts` and `utils/connected-calendars.ts`, and the scheduled job runs hourly.

### Backend (edge repo)

- **Tables,** all RLS deny-all: `calendar_connections`, `scheduled_meetings`, `scheduled_meeting_people`, `scheduled_meeting_times`, `scheduled_meeting_answers`. Every one goes on a list in `constants/staging-tables.ts`, or Reset refuses to start.
- **New** `actions/meetings/*`: load, create, find times, new round, remind, answer for someone, change, cancel; the public page reads and answers; connect, disconnect; the sweep.
- **New** `utils/free-times.ts` (busy times in, shared free times out, time zones through `utils/timezone.ts`), `utils/calendar-google.ts`, `utils/calendar-invite.ts`, `utils/token-encryption.ts`.
- **Edited:** `router/dispatch.ts`, `constants/role-gates.ts`, `utils/feature-flags.ts` (switch `meetings`), `constants/staging-tables.ts`.
- **One scheduled job,** weekdays inside 13:00-14:59 UTC (#552), reading its key from the Vault (#737).
- **Bells** through `notifyByRule`, with `notification_rules` rows.

### Website (react repo)

- **New** `src/components/admin/meetings/*`, `src/lib/meetingTimes.js`, `src/pages/MeetingTimesPage.jsx`; later `src/components/shared/CalendarCard.jsx` and the other public pages.
- **Edited:** `App.jsx`, `scripts/emit-route-pages.mjs`, `AdminNavBar.jsx`, `AdminPortal.jsx`, `AdminSettings.jsx`, `MemberPortal.jsx`, `TaxPlannerPortal.jsx`, `SpecialistPortal.jsx`, `FeatureSwitchesPanel.jsx`, `EmailTemplatesPanel.jsx`.

### Emails

Four templates, pipeline `MEETINGS`: ask for times, its reminder, ask the client, its reminder. Full wording goes to Jake before any is created. The calendar invite is the confirmation; there is no second email. Draft of the one that matters most:

(Replaced on 2026-12-15 by the calendar card, decision 11.)

## 7. Safety

| Risk | What stops it |
|---|---|
| **The test site invites real people.** A calendar invite does not go through the test site's email guard | The invite helper swaps every guest for the tester on any project that is not live, and refuses if there is no tester. First thing proven in Phase 1 |
| **Breaking the portal's email** by changing its Google sign-in | Invites use a separate sign-in and their own secret. `GMAIL_REFRESH_TOKEN` is not touched |
| **A stolen calendar sign-in** | Stored encrypted with a key held in Supabase secrets, never sent to the website, deleted on disconnect. Google's is busy times only |
| **A guessed or forwarded link** | One long random token per person per meeting; the token decides everything, the request picks nothing (#310); rate limited; dead once the meeting is booked or cancelled |
| **Connecting someone else's calendar** from a forwarded link | The person is emailed which account was connected, with a disconnect link |
| **Pasted links used to reach other systems** | Only Google, Microsoft and Apple addresses, https only, size and time limits |
| **Two people confirming at once** | The booking claims the meeting row first, so one wins and the other sees what was booked |
| **Someone's calendar sign-in stops working** | They are asked to tick times as if not connected, and get a bell or an email to reconnect |
| **An unconnected person gets busy after ticking** | The portal cannot see it. Agreed times go stale after 5 business days, then they are asked again |

## 8. Phases and checkpoints

Each ends with a click-through for Jake on the test site. Nothing is committed before he says it passed.

**Phase 0, setup (Jake, one step at a time).** For the test site first: the calendar permission for the portal's own mailbox, and a Google project for "Connect my calendar". For live, started early because Google decides how long it takes: the same two, the Zoom keys, the privacy page wording, and the verification.

**Phase 1, the whole flow.** Tables, Set up a meeting, both emailed pages, the client last, the invite. Everyone ticks.
*Checkpoint:* a planner, a member and a client (all reaching Jake's inbox) go from set-up to an invite in the calendar. The client's email arrives only after the other two have answered, and shows only times both ticked.

**Phase 2, Google.** The My calendar card, connecting from the emailed page, free times.
*Checkpoint:* with everyone in step 1 connected, the client is asked at once. A busy block added after the email goes out makes that time disappear from the client's page. Expired and withdrawn sign-ins fall back to ticking.

**Phase 3, the rest of Release 1.** Reminders, bells, None of these suit me, change, cancel, answer for someone, Optional. Then Release 1 with the `meetings` switch Off on live, On for the team first.
*Checkpoint:* each reminder fires once and stops; a change and a cancel reach every calendar; the no-client and two-client cases.

**Phase 4, pasted links.** *Checkpoint:* a Google, an Outlook and an iCloud link, with repeating events and a clock change.

**Phase 5, Microsoft.** Needs a verified publisher, which is free but takes a Microsoft partner account. Includes a page a member can send to their IT admin. *Checkpoint:* a work account, a personal account, and a firm that blocks it.

**Phase 6, inside the programs.** "Find a time" beside the date boxes in Tax 3, Tax 4, PIP and onboarding, filling in the date when booked. Each step's own emails and locks are read first. Answers Issue JLathamERT/vfo-edge-functions#673.

## 9. Rollback

- Turn the `meetings` switch Off: the tab, card, emails and reminders stop. Booked meetings stay in people's calendars.
- The tables are new, so nothing existing is changed until Phase 6.
- Website: restore the previous `live-*` tag. Backend: the Supabase version revert.

## 10. Sources

- Google: [scopes](https://developers.google.com/workspace/calendar/api/auth), [free/busy](https://developers.google.com/workspace/calendar/api/v3/reference/freebusy/query), [creating events](https://developers.google.com/workspace/calendar/api/v3/reference/events/insert), [verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification), [sign-in expiry](https://developers.google.com/identity/protocols/oauth2), [100 user cap](https://support.google.com/cloud/answer/7454865)
- Microsoft: [consent policies](https://learn.microsoft.com/en-us/entra/identity/enterprise-apps/manage-app-consent-policies), [calendarView](https://learn.microsoft.com/en-us/graph/api/user-list-calendarview?view=graph-rest-1.0), [publisher verification](https://learn.microsoft.com/en-us/entra/identity-platform/publisher-verification-overview)
- [Calendly availability](https://developer.calendly.com/view-event-type-and-user-calendar-availability-data), [Nylas pricing](https://www.nylas.com/pricing/)
