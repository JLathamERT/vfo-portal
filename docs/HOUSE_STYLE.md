# VFO HOUSE STYLE: which look to use where

> **Read this before building or changing any screen.** [TEAM_RULES.md](TEAM_RULES.md) §9 sends you here; §9 keeps the short rules (buttons vs tags, sub-tabs, phone layouts), and this file is the catalogue: every kind of page the portal has, the page to copy for each, and the shared pieces it is built from.
>
> Change this file like code, in a worktree, through a PR. A look the person approves for a new kind of screen is added here in the same PR. Created 2026-11-27 (Jake) from a scan of every screen; the screens that do not follow it yet are listed in Issue JLathamERT/vfo-edge-functions#661.
>
> Every rule here was confirmed by Jake on 2026-11-27. Updated 2026-12-17: §7 a field that holds several values (`MultiValueInput`). Updated 2026-12-10: §7 the client Profile's one order, and notes as comment threads. Updated 2026-12-10 (portal tours): §1 "isn't here yet" cards and the error page, §7 tours. Updated 2026-11-28 (Issue #661 part 5): §6 Program trackers now names the shared pieces every track is built from, the date column (every step date read-only, 60px, right-aligned; Jake 2026-11-28: no step date is hand-edited anywhere) and phase Notes on every tracker. Updated 2026-11-28 (Issue #661 part 6a): §2 every list is a `ListTable` (an opened row, a smaller table inside it, a remembered sort), a client row opens the plan; §1 one pill look (`ListPill` = `Tag`); §6 the chevron margin. Updated 2026-11-28 (after part 6b): §5 Background Checks copies License Fees, §7 paired profile fields, §2 a plan in plain words. Updated 2026-12-01: §1 a red asterisk on every required field, no blank-field nags. Updated 2026-11-28 (Issue #661 part 6b): §1 one amber and the standing colours, the shared card styles, every card title is the `ProfileCard` header, form fields and dropdowns from one place each, every blue button is `btnPrimary` and greys whenever it is disabled; §2 Member Overview's columns and Standing; §5 a page's entry form is its own sub-tab; §7 the house pop-up is `shared/Modal.jsx`.

## How to use this file

1. **Name the page type** from the table below, and say it in the plan: "This is a Section page; the model is Events."
2. **Open the model page**, in the code and on the dev server, and copy its layout, components and spacing. A screen that matches an approved one copies it exactly.
3. **Build from the shared pieces** the type lists. If the piece you need is a local copy inside the model file, import it or move it into `src/components/shared/`; never type the same style out again. Most of the drift listed in the Issue started as one copy.
4. **No type fits?** Ask the person before inventing a look. Old-system screenshots tell you the data and the steps, never the look.
5. **Touching an old screen that breaks this file?** Put right the part you touched (TEAM_RULES §9), and leave the rest to the Issue.

## The page types

| Type | What it is | Model to copy | Built from |
|---|---|---|---|
| **List** (§2) | A directory of people or clients: search, filter, sort, a row opens one | Client Overview (the look), Advisors (the code: `MembersPanel` list view) | `shared/ListTable.jsx`, `admin/ListFilterButton.jsx` |
| **Section** (§3) | A stand-alone area with sub-tabs along the top and the content below: Growth Credits, Events, FAQ Editor, Tax Diagnostics, Notifications, Portal Backlog | Events (More ▾ → Events), except its header card (§3) | `PageHeading`, `AccountingCombinedPanel` pills, cards, `ListTable` |
| **KPI, simple** (§4) | Counts of people or records by status | Advisor KPIs → Advisor Count | `admin/KpiKit.jsx` |
| **KPI, detailed** (§4) | A summary table: steps, fees, teams, days, pass rates, movements | Tax Planner KPIs → Cumulative Summary / Average Fees / Success Formula / Tax Savings (Paxton); Advisor KPIs → Advisor Movement | `admin/KpiKit.jsx` (the table pieces) |
| **Accounting** (§5) | Money: revenue, reconciliation, recurring, outstanding links, held payouts | Accounting → Specialists → VFO Specialist Revenue | `AccountingCombinedPanel`, the table styles in `SpecialistRevenuePanel.jsx`, `cardFeeColumn.jsx` |
| **Program tracker** (§6) | One client's or member's steps through a program, phase by phase | Regular Priorities (MAP 4) and the MAP 1 track | `shared/TrackKit.jsx`, `StepDate`, `StepEmailsChip`, `PhaseNotes`, `buttonStyles.js` |
| **Profile** (§7) | One person or client: hero, then cards of fields | The admin member profile (2026-11-27 refresh) | `shared/ProfileKit.jsx` |
| **Hub** (§7) | A menu of boxes that each open a sub-view | Growth Plan hub, CIQ chooser | `shared/HubKit.jsx` |
| **Form / modal** (§7) | Adding or editing a record | Add forms (`PageHeading` + `FormGrid`); `Modal` for a pop-up | `ProfileKit` form pieces, `shared/Modal.jsx` |
| **Automation & Config** (§7) | A pipeline's automation table | Automation & Config → MAP 1 | `admin/automation/StepKit.jsx` (`PanelHero`, `TableCard`) |
| **Emailed link / pay page** (§7) | A page someone opens from an email, no login | Any `/…-pay` page | `shared/TokenShell.jsx` |

---

## 1. What every page shares

### Frame

- **Padding 24px, centred** (`margin: 0 auto`). On a member, client or specialist page, `var(--vfo-gutter)` on a phone.
- **One width per kind of page** (Jake, 2026-11-27). Eleven widths were in use (980 to 1800). Use:

| Width | For |
|---|---|
| 720px (`SETTINGS_WIDTH`, ProfileKit) | Settings pages |
| 900px | One opened record: a profile, a form |
| 1200px (`LIST_PAGE_MAX_WIDTH`, ListTable) | Lists, Section pages, KPI pages, Accounting |
| 1500px | Only a table too wide for 1200: Client Overview, Member Overview, Events, Growth Credits (its Purchases table, 2026-11-30), the onboarding lists, the Automation & Config pipeline tables |
| 1800px | The one exception: the Portal Backlog board, whose lanes need the room (Jake, 2026-11-27) |

