# VFO Certified Nominations (More ▾ → VFO Certified Nominations)

> Built 2026-12-15 from Jake's Workbench card *VFO Certification Nomination Form* and its spec *Spec: VFO Certified Nominations* (Portal Backlog #93), with Paxton's decisions. Tables: [tables/vfo-certified.md](../tables/vfo-certified.md). Actions: [architecture/05-api-action-catalog.md](../architecture/05-api-action-catalog.md) *VFO Certified Nominations*. *(v: 2026-12-15)*

## What it is

An admin nominates a current advisor or accountant for **VFO Certified**. The reviewer (Jena Wilson) approves or denies it. On approval, the two executive voters (Anton Anderson and Paul Latham) each vote Yes or No, in the portal or from their email, without seeing the other's vote. The nomination passes only if both vote Yes.

```
Start Nomination ─► Awaiting Jena ─┬─ Deny ──────────────────────────► Not approved
                                   └─ Approve ─► Awaiting executive vote ─┬─ both Yes ─► Approved
                                                                          └─ any No ───► Not approved
```

- **Who sees it:** every admin. The More ▾ entry sits between Tax Diagnostics and FAQ Editor, is never gated by `allowed_tabs` and has no `TAB_ACTIONS` key. Every action is in `ADMIN_ONLY_ACTIONS`, so members, clients, specialists and tax planners never reach it. The one exception is the public vote link (below).
- **Who may review and vote** comes only from `constants/vfo-certified.ts` (`certReviewer()`, `certVoters()`), checked on the server by session email. A notification rule can re-route a bell but never grants a review or a vote. Superadmins (`constants/superadmin.ts`) may also review, but never vote unless they are a voter.
- **The test site names different people** (`isStagingEnvironment()`, Paxton 2026-12-15), because nobody can sign in there as Jena, Anton or Paul: the reviewer is Paxton and the voters are Paxton and Jake. Live names Jena, Anton and Paul.
- **Not automatic:** approval never sets `members.vfo_certified_date`. The MSM's outcome bell asks for it to be set by hand on the member profile.

## The page

`src/components/admin/VfoCertifiedNominations.jsx`, laid out like Advisor Onboarding: a **+ Start Nomination** button, the form opening under it, then every nomination in a `ListTable` (search, a Status / Type / MSM filter, a sort; all kept in `sessionStorage` key `vfoCertifiedListView1`). Columns: **Member · Type · MSM · Nomination Date · Status · Started by**. Status dots: Approved green, Not approved red, in progress blue. **The list never carries a vote**, for anyone. A row, or a bell (`/admin?tab=vfo_certified&nomination=<id>`, read in `AdminPortal.jsx`), opens the nomination.

### The form (`vfoCertified/NominationForm.jsx`)

Sections **Member details · Nomination · Growth Plan · Supporting notes**. Every field is required unless noted, and the server re-checks each (`vfo_certified_create`):

| Field | Rule |
|---|---|
| Member | A type-ahead (`vfo_certified_member_search`, from 2 characters, at most 10): current members (`leave_date` null) whose `member_category` is advisor or accountant, matching first, last, preferred or trading name, every word. Picking fills a read-only name and email and a Type tag. |
| MSM | A dropdown of `CERT_MSM_NAMES` (Sarah Freitas, Rachael Hopson, Ian Welham), sent by the server; it starts on the signed-in admin when they are one of them. |
| Nomination Date | Today (America/New_York), editable. |
| Growth Plan Date | A date. |
| Growth Plan % Rating at Creation Date / at Nomination Date | 0 to 100, decimals allowed, shown with a % suffix. |
| Relationship Meetings Completed? | Yes / No. |
| Number of Strikes | 0 / 1 / 2+. **2+** opens a reason box, required then; switching away clears it. |
| Top Growth Plan Achievements, Further Notes to Support Nomination | Text, up to 4000 characters each. |

- **One open nomination per member:** a member with one Awaiting Jena or Awaiting executive vote gets "This member already has an open nomination" and an **Open it** button, and Submit stays off. The server refuses it too (409 with `open_id`) and so does the table (`vfo_cert_one_open_per_member`). A closed one can be followed by a new one.
- **Already certified:** a member with a `vfo_certified_date` shows "Already VFO Certified on <date>. You can still submit a nomination."
- Submit saves it as **Awaiting Jena** with the member's name and email copied in, and `created_by_*` from the session.

### The nomination (`vfoCertified/NominationDetail.jsx`)

The form's answers, then two cards. **The server decides what each person gets** (`vfo_certified_load`); the screen only draws it:

| Viewer | Form | Reviewer's decision and note | Own vote | Both votes |
|---|---|---|---|---|
| Any admin | yes | the status only | — | — |
| The reviewer | yes | yes (and Approve / Deny while Awaiting Jena) | — | — |
| A voter | yes | yes | yes | once both have voted |
| A superadmin | yes | yes (and Approve / Deny) | — (unless a voter) | always |

