# Portal tours — the guided tour of the member and client portals

Shipped 2026-12-10 (Jake), behind the Feature Switch **`portal_tours`** (once card *Portal tours*): On on live and the test site, On for good and off the Feature Switches tab since 2026-12-22 (flip by SQL only). A step-by-step tour of a member's or client's portal, in the Portal Backlog tutorial's look (a bubble with an arrow, a pulsing blue ring the shape of what it points at, the rest of the page dimmed).

**Any chat that adds, removes, renames or moves a member or client portal tab, or reworks a button a step points at, updates the tour in the same change** (TEAM_RULES §9). `npm run build` refuses to build until the tour and the tabs agree (*The build check*, below).

## The rules (Jake, 2026-12-10)

- **Everyone gets it** the first time they open their portal while the switch is On, existing members and clients included.
- **No Skip**, and Escape does nothing; Next on every step. Nobody has to do anything (add a client, send a request) to get through. The page can't be scrolled by hand while it is up (wheel, touch, scroll keys); the tour scrolls to each step itself.
- **Only Done saves it.** A refresh or sign-out part-way through starts it again from step 1 next time.
- **Each person gets the steps for the tabs they have**: one step list per portal, and a step whose tab the person's bar does not draw is left out. So Tier 1, Tier 2 / 3, corporate members, Basic and Premium clients each get their own tour from the one list.
- **New in your portal.** Someone who has finished it and later gains steps (a new step added by a later change, a tab they did not have, a Basic client turning Premium) gets only those steps, headed "New in your portal - 1 of N". A step's **id** is what is remembered: renaming an id shows that step to everyone again (gotcha #836).
- **Take the tour again** in the Help (?) panel (only while the switch is On) runs the whole tour. From a member's client page it goes back to `/member` first.

## What each portal type is shown

**Member** (`src/components/tours/memberTourSteps.js`). A step shows only if the member's bar draws its tab (`memberTabsShown`).

| Step | Points at | Who gets it |
|---|---|---|
| Welcome to your VFO portal | middle of the screen | everyone |
| This portal is yours | middle of the screen | corporate members (2026-12-15) |
| Client Overview | the tab (mentions Send portal access on a client's page) | every tier |
| Add a client | the + Add Client button | while `tax_intake` is on |
| Your corporate members | the Corporate members button | a member with an active corporate member (2026-12-15) |
| Tax Diagnostic | the tab | Tier 2 / 3 |
| Programs | the Programs tab | Tier 2 / 3 |
| Your Showroom | the tab | every tier |
| Choose your clients' specialists | the whole Specialists list (bubble beside it) | Tier 2 / 3 |
| Edit your profile | the Profile menu, on Edit Profile | every tier |
| Your Vault | the tab | Tier 2 / 3 |
| Events | the tab | while `events` is On |
| Growth Plan | the tab | Tier 2 / 3 |
| CIQ | the tab | Tier 2 / 3 |
| Growth Credit Marketplace | the tab (pointer only) | Tier 2 / 3 |
| Notifications | the bell | everyone |
| You're all set | the Help (?) button, "Finish tour" | everyone |

Left out on purpose: Profile (the page they land on), Website Plugin (only some members; the Specialists step names it).

**Client** (`src/components/tours/clientTourSteps.js`)

| Step | Points at | Who gets it |
|---|---|---|
| Welcome to your VFO portal | middle of the screen | everyone |
| Your Showroom | the tab | everyone |
| Meet a specialist (Request an introduction) | the first specialist card | while the Basic portal switch is on (the intro button is offered) |
| My One Page Plan | the tab | Premium |
| My Progress | the tab | Premium |
| Your Vault | the tab | Premium |
| You're all set | the Help (?) button | everyone |

A client's introduction request emails their member (Tracy Bcc'd, the member's contacts Cc'd) and bells Tracy: [client-portal.md](client-portal.md) §3.

## How it is built

- **Website.** `src/components/tours/`: `PortalTour.jsx` (the bubble, shared with the Portal Backlog tutorial since 2026-12-10; a selector may be a list, the first one shown wins, so a tab folded into the phone's Menu falls back to the Menu button; a target taller than 40% of the window is lit whole with the bubble beside it, and the lit area never covers the sticky top bar), `GuidedTour.jsx` (the runner, mounted in `MemberPortal.jsx` and `ClientPortal.jsx`), the two step files, `tourBus.js` (Help's link to the running tour). Steps find their element by `data-tour`: `tab-<key>` on every member / client tab (Profile ▾ = `tab-profile_edit`, Programs ▾ = `tab-msm_home`, Showroom ▾ = `tab-showroom`), `menu` (the phone Menu button), `bell`, `help`, `add-client`, `specialist-picker`, `specialist-card`.
- **Edit Profile opens filled in.** It and its Branding card draw from the Profile page's last `member_profile_load` (`memberportalprofile:<n>`) and refresh behind it; the tour fetches that as it starts.
- **Backend.** `portal_tour_load` → `{ on, steps_seen }` and `portal_tour_done { steps }` (`actions/portal-tours/tours.ts`), keyed on the SESSION only: a member on their own number, a client on `callerClientId` (both in `CLIENT_ALLOWED_ACTIONS`). Any other caller: `{ on: false }` / 403. Not in `MEMBER_TIER2_ACTIONS`. Table `portal_tours_seen` ([../tables/members.md](../tables/members.md)).
- **To show someone the tour again:** delete their `portal_tours_seen` row (`portal` = `member` / `client`, `subject` = their member number / client id).

## The build check

`scripts/check-tours.mjs`, run first by `npm run build` and `npm run build:staging` (and alone as `npm run check:tours`). It fails the build when:

- a member or client tab has no line in the step file's `*_TAB_COVERAGE` (a step id, or `'left out: <why>'`), or a line names a tab that is gone. The tabs come from `MEMBER_NAV_TABS` + `PROGRAM_KEYS` (`MemberNavBar.jsx`) and `CLIENT_NAV_TABS` (`ClientPortal.jsx`);
- a step opens a tab that is gone, or points at a `data-tour` marker that is no longer in the code;
- the `menu`, `bell` or `help` markers are gone.

The message says what to do. A change to a step's TEXT passes the check; whoever changes what a tab does reads its step and fixes the words.