The member, client and specialist portals keep their own one width, 980px, with `var(--vfo-gutter)` padding.

### The top bar

- **Every portal's top bar is `PortalHeader`** (`shared/PortalHeader.jsx`), ONE blue row (Jake, 2026-12-09): the wordmark on the left; the portal's tabs beside it, in the bar itself (no white second row), always a `TopTab` (`shared/topBarTabs.jsx`): solid white words, the active tab bold with a white line under its words only (never under the ▾); on the right, the bell (where the portal has one) and one round button with the person's initials, both the same solid-white-outlined circle (`TOP_ROUND_BUTTON`) with line icons in the account menu's style. Tabs that do not fit fold into a Menu button by the bell; the folded bar never shows the current tab's name. The bar never goes blank while a page loads: the loading screen draws the same bar (`PortalShellHeader`). The button opens the account menu: "Signed in as" with the full name, then Admin Editor (superadmins), Settings, and Sign Out under a divider. A new account action is an entry in its `actions`, never another button in the bar.

### Page header

- **`PageHeading`** (`ProfileKit.jsx`): a small sky-blue uppercase eyebrow (where the page sits, such as "Accounting · Members") over a 24px heading, with an optional action on the right ("+ Add Client"). `AccountingCombinedPanel` draws the same header itself.
- **Every page draws it plain, never inside a card** (Jake, 2026-11-27), Section pages included.
- A KPI page has no `PageHeading`: `KpiHero` is its header.
- A List page may use `ListHeader` (`TrackKit.jsx`: the title plus a count chip) under the eyebrow.
- Not: an h2 with no eyebrow, a 22px or 700-weight heading, a different eyebrow colour or size.

### Colours