- **Review card:** Approve or Deny, an optional Reason / note, then a "Yes, approve" / "Yes, deny" confirm. A decision is final: the update is guarded on `awaiting_jena`, so a second click gets 409.
- **Executive vote card:** a voter sees **Vote Yes** / **Vote No** with a confirm, then "You voted Yes on <date> in the portal / from the email" and "Waiting for the other executive". A vote is final (409 "You already voted Yes"). Nobody sees whether the other voter has voted until both have.

## The vote email and the public vote page

The **one team email in the portal**: a named exception to TEAM_RULES §8 (team notifications are bells only), Paxton 2026-12-15, because the voters do not always check their bells.

- **When:** the reviewer approves. Each voter gets their own email (`actions/vfo-certified/vote-email.ts`, template `VFO_CERTIFIED` / `VFOCERT_vote_request`, To = that voter alone, `send_mode` true so it is sent, not drafted). It is editable in Settings → Email Templates → **VFO Certified Nominations**.
- **Subject:** "VFO Certified Nomination - Vote Required: <member> - <voter full name>" (#679, `withSubjectName`).
- **Body:** every form field as a bold label line, the 2+ reason when there is one, the achievements and supporting notes, the reviewer's note when there is one, then green **Vote Yes** and red **Vote No** buttons and "Prefer the portal? Open the nomination". Free text is HTML-escaped. The sign-off is added by the delivery layer.
- **No template row, or no Gmail token:** nothing is sent, the bells still go, and `vote_emails_sent_at` stays empty.
- **The links:** `/vfo-certified-vote?t=<token>&v=yes|no`. Each voter's token is 32 random bytes (base64url); only its SHA-256 is stored (`token_hash`), and it expires 30 days after approval.
- **One click records the vote** (the spec's design, kept by Paxton 2026-12-15): opening the link records it at once, with no sign-in and no confirm. **Known risk, accepted:** a mail system or link scanner that opens the link casts that vote, and a vote can't be undone (compare the tax decide pages' emailed codes, #665).
- **The page** (`src/pages/VfoCertifiedVotePage.jsx`, `TokenShell`) calls `vfo_certified_vote_by_token` once (a ref guards React StrictMode's double effect) and shows one card:

| State | Card |
|---|---|
| `recorded` | Vote recorded: "Thanks <first name>, your Yes vote for <member>'s VFO Certified nomination is recorded." |
| `already` | Already voted: the vote and its date. Nothing changes. |
| `closed` | Voting has closed. Nothing changes. |
| `expired` | This link has expired, with Open the portal. |
| `invalid` | This link isn't valid, with Open the portal (also a missing token or a `v` other than yes / no, with no call made). |
| `busy` | Too many tries: 30 tries per IP per 60 minutes (`public_rate_hits` bucket `vfo_certified_vote`). |

The token row is the whole credential (#310): the voter, the nomination and everything shown come from the row its hash finds, never from the body.

## The outcome

After every vote, from either channel, `runOutcomeCheck` (`actions/vfo-certified/shared.ts`): once both voters have voted it sets **Approved** (both Yes) or **Not approved**, stamps `outcome_at` (guarded on `awaiting_votes`, so two votes landing together close it once), clears the action bells and sends the outcome bells.

## Bells

Pipeline `VFO_CERTIFIED`, area **VFO Certified** in the Notification Editor. All go through `notifyByRule`. Each message carries the member number.

| Rule | When | To | Kind |
|---|---|---|---|
| `VFOCERT_review_needed` | A nomination is submitted | The reviewer | Action required, not dismissible; cleared when it is reviewed |
| `VFOCERT_reviewer_denied` | The reviewer denies it | The MSM's admin login and the admin who started it, never the person who denied it; with the reason | FYI |
| `VFOCERT_vote_needed` | The reviewer approves it | Each voter | Action required, not dismissible; cleared when that voter votes, in either channel |
| `VFOCERT_outcome_approved` / `VFOCERT_outcome_not_approved` | The second vote | The reviewer, the MSM, the admin who started it, both voters | FYI. Never says who voted what. On Approved the MSM's bell adds "Set their VFO Certified Date on the member profile." |

The MSM's login is found by matching `msm_name` to `allowed_admins.name`. On the test site every bell goes to the tester, starting "TEST - meant for:", like every other bell there.

## Not built (the spec's defaults, Jake's open questions 2-6)

Votes can't be changed; the whole team sees each nomination's status; there are no reminders; the Growth Plan % at nomination is typed in, not pre-filled; any admin may nominate on an MSM's behalf. VFO Accredited is not covered.