- The brand set is in TEAM_RULES §9. On a page or card, use the `var(--vfo-*)` tokens from `src/index.css` (`--vfo-card`, `--vfo-ink`, `--vfo-muted`, `--vfo-faint`, `--vfo-border-soft`, `--vfo-primary`, `--vfo-tint`...), so dark mode works. Fixed hex only for brand gradients and status colours.
- **Status colours** come from one place each: people `statusColor` (`shared/statusColors.js`: Active green, Lost red, Removed dark red), clients `shared/clientStatus.js`. Never pick a new red or amber for an existing status.
- **A member's standing** (flags on top of Active) is `STANDING_COLORS` in `shared/statusColors.js`: **Suspended amber**, Paused orange, In Arrears dark amber, the same on the KPI lens, the profile switch, the lists and Membership Fees (Jake, 2026-11-28). The profile card holding the Suspended and Paused switches is called **Standing**. Membership Fees shows the member's pause as ONE tag, "Paused until &lt;date&gt;" (2026-12-10, #743): never a second lookalike tag for the same pause.
- **One amber:** `AMBER` (`#c98a14`, `shared/statusColors.js`). The KPI tones (a pass rate, a tile's rail, a status dot) are `KPI_TONES` in `admin/KpiKit.jsx`; `RAG` and the tax `TONES` are that one set.
- A card with its own fixed colours (Average Fees' gold card) takes theme tokens (`--vfo-gold-bg`, `--vfo-gold-border`, `--vfo-gold-strong`) so it works in dark mode.

### Sub-tabs, mini-tabs and filters

- **Sub-tabs (the top level): `SubTabs`** (`shared/SubTabs.jsx`, the pill `AccountingCombinedPanel` draws). Active is the navy-to-blue gradient, the rest are white with a grey border. Only the open tab is mounted, and the choice is remembered when the person leaves and comes back. Never hand-roll the pill row. It is the only sub-tab pill (Jake, 2026-11-27): KPI pages' solid-blue pills and the filter pills changed to it.
- **A profile's tab bar is not a sub-tab** (Jake, 2026-11-27). The bar along the top of a profile (a member, a client, a tax planner: Profile, Vault, Programs, Showroom ▾...) is that profile's main menu: solid blue active pill on a ruled line, some tabs opening a dropdown (it matched the member's own portal bar until that moved into the blue top bar, 2026-12-09). It keeps its own look. Today it is copied in `MembersPanel`, `MSMTracking`, `TaxPlannersPanel` and `pages/ClientDetail.jsx`; it becomes one shared piece when next touched.
- **Pill labels are short** and never repeat the page title: "Revenue", not "Holistic Planning Revenue" on the Holistic Planning page.
- **Mini-tabs (a second level inside a sub-tab, or a status filter with counts):** `MiniTabs` (`shared/SubTabs.jsx`), the rectangular 8px-corner tabs, as "By specialist / By member" on VFO Specialist Revenue.
- **Filters:** on a list, `ListFilterButton` + `SortSelect`; on a money page, period `<select>`s (Year, Month) and a Refresh button. Counts can sit in a pill label ("Open (4)").

### Cards

- **Open / close chevron: `ExpandChevron`** (`shared/ExpandChevron.jsx`, Jake 2026-11-27): the trackers' 10px muted ▼, turned over while open, in a 28px square. On a card it sits at the right end of the header; in a table row it stays in a cell so the columns hold, beside what it opens: the name cell when the row opens its own detail, the count when that is what opens (Member Overview's Clients, Jake 2026-11-28). A header whose click opens something else (a plan) gives the chevron its own `onToggle`, so the dropdown is never a tiny target. Not the 11px ▸ / ▾.

- White card: `var(--vfo-card)`, 1px `var(--vfo-border-soft)`, 16px corners (14px for a card holding a table), `var(--vfo-shadow-card)`, padding `var(--vfo-card-pad)`. Import it, never type it: `cardBox` (the card, its padding and the 16px gap under it), `cardFrame` (the frame alone, for a card that sets its own padding), `tintBox` (a tinted box inside a card or a step form), all in `ProfileKit.jsx` (2026-11-28).
- **A card with a title is `ProfileCard`** (`ProfileKit.jsx`: icon badge, title in normal case, optional sub-line and action, a hairline under the header). It is the only card-title look (Jake, 2026-11-28): the UPPERCASE underlined title, the short-underline title and the plain 17px title are gone. A card that draws its own padded body puts `ProfileCardHead` at its top with `style={pullHead}`, which pulls the header to the card's edges (the Payments tabs). `iconTone` colours the badge alone (Deduct Credits' red $); `tone="red"` turns the title red too and is the Danger Zone. A form card gets a title even when it had none (Set Up Membership, New Payment's Who is paying / Payment method / Revenue shares, Send a payment).
- **The "i" beside a card title** (Jake, 2026-12-15): `ProfileCard`'s `info` prop, `[{ heading?, points }]`. A click opens the explanation under the title, another closes it. Use it for what a control shares or does, instead of a step the person has to agree to. Models: Corporate member access, Auto-Mirror, Client Mirroring (`shared/sharingInfo.js`).
- A padded `ProfileCard` lets a dropdown list hang out below it (a search picker); only a `flush` card (a table to its edges) clips to its round corners.
- Not a card title: a status message that sits in a card ("... recorded", "Thank you", "No events right now") and a heading above a table that draws its own frame.
- A trim changes only the named thing (TEAM_RULES §9).

### Buttons, tags and choices

Buttons and tags never look alike, and tags are rare: the full rule is TEAM_RULES §9. Which piece for which job:

| Job | Use |
|---|---|
| The main action of a page or card; the "yes" of "Are you sure?" | `btnPrimary` |
| Cancel, Edit, No | `btnSecondary` |
| A row's own action in a list or table (Done, Clear, Re-send) | `btnOutline` (+ `BTN_SMALL`) |
| Remove, Stop, Refund, Cancel a booking | `btnDanger` |
| The small Edit / Reschedule / Cancel on a tracker step | `btnStep` |
| The one detail that matters on a row (Overdue, Stopped, Refunded, Bank payment clearing, Sandbox) | `Tag` (`ListPill` in a list and `statusPillStyle` on a span draw the same look, 2026-11-28) |
| A status every row has | plain text or a column, not a tag |
| Pick one of a fixed list of statuses | `<select>` |
| Pick one of two or three answers on a form | `ChoiceButtons` (ProfileKit) |
| On / off | `Switch` (ProfileKit) |
| Tick one thing done, or pick several | a native checkbox |

- **Say "check", never "tick"** (Jake, 2026-12-15): check the box, uncheck it, checked. Everywhere a person reads: screens, emails, bells and error messages.
- **Never type a button's look out** (2026-11-28, Issue #661 part 6b): the 70 inline blue-gradient buttons became `btnPrimary`. One size (`btnPrimary`'s own, page actions such as "+ New Onboarding" included); only a full-width or tall call to action keeps its padding and text size on top of the house look (the sign-in pages, a pay or token page's Submit, a tracker form's full-width Submit).
- **A button that cannot be pressed looks it:** `btnState(style, X)` with the SAME condition as its `disabled={X}`, never a narrower one (Create on New Onboarding is grey until the required fields are filled, not only while saving; Sign in is grey while it signs in).
- **A field the form cannot submit without has a red asterisk after its label** (`#d93025`, Jake 2026-12-01, model: the Tax 3 decision form's `Req` in `TaxPrioritiesTab.jsx`): every one, not a few, and none on a field filled in automatically. With the asterisks and a greyed button, a blank field gets **no** "Enter … before submitting" line; a message under the form is only for what a field cannot show — a value filled in but wrong (a bad link, a split that does not add up), or something to do on another step (allocate the tax planner first).
- The **fields and dropdowns** come from one place each: a form field is `formInput` (`ProfileKit`); a dropdown in the toolbar above a list or money table is `listSelectStyle` (`shared/ListTable.jsx`; Accounting's `selectStyle` is the same object); a step's own dropdown in a tracker is `stepSelect` (`shared/TrackKit.jsx`); a field inside a pop-up is `Modal`'s `inputStyle`.

### Dates

- **Shown:** `formatDate` / `formatDateTime` from `src/lib/dates.js`: `11/15/2026`, and `11/15/2026 3:05 PM` for a stamp with its time. Never `new Date('YYYY-MM-DD')` (it shows the day before, west of Greenwich), never a bare `toLocaleDateString()`, never a new local `fmtDate`. One format everywhere (Jake, 2026-11-27), Accounting and tracker step dates included: no "Nov 15, 2026", no "11/15" without the year. The second argument is what an empty value shows (`formatDate(d, '—')` in a table cell).
- **A date or a moment:** a calendar date (`2026-11-15`, a DATE column) prints as stored. A moment (a timestamptz such as `created_at` or `paid_at`, which carries `Z` or `+00:00`) prints the day it was where the viewer is: its first ten characters are the UTC day, which is tomorrow for anything after 7 pm Eastern (Jake, 2026-11-27).
- **Kept as words** (Jake, 2026-11-27): a date inside a sentence or an email keeps its long form, "November 15, 2026" (a pay page's "charged on" line, the card-update page, the MAP 4 form, the New Model Sale summary, the sale and event end dates, an email placeholder such as `[Renewal Date]` and the email previews that copy it). A period keeps its month label ("Nov 2026", "November 2026").
- **Width:** on a tracker step, `StepDate`: read-only text, 60px, right-aligned, and the same 60px slot when the step has no date yet, so every date ends at the row's right edge and the row's control sits close beside it. **No tracker step date is hand-edited anywhere** (Jake 2026-11-28): it is the day the step was recorded. The chevron sits in the card's right margin, not in the row.
- **Typed:** `<input type="date">`, ISO underneath; on a tracker step, `StepDate`.

### Money

- Right-aligned, `fontVariantNumeric: 'tabular-nums'`, "—" for nothing (never "$0.00" for a fee that does not exist).
- The Card fee column and the payment words (cleared / clearing / on its way / processed, shown through `paymentStatusLabel`) are TEAM_RULES §8.

### Empty, loading and error states

- **Empty:** one centred line inside the card, `var(--vfo-faint)`, 13px, naming what is missing in this view: "No payments cleared in this period."
- **Nothing pops in late** (Jake, 2026-12-15, hard rule, TEAM_RULES §9): a card, tab, button or line never appears, vanishes or moves something else once the page is drawn. Not known yet = its skeleton, the same size, in its place; never `return null` until the data lands. Better still, fetch it when the portal opens so it is complete at once (model: `CalendarCard`). A refresh keeps what is on screen and swaps the values.
- **Loading:** a skeleton shaped like the page, from `shared/skeletons/` (same width, same number of pills and columns as the live page). Never "Loading..." text or a spinner card.
- **Error:** a red banner above the content.
- **After an action:** a red (refused) or green (done) bar above the content that goes by itself after 5 seconds, with an × to close it sooner, stuck under the portal header so it is seen from far down the page (Jake, 2026-12-15; model: Portal Backlog's `useTimedMessage`). **Every green confirmation in the portal goes by itself after 5 seconds**, a bar or a line under a form, admin, member, client or specialist (Jake, 2026-12-18): use `src/lib/flash.js` (`FLASH_MS`, `useFlash`, `useTimedMessage`), never a typed number of milliseconds. A form's error stays until the next action. Not a confirmation, so not timed: a page's finished state that replaces its form (a decision or payment link's "Thank you"), a copy button's "Copied" tick, and status tags.
- **Not here yet** (Jake, 2026-12-10): a whole tab or page that is not turned on, not started, or not part of someone's portal is `shared/NotReadyCard.jsx`, never a red- or orange-edged box: a plain white card, a short bold heading, one grey line, centred, an optional house button under them (`page` = the card is the whole page). Clients and members get everyday words ("Your Holistic Planning hasn't started yet" / "Your progress will show here once your VFO team gets it under way."); only the team gets an instruction, naming a step as it shows on screen ("Move to Tax Priorities"), never a code like C26. `PrioritiesNotStarted` picks the words by who is looking.
- **The crash page** (`ErrorBoundary.jsx`, Jake 2026-12-10): `TokenShell` (the blue bar and wordmark, the gradient-strip card), the `alert` icon in a gold `IconBadge`, Try again (`btnPrimary`) and Reload page (`btnSecondary`). `/error-preview` shows it on the dev server only.

---

## 2. List pages

Model: Client Overview's look; Advisors for the code. Top to bottom:

1. `PageHeading` (eyebrow + title, action on the right: "+ Add", Export via `ExportButton`) or `ListHeader` with the count chip.
2. One toolbar row: search (`listSearchStyle`, `type="search"`), `ListFilterButton`, `SortSelect`. It wraps on a narrow screen.
3. `ListTable`: uppercase header row, click a column to sort, rows that lift on hover, `ListName` / `ListText` cells.
4. **A client's name opens the profile; the row opens the plan** (`ClientNameLink`, #632). A person's row opens their profile. The plan is the program's own tab: `planTabFor(program name)` in `shared/personLinks.jsx` (MAP 1, Tax, PFT, Tailored Route). A list whose clients are not portal clients (SDP ATSG) opens the same record from the name and the row.
5. **Rows you pick from** get a check box in a first column, and that column's header holds one **Select all** check box that selects or clears the rows the search shows. No Select all / Clear all buttons (Jake, 2026-12-23, Client Announcements).
6. `ListTable`'s empty line; the matching skeleton (`DirectoryListSkeleton`, `ClientOverviewSkeleton`) at the same width.

**Columns, in order** (Jake, 2026-11-28, Member Overview): who they are (number, name, category, type), where they stand (status, standing), who looks after them (MSM, engagement), their book (clients), then the date they joined. Category is plain words, and so is a client's plan on Client Overview ("Tax Planning", with "· Direct" in orange on a Direct case; Jake 2026-11-28); status is a `Tag` (Active / Lost / Removed); standing is its own column of `Tag`s (Suspended, Paused, In Arrears) with "—" when none. A list of programs is not a column (it made a tall, busy row). The table under an opened row follows the same order (ref, name, status, PF, joined), sized to its columns and centred, not stretched to the page.

A list of people or clients that is not a money table, a tracker or a KPI grid is a `ListTable`. If it needs something `ListTable` can't do yet, add it to `ListTable`; don't copy the look. It already has (2026-11-28): `rowProps(row)` for extra row attributes such as dragging (Portal Backlog's Approved but unassigned, 2026-12-03), `renderExpanded(row)` for what an opened row shows under it (Member Overview's clients, opened from the Clients count with its `ExpandChevron` beside it: the ▼ sits with what it opens, Jake 2026-11-28), `dense` for the smaller table inside an opened row, `hideHeader` for a one-column list inside a column that already has its own title (the Portal Backlog board's lanes, Ready to announce and Live, 2026-12-08), `headerSort` for a page that remembers its header sort (the onboarding lists), `footer` for a tinted total row under the rows that never sorts (the Tax Planner KPI case lists, 2026-12-14), a column's `align: 'right'` or `'center'`, and a column's `stop` for a cell holding its own control (a select, buttons) so a click there never opens the row. On a member, client or specialist page with no phone layout of its own, leave out `minWidth` so the table fits a phone.

## 3. Section pages

Model: Events. Also Growth Credits, FAQ Editor, Tax Diagnostics, Notifications, Portal Backlog.

1. The header: `PageHeading`, plain (§1), with the eyebrow naming the menu it lives under ("More", "Automation & Config"). Events, Growth Credits and FAQ Editor still draw it inside a white card at a smaller size; that card goes.
2. The sub-tab pills, straight under the header, through `AccountingCombinedPanel`.
3. The open tab's content: cards, or a `ListTable`, with mini-tabs inside a tab if it needs a second level.
4. A banner that applies to the whole area (a switch that is Off) sits between the header and the pills.
5. A summary strip (`KpiHero`) for one sub-tab goes under the pills and is titled for that tab, as Portal Backlog's Requests.

## 4. KPI pages: two kinds

Both live as sub-tabs of the area they measure (Advisors → Advisor KPIs, Tax Planners → Tax Planner KPIs). The first sub-tab is the simple view, named for what it counts (**Advisor Count**, **Tax Planner Count**, Jake 2026-12-04: every sub-tab is a KPI, so none is called "KPIs"); a page with no sub-tabs titles its strip the same way (Specialist Count). Detailed views are later sub-tabs.

### Simple: counts by status (Advisor Count)

Use when the question is "how many, in which status".

1. Sub-tab pills.
2. `KpiHero`: navy gradient, the title on the left, the big count on the right, the status bar and the status chips under it (click one to focus it). Lenses come from the status colours (§1).
3. A row: `BreakdownCard` + `BreakdownRows` (the ranked leaderboard) on the left and wide, `SplitDonut stack` on the right and narrow (Legacy vs New, Top of the T). Specialist KPIs has them the other way round, which is the odd one out.
4. Skeleton: `KpiPageSkeleton`.

### Detailed: a summary table (Paxton's Tax Planner KPI sub-tabs, Advisor Movement)

Use when the question is "where do cases drop off, how long, how much, who converts best".

1. **Toolbar** in one row: the view title (20px) with "· N cases", `ListFilterButton` (team), the period `<select>` (All time / This month / This quarter / YTD / Custom), small summary chips, then Refresh on the right. A month-by-month report uses Accounting's year + month `<select>`s instead (`accountingTable.js`, "All months" = the year; Advisor Movement).
2. **Headline figures:** stat tiles with a 3px coloured rail along the top (green / amber / red pass rate), or a navy gradient strip for two or three big numbers (Average Fees, Success Formula).
3. **The table:** a real `<table>` in a card, the sticky tinted uppercase header (`thStyle`), numbers right-aligned in tabular figures, a tinted subtotal row per group, a highlighted column for the measure that matters, rows with too few cases greyed (not on Tax Savings, whose rows all read alike, and whose total rows are one even grey with no highlight, Paxton 2026-12-15), and a footnote row saying how it is counted. When rows fall into named groups, each group opens on a navy gradient band (`heroGradient`, white uppercase title) and a strip of page colour separates the groups and the grand total; a group's total row has a light blue fill and a 2px blue rule above it, and the grand total is a solid navy bar with larger white uppercase text (Advisor Movement, Jake 2026-12-04).
   **A row that opens to its cases** (Tax Savings' planner rows, Paxton 2026-12-14; every Tax Planner KPI sub-tab since the case drill-downs, same day): the whole row (or a Compare-teams cell, or a stat tile) is the target, turns `--vfo-accent-tint` on hover and stays tinted while open, with the `ExpandChevron` beside the count it opens; what opens under it is a `ListTable dense` (sortable headers, the name opens the profile, the row opens the plan), never a hand-built table, ending in a total row (`footer`) that equals the figure clicked. `toggleProps` in `kpiSummary/shared.jsx` and `kpiSummary/CaseList.jsx` are the pieces. A tile opens one list card under the tile grid, one tile at a time, the open tile outlined in `--vfo-primary`. Nothing with 0 cases is clickable. A wide table fits the 1200px page with fixed column widths and headers that wrap (`tableLayout: 'fixed'`), not a sideways scroll.
4. Pass-rate colours: green at 70% and up, amber from 40%, red below (`RAG` in `kpiSummary/shared.jsx`).
5. `card`, `cardTitle`, `heroGradient`, `thStyle`, `num`, `footNote` live in `admin/KpiKit.jsx` (moved 2026-12-04, re-exported from `tax/kpiSummary/shared.jsx`); a new detailed KPI page imports them from there. `RAG` and `StatusDot` stay in the tax summary's `shared.jsx` (tax step meanings).

## 5. Accounting pages

Model: Accounting → Specialists → VFO Specialist Revenue.

- **Every Accounting page is an `AccountingCombinedPanel`:** the eyebrow "Accounting · <group>", the title, the pills. A page with one view has no pills but the same header.
- **A recurring view is Advisor Membership Fees' Members card** (Jake, 2026-12-08): Refresh, then search + an All statuses `<select>` + a count; one card per plan (name and any warning tag, a facts line, the amount and "per month/year", the next date, a paid/taken count, the status tag, `ExpandChevron`) that opens to its schedule — Period · Date · amounts · Status · Payment, the totals line under the header, paid rows tinted green and failed or on-hold ones red, then the next charge as a Scheduled row. Its columns spread with the card (`minmax(…, fr)` each, 20px gaps), never fixed widths that bunch in the middle. Models: Accounting → VFO Specialist Revenue → Recurring, Growth Credits → Recurring (`shared/GCRecurringView.jsx`, the member portal too).
- **Pill order:** the main view (Revenue, Members, Specialists) first, then Reconciliation, Recurring, any account or setup view, **Outstanding Payment Links**, then **Held Payouts** last (with its count badge). The one exception: VFO Specialist Revenue's **New Payment** is second, straight after Revenue (Jake, 2026-11-28).
- **An entry form is its own sub-tab, never a button that opens a form above the ledger** (Jake, 2026-11-28): Set Up License, Set Up Membership, Background Checks' **Request Payment**, VFO Specialist Revenue's **New Payment**. The form sits in a `ProfileCard`; what it creates shows on the ledger or on Outstanding Payment Links. The page's skeleton draws as many pills as the page has. **One exception, Company Accounts > Profit & Loss** (Jake, 2026-12-18): money made outside the portal is added with the **+ Add entry** button on each section's band, which opens a `Modal` offering only that section's lines, so an entry cannot land in the wrong place; a hand entry's Edit and Remove sit on its row when the line is opened.
- **A fee billed per specialist is a Specialists view, not a monthly ledger** (Jake, 2026-11-28): VFO Specialist License Fees is the model and VFO Specialist Background Checks copies it. Pills Specialists · the set-up pill · Outstanding Payment Links; search, a status filter and Refresh; one card per specialist (name, a line of facts, the figures on the right, the status) that opens to that person's payments with a Card fee column and the totals line under the header. No separate Reconciliation pill: each card carries the person's total.
- **A repeated sub-tab is one shared component, never a copy.** Outstanding Payment Links is `OutstandingLinksPanel` (with its `kind`: `map1`, `tax`, `pip`, `sdp_atsg`, `specrev`), Held Payouts is `HeldPayoutsPanel` (with its `engine`). A new program gets these by passing its kind, not by writing its own. A page whose links come from its own data (Implementation, Membership Fees, License, Background Checks) builds its list from the same pieces, `OutstandingCard`, `SectionHeader`, `EmptyLine` and `OutstandingEmpty`, never a look of its own. Every Outstanding tab's empty line is "No outstanding payment links." **Late money lives there too** (Jake, 2026-11-27): a failed charge or a payment past its date is a section of the program's Outstanding Payment Links tab (Failed Installments - Retry Links, Past Due - Not Charged, Implementation - Charge Failed, Final Retainer - Charge Failed, Failed Payments). A section is called "Links" only when its cards carry a button that sends one; otherwise its name says what happened and the card says the link went by email, not a separate tab. Membership Fees keeps its own Overdue Payments tab because its fix is a reminder email, not a link.
- **The money table:**
  1. Above it, left: the period `<select>`s (Year, Month) and Refresh. Right: the page's main action ("+ New Payment", `btnPrimary`). Mini-tabs under them if the table has two views. Every Accounting view has a Refresh button.
  2. The card (`tableStyle`), the header row (`headerRowStyle`), then **the totals row straight under the header** (`totalsRowStyle`, the label "Totals" in the first column with the period as a sub-line, `totalsSubStyle`), then the rows (`rowStyle`, 12px 18px).
  3. Columns in the model's order: who, date, the amounts, **Card fee** (`CardFeeCell`, `CARD_FEE_COL`), status last and right-aligned. No divider line beside any column.
  4. Import every style from **`src/components/admin/accountingTable.js`** (Jake, 2026-11-27): the table, header, totals, row, empty line, footnote, toolbar, period select, Refresh button and error banner. `tableStyle` carries `tabular-nums`, so every figure in the table lines up.
  5. **An inner table** (the rows under an opened line or a card: a request's recipients, a plan's payments) uses `innerHeaderStyle` / `innerRowStyle` / `innerTotalsStyle`: money right-aligned, its totals line straight under its header, as in the outer table.
  6. **Reconciliation has no Card fee column** (Jake, 2026-11-27): it splits shares by member or client, not by charge. Each Reconciliation tab shares one look: Totals in the first column, a share that is zero shows a muted "—", member share green, strategic partner and credit notes purple, a footnote saying what is counted.
- **Statuses** go through `paymentStatusLabel`, never raw, and use the §8 words in TEAM_RULES: "Bank payment clearing" in a chip, "Clearing" as a status label, and "Cleared" for money that arrived ("Paid", "Payment received" and "Collected" never stand in for it; a payout keeps "Paid" or "Sent"). "Canceled", one L. A plan whose setup link is not finished is "Setup pending" everywhere; "Awaiting first payment" is a plan set up and waiting for its first charge (License's `scheduled`).
- **Payout-leg notes, one wording each** (Jake, 2026-11-27): "no payout account" ("No payout account" in a chip), "transfer failed - retried daily" ("Transfer failed" in a chip). The sweeps run once a day, in the morning, never "nightly".
- **Status chips are the one `Tag`** (Jake, 2026-11-27): `StatusPill` (`specialistRevenueShared.jsx`) draws `Tag`, and so do the Payments ledger, Manual Connect and Held Payouts chips. Which rows get one is Issue #640's job.
- Empty line: "No <thing> for this period."

## 6. Program trackers

Model: Regular Priorities (MAP 4), MAP 1. The same anatomy for every program: MAP 1, Regular, Tax, PIP, Partnership Fast Track, Tailored Route, the onboardings, MSM.

**Built from** (2026-11-28, Issue #661 part 5): `shared/TrackKit.jsx` — `PhaseCard` (the phase card and header; `badge` replaces the number, `nameAfter` holds a short note such as a lock, `notes` / `notesPanel`, `dimmed` for a phase that does not apply yet, `style`), `StepRow` (a step), `SubStepRow` (an automated sub-step), `AutoSteps` (the "Automated steps" row + box), `StepDot`, `StepAnswer` / `answerBox()` (a done step's answer in the grey value box), `StepChevron`, `StepRight` (a hand-built row's controls + date, kept together on the right; #802), `TrackEmpty`; `shared/StepDate.jsx`; the step buttons `stepChoice` / `stepStop` / `stepSend` / `btnStep` in `buttonStyles.js`. Copy none of them by hand.

### The page

`TrackHero` (eyebrow, client name, progress %, bar and phase stepper; the Live / Stopped `Switch` in its action slot), then one card per phase.

### A phase card

- Header row: `PhaseBadge` (number, green tick when done, blue when active), the phase name in uppercase (blue while active), then on the right the Notes button (`PhaseNotesButton`), the status, and the chevron.
- **Notes on every tracker.** A client's tracks use `client_notes` (`PhaseNotesPanel`); the onboardings, which have no client, use `onboarding_phase_notes` and MSM's 90 Day Plan uses `member_program_notes.phase_name`, both through `RecordPhaseNotesPanel` (Jake 2026-11-28).
- Status: **only "In progress · n/m" is a tag.** A finished phase shows its green badge; a phase not started shows nothing (Issue #640 part 3).
- `PhaseNotesPanel` opens between the header and the steps.

### A step row

From left to right, on one line:

| Part | What |
|---|---|
| Dot | 8px circle: filled with the status colour when done, an empty ring when not |
| Name | `className="vfo-stepname"` (the phone layout keys on it); muted once done |
| Owner tag | Tax steps only: VFOS / Tax Team / Client / Automated (`OwnerChip`) |
| Emails | `StepEmailsChip` straight after the name, when the step sends email |
| The control | see below |
| Edit / Reschedule | `btnStep`, after the control, once the step is answered |
| Date | at the right end: `StepDate` once the step is done, an empty slot before. Always read-only (60px, right-aligned) on every tracker (Jake 2026-11-28). The control and the date stay together on the right (`StepRow`'s `.vfo-stepright` / `.vfo-stepcontrols`, `display: contents` on a phone), so a row too full for its buttons wraps the buttons, never the date |
| Chevron | ▼ (`StepChevron`) in the card's right margin, so it never pushes the date left; opens the detail under the row. That margin is 30px on a desktop (`STEP_CHEVRON_MARGIN`, the phase card's right padding), so the ▼ has room on both sides; the phase header's ▼ and an automated sub-step's ▼ sit in the same column (Jake 2026-11-28) |

Done steps carry **no** Done / Not started / Not completed tag: the filled dot and the date say it. A real answer (Meeting booked..., Submitted, Yes, Declined, Reminder skipped, the people allocated to a plan) sits in the **value box**, `StepAnswer` / `answerBox()` in `TrackKit`: the same shape as the dropdowns on the rows around it (8px corners, 12.5px), and **one look everywhere, neutral grey** — never green, red or blue; the step's dot carries the colour (Jake 2026-11-28: consistency is the goal). It is never a tag and never a button. The $250 team share paid is a value box too. A rare warning (Bank payment clearing, No Stripe, Stopped, Refunded) stays a `Tag`.

### Which control

| The step... | Control |
|---|---|
| only records a status | `<select>` of the step's `status_options`, "-- Select --" first |
| sends an email or a decision | a row of small buttons in the control slot |
| needs a date (a meeting) | "Send email (with date)" swaps the button row, in the same place, for `[date] [time] [time zone] [Send] [Cancel]` |
| needs a written reason (declined, refund) | a composer card opens under the row: subject, body, Cancel and Send at the bottom right |
| needs several fields | a form opens under the row: labelled `<select>`s and one Submit |
| is a Yes / No gate | two buttons |
| asks "Reached out?" | a native checkbox under the stall line |
| is a checklist item (done or not) | the dot row with a **Mark done** button (`stepChoice`), **Undo** (`btnStep`) where it may be unticked — never a square checkbox |

**Button looks inside a step** (Jake, 2026-11-27):

| Button | Look |
|---|---|
| Each choice in the row ("Send email (with date)", "Send email - date not confirmed", Yes, No, Mark done) | `stepChoice`: green outline on white |
| The stop / decline / refund choice | `stepStop`: red outline |
| Send, inside the date form or a composer | `stepSend`: solid green |
| Cancel, Reschedule, Edit, Undo | `btnStep` |

Green, not the portal's blue, so a step's actions stand out from the page (Jake 2026-11-28, after trying blue on white). Never the old tinted green: coloured text on a tint of the same colour is a tag (TEAM_RULES §9).

Every tracker uses these since 2026-11-28 (Issue #661 part 5, the tracker spots of Issue #640 part 1).

### Automated steps

One row "Automated steps" with its dot, then a tinted box indented 18px holding the sub-rows: a 6px dot, the label (`vfo-substepname`), the date.

### Not

A square checkbox for a step, a step without `vfo-stepname`, a date in a different place, a phase header without the Notes button or the count, a tinted or pill-shaped button.

## 7. Other page types

- **Profile:** `ProfileHero` (eyebrow, name, avatar, meta, facts, alerts, action), then `ProfileCard`s holding a `FieldGrid` of `Field`s. Back is `BackLink`, never a hand-built "← Back" button. Fields sit two to a row: two that belong together (work and personal email) take `pair`, so a long value ends in "…" (whole on hover) instead of taking the row and leaving its partner alone (Jake, 2026-11-28: the details read 2-2-2).
- **Client Profile, one order in every portal** (Jake, 2026-12-10; admin, member and tax planner): 1 Contact Info, 2 Client Status beside Proactive Facilitator, 3 Additional Contacts (always its own card, view-only where the viewer cannot change it), 4 Client Portal, 5 Client Mirroring, 6 All Notes. Only who can change what differs; a tax planner sees Client Portal and Client Mirroring view-only. Phones keep the same rows. The client portal has no Profile. A card that loads its own data is fetched with the page, so nothing below it moves when it arrives.
- **Notes: comment threads** (`shared/NoteThreads.jsx`, Jake 2026-12-09; every note list: client phase notes, the Profile's All Notes, 90 Day Plan notes, onboarding step notes). Each thread is a white 12px card, no coloured stripe. A note is initials, bold name, faint date, then on the right its kind tag (every kind has one: General grey, Process violet, Key info blue), who sees it as words with a lock or eye icon (*Team only* / *Member can see*), and a ⋯ menu holding where it was written (**Open in …** on the Profile), Edit and Delete in red. Under a first note: **▾ N replies** in blue, then a grey **Reply**; replies indent under it. New notes: the text box, then one row of small `<select>`s (kind, who sees it), never big choice buttons, and the Send button, whose small second line says who will see it (*Member will see* in green / *Team only*). Above the threads, when there are two or more kinds, a slim segmented filter (grey track, the chosen kind a white chip, each with a faint count). Deleted notes (admins only) are just faded, with a red "Deleted by … · date" line; **Show deleted notes** is small faint text under the last note, shown only when the list has one.
- **Hub:** `HubBanner` (done / not yet), `HubGrid` of `HubCard`s, `HubMenuBar` to go back.
- **Form:** `PageHeading`, `FormGrid` of `formLabel` + `formInput` (`formReadOnly` for locked fields), `ChoiceButtons`, `Switch`, `SaveBar` at the bottom. Not the older 10px 14px `inputStyle` copies (the 29 of them became `formInput`, 2026-11-28).
- **A field that holds several values** (a member's company names and websites, Paxton 2026-12-17) is `shared/MultiValueInput.jsx`: the main box first with no remove button, each extra row a `formInput` with a grey-outline × beside it, and a small blue "+ Add …" text link under the last row that adds an empty row and puts the cursor in it. Blanks and repeats are dropped by the server on save, so the field never nags.
- **Modal:** `shared/Modal.jsx` (moved from `backlog/BacklogModal.jsx`, 2026-11-28): overlay, 16px card, title with ×, the buttons in a footer bar, Escape or a click on the overlay closes it; a dialog that must not close mid-save passes an `onClose` that ignores the call while busy. Its `fieldLabel` / `inputStyle` / `errorText` go with it. Every centred pop-up is one; a side drawer (the backlog's), the Help document viewer and the phone nav drawer are not pop-ups.
- **PDF downloads** (Paxton 2026-12-14, Portal Backlog #44; model: the CIQ and Growth Plan PDFs): the button is `shared/PdfExportButton.jsx` ("Save as PDF", "PDF" on a phone; the `ExportButton` look via its `exportButtonStyle` and `DownloadIcon`), either one click or a `Modal` of sections to tick, remembered per browser. The file is built in the browser with `src/lib/exportPdf.js` and saved at once, never through the print dialog. Plain look: the VFO Services logo at the top (the five-ring mark and "VFO SERVICES", drawn as vector to match `VfoWordmark`; Paxton 2026-12-15), a navy title, muted lines under it ("working with …", the date, "Powered by VFO Services" in sky when VFOS-managed) and a navy rule; each section on a new page, a navy heading and a hairline; label / value rows in two columns; list cards as tables with a shaded header row and faint row lines; footer "Generated {date}" left, "Page X of Y" right. Colours are the house ones (navy, muted, green, orange). Controls (switches, dropdowns, row buttons) are never printed, only their values. A score the screen shows in a circle prints as a circle too, drawn as vector with the number as text (model: the Growth Plan PDF's Scoring Growth, Paxton 2026-12-16). Every string goes through `pdfText()` (the built-in font is Latin-1 only). File name `{Document} - {Name} - {YYYY-MM-DD}.pdf` via `pdfFilename()`.
- **Automation & Config:** `PanelHero` (white card, gradient strip, stats) and `TableCard`. The menu has three entries (Jake, 2026-12-23: thirteen ran off the screen): **Pipelines** and **Emails & Notifications** open a `PageHeading` and `SubTabs` (`admin/automationGroups.jsx`) over the chosen page, and **Growth Credits** stands alone. A page under Emails & Notifications takes `embedded` and drops its own heading; a new one joins a group there, not the menu.
- **Sign-in code step** (admin and tax planner sign-in, 2026-12-02): `shared/LoginCodeStep.jsx` inside the sign-in page's `AuthShell`: the big 6-digit box of `DecisionCodeCard`, a `SettingRow` + `Switch` for "Trust this device for 30 days", one `btnPrimary`, and "Send a new code" as a text link. A future code step (members) reuses it.
- **Tours and one-time tutorials** (Jake, 2026-12-09 / 12-10): `tours/PortalTour.jsx` only: a bubble with "Step X of Y" (or "New in your portal - X of Y"), a title, one paragraph and one blue button (Next, Done or Finish tour), an arrow, and a pulsing blue ring the shape of what it points at; the page dims and can't be clicked or scrolled; no Skip. A target taller than 40% of the window is lit whole with the bubble beside it, and the sticky top bar is never lit unless a tab in it is the target. Steps point at `data-tour` markers. The member and client tours: [flows/portal-tours.md](flows/portal-tours.md).
- **Emailed link and pay pages:** `TokenShell`; the lock emoji in the header of every `/…-pay` page (TEAM_RULES §2). Phone layout rules apply (TEAM_RULES §9).
- **Emailed statements** (Jake, 2026-12-07; model: `admin/statementHtml.js`, the member revenue statement): a whole-page HTML email in the portal's look, inline styles only. A navy-to-blue strip with the title and who it is for; one white card on the page blue; each part opens with a coloured bar (blue for the month, green for the year); every table is a list card (header row shaded, faint row lines, no grid lines, the who-column left, figures centred on equal columns so a long heading wraps instead of widening its column), Member Share first and bold; a section with one figure is one shaded line ("Total this year"), not a one-column table. No tiles and no highlighted box. The standard sign-off goes inside the card.

---

## 8. Screens that do not follow this yet

The full list, with file and line, is Issue JLathamERT/vfo-edge-functions#661 (from the 2026-11-27 scan). The biggest groups:

- **Sub-tab pills drawn four ways** (Part 1 of the Issue). The Accounting gradient (and copies in Growth Credits, Events, FAQ Editor, Membership Fees, Implementation), the KPI solid blue (and Portal Backlog), Tax Diagnostics' filter pills and Client Overview's program pills.
- **Page headers drawn six ways,** and eleven page widths.
- **Accounting:** swept to §5 on 2026-11-27 (Issue part 3). Left over: Held Payouts dates in MM/DD/YYYY beside "Nov 15, 2026" everywhere else (part 4, dates); the plan pricing cards outside Accounting (`map1/Map1PricingSplitCard.jsx`, `tax/PricingSplitCard.jsx`, `sdp-atsg/SdpAtsgPanel.jsx`) still say "awaiting payout setup" and "failed — retrying".
- **Trackers** (moved to the shared pieces 2026-11-28, Issue #661 part 5). Left: about 30 of Tax's bespoke rows keep their own layout (built from the shared dot, name width, date, buttons, value box and `StepRight`); Specialist onboarding stages show "In progress" with no n/m count (a stage has no fixed step list).
- **Lists:** on `ListTable` since 2026-11-28 (Issue part 6a).
- **Cards, forms, pop-ups, buttons, colours:** swept 2026-11-28 (Issue part 6b). Left: the seven sign-in / set-password pages' taller field (12px 14px), about twelve mid-size inline fields (6-9px padding, 13px text: tracker meeting forms, Tax Diagnostics, Email Templates), the decision-code box, the member pages' loading skeletons (they still draw the old card shape for a moment), and the Tax Planner profile's Clients heading over its list.
